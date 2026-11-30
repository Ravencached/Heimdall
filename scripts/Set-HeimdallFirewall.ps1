[CmdletBinding(SupportsShouldProcess)]
param([switch]$Remove, [switch]$Release, [System.Net.IPAddress]$TabletAddress,
    [string]$ConfigPath=(Join-Path $env:LOCALAPPDATA 'Heimdall/host.json'))

$ErrorActionPreference = 'Stop'
$name = 'Heimdall-Https-LAN'
if ($Release) { $name = 'Heimdall-v1-Https-' + [Security.Principal.WindowsIdentity]::GetCurrent().User.Value }
if ($Remove) {
    if ($PSCmdlet.ShouldProcess($name, 'Remove Heimdall Windows Firewall rule')) {
        Get-NetFirewallRule -Name $name -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    }
    return
}

$config = $ConfigPath
$url = [Uri](Get-Content -LiteralPath $config -Raw | ConvertFrom-Json).Hud.Origin
if ($url.Scheme -ne 'https') { throw 'Configure the Heimdall HTTPS listener first.' }
$ip = Get-NetIPAddress -AddressFamily IPv4 -IPAddress $url.Host
$profile = Get-NetConnectionProfile -InterfaceIndex $ip.InterfaceIndex
if ($profile.NetworkCategory -ne 'Private') { throw 'The selected interface is not on the Private firewall profile.' }
$hostProgram = Join-Path (Split-Path $PSScriptRoot) 'publish/host/Heimdall.Host.exe'
if (-not (Test-Path -LiteralPath $hostProgram)) { throw 'Publish Heimdall first.' }
$octets = ([System.Net.IPAddress]::Parse($url.Host)).GetAddressBytes()
$network = for ($i=0; $i -lt 4; $i++) {
    $bits = [Math]::Clamp($ip.PrefixLength - 8*$i, 0, 8)
    $octets[$i] -band ((255 -shl (8-$bits)) -band 255)
}
$allowed = ($network -join '.') + '/' + $ip.PrefixLength
if ($TabletAddress) {
    if ($TabletAddress.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork) { throw 'Specify an IPv4 tablet address.' }
    $tabletOctets = $TabletAddress.GetAddressBytes()
    for ($i=0; $i -lt 4; $i++) {
        $bits = [Math]::Clamp($ip.PrefixLength - 8*$i, 0, 8)
        if (($tabletOctets[$i] -band ((255 -shl (8-$bits)) -band 255)) -ne $network[$i]) {
            throw 'Tablet address is outside the configured LAN.'
        }
    }
    $allowed = $TabletAddress.ToString()
}
$argsForRule = @{
    DisplayName = 'Heimdall HTTPS (local Wi-Fi)'; Direction = 'Inbound'; Action = 'Allow'
    Enabled = 'True'; Profile = 'Private'; Program = $hostProgram; Protocol = 'TCP'
    LocalAddress = $url.Host; LocalPort = $url.Port; RemoteAddress = $allowed
    InterfaceAlias = $ip.InterfaceAlias; EdgeTraversalPolicy = 'Block'
}
if ($PSCmdlet.ShouldProcess($name, "Permit Heimdall HTTPS from $allowed on $($ip.InterfaceAlias)")) {
    if (Get-NetFirewallRule -Name $name -ErrorAction SilentlyContinue) {
        Set-NetFirewallRule -Name $name @argsForRule -ErrorAction Stop | Out-Null
    } else {
        New-NetFirewallRule -Name $name @argsForRule -ErrorAction Stop | Out-Null
    }
    Get-NetFirewallRule -Name $name | Select-Object Name,Enabled,Profile
}
