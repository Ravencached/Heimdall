# Heimdall privacy policy

Effective December 1, 2026. Heimdall is published by Ravencache. Contact **Dev@ravencache.dev** for privacy, bug reports and feature requests.

Heimdall connects an Android device or browser to the Heimdall Windows companion on a PC you choose. It does not require an account with Ravencache. The launcher includes no advertising or analytics SDKs. The application is free; optional support does not unlock features.

## Information used

The Android app stores the configured PC address. Its WebView stores origin-scoped pairing cookies and dashboard preferences, which can include a custom name, time zone, colors, frame images and layout. The chosen PC receives pairing requests and actions you request. The Windows companion stores authorized-device records, settings and configured controls, and sends system readings, media/control state and game telemetry to authorized clients. Process names and media details can reveal what you are using on your PC. These communications occur directly between your device and that PC; Ravencache does not operate a telemetry relay.

Optional camera permission is used while scanning a linking QR. Frames are decoded locally and are not saved or uploaded by the scanner. You can instead enter an address, paste a linking URL or select a QR image. Android's document picker grants access to individual files you choose for appearance or QR import. Appearance export writes a file to the location you select.

Support email and issue reports are voluntary. Review any diagnostic report before sharing it: filenames, device details and error messages may be identifying. Information you send to Dev@ravencache.dev is used to respond and investigate your report and retained while needed for support or required by law. Request deletion by emailing that address. Do not send pairing codes, credentials or private keys.

External links open services such as GitHub and Ko-fi, governed by those services' privacy policies. Downloading updates from GitHub necessarily contacts that service. This policy does not cover independently modified Windows companions or third-party services you choose to open through custom controls.

## Security and retention

Connections use HTTPS. The Android app rejects invalid TLS certificates; a private PC certificate authority may need to be installed on your device. Pairing codes are short-lived. Authorization persists until its configured expiry or revocation; Windows Setup can revoke device sessions. Control access is separate from read access.

Clear the Android app's storage or uninstall it to remove its local address, cookies and preferences. Browser users can clear site data. Revoke the device in Windows Setup to remove its access. Removing the Android app does not remove PC configuration or exported files; delete those separately. PC-local data is controlled by the PC owner. Ravencache cannot access or erase that local installation remotely.

No system can guarantee absolute security. Use your own trusted network and grant control access only to devices you trust. Policy updates will be published with a revised effective date.
