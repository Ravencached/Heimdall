[CmdletBinding()]
param([string]$Package=(Join-Path (Split-Path $PSScriptRoot) 'runtime/releases/1.0.0-rc.5/package'))
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
& "$PSScriptRoot/Test-ScriptSyntax.ps1"
$package=[IO.Path]::GetFullPath($Package)
$manifest=Get-Content "$package/manifest.json" -Raw | ConvertFrom-Json
foreach ($entry in $manifest) {
    $file=[IO.Path]::GetFullPath((Join-Path $package $entry.path))
    if (-not $file.StartsWith($package+'\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Manifest path escapes package.' }
    if ((Get-FileHash -LiteralPath $file).Hash -ne $entry.sha256) { throw "Manifest mismatch: $($entry.path)" }
}
$forbidden=Get-ChildItem -LiteralPath $package -Recurse -File | Where-Object {
    $_.Name -in 'hud-frame.png','heimdall-splash.mp4','heimdall-splash-poster.jpg','host.json','devices.json','pairing.json','signing-pass.txt' -or
    $_.Extension -in '.pfx','.p12','.jks','.keystore'
}
if ($forbidden) { throw "Forbidden release content: $($forbidden.FullName -join ', ')" }
foreach ($part in 'host','session','collector') {
    $name=if($part -eq 'collector'){'Ygg.Telemetry'}else{'Heimdall.'+[Globalization.CultureInfo]::InvariantCulture.TextInfo.ToTitleCase($part)}
    $runtime=Get-Content "$package/publish/$part/$name.runtimeconfig.json" -Raw | ConvertFrom-Json
    if (-not $runtime.runtimeOptions.includedFrameworks) { throw "$part is not self-contained." }
}
'Payload hashes, private asset/key exclusion, and self-contained runtime checks passed.'
$probe=Join-Path $root ('runtime/release-test-'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $probe | Out-Null
$previousLocal=$env:LOCALAPPDATA
$previousOrigin=$env:HEIMDALL_ORIGIN
$previousCA=$env:HEIMDALL_TEST_CA
$previousWindows=$env:HEIMDALL_TEST_WINDOWS_ONLY
$previousControl=$env:HEIMDALL_TEST_CONTROL
$previousCode=$env:HEIMDALL_TEST_CODE
$web=$null
try {
    $env:LOCALAPPDATA=$probe
    & "$package/scripts/Configure-Heimdall.ps1" -Address 127.0.0.1 -Port 18443 -Title 'RELEASE CHECK' -Node 'TEST' -SensorMode WindowsOnly
    $configPath=Join-Path $probe 'Heimdall/host.json'
    $config=Get-Content $configPath -Raw | ConvertFrom-Json
    if ($config.SchemaVersion -ne 1 -or $config.Telemetry.Mode -ne 'WindowsOnly') { throw 'Invalid release configuration.' }
    # No real desktop actions or capture: this host uses an intentionally absent pipe/provider.
    $config.Desktop | Add-Member -NotePropertyName Pipe -NotePropertyValue 'Heimdall.ReleaseTest.Absent'
    $config.Desktop | Add-Member -NotePropertyName AutoRecover -NotePropertyValue $false
    $config.PresentMon.Path=Join-Path $probe 'absent-presentmon.exe'
    $config | ConvertTo-Json -Depth 10 | Set-Content $configPath
    $dir=Join-Path $package 'publish/host'
    $web=Start-Process "$dir/Heimdall.Host.exe" -WorkingDirectory $dir -WindowStyle Hidden -PassThru -ArgumentList ('"--HeimdallConfig='+$configPath+'"')
    $env:HEIMDALL_ORIGIN='https://127.0.0.1:18443'
    $env:HEIMDALL_TEST_CA=Join-Path $probe 'Heimdall/Heimdall-Tablet-CA.cer'
    $env:HEIMDALL_TEST_WINDOWS_ONLY='true'
    Start-Sleep -Seconds 3
    foreach ($control in $false,$true) {
        $options=@{ ReadOnly= -not $control }
        $env:HEIMDALL_TEST_CODE=& "$package/scripts/New-HeimdallPairing.ps1" @options
        $env:HEIMDALL_TEST_CONTROL=$control.ToString().ToLowerInvariant()
        node "$PSScriptRoot/https.mjs"
        if ($LASTEXITCODE) { throw 'Isolated HTTPS authorization test failed.' }
        # Separate scenarios retain the production action-rate limit.
        Start-Sleep -Seconds 11
    }
    $destination=Join-Path $probe 'diagnostics.json'
    $env:HEIMDALL_TEST_CODE=& "$package/scripts/New-HeimdallPairing.ps1"
    node "$PSScriptRoot/qr-auth.mjs"
    if($LASTEXITCODE){throw 'QR authorization ceiling failed.'}
    $env:HEIMDALL_TEST_CODE=& "$package/scripts/New-HeimdallPairing.ps1" -ReadOnly
    $pendingFile=Join-Path $probe 'Heimdall/pairing.json'
    $pending=Get-Content $pendingFile -Raw | ConvertFrom-Json; $pending.expires=[DateTimeOffset]::UtcNow.AddMinutes(-1).ToString('O')
    $pending | ConvertTo-Json | Set-Content $pendingFile
    try {
        $env:HEIMDALL_TEST_QR_EXPIRED='true';node "$PSScriptRoot/qr-auth.mjs"
        if($LASTEXITCODE){throw 'Expired QR authorization failed.'}
    }finally{Remove-Item Env:HEIMDALL_TEST_QR_EXPIRED}
    & "$package/scripts/Export-HeimdallDiagnostics.ps1" -Destination $destination
    $report=Get-Content $destination -Raw
    foreach ($secret in $config.Kestrel.Certificates.Default.Password,$env:HEIMDALL_TEST_CODE) {
        if ($report.Contains($secret)) { throw 'Diagnostics leaked credentials.' }
    }
    'Fresh Windows-only configuration, trusted TLS, both pairing scopes and redacted diagnostics passed.'
} finally {
    if ($web -and -not $web.HasExited) { $web | Stop-Process }
    $env:LOCALAPPDATA=$previousLocal; $env:HEIMDALL_ORIGIN=$previousOrigin; $env:HEIMDALL_TEST_CA=$previousCA
    $env:HEIMDALL_TEST_WINDOWS_ONLY=$previousWindows; $env:HEIMDALL_TEST_CONTROL=$previousControl; $env:HEIMDALL_TEST_CODE=$previousCode
}
