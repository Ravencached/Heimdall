[CmdletBinding()]
param([switch]$SmokeTest,[switch]$TestSave,[string]$StateDirectory=(Join-Path $env:LOCALAPPDATA 'Heimdall'),[string]$ValidatorPath)
if(-not $SmokeTest){& "$PSScriptRoot/Edit-HeimdallDeck.ps1" -StateDirectory $StateDirectory -ValidatorPath $ValidatorPath;return}
. "$PSScriptRoot/Release.Common.ps1"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$path=Join-Path $StateDirectory 'buttons.json'
$defaults=@(
    @{id='hdr';label='HDR';icon='screen';kind='builtin';builtin='hdr'},
    @{id='clock';label='CLOCK MODE';icon='clock';kind='builtin';builtin='clock'}
)
$initialError=''
try{
    $existing=if(Test-Path -LiteralPath $path){@(Get-Content -LiteralPath $path -Raw|ConvertFrom-Json)}else{$defaults}
    if($existing.Count -lt 1 -or $existing.Count -gt 4 -or @($existing|Where-Object{-not $_.id -or $_.id -notmatch '^[a-z][a-z0-9-]{0,31}$'}).Count -or @($existing.id|Select-Object -Unique).Count -ne $existing.Count){throw 'Invalid positions or IDs'}
}
catch{$existing=$defaults;$initialError='Existing configuration could not be read. Defaults shown; Save replaces the invalid file.'}
$window=[Windows.Forms.Form]::new(); $window.Text='Heimdall — System buttons'
$window.Size=[Drawing.Size]::new(720,700); $window.MinimumSize=$window.Size; $window.StartPosition='CenterScreen'; $window.AutoScaleMode='Dpi'
$tabs=[Windows.Forms.TabControl]::new(); $tabs.Location=[Drawing.Point]::new(14,14); $tabs.Size=[Drawing.Size]::new(675,510)
$window.Controls.Add($tabs)
$rows=@()
function Field($Page,[string]$Text,[int]$Y,[object]$Control) {
    $label=[Windows.Forms.Label]::new(); $label.Text=$Text; $label.Location=[Drawing.Point]::new(16,$Y); $label.Size=[Drawing.Size]::new(145,25); $Page.Controls.Add($label)
    $Control.Location=[Drawing.Point]::new(165,$Y); $Control.Width=450; $Page.Controls.Add($Control)
    return $Control
}
function TextField($Page,$Label,$Y,$Value) {
    $text=[Windows.Forms.TextBox]::new(); $text.Text=$Value; Field $Page $Label $Y $text
}
function Choice($Page,$Label,$Y,$Values,$Value) {
    $combo=[Windows.Forms.ComboBox]::new(); $combo.DropDownStyle='DropDownList'; $combo.Items.AddRange([object[]]$Values)
    $combo.SelectedItem=$Value; if($combo.SelectedIndex -lt 0){$combo.SelectedIndex=0}; Field $Page $Label $Y $combo
}
for($index=0;$index -lt 4;$index++) {
    $item=if($index -lt $existing.Count){$existing[$index]}else{@{id="slot-$($index+1)";label='';icon='keyboard';kind='shortcut'}}
    $page=[Windows.Forms.TabPage]::new(); $page.Text="Position $($index+1)"; $tabs.TabPages.Add($page)
    $enabled=[Windows.Forms.CheckBox]::new(); $enabled.Text='Show this button'; $enabled.Checked=$index -lt $existing.Count
    $null=Field $page 'Enabled' 18 $enabled
    $label=TextField $page 'Label (max 20)' 55 $item.label; $label.MaxLength=20
    $icon=Choice $page 'Icon' 92 @('screen','clock','game','music','volume','mute','settings','home','disk','network','services','history','keyboard','launch') $item.icon
    $kind=Choice $page 'Action type' 129 @('builtin','shortcut','application') $item.kind
    $builtin=Choice $page 'Built-in action' 166 @('hdr','clock','volume-up','volume-down','mute','previous','play-pause','next') $item.builtin
    $shortcut=TextField $page 'Keyboard shortcut' 203 $item.shortcut
    $executable=TextField $page 'Application (.exe)' 240 $item.executable; $executable.Width=355
    $browse=[Windows.Forms.Button]::new(); $browse.Text='Browse…'; $browse.Location=[Drawing.Point]::new(525,239); $browse.Size=[Drawing.Size]::new(90,27); $page.Controls.Add($browse)
    $browse.Add_Click({
        $picker=[Windows.Forms.OpenFileDialog]::new(); $picker.Filter='Applications (*.exe)|*.exe'; $picker.CheckFileExists=$true
        if($picker.ShowDialog() -eq 'OK'){$executable.Text=$picker.FileName}; $picker.Dispose()
    }.GetNewClosure())
    $arguments=TextField $page 'Arguments (one/line)' 277 ($item.arguments -join "`r`n"); $arguments.Multiline=$true; $arguments.Height=80; $arguments.ScrollBars='Vertical'
    $help=[Windows.Forms.Label]::new(); $help.Location=[Drawing.Point]::new(16,375); $help.Size=[Drawing.Size]::new(610,80)
    $help.Text='Shortcuts: Ctrl+Shift+M, Win+Alt+B, or F13. They act on the current Windows foreground app. Application launches use a local .exe with separate arguments; no shell command is constructed. Blank/disabled positions disappear. Changes appear on paired displays automatically.'
    $page.Controls.Add($help)
    $update={ $builtin.Enabled=$kind.SelectedItem -eq 'builtin'; $shortcut.Enabled=$kind.SelectedItem -eq 'shortcut'; $executable.Enabled=$browse.Enabled=$arguments.Enabled=$kind.SelectedItem -eq 'application' }.GetNewClosure()
    $kind.Add_SelectedIndexChanged($update); & $update
    $rows+=@{id=$item.id;enabled=$enabled;label=$label;icon=$icon;kind=$kind;builtin=$builtin;shortcut=$shortcut;executable=$executable;arguments=$arguments}
}
$status=[Windows.Forms.Label]::new(); $status.Location=[Drawing.Point]::new(18,535); $status.Size=[Drawing.Size]::new(665,55)
$status.Text='Assignments apply to this Windows account. Only control-paired clients can invoke Windows actions; Clock Mode also works read-only.'; $window.Controls.Add($status)
if($initialError){$status.Text=$initialError}
$save=[Windows.Forms.Button]::new(); $save.Text='Save buttons'; $save.Location=[Drawing.Point]::new(490,600); $save.Size=[Drawing.Size]::new(180,36); $window.Controls.Add($save)
$saveAction={
    $temporary=$null
    try {
        $buttons=@(foreach($row in $rows){
            if(-not $row.enabled.Checked){continue}
            $button=[ordered]@{id=$row.id;label=$row.label.Text.Trim();icon=[string]$row.icon.SelectedItem;kind=[string]$row.kind.SelectedItem}
            switch($button.kind){
                'builtin'{$button.builtin=[string]$row.builtin.SelectedItem}
                'shortcut'{$button.shortcut=$row.shortcut.Text.Trim()}
                'application'{$button.executable=$row.executable.Text.Trim();$button.arguments=@($row.arguments.Lines|Where-Object{$_ -ne ''})}
            }
            $button
        })
        if(-not $buttons.Count){throw 'Enable at least one button.'}
        New-Item -ItemType Directory -Force $StateDirectory|Out-Null
        Protect-HeimdallState $StateDirectory
        $temporary=Join-Path $StateDirectory ('buttons-'+[Guid]::NewGuid().ToString('N')+'.tmp')
        ConvertTo-Json -InputObject $buttons -Depth 6|Set-Content -LiteralPath $temporary -Encoding utf8
        $validator=if($ValidatorPath){$ValidatorPath}else{Join-Path (Get-HeimdallRoot) 'publish/host/Heimdall.Host.exe'}
        $validation=Start-Process $validator -ArgumentList ('--validate-buttons "'+$temporary+'"') -WindowStyle Hidden -Wait -PassThru
        if($validation.ExitCode){throw 'Check labels, supported shortcuts and local .exe paths. Each label needs 1–20 characters.'}
        [IO.File]::Move($temporary,$path,$true); $temporary=$null
        $status.Text='Saved. Paired displays update automatically; no restart is needed.'
    } catch{$status.Text=$_.Exception.Message}
    finally{if($temporary -and (Test-Path -LiteralPath $temporary)){Remove-Item -LiteralPath $temporary}}
}
$save.Add_Click($saveAction)
if($TestSave){
    $safeRoot=[IO.Path]::GetFullPath((Join-Path (Get-HeimdallRoot) 'runtime'))+'\'
    if(-not $SmokeTest -or -not [IO.Path]::GetFullPath($StateDirectory).StartsWith($safeRoot,[StringComparison]::OrdinalIgnoreCase)){throw 'TestSave requires an isolated runtime directory and SmokeTest.'}
    $rows[2].enabled.Checked=$true;$rows[2].label.Text='TEST SHORTCUT';$rows[2].shortcut.Text='Ctrl+Shift+M'
    $rows[3].enabled.Checked=$true;$rows[3].label.Text='TEST APP';$rows[3].kind.SelectedItem='application';$rows[3].executable.Text=Join-Path $env:WINDIR 'System32/notepad.exe'
    & $saveAction
    if(-not(Test-Path -LiteralPath $path)){throw ('Editor save failed: '+$status.Text)}
    $saved=@(Get-Content -LiteralPath $path -Raw|ConvertFrom-Json)
    if($saved.Count -ne 4 -or $saved[2].shortcut -ne 'Ctrl+Shift+M' -or $saved[3].kind -ne 'application'){throw 'Editor round trip failed'}
    'Editor validated and atomically saved four configured actions.'
}
if($SmokeTest){if($tabs.TabPages.Count -ne 4){throw 'Missing editor positions'};'Four-position Windows button editor instantiated.';$window.Dispose()}
else{$null=$window.ShowDialog()}
