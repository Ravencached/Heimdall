$ErrorActionPreference = 'Stop'
function Get-HeimdallRoot { Split-Path $PSScriptRoot }
function Get-HeimdallState { Join-Path $env:LOCALAPPDATA 'Heimdall' }
function Read-HeimdallConfig {
    $file = Join-Path (Get-HeimdallState) 'host.json'
    if (-not (Test-Path -LiteralPath $file)) { throw 'Run Heimdall Setup first.' }
    Get-Content -LiteralPath $file -Raw | ConvertFrom-Json
}
function Protect-HeimdallState {
    param([string]$Path)
    $acl = [Security.AccessControl.DirectorySecurity]::new()
    $acl.SetAccessRuleProtection($true, $false)
    foreach ($sid in @([Security.Principal.WindowsIdentity]::GetCurrent().User, [Security.Principal.SecurityIdentifier]::new('S-1-5-18'))) {
        $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow'))
    }
    Set-Acl -LiteralPath $Path -AclObject $acl
}
function Get-HeimdallParts {
    $config = Read-HeimdallConfig
    if ($config.Telemetry.Mode -eq 'Standalone') { 'Collector' }
    'Session'; 'Host'
}
function Stop-HeimdallRelease {
    $root = [IO.Path]::GetFullPath((Get-HeimdallRoot)).TrimEnd('\') + '\'
    foreach ($task in 'Heimdall v1 Host','Heimdall v1 Session','Heimdall v1 Collector') {
        $found = Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue
        if ($found -and $found.State -eq 'Running') { Stop-ScheduledTask -InputObject $found }
    }
    Get-Process Heimdall.Host,Heimdall.Session,Ygg.Telemetry -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -and $_.Path.StartsWith($root,[StringComparison]::OrdinalIgnoreCase) } | Stop-Process
}
