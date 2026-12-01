[CmdletBinding()]
param([switch]$ReadOnly,[switch]$SmokeTest,[string]$RendererPath)
. "$PSScriptRoot/Release.Common.ps1"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$config=Read-HeimdallConfig
$origin=[Uri]$config.Hud.Origin
if($origin.Scheme -ne 'https' -or $origin.UserInfo -or $origin.AbsolutePath -ne '/' -or $origin.Query -or $origin.Fragment) { throw 'A configured HTTPS origin is required.' }
if(-not $RendererPath) { $RendererPath=Join-Path (Get-HeimdallRoot) 'publish/host/Heimdall.Host.exe' }
if(-not (Test-Path -LiteralPath $RendererPath)) { throw 'Install the QR-capable host before linking.' }
$state=Get-HeimdallState
$work=Join-Path $state ('link-'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $work | Out-Null
Protect-HeimdallState $work
$payloadFile=Join-Path $work 'link.txt'; $pngFile=Join-Path $work 'qr.png'
$hash=$null; $image=$null; $dialog=$null; $timer=$null
try {
    $code=& "$PSScriptRoot/New-HeimdallPairing.ps1" -ReadOnly:$ReadOnly
    $pending=Get-Content (Join-Path $state 'pairing.json') -Raw | ConvertFrom-Json
    $hash=$pending.hash
    $expires=[DateTimeOffset]::Parse($pending.expires)
    $scope=if($ReadOnly){'read'}else{'control'}
    $payload=$origin.GetLeftPart([UriPartial]::Authority)+"/#heimdall=1&code=$code&expires=$($expires.ToUnixTimeSeconds())&scope=$scope"
    [IO.File]::WriteAllText($payloadFile,$payload,[Text.UTF8Encoding]::new($false))
    $renderer=Start-Process -FilePath $RendererPath -ArgumentList @('--render-link-qr',('"'+$payloadFile+'"'),('"'+$pngFile+'"')) -WindowStyle Hidden -Wait -PassThru
    if($renderer.ExitCode -or -not (Test-Path -LiteralPath $pngFile)) { throw 'QR renderer failed. Update the Windows host and retry.' }
    if($SmokeTest) { 'Local PNG QR generated; closing invalidates the unused code.'; return }
    $image=[Drawing.Image]::FromFile($pngFile)
    $dialog=[Windows.Forms.Form]::new(); $dialog.Text='Link Heimdall display'; $dialog.ClientSize=[Drawing.Size]::new(560,680)
    $dialog.StartPosition='CenterParent'; $dialog.FormBorderStyle='FixedDialog'; $dialog.MaximizeBox=$false; $dialog.AutoScaleMode='Dpi'
    $caption=[Windows.Forms.Label]::new(); $caption.SetBounds(20,14,520,70)
    $caption.Text="Scan using Heimdall Android → Scan PC QR, or a camera/browser.`r`nPC: $($origin.Authority)`r`nAccess: $(if($ReadOnly){'READ-ONLY'}else{'READ AND WINDOWS CONTROLS'})"
    $picture=[Windows.Forms.PictureBox]::new(); $picture.SetBounds(60,90,440,440); $picture.SizeMode='Zoom'; $picture.BackColor=[Drawing.Color]::White; $picture.Image=$image
    $countdown=[Windows.Forms.Label]::new(); $countdown.SetBounds(20,540,520,24)
    $notice=[Windows.Forms.Label]::new(); $notice.SetBounds(20,570,520,65)
    $notice.Text='Install the workstation CA on the tablet first. This QR does not bypass certificate checks. Treat it as a temporary password; do not share screenshots. Closing this window cancels an unused code.'
    $close=[Windows.Forms.Button]::new(); $close.Text='Close / cancel unused link'; $close.SetBounds(140,635,280,40); $close.Add_Click({$dialog.Close()}.GetNewClosure())
    $dialog.Controls.AddRange(@($caption,$picture,$countdown,$notice,$close))
    $tick={
        $seconds=[Math]::Max(0,[int]($expires-[DateTimeOffset]::UtcNow).TotalSeconds)
        if($seconds -eq 0 -or -not (Test-Path -LiteralPath (Join-Path $state 'pairing.json'))) {
            $picture.Visible=$false; $countdown.Text='Link expired or consumed. Close and generate another if needed.'
        } else { $countdown.Text="One-time linking QR expires in $seconds seconds." }
    }.GetNewClosure()
    $timer=[Windows.Forms.Timer]::new(); $timer.Interval=1000; $timer.Add_Tick($tick); & $tick; $timer.Start()
    $null=$dialog.ShowDialog()
} finally {
    if($timer){$timer.Stop();$timer.Dispose()};if($dialog){$dialog.Dispose()};if($image){$image.Dispose()}
    # Delete only this operation's unused pairing record; never a newer code.
    $pendingFile=Join-Path $state 'pairing.json'
    if($hash -and (Test-Path -LiteralPath $pendingFile)) {
        try { $current=Get-Content -LiteralPath $pendingFile -Raw | ConvertFrom-Json; if($current.hash -eq $hash){Remove-Item -LiteralPath $pendingFile} } catch { }
    }
    foreach($file in $payloadFile,$pngFile){if(Test-Path -LiteralPath $file){Remove-Item -LiteralPath $file}}
    if(Test-Path -LiteralPath $work){Remove-Item -LiteralPath $work}
}
