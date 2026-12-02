[CmdletBinding()]
param([string]$SessionExe=(Join-Path (Split-Path $PSScriptRoot) 'src/Heimdall.Session/bin/Release/net10.0-windows10.0.22621.0/Heimdall.Session.exe'))
$ErrorActionPreference='Stop';$root=Split-Path $PSScriptRoot
dotnet build "$PSScriptRoot/Heimdall.ButtonChecks" --no-restore | Out-Null;if($LASTEXITCODE){throw 'Marker receiver build failed.'}
$folder=Join-Path $root ('runtime/macro-dispatch-'+[Guid]::NewGuid().ToString('N'));New-Item -ItemType Directory $folder | Out-Null
$file=Join-Path $folder 'buttons.json';$marker=Join-Path $folder 'marker.json';$absent=Join-Path $folder 'must-not-run.json';$receiver=Join-Path $PSScriptRoot 'Heimdall.ButtonChecks/bin/Debug/net10.0-windows/Heimdall.ButtonChecks.exe'
$launch=@{kind='application';executable=$receiver;arguments=@('--marker',$marker,'literal $(not-a-command) & spaces')}
function Save-Deck($Steps){@{version=2;defaultProfile='gaming';profiles=@(@{id='gaming';name='Gaming';buttons=@(@{id='test';label='Test macro';icon='keyboard';kind='macro';steps=@($Steps);quick=$true})})}|ConvertTo-Json -Depth 12|Set-Content "$file.tmp";[IO.File]::Move("$file.tmp",$file,$true)}
Save-Deck @(@{kind='delay';value=1000},$launch)
$pipe='Heimdall.MacroTest.'+[Guid]::NewGuid().ToString('N');$oldPipe=$env:Desktop__Pipe;$env:Desktop__Pipe=$pipe
$helper=Start-Process $SessionExe -ArgumentList ('"--buttons-file='+$file+'"') -WorkingDirectory (Split-Path $SessionExe) -WindowStyle Hidden -PassThru;$env:Desktop__Pipe=$oldPipe
function Call([string]$category,[string]$action,[string]$profile='gaming'){
 $client=[IO.Pipes.NamedPipeClientStream]::new('.',$pipe,[IO.Pipes.PipeDirection]::InOut,[IO.Pipes.PipeOptions]::CurrentUserOnly)
 try{$client.Connect(5000);$writer=[IO.StreamWriter]::new($client);$reader=[IO.StreamReader]::new($client);$writer.WriteLine((@{category=$category;action=$action;profile=$profile}|ConvertTo-Json -Compress));$writer.Flush();$pending=$reader.ReadLineAsync();if(-not $pending.Wait(8000)){throw 'Macro helper timed out.'};return $pending.Result|ConvertFrom-Json}finally{$client.Dispose()}
}
function Wait-Finished {for($i=0;$i -lt 40;$i++){Start-Sleep -Milliseconds 100;$state=(Call state read).state;if($state.macro.status -notin 'running','cancelling'){return $state.macro}};throw 'Macro did not finish.'}
try{
 if((Call button test missing).status -ne 'failure'){throw 'Unknown profile accepted.'}
 $started=Call button test;if($started.reason -ne 'macro_started'){throw 'Macro not accepted.'}
 if((Call button test).reason -ne 'macro_already_running'){throw 'Concurrent macro accepted.'}
 $done=Wait-Finished;if($done.status -ne 'completed'){throw ('Macro application step failed: '+($done|ConvertTo-Json -Compress))}
 # Launch acceptance is separate from a cold .NET child finishing its write.
 # The receiver atomically publishes this marker; do not parse a partial file.
 $deadline=[DateTime]::UtcNow.AddSeconds(15)
 while(-not(Test-Path -LiteralPath $marker) -and [DateTime]::UtcNow -lt $deadline){Start-Sleep -Milliseconds 100}
 if(-not(Test-Path -LiteralPath $marker)){throw 'Launched marker receiver did not publish its result within 15 seconds.'}
 if(@(Get-Content $marker -Raw|ConvertFrom-Json)[0] -ne 'literal $(not-a-command) & spaces'){throw 'Literal argument changed.'}
 Save-Deck @(@{kind='delay';value=2000},@{kind='application';executable=$receiver;arguments=@('--marker',$absent)})
 $started=Call button test;$id=$started.state.macro.id;if((Call macro $id).status -ne 'success'){throw 'Cancel rejected.'}
 if((Wait-Finished).status -ne 'cancelled' -or (Test-Path $absent)){throw 'Cancelled macro executed later action.'}
 Save-Deck @(@{kind='application';executable=(Join-Path $folder 'missing.exe')},@{kind='application';executable=$receiver;arguments=@('--marker',$absent)})
 $null=Call button test;if((Wait-Finished).status -ne 'failed' -or (Test-Path $absent)){throw 'Failure did not stop macro.'}
 'Real helper macro sequencing, profile isolation, literal args, duplicate rejection, progress, cancellation and failure stopping passed. No keyboard/HDR/volume actions invoked.'
}finally{Stop-Process -Id $helper.Id -ErrorAction SilentlyContinue}
