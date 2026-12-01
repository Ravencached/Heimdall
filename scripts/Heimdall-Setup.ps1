[CmdletBinding()]
param([switch]$SmokeTest)
. "$PSScriptRoot/Release.Common.ps1"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$form = [Windows.Forms.Form]::new()
$form.Text='Heimdall Companion'; $form.Size=[Drawing.Size]::new(850,820)
$form.StartPosition='CenterScreen'; $form.MinimumSize=$form.Size
$form.AutoScaleMode='Dpi'
$tabs=[Windows.Forms.TabControl]::new(); $tabs.Dock='Fill'; $form.Controls.Add($tabs)
$pages=@{}
foreach($name in 'Home','Connect tablet','Customize','Startup and recovery','Help and updates') {
    $page=[Windows.Forms.TabPage]::new($name)
    $panel=[Windows.Forms.FlowLayoutPanel]::new(); $panel.Dock='Fill'; $panel.FlowDirection='TopDown'
    $panel.WrapContents=$false; $panel.AutoScroll=$true; $panel.Padding=[Windows.Forms.Padding]::new(18)
    $page.Controls.Add($panel); $tabs.TabPages.Add($page); $pages[$name]=$panel
}
$layout=$pages['Connect tablet']
$layout.Dock='Fill'; $layout.FlowDirection='TopDown'; $layout.WrapContents=$false; $layout.AutoScroll=$true
$layout.Padding=[Windows.Forms.Padding]::new(18)
function Add-Label([string]$Text) {
    $label=[Windows.Forms.Label]::new(); $label.Text=$Text; $label.Width=680; $label.AutoSize=$true
    $label.MaximumSize=[Drawing.Size]::new(680,0); $label.Margin=[Windows.Forms.Padding]::new(0,8,0,8)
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
$buttons=[Windows.Forms.FlowLayoutPanel]::new(); $buttons.Width=680; $buttons.Height=215
$layout.Controls.Add($buttons)
$output=[Windows.Forms.TextBox]::new(); $output.Multiline=$true; $output.ReadOnly=$true
$output.ScrollBars='Vertical'; $output.Dock='Bottom'; $output.Height=150; $output.AccessibleName='Action result'; $form.Controls.Add($output)
$actions=[Collections.Generic.List[Windows.Forms.Button]]::new()
function Add-Button([string]$Text,[scriptblock]$Action) {
    $button=[Windows.Forms.Button]::new(); $button.Text=$Text; $button.Width=205; $button.Height=44
    $button.Add_Click({
        $form.UseWaitCursor=$true
        try { $result = & $Action 2>&1 | Out-String; $output.Text=$result }
        catch { $output.Text=$_.Exception.Message }
        finally { $form.UseWaitCursor=$false }
    }.GetNewClosure())
    $buttons.Controls.Add($button)
    $actions.Add($button)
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
Add-Button 'Link QR (control)' { & "$PSScriptRoot/Show-HeimdallLink.ps1"; 'QR closed. Any unused code was cancelled.' }
Add-Button 'Link QR (read-only)' { & "$PSScriptRoot/Show-HeimdallLink.ps1" -ReadOnly; 'QR closed. Any unused code was cancelled.' }
Add-Button 'Copy HTTPS address' { $config=Read-HeimdallConfig; [Windows.Forms.Clipboard]::SetText($config.Hud.Origin); 'Address copied. No credentials copied.' }
$buttons=[Windows.Forms.FlowLayoutPanel]::new(); $buttons.Width=680; $buttons.Height=215; $pages['Startup and recovery'].Controls.Add($buttons)
Add-Button 'Status' { & "$PSScriptRoot/Manage-Heimdall.ps1" Status }
Add-Button 'Enable at logon' { & "$PSScriptRoot/Manage-Heimdall.ps1" EnableStartup; 'Enabled for this user. Validate reboot and login/logout before release acceptance.' }
Add-Button 'Stop' { & "$PSScriptRoot/Manage-Heimdall.ps1" Stop; 'Stopped.' }
Add-Button 'Disable startup' { & "$PSScriptRoot/Manage-Heimdall.ps1" DisableStartup; 'Startup removed; running processes were not stopped.' }
Add-Button 'Export diagnostics' { & "$PSScriptRoot/Export-HeimdallDiagnostics.ps1" }
$buttons=[Windows.Forms.FlowLayoutPanel]::new(); $buttons.Width=680; $buttons.Height=60; $pages.Customize.Controls.Add($buttons)
Add-Button 'System buttons' { & "$PSScriptRoot/Edit-HeimdallButtons.ps1" }
$layout=$pages.Customize
Add-Label 'On the tablet, open Settings for Overview, Gaming, Compact or Controls layouts. Theme designer provides real PNG frames, palettes and local images. Preview before saving. Appearance packs share only colors, frame and layout; names, pairing and executable buttons are excluded.'
$buttons=[Windows.Forms.FlowLayoutPanel]::new(); $buttons.Width=680; $buttons.Height=60; $layout.Controls.Add($buttons)
Add-Button 'Appearance guide' { Start-Process notepad.exe -ArgumentList ('"'+(Join-Path (Get-HeimdallRoot) 'docs/appearance.md')+'"') }
$layout=$pages['Help and updates']
Add-Label 'Updates are manual. Review release notes and install under the same Windows account to preserve configuration. Checking GitHub sends no device information and happens only when you click.'
$buttons=[Windows.Forms.FlowLayoutPanel]::new(); $buttons.Width=680; $buttons.Height=165; $layout.Controls.Add($buttons)
Add-Button 'Help' { Start-Process notepad.exe -ArgumentList ('"' + (Join-Path (Get-HeimdallRoot) 'docs/QUICKSTART.txt') + '"') }
Add-Button 'Check published version' {
    $releases=Invoke-RestMethod 'https://api.github.com/repos/Ravencached/Heimdall/releases?per_page=10' -Headers @{'User-Agent'='Heimdall-Companion'} -TimeoutSec 12
    $release=$releases | Where-Object { -not $_.draft } | Sort-Object { [DateTimeOffset]$_.published_at } -Descending | Select-Object -First 1
    if(-not $release) { throw 'No published release was found.' }
    $hostFile=Join-Path (Get-HeimdallRoot) 'publish/host/Heimdall.Host.exe'
    $installed=if(Test-Path -LiteralPath $hostFile) { (Get-Item -LiteralPath $hostFile).VersionInfo.ProductVersion } else { 'development checkout' }
    "Installed: $installed`r`nLatest published: $($release.tag_name)`r`nPublished: $($release.published_at)`r`nUse Downloads to review. No update was installed."
}
Add-Button 'Downloads' { Start-Process 'https://github.com/Ravencached/Heimdall/releases'; 'Release notes and downloads opened.' }
Add-Button 'Troubleshooting' { Start-Process notepad.exe -ArgumentList ('"'+(Join-Path (Get-HeimdallRoot) 'docs/troubleshooting.md')+'"') }
Add-Button 'Bugs / feature requests' { try { Start-Process 'mailto:Dev@ravencache.dev' } catch { }; 'Email Dev@ravencache.dev. Include version, hardware, client and provider status. Review diagnostics before sharing. A configured mail app is needed to compose directly.' }
Add-Button 'Optional support' { Start-Process 'https://ko-fi.com/ravencache'; 'Support is optional; all features remain available.' }
$layout=$pages.Home
Add-Label 'HEIMDALL — your PC command console'
Add-Label 'Turn a spare tablet into a dedicated dashboard. Start with Connect tablet, customize on the display, then enable startup after readings and actions work. No account or subscription.'
Add-Label 'Setup: 1 Configure → 2 Allow Private LAN → 3 Start → 4 Install tablet certificate → 5 Pair. Existing credentials are preserved. Never copy host.json or server.pfx to another device.'
$buttons=[Windows.Forms.FlowLayoutPanel]::new(); $buttons.Width=680; $buttons.Height=120; $layout.Controls.Add($buttons)
Add-Button 'Start Heimdall' { & "$PSScriptRoot/Manage-Heimdall.ps1" Start; 'Started. Use Connect tablet to pair a display.' }
Add-Button 'Status' { & "$PSScriptRoot/Manage-Heimdall.ps1" Status }
Add-Button 'Open dashboard' { $config=Read-HeimdallConfig; Start-Process $config.Hud.Origin; 'Dashboard opened.' }
Add-Button 'Connect a tablet' { $tabs.SelectedIndex=1; 'Follow the numbered steps. Existing configuration is preserved.' }
Add-Button 'Customize' { $tabs.SelectedIndex=2; 'Use System buttons here and Settings on the tablet.' }
if (Test-Path -LiteralPath (Join-Path (Get-HeimdallState) 'host.json')) {
    $output.Text='Existing configuration found. It will be preserved. Use Start and Status; for upgrades re-enable startup after validation.'
    try {
        $existing=Read-HeimdallConfig; $address=([Uri]$existing.Hud.Origin).Host
        if(-not $addresses.Items.Contains($address)) { $null=$addresses.Items.Add($address) }; $addresses.SelectedItem=$address
        $title.Text=$existing.Hud.Title; $node.Text=$existing.Hud.Node
        if($mode.Items.Contains($existing.Telemetry.Mode)) { $mode.SelectedItem=$existing.Telemetry.Mode }
        $feed.Text=$existing.Telemetry.Feed
        foreach($control in $addresses,$title,$node,$mode,$feed) { $control.Enabled=$false }
    } catch { $output.Text+=' Configuration could not be displayed. It was not changed.' }
}
if ($SmokeTest) {
    if ($tabs.TabPages.Count -ne 5 -or $actions.Count -lt 25 -or -not $addresses.Items.Count) { throw 'Companion controls or interface discovery failed.' }
    if(($actions | Where-Object Height -lt 44).Count) { throw 'Companion action targets are too small.' }
    "Companion instantiated; five pages, $($actions.Count) actions, 44px targets and LAN discovery passed."
    $form.Dispose()
} else { $null=$form.ShowDialog() }
