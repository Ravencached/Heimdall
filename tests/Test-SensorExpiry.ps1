$ErrorActionPreference = 'Stop'
$source = Join-Path $env:LOCALAPPDATA 'YggWidgets/heimdall-sensors.json'
$probe = Join-Path (Get-Location) 'runtime/expiry-probe.json'
$binary = (Resolve-Path 'publish/host/Heimdall.Host.exe').Path
$endpoint = 'http://127.0.0.1:5179/api/v1/telemetry'
function Snapshot {
    for ($i = 0; $i -lt 12; $i++) {
        try { return Invoke-RestMethod $endpoint -TimeoutSec 2 }
        catch { Start-Sleep -Milliseconds 400 }
    }
    throw 'Probe host did not respond.'
}
Copy-Item -LiteralPath $source -Destination $probe -Force
$options = @('--Hud:Origin=http://127.0.0.1:5179','--Hud:LoopbackPreview=true','--Desktop:Pipe=Heimdall.ExpiryCheck',('"--Telemetry:Feed=' + $probe + '"'))
$preview = Start-Process -FilePath $binary -WorkingDirectory (Split-Path $binary) -WindowStyle Hidden -PassThru -ArgumentList $options
try {
    $first = Snapshot
    if ($first.metrics.'gpu.load'.status -ne 'live' -or $null -eq $first.metrics.'gpu.load'.value) {
        throw 'The copied recent real sensor sample was not live.'
    }
    Start-Sleep -Seconds 10
    $expired = Snapshot
    $gpu = $expired.metrics.'gpu.load'
    if ($gpu.status -ne 'stale' -or $null -ne $gpu.value) { throw 'Expired sensor still exposed a numeric value.' }
    if ($expired.metrics.'cpu.load'.status -ne 'live') { throw 'Independent Windows metrics should still be live.' }
    Copy-Item -LiteralPath $source -Destination $probe -Force
    Start-Sleep -Seconds 3
    if ((Snapshot).metrics.'gpu.load'.status -ne 'live') { throw 'Provider did not recover after receiving fresh samples.' }
    'Real feed sample expires to stale/null, Windows metrics continue, and fresh feed restores the GPU.'
} finally {
    Stop-Process -Id $preview.Id -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $probe) { Remove-Item -LiteralPath $probe }
}
