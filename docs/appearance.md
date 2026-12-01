# Frames and palettes

Open HUD **Settings → Theme designer**. Appearance is saved on that display; other
paired tablets keep their own look. Existing header, timezone, pairing and button
assignments are preserved. The original appearance remains the default.

## Layouts

Settings → Dashboard layout offers Overview (all panels), Gaming (hardware and
FPS without the temperature/storage row), Compact (essential hardware plus
controls), and Controls (a large two-row touch deck). Preview dashboard shows the
actual layout. Save persists it; Cancel restores the previous layout and look.
Existing displays default to Overview.

## Share a look

Export appearance downloads `Heimdall-appearance.json`; Android uses its system
Save dialog. Import appearance pack opens a local JSON file and previews it.
Save settings or Save look commits the import; Cancel discards it. Files must use
the version-1 `heimdall-appearance` format and be no larger than 1.1 MB.
Custom raster images are embedded and decoded/validated before use. Built-in
frames are referenced by their supported IDs. Original refers to the recipient's
shipped default, so a personal default image is never exported implicitly.

Packs carry only theme and layout. They exclude header/node names, timezone,
pairing, network address, credentials and executable button assignments. Imports
cannot install code or fetch remote frame URLs. Unknown pack versions and extra
top-level fields are rejected. Only share artwork you have permission to share.

Choose Original, Bifrost, Ember, Frost, Monochrome or Daylight. Each color has a
native picker and a six-digit hex field: accent, frame/trim, background, panel,
text and live status. The designer reports text/accent/status contrast and can
choose light or dark text for the current panel color. Warnings are guidance;
custom colors are not silently changed or blocked solely for low contrast.

Choose Original, Brushed metal, Runic, Neon, Minimal, No frame or My image. Original
restores the shipped frame; the personal development build retains its existing
artwork, while the public release uses a generated raster runic frame. The four
frame thumbnails show actual PNG artwork, rather than SVG decorative borders.

**Preview dashboard** temporarily clears the editor so you can see the actual HUD.
The preview toolbar stays readable even with poor color choices. Dashboard actions
are blocked while previewing. Save look keeps the appearance; Back returns to the
designer; Cancel restores the previously saved look. Ordinary Settings Save/Cancel
have the same persistence/rollback behavior. Reset appearance resets only the look.

## Your own frame

Choose a local PNG, JPEG or WebP image up to 5 MiB, between 16 and 4096 pixels on
each side. The client rasterizes/resizes it to at most 2048 pixels on each side
and limits the saved encoded image to one million characters to fit tablet storage.
Unsupported/corrupt images, oversized files and storage failures leave the saved
look intact. SVG, remote image URLs and uploaded CSS are not supported.

The outer edges become a nine-slice frame. The center remains open over the live
dashboard. Adjust **Image edge slice** (2–30%) to fit the artwork's border and
**Image frame width** (6–40 pixels) to control the displayed perimeter. Transparent
images work. Remove frame image deletes it from the appearance when you save.

Images stay in the display's local browser/app storage. They are not uploaded,
sent through telemetry, included in diagnostics or copied into the source/release.
Use artwork you have permission to use if you share screenshots or themes.
Clearing app/browser data removes the saved appearance along with that client's
other local data. A storage quota error can be resolved with a smaller/simpler frame.

Android requires the rc.3 client or newer for the native image chooser. It grants
read access to the selected image only, without broad file-storage permissions.
Updating the original fixed-address launcher can ask for the workstation address
once; choosing the existing address preserves its origin-scoped pairing. Changing
an already configured workstation continues to clear that app's old sessions.
