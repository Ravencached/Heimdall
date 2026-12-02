# Third-party components

Heimdall's original code is MIT licensed. Dependencies keep their own terms;
donations do not purchase a license or unlock controls. The support link opens
Ko-fi in the external browser. Heimdall collects no payment information.

Release packages include `licenses/`, package metadata, and PowerShell's own
LICENSE and ThirdPartyNotices files. Do not strip these when redistributing.

| Component | License / source |
| --- | --- |
| Preact | MIT; https://github.com/preactjs/preact |
| .NET and ASP.NET Core runtime | MIT and third-party notices; https://github.com/dotnet/runtime and https://github.com/dotnet/aspnetcore |
| PowerShell | MIT and bundled third-party notices; https://github.com/PowerShell/PowerShell/tree/v7.7.0 |
| PresentMon console 2.5.1 | MIT; https://github.com/GameTechDev/PresentMon/tree/v2.5.1 |
| LibreHardwareMonitorLib 0.9.6 | MPL-2.0 and upstream third-party notices; https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/tree/v0.9.6 |
| BlackSharp.Core, DiskInfoToolkit, RAMSPDToolkit-NDD | MPL-2.0; https://github.com/Blacktempel/BlackSharp, https://github.com/Blacktempel/DiskInfoToolkit, https://github.com/Blacktempel/RAMSPDToolkit |
| HidSharp | Included package LICENSE.txt; https://software.seekye.com/hidsharp |
| Mono.Posix.NETStandard | Included package metadata and runtime notices; https://github.com/mono/mono |
| System.* NuGet libraries | MIT and included notices; https://github.com/dotnet/runtime |

The MPL-covered libraries are used unmodified. Corresponding source is available
from the upstream repositories above; the exact package versions and repository
commits, when supplied by upstream, are preserved in `licenses/nuget/*.nuspec`.
Recipients may obtain and modify this source under MPL-2.0. The MPL license text
is included in `licenses/MPL-2.0.txt`. See the package metadata for each source
revision rather than assuming the repositories' current default branch matches.

Inno Setup is a build-time compiler and is not installed on the end user's machine.
The installer contains its runtime; its license is included with the release.
Node, TypeScript and Vite are build-time tools, not runtime services.

The original private dashboard PNG, JPG and MP4 assets have no redistribution
grant in this repository. They are excluded from public source exports and
binary releases. Releases use CSS layouts, raster UI artwork, buffered canvas live charts and an animated protocol
splash. Do not make the private development repository public: its history
contains those assets and deployment-specific documentation.

## Generated frame artwork

The metal, runic, neon and minimal PNG frames shipped under src/Heimdall.Web/public/frames are newly AI-generated artwork distributed under the project's MIT terms to the extent copyright applies. They are separate from the private supplied dashboard reference and video, which are excluded. No exclusivity is claimed for generated artwork.

QR generation uses QRCoder 1.9.0 (MIT). Android QR decoding uses ZXing core 3.5.3 (Apache-2.0); no Google Play Services. See packaging/licenses/QRCoder.txt and ZXing.txt. The APK includes the decoder license.

## Static interface artwork

The PNG icon masks, clock dial and divider under `src/Heimdall.Web/public/ui` are original MIT project artwork. Icon build inputs are preserved in `packaging/artwork/icon-paths.json`; the Canvas renderer is `scripts/Build-HeimdallUiArtwork.mjs`. These assets are separate from the AI-generated frame images described above.
