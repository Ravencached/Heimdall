# Android store candidate validation

December 1, 2026; version code 7 / 1.0.0-rc.6. Not submitted to Google Play.

- Production APK signature verified; signed AAB validated by bundletool 1.18.3 and jarsigner.
- Bundletool generated a universal APK from the AAB, signed with the existing local key; its APK signature verifies.
- Binary manifest checks passed: API 36 target, API 28 minimum, unchanged package, no forced orientation, camera/autofocus optional, no cleartext traffic or Android backup. No native libraries are present; no NDK ABI/page-size compatibility is claimed or needed by this build.
- TypeScript/Vite build and PowerShell syntax checks passed.
- Macro/browser checks passed at 320×740, 360×800, 390×844, 412×915, 844×390, 1280×800 and 1440×900: both FPS expansion states, deck sizing, profile persistence, authorization, duplicate prevention and cancel behavior. Windows action endpoints were mocked, so these layout checks do not invoke real macros.
- A side-by-side test app installs and launches on the existing Android 9 Fire HD 8. Offline setup/privacy help opens; the configured HTTPS dashboard loads. The production app/package and its pairing are separate from this test installation.
- True PNG store graphics were rendered from existing project/public release artwork. Phone images use the real release UI with synthetic data explicitly labeled DEMO/Example. Store images were visually inspected; no original private reference image/video was used.

Unverified: actual API 36 runtime (cutouts, gesture/predictive back, keyboard/IME insets, camera and rotation), independent modern phone hardware, independent Windows host, Play pre-launch report and store review. No Play account registration, payments, legal attestations or tester opt-ins were performed. Native scanner camera decoding on physical modern phones remains a hands-on check.

CI now builds and validates the Android bundle with an ephemeral CI-local signing key. CI does not publish that key or offer its APK as a production upgrade. Local release builds retain the existing private signing key; Play App Signing continuity must be configured before upload.

## RC7 / version code 8 compatibility follow-up

The development APK and AAB build, signature, binary-manifest and universal-APK checks pass. On the Android 9 Fire, software HUD drawing removed the observed ghosted meter/progress-bar artifacts. A temporary trusted-origin hardware handoff displays the supplied splash video, then returns to the configured HUD renderer. The client was updated in place with the existing key; production pairing, header, theme and timezone remained intact. Modern Android runtime checks remain unverified. The published RC6 F-Droid reference and its source pin are unchanged.
