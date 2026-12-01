# External beta testing

The development PC and Fire HD 8 are verified examples, not a universal hardware
claim. A separate clean Windows installation and additional GPU/client testing
remain outstanding. No testers have been recruited automatically.

Invite 5–10 people who already own a Windows 11 x64 PC and a spare tablet. Give
them the release page and Quick start without live coaching initially. Ask before
collecting screenshots, device details or diagnostics. Do not request keys,
pairing codes, cookies, host.json or server.pfx.

Send bug reports, feature requests and beta feedback to **[Dev@ravencache.dev](mailto:Dev@ravencache.dev)**. Include the Heimdall version, PC/GPU and tablet/WebView versions, steps, and expected/observed behavior. Review diagnostics before attaching them.

Record:

| Measure | What to capture |
| --- | --- |
| First-run completion | Installed → trusted connection → first live dashboard |
| Time to first dashboard | Minutes, including certificate setup |
| Assistance | Step where instructions or personal help were required |
| Compatibility | Windows build, GPU, Android/WebView or browser version |
| Return visit | Reconnect after PC restart, tablet sleep/wake and Wi-Fi recovery |
| Continued use | Used again the following day and after one week |
| Main value | Which readings/actions they actually use |
| Friction | Most confusing message or step; one improvement they would choose |

Suggested beta exit targets: at least 8 of 10 finish first run, a median under
10 minutes, no unexplained permission/security changes, and successful restart
and reconnect for every supported test combination. These are proposed targets,
not results. Investigate failures before claiming broader support.

## Compatibility record

| Combination | Evidence |
| --- | --- |
| Development Windows PC / AMD GPU / Fire HD 8 | Existing owner acceptance for readings, FPS, controls, startup and recovery |
| Fresh Windows installation | Unverified |
| Additional AMD, NVIDIA, Intel GPU systems | Unverified |
| Other Android/WebView versions | Unverified |
| iOS/Safari | Unsupported/unverified; no native client |

## Remaining onboarding engineering

The companion groups setup and explains each step, but still requires a local
CA and manual address. Native certificate pinning and authenticated device discovery
are not implemented. QR linking now removes address/code typing while retaining certificate trust. They need protocol design, hostname/key
rotation tests and adversarial validation before replacing certificate setup.
Do not replace TLS verification with a trust-all certificate handler.
