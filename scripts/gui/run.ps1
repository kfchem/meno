<#
.SYNOPSIS
Run a scenario against the built app and keep what it saw.

.DESCRIPTION
Starts Meno, puts its window at a fixed size, runs the named scenario and
writes its screenshots into a run folder. The scenario is an ordinary script
with the verbs of the platform module available - MenoGui.psm1 on Windows,
MenoGui.macOS.psm1 on a Mac - plus Start-Meno / Open-MenoFile / Save-MenoFile / Save-Step from
here.

It touches nothing but the Meno it starts, which has a home of its own in
the run's folder (MenoOwn.psm1): a Meno a person has open, and their
settings and workspaces, are left alone. On Windows only one Meno runs at a
time, so with one open the run says so and ends.

-RealHands lets it move this computer's pointer, type on its keyboard and
bring Meno to the front. On Windows a run needs none of that - it works the
page through its debugging port (MenoPage.psm1) - and does it only when
told; on a Mac there is no other way, so without the switch it says what it
would do and ends.

-Check starts nothing: it says whether a run could start here.

This needs a desktop: a signed-in session with windows of its own, so not
CI, which is why nothing in the workflow calls it - and with -RealHands an
unlocked one. (Without, on Windows, nothing here asks for that; what has been
seen in a session not on screen: README, What it needs.)

On Windows the scripts are written for the PowerShell that comes with it,
5.1; tests/edition.tests.ps1 holds them to it.

With -Tutorial it records one of the manual's "How do I...?" pages instead
(MenoTutorial.psm1): a script in tutorials/, its steps' shots and marks
written into site/manual/how-to/<page>/, its window 1200x780 unless told.
-ReadyHome (or MENO_TUTORIAL_HOME) names the prepared home a tutorial's
New-TutorialHome -Ready copies: one a person made by hand, outside the
repository (README, Recording a how-to page). A scenario given -ReadyHome
starts Meno in a copy of it too, plugins and all; -PluginEnvironments with
it as New-TutorialHome's.

.EXAMPLE
pwsh scripts/gui/run.ps1 -Check
pwsh scripts/gui/run.ps1 -Scenario drag-atoms
pwsh scripts/gui/run.ps1 -Scenario drag-atoms -RealHands -Out .gui-runs/before
pwsh scripts/gui/run.ps1 -Tutorial draw-3d -RealHands -ReadyHome <prepared home>
.EXAMPLE
powershell -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File scripts\gui\run.ps1 -Check
#>
[CmdletBinding()]
param(
    [string] $Scenario,
    [string] $Tutorial,
    # The prepared home a tutorial copies (New-TutorialHome -Ready), else MENO_TUTORIAL_HOME; given to a scenario, the one it starts in a copy of.
    [string] $ReadyHome,
    # (a scenario's copy of it: with the prepared home's yes to setting its plugins' environments up again)
    [switch] $PluginEnvironments,
    [string] $Out,
    # What `npm run tauri build` last produced by default; point this at
    # another build to test that one instead.
    [string] $Exe,
    [int] $Width = 1280,
    [int] $Height = 860,
    # This run may move the real pointer, type on the real keyboard and take the front of the screen.
    [switch] $RealHands,
    # Only whether a run could start here: nothing is started.
    [switch] $Check,
    [switch] $KeepOpen
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# The same verbs on either desktop. Everything below this line, and every
# scenario, is written against those and nothing platform-shaped.
# (told by the variable Windows sets for every program: Windows PowerShell has no $IsMacOS or $IsWindows)
$onMac = $env:OS -ne "Windows_NT"
Import-Module (Join-Path $PSScriptRoot $(if ($onMac) { "MenoGui.macOS.psm1" } else { "MenoGui.psm1" })) -Force
# (what a run may touch, and whether it may use the person's hands: the platform module's own copies of the two, so not -Force)
Import-Module (Join-Path $PSScriptRoot "MenoOwn.psm1")
Import-Module (Join-Path $PSScriptRoot "MenoHands.psm1")
# (what the Meno under test was told in its Settings, where a run must know: the wheel's way)
Import-Module (Join-Path $PSScriptRoot "MenoSettings.psm1") -Force
if (-not $Exe) { $Exe = Get-MenoBuild }
Set-MenoRealHands ([bool]$RealHands)
# (for a scenario or a tutorial: the signs in Meno's labels that are not ASCII)
$Sign = Get-MenoSigns

if ($Check) {
    if (-not (Test-Path $Exe)) { throw "no app at '$Exe'. Build one with: npm run tauri build" }
    $try = Join-Path ([System.IO.Path]::GetTempPath()) "meno-check-$PID"
    try { Assert-MenoCanStart -HomeFolder (New-MenoHome -Run $try) } finally { Remove-Item -LiteralPath $try -Recurse -Force -ErrorAction SilentlyContinue }
    Write-Host "a run can start here, with '$Exe'$(if ($onMac) { ", given -RealHands: it $(Get-RealHandsWords)" }). Nothing was started."
    return
}

if ([bool]$Scenario -eq [bool]$Tutorial) { throw "run a -Scenario or a -Tutorial" }
if (-not $onMac -and ($Tutorial -or $ReadyHome)) { throw "-Tutorial and -ReadyHome are for a Mac: how-to pages are recorded there, and a prepared home is one made there. Nothing was started." }
$folder = if ($Tutorial) { "tutorials" } else { "scenarios" }
$Scenario = if ($Tutorial) { $Tutorial } else { $Scenario }
$scenarioPath = Join-Path $PSScriptRoot "$folder/$Scenario.ps1"
if (-not (Test-Path $scenarioPath)) {
    $have = (Get-ChildItem "$PSScriptRoot/$folder" -Filter *.ps1 |
        ForEach-Object { $_.BaseName }) -join ", "
    throw "no $($folder.TrimEnd('s')) '$Scenario'. There is: $have"
}
# (a tutorial's window: its pictures are shown some 880 px wide, so the window is no bigger than its words stay readable at)
if ($Tutorial -and -not $PSBoundParameters.ContainsKey("Width")) { $Width = 1200 }
if ($Tutorial -and -not $PSBoundParameters.ContainsKey("Height")) { $Height = 780 }
if (-not (Test-Path $Exe)) {
    throw "no app at '$Exe'. Build one with: npm run tauri build"
}

# (the person's own hands: only where the run was told so, and never without a word)
if ($RealHands) { Write-Host "-RealHands: this run $(Get-RealHandsWords)." }
elseif ($onMac) {
    throw "on a Mac a run has no other hands than the real ones: it $(Get-RealHandsWords). Nothing was started. When nobody is using the computer, run it again with -RealHands."
}

if (-not $Out) {
    $Out = Join-Path (Resolve-Path "$PSScriptRoot/../..") ".gui-runs/$(if ($Tutorial) { 'tutorial-' })$Scenario-$(Get-Date -Format yyyyMMdd-HHmmss)"
}
New-Item -ItemType Directory -Force $Out | Out-Null
$Out = (Resolve-Path $Out).Path
$repository = (Resolve-Path "$PSScriptRoot/../..").Path
if ($Tutorial -or $ReadyHome) { Import-Module (Join-Path $PSScriptRoot "MenoTutorial.psm1") -Force }
if ($Tutorial) {
    Start-Tutorial -Raw $Out -Dest (Join-Path $repository "site/manual/how-to/$Tutorial") -Ready (Resolve-ReadyHome -Given $ReadyHome) -Repository $repository -Version (Get-MenoVersion -Path $(if ($Exe -match "^(.*\.app)/Contents/MacOS/") { $Matches[1] } else { $Exe }))
} elseif ($ReadyHome) {
    # (for its copy of the prepared home alone: no page is recorded)
    Start-Tutorial -Raw $Out -Dest $Out -Ready $ReadyHome -Repository $repository
}
# (the home a scenario's Meno starts in: made at its first start, kept for those after)
$script:RunHome = ""

$script:StepNo = 0
$script:ShotFiles = @()

function Save-Step {
    <#
      .SYNOPSIS
      A screenshot, numbered in the order it was taken and named for what
      had just happened, so a run reads as a story rather than a heap.
    #>
    param([Parameter(Mandatory)] [string] $Name)
    $script:StepNo++
    $file = Join-Path $Out ("{0:d2}-{1}.png" -f $script:StepNo, $Name)
    Save-MenoShot -Path $file | Out-Null
    $script:ShotFiles += $file
    Write-Host "  shot $("{0:d2}" -f $script:StepNo): $Name"
}

function Get-MenoApp {
    <#
      .SYNOPSIS
      The Meno this run started, while it runs, or nothing (MenoOwn.psm1).
      Only it is closed, at a scenario's next start and at the run's end -
      never a person's, nor a job's runner (`Meno --job <folder>`), which
      outlives the app and is left to finish.
    #>
    Get-OwnMeno
}

function Start-Meno {
    <#
      .SYNOPSIS
      Start the app under test in a home of the run's own, the one it
      started before closed first; no other Meno is touched.

      .DESCRIPTION
      The home is made at the first start - Meno's first questions answered
      no in it, or a copy of -ReadyHome's - and kept for the starts after:
      Meno finds its settings as it left them. -Fresh makes a new, empty
      one: Meno as someone opening it the first time sees it, questions and
      all. -HomeFolder names one (a tutorial's New-TutorialHome). It is as
      if that folder were the user's home, with settings and plugins there.
    #>
    param([string] $HomeFolder, [switch] $Fresh)
    if (-not $HomeFolder) {
        if ($Fresh -or -not $script:RunHome) {
            $script:RunHome = if ($ReadyHome -and -not $Tutorial -and -not $Fresh) { New-TutorialHome -Ready -PluginEnvironments:$PluginEnvironments } else { New-MenoHome -Run $Out -Fresh:$Fresh }
        }
        $HomeFolder = $script:RunHome
    }
    Close-OwnMeno -Close {
        param($p)
        Write-Host "  closing the Meno this run started before (pid $($p.Id))"
        Close-MenoProcess -Process $p
    }
    Start-Sleep -Milliseconds 500
    Write-Host "  starting $Exe in $HomeFolder"
    Start-MenoProcess -Path $Exe -HomeFolder $HomeFolder
    Get-MenoWindow -TimeoutSec 40 | Out-Null
    Set-MenoWindow -Width $Width -Height $Height
    # The first paint lands a moment after the window does.
    Start-Sleep -Milliseconds 1200
    Wait-MenoSettled -TimeoutMs 8000 | Out-Null
}

function Open-MenoFile {
    <#
      .SYNOPSIS
      Open a structure through the app's own Open: Ctrl+O (Cmd+O on a Mac).

      .DESCRIPTION
      The file opens in a tab of its own, or in place of the tab in front if
      that is a canvas nothing is drawn on - the first tab, as Meno starts.

      The file picker is the system dialog, so the path is typed into it
      rather than clicked for - how, is the platform module's business. The
      app takes no file on its command line yet; if it ever does, this becomes
      one argument to Start-Meno and the most brittle step in the harness goes
      away.

      With -All (macOS), every file in that file's folder is opened at once.
      With -PassThru, the time the dialog was seen to close comes back: what a
      timed open starts from.
    #>
    param([Parameter(Mandatory)] [string] $Path, [switch] $All, [switch] $PassThru)
    $full = (Resolve-Path $Path).Path
    Send-MenoShortcut O
    $closed = if ($All) { Complete-FileDialog -Path $full -All } else { Complete-FileDialog -Path $full }
    # The dialog took the foreground with it; take it back.
    Get-MenoWindow -TimeoutSec 10 | Out-Null
    Set-MenoWindow -Width $Width -Height $Height
    Wait-MenoSettled -TimeoutMs 8000 | Out-Null
    if ($PassThru) { $closed }
}

function Invoke-MenoChainFromHere {
    <#
      .SYNOPSIS
      A chain begun from the atom at a point, by its right-click menu's
      "Chain from here", traced with the button up; with -ToX and -ToY, led
      there (through -Via, in -Steps) and ended by a click. Three clicks on an
      atom began one until 2026-10-16.

      .DESCRIPTION
      The menu opens at the pointer, its item "Chain from here" first in the
      list under the icon row: 124 px right of and 130 px below the press, in a
      shot of a Mac's 2560 px window (an atom well within the canvas).
    #>
    param(
        [Parameter(Mandatory)] [int] $X, [Parameter(Mandatory)] [int] $Y,
        [int] $ToX, [int] $ToY, [object[]] $Via = @(), [int] $Steps = 20, [scriptblock] $AtStep
    )
    Invoke-MenoClick -X $X -Y $Y -Right
    Start-Sleep -Milliseconds 400
    Invoke-MenoClick -X ($X + 124) -Y ($Y + 130)
    Start-Sleep -Milliseconds 250
    if ($PSBoundParameters.ContainsKey("ToX")) {
        $points = @($Via) + , @($ToX, $ToY)
        $way = @(); $from = @($X, $Y)
        foreach ($to in $points) {
            for ($i = 1; $i -le $Steps; $i++) { $way += , @([int]($from[0] + ($to[0] - $from[0]) * $i / $Steps), [int]($from[1] + ($to[1] - $from[1]) * $i / $Steps)) }
            $from = $to
        }
        if ($AtStep) { Move-MenoPointerAlong -Path $way -AtStep $AtStep } else { Move-MenoPointerAlong -Path $way }
        Invoke-MenoClick -X $ToX -Y $ToY
        Wait-MenoSettled | Out-Null
    }
}

function Invoke-MenoZoom {
    <#
      .SYNOPSIS
      Zoom the page at a point with the wheel: positive notches in, negative
      out, on every machine.

      .DESCRIPTION
      Which way a turn of the wheel zooms is the Meno under test's own
      setting (General, The wheel turned upwards: Zooms in, its default, or
      Zooms out), so it is read from the settings.json the run's Meno keeps,
      as it stands, and the wheel turned the way that zooms as meant. A
      turn over something that takes the wheel itself - a frames chip -
      is Invoke-MenoWheel's.
    #>
    param([Parameter(Mandatory)] [int] $X, [Parameter(Mandatory)] [int] $Y, [int] $Notches = 1)
    $up = Read-MenoWheelUp -Path (Join-Path (Get-MenoProfile) "settings.json")
    Invoke-MenoWheel -X $X -Y $Y -Notches $(if ($up -eq "out") { -$Notches } else { $Notches })
}

function Get-MenoQuickAddPoint {
    <#
      .SYNOPSIS
      Where to click one of Quick Add's open icons: on a Mac, the button of
      that name in the row at -Y, wherever it stands - a build whose row has
      an icon more than this one knows is still clicked right - else (X, Y),
      where it was worked out to stand.
    #>
    param([Parameter(Mandatory)] [string] $Item, [Parameter(Mandatory)] [int] $X, [Parameter(Mandatory)] [int] $Y)
    if ($onMac) {
        # (SMILES is "SMILES or name" with a plugin that reads names)
        $like = switch ($Item) { "SMILES" { "SMILES*" } "Marks" { "Marks on the page" } default { $Item } }
        $all = Get-MenoPartsLike Button $like
        $found = @($all | Where-Object { [Math]::Abs($_.CY - $Y) -le 30 })
        if ($found.Count -eq 1) { return [pscustomobject]@{ X = $found[0].CX; Y = $found[0].CY } }
    }
    [pscustomobject]@{ X = $X; Y = $Y }
}

function Invoke-MenoQuickAdd {
    <#
      .SYNOPSIS
      Quick Add at a point of empty space, and one of its icons:
      Invoke-MenoQuickAdd -X 1300 -Y 1300 -Item Chain begins a chain there,
      which the pointer then leads with the button up until a click ends it.

      .DESCRIPTION
      A double-click at the point opens Quick Add, and the icon is clicked
      by its name on a Mac (Get-MenoQuickAddPoint), else where Quick Add is
      seen to stand: its box found in a shot taken as it
      opens (Find-MenoQuickAdd), its icons from its top left (a border of 1
      and padding of 4, icons 36 wide and 2 apart, the Calculations button
      after a rule of 9 - CSS px, twice as many in a shot). Where it stands
      depends on how large it grows (src/ui/features/Workspace/
      quickAddPlace.ts), and so on the plugins added and the procedures
      saved on the computer the run is on - which a scenario cannot know.
      Should the box not be found, the icon is clicked where it would stand
      with -CalcRows rows of steps (and procedures) at most -CalcMost icons
      long - Meno's own, alone, by default - and a warning says so.

      The first row (src/ui/features/Workspace/QuickAdd.tsx ROW): Bond, Chain,
      SMILES, Text, Arrow, Scheme, Marks on the page, Projections,
      Conversation; Scheme, Marks and Projections each open a row below it -
      Scheme's (Plus, Electron-pushing arrow, Arrow between atoms, Catalytic
      cycle, Slide, Print frame), Marks' (the shapes, then Pen), Projections'
      (Chair, Haworth ring, Newman projection). An item of a group's row is
      clicked there, its group opened first. SMILES opens the field below the
      row, which then takes the keys; Shapes (or Marks), the marks' row;
      Calculations, the calculations. tests/hands.tests.ps1 checks these lists
      against QuickAdd.tsx. -Pen is taken and
      ignored: the pen is always among the marks. -PassThru returns where the
      box stands, in shot pixels (Left, Top): a shape is drawn by a press on
      its icon in the row below (Get-MenoShapeIcon) and a drag.
    #>
    param(
        [Parameter(Mandatory)] [int] $X,
        [Parameter(Mandatory)] [int] $Y,
        [Parameter(Mandatory)] [ValidateSet("Bond", "Chain", "SMILES", "Text", "Arrow", "Scheme", "Marks", "Shapes", "Projections", "Conversation", "Plus", "Electron-pushing arrow", "Arrow between atoms", "Catalytic cycle", "Slide", "Print frame", "Column print frame", "Pen", "Chair", "Haworth ring", "Newman projection", "Calculations")] [string] $Item,
        [int] $CalcRows = 1,
        [int] $CalcMost = 4,
        [switch] $Pen,
        [switch] $PassThru
    )
    # (as QuickAdd.tsx's ROW has them, the Calculations button after them; and the rows Scheme, Marks and Projections open)
    $row = @("Bond", "Chain", "SMILES", "Text", "Arrow", "Scheme", "Marks", "Projections", "Conversation")
    $scheme = @("Plus", "Electron-pushing arrow", "Arrow between atoms", "Catalytic cycle", "Slide", "Print frame", "Column print frame")
    $marks = @("Rectangle", "Ellipse", "Line", "Pen")
    $projections = @("Chair", "Haworth ring", "Newman projection")
    $null = $Pen
    Invoke-MenoClick -X $X -Y $Y -Count 2
    Start-Sleep -Milliseconds 350
    $box = Find-MenoQuickAdd -X $X -Y $Y
    if ($box) {
        $left = $box.Left / 2; $top = $box.Top / 2 - 40
    } else {
        Write-Warning "Quick Add was not found as it opened at ($X, $Y): its icon is clicked where it would stand with $CalcRows row(s) of calculations"
        $size = Get-ClientSize
        $cw = $size.Width / 2; $ch = $size.Height / 2 - 40
        $px = $X / 2; $py = $Y / 2 - 40
        # (the row and the Calculations button after a rule, its height with its padding; and its largest, a panel open)
        $w = ($row.Count + 1) * 36 + 8 + 9; $h = 36 + 8
        $mostW = [Math]::Max($w, 84 + $CalcMost * 36 + 8)
        $mostH = [Math]::Max($h + $CalcRows * 36 + 9, $h + 32 + 9)
        $right = ($px + 14 + $mostW -le $cw - 4) -or ($px - 14 - $mostW -lt 4)
        $left = if ($right) { [Math]::Max(4, [Math]::Min($px + 14, $cw - 4 - $mostW)) } else { $px - 14 - $mostW }
        $top = if ($py - 14 - $h -ge 4) { $py - 14 - $h } else { $py + 14 }
        $top = [Math]::Max(4, [Math]::Min($top, $ch - 4 - $mostH))
    }
    $first = if ($Item -eq "Shapes") { "Marks" } elseif ($scheme -contains $Item) { "Scheme" } elseif ($marks -contains $Item) { "Marks" } elseif ($projections -contains $Item) { "Projections" } else { $Item }
    $ix = if ($first -eq "Calculations") { $left + 1 + 4 + $row.Count * 38 + 9 + 18 } else { $left + 1 + 4 + $row.IndexOf($first) * 38 + 18 }
    $iy = $top + 1 + 4 + 18
    $at = Get-MenoQuickAddPoint -Item $first -X ([int](2 * $ix)) -Y ([int](2 * ($iy + 40)))
    Invoke-MenoClick -X $at.X -Y $at.Y
    Start-Sleep -Milliseconds 300
    # (an item of a group's row: clicked in the row its group opened below, 4 + 1 + 4 CSS px under the first)
    $inRow = if ($scheme -contains $Item) { $scheme } elseif ($marks -contains $Item) { $marks } elseif ($projections -contains $Item) { $projections } else { $null }
    if ($inRow) {
        $jx = $left + 1 + 4 + $inRow.IndexOf($Item) * 38 + 18
        $jy = $top + 1 + 4 + 36 + 4 + 1 + 4 + 18
        $at = Get-MenoQuickAddPoint -Item $Item -X ([int](2 * $jx)) -Y ([int](2 * ($jy + 40)))
        Invoke-MenoClick -X $at.X -Y $at.Y
        Start-Sleep -Milliseconds 300
    }
    if ($PassThru) { [pscustomobject]@{ Left = [int](2 * $left); Top = [int](2 * ($top + 40)) } }
}

function Get-MenoShapeIcon {
    <#
      .SYNOPSIS
      Where a shape's icon stands in the row Marks on the page opens below
      Quick Add's (src/ui/features/Workspace/QuickAdd.tsx, SHAPE_KINDS), in shot pixels,
      for Quick Add's box as Invoke-MenoQuickAdd returned it: its row 4 + 1
      + 4 CSS px below the first.
    #>
    param([Parameter(Mandatory)] $Box, [Parameter(Mandatory)] [ValidateSet("Rectangle", "Ellipse", "Line")] [string] $Shape)
    $kinds = @("Rectangle", "Ellipse", "Line")
    [pscustomobject]@{ X = $Box.Left + 2 * (1 + 4 + $kinds.IndexOf($Shape) * 38 + 18); Y = $Box.Top + 2 * (1 + 4 + 36 + 4 + 1 + 4 + 18) }
}

function Find-MenoQuickAdd {
    <#
      .SYNOPSIS
      Where Quick Add stands, just opened at (X, Y): the top left of its box
      in shot pixels, or nothing where it is not to be seen.

      .DESCRIPTION
      The window is shot, and a column of the shot walked a little to the
      right of the point - then to its left, where Quick Add opens to the
      left of it: its box is the pair of hairline edges (App.css
      --color-gh-line) 44 CSS px apart that cross it, the row of icons alone
      as it opens; its left edge is walked to along the row's middle, and
      its right edge looked for as wide as the row away.
    #>
    param([Parameter(Mandatory)] [int] $X, [Parameter(Mandatory)] [int] $Y)
    $png = Join-Path ([System.IO.Path]::GetTempPath()) "meno-quick-add-$PID.png"
    Save-MenoShot -Path $png | Out-Null
    try { $px = Read-ShotPixels -Png $png } finally { Remove-Item $png -ErrorAction SilentlyContinue }
    foreach ($cx in @(($X + 68), ($X - 68))) {
        if ($cx -lt 0 -or $cx -ge $px.Width) { continue }
        $edges = @()
        for ($y = 80; $y -lt $px.Height; $y++) {
            if ((Test-ShotHairline $px $cx $y) -and -not (Test-ShotHairline $px $cx ($y - 1))) { $edges += $y }
        }
        foreach ($top in $edges) {
            if ($null -eq ($edges | Where-Object { [Math]::Abs($_ - $top - 86) -le 6 } | Select-Object -First 1)) { continue }
            $mid = $top + 44
            for ($x = $cx; $x -gt 0; $x--) {
                if (-not (Test-ShotHairline $px $x $mid)) { continue }
                # (as wide as its row as it opens - seven icons and Calculations, with their gaps, some 321 CSS px; up to
                # some 430 for a wider row - or not its left edge: the rule before Calculations, say, walked on past)
                for ($r = $x + 560; $r -le [Math]::Min($x + 860, $px.Width - 1); $r++) {
                    if (Test-ShotHairline $px $r $mid) { return [pscustomobject]@{ Left = $x; Top = $top; Width = $r - $x } }
                }
            }
        }
    }
    return $null
}

function Read-ShotPixels {
    # A shot's pixels, read through a BMP of it - sips's on a Mac, System.Drawing's on Windows: what Test-ShotHairline looks at.
    param([Parameter(Mandatory)] [string] $Png)
    $bmp = [System.IO.Path]::ChangeExtension($Png, ".bmp")
    if (-not $onMac) {
        Add-Type -AssemblyName System.Drawing
        $image = [System.Drawing.Bitmap]::new($Png)
        try { $image.Save($bmp, [System.Drawing.Imaging.ImageFormat]::Bmp) } finally { $image.Dispose() }
    } else {
        & sips -s format bmp $Png --out $bmp *> $null
    }
    try { $b = [System.IO.File]::ReadAllBytes($bmp) } finally { Remove-Item $bmp -ErrorAction SilentlyContinue }
    $w = [BitConverter]::ToInt32($b, 18)
    $h = [BitConverter]::ToInt32($b, 22)
    $bpp = [BitConverter]::ToInt16($b, 28)
    [pscustomobject]@{
        Width = $w; Height = [Math]::Abs($h); Bytes = $b; Offset = [BitConverter]::ToInt32($b, 10)
        Stride = [int]([Math]::Floor(($bpp * $w + 31) / 32) * 4); Step = $bpp / 8; BottomUp = $h -gt 0
    }
}

function Test-ShotDimmed($px) {
    # (a question over the page: its white under App's bg-black/20, some 204 each - looked for near both lower corners of
    # the window, where a fresh page has nothing drawn; the BMP's bytes blue first)
    foreach ($x in @(40, ($px.Width - 40))) {
        $y = $px.Height - 40
        $row = if ($px.BottomUp) { $px.Height - 1 - $y } else { $y }
        $i = $px.Offset + $row * $px.Stride + $x * $px.Step
        foreach ($c in @($px.Bytes[$i], $px.Bytes[$i + 1], $px.Bytes[$i + 2])) { if ($c -lt 180 -or $c -gt 225) { return $false } }
    }
    return $true
}

function Get-MenoCardNo {
    # The "Not now" of a card Meno shows as it first starts - the one in the row of its yes - or nothing. On a Mac.
    $nos = Get-MenoPartsLike Button "Not now"
    if (-not $nos.Count) { return $null }
    foreach ($like in "Set up", "Keep up to date") {
        $yes = Get-MenoPartsLike Button $like
        foreach ($y in $yes) {
            foreach ($n in $nos) { if ([Math]::Abs($n.CY - $y.CY) -le 30) { return $n } }
        }
    }
    return $null
}

function Close-MenoQuestion {
    <#
      .SYNOPSIS
      A question Meno asks as it starts - a card at its corner on a fresh
      profile ("Set up chemistry?", "Keep Meno up to date?"), or one over a
      dimmed page - waited for, however long it takes to come, and answered
      no.

      .DESCRIPTION
      Every quarter second, until `TimeoutSec` has passed: on a Mac, a
      card's two buttons are looked for by name, and its "Not now" pressed;
      else the window is shot, and where the page is seen dimmed under a
      question (Test-ShotDimmed), Escape answers it - "Not now", which
      fetches nothing - wherever its button stands. A fixed wait clicked "Not now" before the question came
      (it comes some 3 s after the start). Whether there was one.
    #>
    param([int] $TimeoutSec = 12)
    $png = Join-Path ([System.IO.Path]::GetTempPath()) "meno-question-$PID.png"
    $until = (Get-Date).AddSeconds($TimeoutSec)
    while ((Get-Date) -lt $until) {
        # (a card dims nothing: told by its buttons)
        $no = if ($onMac) { Get-MenoCardNo }
        if ($no) {
            Invoke-MenoClick -X $no.CX -Y $no.CY
            Start-Sleep -Milliseconds 600
            return $true
        }
        Save-MenoShot -Path $png | Out-Null
        try { $px = Read-ShotPixels -Png $png } finally { Remove-Item $png -ErrorAction SilentlyContinue }
        if (Test-ShotDimmed $px) {
            Send-MenoKey Escape
            Start-Sleep -Milliseconds 600
            return $true
        }
        Start-Sleep -Milliseconds 250
    }
    return $false
}

function Test-ShotHairline($px, [int] $x, [int] $y) {
    # (Meno's hairline grey, App.css --color-gh-line 209, 217, 224 - give or take; the BMP's bytes blue first)
    $row = if ($px.BottomUp) { $px.Height - 1 - $y } else { $y }
    $i = $px.Offset + $row * $px.Stride + $x * $px.Step
    return [Math]::Abs($px.Bytes[$i + 2] - 209) -le 14 -and [Math]::Abs($px.Bytes[$i + 1] - 217) -le 14 -and [Math]::Abs($px.Bytes[$i] - 224) -le 14
}

function Add-MenoSmiles {
    <#
      .SYNOPSIS
      A structure from a SMILES, by Quick Add's SMILES field, centred at a
      point of empty space - the middle of the canvas unless told - and let
      go of (it comes in selected, as a paste does). Meno reads the SMILES
      itself, so the wait is for the drawing to settle.
    #>
    param([Parameter(Mandatory)] [string] $Smiles, [int] $X = 0, [int] $Y = 0, [int] $WaitSec = 8)
    if (-not $X -and -not $Y) {
        $size = Get-ClientSize
        $X = [int]($size.Width / 2); $Y = [int](80 + ($size.Height - 80) / 2)
    }
    Invoke-MenoQuickAdd -X $X -Y $Y -Item SMILES
    Send-MenoText $Smiles -CharMs 10
    Send-MenoKey Enter
    Start-Sleep -Seconds $WaitSec
    Send-MenoKey Escape
}

function Save-MenoFile {
    <#
      .SYNOPSIS
      Save the canvas in front under a path, through Save As
      (Ctrl/Cmd+Shift+S).

      .DESCRIPTION
      Save As asks where whatever the canvas was saved as before, so a
      scenario says where. The dialog is the system's, so the path is typed
      into it - how, is the platform module's business.
    #>
    param([Parameter(Mandatory)] [string] $Path)
    if (Test-Path $Path) { throw "'$Path' is there already: save under a new name, or the system asks whether to replace it" }
    Send-MenoShortcut S -Shift
    Complete-SaveDialog -Path $Path
    Get-MenoWindow -TimeoutSec 10 | Out-Null
    Set-MenoWindow -Width $Width -Height $Height
    Wait-MenoSettled -TimeoutMs 8000 | Out-Null
}

Write-Host "$($folder.TrimEnd('s')) '$Scenario' -> $Out"
try {
    . $scenarioPath
    if ($Tutorial) { Complete-Tutorial }
    Write-Host "done: $($script:ShotFiles.Count) shots in $Out"
} finally {
    # What the run held or wrote of the person's let go and put back - before Meno closes, which may write the clipboard
    # as it goes - each whatever becomes of the one before.
    try { Reset-MenoHands } finally {
        try { Restore-MenoClipboard } finally {
            if (-not $KeepOpen) {
                Close-OwnMeno -Close { param($p) Close-MenoProcess -Process $p }
                # (each copy of a prepared home the run made, taken away with Meno closed)
                if ($Tutorial -or $ReadyHome) { Remove-TutorialHomes }
            }
        }
    }
}
