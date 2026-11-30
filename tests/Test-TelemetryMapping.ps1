[CmdletBinding()]
param([string]$Package=(Join-Path (Split-Path $PSScriptRoot) 'runtime/releases/1.0.0-rc.2/package'))
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$folder=Join-Path $root ('runtime/mapping-test-'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $folder | Out-Null
$feed=Join-Path $folder 'sensors.json'
function Sensor($Id,$Device,$Type,$Name,$Value) {
    @{id=$Id;deviceId=$Device;device=$Device;hardwareType='GpuNvidia';type=$Type;name=$Name;value=$Value}
}
$sensors=@(
    (Sensor '/small/memory' '/small' 'SmallData' 'GPU Memory Total' 2048),
    (Sensor '/small/load' '/small' 'Load' 'GPU Core' 5),
    (Sensor '/large/memory' '/large' 'SmallData' 'GPU Memory Total' 16384),
    (Sensor '/large/load' '/large' 'Load' 'GPU Core' 73)
)
function Publish([DateTimeOffset]$At,[object[]]$Sensors=$sensors) {
    @{collectedAt=$At.ToString('O');sensors=$Sensors} | ConvertTo-Json -Depth 6 | Set-Content "$feed.tmp"
    [IO.File]::Move("$feed.tmp",$feed,$true)
}
function Await-Metric([string]$Status,[object]$Value) {
    for($i=0;$i -lt 25;$i++) {
        try {
            $snapshot=Invoke-RestMethod 'http://127.0.0.1:18444/api/v1/telemetry' -TimeoutSec 2
            $metric=$snapshot.metrics.'gpu.load'
            if($metric.status -eq $Status -and $metric.value -eq $Value) {return $metric}
        } catch { }
        Start-Sleep -Milliseconds 250
    }
    throw "Expected gpu.load $Status/$Value; got $($metric | ConvertTo-Json -Compress)"
}
$directory=Join-Path ([IO.Path]::GetFullPath($Package)) 'publish/host'
$arguments=@('--Hud:Origin=http://127.0.0.1:18444','--Hud:LoopbackPreview=true','--Desktop:AutoRecover=false','--Desktop:Pipe=Heimdall.Mapping.Absent',('"--Hud:StateDirectory='+$folder+'"'),('"--Telemetry:Feed='+$feed+'"'))
Publish ([DateTimeOffset]::UtcNow)
$web=Start-Process "$directory/Heimdall.Host.exe" -WorkingDirectory $directory -WindowStyle Hidden -PassThru -ArgumentList $arguments
try {
    $mapped=Await-Metric live 73
    if($mapped.sensorId -ne '/large/load'){throw 'Did not select the actual higher-capacity GPU.'}
    Publish ([DateTimeOffset]::UtcNow.AddSeconds(-30))
    $null=Await-Metric stale $null
    Publish ([DateTimeOffset]::UtcNow.AddMinutes(5))
    $null=Await-Metric stale $null
    Set-Content $feed '{invalid json'
    $null=Await-Metric error $null
    Publish ([DateTimeOffset]::UtcNow) ($sensors + (Sensor '/large/duplicate-load' '/large' 'Load' 'GPU Core' 80))
    $null=Await-Metric unsupported $null
    Publish ([DateTimeOffset]::UtcNow)
    $null=Await-Metric live 73
} finally {$web | Stop-Process -ErrorAction SilentlyContinue}
Publish ([DateTimeOffset]::UtcNow)
$web=Start-Process "$directory/Heimdall.Host.exe" -WorkingDirectory $directory -WindowStyle Hidden -PassThru -ArgumentList ($arguments + '--Telemetry:Mappings:gpu.load=/small/load')
try { $null=Await-Metric unsupported $null }
finally {$web | Stop-Process -ErrorAction SilentlyContinue}
'GPU selection, stale/future timestamps, malformed provider data, ambiguity, recovery and device-constrained overrides passed.'
