using System.Text.Json;
using System.Text.RegularExpressions;

record SystemButton(string Id, string Label, string Icon, string Kind, string? Builtin = null,
    string? Shortcut = null, string? Executable = null, string[]? Arguments = null);
record ButtonCatalog(SystemButton[] Buttons, string? Error = null)
{
    public static readonly string[] Icons = ["screen", "clock", "game", "music", "volume", "mute", "settings", "home", "disk", "network", "services", "history", "keyboard", "launch"];
    public static readonly string[] Builtins = ["hdr", "clock", "volume-up", "volume-down", "mute", "previous", "play-pause", "next"];
    public static readonly SystemButton[] Defaults = [new("hdr", "HDR", "screen", "builtin", "hdr"), new("clock", "CLOCK MODE", "clock", "builtin", "clock")];
    public static ButtonCatalog Load(string path)
    {
        try {
            using var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            if (file.Length > 65536) throw new InvalidDataException();
            var buttons = JsonSerializer.Deserialize<SystemButton[]>(file, new JsonSerializerOptions(JsonSerializerDefaults.Web)) ?? throw new InvalidDataException();
            Validate(buttons);
            return new(buttons);
        } catch (Exception ex) when (ex is FileNotFoundException or DirectoryNotFoundException) {
            return new(Defaults);
        } catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException or ArgumentException) {
            return new([], "button_configuration_invalid");
        }
    }
    public static void Validate(SystemButton[] buttons)
    {
        if (buttons.Length is < 1 or > 4 || buttons.Select(b => b?.Id).Distinct(StringComparer.Ordinal).Count() != buttons.Length)
            throw new ArgumentException("Choose one to four buttons with unique IDs.");
        foreach (var b in buttons) {
            if (b is null || b.Id is null || !Regex.IsMatch(b.Id, "^[a-z][a-z0-9-]{0,31}$")
                || string.IsNullOrWhiteSpace(b.Label) || b.Label.Length > 20 || b.Label.Any(char.IsControl) || !Icons.Contains(b.Icon))
                throw new ArgumentException("Check the button ID, label (1–20 characters) and icon.");
            bool valid = b.Kind switch {
                "builtin" => Builtins.Contains(b.Builtin) && b.Shortcut is null && b.Executable is null && b.Arguments is null,
                "shortcut" => b.Shortcut is not null && ShortcutKeys.Parse(b.Shortcut) is not null && b.Builtin is null && b.Executable is null && b.Arguments is null,
                "application" => b.Builtin is null && b.Shortcut is null && b.Executable is { Length: > 0 and <= 260 }
                    && Path.IsPathFullyQualified(b.Executable) && b.Executable.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)
                    && !b.Executable.StartsWith(@"\\", StringComparison.Ordinal) && !b.Executable.StartsWith("//", StringComparison.Ordinal)
                    && (b.Arguments is null || b.Arguments.Length <= 16 && b.Arguments.All(a => a is not null && a.Length <= 1024 && !a.Contains('\0'))),
                _ => false
            };
            if (!valid) throw new ArgumentException($"Invalid action for {b.Id}.");
        }
    }
    // Browser-visible metadata deliberately excludes executable paths, arguments and keys.
    public object[] Public => Buttons.Select(b => (object)new { b.Id, b.Label, b.Icon, b.Kind, b.Builtin }).ToArray();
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
