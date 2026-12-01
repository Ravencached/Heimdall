[CmdletBinding()]
param([string]$Output)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
if(-not $Output) { $Output=Join-Path $root 'runtime/Heimdall-tour.mp4' }
$ffmpeg=(Get-Command ffmpeg -ErrorAction Stop).Source
$shots=@('overview','game-metrics','layout-gaming','layout-compact','layout-controls','frame-picker')
$captions=@('Your spare tablet. Your PC command console.','Hardware readings and expandable game performance.','Gaming layout and a look that fits your desk.','Compact essentials, with media and system controls.','A dedicated touch deck for the actions you use.','Real image frames. Custom palettes. Shareable looks.')
$work=Join-Path $root 'runtime/tour-build'
New-Item -ItemType Directory -Force $work,(Split-Path ([IO.Path]::GetFullPath($Output))) | Out-Null
Copy-Item (Join-Path $env:WINDIR 'Fonts/consola.ttf') (Join-Path $work 'Console.ttf') -Force
$list=@()
foreach($shot in $shots) {
    $path=Join-Path $root "docs/screenshots/$shot.png"
    if(-not (Test-Path -LiteralPath $path)) { throw "Missing screenshot: $shot. Run the release capture first." }
    $list+="file '$($path.Replace('\','/'))'"; $list+='duration 5'
}
$list+="file '$((Join-Path $root 'docs/screenshots/frame-picker.png').Replace('\','/'))'"
[IO.File]::WriteAllLines((Join-Path $work 'images.txt'),$list,[Text.UTF8Encoding]::new($false))
$filters=@('scale=1280:800:force_original_aspect_ratio=decrease','pad=1280:800:(ow-iw)/2:(oh-ih)/2:color=0x030b09','setsar=1','drawbox=x=0:y=ih-70:w=iw:h=70:color=black@0.88:t=fill')
for($i=0;$i -lt $captions.Count;$i++) {
    $filters+="drawtext=fontfile=Console.ttf:text='$($captions[$i])':fontcolor=white:fontsize=23:x=(w-tw)/2:y=h-55:enable='between(t,$($i*5),$(($i+1)*5))'"
}
$filters+="drawtext=fontfile=Console.ttf:text='Recorded UI examples - hardware results vary - no Windows actions invoked':fontcolor=0xa5c5b8:fontsize=13:x=(w-tw)/2:y=h-23"
Push-Location $work
try { & $ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i (Join-Path $work 'images.txt') -vf ($filters -join ',') -t 30 -r 24 -c:v libx264 -preset veryfast -threads 2 -pix_fmt yuv420p -movflags +faststart $Output }
finally { Pop-Location }
if($LASTEXITCODE) { throw 'Tour video encoding failed.' }
Get-Item -LiteralPath $Output | Select-Object FullName,Length
