# v1 candidate acceptance

Candidate: **1.0.0-rc.5**, prepared December 1, 2026. Not a public stable release.
Unchanged release infrastructure retains the prior candidate's results below;
appearance packs, layouts and companion changes have additional checks below.

| Gate | Result |
| --- | --- |
| Original code license | MIT, selected by owner |
| Supplied media redistribution | Excluded; generated PNG frames and a code-drawn splash |
| Dependency audit | npm full audit: zero known vulnerabilities after Preact/Vite patches; collector NuGet vulnerability scan: none reported |
| Windows payload | Self-contained host, session helper and collector; bundled management PowerShell and checksum-pinned PresentMon |
| Installer | Compiled; isolated per-user install, upgrade and uninstall passed on development Windows |
| Setup UI | Form construction, management actions and LAN interface discovery passed |
| Pairing/auth | Isolated trusted TLS, read-only/control scopes, CSRF, host/origin restrictions, one-time code, revocation, authenticated SSE passed |
| Action failure | Missing desktop helper returns unknown outcome rather than success |
| Custom system buttons | Windows editor save round trip, local policy, shortcut parser/ABI, real app launch with literal arguments, hot removal, invalid-config rejection, ID-only requests, read-only protection and four-button layouts passed |
| Diagnostics | Allowlisted JSON excludes certificate password and pairing code |
| Sensor mapping/expiry | Passed synthetic-provider checks for multi-GPU selection, stale/future timestamps, malformed JSON, ambiguity, recovery and device-constrained overrides |
| Frame selection/statistics | Existing checks and sustained highest-cadence chain replacement passed |
| User FPS check | November 30: user reports FPS is fine after the fix; existing Ygg gameplay validation counts |
| User startup/recovery check | November 30: user confirms startup and recovery are working on Ygg |
| Display preferences | Names, validation, reload persistence, host fallback and support link passed |
| Release layout | Both FPS states at 1280×800, 1440×900 and 390×844 passed, including disconnect/recovery |
| Clock/splash final regression | Passed idle/game suppression, offline timebase, animation skip, hourly replay, automatic dismissal and reduced-motion checks |
| Configured upgrade/backup | Exact hashes of configuration, server key, CA and device state preserved; matching rollback backup verified; uninstall preserved local state |
| Android | Side-by-side Fire HD 8 setup rejects HTTP, loads trusted HTTPS, pairs read-only, survives force-stop/relaunch, displays correct Eastern time and revokes its test session; temporary app removed and original HUD restored |
| Appearance designer and packs | Six palettes, PNG frames, raster normalization, export/import privacy, unknown/oversized pack rejection, quota errors and cancel/persistence passed |
| Layout presets | Overview, Gaming, Compact and Controls fit 1280×800, 1440×900 and 390×844; saved selection and cancel passed |
| Windows Companion | Five-page form, 25 actions, 44px action targets and LAN interface discovery smoke check passed; update endpoint available only on explicit click |
| Android appearance packs | Real Fire HD 8 system export/import, saved neon/Controls layout and force-stop/relaunch persistence passed; test session revoked and temporary app removed |
| Connection health | Live status and reconnect action passed browser checks; unreachable reasons remain explicitly uncertain |
| QR linking | PNG/ZXing round trip, strict native parser, browser fragment cleanup/confirmation/expiry, Windows cancellation/cleanup and real Fire HD 8 image linking passed. Physical camera decoding unverified |
| QR access cap | Read-only requests cap server grants; unexpected broader legacy-host grants are revoked in the browser |
| Macro runner | Policy, profiles/redaction, sequencing, duplicate starts, failure/unknown handling, cancellation and configuration removal passed |
| Real helper macros | Isolated marker application launch, literal args, profile isolation, progress, cancellation and failure stop passed; no keyboard/HDR/volume changes invoked |
| Deck UI/editor | Four quick actions and twelve buttons at all three sizes, per-display profile persistence, ID/profile-only requests, cancellation and helper-version gating passed; editor smoke/save round trip passed |
| Custom target actions | App-specific shortcuts and explicit HDR/volume operations still need observation in the user's chosen targets/hardware |
| Fresh Windows VM/account | Unverified; isolated directory test does not satisfy this gate |
| Other GPU/device combinations | Unverified |
| Windows Authenticode signing | Original installer unsigned; separate Ravencache self-signed variant prepared with explicit untrusted status; see release SIGNING.json |
| GitHub CI | Workflow added; initial runner working-directory issue fixed; consult the final validation record and Actions run |

## Remaining coverage

Do not repeat the user's completed Ygg checks as a generic release checklist.
Startup, recovery and current FPS have now been confirmed. Clean-machine rollout,
additional hardware/client combinations and certificate renewal/address changes
remain unverified. User-defined shortcuts need observation in their chosen target
application; dispatch tests alone cannot establish that application's response.

The user's existing Ygg testing counts for live telemetry, game FPS, media/volume,
HDR, pairing, fullscreen, splash, clock and everyday tablet use. Repeat only checks
affected by changes. New shortcuts and assigned apps need their own observed
result in the target application; parser and dispatch tests cannot prove that an
arbitrary foreground application handled a shortcut. Fresh-machine installation
remains unverified while only Ygg is available. Keep that limitation visible.
