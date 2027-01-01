# How do I run a conformer search on several molecules at once? Two structures put down by SMILES - butane and pentane - chosen
# together and made a set (Use as input); a conformer search wired from the set, Remove duplicates from the search, an energy window from what Remove duplicates kept;
# each card's window typed in its options; Run all; the results in their frames. Recorded in a copy of the prepared home, with
# the plugins' environments set up again (New-TutorialHome -Ready -PluginEnvironments; scripts/gui/README.md, The prepared home).

Set-Tutorial -Needs "RDKit"

function Rest-Pointer {
    # the pointer over empty page, then up on the window's bar, nothing pressed: no tip or hover mark in the next picture
    Move-MenoPointer -X 300 -Y 1450
    Start-Sleep -Milliseconds 200
    Move-MenoPointer -X 1600 -Y 40
    Start-Sleep -Milliseconds 600
}
function Stop-IfAsked([string] $where) {
    # a question about the network is the reader's: never answered here
    $asked = @()
    foreach ($like in "Allow*", "Set up*") { $asked += Get-MenoPartsLike -Role Button -Like $like }
    if (@($asked | Where-Object { $_ }).Count) {
        Save-MenoShot -Path (Join-Path $Out "asked.png") | Out-Null
        throw "Meno asks '$($asked[0].Name)' $where - the reader's to answer. Stopped; nothing pressed."
    }
}
function Add-Plugins([string[]] $names) {
    # a copy holds each plugin but not its environment: Settings, Plugins, its Add sets that up again under the plugin's own purpose,
    # the one the copy carries (-PluginEnvironments); unrecorded, as the page begins where the plugin is added
    Suspend-Steps
    Step settings Click -At (Part Button "Settings")
    Start-Sleep -Seconds 1
    Step plugins Click -At (Part RadioButton "Plugins")
    Start-Sleep -Seconds 2
    foreach ($name in $names) {
        Step "add" Click -At (Part Button "Add" -Row $name -Reveal)
        $until = (Get-Date).AddSeconds(480)
        $added = $false
        while ((Get-Date) -lt $until) {
            Start-Sleep -Seconds 5
            Stop-IfAsked "as $name is added"
            if ((Get-MenoPartsLike -Role Button -Like "Remove").Count) {
                try { if (Find-MenoPart -Role Button -Name "Remove" -Row $name -TimeoutSec 1) { $added = $true; break } } catch { }
            }
        }
        if (-not $added) { Save-MenoShot -Path (Join-Path $Out "not-added.png") | Out-Null; throw "$name not added within eight minutes" }
    }
    $close = Get-MenoPartsLike -Role Button -Like "Close tab" | Sort-Object X | Select-Object -Last 1
    Step close-settings Click -At (Point 910 42)
    Start-Sleep -Seconds 4
    Resume-Steps
}

Start-Meno -HomeFolder (New-TutorialHome -Ready -PluginEnvironments)
Start-Sleep -Seconds 6
Add-Plugins @("RDKit")

# warm-up, unrecorded: the first SMILES makes RDKit set itself up in a copy and what is typed meanwhile is lost
Suspend-Steps
Step warm-open DoubleClick -At (Point 420 300)
Step warm-smiles Click -At (Part Button "SMILES" -Within "Add")
Step warm-type Type -At (Point 420 300) -Text "C"
$until = (Get-Date).AddSeconds(240); $quiet = 0
while ((Get-Date) -lt $until -and $quiet -lt 2) {
    Start-Sleep -Seconds 4
    Stop-IfAsked "while RDKit starts"
    $starting = 0
    foreach ($r in "StaticText", "Group", "Button") { $starting += (Get-MenoPartsLike -Role $r -Like "*Starting RDKit*").Count + (Get-MenoPartsLike -Role $r -Like "Setting up*").Count }
    if ($starting) { $quiet = 0 } else { $quiet++ }
}
Send-MenoKey Enter
Start-Sleep -Seconds 4
Send-MenoKey Enter
Start-Sleep -Seconds 4
Step warm-all Shortcut -Text "A"
Step warm-del Key -Text "Backspace"
Start-Sleep -Seconds 2
Resume-Steps

# the two structures high on the left, one under the other: the set's frame then stands round them there, its port at its right
Step open-quick-add DoubleClick -At (Point 420 300)
Step smiles Click -At (Part Button "SMILES" -Within "Add")
Step type-first Type -At (Point 420 300) -Text "CCCC"
Send-MenoKey Enter
Start-Sleep -Seconds 3
Step open-quick-add-again DoubleClick -At (Point 420 560)
Step smiles-again Click -At (Part Button "SMILES" -Within "Add")
Step type-second Type -At (Point 420 560) -Text "CCCCC"
Send-MenoKey Enter
Start-Sleep -Seconds 3
Step choose-both Shortcut -Text "A"
Step right-click RightClick -At (Point 420 300)
Step use-as-input Click -At (Part MenuItem "Use as input")
Start-Sleep -Seconds 2
Rest-Pointer
# the set's port, on its frame's right edge (read off a shot of this layout)
$portY = 417
Move-MenoPointer -X 635 -Y $portY; Start-Sleep -Milliseconds 300
Step wire-out Drag -At (Point 635 $portY) -Path @(@(800, $portY), @(965, $portY))
Start-Sleep -Seconds 1
Step rdkit-group Click -At (Part Button "RDKit 2")
Start-Sleep -Seconds 1
Step conformers Click -At (Part Button "Conformers $($Sign.Dot) RDKit")
Start-Sleep -Seconds 2
Rest-Pointer
# the new card opens with its options; the search asks for a window of its own (Meno sets none)
Step window Type -At (Point 1090 1101) -Text "3"
Start-Sleep -Seconds 1
Rest-Pointer
Step close-options Key -Text "Escape"
Start-Sleep -Seconds 1
Rest-Pointer
function Open-Meno-Step([string] $name) {
    # the list opens with the last group left open: open Meno's if its steps are not there
    if (-not (Get-MenoPartsLike -Role Button -Like "$name $($Sign.Dot) Meno").Count) {
        $mg = @(Get-MenoPartsLike -Role Button -Like "Meno *")[0]
        Step meno-group Click -At (Point ([int]$mg.X + 20) ([int]$mg.Y + 20))
        Start-Sleep -Seconds 1
    }
}
# the search card's exit port for its conformers, on its right edge (read off a shot of this layout)
$ex = 1380; $ey = 417
Move-MenoPointer -X $ex -Y $ey; Start-Sleep -Milliseconds 300
Step wire-duplicates Drag -At (Point $ex $ey) -Path @(@(1500, 650), @(1500, 800))
Start-Sleep -Seconds 1
Open-Meno-Step "Remove duplicates"
Step duplicates Click -At (Part Button "Remove duplicates $($Sign.Dot) Meno")
Start-Sleep -Seconds 2
Rest-Pointer
# Remove duplicates is to ask for nothing: a card that asks for a value is the reader's to read, not made up here
if ((Get-MenoPartsLike -Role TextField -Like "*").Count) { throw "the Remove duplicates card asks for a value: stopped" }
# the card asks for nothing and has no options to close; its first exit, what it kept (read off a shot of this layout)
$kx = 1760; $ky = 416
Move-MenoPointer -X $kx -Y $ky; Start-Sleep -Milliseconds 300
Step wire-on Drag -At (Point $kx $ky) -Path @(@(1730, 520), @(1700, 640))
Start-Sleep -Seconds 1
Open-Meno-Step "Energy window"
Step energy-window Click -At (Part Button "Energy window $($Sign.Dot) Meno")
Start-Sleep -Seconds 2
Rest-Pointer
# this card opens with its options too and asks for its own window
$wf = @(Get-MenoPartsLike -Role TextField -Like "Within*")[0]
if (-not $wf) { Save-MenoShot -Path (Join-Path $Out "no-within.png") | Out-Null; throw "no Within field" }
Step energy-within Type -At (Point ([int]$wf.X + [int]($wf.Width / 2)) ([int]$wf.Y + [int]($wf.Height / 2))) -Text "3"
Start-Sleep -Seconds 1
Rest-Pointer
Step close-energy-options Key -Text "Escape"
Start-Sleep -Seconds 1
Rest-Pointer
Step run-menu RightClick -At (Point 500 740)
Step run-all Click -At (Part MenuItem "Run all")
# (the cards are drawn on the page, out of Accessibility's sight; while one runs its sign turns, so the run has ended once RDKit has
# started and the window stays still, three looks in a row)
$until = (Get-Date).AddSeconds(900); $still = 0
while ((Get-Date) -lt $until -and $still -lt 3) {
    Start-Sleep -Seconds 3
    Stop-IfAsked "while the steps run"
    $starting = 0
    foreach ($r in "StaticText", "Group", "Button") { $starting += (Get-MenoPartsLike -Role $r -Like "Starting RDKit*").Count + (Get-MenoPartsLike -Role $r -Like "Setting up*").Count }
    if ($starting) { $still = 0 } elseif (Wait-MenoSettled -TimeoutMs 5000 -QuietMs 2000) { $still++ } else { $still = 0 }
}
if ($still -lt 3) { Save-MenoShot -Path (Join-Path $Out "not-ended.png") | Out-Null; throw "the steps had not ended fifteen minutes after Run all" }
Start-Sleep -Seconds 3
Rest-Pointer
Rest-Pointer
Step fit Shortcut -Text "1"
Start-Sleep -Seconds 3
Rest-Pointer
Step let-go Click -At (Point 500 1400)
Start-Sleep -Seconds 1
Rest-Pointer
