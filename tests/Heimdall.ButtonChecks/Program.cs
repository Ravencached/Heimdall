using System.Text.Json;
using System.Runtime.InteropServices;
if (args.Length >= 2 && args[0] == "--marker") {
    File.WriteAllText(args[1] + ".tmp", JsonSerializer.Serialize(args.Skip(2)));
    File.Move(args[1] + ".tmp", args[1], true);
    return;
}
void Require(bool value, string message) { if (!value) throw new Exception(message); }
foreach (string shortcut in new[] { "Ctrl+Shift+M", "Win+Alt+B", "F13", "Ctrl+PageDown", "Alt+F4" })
    Require(ShortcutKeys.Parse(shortcut) is not null, "Valid shortcut rejected: " + shortcut);
foreach (string shortcut in new[] { "", "A", "Ctrl+Ctrl+A", "Ctrl+Alt+Delete", "Ctrl++A", "Ctrl+F25", "Ctrl+cmd.exe", "Ctrl+A+B" })
    Require(ShortcutKeys.Parse(shortcut) is null, "Invalid shortcut accepted: " + shortcut);
var folder = Path.Combine(Path.GetTempPath(), "Heimdall-Buttons-" + Guid.NewGuid().ToString("N"));
Directory.CreateDirectory(folder);
var file = Path.Combine(folder, "buttons.json");
Require(ButtonCatalog.Load(file).Buttons.Length == 2, "Missing file uses real defaults");
File.WriteAllText(file, "{broken");
Require(ButtonCatalog.Load(file) is { Error: not null, Buttons.Length: 0 }, "Invalid configuration must fail closed");
var app = new SystemButton("launch", "Launch", "launch", "application", Executable: Path.Combine(Environment.SystemDirectory, "notepad.exe"), Arguments: ["literal argument"]);
File.WriteAllText(file, JsonSerializer.Serialize(new[] { app }));
var catalog = ButtonCatalog.Load(file);
Require(catalog.Error is null && catalog.Buttons.Length == 1, "Application policy rejected");
Require(!JsonSerializer.Serialize(catalog.Public).Contains("notepad.exe"), "Browser metadata leaked executable");
foreach (var invalid in new[] {
    app with { Executable = "relative.exe" }, app with { Executable = @"\\server\share\app.exe" },
    app with { Executable = @"C:\script.cmd" }, app with { Kind = "shell" }, app with { Icon = "javascript" },
    app with { Label = new string('x', 21) }, app with { Id = "../launch" }, app with { Shortcut = "F13" }
}) {
    File.WriteAllText(file, JsonSerializer.Serialize(new[] { invalid }));
    Require(ButtonCatalog.Load(file).Error is not null, "Invalid button accepted: " + invalid);
}
File.WriteAllText(file, JsonSerializer.Serialize(new[] { app, app }));
Require(ButtonCatalog.Load(file).Error is not null, "Duplicate IDs accepted");
var inputType = typeof(Input).GetNestedType("KeyInput", System.Reflection.BindingFlags.NonPublic)!;
Require(Marshal.SizeOf(inputType) == (Environment.Is64BitProcess ? 40 : 28), "SendInput ABI size incorrect");
Console.WriteLine("Button policy, defaults/fail-closed reload, metadata redaction, shortcut parsing and SendInput ABI passed.");
