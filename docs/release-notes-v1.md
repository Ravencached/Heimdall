# Heimdall 1.0 — public beta

Heimdall turns a spare tablet into a companion screen for your Windows PC: live
hardware readings, game performance, media controls, HDR and the shortcuts you
actually use. Keep it beside your main display and give the awkward key combos
their own buttons.

## What's included

- CPU, GPU and RAM readings, temperatures, storage capacity and supported disk throughput.
- Current FPS, rolling average, 1% and 0.1% lows, and a frame-time graph in an expandable game panel.
- Media playback, volume, mute and HDR controls with observed Windows state.
- Up to four system buttons with your own labels and icons. Assign built-in controls, keyboard shortcuts or a local application from Windows.
- A dim, moving Clock Mode and an original animated protocol splash.
- Custom header and node names, timezone, idle delay and splash preference.
- Local HTTPS, pairing codes, read-only/control permissions and revocable sessions.
- A Windows installer, portable package and landscape Android client with a configurable workstation address.

The release theme is drawn in CSS and SVG. The private reference artwork and
video used during development are not part of the download.

## Getting started

Use Windows 11 x64 and an Android 9+ tablet with an updated WebView, or a compatible
Chromium browser. Both devices need access to the same local network.

1. Install under the Windows account you normally use, then open **Heimdall Setup**.
2. Choose the workstation's LAN address and sensor mode, configure the scoped firewall rule, and start Heimdall.
3. Follow the tablet certificate guide, open the HTTPS address and pair the display.
4. Open **Heimdall System Buttons** on Windows to assign your controls. Display preferences are under **Settings** on the HUD.
5. Enable startup after checking your installation. The dashboard runs while that Windows user is logged in.

The Windows download includes its .NET and setup runtimes. Node, the .NET SDK and
USB debugging are not required on end-user devices.

## Tested so far

The development PC and Fire HD 8 have been used for live telemetry, game FPS,
media and volume controls, HDR, pairing, fullscreen, splash and Clock Mode.
Startup and recovery are confirmed working on that setup, and FPS is reported
stable after the capture-selection fix.

Automated checks cover permissions, provider failures, sensor expiry/mapping,
frame statistics, configuration changes, app launch arguments, reconnect and
layouts at 1280×800, 1440×900 and narrow widths. Windows CI is passing.

Installation on a separate clean PC is still unverified. This is a beta because
one working system does not establish support for every GPU, sensor or tablet.

## Downloads and signatures

The current beta build is **1.0.0-rc.2**. The download set includes the Windows
installer, portable ZIP, Android APK, clean MIT source, screenshots and checksums.

An optional installer is **self-signed as Ravencache**. That signature identifies
the signing key and can detect changes to the signed file; it does not establish
an independently verified publisher identity or make Windows trust the download.
SmartScreen and other Windows protections may still warn or block it. The
original unsigned installer is also retained. Only the outer self-signed installer
is Authenticode-signed; the embedded Windows binaries and uninstaller retain their
existing signatures. The checksum manifest has a separate detached signature
covering the downloads. See **SIGNING.json** for the certificate fingerprint and scope.

The self-signed code certificate is separate from the local HTTPS CA used by
the tablet. No code-signing trust is installed automatically. There is no claim
of Microsoft certification or public CA verification.

## Known limits

Hardware readings depend on the sensors and permissions available on your system.
Unsupported readings are shown explicitly. Media controls need an application
that publishes a Windows media session. Game capture can be unavailable for
protected applications. A custom shortcut acts on the current foreground app;
Heimdall can report dispatch, but cannot verify what every application did with it.

Please include your version, Windows/GPU/client details and provider status when
reporting a problem. Review diagnostics before sharing; never upload pairing
codes, cookies, private keys or host.json.

[Screenshots](https://github.com/Ravencached/Heimdall/tree/main/docs/screenshots)
· [Setup guide](https://github.com/Ravencached/Heimdall/blob/main/docs/QUICKSTART.txt)
· [Report an issue](https://github.com/Ravencached/Heimdall/issues)

Heimdall's original code is MIT licensed. If it's useful to you, optional support
is at [Ko-fi / Ravencache](https://ko-fi.com/ravencache). No payment is required to
use the app or its controls.
