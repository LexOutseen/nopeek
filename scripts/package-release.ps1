# Run after npm run build:browsers from the repository root.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$out = (New-Item -ItemType Directory -Force dist/packages).FullName
$targets = 'chrome','edge','brave','opera','vivaldi','chromium','chromium-mobile','firefox','safari'
foreach ($name in $targets) {
    $src = if ($name -in 'chromium-mobile','firefox','safari') { "dist/$name" } else { 'extension' }
    $root = (Resolve-Path $src).Path
    $zip = Join-Path $out "NoPeek-$name.zip"
    $stream = [IO.File]::Create($zip)
    $archive = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($file in Get-ChildItem $root -Recurse -File) {
            $path = $file.FullName.Substring($root.Length+1).Replace('\','/')
            if ($path.StartsWith('model/people/')) { continue }
            if ($path -in 'lib/core.js','ui/options.html','ui/options.js') {
                $text = [IO.File]::ReadAllText($file.FullName)
                if ($path -eq 'lib/core.js') {
                    $text = $text.Replace('enabled: !!s.people.enabled,','enabled: false,')
                    if ($text.Contains('!!s.people.enabled')) { throw 'Check people detection settings' }
                } elseif ($path -eq 'ui/options.html') {
                    $text = $text -replace '<section class="card">(?=\s*<div class="card-head">\s*<div>\s*<h2 class="card-title" data-i18n="aiPeopleTitle")','<section class="card" hidden style="display:none">'
                    if (!$text.Contains('hidden style="display:none"')) { throw 'Missing people panel' }
                } else {
                    $text = $text -replace '(?m)^.*"Detect people","#people".*$', ''
                }
                $writer = [IO.StreamWriter]::new($archive.CreateEntry($path).Open())
                $writer.Write($text)
                $writer.Dispose()
            } else {
                [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$file.FullName,$path)
            }
        }
        foreach ($notice in 'LICENSE','NOTICE.md') {
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,(Resolve-Path $notice).Path,$notice)
        }
    } finally { $archive.Dispose(); $stream.Dispose() }
    $check = [IO.Compression.ZipFile]::OpenRead($zip)
    try {
        foreach ($required in 'manifest.json','analyzer-bundle.js','model/MobileNetV2/model.json','model/MobileNetV2Mid/model.json','NSFW-MODEL-LICENSE.txt','THIRD_PARTY.txt') {
            if (!$check.GetEntry($required)) { throw "Missing $required" }
        }
        if ($check.Entries.FullName -like 'model/people/*') { throw 'Unexpected weights' }
    } finally { $check.Dispose() }
    Write-Output $zip
}
