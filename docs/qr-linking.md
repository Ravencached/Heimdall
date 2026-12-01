# QR linking

Windows Companion → Connect tablet → **Link QR (read-only)** or **Link QR (control)**.
Keep that window open. Android → long-press a blank HUD area → **Scan PC QR** →
camera or local QR image. A new client offers Scan PC QR on its initial Connect
screen. You can also paste a complete linking URL into the address field.

Confirm the displayed PC and requested permission, then tap **Pair device** in
the dashboard. A trusted browser can scan/open the standard HTTPS link too.
Manual address and code entry remain available. Android camera access is requested
only when you select camera scanning; image import does not request camera access.
Frames are decoded on the device and are not saved or uploaded.

The QR is a temporary credential. Do not post screenshots. It is one-use and
expires in ten minutes. Closing its Windows window cancels an unused code and
deletes temporary QR files. Generating another pairing code replaces the previous
one. The PC must be running and reachable on the same permitted local network.

## What this solves

QR linking replaces address and code typing and confirms the requested access.
It does **not** remove certificate setup. The tablet/browser must already trust
the workstation's CA. Invalid or expired TLS certificates remain blocked, and
the app never calls `SslErrorHandler.proceed()`.

The stock WebView cannot turn a scanned fingerprint into a dynamically configured
app-scoped trust anchor. Certificate-free onboarding would require a separately
designed native pinned HTTPS transport, including its own session/cookie handling,
SSE, action validation, key rotation and a strictly controlled UI bridge, or a
properly trusted HTTPS deployment. Simply accepting WebView certificate errors
would weaken security. That transport is not part of this release.

## Protocol version 1

`https://<pc>:<port>/#heimdall=1&code=<10 digits>&expires=<Unix seconds>&scope=read`

Scope is `read` or `control`. The fragment is never sent as part of an HTTP request.
The UI removes it from browser history before requests, keeps the code in memory
and waits for confirmation. It does not persist the code in display preferences.
Native input rejects HTTP, embedded credentials, paths/queries, unknown fields,
invalid scopes/versions and expired or implausibly distant expiry. Clock errors
require correcting the clock or generating another QR, not bypassing validation.

The server's locally issued grant is an upper bound. A read-only QR additionally
caps the resulting session to read-only. A changed scope hint cannot elevate a
read-only server grant. An older host returning control access for a read-only
request is rejected and its session revoked. Existing manual pairing is compatible.
The host still enforces one-time consumption, rate limits, TLS, exact origin,
secure cookies, session revocation and CSRF on actions.

## Validation

- Local PNG generation decoded by the independent ZXing implementation.
- Native parser rejects malformed origins, credentials, paths, scope/version and expiry.
- Windows unused-code cancellation and temporary-file cleanup passed.
- Browser fragment removal, no automatic pairing, expiry, manual fallback and
  rejection/revocation of broader-than-requested access passed.
- Fire HD 8 QR-image decode → PC confirmation → trusted HTTPS → prefill →
  confirmed read-only pairing passed; test session revoked and test app removed.
- Camera permission prompt and cancellation exercised. Physical camera aiming
  and decoding are unverified; additional cameras and clean devices remain unverified.

Encoder: QRCoder 1.9.0 (MIT). Android decoder: ZXing core 3.5.3 (Apache-2.0),
downloaded at build time from Maven Central and checked against a pinned SHA-256.
The decoder license is included in the APK. Google Play Services is not required.
