# Heimdall 1.0.0-rc.3

Turn a spare Android tablet into a dedicated PC command console.

## New

- Windows Companion groups connection, customization, startup/recovery and help
  into five pages. It preserves existing configuration and includes manual GitHub
  version checks, dashboard/address shortcuts and a troubleshooting path.
- Four display layouts: Overview, Gaming, Compact and Controls.
- Theme designer with six palettes, color pickers/hex fields, contrast guidance,
  four generated PNG frame designs and custom local raster frames.
- Appearance packs export/import only the look and layout, with preview before
  saving. Android uses system document pickers without broad storage permissions.
- Connection health explains permission, freshness, sensor feed, desktop helper
  and game-capture states, with a reconnect action that preserves preferences.

## Updating

Install under the same Windows account and update the Android APK for appearance
pack file support. Existing display preferences migrate to the Overview layout.
The default look is retained. Review the signing guide: a Ravencache self-signature
does not create independently trusted publisher status.

## Limits

Local HTTPS still requires the workstation CA on the tablet. Discovery, QR
bootstrap and native certificate pinning are not shipped. Windows host availability
depends on the desktop user being logged in. Additional clean-machine and hardware
coverage remain unverified. See the acceptance record and beta-testing guide.
