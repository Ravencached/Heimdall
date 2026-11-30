[CmdletBinding()]
param(
    [Parameter(Mandatory)][System.Net.IPAddress]$Address,
    [ValidateRange(1024,65535)][int]$Port=8443,
    [ValidateLength(1,48)][string]$Title='HEIMDALL // COMMAND HUD',
    [ValidateLength(1,20)][string]$Node=$env:COMPUTERNAME,
    [ValidateSet('Standalone','External','WindowsOnly')][string]$SensorMode='Standalone',
    [string]$ExternalFeed
)
. "$PSScriptRoot/Release.Common.ps1"
$state = Get-HeimdallState
$root = Get-HeimdallRoot
$file = Join-Path $state 'host.json'
if (-not $Title.Trim() -or -not $Node.Trim()) { throw 'Header and node must contain visible text.' }
if (Test-Path -LiteralPath $file) { throw 'Configuration already exists. Setup preserves existing credentials. See the upgrade and address-change guide.' }
if ($SensorMode -eq 'External' -and (-not $ExternalFeed -or -not [IO.Path]::IsPathFullyQualified($ExternalFeed) -or -not (Test-Path -LiteralPath $ExternalFeed))) {
    throw 'Choose an existing absolute structured sensor feed path.'
}
if ($SensorMode -eq 'Standalone') {
    $legacy = Get-ScheduledTask -TaskName 'YggWidgets Telemetry' -ErrorAction SilentlyContinue
    if ($legacy -or (Get-Process Ygg.Telemetry -ErrorAction SilentlyContinue)) {
        throw 'An existing hardware collector was detected. Use External feed or WindowsOnly mode to avoid a second poller.'
    }
}
# Initialize performs interface validation and generates a dedicated local CA and server key.
& "$PSScriptRoot/Initialize-Heimdall.ps1" -Address $Address -Port $Port | Out-Null
Protect-HeimdallState $state
$config = Read-HeimdallConfig
$config.Hud.Title=$Title.Trim(); $config.Hud.Node=$Node.Trim()
$config.PresentMon.Path=Join-Path $root 'tools/PresentMon-2.5.1-x64.exe'
$feed = switch ($SensorMode) {
    'External' { $ExternalFeed }
    default { Join-Path $state 'sensors/heimdall-sensors.json' }
}
$config | Add-Member -NotePropertyName Telemetry -NotePropertyValue @{ Mode=$SensorMode; Feed=$feed }
$config | Add-Member -NotePropertyName SchemaVersion -NotePropertyValue 1
$config | Add-Member -NotePropertyName Desktop -NotePropertyValue @{ TaskName='Heimdall v1 Session' }
$config | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $file -Encoding utf8
Write-Output "Configured $($config.Hud.Origin). Install Heimdall-Tablet-CA.cer on the client before pairing."
