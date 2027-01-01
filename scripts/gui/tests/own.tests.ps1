# What a run may touch (MenoOwn.psm1): the one Meno it started, in a home of
# its own, and only that process's file dialog - with stand-ins for the
# processes and the windows, and the platform modules read for what would go
# past it. Run by hand on either desktop (no app is started):
#   pwsh -NoProfile -NonInteractive -File scripts/gui/tests/own.tests.ps1
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$gui = Join-Path $PSScriptRoot ".."
Import-Module (Join-Path $gui "MenoOwn.psm1") -Force

$failed = 0
function Check([string] $what, $got, $want) {
    if ("$got" -ceq "$want") { Write-Host "  ok    $what" }
    else { Write-Host "  FAIL  $what - got '$got', want '$want'"; $script:failed++ }
}
function Stops([scriptblock] $do) { try { $null = & $do; "" } catch { "$($_.Exception.Message)" } }

# (processes: the run's own, a person's Meno)
$t0 = [datetime]::new(2026, 1, 2, 3, 4, 5)
function Proc([int] $Id, $Started = $t0, [bool] $Gone = $false) { [pscustomobject]@{ Id = $Id; StartTime = $Started; HasExited = $Gone } }
$script:running = @{}
$find = { param($id) $script:running[[int]$id] }
$dir = Join-Path ([System.IO.Path]::GetTempPath()) "meno-own-$PID"
New-Item -ItemType Directory -Force $dir | Out-Null
try {
    Write-Host "the process a run started, and no other"
    $script:closed = @()
    $close = { param($p) $script:closed += $p.Id }
    $script:running = @{ 700 = (Proc 700); 701 = (Proc 701) }
    Close-OwnMeno -Close $close -Find $find
    Check "before a start there is none, whatever else runs" "$(Get-OwnMenoId)$(Get-OwnMeno -Find $find)" "0"
    Check "and nothing is closed" ($script:closed -join ",") ""
    Set-OwnMeno -Process (Proc 700)
    Check "the one started is found by its id" (Get-OwnMeno -Find $find).Id 700
    Close-OwnMeno -Close $close -Find $find
    Check "it alone is closed, a person's left" ($script:closed -join ",") "700"
    $script:running[700] = Proc 700 $t0.AddSeconds(90)
    Check "its id given to a later process: that is not it" "$(Get-OwnMeno -Find $find)" ""
    $script:closed = @()
    Close-OwnMeno -Close $close -Find $find
    Check "and that one is not closed" ($script:closed -join ",") ""
    $script:running[700] = Proc 700 $t0 $true
    Check "one that has gone is none" "$(Get-OwnMeno -Find $find)" ""
    $script:running.Remove(700)
    Check "nor one no longer there" "$(Get-OwnMeno -Find $find)" ""

    Write-Host "another Meno open, where only one runs"
    $said = Stops { Assert-NoOtherMeno -Open @((Proc 701)) }
    Check "the run stops, naming it" ($said -like "a Meno is open here already (pid 701)*") $true
    Check "saying that it was left, and nothing started" ($said -like "*left as it is, and nothing was started*") $true
    Check "none open: it goes on" (Stops { Assert-NoOtherMeno -Open @() }) ""
    Check "the run's own is no other" (Stops { Assert-NoOtherMeno -Open @((Proc 700)) }) ""

    Write-Host "the process Launch Services made, told by its home"
    $here = "/runs/1/home"
    $mine = [pscustomobject]@{ Id = 710; Home = $here }
    $person = [pscustomobject]@{ Id = 711; Home = "/account/home" }
    $blind = [pscustomobject]@{ Id = 712; Home = "" }
    Check "among a person's and one whose home cannot be read" (Wait-StartedMeno -HomeFolder $here -Read { $person; $blind; $mine }).Id 710
    $script:looks = 0
    Check "waited for till it is there" (Wait-StartedMeno -HomeFolder $here -StepMs 10 -Read { $script:looks++; $person; if ($script:looks -gt 3) { $mine } }).Id 710
    $said = Stops { Wait-StartedMeno -HomeFolder $here -TimeoutSec 0.2 -StepMs 20 -Read { $person; $blind } }
    Check "never a new one of another home: the run stops" ($said -like "*was not seen running*none was touched") $true
    Check "two in one home: which is it cannot be told" ((Stops { Wait-StartedMeno -HomeFolder $here -Read { $mine; [pscustomobject]@{ Id = 713; Home = $here } } }) -like "*(pid 710, 713)*none was touched") $true

    Write-Host "the home a run starts Meno in"
    $account = Join-Path $dir "account"
    Check "the person's own is refused" ((Stops { Assert-NotAccountHome -HomeFolder $account -Account $account }) -like "*this account's own home*Nothing was started.") $true
    Check "however it is written" ((Stops { Assert-NotAccountHome -HomeFolder (Join-Path $account "x/../") -Account $account }) -like "*own home*") $true
    Check "and a folder that holds it" ((Stops { Assert-NotAccountHome -HomeFolder $dir -Account $account }) -like "*own home*") $true
    Check "a folder inside it is the run's own" (Stops { Assert-NotAccountHome -HomeFolder (Join-Path $account "runs/home") -Account $account }) ""
    Check "one whose name only begins as its does too" ("$(Stops { Assert-NotAccountHome -HomeFolder "$account-2" -Account $account })$(Stops { Assert-NotAccountHome -HomeFolder (Join-Path $dir "acc") -Account $account })") ""
    $h = Join-Path $dir "h"
    $in = @{ HomeFolder = $h; Roaming = (Join-Path $h "AppData/Roaming"); Local = (Join-Path $h "AppData/Local") }
    Check "the system gives its folders in the run's home: it goes on" (Stops { Assert-HomeTaken @in }) ""
    $said = Stops { Assert-HomeTaken -HomeFolder $h -Roaming (Join-Path $account "Roaming") -Local $in.Local }
    Check "the person's own given: Meno is not started" ($said -like "*applications' data is*Meno would use the person's own*not started.") $true
    Check "of its local data too" ((Stops { Assert-HomeTaken -HomeFolder $h -Roaming $in.Roaming -Local (Join-Path $account "Local") }) -like "*local data is*") $true
    Check "and where the system says nothing" ((Stops { Assert-HomeTaken -HomeFolder $h -Roaming "" -Local $null }) -like "*is nowhere*") $true

    $run = Join-Path $dir "run"
    $a = New-RunHome -Run $run -Settings "data/Meno/settings.json" -Folders "Documents", "a/b"
    Check "made in the run's folder" $a (Join-Path $run "home")
    Check "with the folders it is to have" ((Test-Path (Join-Path $a "Documents")) -and (Test-Path (Join-Path $a "a/b"))) $true
    $s = [System.IO.File]::ReadAllText((Join-Path $a "data/Meno/settings.json")) | ConvertFrom-Json
    Check "Meno's first questions answered no in it" "$($s.format) $($s.plugins.firstSetUp) $($s.updates.asked)" "1 no True"
    Check "and nothing allowed the network" ($s.PSObject.Properties.Name -contains "network") $false
    $b = New-RunHome -Run $run -Settings "data/Meno/settings.json" -Fresh
    Check "another is a new one" $b (Join-Path $run "home-2")
    Check "a fresh one is empty" @(Get-ChildItem -Force $b).Count 0

    Write-Host "the started Meno's folders, looked for in the run's home"
    $signs = [ordered]@{ "its log" = @("Roaming/*/logs/meno.log"); "its web view's folder" = @("Local/*/EBWebView", "Local/*/*/EBWebView") }
    $u = Join-Path $dir "used [1]"
    [System.IO.Directory]::CreateDirectory((Join-Path $u "Roaming/Meno/logs")) | Out-Null
    $said = Stops { Assert-HomeUsed -HomeFolder $u -Signs $signs -TimeoutSec 0.1 -StepMs 20 }
    Check "no log made there: the run stops" ($said -like "*has not made its log in the run's home*may keep its data elsewhere*nothing was done with it.") $true
    [System.IO.File]::WriteAllText((Join-Path $u "Roaming/Meno/logs/meno.log"), "")
    Check "nor a web view's folder" ((Stops { Assert-HomeUsed -HomeFolder $u -Signs $signs -TimeoutSec 0.1 -StepMs 20 }) -like "*has not made its web view's folder in*") $true
    [System.IO.Directory]::CreateDirectory((Join-Path $u "Local/Meno/data/EBWebView")) | Out-Null
    Check "both there, in a home of any name: it goes on" (Stops { Assert-HomeUsed -HomeFolder $u -Signs $signs -TimeoutSec 0.1 }) ""
    $late = Join-Path $dir "late"
    [System.IO.Directory]::CreateDirectory((Join-Path $late "Roaming/Meno/logs")) | Out-Null
    $watch = [System.Diagnostics.Stopwatch]::StartNew()
    $said = Stops { Assert-HomeUsed -HomeFolder $late -Signs @{ "its log" = @("Roaming/*/logs/meno.log") } -TimeoutSec 0.6 -StepMs 50 }
    Check "each is waited for as long as told" ($watch.ElapsedMilliseconds -ge 600 -and $said -like "*in 0.6 s*") $true

    Write-Host "a program's arguments as one line"
    $known = [ordered]@{
        'C:\Meno.exe' = 'C:\Meno.exe'
        'C:\a b\' = '"C:\a b\\"'
        'C:\a\' = 'C:\a\'
        'a\\\b' = 'a\\\b'
        'ab"c' = '"ab\"c"'
        'a\"b c' = '"a\\\"b c"'
        'a\\"' = '"a\\\\\""'
        '"' = '"\""'
        '' = '""'
        "a`tb" = "`"a`tb`""
    }
    foreach ($k in $known.Keys) { Check "[$k]" (ConvertTo-ArgumentLine $k) $known[$k] }
    Check "several, a blank between" (ConvertTo-ArgumentLine "-File", "C:\a b", "") '-File "C:\a b" ""'
    Check "none" (ConvertTo-ArgumentLine @()) ""
    # (and as a program started so reads them: this PowerShell itself, saying each back as base64)
    $echo = Join-Path $dir "say back.ps1"
    [System.IO.File]::WriteAllText($echo, 'foreach ($a in $args) { [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("<$a>")) }')
    $given = @("plain", "C:\a b\", 'ab"c', 'a\"b c', 'a\\\b', 'C:\a\', "x  y", "$([char]0xE9)")
    $start = [System.Diagnostics.ProcessStartInfo]::new((Get-Process -Id $PID).Path)
    $start.Arguments = ConvertTo-ArgumentLine (@("-NoProfile", "-NonInteractive", "-File", $echo) + $given)
    $start.UseShellExecute = $false; $start.CreateNoWindow = $true; $start.RedirectStandardOutput = $true; $start.RedirectStandardInput = $true
    $p = [System.Diagnostics.Process]::Start($start)
    $p.StandardInput.Close()
    $said = $p.StandardOutput.ReadToEndAsync()
    if (-not $p.WaitForExit(60000)) { $p.Kill() }
    $back = @($said.GetAwaiter().GetResult() -split "\r?\n" | Where-Object { $_ } | ForEach-Object { [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($_)) })
    Check "read back by a program as they were given" ($back -join "|") (($given | ForEach-Object { "<$_>" }) -join "|")

    Write-Host "the file dialog of the process a run started"
    function Win([string] $Class, [int] $OfPid) { [pscustomobject]@{ Class = $Class; Pid = $OfPid } }
    $theirs = Win "#32770" 701
    $ours = Win "#32770" 700
    Check "its own is found behind another program's" (Find-OwnDialog -Windows @($theirs, (Win "Tauri Window" 700), $ours) -OwnPid 700).Pid 700
    Check "another program's is not its" "$(Find-OwnDialog -Windows @($theirs) -OwnPid 700)" ""
    Check "nor a window of its own of another kind" "$(Find-OwnDialog -Windows @((Win "Tauri Window" 700)) -OwnPid 700)" ""
    Check "with no process started, none is" "$(Find-OwnDialog -Windows @((Win "#32770" 0)) -OwnPid 0)" ""
    $said = Stops { Wait-OwnDialog -Read { $theirs } -OwnPid 700 -TimeoutMs 60 -StepMs 10 }
    Check "another program's in front: the run stops" ($said -like "*pid 700) did not come*so nothing was typed.*") $true
    Check "saying whose was left alone" ($said -like "*another program's (pid 701) is there, and was left alone.") $true
    $script:looks = 0
    Check "waited for till it comes" (Wait-OwnDialog -Read { $script:looks++; $theirs; if ($script:looks -gt 3) { $ours } } -OwnPid 700 -StepMs 5).Pid 700
    Check "looked for once more before the keys go" ((Stops { Wait-OwnDialog -Read { $theirs } -OwnPid 700 -TimeoutMs 0 }) -like "*not in front, so nothing more was typed") $true
    Check "gone, though another program's is there" (Stops { Wait-OwnDialog -Read { $theirs } -OwnPid 700 -Gone -TimeoutMs 60 }) ""
    Check "still there: the run stops" ((Stops { Wait-OwnDialog -Read { $ours } -OwnPid 700 -Gone -TimeoutMs 60 -StepMs 10 }) -like "*was still there*") $true

    Write-Host "nothing in the harness goes past it"
    function Tree([string] $File) { [System.Management.Automation.Language.Parser]::ParseFile((Join-Path $gui $File), [ref]$null, [ref]$null) }
    function InFunction($Node) { $n = $Node.Parent; while ($n -and $n -isnot [System.Management.Automation.Language.FunctionDefinitionAst]) { $n = $n.Parent }; if ($n) { $n.Name } else { "" } }
    $files = @("run.ps1", "MenoGui.psm1", "MenoGui.macOS.psm1") + @(Get-ChildItem (Join-Path $gui "scenarios"), (Join-Path $gui "tutorials") -Filter *.ps1 | ForEach-Object { "$($_.Directory.Name)/$($_.Name)" })
    $byName = foreach ($f in $files) {
        $t = Tree $f
        foreach ($c in $t.FindAll({ param($n) $n -is [System.Management.Automation.Language.CommandAst] -and $n.GetCommandName() -in "Get-Process", "Stop-Process" }, $true)) {
            if ($c.GetCommandName() -eq "Stop-Process" -or $c.Extent.Text -match "Meno") { "$f $(InFunction $c)" }
        }
        foreach ($c in $t.FindAll({ param($n) $n -is [System.Management.Automation.Language.StringConstantExpressionAst] -or $n -is [System.Management.Automation.Language.ExpandableStringExpressionAst] }, $true)) {
            if ($c.Value -match 'process "+Meno"') { "$f osascript" }
        }
    }
    # (the two that look for others: whether one is open, and which is the run's by its home)
    Check "Meno is looked for by name only to leave it alone" (($byName | Sort-Object -Unique) -join "; ") "MenoGui.macOS.psm1 Read-MenoHomes; MenoGui.psm1 Get-OpenMeno"
    foreach ($f in "MenoGui.psm1", "MenoGui.macOS.psm1") {
        # (each module's own Close-MenoProcess, with nothing it calls there: it must stop before any of it)
        $def = (Tree $f).Find({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq "Close-MenoProcess" }, $true)
        . ([scriptblock]::Create($def.Extent.Text))
        $self = Get-Process -Id $PID
        Check "${f}: another process given to be closed is left alone" ((Stops { Close-MenoProcess -Process $self }) -like "pid $PID is not the Meno this run started*") $true
    }
} finally { Remove-Item -Recurse -Force $dir }

if ($failed) { Write-Host "$failed failed"; exit 1 }
Write-Host "all passed"
