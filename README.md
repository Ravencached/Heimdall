# Heimdall

A Windows telemetry and control dashboard for the tablet beside your main screen.
See hardware readings and game performance, control media and HDR, and give the
shortcuts you actually use their own buttons.

**Public beta — 1.0.0-rc.5.** Tested on the development PC and Fire HD 8, with
Windows CI and automated checks. Startup, recovery and current FPS are confirmed
on that setup. Installation on a separate clean PC is still unverified.

![Heimdall Overview](docs/screenshots/overview.png)

[F-Droid preparation](docs/f-droid.md) · [Android / Google Play preparation](docs/google-play.md) · [Privacy policy](docs/privacy.md) · [Macro deck guide](docs/macros.md) · [QR linking guide](docs/qr-linking.md) · [Appearance and layout guide](docs/appearance.md) · [Beta testing and compatibility](docs/beta-testing.md)

## Download

| Download | Use |
| --- | --- |
| [Windows installer, self-signed as Ravencache](https://github.com/Ravencached/Heimdall/releases/download/v1.0.0-rc.5/Heimdall-1.0.0-rc.5-Setup-win-x64-self-signed.exe) | Recommended setup path; Windows trust warnings are still expected |
| [Original unsigned installer](https://github.com/Ravencached/Heimdall/releases/download/v1.0.0-rc.5/Heimdall-1.0.0-rc.5-Setup-win-x64.exe) | Same installer payload without the outer self-signature |
| [Portable Windows ZIP](https://github.com/Ravencached/Heimdall/releases/download/v1.0.0-rc.5/Heimdall-1.0.0-rc.5-portable-win-x64.zip) | Extract, then run `tools/pwsh/pwsh.exe -NoProfile -File scripts/Heimdall-Setup.ps1` |
| [Android APK](https://github.com/Ravencached/Heimdall/releases/download/v1.0.0-rc.5/Heimdall-1.0.0-rc.5-Android.apk) | Landscape immersive client, Android 9+; sideloaded, not a Play Store release |

**Android-only RC6 candidate:** [source-built APK and verification](https://github.com/Ravencached/Heimdall/releases/tag/android-v1.0.0-rc.6). Prepared for F-Droid reproducible-build review; not listed in F-Droid or Google Play. Windows RC5 remains current.

[All downloads and checksums](https://github.com/Ravencached/Heimdall/releases/tag/v1.0.0-rc.5)
· [Release notes](docs/release-notes-rc5.md) · [Screenshots](docs/screenshots/README.md)

The optional Ravencache signature identifies a signing key, not an independently
verified publisher. Windows may still warn or block the download. Only that outer
installer is Authenticode-signed. Other downloads are covered by a separately
signed SHA-256 manifest. No signing trust is installed automatically.
[Signature scope and verification](docs/signing.md).

[Watch the 30-second UI tour](https://github.com/Ravencached/Heimdall/releases/download/v1.0.0-rc.5/Heimdall-tour.mp4) — recorded UI examples; no Windows actions are invoked.

## What it does

- CPU/GPU/RAM readings, temperatures, storage capacity and supported throughput.
- Current/rolling FPS, 1% and 0.1% lows, and an expandable frame-time chart.
- Windows media playback, volume, mute and observed HDR state.
- Eight profiles, twelve-button Controls deck, four Overview quick actions, labels/icons/colors and multi-step macros.
- Four layouts: Overview, Gaming, Compact and a dedicated Controls deck.
- Six palettes, real PNG frames, custom image frames and shareable appearance packs.
- Connection health and reconnect, plus custom names, timezone, Clock Mode and splash.
- Local QR linking, HTTPS, read-only/control permissions and revocable sessions. Certificate trust is still required.

The release includes generated PNG frame artwork and a code-drawn splash. There are no dead navigation
tabs or unassigned control placeholders. Screenshots use recorded readings from
the development PC and disclose presentation examples.

## Requirements and first run

Use **Windows 11 x64**, one interactive desktop account, and a Private local LAN.
The tablet needs Android 9+ with an updated WebView, or a Chromium-based browser
(80+). The Windows download bundles .NET and its management PowerShell runtime;
Node and the SDK are not required to use it.

1. Install under the Windows account you normally use. Open **Heimdall Companion**.
2. Choose a reserved LAN IPv4 address, header/node defaults and a collector mode.
3. Configure the scoped firewall rule, start Heimdall and follow the tablet CA guide.
4. Open the workstation HTTPS address on the tablet and enter a locally generated pairing code.
5. Use **Heimdall System Buttons** on Windows for button assignments. Use HUD **Settings** for display preferences. Enable startup after checking your installation.

[Full setup, upgrade, rollback and removal guide](docs/QUICKSTART.txt)

The local HTTPS CA and the self-signed code certificate are separate. Never copy
`server.pfx` or `host.json` to another device. Heimdall does not require rooting a
tablet, changing its global sleep/security settings or bypassing certificate errors.

## Limits and troubleshooting

Hardware readings depend on sensors and privilege; missing metrics are explicit.
Windows-only mode works without a hardware collector. An existing compatible feed
can be reused to keep one poller. Some ETW capture setups require Performance Log
Users membership and a fresh login; the web host/helper remain standard privilege.

Media playback buttons need an app that publishes a Windows media session.
Custom shortcuts target the foreground Windows app; dispatch does not prove the
app handled the shortcut. The host is available while its Windows user is logged
in. Protected games, unsupported sensors and other GPU/tablet combinations need
individual validation.

[Troubleshooting](docs/troubleshooting.md) · [Sensor mapping](docs/sensors.md)
· [Button configuration](docs/buttons.md) · [Acceptance record](docs/v1-acceptance.md)

## Build and contribute

Clone this repository on Windows x64 with PowerShell 7.5+, .NET 10 SDK and
Node 20.19+ (Node 22 recommended), then run:

```powershell
pwsh -File scripts/Build-HeimdallRelease.ps1
```

Build tools are downloaded from official sources and checked against pinned
hashes. Source ZIP builds include a snapshot identity when Git history is absent.
See [release engineering](docs/release.md) and [contributing](CONTRIBUTING.md).

## Support

Email bugs and feature requests to **[Dev@ravencache.dev](mailto:Dev@ravencache.dev)**, including
your version, Windows/GPU/client details and provider status. Review diagnostics
before sharing. Follow [SECURITY.md](SECURITY.md) for security reports.

Original Heimdall code is [MIT licensed](LICENSE). Dependencies retain their own
[licenses and notices](THIRD-PARTY-NOTICES.md). Optional support is at
[Ko-fi / Ravencache](https://ko-fi.com/ravencache). No payment unlocks or subscriptions.
