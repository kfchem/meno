# How do I make a picture of a molecule? A molecule in 3D is already on the page - put there in an unrecorded prelude from a SMILES
# and turned into 3D - and the recorded steps are: chosen, its right-click menu, Render..., the quicker renderer, Render, the
# finished picture standing beside the molecule. No width and no look are set: the card's own stand. A film is made the same way
# from the same card; it is not recorded here. Recorded in a copy of the prepared home, with the plugins' environments set up again
# (New-TutorialHome -Ready -PluginEnvironments; scripts/gui/README.md, The prepared home).

Set-Tutorial -Needs "Blender"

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


function Render-Ended([string[]] $buttons, [string[]] $texts, [double] $since) {
    if ($since -lt 3) { return $false }
    if (@($buttons | Where-Object { $_ -like "Stop rendering*" }).Count) { return $false }
    if (@($texts | Where-Object { $_ -like "Rendering*" }).Count) { return $false }
    return $true
}

Start-Meno -HomeFolder (New-TutorialHome -Ready -PluginEnvironments)
Start-Sleep -Seconds 6
Add-Plugins @("RDKit", "Blender")

# prelude, unrecorded: the molecule put on the page from a SMILES and turned into 3D
Suspend-Steps
# warm-up: the first SMILES makes RDKit set itself up in a copy, and what is typed meanwhile is lost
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

$qx = 860; $qy = 150
Step open-quick-add DoubleClick -At (Point $qx $qy)
Step smiles Click -At (Part Button "SMILES" -Within "Add")
Step type-smiles Type -At (Point $qx $qy) -Text 'CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O'
Send-MenoKey Enter
Start-Sleep -Seconds 4
Step all2d Shortcut -Text "A"
$hit = $false
foreach ($pt in @(@($qx, $qy), @(($qx + 100), $qy), @(($qx + 200), $qy), @($qx, ($qy + 100)), @(($qx + 100), ($qy + 100)), @(($qx + 200), ($qy + 100)), @(($qx + 300), ($qy + 50)))) {
    Step rc2d RightClick -At (Point $pt[0] $pt[1])
    Start-Sleep -Seconds 1
    if (@(Get-MenoPartsLike -Role MenuItem -Like "3D structure*").Count) { $hit = $true; break }
    Send-MenoKey Escape
    Start-Sleep -Milliseconds 500
}
if (-not $hit) { Save-MenoShot -Path (Join-Path $Out "no-3d-menu.png") | Out-Null; throw "no '3D structure' on the menu" }
# (one structure chosen whole: its menu says 3D structure; a selection of several, 3D structures)
Step make3d Click -At (Part MenuItem "3D structure")
Start-Sleep -Seconds 10
Wait-MenoSettled -TimeoutMs 8000 | Out-Null
Stop-IfAsked "after 3D structures"
Start-Sleep -Seconds 5
# the 2D drawing is still chosen: Backspace takes it away and leaves the 3D molecule
Send-MenoKey Backspace
Start-Sleep -Seconds 2
Step empty-prelude Click -At (Point 1900 1450)
Start-Sleep -Seconds 1
Rest-Pointer
Save-MenoShot -Path (Join-Path $Out "prelude-end.png") | Out-Null
Resume-Steps

Step choose Shortcut -Text "A"
Step right-click RightClick -At (Point 820 830)
Step render Click -At (Part MenuItem "Render$($Sign.Ellipsis)")
Start-Sleep -Seconds 2
Rest-Pointer
Step eevee Click -At (Part RadioButton "EEVEE: drawn in real time")
Start-Sleep -Seconds 1
Rest-Pointer
Step render-go Click -At (Part Button "Render")
# no picture while it renders: the next step is taken only when the render has ended
$pressed = Get-Date
$ended = $false
while (-not $ended) {
    Start-Sleep -Seconds 2
    Stop-IfAsked "while it renders"
    $since = ((Get-Date) - $pressed).TotalSeconds
    if ($since -gt 300) { Save-MenoShot -Path (Join-Path $Out "not-ended.png") | Out-Null; throw "the render had not ended 300 s after the press: stopped" }
    $b = @(Get-MenoPartsLike -Role Button -Like "*" | ForEach-Object { $_.Name })
    $t = @(Get-MenoPartsLike -Role StaticText -Like "*" | ForEach-Object { $_.Name })
    $ended = Render-Ended $b $t $since
}
"waited about {0} s" -f [int]((Get-Date) - $pressed).TotalSeconds | Set-Content (Join-Path $Out "waited.txt")
Start-Sleep -Seconds 2
Rest-Pointer
foreach ($r in "StaticText","Group","Button","TextField") { foreach ($p in (Get-MenoPartsLike -Role $r -Like "*")) { if ($p.Name -match '/Users/|/home/|\\Users\\|Saved:|\.png|\.exr|\.blend') { throw "the finished render shows a line of this computer: stopped, no page" } } }
Step let-go Click -At (Point 1900 1450)
Start-Sleep -Seconds 1
Rest-Pointer
