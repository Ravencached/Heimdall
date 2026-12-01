[CmdletBinding()]
param([string]$JavaHome)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$runtime=Join-Path $root 'runtime/android'
if(!$JavaHome){$JavaHome=Get-ChildItem "$runtime/toolchain/jdk" -Directory | Select-Object -ExpandProperty FullName -First 1}
$java=Join-Path $JavaHome 'bin/java.exe'
$tool=Join-Path $runtime 'toolchain/bundletool-all-1.18.3.jar'
$bundle=Join-Path $runtime 'Heimdall.aab'
function Tool([string[]]$Arguments){$result=& $java -jar $tool @Arguments;if($LASTEXITCODE){throw 'bundletool failed'};return $result}
$null=Tool @('validate',"--bundle=$bundle")
[xml]$manifest=(Tool @('dump','manifest',"--bundle=$bundle")) -join "`n"
$ns=[Xml.XmlNamespaceManager]::new($manifest.NameTable);$ns.AddNamespace('a','http://schemas.android.com/apk/res/android')
if($manifest.manifest.package -ne 'local.heimdall.kiosk'){throw 'Unexpected application identity.'}
if($manifest.SelectSingleNode('/manifest/uses-sdk/@a:targetSdkVersion',$ns).Value -ne '36'){throw 'API target is not 36.'}
if($manifest.SelectSingleNode('/manifest/uses-sdk/@a:minSdkVersion',$ns).Value -ne '28'){throw 'Minimum API changed.'}
foreach($flag in @('allowBackup','usesCleartextTraffic')) {if($manifest.SelectSingleNode("/manifest/application/@a:$flag",$ns).Value -ne 'false'){throw "Unsafe $flag"}}
if($manifest.SelectSingleNode('/manifest/application/activity/@a:screenOrientation',$ns)){throw 'Activity is locked to one orientation.'}
foreach($feature in @('android.hardware.camera','android.hardware.camera.autofocus')) {
    if($manifest.SelectSingleNode("/manifest/uses-feature[@a:name='$feature']/@a:required",$ns).Value -ne 'false'){throw "Mandatory camera feature: $feature"}
}
$env:HEIMDALL_APK_KEY_PASSWORD=[IO.File]::ReadAllText((Join-Path $runtime 'signing-pass.txt'))
try {
    $apks=Join-Path $runtime 'Heimdall-validation.apks'
    $null=Tool @('build-apks',"--bundle=$bundle","--output=$apks",'--mode=universal','--overwrite',"--ks=$runtime/heimdall-signing.p12",'--ks-key-alias=heimdall',"--ks-pass=file:$runtime/signing-pass.txt","--key-pass=file:$runtime/signing-pass.txt")
    $work=Join-Path $runtime ('bundle-check-'+[Guid]::NewGuid().ToString('N'))
    [IO.Compression.ZipFile]::ExtractToDirectory($apks,$work)
    $signer=Get-ChildItem "$runtime/toolchain/build-tools36" -Filter apksigner.bat -Recurse | Select-Object -ExpandProperty FullName -First 1
    $env:JAVA_HOME=$JavaHome
    & $signer verify --verbose (Join-Path $work 'universal.apk')
    if($LASTEXITCODE){throw 'Generated universal APK signature is invalid.'}
    $zip=[IO.Compression.ZipFile]::OpenRead($bundle)
    try {if(@($zip.Entries | Where-Object {$_.FullName -like '*/lib/*'}).Count){throw 'Native libraries require a separate ABI/16-KB-page review.'}}finally{$zip.Dispose()}
    'Bundle manifest, permissions, orientation, TLS/backup flags and generated signed universal APK passed. No native libraries.'
} finally {Remove-Item Env:HEIMDALL_APK_KEY_PASSWORD}
