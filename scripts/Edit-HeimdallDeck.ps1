[CmdletBinding()]
param([string]$StateDirectory=(Join-Path $env:LOCALAPPDATA 'Heimdall'),[string]$ValidatorPath,[switch]$SmokeTest,[switch]$TestSave)
. "$PSScriptRoot/Release.Common.ps1"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$path=Join-Path $StateDirectory 'buttons.json'
if(-not $ValidatorPath){$ValidatorPath=Join-Path (Get-HeimdallRoot) 'publish/host/Heimdall.Host.exe'}
$defaultButtons=@(@{id='hdr';label='HDR';icon='screen';kind='builtin';builtin='hdr';quick=$true},@{id='clock';label='CLOCK MODE';icon='clock';kind='builtin';builtin='clock';quick=$true})
$script:deckDoc=@{version=2;defaultProfile='default';profiles=@(@{id='default';name='Default';buttons=$defaultButtons})}
$initialError=''
try {
    if(Test-Path $path){
        $validation=Start-Process $ValidatorPath -ArgumentList ('--validate-buttons "'+$path+'"') -WindowStyle Hidden -Wait -PassThru
        if($validation.ExitCode){throw 'Invalid existing configuration'}
        $loaded=Get-Content $path -Raw | ConvertFrom-Json -AsHashtable
        if($loaded -is [array]){$script:deckDoc.profiles[0].buttons=@($loaded)}else{$script:deckDoc=$loaded}
    }
}catch{$initialError='Existing configuration is invalid. Defaults are shown; saving will back up and replace it.'}
$script:deckLoading=$true;$script:deckProfileIndex=0;$script:deckButtonIndex=-1
$window=[Windows.Forms.Form]::new();$window.Text='Heimdall — Profiles and macro deck';$window.Size=[Drawing.Size]::new(1120,[Math]::Min(900,[Windows.Forms.Screen]::PrimaryScreen.WorkingArea.Height-60));$window.MinimumSize=[Drawing.Size]::new(850,650);$window.StartPosition='CenterScreen';$window.AutoScaleMode='Dpi'
$surface=[Windows.Forms.Panel]::new();$surface.Dock='Fill';$surface.AutoScroll=$true;$surface.AutoScrollMinSize=[Drawing.Size]::new(1090,840);$window.Controls.Add($surface)
function Label([string]$text,[int]$x,[int]$y,[int]$w=250){$l=[Windows.Forms.Label]::new();$l.Text=$text;$l.SetBounds($x,$y,$w,25);$surface.Controls.Add($l)}
function Button([string]$text,[int]$x,[int]$y,[int]$w,[scriptblock]$action){$b=[Windows.Forms.Button]::new();$b.Text=$text;$b.SetBounds($x,$y,$w,40);$b.Add_Click($action);$surface.Controls.Add($b);return $b}
function Input([int]$x,[int]$y,[int]$w=490){$c=[Windows.Forms.TextBox]::new();$c.SetBounds($x,$y,$w,28);$surface.Controls.Add($c);return $c}
Label 'PROFILE' 20 15
$profiles=[Windows.Forms.ComboBox]::new();$profiles.DropDownStyle='DropDownList';$profiles.SetBounds(20,43,250,30);$surface.Controls.Add($profiles)
$profileName=Input 290 43 240
$profileName.MaxLength=32
$null=Button 'Rename' 545 38 90 {Save-CurrentButton;$script:deckDoc.profiles[$script:deckProfileIndex].name=$profileName.Text.Trim();Refresh-Profiles}
$null=Button 'New profile' 645 38 120 {Save-CurrentButton;if($script:deckDoc.profiles.Count -ge 8){$status.Text='Maximum eight profiles.';return};$id='profile-'+[Guid]::NewGuid().ToString('N').Substring(0,8);$script:deckDoc.profiles+=@(@{id=$id;name='New profile';buttons=@(@{id='clock';label='CLOCK MODE';icon='clock';kind='builtin';builtin='clock';quick=$true})});$script:deckProfileIndex=$script:deckDoc.profiles.Count-1;$script:deckButtonIndex=-1;Refresh-Profiles;Refresh-Buttons}
$null=Button 'Delete profile' 775 38 130 {if($script:deckDoc.profiles.Count -eq 1){$status.Text='Keep at least one profile.';return};$old=$script:deckDoc.profiles[$script:deckProfileIndex].id;$script:deckDoc.profiles=@(for($i=0;$i -lt $script:deckDoc.profiles.Count;$i++){if($i -ne $script:deckProfileIndex){$script:deckDoc.profiles[$i]}});if($script:deckDoc.defaultProfile -eq $old){$script:deckDoc.defaultProfile=$script:deckDoc.profiles[0].id};$script:deckProfileIndex=0;$script:deckButtonIndex=-1;Refresh-Profiles;Refresh-Buttons}
$null=Button 'Make default' 915 38 155 {$script:deckDoc.defaultProfile=$script:deckDoc.profiles[$script:deckProfileIndex].id;$status.Text='Default selected. Save to apply.'}
Label 'BUTTONS — 12 maximum; four quick actions' 20 92 400
$list=[Windows.Forms.ListBox]::new();$list.SetBounds(20,120,250,535);$surface.Controls.Add($list)
$null=Button 'Add' 20 670 75 {Save-CurrentButton;$p=$script:deckDoc.profiles[$script:deckProfileIndex];if($p.buttons.Count -ge 12){$status.Text='Maximum twelve buttons.';return};$p.buttons+=@(@{id='button-'+[Guid]::NewGuid().ToString('N').Substring(0,8);label='New button';icon='keyboard';kind='shortcut';shortcut='';quick=@($p.buttons|Where-Object{$_.quick -ne $false}).Count -lt 4});$script:deckButtonIndex=$p.buttons.Count-1;Refresh-Buttons}
$null=Button 'Remove' 100 670 80 {$p=$script:deckDoc.profiles[$script:deckProfileIndex];if($p.buttons.Count -eq 1){$status.Text='Keep at least one button.';return};$p.buttons=@(for($i=0;$i -lt $p.buttons.Count;$i++){if($i -ne $script:deckButtonIndex){$p.buttons[$i]}});$script:deckButtonIndex=0;Refresh-Buttons}
$null=Button 'Up' 185 670 40 {Move-Button -1};$null=Button '↓' 230 670 40 {Move-Button 1}
Label 'Label (1–20 characters)' 300 100;$name=Input 300 128 360;$name.MaxLength=20
$quick=[Windows.Forms.CheckBox]::new();$quick.Text='Overview quick action';$quick.SetBounds(690,127,250,28);$surface.Controls.Add($quick)
Label 'Icon' 300 168;$icon=[Windows.Forms.ComboBox]::new();$icon.DropDownStyle='DropDownList';$icon.Items.AddRange(@('screen','clock','game','music','volume','mute','settings','home','disk','network','services','history','keyboard','launch'));$icon.SetBounds(300,195,230,30);$surface.Controls.Add($icon)
Label 'Optional accent (#rrggbb)' 565 168;$color=Input 565 195 200
$null=Button 'Pick color' 785 190 130 {$picker=[Windows.Forms.ColorDialog]::new();if($picker.ShowDialog() -eq 'OK'){$color.Text='#{0:X2}{1:X2}{2:X2}' -f $picker.Color.R,$picker.Color.G,$picker.Color.B};$picker.Dispose()}
Label 'Action type' 300 235;$kind=[Windows.Forms.ComboBox]::new();$kind.DropDownStyle='DropDownList';$kind.Items.AddRange(@('builtin','shortcut','application','macro'));$kind.SetBounds(300,262,230,30);$surface.Controls.Add($kind)
$builtins=@('hdr','hdr-on','hdr-off','volume-set','clock','volume-up','volume-down','mute','previous','play-pause','next')
$builtin=[Windows.Forms.ComboBox]::new();$builtin.DropDownStyle='DropDownList';$builtin.Items.AddRange($builtins);$builtin.SetBounds(565,262,220,30);$surface.Controls.Add($builtin)
$value=[Windows.Forms.NumericUpDown]::new();$value.Minimum=0;$value.Maximum=100;$value.SetBounds(810,262,110,30);$surface.Controls.Add($value);Label 'Volume %' 930 263 100
Label 'Shortcut (acts on foreground app)' 300 303 600;$shortcut=Input 300 330 700
Label 'Local application (.exe)' 300 369;$executable=Input 300 395 590
$null=Button 'Browse' 910 390 90 {$picker=[Windows.Forms.OpenFileDialog]::new();$picker.Filter='Applications (*.exe)|*.exe';if($picker.ShowDialog() -eq 'OK'){$executable.Text=$picker.FileName};$picker.Dispose()}
Label 'Application arguments — one literal argument per line' 300 434 700;$arguments=Input 300 461 700;$arguments.Multiline=$true;$arguments.Height=65;$arguments.ScrollBars='Vertical'
Label 'MACRO STEPS (50–10000ms delays, 30s total delay, 90s execution limit)' 300 540 750
$steps=[Windows.Forms.ListBox]::new();$steps.SetBounds(300,570,700,100);$surface.Controls.Add($steps)
$null=Button 'Add step' 300 680 110 {Edit-Step -1};$null=Button 'Edit step' 420 680 110 {if($steps.SelectedIndex -ge 0){Edit-Step $steps.SelectedIndex}};$null=Button 'Remove step' 540 680 120 {Save-CurrentButton;$b=Current-Button;$index=$steps.SelectedIndex;if($index -ge 0){$b.steps=@(for($i=0;$i -lt $b.steps.Count;$i++){if($i -ne $index){$b.steps[$i]}});Refresh-Steps}}
$null=Button 'Step ↑' 670 680 100 {Move-Step -1};$null=Button 'Step ↓' 780 680 100 {Move-Step 1}
$status=[Windows.Forms.Label]::new();$status.SetBounds(20,735,1050,48);$status.Text=if($initialError){$initialError}else{'Changes apply only when saved. Shortcuts are not proof of app response. Macros stop on failure or unverified results unless explicitly allowed.'};$surface.Controls.Add($status)
$null=Button 'Save deck' 20 785 150 {$null=Save-Deck}
$null=Button 'Save and test' 180 785 150 {if(Save-Deck){try{$b=Current-Button;if($b.builtin -eq 'clock'){$status.Text='Clock Mode is local to the tablet.';return};$reply=Invoke-Local 'button' $b.id $script:deckDoc.profiles[$script:deckProfileIndex].id;$status.Text="$($reply.status): $($reply.reason)";if($reply.reason -eq 'macro_started'){$progressTimer.Start()}}catch{$status.Text=$_.Exception.Message}}}
$null=Button 'Cancel macro' 340 785 170 {try{$reply=Invoke-Local 'state' 'read' $null;$run=$reply.state.macro;if($run.status -in 'running','cancelling'){$null=Invoke-Local 'macro' $run.id $null;$status.Text='Cancellation requested. Completed steps are not undone.'}else{$status.Text=if($run){"Macro: $($run.status), step $($run.step)/$($run.total), $($run.reason)"}else{'No macro execution reported.'}}}catch{$status.Text=$_.Exception.Message}}
$null=Button 'Export deck' 520 785 150 {Save-CurrentButton;$dialog=[Windows.Forms.SaveFileDialog]::new();$dialog.Filter='Heimdall deck (*.json)|*.json';$dialog.FileName='Heimdall-deck.json';if($dialog.ShowDialog() -eq 'OK'){[IO.File]::WriteAllText($dialog.FileName,($script:deckDoc|ConvertTo-Json -Depth 12));$status.Text='Exported executable assignments. Review paths and arguments before sharing; never include secrets.'};$dialog.Dispose()}
$null=Button 'Import / review' 680 785 160 {Import-Deck}
$null=Button 'Close' 850 785 150 {$window.Close()}
function Current-Button {$script:deckDoc.profiles[$script:deckProfileIndex].buttons[$script:deckButtonIndex]}
function Save-CurrentButton {
    if($script:deckLoading -or $script:deckButtonIndex -lt 0){return}
    $old=Current-Button;$b=@{id=$old.id;label=$name.Text.Trim();icon=[string]$icon.SelectedItem;kind=[string]$kind.SelectedItem;quick=$quick.Checked}
    if($color.Text.Trim()){$b.color=$color.Text.Trim()}
    switch($b.kind){'builtin'{$b.builtin=[string]$builtin.SelectedItem;if($b.builtin -eq 'volume-set'){$b.value=[int]$value.Value}}'shortcut'{$b.shortcut=$shortcut.Text.Trim()}'application'{$b.executable=$executable.Text.Trim();$b.arguments=@($arguments.Lines|Where-Object{$_ -ne ''})}'macro'{$b.steps=if($old.steps){@($old.steps)}else{@()}}}
    $script:deckDoc.profiles[$script:deckProfileIndex].buttons[$script:deckButtonIndex]=$b
}
function Refresh-Profiles {
    $script:deckLoading=$true;$profiles.Items.Clear();foreach($p in $script:deckDoc.profiles){$null=$profiles.Items.Add($p.name)};$profiles.SelectedIndex=$script:deckProfileIndex;$profileName.Text=$script:deckDoc.profiles[$script:deckProfileIndex].name;$script:deckLoading=$false
}
function Refresh-Buttons {
    $script:deckLoading=$true;$list.Items.Clear();$p=$script:deckDoc.profiles[$script:deckProfileIndex];foreach($b in $p.buttons){$null=$list.Items.Add($b.label)}
    $script:deckButtonIndex=[Math]::Clamp($script:deckButtonIndex,0,$p.buttons.Count-1);$list.SelectedIndex=$script:deckButtonIndex;$script:deckLoading=$false;Load-Button
}
function Load-Button {
    $b=Current-Button;$script:deckLoading=$true;$name.Text=$b.label;$icon.SelectedItem=$b.icon;$kind.SelectedItem=$b.kind;$builtin.SelectedItem=if($b.builtin){$b.builtin}else{'hdr'};$value.Value=if($null -ne $b.value){[Math]::Clamp([int]$b.value,0,100)}else{50};$shortcut.Text=$b.shortcut;$executable.Text=$b.executable;$arguments.Text=$b.arguments -join "`r`n";$quick.Checked=$b.quick -ne $false;$color.Text=$b.color;$script:deckLoading=$false;Refresh-Steps;Update-Kind
}
function Refresh-Steps {$steps.Items.Clear();$b=Current-Button;foreach($s in $b.steps){$text=switch($s.kind){'delay'{"Wait $($s.value) ms"}'shortcut'{"Shortcut: $($s.shortcut)$(if($s.continueOnUnknown){' [continue unverified]'})"}'application'{"Launch: $($s.executable) | $($s.arguments -join ' | ')"}default{"$($s.builtin) $($s.value)"}};$null=$steps.Items.Add($text)}}
function Update-Kind {$builtin.Enabled=$kind.SelectedItem -eq 'builtin';$value.Enabled=$builtin.Enabled -and $builtin.SelectedItem -eq 'volume-set';$shortcut.Enabled=$kind.SelectedItem -eq 'shortcut';$executable.Enabled=$arguments.Enabled=$kind.SelectedItem -eq 'application';$steps.Enabled=$kind.SelectedItem -eq 'macro'}
function Move-Button([int]$delta){Save-CurrentButton;$p=$script:deckDoc.profiles[$script:deckProfileIndex];$i=$script:deckButtonIndex;$j=$i+$delta;if($j -ge 0 -and $j -lt $p.buttons.Count){$p.buttons[$i],$p.buttons[$j]=$p.buttons[$j],$p.buttons[$i];$script:deckButtonIndex=$j;Refresh-Buttons}}
function Move-Step([int]$delta){Save-CurrentButton;$b=Current-Button;$i=$steps.SelectedIndex;$j=$i+$delta;if($i -ge 0 -and $j -ge 0 -and $j -lt $b.steps.Count){$b.steps[$i],$b.steps[$j]=$b.steps[$j],$b.steps[$i];Refresh-Steps;$steps.SelectedIndex=$j}}
function Edit-Step([int]$index){
    Save-CurrentButton;$b=Current-Button;if($b.kind -ne 'macro'){$status.Text='Choose Macro action type first.';return};if($index -lt 0 -and $b.steps.Count -ge 20){$status.Text='Maximum twenty steps.';return}
    $s=if($index -ge 0){$b.steps[$index]}else{@{kind='delay';value=500}}
    $dialog=[Windows.Forms.Form]::new();$dialog.Text='Macro step';$dialog.Size=[Drawing.Size]::new(700,620);$dialog.StartPosition='CenterParent';$dialog.AutoScaleMode='Dpi'
    $flow=[Windows.Forms.FlowLayoutPanel]::new();$flow.Dock='Fill';$flow.FlowDirection='TopDown';$flow.WrapContents=$false;$flow.Padding=[Windows.Forms.Padding]::new(18);$dialog.Controls.Add($flow)
    $type=[Windows.Forms.ComboBox]::new();$type.Width=630;$type.DropDownStyle='DropDownList';$type.Items.AddRange(@('delay','builtin','shortcut','application'));$type.SelectedItem=$s.kind;$flow.Controls.Add($type)
    $action=[Windows.Forms.ComboBox]::new();$action.Width=630;$action.DropDownStyle='DropDownList';$action.Items.AddRange(@($builtins|Where-Object{$_ -ne 'clock'}));$action.SelectedItem=if($s.builtin){$s.builtin}else{'hdr-on'};$flow.Controls.Add($action)
    $info=[Windows.Forms.Label]::new();$info.Text='Value: delay milliseconds (50–10000) or volume percent (0–100).';$info.Width=630;$info.Height=28;$flow.Controls.Add($info)
    $number=[Windows.Forms.NumericUpDown]::new();$number.Maximum=10000;$number.Value=if($null -ne $s.value){$s.value}else{500};$number.Width=630;$flow.Controls.Add($number)
    $key=[Windows.Forms.TextBox]::new();$key.Width=630;$key.Text=$s.shortcut;$key.PlaceholderText='Shortcut, e.g. Ctrl+Shift+M (foreground app)';$flow.Controls.Add($key)
    $exe=[Windows.Forms.TextBox]::new();$exe.Width=630;$exe.Text=$s.executable;$exe.PlaceholderText='Absolute local .exe path';$flow.Controls.Add($exe)
    $browse=[Windows.Forms.Button]::new();$browse.Text='Choose application';$browse.Width=200;$browse.Height=40;$browse.Add_Click({$p=[Windows.Forms.OpenFileDialog]::new();$p.Filter='Application (*.exe)|*.exe';if($p.ShowDialog() -eq 'OK'){$exe.Text=$p.FileName};$p.Dispose()}.GetNewClosure());$flow.Controls.Add($browse)
    $argsBox=[Windows.Forms.TextBox]::new();$argsBox.Width=630;$argsBox.Multiline=$true;$argsBox.Height=80;$argsBox.Text=$s.arguments -join "`r`n";$argsBox.PlaceholderText='Arguments: one literal argument per line';$flow.Controls.Add($argsBox)
    $allow=[Windows.Forms.CheckBox]::new();$allow.Text='Continue after this shortcut without verifying app response';$allow.Width=630;$allow.Checked=$s.continueOnUnknown -eq $true;$flow.Controls.Add($allow)
    $commit=[Windows.Forms.Button]::new();$commit.Text='Apply step';$commit.Width=200;$commit.Height=44;$commit.Add_Click({$dialog.DialogResult='OK';$dialog.Close()}.GetNewClosure());$flow.Controls.Add($commit)
    if($dialog.ShowDialog($window) -eq 'OK'){$new=@{kind=[string]$type.SelectedItem};switch($new.kind){'delay'{$new.value=[int]$number.Value}'builtin'{$new.builtin=[string]$action.SelectedItem;if($new.builtin -eq 'volume-set'){$new.value=[int]$number.Value}}'shortcut'{$new.shortcut=$key.Text.Trim();if($allow.Checked){$new.continueOnUnknown=$true}}'application'{$new.executable=$exe.Text.Trim();$new.arguments=@($argsBox.Lines|Where-Object{$_ -ne ''})}};if($index -ge 0){$b.steps[$index]=$new}else{$b.steps+=@($new)};Refresh-Steps};$dialog.Dispose()
}
function Save-Deck {
    $temp=$null
    try {Save-CurrentButton;New-Item -ItemType Directory -Force $StateDirectory | Out-Null;Protect-HeimdallState $StateDirectory;$temp=Join-Path $StateDirectory ('deck-'+[Guid]::NewGuid().ToString('N')+'.tmp');$script:deckDoc|ConvertTo-Json -Depth 12|Set-Content $temp -Encoding utf8
        $validation=Start-Process $ValidatorPath -ArgumentList ('--validate-buttons "'+$temp+'"') -WindowStyle Hidden -Wait -PassThru
        if($validation.ExitCode){throw 'Check: 1–8 profiles; 1–12 buttons each; at most four quick actions; labels/icons/paths; 1–20 steps; valid delays and volume values.'}
        if(Test-Path $path){$backup=Join-Path $StateDirectory 'button-backups';New-Item -ItemType Directory -Force $backup | Out-Null;Copy-Item $path (Join-Path $backup ('buttons-'+(Get-Date -Format yyyyMMdd-HHmmss-fff)+'.json'))}
        [IO.File]::Move($temp,$path,$true);$temp=$null;$status.Text='Saved. Profiles and buttons update automatically on paired displays.';return $true
    }catch{$status.Text=$_.Exception.Message;return $false}finally{if($temp -and (Test-Path $temp)){Remove-Item -LiteralPath $temp}}
}
function Import-Deck {
    $picker=[Windows.Forms.OpenFileDialog]::new();$picker.Filter='Heimdall deck (*.json)|*.json'
    try {if($picker.ShowDialog() -ne 'OK'){return};if((Get-Item $picker.FileName).Length -gt 262144){throw 'Deck is too large.'};$validation=Start-Process $ValidatorPath -ArgumentList ('--validate-buttons "'+$picker.FileName+'"') -WindowStyle Hidden -Wait -PassThru;if($validation.ExitCode){throw 'Invalid deck.'}
        $accepted=[Windows.Forms.MessageBox]::Show('This deck can launch applications and send shortcuts. Import does not execute it. Review every step before saving. Replace the current draft?','Review executable deck','OKCancel','Warning');if($accepted -ne 'OK'){return}
        $loaded=Get-Content $picker.FileName -Raw|ConvertFrom-Json -AsHashtable;$script:deckDoc=if($loaded -is [array]){@{version=2;defaultProfile='default';profiles=@(@{id='default';name='Imported';buttons=@($loaded)})}}else{$loaded};$script:deckProfileIndex=0;$script:deckButtonIndex=-1;Refresh-Profiles;Refresh-Buttons;$status.Text='Imported into editor only. Review paths, arguments and shortcuts, then Save.'
    }catch{$status.Text=$_.Exception.Message}finally{$picker.Dispose()}
}
function Invoke-Local([string]$category,[string]$action,[string]$profile){
    $pipeName='Heimdall.Session';try{$config=Read-HeimdallConfig;if($config.Desktop.Pipe){$pipeName=$config.Desktop.Pipe}}catch{}
    $pipe=[IO.Pipes.NamedPipeClientStream]::new('.',$pipeName,[IO.Pipes.PipeDirection]::InOut,[IO.Pipes.PipeOptions]::CurrentUserOnly)
    try{$pipe.Connect(500);$writer=[IO.StreamWriter]::new($pipe);$reader=[IO.StreamReader]::new($pipe);$writer.WriteLine((@{category=$category;action=$action;profile=$profile}|ConvertTo-Json -Compress));$writer.Flush();$read=$reader.ReadLineAsync();if(-not $read.Wait(7000)){throw 'Helper timed out.'};return $read.Result|ConvertFrom-Json}finally{$pipe.Dispose()}
}
$profiles.Add_SelectedIndexChanged({if(-not $script:deckLoading -and $profiles.SelectedIndex -ge 0){Save-CurrentButton;$script:deckProfileIndex=$profiles.SelectedIndex;$script:deckButtonIndex=-1;$profileName.Text=$script:deckDoc.profiles[$script:deckProfileIndex].name;Refresh-Buttons}})
$list.Add_SelectedIndexChanged({if(-not $script:deckLoading -and $list.SelectedIndex -ge 0){Save-CurrentButton;$script:deckButtonIndex=$list.SelectedIndex;Load-Button}})
$kind.Add_SelectedIndexChanged({if(-not $script:deckLoading){Update-Kind}});$builtin.Add_SelectedIndexChanged({if(-not $script:deckLoading){Update-Kind}})
Refresh-Profiles;Refresh-Buttons
$progressTimer=[Windows.Forms.Timer]::new();$progressTimer.Interval=1000
$progressTimer.Add_Tick({try{$reply=Invoke-Local 'state' 'read' $null;$run=$reply.state.macro;if($run){$status.Text="Macro $($run.status): step $($run.step)/$($run.total). $($run.reason)"};if($run.status -notin 'running','cancelling'){$progressTimer.Stop()}}catch{$progressTimer.Stop();$status.Text='Progress unavailable. A helper restart does not resume macros.'}})
$window.Add_FormClosed({$progressTimer.Stop();$progressTimer.Dispose()})
if($TestSave){
    $safe=[IO.Path]::GetFullPath((Join-Path (Get-HeimdallRoot) 'runtime'))+'\';if(-not $SmokeTest -or -not [IO.Path]::GetFullPath($StateDirectory).StartsWith($safe,[StringComparison]::OrdinalIgnoreCase)){throw 'TestSave requires isolated runtime state.'}
    Save-CurrentButton;$script:deckDoc.profiles+=@(@{id='test';name='Test';buttons=@(@{id='macro';label='Test macro';icon='keyboard';kind='macro';quick=$true;steps=@(@{kind='delay';value=50})})});if(-not (Save-Deck)){throw $status.Text};$saved=Get-Content $path -Raw|ConvertFrom-Json;if($saved.version -ne 2 -or $saved.profiles.Count -ne 2){throw 'Deck round trip failed'};'Profiles/macros validated and atomically saved without executing actions.'
}
if($SmokeTest){'Deck editor instantiated: profile management, twelve-button model, step editor, testing, import/review and export.';$window.Dispose()}else{$null=$window.ShowDialog()}
