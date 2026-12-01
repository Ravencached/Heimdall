[CmdletBinding()]
param([string]$Version='1.0.0-rc.5',[switch]$SkipInstaller,[switch]$AllowDirty,[string]$AndroidApk)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
if ($Version -notmatch '^\d+\.\d+\.\d+(-[a-z0-9.]+)?$') { throw 'Invalid release version.' }
if(Test-Path -LiteralPath (Join-Path $root '.git')){
    $sourceIdentity=git -C $root rev-parse HEAD
    if($LASTEXITCODE){throw 'Cannot read source commit.'}
    $sourceDirty=[bool](git -C $root status --porcelain)
    if(-not $AllowDirty -and $sourceDirty){throw 'Commit reviewed source before building a release, or explicitly use -AllowDirty for local validation.'}
    $sourceKind='git'
}elseif(Test-Path -LiteralPath (Join-Path $root 'SOURCE_SNAPSHOT.json')){
    $snapshot=Get-Content -LiteralPath (Join-Path $root 'SOURCE_SNAPSHOT.json') -Raw|ConvertFrom-Json
    $sourceIdentity=$snapshot.applicationBaseRevision
    $sourceDirty=$null
    $sourceKind='source-archive'
    if($sourceIdentity -notmatch '^[a-f0-9]{40}$'){throw 'Invalid archive source identity.'}
}else{throw 'Build from a Git checkout or an official source archive with SOURCE_SNAPSHOT.json.'}
$output=Join-Path $root "runtime/releases/$Version"
$stage=Join-Path $output 'package'
if (Test-Path -LiteralPath $stage) { throw 'Use a fresh release version or move the previous build aside; stale files must not enter a release.' }
New-Item -ItemType Directory -Force -Path $stage | Out-Null
$tools=Join-Path $root 'runtime/release-tools'
New-Item -ItemType Directory -Force -Path $tools | Out-Null
foreach ($dependency in (Get-Content "$root/packaging/dependencies.json" -Raw | ConvertFrom-Json)) {
    $path=Join-Path $tools $dependency.name
    if (-not (Test-Path -LiteralPath $path)) { Invoke-WebRequest $dependency.url -OutFile $path }
    if ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $dependency.sha256) { throw "Checksum mismatch: $($dependency.name)" }
}
$previousTheme=$env:VITE_RELEASE_THEME
Push-Location $root
try {
    $env:VITE_RELEASE_THEME='true'
    npm.cmd --prefix src/Heimdall.Web ci --no-audit --no-fund
    if ($LASTEXITCODE) { throw 'Frontend restore failed.' }
    npm.cmd --prefix src/Heimdall.Web run build
    if ($LASTEXITCODE) { throw 'Frontend build failed.' }
    foreach ($part in 'Host','Session','Collector') {
        dotnet publish "src/Heimdall.$part" -c Release -r win-x64 --self-contained true -p:Version=$Version -p:PublishReadyToRun=false -o "$stage/publish/$($part.ToLowerInvariant())"
        if ($LASTEXITCODE) { throw "$part publish failed." }
    }
    New-Item -ItemType Directory -Force "$stage/publish/host/wwwroot","$stage/tools","$stage/docs","$stage/scripts","$stage/licenses" | Out-Null
    Copy-Item src/Heimdall.Web/dist/index.html "$stage/publish/host/wwwroot"
    Copy-Item src/Heimdall.Web/dist/assets "$stage/publish/host/wwwroot" -Recurse
    Copy-Item src/Heimdall.Web/dist/frames "$stage/publish/host/wwwroot" -Recurse
    # Never copy public/: the private artwork/video are not licensed for release.
    Expand-Archive "$tools/powershell.zip" "$stage/tools/pwsh"
    Copy-Item "$tools/PresentMon-2.5.1-x64.exe" "$stage/tools"
    foreach ($script in 'Release.Common','Manage-Heimdall','Configure-Heimdall','Heimdall-Setup','Show-HeimdallLink','Edit-HeimdallButtons','Edit-HeimdallDeck','Initialize-Heimdall','Set-HeimdallFirewall','New-HeimdallPairing','Export-HeimdallDiagnostics') {
        Copy-Item "scripts/$script.ps1" "$stage/scripts"
    }
    Copy-Item LICENSE,THIRD-PARTY-NOTICES.md,CHANGELOG.md $stage
    Copy-Item docs/QUICKSTART.txt,docs/privacy.md,docs/google-play.md,docs/android-validation.md,docs/release.md,docs/sensors.md,docs/buttons.md,docs/v1-acceptance.md,docs/appearance.md,docs/troubleshooting.md,docs/beta-testing.md,docs/release-notes-rc3.md,docs/qr-linking.md,docs/release-notes-rc4.md,docs/macros.md,docs/release-notes-rc5.md "$stage/docs"
    Copy-Item src/Heimdall.Web/node_modules/preact/LICENSE "$stage/licenses/Preact.txt"
    Copy-Item packaging/licenses/* "$stage/licenses" -Recurse
    # Preserve package metadata and every packaged license/notice alongside the binaries.
    foreach($project in 'Collector','Host') {
    $assets=Get-Content "src/Heimdall.$project/obj/project.assets.json" -Raw | ConvertFrom-Json
    $cache=$assets.packageFolders.PSObject.Properties.Name | Select-Object -First 1
    foreach ($library in $assets.libraries.PSObject.Properties) {
        if ($library.Value.type -ne 'package') { continue }
        $package=Join-Path $cache $library.Value.path
        $destination=Join-Path "$stage/licenses/nuget" $library.Name
        New-Item -ItemType Directory -Force $destination | Out-Null
        Get-ChildItem -LiteralPath $package -File -Recurse | Where-Object { $_.Name -match '(?i)license|notice|copying|copyright|\.nuspec$' } |
            ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $destination $_.Name) -Force }
    }
    }
    @{version=$Version;builtAt=[DateTimeOffset]::UtcNow.ToString('O');source=$sourceIdentity;sourceKind=$sourceKind;dirty=$sourceDirty;theme='raster-frames';platform='win-x64'} |
        ConvertTo-Json | Set-Content "$stage/release.json" -Encoding utf8
    Get-ChildItem -LiteralPath $stage -Recurse -File | ForEach-Object {
        [pscustomobject]@{path=[IO.Path]::GetRelativePath($stage,$_.FullName).Replace('\','/');sha256=(Get-FileHash -LiteralPath $_.FullName).Hash;bytes=$_.Length}
    } | ConvertTo-Json -Depth 4 | Set-Content "$stage/manifest.json" -Encoding utf8
    Compress-Archive -Path "$stage/*" -DestinationPath "$output/Heimdall-$Version-portable-win-x64.zip"
    if (-not $SkipInstaller) {
        $compiler=Join-Path $tools 'inno/ISCC.exe'
        if (-not (Test-Path -LiteralPath $compiler)) {
            $process=Start-Process "$tools/innosetup.exe" -ArgumentList ('/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /CURRENTUSER /DIR="' + "$tools/inno" + '"') -WindowStyle Hidden -Wait -PassThru
            if ($process.ExitCode) { throw 'Inno Setup compiler installation failed.' }
        }
        & $compiler /Q "/DVersion=$Version" "/DStage=$stage" "/DArtifacts=$output" packaging/Heimdall.iss
        if ($LASTEXITCODE) { throw 'Installer compilation failed.' }
    }
    if ($AndroidApk) {
        Copy-Item -LiteralPath $AndroidApk -Destination "$output/Heimdall-$Version-Android.apk"
    }
    Get-ChildItem -LiteralPath $output -File | Where-Object Extension -in '.exe','.zip','.apk' | ForEach-Object {
        '{0}  {1}' -f (Get-FileHash -LiteralPath $_.FullName).Hash.ToLowerInvariant(),$_.Name
    } | Set-Content "$output/SHA256SUMS.txt" -Encoding utf8
} finally { $env:VITE_RELEASE_THEME=$previousTheme; Pop-Location }
Get-ChildItem -LiteralPath $output -File | Select-Object Name,Length
