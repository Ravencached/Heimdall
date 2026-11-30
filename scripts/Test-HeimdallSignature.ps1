[CmdletBinding()]
param([Parameter(Mandatory)][string]$ReleaseDirectory,[Parameter(Mandatory)][ValidatePattern('^[A-Fa-f0-9]{64}$')][string]$ExpectedCertificateSha256)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security.Cryptography.Pkcs
$directory=(Resolve-Path -LiteralPath $ReleaseDirectory).Path
$certificate=[Security.Cryptography.X509Certificates.X509CertificateLoader]::LoadCertificateFromFile((Join-Path $directory 'Ravencache-Code-Signing.cer'))
if($certificate.GetCertHashString([Security.Cryptography.HashAlgorithmName]::SHA256) -ne $ExpectedCertificateSha256){throw 'Signing certificate does not match the independently obtained fingerprint.'}
$manifest=Join-Path $directory 'SHA256SUMS.txt'
$cms=[Security.Cryptography.Pkcs.SignedCms]::new([Security.Cryptography.Pkcs.ContentInfo]::new([IO.File]::ReadAllBytes($manifest)),$true)
$cms.Decode([IO.File]::ReadAllBytes((Join-Path $directory 'SHA256SUMS.txt.p7s')))
if($cms.SignerInfos.Count -ne 1 -or $cms.SignerInfos[0].Certificate.Thumbprint -ne $certificate.Thumbprint -or $cms.SignerInfos[0].DigestAlgorithm.Value -ne '2.16.840.1.101.3.4.2.1'){throw 'Unexpected checksum signer or algorithm.'}
$cms.CheckSignature($true)
$names=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
foreach($line in [IO.File]::ReadAllLines($manifest)){
    if(-not $line){continue}
    if($line -notmatch '^([A-Fa-f0-9]{64})  ([A-Za-z0-9][A-Za-z0-9._-]*)$'){throw 'Unexpected checksum manifest entry.'}
    $hash=$Matches[1];$name=$Matches[2]
    if(-not $names.Add($name)){throw 'Duplicate checksum filename.'}
    if((Get-FileHash -LiteralPath (Join-Path $directory $name) -Algorithm SHA256).Hash -ne $hash){throw "Checksum mismatch: $name"}
}
if(-not $names.Count){throw 'Empty checksum manifest.'}
"Verified detached signature and $($names.Count) file hashes against the pinned Ravencache certificate. This does not establish public CA trust."
