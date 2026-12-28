# The scripts held to what Windows PowerShell 5.1 reads and has, as Windows
# comes with that one and a run there needs no other: ASCII alone (it reads a
# script with no mark at its head in the computer's own code page), and, in
# all that Windows loads, no word, parameter or .NET member that only later
# ones have. By reading the scripts: what one does there is seen by running
# it there. Run by hand on either desktop (nothing is loaded or written, no
# app is started):
#   pwsh -NoProfile -NonInteractive -File scripts/gui/tests/edition.tests.ps1
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$gui = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

$failed = 0
function Check([string] $what, $got, $want) {
    if ("$got" -ceq "$want") { Write-Host "  ok    $what" }
    else { Write-Host "  FAIL  $what - got '$got', want '$want'"; $script:failed++ }
}

# (what a Mac alone loads, where PowerShell is a later one: the platform's module, and the recorder with its pages)
$macOnly = '^(MenoGui\.macOS\.psm1|MenoTutorial\.psm1|tutorials/.*|tests/(tutorial|guard)\.tests\.ps1)$'

# Commands, or a command's parameters, that 5.1 has not.
$noCommand = "Test-Json", "Join-String", "Get-Error", "Start-ThreadJob", "Get-Uptime", "pwsh"
$noParameter = @{
    "ConvertFrom-Json" = "AsHashtable", "Depth", "NoEnumerate"; "ConvertTo-Json" = "AsArray", "EscapeHandling"
    "Invoke-RestMethod" = "NoProxy", "SkipCertificateCheck"; "Invoke-WebRequest" = "NoProxy", "SkipCertificateCheck"
    "ForEach-Object" = @("Parallel"); "Start-Process" = @("Environment"); "Split-Path" = "LeafBase", "Extension"
    "Select-String" = "Raw", "NoEmphasis"; "Get-Random" = @("Shuffle"); "Join-Path" = @("AdditionalChildPath")
    "Get-Content" = @("AsByteStream"); "Set-Content" = @("AsByteStream"); "Sort-Object" = "Top", "Bottom", "Stable"
}
# Those that read or write a file's text otherwise in 5.1 (its code page, or UTF-16): [System.IO.File]'s are UTF-8 in both.
$text = "Set-Content", "Add-Content", "Out-File", "Get-Content", "Export-Csv", "Import-Csv", "Tee-Object"
# .NET's own that its Framework, which 5.1 stands on, has not.
$noMember = "ArgumentList", "WaitForExitAsync", "ToHexString", "FromHexString", "GetRelativePath", "Clamp", "ProcessPath", "AsSpan", "ReadExactly", "EnumerateRunes"
$noVariable = "IsWindows", "IsMacOS", "IsLinux", "IsCoreCLR"
# C# after its version 5, which Add-Type compiles there.
$noCSharp = '\$"|\w\?\.\w|\bnameof\(|\bout var\b|\busing static\b|\?\?=|\b[sg]et; \} ='

function Get-Words([string] $Script) {
    # What a script's text holds that 5.1 has not, a line to each: where, and what.
    $errors = $null
    $tree = [System.Management.Automation.Language.Parser]::ParseInput($Script, [ref]$null, [ref]$errors)
    foreach ($e in $errors) { "$($e.Extent.StartLineNumber) $($e.Message)" }
    foreach ($n in $tree.FindAll({ $true }, $true)) {
        $line = $n.Extent.StartLineNumber
        # (by name, as 5.1 has no such kinds)
        $kind = $n.GetType().Name
        if ($kind -in "TernaryExpressionAst", "PipelineChainAst") { "$line $($n.Extent.Text)"; continue }
        if ($kind -in "BinaryExpressionAst", "AssignmentStatementAst" -and "$($n.Operator)" -like "QuestionQuestion*") { "$line ??"; continue }
        if ($n.PSObject.Properties["NullConditional"] -and $n.NullConditional) { "$line ?."; continue }
        if ($kind -eq "VariableExpressionAst" -and $n.VariablePath.UserPath -in $noVariable) { "$line `$$($n.VariablePath.UserPath)" }
        if ($kind -eq "FileRedirectionAst" -and "$($n.Location)" -ne '$null') { "$line a redirection to a file" }
        if ($kind -like "*MemberExpressionAst") {
            $name = "$($n.Member)"
            if ($name -in $noMember) { "$line .$name" }
            if ($kind -like "Invoke*" -and $name -eq "Kill" -and $n.Arguments) { "$line .Kill with an argument" }
            # (a string to part by is taken there as its characters, each by itself)
            if ($kind -like "Invoke*" -and $name -eq "Split" -and $n.Arguments -and "$($n.Arguments[0])".Length -gt 3) { "$line .Split by a string" }
        }
        if ($kind -ne "CommandAst") { continue }
        $name = $n.GetCommandName()
        if (-not $name) { continue }
        if ($name -in $noCommand) { "$line $name" }
        $given = @($n.CommandElements | Where-Object { $_ -is [System.Management.Automation.Language.CommandParameterAst] } | ForEach-Object { $_.ParameterName })
        $plain = @($n.CommandElements | Where-Object { $_ -isnot [System.Management.Automation.Language.CommandParameterAst] })
        if ($noParameter.ContainsKey($name)) {
            foreach ($p in $given) { foreach ($no in $noParameter[$name]) { if ($p.Length -gt 2 -and $no -like "$p*") { "$line $name -$no" } } }
        }
        if ($name -in $text) { "$line $name" }
        if ($name -eq "Join-Path" -and $plain.Count -gt 3) { "$line Join-Path of more than two parts" }
        if ($name -eq "Start-Process" -and @($plain | Where-Object { "$_" -match "^[`"']?pwsh" }).Count) { "$line Start-Process pwsh" }
        if ($name -eq "Add-Type") {
            foreach ($s in $plain) { if ($s -is [System.Management.Automation.Language.StringConstantExpressionAst] -and $s.Value -match $noCSharp) { "$line C# after 5: $($Matches[0])" } }
        }
    }
}

$files = @(Get-ChildItem $gui -Recurse -Include *.ps1, *.psm1 | Sort-Object FullName)
$name = { param($f) $f.FullName.Substring($gui.Length + 1).Replace("\", "/") }

Write-Host "the scripts' own characters"
$high = foreach ($f in $files) {
    $line = 1
    foreach ($b in [System.IO.File]::ReadAllBytes($f.FullName)) {
        if ($b -eq 10) { $line++ } elseif ($b -gt 126) { "$(& $name $f) line $line"; break }
    }
}
Check "ASCII alone, in $($files.Count) of them" (@($high) -join "; ") ""

Write-Host "what Windows loads"
$held = @($files | Where-Object { (& $name $_) -notmatch $macOnly })
$names = @($held | ForEach-Object { & $name $_ })
Check "the platform's module, run.ps1 and the scenarios are among it" (@("MenoGui.psm1", "MenoPage.psm1", "run.ps1", "scenarios/open-and-look.ps1" | Where-Object { $names -notcontains $_ }) -join ", ") ""
$words = foreach ($f in $held) { foreach ($w in Get-Words ([System.IO.File]::ReadAllText($f.FullName))) { "$(& $name $f) line $w" } }
Check "nothing 5.1 has not, in $($held.Count) of them" (@($words) -join "; ") ""

Write-Host "the reading itself, each kind of thing once"
# (those 5.1 cannot parse, its own parser tells)
$tried = [ordered]@{
    'a variable' = '$IsWindows'
    'a parameter' = '"{}" | ConvertFrom-Json -AsHashtable'
    'a parameter cut short' = 'Invoke-RestMethod -NoProx x'
    'a command' = 'Join-String'
    'a .NET member' = '$s.ArgumentList.Add("a")'
    'a static one' = '[Math]::Clamp(1, 2, 3)'
    'three parts of a path' = 'Join-Path a b c'
    'a process put down with its own' = '$p.Kill($true)'
    'a text written in a code page' = 'Set-Content a b'
    'one read so' = 'Get-Content -Raw a'
    'one redirected' = '"a" > b'
    'a later PowerShell started' = 'Start-Process -PassThru pwsh'
    'one called' = 'pwsh -File a'
    'parted by a string' = '"a".Split("ab")'
    'later C#' = 'Add-Type -TypeDefinition ''class A { string b = nameof(A); }'''
    '??' = '$a ?? 1'
    '??=' = '$a ??= 1'
    '?.' = '${a}?.b'
    'a choice in one line' = '$a ? 1 : 2'
    '&&' = 'a && b'
}
foreach ($k in $tried.Keys) { Check "seen: $k" (@(Get-Words $tried[$k]).Count -gt 0) $true }
$plain = 'Join-Path a b; "a" -split "b"; "a".Split("b"); $p.Kill(); ConvertFrom-Json $a; a *> $null; Add-Type -TypeDefinition "class A { int? b; int C(int? d) { return d ?? 1; } }"'
Check "and what 5.1 has is let be" (@(Get-Words $plain) -join "; ") ""

if ($failed) { Write-Host "$failed failed"; exit 1 }
Write-Host "all passed"
