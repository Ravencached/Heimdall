# Troubleshooting

## Tablet cannot connect

Check the workstation address in Windows Setup, the selected Private network,
firewall scope and that Heimdall is running under the logged-in desktop account.
Use the exact HTTPS address shown by Setup. Reserve that address in your router.
The dashboard is expected to stop when its Windows user logs out.

For certificate errors, check the tablet clock, installed CA and matching address.
Transfer only the public tablet CA through a trusted local channel. Do not bypass
TLS errors or copy the server key/configuration. If Android asks for an unknown
credential-storage PIN, resolve the Android configuration or use a different
supported client. Heimdall does not require a recovery flash or root access.

## Pairing and disabled controls

Create a new ten-minute code after the pairing prompt appears. Codes are one-use.
A read-only pairing intentionally disables Windows controls; Clock Mode still
works. Check Setup Status and HUD Settings → Check providers for helper failures.
Keep the host and helper in the same standard-privilege interactive account.

## Missing hardware readings

Missing sensors are not zero. Unsupported, stale, unavailable and failed providers
are reported separately. Windows-only mode retains CPU load, RAM and volumes.
Standalone sensors can be limited without elevated hardware access; do not turn
off Windows driver protections for a reading. External mode can reuse an existing
compatible feed without another hardware poller. See [sensor mapping](sensors.md).

## FPS inactive or unavailable

Inactive means capture is running without an eligible active graphics process;
unavailable indicates capture configuration/permission/provider failure. Start or
focus the game and check provider status. PresentMon 2.5.1 is bundled and pinned.
An administrator may need to add the desktop user to **Performance Log Users**,
followed by logout/login. Do not elevate the web host to solve this. Protected
games and anti-cheat can prevent capture.

## Playback, HDR and custom buttons

Media apps must publish a Windows media session and expose the requested action.
Volume targets the Windows default output. HDR uses supported active displays and
observes their state; unavailable/unknown is distinct from off.

Edit assignments with Heimdall System Buttons on Windows. Removed IDs cannot be
invoked. Invalid configuration fails closed. A shortcut reaches the foreground
app, may be blocked by elevation, and reports dispatch as unverified; a held
modifier can produce keyboard busy. Application arguments are one literal argument
per line. Only local absolute `.exe` paths are supported. See [buttons](buttons.md).

## Startup, upgrade or removal

Validate manually before enabling startup. After an upgrade, start and validate,
then re-enable startup as documented. State and credentials are preserved and
backed up locally. Do not run two versions or two hardware pollers. To retire a
deployment, follow the [removal guide](QUICKSTART.txt), including its firewall/CA
and retained-state steps. Backups contain credentials; keep them local.

## Windows warning about the installer

The original installer is unsigned. The optional Ravencache self-signed installer
is not publicly trusted and does not prove an independently validated identity.
Review [signing and checksum verification](signing.md). Windows security policy
can still block either variant. No code-signing trust is installed automatically.

## Reporting a problem

Include the version, Windows edition/build, GPU, client Android/WebView/browser
version, steps and provider status. Setup exports allowlisted diagnostics; review
hardware names before attaching it. Never post keys, cookies, pairing codes,
host.json or unredacted runtime folders. Use the security-reporting instructions
for vulnerabilities instead of posting exploit details publicly.
