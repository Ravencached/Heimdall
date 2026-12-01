# Heimdall 1.0.0-rc.4 — QR linking

- Windows Companion shows local PNG linking QRs for read-only or control access.
- Android scans using a local camera decoder, imports a QR image, or accepts a
  pasted linking URL. No Google Play Services or broad storage access is required.
- PC and permission confirmation precedes pairing. The dashboard prefills the
  one-time code and waits for a final Pair device confirmation.
- QR credentials stay in the URL fragment, are removed from browser history and
  are not included in HTTP request URLs. Unused Windows QRs expire after ten
  minutes or are cancelled when the QR window closes.
- Read-only requests cap server grants; older hosts returning unexpected broader
  access are rejected and their sessions revoked.

Certificate trust is still required. QR linking removes address/code typing;
it does not bypass HTTPS or install a CA. See [the QR guide](qr-linking.md).

PNG decoding, parser/security/lifecycle tests and real Fire HD 8 QR-image linking
passed. Camera permission/cancellation was exercised; physically aiming and
decoding through the camera, clean-machine setup and other devices are unverified.
