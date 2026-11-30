[CmdletBinding()]
param([ValidateSet('Start','Stop','Status','EnableStartup','DisableStartup','BeforeUpdate','Remove')][string]$Mode='Status')
. "$PSScriptRoot/Release.Common.ps1"
$root = Get-HeimdallRoot
$state = Get-HeimdallState
if ($Mode -in 'Stop','BeforeUpdate','Remove') { Stop-HeimdallRelease }
if ($Mode -in 'DisableStartup','BeforeUpdate','Remove') {
    foreach ($name in 'Heimdall v1 Host','Heimdall v1 Session','Heimdall v1 Collector') {
        $task = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
        if ($task) { Unregister-ScheduledTask -InputObject $task -Confirm:$false }
    }
}
if ($Mode -eq 'BeforeUpdate') {
    if (Test-Path -LiteralPath (Join-Path $state 'host.json')) {
        $backup = Join-Path $state ('backups/' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
        New-Item -ItemType Directory -Path $backup -Force | Out-Null
        foreach ($file in 'host.json','server.pfx','Heimdall-Tablet-CA.cer','devices.json','buttons.json') {
            $path = Join-Path $state $file
            if (Test-Path -LiteralPath $path) { Copy-Item -LiteralPath $path -Destination $backup }
        }
    }
}
if ($Mode -eq 'Remove') {
    # Keep credentials/configuration for deliberate restore; the UI offers explicit data deletion separately.
    Write-Output 'Startup removed. Local configuration and certificate remain in %LOCALAPPDATA%\Heimdall.'
}
if ($Mode -eq 'Status') {
    Get-ScheduledTask -TaskName 'Heimdall v1 *' -ErrorAction SilentlyContinue | Select-Object TaskName,State
    $config = Read-HeimdallConfig
    Write-Output "Dashboard: $($config.Hud.Origin)"
    Write-Output "Sensor mode: $($config.Telemetry.Mode); feed: $($config.Telemetry.Feed)"
    $certificate=[Security.Cryptography.X509Certificates.X509CertificateLoader]::LoadPkcs12FromFile($config.Kestrel.Certificates.Default.Path,$config.Kestrel.Certificates.Default.Password)
    try { Write-Output "Server certificate expires: $($certificate.NotAfter.ToString('yyyy-MM-dd')). Renew before this date." } finally { $certificate.Dispose() }
    Get-Process Heimdall.Host,Heimdall.Session,Ygg.Telemetry -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -and $_.Path.StartsWith($root + '\',[StringComparison]::OrdinalIgnoreCase) } |
        Select-Object ProcessName,Id,SessionId
}
if ($Mode -in 'Start','EnableStartup') {
    $config = Read-HeimdallConfig
    if ($config.SchemaVersion -ne 1) { throw 'This is a personal-development configuration. Follow the migration guide before starting the release installation.' }
    $user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
    $configPath = Join-Path $state 'host.json'
    if ($Mode -eq 'EnableStartup') {
        $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
        $trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
        $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
    }
    foreach ($part in Get-HeimdallParts) {
        $dir = Join-Path $root "publish/$($part.ToLowerInvariant())"
        $file = Join-Path $dir $(if ($part -eq 'Collector') { 'Ygg.Telemetry.exe' } else { "Heimdall.$part.exe" })
        if (-not (Test-Path -LiteralPath $file)) { throw "Missing application: $file" }
        $arguments = switch ($part) {
            'Host' { '"--HeimdallConfig=' + $configPath + '"' }
            'Collector' { '--output-directory "' + (Split-Path $config.Telemetry.Feed) + '"' }
            'Session' { '"--buttons-file=' + (Join-Path $state 'buttons.json') + '"' }
            default { '' }
        }
        if ($Mode -eq 'EnableStartup') {
            $actionOptions=@{Execute=$file;WorkingDirectory=$dir}
            if ($arguments) { $actionOptions.Argument=$arguments }
            $action = New-ScheduledTaskAction @actionOptions
            Register-ScheduledTask -TaskName "Heimdall v1 $part" -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
        } else {
            $existing = Get-Process -Name ([IO.Path]::GetFileNameWithoutExtension($file)) -ErrorAction SilentlyContinue | Where-Object Path -eq $file
            if (-not $existing) {
                $start = @{ FilePath=$file; WorkingDirectory=$dir; WindowStyle='Hidden' }
                if ($arguments) { $start.ArgumentList=$arguments }
                Start-Process @start
            }
        }
    }
}
