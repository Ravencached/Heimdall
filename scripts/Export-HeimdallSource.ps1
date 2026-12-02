[CmdletBinding()]
param([string]$Version='1.0.0-rc.5',[string]$Destination)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
if(-not $Destination){$Destination=Join-Path $root "runtime/releases/$Version/source"}
$destination=[IO.Path]::GetFullPath($Destination)
if (Test-Path -LiteralPath $destination) { throw 'Source export directory already exists.' }
New-Item -ItemType Directory -Force $destination | Out-Null
$scripts=@('Build-HeimdallRelease.ps1','Build-HeimdallAndroid.ps1','Build-HeimdallUiArtwork.mjs','Initialize-HeimdallAndroidStoreTools.ps1','Prepare-HeimdallStoreAssets.mjs','build_android_unsigned.py','Sign-HeimdallAndroidSource.ps1','Build-HeimdallTour.ps1','Export-HeimdallSource.ps1','Capture-HeimdallRelease.mjs','Sign-HeimdallInstaller.ps1','Sign-HeimdallChecksums.ps1','Release.Common.ps1','Manage-Heimdall.ps1','Configure-Heimdall.ps1','Heimdall-Setup.ps1','Show-HeimdallLink.ps1','Edit-HeimdallButtons.ps1','Edit-HeimdallDeck.ps1','Initialize-Heimdall.ps1','Set-HeimdallFirewall.ps1','New-HeimdallPairing.ps1','Export-HeimdallDiagnostics.ps1')
$files=@('LICENSE','SECURITY.md','CHANGELOG.md','THIRD-PARTY-NOTICES.md','Directory.Build.props','.gitignore','src/Heimdall.Web/package.json','src/Heimdall.Web/package-lock.json')
foreach ($folder in 'src','packaging','tests','.github','fastlane') {
    $files += Get-ChildItem -LiteralPath (Join-Path $root $folder) -Recurse -File |
        Where-Object { $_.FullName -notmatch '[\\/](bin|obj|node_modules|dist|public)[\\/]' -and $_.Name -ne 'Observe-Desktop.mjs' } |
        ForEach-Object { [IO.Path]::GetRelativePath($root,$_.FullName) }
}
$files += Get-ChildItem -LiteralPath "$root/src/Heimdall.Web/public/frames" -File | ForEach-Object { [IO.Path]::GetRelativePath($root,$_.FullName) }
$files += Get-ChildItem -LiteralPath "$root/src/Heimdall.Web/public/ui" -File -Recurse | ForEach-Object { [IO.Path]::GetRelativePath($root,$_.FullName) }
$files += $scripts | ForEach-Object { "scripts/$_" }
$files += 'scripts/Test-HeimdallSignature.ps1','docs/privacy.md','docs/google-play.md','docs/android-validation.md','docs/f-droid.md','docs/f-droid-submission.md','docs/ui-review.md'
$files += 'scripts/Test-HeimdallPublicSource.ps1'
foreach($extra in 'SOURCE_SNAPSHOT.json','CONTRIBUTING.md'){
    if(Test-Path -LiteralPath (Join-Path $root $extra)){$files+=$extra}
}
$files += 'docs/QUICKSTART.txt','docs/release.md','docs/v1-acceptance.md','docs/sensors.md','docs/buttons.md'
$files += 'docs/release-notes-v1.md','docs/signing.md','docs/appearance.md','docs/troubleshooting.md','docs/beta-testing.md','docs/release-notes-rc3.md','docs/qr-linking.md','docs/release-notes-rc4.md','docs/macros.md','docs/release-notes-rc5.md'
if(Test-Path -LiteralPath "$root/docs/screenshots"){
    $files += Get-ChildItem -LiteralPath "$root/docs/screenshots" -File | Where-Object { $_.Extension -in '.png','.md' } | ForEach-Object { [IO.Path]::GetRelativePath($root,$_.FullName) }
}
foreach ($file in ($files | Select-Object -Unique)) {
    $target=Join-Path $destination $file
    New-Item -ItemType Directory -Force (Split-Path $target) | Out-Null
    Copy-Item -LiteralPath (Join-Path $root $file) -Destination $target
}
if(Test-Path -LiteralPath (Join-Path $root 'SOURCE_SNAPSHOT.json')){
    Copy-Item -LiteralPath (Join-Path $root 'README.md') -Destination (Join-Path $destination 'README.md')
}else{@'
# Heimdall

A customizable Windows telemetry and control console for a companion tablet.
Windows 11 x64 / Android 9+ or Chromium. MIT licensed original code.

Start with [the setup guide](docs/QUICKSTART.txt) and [release engineering](docs/release.md).
Build: `pwsh -File scripts/Build-HeimdallRelease.ps1`.
Private deployment artwork is intentionally absent; the release uses original CSS/SVG.

Optional support: https://ko-fi.com/ravencache
'@ | Set-Content (Join-Path $destination 'README.md') -Encoding utf8
}
$archive=Join-Path (Split-Path $destination) "Heimdall-$Version-source.zip"
Compress-Archive -Path @(Get-ChildItem -LiteralPath $destination -Force | Select-Object -ExpandProperty FullName) -DestinationPath $archive
Get-Item -LiteralPath $archive | Select-Object FullName,Length
