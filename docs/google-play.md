# Android / Google Play preparation

Status: engineering candidate, not submitted or Play-approved. December 1, 2026.

## Build and signing

Run `scripts/Initialize-HeimdallAndroidStoreTools.ps1`, then `scripts/Build-HeimdallAndroid.ps1 -Bundle`. A JDK 17 or newer is also required in the existing Android toolchain, or pass `-JavaHome` explicitly. The initializer pins Google platform 36 revision 2, build tools 36.0.0 and bundletool 1.18.3 and checks their published hashes. Downloads stay under ignored `runtime/android/toolchain`.

Outputs: `runtime/android/Heimdall.apk` for sideloading and `runtime/android/Heimdall.aab` for Play. Target API 36; minimum Android 9 / API 28. Current development build: version code 8, version name 1.0.0-rc.7, including legacy Fire rendering compatibility. The published F-Droid reproducible reference remains RC6/code 7. The package remains `local.heimdall.kiosk` to preserve existing installs; package IDs cannot be changed after publication. Review this ID before the first Play upload. Test builds use a different package and cannot be bundled for publication.

The existing local signing key signs both outputs. Keep the key and password private, backed up securely, and out of source/releases. A self-signed Android signing certificate is normal; a publicly trusted Windows-style signing certificate is not required. Play App Signing still needs configuration in the developer account. To keep sideload-to-Play upgrades possible, arrange the same app-signing key through Play's supported key import process. Upload-key signing alone does not establish that continuity. Never upload the local keystore as a release asset.

## Store listing draft

Name: **Heimdall: PC Dashboard**

Short description: **Turn your phone or tablet into a live Windows dashboard and control deck.**

Full description:

Give your Windows PC a companion screen. Heimdall turns an Android phone or tablet into a live hardware dashboard and customizable control deck over your own network.

- See CPU, memory, storage and supported hardware sensors.
- Follow game FPS and frame-time statistics when the PC capture provider supports them.
- Control media playback, volume and supported Windows HDR displays.
- Build button profiles and macros in the Windows companion.
- Personalize the header, colors, frames, layout and clock.
- Use portrait or landscape on phones and tablets.

Requires the free Heimdall Windows companion, a reachable network and HTTPS setup. This app displays and controls your paired PC; it does not measure your phone's hardware. Sensor, game-capture and HDR availability depend on your PC and configuration. Optional camera access scans a PC linking QR; manual entry and image import are also available. Pairing permissions determine whether a device can only view readings or also control Windows. No subscription is required.

Source and Windows download: https://github.com/Ravencached/Heimdall

Support: Dev@ravencache.dev

Suggested category: Tools. No ads or paid feature unlocks. Do not claim every Windows machine, every game or every sensor is supported. Age/content-rating and target-audience questionnaires must reflect the actual app and publisher choices.

## Reviewer access

App access requires a Windows PC companion and a reachable HTTPS connection. Provide installation instructions from the public repository, a video demonstrating linking and controls, and disclose the PC/certificate prerequisites in App access. Do not provide Ygg's private IP, personal pairing credentials, device sessions or certificates. A QR or code expires and cannot serve as persistent reviewer access. Before submission, arrange a repeatable review environment or a clearly labeled offline demonstration and test it with an independent reviewer. The current app includes offline setup/privacy help but does not include an offline telemetry demo. This is a remaining review-readiness item.

The setup screen offers **Setup, privacy & support**, manual address entry and **Scan PC QR**. QR scanning only requests camera permission when selected. No permission is needed for manual address entry. The app rejects certificate errors instead of providing a bypass.

## Privacy / Data safety worksheet

The public privacy policy is available at https://github.com/Ravencached/Heimdall/blob/main/docs/privacy.md (verified HTTP 200 without login). It names Heimdall and Ravencache and provides the support address. Verify Play Console accepts this URL; a branded static HTML policy page can replace it if needed.

Inventory for the account owner's final questionnaire:

| Flow | Destination | Handling |
| --- | --- | --- |
| PC address, pairing/session cookie, appearance | Local Android app/WebView | App storage; removed by clearing storage |
| Pairing request and authorized control actions | User-selected Windows PC | HTTPS; stored/processed by companion |
| PC sensor/game/process/media state | Paired phone/tablet | HTTPS; displayed to authorized users |
| Camera frames | On-device decoder | Optional; no upload or persistence |
| Chosen QR/appearance files | On-device import | User-selected documents only |
| Exported appearance pack | User-selected destination | User-controlled file |
| Voluntary reports/email | GitHub or support mailbox | User-initiated; review before sharing |
| Optional support link | Ko-fi in external browser | External service's privacy/payment rules |

Do not automatically answer “no data collected” merely because Ravencache has no cloud backend: Play's definition of off-device transfer and the app's controlled WebView apply. Review each flow against the current form, including exemptions for user-initiated transfers. The developer account owner must attest to the final answers. There are no ad identifiers, ad SDKs or analytics SDKs in the launcher. Camera is not needed for core manual linking. Local-network access on future Android targets needs reevaluation; do not add location permissions for discovery that is not implemented.

Ko-fi must remain optional with no goods, feature unlocks or rewards. Google's tip exception has specific conditions (100% to creator and no digital content/service benefit); verify the actual Ko-fi configuration and current policy before submission. Do not describe ordinary support as a tax-deductible donation. If the exception cannot be established, remove the in-app external payment link for the Play distribution before submitting; GitHub distribution can retain it.

## Remaining publication gates

1. Register/verify the Play developer account and pay its fee, if not already done.
2. Choose Play App Signing key continuity, upload the AAB to internal testing and review automated reports.
3. Test actual modern Android phones (rotation, display cutouts, gesture navigation, keyboard, camera, reconnect, background/resume and file picker). Current Fire tablet testing cannot prove API 36 runtime behavior.
4. Supply reviewer access/demo and review the prepared store artwork: `docs/screenshots/play-icon.png` (512×512), `play-feature.png` (1024×500), and `play-phone-overview.png` / `play-phone-controls.png` (1080×2160). The feature graphic includes an existing measured public screenshot; phone screenshots show actual responsive UI with explicitly labeled DEMO/Example data and blocked controls. They are presentation examples, not phone hardware benchmarks. Regenerate with `node scripts/Prepare-HeimdallStoreAssets.mjs` while the local preview runs. Exclude personal reference artwork/video.
5. Publish the policy, finish Data safety/App access/content questionnaires and resolve the Ko-fi policy assessment.
6. For new personal accounts subject to Google's rule, recruit at least 12 opted-in testers for 14 continuous days, then apply for production access. This requirement is not completed by local automated checks.

Sources: [target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878), [custom AAB build](https://developer.android.com/build/building-cmdline), [Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756), [testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465), [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469), [payments](https://support.google.com/googleplay/android-developer/answer/10281818).
