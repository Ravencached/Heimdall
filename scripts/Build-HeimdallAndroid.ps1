[CmdletBinding()]
param(
    [string]$JavaHome,
    [string]$BuildTools,
    [string]$AndroidJar,
    [switch]$TestVariant,
    [switch]$Bundle
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$source = Join-Path $root 'src/Heimdall.Android'
$runtime = Join-Path $root 'runtime/android'
$toolchain = Join-Path $runtime 'toolchain'
if (-not $JavaHome) {
    $JavaHome = Get-ChildItem (Join-Path $toolchain 'jdk') -Directory | Select-Object -ExpandProperty FullName -First 1
}
if (-not $BuildTools) {
    $BuildTools = Get-ChildItem (Join-Path $toolchain 'build-tools36') -Filter aapt2.exe -Recurse -ErrorAction SilentlyContinue | Select-Object -ExpandProperty DirectoryName -First 1
}
if (-not $AndroidJar) {
    $AndroidJar = Get-ChildItem (Join-Path $toolchain 'platform36') -Filter android.jar -Recurse -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName -First 1
}
if (-not ($JavaHome -and $BuildTools -and $AndroidJar)) { throw 'Supply a JDK 17 and API 36 tools. Run Initialize-HeimdallAndroidStoreTools.ps1 first.' }
if ($Bundle -and $TestVariant) { throw 'A test package must not be submitted to Play.' }

function Invoke-Tool {
    param([string]$File, [string[]]$ToolArguments)
    & $File @ToolArguments
    if ($LASTEXITCODE) { throw "$(Split-Path $File -Leaf) exited with $LASTEXITCODE" }
}

$work = Join-Path $runtime ('build-' + [Guid]::NewGuid().ToString('N'))
$generated = Join-Path $work 'generated'
$classes = Join-Path $work 'classes'
$dex = Join-Path $work 'dex'
New-Item -ItemType Directory -Path $work,$generated,$classes,$dex | Out-Null
$resources = Join-Path $work 'resources.zip'
$unsigned = Join-Path $work 'unsigned.apk'
$aligned = Join-Path $work 'aligned.apk'
$classJar = Join-Path $work 'classes.jar'
$keystore = Join-Path $runtime 'heimdall-signing.p12'
$passwordFile = Join-Path $runtime 'signing-pass.txt'
$env:JAVA_HOME = $JavaHome
$decoder=Join-Path $runtime 'zxing-core-3.5.3.jar'
if(-not (Test-Path -LiteralPath $decoder)) { Invoke-WebRequest 'https://repo.maven.apache.org/maven2/com/google/zxing/core/3.5.3/core-3.5.3.jar' -OutFile $decoder }
if((Get-FileHash -LiteralPath $decoder -Algorithm SHA256).Hash -ne '8D8064C1636FDAEF7189DD9055C7D59950A8940A12F2293956446EC3C109FD82'){throw 'ZXing decoder checksum mismatch.'}

Invoke-Tool (Join-Path $BuildTools 'aapt2.exe') @('compile','--dir',(Join-Path $source 'res'),'-o',$resources)
$manifest=Join-Path $source 'AndroidManifest.xml'
if ($TestVariant) {
    $manifest=Join-Path $work 'AndroidManifest.xml'
    [IO.File]::WriteAllText($manifest,([IO.File]::ReadAllText((Join-Path $source 'AndroidManifest.xml')).Replace('package="local.heimdall.kiosk"','package="local.heimdall.releasecheck"')))
}
Invoke-Tool (Join-Path $BuildTools 'aapt2.exe') @('link','--manifest',$manifest,'-I',$AndroidJar,'--java',$generated,'-o',$unsigned,$resources)
$inputs = @(Get-ChildItem -LiteralPath $generated,(Join-Path $source 'java') -Filter '*.java' -Recurse | Select-Object -ExpandProperty FullName)
Invoke-Tool (Join-Path $JavaHome 'bin/javac.exe') (@('--release','8','-encoding','UTF-8','-classpath',($AndroidJar+';'+$decoder),'-d',$classes) + $inputs)
Invoke-Tool (Join-Path $JavaHome 'bin/jar.exe') @('--create','--file',$classJar,'-C',$classes,'.')
Invoke-Tool (Join-Path $BuildTools 'd8.bat') @('--lib',$AndroidJar,'--min-api','28','--output',$dex,$classJar,$decoder)
$archive = [IO.Compression.ZipFile]::Open($unsigned, [IO.Compression.ZipArchiveMode]::Update)
try {
    $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Join-Path $dex 'classes.dex'), 'classes.dex')
    $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Join-Path $root 'packaging/licenses/ZXing.txt'), 'assets/ZXing-LICENSE.txt')
} finally { $archive.Dispose() }
Invoke-Tool (Join-Path $BuildTools 'zipalign.exe') @('-f','4',$unsigned,$aligned)

if (-not (Test-Path -LiteralPath $passwordFile)) {
    if (Test-Path -LiteralPath $keystore) { throw 'Existing signing keystore has no matching password file.' }
    [IO.File]::WriteAllText($passwordFile, [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24)))
}
$env:HEIMDALL_APK_KEY_PASSWORD = [IO.File]::ReadAllText($passwordFile)
try {
    if (-not (Test-Path -LiteralPath $keystore)) {
        Invoke-Tool (Join-Path $JavaHome 'bin/keytool.exe') @('-genkeypair','-keystore',$keystore,'-storetype','PKCS12',
            '-storepass:env','HEIMDALL_APK_KEY_PASSWORD','-alias','heimdall','-keyalg','RSA','-keysize','2048',
            '-validity','3650','-dname','CN=Heimdall Local Android Launcher')
    }
    $apk = Join-Path $runtime $(if ($TestVariant) {'Heimdall-test.apk'} else {'Heimdall.apk'})
    Invoke-Tool (Join-Path $BuildTools 'apksigner.bat') @('sign','--alignment-preserved','true','--v1-signing-enabled','false','--ks',$keystore,'--ks-key-alias','heimdall',
        '--ks-pass','env:HEIMDALL_APK_KEY_PASSWORD','--out',$apk,$aligned)
    Invoke-Tool (Join-Path $BuildTools 'apksigner.bat') @('verify','--verbose',$apk)
    Get-Item -LiteralPath $apk | Select-Object FullName,Length
    if ($Bundle) {
        $bundletool=Join-Path $toolchain 'bundletool-all-1.18.3.jar'
        if (!(Test-Path -LiteralPath $bundletool) -or (Get-FileHash $bundletool -Algorithm SHA256).Hash -ne 'A099CFA1543F55593BC2ED16A70A7C67FE54B1747BB7301F37FDFD6D91028E29') { throw 'Run Initialize-HeimdallAndroidStoreTools.ps1 for the pinned bundletool.' }
        $proto=Join-Path $work 'proto.apk'
        Invoke-Tool (Join-Path $BuildTools 'aapt2.exe') @('link','--proto-format','--manifest',$manifest,'-I',$AndroidJar,'-o',$proto,$resources)
        $module=Join-Path $work 'base'
        [IO.Compression.ZipFile]::ExtractToDirectory($proto,$module)
        New-Item -ItemType Directory -Path (Join-Path $module 'manifest'),(Join-Path $module 'dex'),(Join-Path $module 'assets') | Out-Null
        Move-Item -LiteralPath (Join-Path $module 'AndroidManifest.xml') -Destination (Join-Path $module 'manifest/AndroidManifest.xml')
        Copy-Item -LiteralPath (Join-Path $dex 'classes.dex') -Destination (Join-Path $module 'dex/classes.dex')
        Copy-Item -LiteralPath (Join-Path $root 'packaging/licenses/ZXing.txt') -Destination (Join-Path $module 'assets/ZXing-LICENSE.txt')
        $baseZip=Join-Path $work 'base.zip'
        [IO.Compression.ZipFile]::CreateFromDirectory($module,$baseZip)
        $aab=Join-Path $runtime 'Heimdall.aab'
        Invoke-Tool (Join-Path $JavaHome 'bin/java.exe') @('-jar',$bundletool,'build-bundle',"--modules=$baseZip","--output=$aab",'--overwrite')
        Invoke-Tool (Join-Path $JavaHome 'bin/jarsigner.exe') @('-keystore',$keystore,'-storepass:env','HEIMDALL_APK_KEY_PASSWORD','-sigalg','SHA256withRSA','-digestalg','SHA-256',$aab,'heimdall')
        Invoke-Tool (Join-Path $JavaHome 'bin/java.exe') @('-jar',$bundletool,'validate',"--bundle=$aab")
        Invoke-Tool (Join-Path $JavaHome 'bin/jarsigner.exe') @('-verify',$aab)
        Get-Item -LiteralPath $aab | Select-Object FullName,Length
    }
} finally {
    Remove-Item Env:HEIMDALL_APK_KEY_PASSWORD
}
