# Profiles and macro deck

Open Windows **Heimdall Companion → System buttons**, or the System Buttons Start
shortcut. It opens the profile/deck editor. Existing one-to-four-button files
remain supported and are migrated only when you save in the new editor.

Create up to eight named profiles, each with one to twelve buttons. At most four
buttons can be marked **Overview quick action**. All twelve appear in the tablet's
**Controls** layout. Select a profile using the HUD selector; that selection is
saved on each display independently. A removed selection falls back to the PC's
default profile. Profiles do not switch automatically with foreground apps.

Set each label, icon and optional hex accent. Add/remove/reorder buttons. Choose
Built-in, Shortcut, Application or Macro. Built-ins add **HDR on**, **HDR off**
and **volume-set (0–100%)** alongside the existing toggles and media actions.
Explicit HDR/volume actions read back state; unsupported or unverified results
are not reported as confirmed success. Hardware-specific checks remain necessary.

## Macro steps

Choose Macro, then Add step. Reorder or edit steps using the buttons below the
list. Available steps:

- Built-in Windows action, including explicit HDR on/off and volume set.
- Keyboard shortcut sent to the current Windows foreground app.
- Local `.exe` launch with one separate literal argument per line.
- Delay from 50 to 10,000 milliseconds.

Maximum 20 steps, 30 seconds of configured delays and 90 seconds of execution.
There are no loops, nested macros, mouse recording, arbitrary tablet-supplied
commands or automatic executions on profile selection. Clock Mode is local to
the tablet and cannot be a Windows macro step.

Macros execute sequentially in the standard-privilege interactive desktop helper.
Only one can run at a time across all displays/profiles. Other Windows actions
are blocked while it runs. The tablet shows progress and a Cancel macro button.
The Windows editor's **Save and test** runs the selected saved action and reports
progress; **Cancel macro** cancels an active run. No test is executed merely by
opening, importing or saving an editor file.

Failures stop the sequence. Unknown outcomes also stop by default. A shortcut
step can explicitly opt into continuing without verification, but the final
macro result remains **unknown**, even if later steps succeed. Starting a process
confirms a process launch, not readiness or completion of that application's work.

**A delay does not establish focus.** Shortcuts act on the current foreground
app. Starting an app does not guarantee it becomes foreground, and elevated apps
may reject input. Test your chosen sequences in their target applications.

Cancellation prevents later steps; it cannot undo completed steps or necessarily
interrupt an in-progress Windows call. Failed helper connections are uncertain,
not proof that nothing ran. A helper restart does not resume a macro. Editing or
removing its definition stops subsequent steps; runtime state is not durable.

## Storage, sharing and rollback

The Windows account's `buttons.json` stores the version-2 profile document. The
editor validates with the same shared policy used by host/helper, saves atomically
and retains previous files in `button-backups`. The tablet receives only profile
and button metadata, never step definitions, executable paths or arguments; it
sends a button ID and profile ID. Control pairing and CSRF remain required for
starting/cancelling Windows actions. Read-only displays can still use Clock Mode.

Deck export/import is deliberately separate from appearance packs. Exported decks
contain executable assignments and local paths/arguments. Never put credentials
in arguments. Imports require review and do not execute anything automatically.
Diagnostics continue to exclude assignment files. Only import trusted decks and
review every executable, argument and shortcut before saving/testing.

When downgrading to RC4 or earlier, restore a prior **legacy array** button file
from your backup first. Those versions cannot read the new profile document.
Without such a restore, the old host correctly treats the new schema as invalid
and disables configured buttons. Pairings and appearance preferences are separate.

No new shortcuts, launches or macros are assigned to an existing installation
automatically. The existing HDR/Clock buttons and your custom assignments remain.
