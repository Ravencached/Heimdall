# v1 release engineering

Version: **1.0.0-rc.2 public beta**. The development machine has passed the
documented checks; clean-machine rollout and other hardware remain unverified.

## Supported scope

Windows 11 x64, a single interactive Windows account, a Private LAN, HTTPS and
one hardware poller. Windows 10, ARM Windows, Windows services/session 0, Internet
exposure, multiple concurrent desktop users and root-based Android certificate
workarounds are outside v1. Android 9+ or a modern browser is required. Browser
fullscreen requires a user gesture; the Android app provides immersive mode.

The host/session helper and default collector run at standard privilege. Some
LHM sensors need elevated hardware access and can be unavailable in this mode.
Do not schedule a SYSTEM task pointing at user-writable installed binaries.
Do not disable Windows driver/security protections to obtain a missing metric.
An existing trusted collector can supply the structured feed without a second poller.

ETW capture can require membership in the built-in **Performance Log Users**
group (SID S-1-5-32-559). An administrator may add the intended user in Computer
Management > Local Users and Groups; log out/in to obtain a fresh token. This is
optional; telemetry works when capture is unavailable. Do not elevate the web host.

## Build

Use PowerShell 7.5+, Node 20.19+ and .NET 10 SDK on Windows x64. Run
`pwsh -File scripts/Build-HeimdallRelease.ps1`. Dependencies are SHA-256 pinned
in `packaging/dependencies.json`. First run downloads tools from official GitHub
releases. Self-contained .NET publishes need no runtime installation on recipients.
Each release uses a fresh `runtime/releases/<version>/package` directory; failed
builds must be moved aside before retrying to avoid stale files entering artifacts.

Build the Android APK with `scripts/Build-HeimdallAndroid.ps1`. Preserve the local
signing key securely; never put it or its password in GitHub. Android APK updates
must retain the signing identity and increment versionCode. This build currently
targets API 28 for sideloading legacy tablets, not Play Store publication.

The installer uses Inno Setup 6.6.1. It is per-user, records an uninstaller, and
does not silently grant privileges or start LAN listeners. Setup offers deliberate
configuration/start/firewall/startup actions. UAC applies only to the scoped
firewall change. Installer execution-policy overrides are not used.

Release content is built with `VITE_RELEASE_THEME=true`: only generated index and
assets are copied. The private raster/video assets never enter the package.
`manifest.json` hashes every payload file; `SHA256SUMS.txt` hashes downloadable
artifacts. These hashes detect corruption; they do not replace a trusted signature.
The original installer is unsigned. The optional Ravencache self-signed variant
signs only the outer installer and does not establish public Windows trust.
See [signing](signing.md) for scope, certificate fingerprint and detached checksum verification.

## Upgrades, identity and rollback

State schema 1 is under `%LOCALAPPDATA%\Heimdall` with user/SYSTEM ACLs on new
release configurations. Upgrades preserve it. The installer invokes BeforeUpdate
to stop only its own binaries, remove its v1 tasks and back up configuration and
credentials. Setup must re-enable tasks after validation. An interrupted update
can be repaired by rerunning the same installer. Inno rolls back file installation
errors, but startup tasks must be re-enabled manually.

Keep the previous verified installer. Rollback reinstalls those binaries and uses
the preserved schema-1 state. Restore a state backup only while all components
are stopped, preserving ACLs; restoring devices.json can restore previously revoked
sessions, so revoke and pair anew if revocation history is uncertain. Backups
contain private keys and must remain local and protected.

Changing the workstation IP needs a new certificate with a matching SAN. Stop
Heimdall, back up the state folder, move host.json/server.pfx/CA/devices.json out
of the active folder, rerun Configure, install the new CA on clients and pair again.
Remove the old CA after the new deployment is verified. Do not hand-edit the
origin alone. Reserve the LAN IP to avoid routine address changes. Server certificates
expire after one year; renew ahead of expiry using the same documented process.

Release tasks are named `Heimdall v1 ...`; setup preserves existing configuration.
If migrating a manual/development installation, stop it and back up its local
state first. Do not run both versions or start a second hardware collector.
Legacy deployments without schema 1 require intentional migration before the
release management script will start them.

## Acceptance gates

- Automated: frontend type/build, dependency audit, frame statistics/selection,
  preferences, stale sensor feed, pairing/read-only/control authorization, CSRF,
  origin/host checks, revocation, SSE reconnect, action failures and layout at
  1280×800, 1440×900 and narrow width.
- Package: manifest integrity, forbidden assets/secrets, self-contained executables,
  installer compilation, isolated install/upgrade/uninstall, preserved configuration,
  setup form and uninstaller registration. An isolated directory on the development
  machine is not a substitute for a fresh Windows VM.
- Hands-on in one session: actual AMD game launch/focus/exit, media session and every
  enabled action, direct Windows state changes, HDR affected displays, actual tablet
  sleep/wake/Wi-Fi recovery, backend restart, reboot and login/logout.
- A fresh Windows account/VM plus another hardware combination remains a stable-v1
  gate. The public beta explicitly carries that unverified scope. Record unsupported
  metrics rather than inventing values.

## Public source and publication

This repository starts from an audited source snapshot, with no imported private
history, runtime state, signing keys or private raster/video assets. The release
theme is code drawn by default, even for local source builds. Screenshots are
captured readings with disclosed generic labels and example assignments.

Use a clean committed tree for release builds. Source archives carry a
SOURCE_SNAPSHOT.json identity when Git history is absent; their dirty status is
unknown rather than falsely reported clean. The existing RC2 Windows/APK binaries
remain unchanged. Their original application source revision is recorded in
SOURCE_SNAPSHOT.json; public packaging/default-theme/docs changes do not add
Windows functionality. Source archives include the current public documentation.

Publish beta versions as prereleases, retain third-party notices, and verify
uploaded downloads against the independently pinned signing key and file hashes.
Never put signing private keys, pairing state, server keys or local diagnostics
into source or release archives.
