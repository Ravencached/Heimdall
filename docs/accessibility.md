# UX and accessibility review

Review date: December 2, 2026. Scope: browser dashboard, pairing, settings/theme designer, clock, splash and unpair flow. This is an engineering review with targeted automated checks and visual device checks, not a WCAG conformance certification or an assistive-technology user study.

## Findings addressed

| Issue | Impact | Change |
| --- | --- | --- |
| Frame-to-panel gaps and inconsistent image slicing | Wasted screen space and an uneven perimeter | The inset follows border thickness with a 3px clearance; built-in raster cuts follow the artwork. |
| Background controls remained exposed behind overlays | Screen-reader browsing could reach inactive content; the clock allowed keyboard focus to escape | Overlays hide background siblings from accessibility APIs and apply inert where supported. Settings, clock, splash and unpair contain keyboard focus and restore it on exit. |
| Focus return from Settings was unreliable | Keyboard users lost their place | The opener is captured before the overlay moves focus, then restored after background isolation is removed. |
| Clock button name masked the clock reading | Its purpose was exposed, but the time/date/status were not described | The return button keeps its clear action name and references the visible clock reading as its description. It does not announce every clock tick. |
| Unpair was a single tap beside Settings | An accidental tap could revoke the display session | A confirmation defaults to Keep paired. Cancellation sends no request; failures remain in the dialog with usable keyboard focus. |
| Daylight settings used some fixed dark-theme colors | Labels, helper text or fields could become difficult to read | Form and designer colors now follow the selected palette. Checks inspect rendered settings text/fields as well as palette variables. |
| Older WebViews could lack a keyboard focus outline | Focus position was difficult to see | Added a focus fallback, with a system-color focus outline in forced-color mode. |
| Sticky settings bars could crowd focused fields | Keyboard scrolling could place inputs near an obscuring bar | Added scroll clearance around focusable settings fields. |
| Toggle states were mainly visual | HDR, playback and mute state were not fully conveyed by their button semantics | Added pressed states and a description for the observed HDR result, including unknown state. |
| Canvas traces had no accessible history description | Nonvisual users had only the adjacent live readings | Charts expose a concise sample-count/minimum/maximum description, including unavailable history. The numerical readings remain available as text. |
| Escape closed Settings while previewing a look | Returning to the designer was unnecessarily disruptive | Escape leaves preview first; a second Escape closes Settings. |

The settings review also removes a redundant divider between Theme designer and Identity & clock. Android tap highlights are suppressed on buttons/summary elements to avoid a lingering colored rectangle; keyboard focus indicators remain visible.

## Checked

- Dashboard collapsed/expanded at 1280×800, 1440×900 and the Fire's 962×602 CSS viewport; narrow layouts down to 320px.
- Frame styles through the 40px setting, custom raster images, appearance import/export/cancel, macro layouts, pairing and reconnect behavior.
- Keyboard entry/exit, Tab and Shift+Tab containment, Escape, opener focus restoration, background accessibility isolation, and unique IDs.
- Safe cancellation of Unpair and keyboard recovery after a mocked server failure. Automated checks never revoke the live tablet session.
- All six supplied palettes: text/muted color ratios of at least 4.5:1 against the panel surface, focus accent at least 3:1, and rendered enabled settings text/fields at least 4.5:1.
- Reduced-motion splash behavior; the decorative seconds hand is hidden when reduced motion is requested. Textual online/offline, failure and unavailable states supplement color.
- Existing chart cadence, stale clearing, clock, splash, button and QR linking regression checks.

`node tests/accessibility.mjs` runs the targeted keyboard, contrast, modal and 320px checks in headless Edge against the isolated preview. It is included in both repositories' normal CI. Existing visual, appearance, theme, clock and chart checks cover the related behaviors.

## Limits and remaining manual checks

1. Test actual spoken output and touch exploration with Android TalkBack and Windows NVDA. DOM semantics and keyboard tests do not establish those experiences; the legacy Fire's older accessibility stack needs particular attention.
2. Manually review browser zoom at 200% and 400%, large Android font/display settings, Windows high-contrast mode and an external tablet keyboard. Narrow viewport tests exercise reflow, but do not replace those configurations. Forced-color styles are present; rendered canvas traces still use their chosen colors and have textual descriptions as an alternative.
3. Custom palettes and uploaded artwork can produce low contrast. The designer offers contrast feedback and readable-text repair, but intentionally allows the owner to choose colors. The built-in-palette results do not extend to every custom appearance.
4. The expanded gaming view remains dense, particularly on the older Fire. Compact/Gaming layouts, the collapsed game panel and landscape use can reduce visual load. A dedicated large-text preference remains a possible future improvement; do not assume the fixed dashboard typography meets every low-vision need.
5. Chart descriptions summarize the visible series; they are not an accessible data-table export or an equivalent interactive chart explorer. Fast live telemetry intentionally avoids continuous screen-reader announcements.
6. This pass did not assess the Windows installer/Companion UI or perform a formal flashing-content/photosensitivity evaluation of owner-supplied videos. Splash can be disabled per display and is skipped under reduced motion.

The next useful accessibility session is one real TalkBack/NVDA run covering pairing, settings, a control error and return from clock mode, followed by enlarged-text/zoom checks.
