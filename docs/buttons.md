# System buttons

RC5 adds a [profile and macro deck editor](macros.md): up to eight profiles, twelve
buttons per profile, four Overview quick actions, multi-step macros, colors,
progress and cancellation. The new editor replaces the normal four-position UI;
the legacy array format below remains supported. Use the macro guide for current
setup, sharing and downgrade instructions.

Open **Heimdall System Buttons** from Windows Start, or **Heimdall Setup → System
buttons**. Development installations can run
`pwsh -File scripts/Edit-HeimdallButtons.ps1` from the project root.

Choose one to four positions. Each has an enabled checkbox, a label (up to 20
characters), an icon and an action type. Disabled positions disappear. The default
panel has HDR and Clock Mode; there are no dummy Game Mode or Display buttons.
Assign positions in the order you want them to appear. Save applies across all
paired displays for this Windows account, normally within one second. The host
and helper do not need restarting after assignment changes.

- **Built-in:** HDR, Clock Mode, volume up/down, mute, previous, play/pause or next.
  Windows actions follow current capability and pairing permissions. Clock Mode
  is local to the display and also works in read-only sessions.
- **Keyboard shortcut:** Ctrl, Alt, Shift and/or Win plus a letter, digit, F1–F24
  or supported navigation key. Unmodified function keys are allowed. Examples:
  `Ctrl+Shift+M`, `Win+Alt+B`, `F13`. The shortcut reaches the current Windows
  foreground application. Elevated apps may ignore injected input. Successful
  dispatch reports an unverified result because Heimdall cannot observe what an
  arbitrary app did with a shortcut. Held modifiers are reported as keyboard busy.
- **Application:** select a local absolute `.exe` path. Optional arguments are
  entered one per line and passed as separate literal arguments. The app runs as
  the standard desktop user. Heimdall reports that a process started; it does not
  claim that the application's own work completed.

Assignments live in `%LOCALAPPDATA%\Heimdall\buttons.json`. They are configured
locally on Windows, not through a web endpoint. The browser receives only IDs,
labels, icons, action types and built-in names, never application arguments or
executable paths. Requests contain the ID alone. Both the host and desktop helper
resolve it against local configuration. Removing an ID prevents later execution;
invalid configuration fails closed and the HUD points back to Windows Setup.
There is no shell command assembled from tablet input.

Manual configuration example:

```json
[
  { "id": "hdr", "label": "HDR", "icon": "screen", "kind": "builtin", "builtin": "hdr" },
  { "id": "voice", "label": "VOICE MUTE", "icon": "keyboard", "kind": "shortcut", "shortcut": "Ctrl+Shift+M" },
  { "id": "notes", "label": "NOTES", "icon": "launch", "kind": "application", "executable": "C:\\Windows\\System32\\notepad.exe", "arguments": [] },
  { "id": "clock", "label": "CLOCK MODE", "icon": "clock", "kind": "builtin", "builtin": "clock" }
]
```

The example is illustrative; no shortcut or application is preassigned for you.
IDs must be unique lower-case letters/digits/hyphens starting with a letter, up to
32 characters. Supported icons are screen, clock, game, music, volume, mute,
settings, home, disk, network, services, history, keyboard and launch. Do not put
passwords into application arguments. The assignments are included in local
upgrade backups, preserved on uninstall/reinstall, and excluded from diagnostics.
