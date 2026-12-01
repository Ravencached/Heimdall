[CmdletBinding()]
param([string]$RendererPath)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
if(-not $RendererPath){$RendererPath=Join-Path $root 'runtime/qr-host/Heimdall.Host.exe'}
$work=Join-Path $root ('runtime/link-check-'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $work | Out-Null
$payload='https://127.0.0.1:18443/#heimdall=1&code=0123456789&expires='+[DateTimeOffset]::UtcNow.AddMinutes(10).ToUnixTimeSeconds()+'&scope=read'
$text=Join-Path $work 'payload.txt';$png=Join-Path $work 'qr.png'
[IO.File]::WriteAllText($text,$payload,[Text.UTF8Encoding]::new($false))
$renderer=Start-Process -FilePath $RendererPath -ArgumentList @('--render-link-qr',('"'+$text+'"'),('"'+$png+'"')) -WindowStyle Hidden -Wait -PassThru
if($renderer.ExitCode -or -not (Test-Path -LiteralPath $png)){throw 'QR rendering failed.'}
$java=if(Test-Path "$root/runtime/android/toolchain/jdk") { Get-ChildItem "$root/runtime/android/toolchain/jdk" -Directory | Select-Object -ExpandProperty FullName -First 1 } else { $env:JAVA_HOME_17_X64 }
if(-not $java){$java=$env:JAVA_HOME};if(-not $java){throw 'JDK 17 or newer is required for QR decoder checks.'}
$decoder=Join-Path $root 'runtime/android/zxing-core-3.5.3.jar'
if(-not (Test-Path $decoder)){New-Item -ItemType Directory (Split-Path $decoder) -Force | Out-Null;Invoke-WebRequest 'https://repo.maven.apache.org/maven2/com/google/zxing/core/3.5.3/core-3.5.3.jar' -OutFile $decoder}
if((Get-FileHash $decoder -Algorithm SHA256).Hash -ne '8D8064C1636FDAEF7189DD9055C7D59950A8940A12F2293956446EC3C109FD82'){throw 'Decoder checksum mismatch.'}
& "$java/bin/javac.exe" --release 8 -classpath $decoder -d $work "$root/src/Heimdall.Android/java/local/heimdall/kiosk/LinkOffer.java" "$root/tests/HeimdallLinkChecks.java"
if($LASTEXITCODE){throw 'Native linking checks failed to compile.'}
& "$java/bin/java.exe" -classpath ($work+';'+$decoder) HeimdallLinkChecks $png
if($LASTEXITCODE){throw 'Native linking checks failed.'}
$old=$env:LOCALAPPDATA
try {
    $env:LOCALAPPDATA=$work;New-Item -ItemType Directory (Join-Path $work 'Heimdall') | Out-Null
    @{Hud=@{Origin='https://127.0.0.1:18443'}} | ConvertTo-Json -Depth 3 | Set-Content (Join-Path $work 'Heimdall/host.json')
    & "$root/scripts/Show-HeimdallLink.ps1" -ReadOnly -SmokeTest -RendererPath $RendererPath
    if(Test-Path (Join-Path $work 'Heimdall/pairing.json')){throw 'Closing left the QR code usable.'}
    if(Get-ChildItem (Join-Path $work 'Heimdall') -Directory -Filter link-*){throw 'Temporary QR credentials were retained.'}
}finally{$env:LOCALAPPDATA=$old}
'Windows QR lifecycle, unused-code cancellation and temporary-file cleanup passed.'
