[CmdletBinding()]
param([string]$SessionExe=(Join-Path (Split-Path $PSScriptRoot) 'src/Heimdall.Session/bin/Debug/net10.0-windows10.0.22621.0/Heimdall.Session.exe'))
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
dotnet build "$PSScriptRoot/Heimdall.ButtonChecks" --no-restore | Out-Null
if($LASTEXITCODE){throw 'Build button checks first.'}
$folder=Join-Path $root ('runtime/button-dispatch-'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $folder|Out-Null
$file=Join-Path $folder 'buttons.json'; $marker=Join-Path $folder 'launched.json'
$receiver=Join-Path $PSScriptRoot 'Heimdall.ButtonChecks/bin/Debug/net10.0-windows/Heimdall.ButtonChecks.exe'
$literal='literal $(not-a-command) & spaces'
function Save-Buttons($Buttons){ConvertTo-Json -InputObject @($Buttons) -Depth 6|Set-Content "$file.tmp";[IO.File]::Move("$file.tmp",$file,$true)}
Save-Buttons @(@{id='test';label='Test';icon='launch';kind='application';executable=$receiver;arguments=@('--marker',$marker,$literal)})
$pipe='Heimdall.ButtonTest.'+[Guid]::NewGuid().ToString('N')
$oldPipe=$env:Desktop__Pipe
$env:Desktop__Pipe=$pipe
$helper=Start-Process $SessionExe -ArgumentList ('"--buttons-file='+$file+'"') -WorkingDirectory (Split-Path $SessionExe) -WindowStyle Hidden -PassThru
$env:Desktop__Pipe=$oldPipe
function Call-Button($Id){
    $client=[IO.Pipes.NamedPipeClientStream]::new('.',$pipe,[IO.Pipes.PipeDirection]::InOut,[IO.Pipes.PipeOptions]::CurrentUserOnly)
    try{
        $client.Connect(5000);$client.ReadMode='Byte'
        $writer=[IO.StreamWriter]::new($client,[Text.UTF8Encoding]::new($false),1024,$true);$writer.AutoFlush=$true
        $reader=[IO.StreamReader]::new($client,[Text.UTF8Encoding]::new($false),$false,1024,$true)
        $writer.WriteLine((@{category='button';action=$Id}|ConvertTo-Json -Compress))
        $pending=$reader.ReadLineAsync();if(-not $pending.Wait(8000)){throw 'Button reply timeout'}
        $pending.Result|ConvertFrom-Json
    }finally{$client.Dispose()}
}
try{
    $reply=Call-Button test
    if($reply.status -ne 'success'){throw ($reply|ConvertTo-Json -Compress)}
    for($i=0;$i -lt 20 -and -not(Test-Path $marker);$i++){Start-Sleep -Milliseconds 100}
    if(@(Get-Content $marker -Raw|ConvertFrom-Json)[0] -ne $literal){throw 'Application argument boundaries changed'}
    if((Call-Button unknown).reason -ne 'button_not_configured'){throw 'Unknown button was accepted'}
    Save-Buttons @(@{id='missing';label='Missing';icon='launch';kind='application';executable=(Join-Path $folder 'absent.exe')})
    if((Call-Button missing).reason -ne 'application_not_found'){throw 'Missing application did not report an error'}
    if((Call-Button test).reason -ne 'button_not_configured'){throw 'Removed action remained callable'}
    Set-Content $file '{invalid'
    if((Call-Button missing).reason -ne 'button_configuration_invalid'){throw 'Malformed configuration did not fail closed'}
    'Real helper application dispatch, literal arguments, hot reload/removal and failure states passed. No keyboard events injected.'
}finally{Stop-Process -Id $helper.Id -ErrorAction SilentlyContinue}
