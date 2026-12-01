[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$UnsignedApk,
    [Parameter(Mandatory)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$ExpectedSha256,
    [Parameter(Mandatory)][string]$OutputApk,
    [string]$JavaHome,
    [string]$BuildTools
)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$runtime=Join-Path $root 'runtime/android'
$inputPath=(Resolve-Path -LiteralPath $UnsignedApk).Path
$outputPath=[IO.Path]::GetFullPath($OutputApk)
if($inputPath -eq $outputPath){throw 'Sign to a separate output file; retain the unsigned reference.'}
if((Get-FileHash -LiteralPath $inputPath -Algorithm SHA256).Hash -ne $ExpectedSha256){throw 'Unsigned APK hash does not match the reviewed CI artifact.'}
if(!$JavaHome){$JavaHome=Get-ChildItem "$runtime/toolchain/jdk" -Directory | Select-Object -ExpandProperty FullName -First 1}
if(!$BuildTools){$BuildTools=Get-ChildItem "$runtime/toolchain/build-tools36" -Filter aapt2.exe -Recurse | Select-Object -ExpandProperty DirectoryName -First 1}
if(!$JavaHome -or !$BuildTools){throw 'Supply the JDK and Android build tools 36.0.0.'}
$keystore=Join-Path $runtime 'heimdall-signing.p12'
$password=Join-Path $runtime 'signing-pass.txt'
if(!(Test-Path -LiteralPath $keystore) -or !(Test-Path -LiteralPath $password)){throw 'Existing local Android release key and password are required. Do not generate a replacement key for an existing app.'}
& "$BuildTools/zipalign.exe" -c 4 $inputPath
if($LASTEXITCODE){throw 'Unsigned APK is not aligned.'}
New-Item -ItemType Directory -Force (Split-Path $outputPath) | Out-Null
$oldJavaHome=$env:JAVA_HOME
$env:JAVA_HOME=$JavaHome
$env:HEIMDALL_APK_KEY_PASSWORD=[IO.File]::ReadAllText($password)
try {
    # Build tools >=35 otherwise rewrite padding, breaking signature copying.
    # Minimum SDK 28 supports v3; omitting v1 also avoids legacy ZIP metadata.
    & "$BuildTools/apksigner.bat" sign --alignment-preserved true --v1-signing-enabled false --ks $keystore --ks-key-alias heimdall --ks-pass env:HEIMDALL_APK_KEY_PASSWORD --out $outputPath $inputPath
    if($LASTEXITCODE){throw 'APK signing failed.'}
    & "$BuildTools/apksigner.bat" verify --verbose --print-certs $outputPath
    if($LASTEXITCODE){throw 'Signed APK verification failed.'}
    Get-FileHash -LiteralPath $outputPath -Algorithm SHA256
} finally {
    Remove-Item Env:HEIMDALL_APK_KEY_PASSWORD
    $env:JAVA_HOME=$oldJavaHome
}
