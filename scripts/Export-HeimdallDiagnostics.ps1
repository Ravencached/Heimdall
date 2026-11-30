[CmdletBinding()]
param([string]$Destination=(Join-Path ([Environment]::GetFolderPath('Desktop')) ('Heimdall-diagnostics-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.json')))
. "$PSScriptRoot/Release.Common.ps1"
$config=Read-HeimdallConfig
$feed=$null
try { $feed=Get-Content -LiteralPath $config.Telemetry.Feed -Raw | ConvertFrom-Json } catch { }
# Explicit allowlist: no configuration dumps, cookies, pairing codes, private keys or logs.
$report=[ordered]@{
    schemaVersion=1; exportedAt=[DateTimeOffset]::UtcNow.ToString('O')
    os=[Environment]::OSVersion.VersionString; architecture=[Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString()
    version=(Get-Content -LiteralPath (Join-Path (Get-HeimdallRoot) 'release.json') -Raw | ConvertFrom-Json).version
    sensorMode=$config.Telemetry.Mode
    feedAt=$feed.collectedAt
    sensors=@($feed.sensors | ForEach-Object { @{id=$_.id;device=$_.device;hardwareType=$_.hardwareType;type=$_.type;name=$_.name;value=$_.value} })
    tasks=@(Get-ScheduledTask -TaskName 'Heimdall v1 *' -ErrorAction SilentlyContinue | ForEach-Object { @{name=$_.TaskName;state=$_.State.ToString();lastResult=(Get-ScheduledTaskInfo -InputObject $_).LastTaskResult} })
}
$report | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $Destination -Encoding utf8
"Saved $Destination. Contains hardware model names and sensor IDs. Review before sharing."
