# Dashboard UI cleanup

December 1, 2026. Frontend-only change; existing appearance, pairing, button profiles and Windows controls retain their settings.

## What changed

- All 27 interface icons use high-resolution transparent PNG masks. They inherit the chosen palette and enabled/disabled color, with a safe fallback for unknown server-provided icon names.
- The clock dial and divider are static PNGs. The release splash reuses the dial and tree icon; live clock progress/seconds use CSS. Telemetry and frame-time traces now use buffered canvas rendering.
- Panel borders and shadows are quieter. Collapsed/expanded views allocate more space to usable controls and avoid unused vertical space beneath the expanded dashboard.
- Settings has a sticky heading/close button, clear appearance and identity/clock sections, consistent form controls and reachable save/cancel actions.
- Footer buttons have at least 44-pixel touch targets, including the scaled expanded view. Narrow phones use a single column for dense secondary readings and avoid nested volume scrolling.
- Capture failures use a concise label on the dashboard; detailed provider reasons remain available in tooltips and diagnostics.
- Splash keyboard focus stays on the overlay, Escape dismisses either splash variant, and leaving the page dismisses playback. Reduced-motion behavior is retained.
- Clock minute progress follows the selected display timezone, including fractional-hour offsets.

## Static artwork and licensing

The 29 PNG assets total approximately 283 KiB. The icon shapes come from the project's existing MIT artwork, stored as build inputs in `packaging/artwork/icon-paths.json`. The dial and divider are deterministic Canvas drawings. No new SVG image files or external/generated artwork are required.

Rebuild from the repository root with `node scripts/Build-HeimdallUiArtwork.mjs` after restoring frontend development dependencies. This uses the existing headless Edge renderer. The checked-in PNGs are normal runtime assets; end users and F-Droid Android builds do not need the artwork renderer. Public-source export/audit explicitly allow these assets and continue excluding the private reference image/video.

## Verification

TypeScript/Vite, Overview in both FPS states, profile/macro deck interactions, custom palettes, frame/appearance import/export, preferences, idle clock and raster splash checks passed in the isolated loopback preview. `tests/ui-artwork.mjs` checks PNG loading, no SVG rendering, footer touch sizes, phone overflow and keyboard/settings dismissal. It runs in regular CI.

The live deployment changes only the frontend webroot. A full previous webroot copy is retained under `runtime/ux-backup-*`; `runtime/ux-last-backup.txt` records the chosen backup. Restoring that backup's `index.html` restores the previous interface because old hashed assets are retained. No host/helper/collector task changes or certificate/pairing resets are required.

## Chart refresh follow-up

The chart renderer keeps a persistent visible canvas, draws complete frames in an offscreen buffer and copies them in one operation. Data updates never clear or resize the visible surface; only actual layout/DPI changes resize it. Charts update once every five seconds with no scrolling animation; numerical stats continue at the normal telemetry rate. Stale/reset histories still clear immediately. SVG drop-shadow filters are removed. Missing/stale data still clears the trace, real sample gaps remain gaps and provider/process history resets do not blend old series into new ones. Hidden graphs/pages skip drawing.

`tests/charts.mjs` samples rendered pixels on animation frames through rapid updates, verifies no blank live frames or canvas replacement/resizing, and checks zero readings, stale clearing and recovery. Ten live Ygg snapshots also showed live CPU/GPU/RAM readings and nonempty histories throughout the observation.

## Legacy Fire graphics compatibility

Transparent canvas-copy blending was replaced with complete opaque frame paints. The older Android 9 Fire also showed ghosted sibling controls from its hardware WebView rendering path. The Android client now defaults to software HUD drawing only on Amazon/amzn devices running API 28 or older. Other devices keep standard rendering. Long-press blank dashboard space, then choose Display compatibility to select Automatic, Compatibility or Standard. This setting stays on the device and does not clear pairing.

Software drawing does not display the inline video correctly on this Fire. The updated frontend uses an optional, trusted-origin native splash handoff to restore hardware drawing during a splash and return to the selected renderer on dismissal. Both the clean HUD and visible video frames were checked on the actual tablet. No global Android graphics settings were changed.

## Flat interface polish — December 2, 2026

Related CPU/GPU/RAM and temperature/storage/FPS readings share instrument rows, with thin dividers rather than separate rounded cards. Flat opaque surfaces retain the selected palette and optional image perimeter. Labels and forms use the system sans-serif font; telemetry values retain tabular terminal numerals. Media controls include visible captions, section names use sentence case, and active controls have a restrained accent underline.

Settings prioritizes appearance and identity, with connection health below the saved preferences. Inputs, pairing, appearance previews and clock typography follow the same quieter treatment. The expanded dashboard fits thick uploaded frames as well as the standard frame. Existing five-second chart cadence, opaque canvas paints, native Fire compatibility and video handoff remain unchanged.

Validation covers both FPS states at 1280×800 and 1440×900, narrow phones, all frame styles including a 40-pixel uploaded frame, twelve-button macro decks, settings persistence, appearance import/export, clock, splash and chart behavior.

The actual Fire exposes a 962×602 CSS viewport at its Android display density. Expanded mode uses a dedicated compact fit at this height, reserves the primary row content height and keeps scaled primary targets at least 44 CSS pixels. Regression checks now include this viewport; the real tablet was also reviewed in both FPS states.

## Border controls

Border thickness now applies to every visible frame style, including the built-in artwork, instead of only uploaded images. New displays start at 28px; existing saved widths remain intact. The designer offers Subtle (16px), Balanced (28px) and Bold (40px) presets, a 6–40px slider with a visible value and a direct full-dashboard preview. Image slicing remains a separate uploaded-image adjustment. Choosing no border hides the irrelevant sizing controls. Save, Cancel and appearance-pack behavior are unchanged.

The dashboard reserves room inside the selected border, and compact expanded layouts accommodate the maximum thickness. Layout checks include 962×602 and all frame styles at 40px. The live tablet uses 32px with its existing palette and frame.

## Frame-to-content spacing

The content inset now follows the selected border thickness plus a 3px inner clearance. It no longer takes the larger of the old viewport-based margin and the border inset. Built-in raster frame slices now follow their painted edges (metal 10%, runes 11% vertically / 10% horizontally, neon 9%, minimal 6%), removing transparent gutters inside the nine-slice region. Uploaded images retain their user-selected edge slice. Both FPS states, the Fire CSS viewport, all built-in styles, custom images and macro layouts are checked for fit.
