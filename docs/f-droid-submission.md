# F-Droid submission draft

Prepared for manual submission; no message or merge request has been sent.

## Proposed title

New app: Heimdall — Windows companion dashboard and control deck

## App and upstream

- App ID: `local.heimdall.kiosk`
- Android version: `1.0.0-rc.6`, version code `7`, minimum API `28`, target API `36`.
- Public source: https://github.com/Ravencached/Heimdall
- License: MIT application code; Apache-2.0 ZXing decoder, compiled from source. Notices included in the APK.
- Contact: Dev@ravencache.dev
- Donation: https://ko-fi.com/ravencache, already declared by upstream in the public project; unlocks no content or features.
- Native features: optional local camera QR decode, link validation and handoff, document import/export, immersive screen handling and device-local settings.

Heimdall displays readings from, and sends authorized actions to, a user's own Windows companion. The companion's source is in the same public repository. It requires a reachable HTTPS PC address and local pairing; the Android client includes no advertising, analytics SDKs, Firebase or Google Play Services. It does not require a Google account or a developer-operated telemetry service.

Windows itself is proprietary. Please assess the platform dependency, native-wrapper functionality and any applicable anti-feature labels. The project is a young public beta with a working PC/Fire HD 8 deployment and automated checks; no broad independent user base or three-month development history is claimed.

## Files for fdroiddata

Copy `packaging/fdroid/local.heimdall.kiosk.yml` to `metadata/local.heimdall.kiosk.yml` and `packaging/fdroid/srclibs/HeimdallZXing.yml` to `srclibs/HeimdallZXing.yml`.

The recipe pins public app commit `b6511c29c4780dde1e94badaee669a1feebb4865` and ZXing commit `f0f1a94439db0300ff0c4618f4e0a41aa630aeac`. It uses Python, a FLOSS JDK 17+ and Android SDK platform 36/build tools 36.0.0, without Gradle, Node, .NET, private signing keys or Maven binaries. Android SDK provisioning must be available in the build environment.

The build is intentionally disabled in the submission draft until official buildserver validation and review. CI removes that field in an isolated copy only, scans source with failure exit codes and builds without `--force` or scanner exemptions. Full instructions and run links are in `docs/f-droid.md`. Store text, PNG graphics and screenshots are provided in `fastlane/metadata/android/en-US`. Screenshots marked DEMO use example readings, not claimed benchmarks.

## Developer-signature route

Reference: https://github.com/Ravencached/Heimdall/releases/tag/android-v1.0.0-rc.6

The recipe's `Binaries` URL and allowed certificate fingerprint declare the developer-signed reference route, intended to retain signing continuity with GitHub APK installs. The local signature-copy reconstruction is byte-identical. The independent [F-Droid published-binary comparison](https://github.com/Ravencached/Heimdall/actions/runs/46739416124) passed, including verification of the allowed signing-certificate fingerprint. This is in addition to same-runner repeated unsigned builds.

No private key is supplied or requested. Official repository acceptance and published-client installation/update checks remain outstanding. Keep this draft accurate if the APK, source pin, version or verification status changes.
