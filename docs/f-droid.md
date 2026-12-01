# F-Droid distribution preparation

Status: source scanner and metadata-driven F-Droid build passed in Linux CI. An Android-only developer-signed beta reference is published; official F-Droid inclusion has not been requested or approved.

Heimdall's Android client is MIT licensed and its QR decoder is Apache-2.0. There are no Google Play Services, advertisements, analytics SDKs or paid feature unlocks. The client uses native QR scanning, document import/export and immersive display handling around a user-configured HTTPS dashboard. The Windows companion source is public and free software; Windows itself is proprietary. Disclose the Windows requirement prominently and let F-Droid's maintainers assess suitability and any anti-feature labels. Do not assume acceptance from a successful APK build.

## Build from source, without private keys

`scripts/build_android_unsigned.py` builds on Windows or Linux with Python 3, a FLOSS JDK 17+, Android SDK platform 36/build tools 36.0.0 and a ZXing source checkout. It performs no network requests and does not need a keystore, Gradle, Maven, Node, .NET or the PC companion. It compiles ZXing core from Java source rather than using the Maven binary from the normal Windows release pipeline.

```sh
git clone https://github.com/zxing/zxing.git /tmp/heimdall-zxing
git -C /tmp/heimdall-zxing checkout f0f1a94439db0300ff0c4618f4e0a41aa630aeac
python3 scripts/build_android_unsigned.py --sdk "$ANDROID_HOME" --zxing-source /tmp/heimdall-zxing
```

The pinned revision is the commit underlying upstream ZXing 3.5.3. Output: `runtime/android/Heimdall-unsigned.apk`. The script sorts ZIP members, fixes timestamps and attributes, retains uncompressed resource entries and aligns the APK. CI builds twice on Linux and compares hashes. Same-runner repeatability does not establish reproducibility against the separate Windows release pipeline or different JDK/toolchain versions.

## Official repository submission

- Upstream store metadata is under `fastlane/metadata/android/en-US`, including descriptions, true PNG graphics, phone screenshots and version-code-7 changelog.
- Draft fdroiddata recipe: `packaging/fdroid/local.heimdall.kiosk.yml`. Companion srclib definition: `packaging/fdroid/srclibs/HeimdallZXing.yml`.
- Copy the recipe into fdroiddata's `metadata/` and the srclib into `srclibs/`. Pin the build's `commit` to a reviewed public source revision containing the unsigned builder. Run F-Droid's own lint, scanner and buildserver checks before removing the recipe's `disable` field. The draft intentionally cannot accidentally enable an unverified moving-branch build.
- Use an Android release tag whose manifest version/code match the recipe. The current public Windows RC5 tag is older than the Android RC6 source and must not be used for this build.
- Declare that the app needs a reachable Windows companion, locally trusted HTTPS and pairing. It is useful beyond a plain website wrapper because it adds local camera QR decode, validated link handoff, document import/export and immersive/touch display integration.
- The Ko-fi donation link is declared in the public project source and metadata. Donations unlock nothing. F-Droid maintainers verify donation ownership and decide inclusion/anti-feature labels.
- Main-repository inclusion remains a maintainer decision, including app maturity/usefulness criteria. Prepare the recipe locally without sending requests or opening external discussions automatically.

## Signing and existing installations

F-Droid normally builds and signs packages with its own key. An APK with a different signing identity cannot update an existing GitHub/Play install of the same package; switching channels may require reinstalling and pairing again. Do not publish conflicting same-package builds while claiming seamless channel switching.

The draft now uses F-Droid's developer-signature reproducible-build route: `Binaries` points to the Android-only beta reference and `AllowedAPKSigningKeys` pins the existing Android certificate SHA-256 fingerprint. The reference is built through the source-only Linux recipe and signed locally with the existing key; local signature-copy reconstruction verifies byte-for-byte. Independent published-binary verification passed in the manual integration workflow, including the expected signer fingerprint. Never provide F-Droid with the private signing key.

A separately hosted F-Droid-compatible repository is another route: it can distribute the existing developer-signed APK and retain GitHub signing continuity. It requires its own signed repository index, stable HTTPS hosting, update process and client repository URL/fingerprint. These are separate from official F-Droid acceptance; ordinary GitHub APK assets are not an F-Droid repository. No custom repository has been published by this preparation.

## Before calling this deployed

The local Linux F-Droid lint/scanner/recipe build and published-binary/signature checks passed, and the reviewed source is pinned/tagged. Official F-Droid buildserver validation and maintainer review remain before the recipe is enabled in their repository. Verify installation and updates with an actual F-Droid client. The Play developer fee, Google identity verification and Play's closed-testing gate do not govern F-Droid; its own review and signing requirements still apply.

References: [inclusion policy](https://f-droid.org/docs/Inclusion_Policy/), [submission guide](https://f-droid.org/en/docs/Submitting_to_F-Droid_Quick_Start_Guide/), [build metadata](https://f-droid.org/docs/Build_Metadata_Reference/), [reproducible builds](https://f-droid.org/docs/Reproducible_Builds/), [developer FAQ](https://f-droid.org/docs/FAQ_-_App_Developers/).

## Android reference and verification

- Source: public commit `b6511c29c4780dde1e94badaee669a1feebb4865`, tagged `android-v1.0.0-rc.6`.
- [Android-only beta reference](https://github.com/Ravencached/Heimdall/releases/tag/android-v1.0.0-rc.6): APK, checksums and build provenance. Windows RC5 remains the current Windows release.
- Unsigned Linux APK SHA-256: `2d8900b5092637e6bff204de2e4938aa1038730d9f70bd0e2080c5d4dcee4ce2`.
- Android signing certificate SHA-256: `d4e8fff87dd6cfc09fb23f053d28b01e31168f285879e0407fe72d3a7c5f9b94`.
- `scripts/Sign-HeimdallAndroidSource.ps1` requires the reviewed unsigned hash and existing local key, preserves alignment, disables legacy v1 signing (minimum API 28), and verifies the result. Build tools 35+ otherwise rewrite padding, which breaks signature copying with this toolchain.
- `F-Droid integration` is a separate manual workflow. It removes `disable` only in its isolated recipe copy, runs `fdroid scanner --exit-code` and `fdroid build`, and never bypasses scanner failures with `--force`.
- [First successful source-scanner/recipe build](https://github.com/Ravencached/Heimdall/actions/runs/46737751041).
- [Published-binary reproduction and allowed-signer verification passed](https://github.com/Ravencached/Heimdall/actions/runs/46739416124). Regular Validate checks remain separate.

The Windows-built APK and Linux source-built APK are separate build pipelines. Matching signatures alone do not make their contents identical. The F-Droid reference uses the Linux source build; arbitrary Windows/JDK toolchain reproducibility is not claimed.
