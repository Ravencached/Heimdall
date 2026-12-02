[CmdletBinding()]
param([Parameter(Mandatory)][string]$SourceDirectory)
$ErrorActionPreference='Stop'
$root=(Resolve-Path -LiteralPath $SourceDirectory).Path
if(Test-Path -LiteralPath (Join-Path $root '.git')){
    $files=@(git -C $root ls-files --cached --others --exclude-standard)|Select-Object -Unique
    if($LASTEXITCODE){throw 'Cannot enumerate public source.'}
}else{
    $files=@(Get-ChildItem -LiteralPath $root -File -Recurse|ForEach-Object{[IO.Path]::GetRelativePath($root,$_.FullName).Replace('\','/')})
}
if(-not $files.Count){throw 'Empty public source tree.'}
$problems=@()
foreach($file in $files){
    $relative=$file.Replace('\','/')
    $uiArtwork=$relative -match '^src/Heimdall.Web/public/ui/(icons/(keyboard|launch|tree|cpu|gpu|ram|temp|disk|game|music|settings|volume|mute|down|up|previous|next|play|pause|screen|home|network|services|history|chevron|clock|fullscreen)|clock-dial|ornament)\.png$'
    $generatedFrame=$relative -match '^src/Heimdall.Web/public/frames/(metal|runes|neon|minimal)\.png$'
    $storeArtwork=$relative -match '^fastlane/metadata/android/en-US/images/(icon|featureGraphic|phoneScreenshots/[12])\.png$'
    if($relative -match '(^|/)(runtime|publish|backups|node_modules|bin|obj|dist|\.codex|\.agents|\.aws)/|\.(pfx|p12|jks|keystore|key|pem|mp4|jpg)$|(^|/)(host|devices|pairing|buttons)\.json$' -or
        ($relative -match '(^|/)public/' -and -not $generatedFrame -and -not $uiArtwork) -or
        ($relative -match '\.png$' -and -not $storeArtwork -and -not $generatedFrame -and -not $uiArtwork -and $relative -notmatch '^docs/screenshots/[a-z0-9-]+\.png$')){$problems+="Forbidden file: $relative";continue}
    if($relative -match '\.png$'){continue}
    $text=[IO.File]::ReadAllText((Join-Path $root $file))
    # Check only concrete deployment identifiers; ordinary environment variables and examples are allowed.
    foreach($pattern in @('C:[\\/]+Users[\\/]+Ygg','C:[\\/]+Projects[\\/]+YggCommand','192\.168\.4\.71','YGG\\thor',
        'gh[pousr]_[A-Za-z0-9]{30,}','github_pat_[A-Za-z0-9_]{30,}','AKIA[0-9A-Z]{16}','-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----')){
        if($text -match $pattern){$problems+="Sensitive/deployment-specific content: $relative";break}
    }
}
if($problems.Count){$problems|ForEach-Object{Write-Output $_};throw 'Public source audit failed.'}
"Audited $($files.Count) source files: no private assets, runtime state, signing keys, tokens or concrete private deployment identifiers."
