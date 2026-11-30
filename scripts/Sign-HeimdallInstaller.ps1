[CmdletBinding()]
param([Parameter(Mandatory)][string]$ReleaseDirectory)
$ErrorActionPreference='Stop'
$directory=(Resolve-Path -LiteralPath $ReleaseDirectory).Path
$original=@(Get-ChildItem -LiteralPath $directory -Filter '*-Setup-win-x64.exe' -File)
if($original.Count -ne 1){throw 'Expected exactly one original Windows installer.'}
$originalHash=(Get-FileHash -LiteralPath $original[0].FullName -Algorithm SHA256).Hash
$friendly='Ravencache Heimdall self-signed code signing'
$certificate=Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Where-Object {
    $_.Subject -eq 'CN=Ravencache' -and $_.FriendlyName -eq $friendly -and $_.HasPrivateKey -and $_.NotAfter -gt (Get-Date).AddDays(30)
} | Sort-Object NotAfter -Descending | Select-Object -First 1
if(-not $certificate){
    $certificate=New-SelfSignedCertificate -Type CodeSigningCert -Subject 'CN=Ravencache' -FriendlyName $friendly -CertStoreLocation Cert:\CurrentUser\My -KeyAlgorithm RSA -KeyLength 3072 -HashAlgorithm SHA256 -KeyExportPolicy NonExportable -NotAfter (Get-Date).AddYears(2)
}
# Deliberately do not install this certificate into Root or TrustedPublisher.
$signed=Join-Path $directory ($original[0].BaseName+'-self-signed.exe')
Copy-Item -LiteralPath $original[0].FullName -Destination $signed -Force
$signature=Set-AuthenticodeSignature -LiteralPath $signed -Certificate $certificate -HashAlgorithm SHA256 -IncludeChain Signer
$chain=[Security.Cryptography.X509Certificates.X509Chain]::new()
$chain.ChainPolicy.RevocationMode='NoCheck'
$null=$chain.ChainPolicy.ApplicationPolicy.Add([Security.Cryptography.Oid]::new('1.3.6.1.5.5.7.3.3'))
$null=$chain.Build($certificate)
$chainErrors=@($chain.ChainStatus|ForEach-Object{$_.Status.ToString()})
$untrustedOnly=$chainErrors.Count -eq 1 -and $chainErrors[0] -eq 'UntrustedRoot'
# Windows can map an untrusted self-signed chain to UnknownError rather than NotTrusted.
if($signature.SignerCertificate.Thumbprint -ne $certificate.Thumbprint -or
    ($signature.Status -notin 'NotTrusted','Valid' -and -not($signature.Status -eq 'UnknownError' -and $untrustedOnly))){throw ('Signing failed: '+$signature.Status+' '+$signature.StatusMessage)}
Add-Type -AssemblyName System.Security.Cryptography.Pkcs
$stream=[IO.File]::OpenRead($signed);$reader=[IO.BinaryReader]::new($stream)
try{
    $stream.Position=0x3c;$pe=$reader.ReadInt32();$optional=$pe+24
    $stream.Position=$optional;$magic=$reader.ReadUInt16()
    $directories=switch($magic){0x10b{96};0x20b{112};default{throw 'Unsupported PE optional header'}}
    $stream.Position=$optional+$directories+32;$certificateOffset=$reader.ReadUInt32();$certificateBytes=$reader.ReadUInt32()
    if($certificateOffset -eq 0 -or $certificateBytes -lt 8 -or $certificateOffset+$certificateBytes -gt $stream.Length){throw 'Invalid PE certificate table'}
    $stream.Position=$certificateOffset;$length=$reader.ReadInt32();$revision=$reader.ReadUInt16();$type=$reader.ReadUInt16()
    if($type -ne 2 -or $length -lt 8 -or $length -gt $certificateBytes){throw 'Invalid Authenticode certificate entry'}
    $cms=[Security.Cryptography.Pkcs.SignedCms]::new();$cms.Decode($reader.ReadBytes($length-8));$cms.CheckSignature($true)
    if($cms.SignerInfos.Count -ne 1 -or $cms.SignerInfos[0].Certificate.Thumbprint -ne $certificate.Thumbprint){throw 'Unexpected embedded signer'}
}finally{$reader.Dispose();$chain.Dispose()}
if((Get-FileHash -LiteralPath $original[0].FullName -Algorithm SHA256).Hash -ne $originalHash){throw 'Original installer changed.'}
$public=Join-Path $directory 'Ravencache-Code-Signing.cer'
[IO.File]::WriteAllBytes($public,$certificate.Export([Security.Cryptography.X509Certificates.X509ContentType]::Cert))
@{
    publisher='Ravencache';kind='self-signed';windowsTrust='Not publicly trusted; identity not independently verified'
    subject=$certificate.Subject;certificateSha256=$certificate.GetCertHashString([Security.Cryptography.HashAlgorithmName]::SHA256)
    validUntil=$certificate.NotAfter.ToUniversalTime().ToString('O');authenticodeStatus=$signature.Status.ToString()
    chainStatus=$chainErrors;embeddedCmsSignatureVerified=$true
    timestamp='No trusted timestamp applied';signedFile=(Split-Path $signed -Leaf)
    scope='Outer installer only; embedded Windows binaries and uninstaller retain their existing signatures. Checksums cover other downloads.'
    privateKey='Non-exportable key in the signing Windows account certificate store; never distributed'
    originalInstallerUnchanged=$true
}|ConvertTo-Json|Set-Content (Join-Path $directory 'SIGNING.json') -Encoding utf8
Get-AuthenticodeSignature -LiteralPath $signed|Select-Object Status,@{n='Publisher';e={$_.SignerCertificate.Subject}},@{n='CertificateSha256';e={$_.SignerCertificate.GetCertHashString([Security.Cryptography.HashAlgorithmName]::SHA256)}}
