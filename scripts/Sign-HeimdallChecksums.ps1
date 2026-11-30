[CmdletBinding()]
param([Parameter(Mandatory)][string]$ReleaseDirectory)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security.Cryptography.Pkcs
$directory=(Resolve-Path -LiteralPath $ReleaseDirectory).Path
$public=[Security.Cryptography.X509Certificates.X509CertificateLoader]::LoadCertificateFromFile((Join-Path $directory 'Ravencache-Code-Signing.cer'))
$certificate=Get-Item ('Cert:\CurrentUser\My\'+$public.Thumbprint)
if(-not $certificate.HasPrivateKey){throw 'Signing private key unavailable.'}
$bytes=[IO.File]::ReadAllBytes((Join-Path $directory 'SHA256SUMS.txt'))
$content=[Security.Cryptography.Pkcs.ContentInfo]::new($bytes)
$cms=[Security.Cryptography.Pkcs.SignedCms]::new($content,$true)
$signer=[Security.Cryptography.Pkcs.CmsSigner]::new($certificate)
$signer.IncludeOption=[Security.Cryptography.X509Certificates.X509IncludeOption]::EndCertOnly
$signer.DigestAlgorithm=[Security.Cryptography.Oid]::new('2.16.840.1.101.3.4.2.1')
$cms.ComputeSignature($signer)
[IO.File]::WriteAllBytes((Join-Path $directory 'SHA256SUMS.txt.p7s'),$cms.Encode())
$check=[Security.Cryptography.Pkcs.SignedCms]::new($content,$true)
$check.Decode($cms.Encode());$check.CheckSignature($true)
if($check.SignerInfos.Count -ne 1 -or $check.SignerInfos[0].Certificate.Thumbprint -ne $public.Thumbprint){throw 'Unexpected manifest signer.'}
'Detached SHA-256 manifest signature verified cryptographically; no Windows trust was installed.'
