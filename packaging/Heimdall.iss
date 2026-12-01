#ifndef Version
  #define Version "1.0.0-rc.4"
#endif
#ifndef Stage
  #error Stage is required
#endif
#ifndef Artifacts
  #error Artifacts is required
#endif
[Setup]
AppId={{898DA2A0-B7D7-4C51-B482-A096D7B37703}
AppName=Heimdall
AppVersion={#Version}
AppPublisher=Ravencache
AppPublisherURL=https://github.com/Ravencached/Heimdall
AppSupportURL=https://github.com/Ravencached/Heimdall/issues
DefaultDirName={localappdata}\Programs\Heimdall
DefaultGroupName=Heimdall
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.22000
OutputDir={#Artifacts}
OutputBaseFilename=Heimdall-{#Version}-Setup-win-x64
Compression=lzma2/fast
SolidCompression=yes
LicenseFile={#Stage}\LICENSE
InfoAfterFile={#Stage}\docs\QUICKSTART.txt
WizardStyle=modern
UninstallDisplayName=Heimdall
CloseApplications=yes
RestartApplications=no
SetupLogging=yes

[Files]
Source: "{#Stage}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\Heimdall Companion"; Filename: "{app}\tools\pwsh\pwsh.exe"; Parameters: "-NoProfile -WindowStyle Hidden -File ""{app}\scripts\Heimdall-Setup.ps1"""; WorkingDir: "{app}"
Name: "{group}\Heimdall System Buttons"; Filename: "{app}\tools\pwsh\pwsh.exe"; Parameters: "-NoProfile -WindowStyle Hidden -File ""{app}\scripts\Edit-HeimdallButtons.ps1"""; WorkingDir: "{app}"
Name: "{group}\Uninstall Heimdall"; Filename: "{uninstallexe}"

[Run]
Filename: "{app}\tools\pwsh\pwsh.exe"; Parameters: "-NoProfile -WindowStyle Hidden -File ""{app}\scripts\Heimdall-Setup.ps1"""; Description: "Open Heimdall Companion"; Flags: postinstall nowait skipifsilent

[UninstallRun]
Filename: "{app}\tools\pwsh\pwsh.exe"; Parameters: "-NoProfile -File ""{app}\scripts\Manage-Heimdall.ps1"" Remove"; Flags: runhidden waituntilterminated; RunOnceId: "StopHeimdall"

[Code]
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Code: Integer;
  Script: String;
begin
  Result := '';
  Script := ExpandConstant('{app}\scripts\Manage-Heimdall.ps1');
  if FileExists(Script) then begin
    if not Exec(ExpandConstant('{app}\tools\pwsh\pwsh.exe'), '-NoProfile -File "' + Script + '" BeforeUpdate', '', SW_HIDE, ewWaitUntilTerminated, Code) then
      Result := 'Could not stop the existing installation. Stop Heimdall and retry.'
    else if Code <> 0 then
      Result := 'Existing installation could not be backed up or stopped. Inspect the setup log before retrying.';
  end;
end;
