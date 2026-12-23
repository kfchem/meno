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
    Check "a copy written in two goes: the last is claimed" (Wait-MenoClipboardChange -Before 0 -QuietMs 80 -Read {
            $script:reads++; if ($script:reads -lt 2) { 0 } elseif ($script:reads -lt 3) { 1 } else { 2 } }.GetNewClosure()) 2
    Check "no change in time: -1" (Wait-MenoClipboardChange -Before 3 -Read { 3 } -TimeoutMs 150) -1

    Write-Host "the clipboard's lock"
    Check "taken twice over by one run" (Use-MenoClipboard -Path $lock { Use-MenoClipboard -Path $lock { "in" } }) "in"
    Check "and let go after" (Use-MenoClipboard -Path $lock -TimeoutSec 1 { "again" }) "again"
    Check "let go when what is done under it stops" (Stops { Use-MenoClipboard -Path $lock { throw "stopped" } }) "stopped"
    Check "so taken again" (Use-MenoClipboard -Path $lock -TimeoutSec 1 { "after" }) "after"

    # (another run: a pwsh of its own holding the lock for a while)
    $held = Join-Path $dir "held"
    $script = Join-Path $dir "other.ps1"
    Set-Content $script @"
Import-Module '$(Join-Path $gui "MenoHands.psm1")'
Use-MenoClipboard -Path '$lock' { Set-Content '$(Join-Path $dir "text")' 'theirs'; Set-Content '$held' 1; Start-Sleep -Seconds 4; Set-Content '$(Join-Path $dir "read")' (Get-Content '$(Join-Path $dir "text")') }
"@
    $child += Start-Process pwsh -ArgumentList "-NoProfile", "-NonInteractive", "-File", $script -PassThru
    $until = (Get-Date).AddSeconds(30)
    while (-not (Test-Path $held) -and (Get-Date) -lt $until) { Start-Sleep -Milliseconds 100 }
    Check "the other run took it" (Test-Path $held) $true
    Check "held by another: waited for no longer than asked" ((Stops { Use-MenoClipboard -Path $lock -TimeoutSec 0.5 { "no" } }) -like "*another run holds it*") $true
    Use-MenoClipboard -Path $lock -TimeoutSec 30 { Set-Content (Join-Path $dir "text") "mine" }
    Check "and this one's writing came after the other had read its own" (Get-Content (Join-Path $dir "read")) "theirs"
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
    $app = Get-Content -Raw (Join-Path $gui "../../src/ui/features/Workspace/QuickAdd.tsx")
    $run = Get-Content -Raw (Join-Path $gui "run.ps1")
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
    if ($IsMacOS) {
        Import-Module (Join-Path $gui "MenoGui.macOS.psm1") -Force
        Check "Find-MenoPart without -Role stops at once" ((Stops { Find-MenoPart -Name "x" }) -like "Find-MenoPart needs -Role and -Name*") $true
        Check "without -Name too" ((Stops { Find-MenoPart -Role Button }) -like "Find-MenoPart needs -Role and -Name*") $true
        Check "Get-MenoPartsLike without -Like" ((Stops { Get-MenoPartsLike -Role Button }) -like "Get-MenoPartsLike needs -Role and -Like*") $true
    } else { Write-Host "  skipped: on a Mac only" }

    Write-Host "both desktops say the same verbs"
    function Verbs([string] $file) {
        $text = Get-Content -Raw (Join-Path $gui $file)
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
