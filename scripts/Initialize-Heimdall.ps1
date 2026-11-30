[CmdletBinding()]
param(
    [Parameter(Mandatory)][System.Net.IPAddress]$Address,
    [ValidateRange(1024,65535)][int]$Port = 8443
)
$ErrorActionPreference = 'Stop'
if ($Address.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork -or
    -not (Get-NetIPAddress -AddressFamily IPv4 -IPAddress $Address.ToString() -ErrorAction SilentlyContinue)) {
    throw 'Address must be an IPv4 interface on this workstation.'
}
$state = Join-Path $env:LOCALAPPDATA 'Heimdall'
$settings = Join-Path $state 'host.json'
$origin = 'https://{0}:{1}' -f $Address,$Port
if (Test-Path -LiteralPath $settings) {
    $existing = Get-Content -LiteralPath $settings -Raw | ConvertFrom-Json
    if ($existing.Hud.Origin -ne $origin) { throw 'An existing deployment uses another address. Back up the local state before reconfiguring.' }
    Get-Item -LiteralPath $settings, (Join-Path $state 'Heimdall-Tablet-CA.cer') | Select-Object FullName
    return
}

New-Item -ItemType Directory -Path $state -Force | Out-Null
$rootKey = [Security.Cryptography.RSA]::Create(3072)
$serverKey = [Security.Cryptography.RSA]::Create(2048)
$rootCertificate = $issued = $server = $null
try {
    $sha = [Security.Cryptography.HashAlgorithmName]::SHA256
    $padding = [Security.Cryptography.RSASignaturePadding]::Pkcs1
    $now = [DateTimeOffset]::UtcNow
    $rootRequest = [Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=Heimdall Tablet CA', $rootKey, $sha, $padding)
    $rootRequest.CertificateExtensions.Add([Security.Cryptography.X509Certificates.X509BasicConstraintsExtension]::new($true, $true, 0, $true))
    $rootRequest.CertificateExtensions.Add([Security.Cryptography.X509Certificates.X509KeyUsageExtension]::new('KeyCertSign,CrlSign', $true))
    $rootCertificate = $rootRequest.CreateSelfSigned($now.AddDays(-1), $now.AddYears(2))

    $request = [Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=Heimdall', $serverKey, $sha, $padding)
    $request.CertificateExtensions.Add([Security.Cryptography.X509Certificates.X509BasicConstraintsExtension]::new($false, $false, 0, $true))
    $request.CertificateExtensions.Add([Security.Cryptography.X509Certificates.X509KeyUsageExtension]::new('DigitalSignature,KeyEncipherment', $true))
    $oids = [Security.Cryptography.OidCollection]::new()
    $null = $oids.Add([Security.Cryptography.Oid]::new('1.3.6.1.5.5.7.3.1'))
    $request.CertificateExtensions.Add([Security.Cryptography.X509Certificates.X509EnhancedKeyUsageExtension]::new($oids, $true))
    $san = [Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
    $san.AddIpAddress($Address)
    $request.CertificateExtensions.Add($san.Build())
    $serial = [Security.Cryptography.RandomNumberGenerator]::GetBytes(16)
    $issued = $request.Create($rootCertificate, $now.AddHours(-1), $now.AddDays(365), $serial)
    $server = [Security.Cryptography.X509Certificates.RSACertificateExtensions]::CopyWithPrivateKey($issued, $serverKey)

    $password = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    $pfx = Join-Path $state 'server.pfx'
    $cer = Join-Path $state 'Heimdall-Tablet-CA.cer'
    [IO.File]::WriteAllBytes($pfx, $server.Export('Pfx', $password))
    [IO.File]::WriteAllBytes($cer, $rootCertificate.Export('Cert'))
    $project = Split-Path $PSScriptRoot
    @{
        Hud = @{ Origin = $origin; Title = 'HEIMDALL // COMMAND HUD'; Node = $env:COMPUTERNAME; StateDirectory = $state }
        Kestrel = @{ Certificates = @{ Default = @{ Path = $pfx; Password = $password } } }
        PresentMon = @{ Path = Join-Path $project 'runtime/PresentMon-2.5.1-x64.exe' }
    } | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $settings -Encoding utf8
    Get-Item -LiteralPath $settings,$cer | Select-Object FullName
    Get-FileHash -LiteralPath $cer -Algorithm SHA256 | Select-Object Hash
} finally {
    if ($server) { $server.Dispose() }
    if ($issued) { $issued.Dispose() }
    if ($rootCertificate) { $rootCertificate.Dispose() }
    $serverKey.Dispose()
    $rootKey.Dispose()
}
