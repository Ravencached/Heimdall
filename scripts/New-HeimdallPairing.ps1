[CmdletBinding()]
param([switch]$ReadOnly, [switch]$RevokeAll, [switch]$Show)
$ErrorActionPreference = 'Stop'
$state = Join-Path $env:LOCALAPPDATA 'Heimdall'
if (-not (Test-Path -LiteralPath (Join-Path $state 'host.json'))) { throw 'Initialize the HTTPS deployment first.' }
if ($RevokeAll) {
    if (Get-Process Heimdall.Host -ErrorAction SilentlyContinue) { throw 'Stop the Heimdall host before revoking all sessions.' }
    foreach ($name in 'devices.json','pairing.json') {
        $path = Join-Path $state $name
        if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path }
    }
    return
}
$part1 = [Security.Cryptography.RandomNumberGenerator]::GetInt32(0, 100000)
$part2 = [Security.Cryptography.RandomNumberGenerator]::GetInt32(0, 100000)
$code = '{0:D5}{1:D5}' -f $part1,$part2
$digest = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($code)))
$pending = Join-Path $state 'pairing.json'
$tmp = Join-Path $state ('pairing-' + [Guid]::NewGuid().ToString('N') + '.tmp')
@{ hash = $digest; control = -not $ReadOnly; expires = [DateTimeOffset]::UtcNow.AddMinutes(10).ToString('O') } |
    ConvertTo-Json | Set-Content -LiteralPath $tmp -Encoding utf8
[IO.File]::Move($tmp, $pending, $true)
if ($Show) {
    Add-Type -AssemblyName PresentationFramework
    $null = [Windows.MessageBox]::Show("Enter this code on the tablet. It expires in 10 minutes.`n`n$code", 'Heimdall pairing')
} else {
    $code
}
