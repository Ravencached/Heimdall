# Dashboard UI cleanup

December 1, 2026. Frontend-only change; existing appearance, pairing, button profiles and Windows controls retain their settings.

## What changed

- All 27 interface icons use high-resolution transparent PNG masks. They inherit the chosen palette and enabled/disabled color, with a safe fallback for unknown server-provided icon names.
- The clock dial and divider are static PNGs. The release splash reuses the dial and tree icon; live clock progress/seconds use CSS. Only telemetry and frame-time chart geometry still uses SVG.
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

TypeScript/Vite, Overview in both FPS states, profile/macro deck interactions, custom palettes, frame/appearance import/export, preferences, idle clock and raster splash checks passed in the isolated loopback preview. `tests/ui-artwork.mjs` checks PNG loading, SVG limited to charts, footer touch sizes, phone overflow and keyboard/settings dismissal. It runs in regular CI.

The live deployment changes only the frontend webroot. A full previous webroot copy is retained under `runtime/ux-backup-*`; `runtime/ux-last-backup.txt` records the chosen backup. Restoring that backup's `index.html` restores the previous interface because old hashed assets are retained. No host/helper/collector task changes or certificate/pairing resets are required.
