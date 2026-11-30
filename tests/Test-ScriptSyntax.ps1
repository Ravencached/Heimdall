$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$failures=@()
Get-ChildItem "$root/scripts","$root/tests" -Filter '*.ps1' -Recurse | ForEach-Object {
    $tokens=$null; $errors=$null
    $null=[Management.Automation.Language.Parser]::ParseFile($_.FullName,[ref]$tokens,[ref]$errors)
    $failures += $errors
}
if ($failures.Count) { $failures | Format-List; throw 'PowerShell syntax errors.' }
'PowerShell scripts parse successfully.'
