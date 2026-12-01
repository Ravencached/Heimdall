using System.Text.Json;
using System.Text.RegularExpressions;

record MacroStep(string Kind, string? Builtin = null, string? Shortcut = null, string? Executable = null,
    string[]? Arguments = null, int? Value = null, bool ContinueOnUnknown = false);
record SystemButton(string Id, string Label, string Icon, string Kind, string? Builtin = null,
    string? Shortcut = null, string? Executable = null, string[]? Arguments = null,
    MacroStep[]? Steps = null, int? Value = null, bool Quick = true, string? Color = null);
record ButtonProfile(string Id, string Name, SystemButton[] Buttons);
record ButtonDocument(int Version, string DefaultProfile, ButtonProfile[] Profiles);
record ButtonCatalog(SystemButton[] Buttons, string? Error = null)
{
    public ButtonProfile[] Profiles { get; init; } = [];
    public string DefaultProfile { get; init; } = "default";
    public SystemButton? Find(string? profile, string? id) => (Profiles.Length == 0
        ? profile is null or "default" ? Buttons : []
        : Profiles.FirstOrDefault(p => p.Id == (profile ?? DefaultProfile))?.Buttons ?? []).FirstOrDefault(b => b.Id == id);
    public static readonly string[] Icons = ["screen", "clock", "game", "music", "volume", "mute", "settings", "home", "disk", "network", "services", "history", "keyboard", "launch"];
    public static readonly string[] Builtins = ["hdr", "hdr-on", "hdr-off", "volume-set", "clock", "volume-up", "volume-down", "mute", "previous", "play-pause", "next"];
    public static readonly SystemButton[] Defaults = [new("hdr", "HDR", "screen", "builtin", "hdr"), new("clock", "CLOCK MODE", "clock", "builtin", "clock")];
    public static ButtonCatalog Load(string path)
    {
        try {
            using var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            if (file.Length > 262144) throw new InvalidDataException();
            using var document = JsonDocument.Parse(file);
            var json = new JsonSerializerOptions(JsonSerializerDefaults.Web) { UnmappedMemberHandling = System.Text.Json.Serialization.JsonUnmappedMemberHandling.Disallow };
            if (document.RootElement.ValueKind == JsonValueKind.Array) {
                var buttons = document.RootElement.Deserialize<SystemButton[]>(json) ?? throw new InvalidDataException();
                Validate(buttons);
                return new(buttons);
            }
            var configured = document.RootElement.Deserialize<ButtonDocument>(json) ?? throw new InvalidDataException();
            if (configured.Version != 2 || configured.Profiles is not { Length: >= 1 and <= 8 }
                || configured.Profiles.Any(p => p is null || !IdValid(p.Id) || string.IsNullOrWhiteSpace(p.Name) || p.Name.Length > 32 || p.Name.Any(char.IsControl))
                || configured.Profiles.Select(p => p.Id).Distinct(StringComparer.Ordinal).Count() != configured.Profiles.Length
                || !configured.Profiles.Any(p => p.Id == configured.DefaultProfile)) throw new ArgumentException("Invalid profiles.");
            foreach (var profile in configured.Profiles) Validate(profile.Buttons);
            return new(configured.Profiles.First(p => p.Id == configured.DefaultProfile).Buttons) { Profiles = configured.Profiles, DefaultProfile = configured.DefaultProfile };
        } catch (Exception ex) when (ex is FileNotFoundException or DirectoryNotFoundException) {
            return new(Defaults);
        } catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException or ArgumentException) {
            return new([], "button_configuration_invalid");
        }
    }
    public static void Validate(SystemButton[] buttons)
    {
        if (buttons is null || buttons.Length is < 1 or > 12 || buttons.Count(b => b?.Quick == true) > 4 || buttons.Select(b => b?.Id).Distinct(StringComparer.Ordinal).Count() != buttons.Length)
            throw new ArgumentException("Choose up to twelve buttons, with at most four Overview quick actions.");
        foreach (var b in buttons) {
            if (b is null || b.Id is null || !Regex.IsMatch(b.Id, "^[a-z][a-z0-9-]{0,31}$")
                || string.IsNullOrWhiteSpace(b.Label) || b.Label.Length > 20 || b.Label.Any(char.IsControl) || !Icons.Contains(b.Icon))
                throw new ArgumentException("Check the button ID, label (1–20 characters) and icon.");
            if (b.Color is not null && !Regex.IsMatch(b.Color, "^#[a-fA-F0-9]{6}$")) throw new ArgumentException("Invalid button color.");
            if (b.Kind == "macro") {
                if (b.Steps is not { Length: >= 1 and <= 20 } || b.Builtin is not null || b.Shortcut is not null || b.Executable is not null || b.Arguments is not null || b.Value is not null)
                    throw new ArgumentException("A macro needs 1–20 steps.");
                int delay = 0;
                foreach (var step in b.Steps) {
                    if (step is null) throw new ArgumentException("Invalid step.");
                    if (step.Kind == "delay") {
                        if (step.Value is not (>= 50 and <= 10000) || step.Builtin is not null || step.Shortcut is not null || step.Executable is not null || step.Arguments is not null || step.ContinueOnUnknown)
                            throw new ArgumentException("Delays must be 50–10000 milliseconds.");
                        delay += step.Value.Value;
                    } else {
                        if (step.Kind == "macro" || step.Builtin == "clock" || step.ContinueOnUnknown && step.Kind != "shortcut") throw new ArgumentException("Unsupported macro step.");
                        Validate([new("step", "Step", "keyboard", step.Kind, step.Builtin, step.Shortcut, step.Executable, step.Arguments, Value: step.Value)]);
                    }
                }
                if (delay > 30000) throw new ArgumentException("Total delay may not exceed 30 seconds.");
                continue;
            }
            bool valid = b.Steps is null && (b.Kind switch {
                "builtin" => Builtins.Contains(b.Builtin) && b.Shortcut is null && b.Executable is null && b.Arguments is null
                    && (b.Builtin == "volume-set" ? b.Value is >= 0 and <= 100 : b.Value is null),
                "shortcut" => b.Shortcut is not null && ShortcutKeys.Parse(b.Shortcut) is not null && b.Builtin is null && b.Executable is null && b.Arguments is null,
                "application" => b.Builtin is null && b.Shortcut is null && b.Executable is { Length: > 0 and <= 260 }
                    && Path.IsPathFullyQualified(b.Executable) && b.Executable.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)
                    && !b.Executable.StartsWith(@"\\", StringComparison.Ordinal) && !b.Executable.StartsWith("//", StringComparison.Ordinal)
                    && (b.Arguments is null || b.Arguments.Length <= 16 && b.Arguments.All(a => a is not null && a.Length <= 1024 && !a.Contains('\0'))),
                _ => false
            }) && (b.Kind == "builtin" || b.Value is null);
            if (!valid) throw new ArgumentException($"Invalid action for {b.Id}.");
        }
    }
    // Browser-visible metadata deliberately excludes executable paths, arguments and keys.
    static bool IdValid(string? id) => id is not null && Regex.IsMatch(id, "^[a-z][a-z0-9-]{0,31}$");
    static object[] Metadata(SystemButton[] buttons) => buttons.Select(b => (object)new { b.Id, b.Label, b.Icon, b.Kind, b.Builtin, b.Quick, b.Color }).ToArray();
    public object[] Public => Metadata(Buttons);
    public object[] PublicProfiles => (Profiles.Length == 0 ? [new ButtonProfile("default", "Default", Buttons)] : Profiles)
        .Select(p => (object)new { p.Id, p.Name, buttons = Metadata(p.Buttons) }).ToArray();
}

static class ShortcutKeys
{
    public static ushort[]? Parse(string text)
    {
        if (text.Length > 80) return null;
        var parts = text.Split('+', StringSplitOptions.TrimEntries);
        if (parts.Length is < 1 or > 5 || parts.Any(string.IsNullOrEmpty)) return null;
        var modifiers = new Dictionary<string, ushort>(StringComparer.OrdinalIgnoreCase) { ["Ctrl"] = 0x11, ["Alt"] = 0x12, ["Shift"] = 0x10, ["Win"] = 0x5B };
        var keys = new List<ushort>();
        foreach (var part in parts[..^1]) {
            if (!modifiers.TryGetValue(part, out var modifier) || keys.Contains(modifier)) return null;
            keys.Add(modifier);
        }
        string last = parts[^1].ToUpperInvariant();
        ushort key;
        bool function = last.StartsWith('F') && int.TryParse(last[1..], out int number) && number is >= 1 and <= 24;
        if (function) key = (ushort)(0x70 + int.Parse(last[1..]) - 1);
        else if (last.Length == 1 && char.IsAsciiLetterOrDigit(last[0])) key = last[0];
        else key = last switch { "SPACE" => 0x20, "ENTER" => 0x0D, "TAB" => 0x09, "ESCAPE" => 0x1B,
            "BACKSPACE" => 0x08, "DELETE" => 0x2E, "INSERT" => 0x2D, "HOME" => 0x24, "END" => 0x23,
            "PAGEUP" => 0x21, "PAGEDOWN" => 0x22, "LEFT" => 0x25, "UP" => 0x26, "RIGHT" => 0x27, "DOWN" => 0x28, "PRINTSCREEN" => 0x2C, _ => 0 };
        if (key == 0 || !function && keys.Count == 0 || key == 0x2E && keys.Contains(0x11) && keys.Contains(0x12)) return null;
        keys.Add(key);
        return keys.ToArray();
    }
}
