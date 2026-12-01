[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$base=Join-Path $root 'runtime/android/toolchain'
function Get-PinnedFile($Url,$Destination,$Algorithm,$Hash) {
    if(!(Test-Path -LiteralPath $Destination)) { Invoke-WebRequest $Url -OutFile $Destination }
    if((Get-FileHash -LiteralPath $Destination -Algorithm $Algorithm).Hash -ne $Hash) { throw "Checksum mismatch: $Destination" }
}
New-Item -ItemType Directory -Force -Path $base | Out-Null
foreach($item in @(
    @{Name='platform36';File='platform-36_r02.zip';Hash='2c1a80dd4d9f7d0e6dd336ec603d9b5c55a6f576'},
    @{Name='build-tools36';File='build-tools_r36_windows.zip';Hash='f16ccffd34de8790dede813a6c7d8e2c11a27b50'}
)) {
    $zip=Join-Path $base $item.File
    Get-PinnedFile ('https://dl.google.com/android/repository/'+$item.File) $zip SHA1 $item.Hash
    $destination=Join-Path $base $item.Name
    if(!(Test-Path -LiteralPath $destination)) { Expand-Archive -LiteralPath $zip -DestinationPath $destination }
}
Get-PinnedFile 'https://github.com/google/bundletool/releases/download/1.18.3/bundletool-all-1.18.3.jar' (Join-Path $base 'bundletool-all-1.18.3.jar') SHA256 'a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29'
Write-Output 'Pinned API 36 platform, build tools 36.0.0 and bundletool 1.18.3 are ready.'
