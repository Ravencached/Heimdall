# Heimdall 1.0.0-rc.5 — Profiles and macros

- Eight named profiles, twelve buttons per profile, four Overview quick actions.
- Per-display profile selection and a responsive Controls deck.
- Windows editor for labels, icons/colors, ordered macro steps, testing and
  separately reviewed deck import/export.
- Sequential application, shortcut, built-in and delay steps; explicit HDR on/off
  and volume set with observed-state checks.
- Progress, cancellation, duplicate-run protection, stop-on-failure/unknown and
  configuration-change invalidation. No automatic macro execution on upgrade.
- Legacy assignments remain compatible; saving in the new editor migrates to
  schema 2 with a backup. Restore a legacy backup before downgrading to RC4.

Shortcuts target the foreground app. A launch/delay does not establish focus.
Unverified shortcuts remain unknown; continuing past one requires explicit opt-in.
Cancellation cannot undo completed actions. Macros do not resume after restart.

Local automated and isolated helper tests cover sequencing, profiles, metadata
redaction, cancellation, failures and responsive layouts. Custom shortcuts/apps
need validation in the user's chosen targets. Additional PC/GPU/tablet combinations
and fresh-machine installation remain unverified. QR certificate trust is still
required; physical camera QR scanning remains unverified.
