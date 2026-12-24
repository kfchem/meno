# What a run's hands are kept from, and how they are told what is there
# (MenoHands.psm1, and the lists run.ps1 keeps of Quick Add): the clipboard's
# lock - two runs at once each read their own text - and whose the clipboard
# is, a menu's words, and on a Mac that the part finders stop at once rather
# than ask. Run by hand on either desktop (no app is started, and the real
# clipboard is left alone):
#   pwsh -NoProfile -NonInteractive -File scripts/gui/tests/hands.tests.ps1
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$gui = Join-Path $PSScriptRoot ".."
Import-Module (Join-Path $gui "MenoHands.psm1") -Force
Import-Module (Join-Path $gui "MenoOwn.psm1") -Force

$failed = 0
function Check([string] $what, $got, $want) {
    if ("$got" -ceq "$want") { Write-Host "  ok    $what" }
    else { Write-Host "  FAIL  $what - got '$got', want '$want'"; $script:failed++ }
}
function Stops([scriptblock] $do) { try { $null = & $do; "" } catch { "$($_.Exception.Message)" } }

$dir = Join-Path ([System.IO.Path]::GetTempPath()) "meno-hands-$PID"
New-Item -ItemType Directory -Force $dir | Out-Null
$lock = Join-Path $dir "lock"
$child = @()
try {
    Write-Host "the clipboard is one: whose it is"
    $script:count = 5
    $read = { $script:count }
    $script:sent = 0
    $send = { $script:sent++ }
    Check "nothing put there by this run: no paste" ((Stops { Invoke-MenoClipboardPaste -Read $read -Send $send -AfterMs 0 }) -like "*put or copied nothing*") $true
    Check "and nothing was sent" $script:sent 0
    Invoke-MenoClipboardCopy -Read $read -By { $script:count = 6 }
    Invoke-MenoClipboardPaste -Read $read -Send $send -AfterMs 0
    Check "after a copy of this run's: the paste goes" $script:sent 1
    $script:count = 7
    Check "another program wrote since: no paste" ((Stops { Invoke-MenoClipboardPaste -Read $read -Send $send -AfterMs 0 }) -like "*another program*") $true
    Check "and nothing more was sent" $script:sent 1
    Invoke-MenoClipboardCopy -Read $read -By { } -TimeoutMs 200
    Check "a copy that writes nothing claims nothing" ((Stops { Invoke-MenoClipboardPaste -Read $read -Send $send -AfterMs 0 }) -like "*another program*") $true
    Check "and one asked for its text stops" ((Stops { Invoke-MenoClipboardCopy -Read $read -By { } -Text -TimeoutMs 200 }) -like "nothing was copied*") $true
    $script:reads = 0
    Check "a copy written in three goes: the last is claimed" (Wait-MenoClipboardChange -Before 0 -QuietMs 80 -Read { $script:reads++; [Math]::Min(3, $script:reads - 1) }) 3
    Check "no change in time: -1" (Wait-MenoClipboardChange -Before 3 -Read { 3 } -TimeoutMs 150) -1

    Write-Host "what the person had on the clipboard"
    # (stand-ins for taking it and putting it back; the clipboard itself is not touched)
    $script:board = "the person's"
    Set-MenoClipboardKeeper -Take { $script:board } -PutBack { param($w) $script:board = "$w"; $script:count++ }
    function Copied([string] $what) { Invoke-MenoClipboardCopy -Read $read -By { $script:board = $what; $script:count++ } }
    Restore-PersonClipboard -Read $read 6>$null
    Check "a run that never wrote it puts nothing back" "$script:board $script:count" "the person's 7"
    Copied "one"; Copied "two"
    Check "a run's own copies are on it meanwhile" $script:board "two"
    $said = Restore-PersonClipboard -Read $read 6>&1
    Check "as the run ends, what was there before its first" $script:board "the person's"
    Check "said" "$said" "  the clipboard as it was before the run"
    Check "and no paste goes after it" ((Stops { Invoke-MenoClipboardPaste -Read $read -Send $send -AfterMs 0 }) -like "*not this run's*") $true
    Copied "three"
    $script:board = "copied by the person meanwhile"; $script:count++
    $said = Restore-PersonClipboard -Read $read 6>&1
    Check "written by anyone else since: theirs, and left" "$script:board|$said" "copied by the person meanwhile|  the clipboard was written after this run last did: left as it is"
    $script:board = ""
    Copied "four"
    Restore-PersonClipboard -Read $read 6>$null
    Check "an empty one is empty again" $script:board ""

    Write-Host "the signs in Meno's labels"
    $sign = Get-MenoSigns
    Check "by name, as the app writes them" (($sign.PSObject.Properties | ForEach-Object { "$($_.Name) {0:X4} $($_.Value.Length)" -f [int][char]$_.Value }) -join ", ") "Ellipsis 2026 1, Dot 00B7 1, EnDash 2013 1"

    Write-Host "a real hand only where the run was told"
    Check "not unless told" (Test-MenoRealHands) $false
    Check "so it stops, saying what for and how to allow it" ((Stops { Assert-RealHands -What "typing" }) -like "typing needs a real hand*Nothing was sent*-RealHands.") $true
    Set-MenoRealHands $true
    Check "told: it goes on" (Stops { Assert-RealHands -What "typing" }) ""
    Set-MenoRealHands $false

    Write-Host "the clipboard's lock"
    Check "taken twice over by one run" (Use-MenoClipboard -Path $lock { Use-MenoClipboard -Path $lock { "in" } }) "in"
    Check "and let go after" (Use-MenoClipboard -Path $lock -TimeoutSec 1 { "again" }) "again"
    Check "let go when what is done under it stops" (Stops { Use-MenoClipboard -Path $lock { throw "stopped" } }) "stopped"
    Check "so taken again" (Use-MenoClipboard -Path $lock -TimeoutSec 1 { "after" }) "after"

    # (another run: a PowerShell of its own holding the lock for a while)
    $held = Join-Path $dir "held"
    $script = Join-Path $dir "other.ps1"
    # (a mark at its head: Windows PowerShell would read the folders' names in it in the computer's code page)
    [System.IO.File]::WriteAllText($script, @"
Import-Module '$(Join-Path $gui "MenoHands.psm1")'
Use-MenoClipboard -Path '$lock' { Set-Content '$(Join-Path $dir "text")' 'theirs'; Set-Content '$held' 1; Start-Sleep -Seconds 4; Set-Content '$(Join-Path $dir "read")' (Get-Content '$(Join-Path $dir "text")') }
"@, [System.Text.UTF8Encoding]::new($true))
    $child += Start-Process (Get-Process -Id $PID).Path -ArgumentList (ConvertTo-ArgumentLine "-NoProfile", "-NonInteractive", "-File", $script) -NoNewWindow -PassThru
    $until = (Get-Date).AddSeconds(30)
    while (-not (Test-Path $held) -and (Get-Date) -lt $until) { Start-Sleep -Milliseconds 100 }
    Check "the other run took it" (Test-Path $held) $true
    Check "held by another: waited for no longer than asked" ((Stops { Use-MenoClipboard -Path $lock -TimeoutSec 0.5 { "no" } }) -like "*another run holds it*") $true
    Use-MenoClipboard -Path $lock -TimeoutSec 30 { [System.IO.File]::WriteAllText((Join-Path $dir "text"), "mine") }
    Check "and this one's writing came after the other had read its own" ([System.IO.File]::ReadAllText((Join-Path $dir "read")).Trim()) "theirs"
    Check "with nothing left holding it once that run is gone" (Use-MenoClipboard -Path $lock -TimeoutSec 1 { "free" }) "free"

    Write-Host "a menu read as text"
    function Part($kind, $name, [bool] $greyed = $false, $group = "", [bool] $open = $false) { [pscustomobject]@{ Kind = $kind; Name = $name; Greyed = $greyed; Group = $group; Open = $open } }
    $menu = Format-MenoMenu -Name "Arrow" -Parts @((Part note "This arrow"), (Part row "Cut" $false "Frequent"), (Part row "Delete arrow" $true "Frequent"),
        (Part separator ""), (Part row "Labels: as drawn" $false "" $true), (Part note "Drops the energies"))
    Check "its heading" $menu.Heading "This arrow"
    Check "its rows" ($menu.Rows.Name -join "|") "Cut|Delete arrow|Labels: as drawn"
    Check "greyed or not" (($menu.Rows | ForEach-Object { [int]$_.Greyed }) -join "") "010"
    Check "a line to each" $menu.Text "menu: Arrow`nheading: This arrow`n  Cut [icon]`n  Delete arrow [icon, greyed]`n  ---`n  Labels: as drawn [open]`n  (Drops the energies)"
    Check "a menu with no heading" (Format-MenoMenu -Name "Canvas" -Parts @((Part row "Paste"), (Part note "a note"))).Heading ""
    Check "an empty one" (Format-MenoMenu -Name "Atom").Text "menu: Atom"

    Write-Host "Quick Add's icons, as run.ps1 has them and as the app draws them"
    $app = [System.IO.File]::ReadAllText((Join-Path $gui "../../src/ui/features/Workspace/QuickAdd.tsx"))
    $run = [System.IO.File]::ReadAllText((Join-Path $gui "run.ps1"))
    function Drawn([string] $const) {
        $block = [regex]::Match($app, "(?ms)^const $const\b.*?^\];").Value
        ([regex]::Matches($block, '(?m)^    name: "([^"]+)",') | ForEach-Object { $_.Groups[1].Value }) -join "|"
    }
    function Listed([string] $var) {
        $line = [regex]::Match($run, "(?m)^    \`$$var = @\((.*)\)").Groups[1].Value
        ([regex]::Matches($line, '"([^"]+)"') | ForEach-Object { $_.Groups[1].Value }) -join "|"
    }
    # (run.ps1 says Marks for Marks on the page)
    Check "the first row" (Listed "row") ((Drawn "ROW") -replace "Marks on the page", "Marks")
    Check "Scheme's" (Listed "scheme") (Drawn "SCHEME")
    Check "Projections'" (Listed "projections") (Drawn "PROJECTIONS")
    $set = [regex]::Match($run, '\[ValidateSet\(("Bond", "Chain"[^\]]*)\)\] \[string\] \$Item').Groups[1].Value
    $asked = @([regex]::Matches($set, '"([^"]+)"') | ForEach-Object { $_.Groups[1].Value })
    $all = @((Listed "row") -split "\|") + @((Listed "scheme") -split "\|") + @((Listed "projections") -split "\|") + "Pen", "Calculations"
    Check "and every one of them can be asked for" (@($all | Where-Object { $asked -notcontains $_ }) -join ",") ""

    Write-Host "the part finders never ask"
    if ($env:OS -ne "Windows_NT") {
        Import-Module (Join-Path $gui "MenoGui.macOS.psm1") -Force
        Check "Find-MenoPart without -Role stops at once" ((Stops { Find-MenoPart -Name "x" }) -like "Find-MenoPart needs -Role and -Name*") $true
        Check "without -Name too" ((Stops { Find-MenoPart -Role Button }) -like "Find-MenoPart needs -Role and -Name*") $true
        Check "Get-MenoPartsLike without -Like" ((Stops { Get-MenoPartsLike -Role Button }) -like "Get-MenoPartsLike needs -Role and -Like*") $true

        Write-Host "on a Mac"
        Check "no key without the switch" ((Stops { Send-MenoKey Enter }) -like "*needs a real hand*-RealHands.") $true
        Check "nor typing" ((Stops { Send-MenoText "x" }) -like "*needs a real hand*-RealHands.") $true
        Check "nor a key held" ((Stops { Set-MenoHeldKeys -Hold Shift }) -like "*needs a real hand*-RealHands.") $true
        Check "a process's home out of what ps says of it" (Get-HomeOfLine "/A b/Meno.app/Contents/MacOS/Meno PATH=/usr/bin HOME=/runs/a b/home TMPDIR=/t/") "/runs/a b/home"
        Check "none said: none" (Get-HomeOfLine "/A b/Meno.app/Contents/MacOS/Meno") ""
        # (taking and putting back, each kind of each thing, on a board of this test's own)
        $board = "dev.meno.test.$([guid]::NewGuid())"
        $a = [MacGui+PasteItem]::new(); $a.Types.Add("public.utf8-plain-text"); $a.Data.Add([Text.Encoding]::UTF8.GetBytes("caf$([char]0xE9)")); $a.Types.Add("dev.meno.test.kind"); $a.Data.Add([byte[]](0, 1, 255))
        $b = [MacGui+PasteItem]::new(); $b.Types.Add("dev.meno.test.other"); $b.Data.Add([byte[]]@(7))
        $null = [MacGui]::PasteboardPut($board, @($a, $b))
        $back = [MacGui]::PasteboardTake($board)
        Check "a clipboard is taken and put back whole" (($back | ForEach-Object { $i = $_; (0..($i.Types.Count - 1) | ForEach-Object { "$($i.Types[$_])=$($i.Data[$_] -join ',')" }) -join " " }) -join "; ") "public.utf8-plain-text=99,97,102,195,169 dev.meno.test.kind=0,1,255; dev.meno.test.other=7"
        $null = [MacGui]::PasteboardPut($board, @())
        Check "and an empty one emptied" @([MacGui]::PasteboardTake($board)).Count 0
    } else { Write-Host "  skipped: on a Mac only" }

    Write-Host "both desktops say the same verbs"
    function Verbs([string] $file) {
        $text = [System.IO.File]::ReadAllText((Join-Path $gui $file))
        foreach ($v in "Invoke-MenoHeldPress", "Get-MenoMenu", "Get-MenoPartAt", "Set-MenoClipboard", "Invoke-MenoPaste", "Invoke-MenoCopy") {
            [int]($text -match "(?m)^function $v\b" -and $text -match "(?ms)^Export-ModuleMember.*\b$v\b")
        }
        [int]($text.Contains('"Space", "Up", "Down", "Left", "Right"'))
    }
    Check "MenoGui.macOS.psm1" ((Verbs "MenoGui.macOS.psm1") -join "") "1111111"
    Check "MenoGui.psm1" ((Verbs "MenoGui.psm1") -join "") "1111111"
} finally {
    foreach ($c in $child) { if (-not $c.HasExited) { $c.WaitForExit(10000) | Out-Null; if (-not $c.HasExited) { $c.Kill() } } }
    Remove-Item -Recurse -Force $dir -ErrorAction SilentlyContinue
}

if ($failed) { Write-Host "$failed failed"; exit 1 }
Write-Host "all passed"
