[CmdletBinding()]
param([switch]$SmokeTest)
. "$PSScriptRoot/Release.Common.ps1"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$form = [Windows.Forms.Form]::new()
$form.Text='Heimdall Setup'; $form.Size=[Drawing.Size]::new(750,740)
$form.StartPosition='CenterScreen'; $form.MinimumSize=$form.Size
$form.AutoScaleMode='Dpi'
$layout=[Windows.Forms.FlowLayoutPanel]::new()
$layout.Dock='Fill'; $layout.FlowDirection='TopDown'; $layout.WrapContents=$false; $layout.AutoScroll=$true
$layout.Padding=[Windows.Forms.Padding]::new(18)
$form.Controls.Add($layout)
function Add-Label([string]$Text) {
    $label=[Windows.Forms.Label]::new(); $label.Text=$Text; $label.Width=680; $label.Height=38
    $layout.Controls.Add($label)
}
function Add-Input([string]$Text,[string]$Value) {
    Add-Label $Text
    $input=[Windows.Forms.TextBox]::new(); $input.Text=$Value; $input.Width=660
    $layout.Controls.Add($input); return $input
}
Add-Label 'Set up this Windows account, then open the HTTPS address on your tablet. Windows 11 x64; use a reserved LAN IPv4 address.'
$addresses=[Windows.Forms.ComboBox]::new(); $addresses.Width=660; $addresses.DropDownStyle='DropDownList'
Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.IPAddress -notlike '169.254.*' } |
    ForEach-Object { $null=$addresses.Items.Add($_.IPAddress) }
if ($addresses.Items.Count) { $addresses.SelectedIndex=0 }
Add-Label 'Workstation LAN address (network must use the Private profile)'; $layout.Controls.Add($addresses)
$title=Add-Input 'Default header' 'HEIMDALL // COMMAND HUD'
$node=Add-Input 'Default node label' $env:COMPUTERNAME
$mode=[Windows.Forms.ComboBox]::new(); $mode.Width=660; $mode.DropDownStyle='DropDownList'
@('Standalone','External','WindowsOnly') | ForEach-Object { $null=$mode.Items.Add($_) }; $mode.SelectedIndex=0
Add-Label 'Hardware collector: Standalone, existing structured feed, or Windows metrics only'; $layout.Controls.Add($mode)
$feed=Add-Input 'External feed (only for External mode)' (Join-Path $env:LOCALAPPDATA 'YggWidgets/heimdall-sensors.json')
$buttons=[Windows.Forms.FlowLayoutPanel]::new(); $buttons.Width=680; $buttons.Height=185
$layout.Controls.Add($buttons)
$output=[Windows.Forms.TextBox]::new(); $output.Multiline=$true; $output.ReadOnly=$true
$output.ScrollBars='Vertical'; $output.Width=660; $output.Height=150; $layout.Controls.Add($output)
function Add-Button([string]$Text,[scriptblock]$Action) {
    $button=[Windows.Forms.Button]::new(); $button.Text=$Text; $button.Width=158; $button.Height=38
    $button.Add_Click({
        $form.UseWaitCursor=$true
        try { $result = & $Action 2>&1 | Out-String; $output.Text=$result }
        catch { $output.Text=$_.Exception.Message }
        finally { $form.UseWaitCursor=$false }
    }.GetNewClosure())
    $buttons.Controls.Add($button)
}
Add-Button '1. Configure' {
    if (-not $addresses.SelectedItem) { throw 'Select a LAN address.' }
    & "$PSScriptRoot/Configure-Heimdall.ps1" -Address $addresses.SelectedItem -Title $title.Text -Node $node.Text -SensorMode $mode.SelectedItem -ExternalFeed $feed.Text
}
Add-Button '2. Firewall (UAC)' {
    $config=Join-Path (Get-HeimdallState) 'host.json'
    $arguments='-NoProfile -File "' + "$PSScriptRoot/Set-HeimdallFirewall.ps1" + '" -Release -ConfigPath "' + $config + '"'
    $process=Start-Process (Join-Path $PSHOME 'pwsh.exe') -ArgumentList $arguments -Verb RunAs -WindowStyle Hidden -Wait -PassThru
    if ($process.ExitCode) { throw 'Firewall setup failed or was cancelled. Check that the selected network is Private.' }
    'Private-profile local-subnet firewall rule configured.'
}
Add-Button '3. Start' { & "$PSScriptRoot/Manage-Heimdall.ps1" Start; 'Started. Open the dashboard address on the tablet.' }
Add-Button '4. Tablet guide' {
    $config=Read-HeimdallConfig
    $cer=Join-Path (Get-HeimdallState) 'Heimdall-Tablet-CA.cer'
    Start-Process explorer.exe -ArgumentList ('/select,"' + $cer + '"')
    "Copy only Heimdall-Tablet-CA.cer to your tablet using a trusted channel and install it as a CA. Never copy server.pfx or host.json.`r`nAddress: $($config.Hud.Origin)`r`nCA SHA-256: $((Get-FileHash -LiteralPath $cer).Hash)`r`nIn the Android app enter this address. In a browser open it directly. If certificate installation is blocked, use the troubleshooting guide; do not disable certificate checks."
}
Add-Button 'Pair (control)' { & "$PSScriptRoot/New-HeimdallPairing.ps1" -Show; 'Pairing code displayed; expires after ten minutes.' }
Add-Button 'Pair (read-only)' { & "$PSScriptRoot/New-HeimdallPairing.ps1" -ReadOnly -Show; 'Read-only code displayed; expires after ten minutes.' }
Add-Button 'Status' { & "$PSScriptRoot/Manage-Heimdall.ps1" Status }
Add-Button 'Enable at logon' { & "$PSScriptRoot/Manage-Heimdall.ps1" EnableStartup; 'Enabled for this user. Validate reboot and login/logout before release acceptance.' }
Add-Button 'Stop' { & "$PSScriptRoot/Manage-Heimdall.ps1" Stop; 'Stopped.' }
Add-Button 'Disable startup' { & "$PSScriptRoot/Manage-Heimdall.ps1" DisableStartup; 'Startup removed; running processes were not stopped.' }
Add-Button 'Export diagnostics' { & "$PSScriptRoot/Export-HeimdallDiagnostics.ps1" }
Add-Button 'System buttons' { & "$PSScriptRoot/Edit-HeimdallButtons.ps1" }
Add-Button 'Help' { Start-Process notepad.exe -ArgumentList ('"' + (Join-Path (Get-HeimdallRoot) 'docs/QUICKSTART.txt') + '"') }
if (Test-Path -LiteralPath (Join-Path (Get-HeimdallState) 'host.json')) {
    $output.Text='Existing configuration found. It will be preserved. Use Start and Status; for upgrades re-enable startup after validation.'
}
if ($SmokeTest) {
    if ($buttons.Controls.Count -ne 13 -or -not $addresses.Items.Count) { throw 'Setup form controls or interface discovery failed.' }
    'Setup form instantiated; 13 management actions and LAN interface discovery passed.'
    $form.Dispose()
} else { $null=$form.ShowDialog() }
