# How do I make a picture of a molecule? A molecule in 3D opened from a file - the repository's own sample - chosen, its
# Render card, a look, a small width, the quicker renderer, Render, and the finished picture on the page. A film is made the same way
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

function Dump-Parts([string] $name) {
    foreach ($r in "Group","Button","StaticText","TextField","RadioButton","MenuItem","CheckBox","PopUpButton","ComboBox") { foreach ($p in (Get-MenoPartsLike -Role $r -Like "*")) { "{0}`t{1}`t{2},{3} {4}x{5}" -f $r,$p.Name,$p.X,$p.Y,$p.Width,$p.Height | Add-Content -Path (Join-Path $Out $name) } }
}
function First-Like([string[]] $roles, [string] $like) {
    foreach ($r in $roles) { $p = @(Get-MenoPartsLike -Role $r -Like $like)[0]; if ($p) { return $p } }
    return $null
}
function Centre($p) { Point ([int]$p.X + [int]($p.Width / 2)) ([int]$p.Y + [int]($p.Height / 2)) }

Start-Meno -HomeFolder (New-TutorialHome -Ready -PluginEnvironments)
Start-Sleep -Seconds 6
Add-Plugins @("Blender")

$sample = Join-Path $PSScriptRoot "../../../src/samples/cholesterol.xyz"
Step open Shortcut -Text "O"
Complete-FileDialog -Path (Resolve-Path $sample).Path
Start-Sleep -Seconds 5
Rest-Pointer
Step choose Shortcut -Text "A"
Step right-click RightClick -At (Point 1110 864)
Step render Click -At (Part MenuItem "Render…")
Start-Sleep -Seconds 2
Rest-Pointer
Start-Sleep -Seconds 1
Rest-Pointer
Dump-Parts "card-picture.txt"
Save-MenoShot -Path (Join-Path $Out "card-picture.png") | Out-Null
$look = First-Like @("PopUpButton","ComboBox","Button") "Look*"
$lookAt = if ($look) { Centre $look } else { Point 1050 376 }
Step look-select Click -At $lookAt
Start-Sleep -Seconds 1
Dump-Parts "look-list.txt"
$opt = First-Like @("MenuItem","Option","StaticText","Button") "Lacquered*"
$optAt = if ($opt) { Centre $opt } else { Point 1176 521 }
Step look Click -At $optAt
Start-Sleep -Seconds 1
Rest-Pointer
Step eevee Click -At (Part RadioButton "EEVEE: drawn in real time")
Start-Sleep -Seconds 1
Rest-Pointer
Dump-Parts "card-before-render.txt"
Save-MenoShot -Path (Join-Path $Out "card-before-render.png") | Out-Null
Step render-go Click -At (Part Button "Render")
# no picture while it renders: the next step is taken only when the render has ended
function Render-Ended([string[]] $buttons, [string[]] $texts, [double] $since) {
    if ($since -lt 3) { return $false }
    if (@($buttons | Where-Object { $_ -like "Stop rendering*" }).Count) { return $false }
    if (@($texts | Where-Object { $_ -like "Rendering*" }).Count) { return $false }
    return $true
}
$pressed = Get-Date
$ended = $false
while (-not $ended) {
    Start-Sleep -Seconds 2
    Stop-IfAsked "while it renders"
    $since = ((Get-Date) - $pressed).TotalSeconds
    if ($since -gt 300) { throw "the render had not ended 300 s after the press: stopped" }
    $b = @(Get-MenoPartsLike -Role Button -Like "*" | ForEach-Object { $_.Name })
    $t = @(Get-MenoPartsLike -Role StaticText -Like "*" | ForEach-Object { $_.Name })
    $ended = Render-Ended $b $t $since
}
"waited about {0} s" -f [int]((Get-Date) - $pressed).TotalSeconds | Set-Content (Join-Path $Out "waited.txt")
Start-Sleep -Seconds 2
Rest-Pointer
Dump-Parts "after-render.txt"
foreach ($r in "StaticText","Group","Button","TextField") { foreach ($p in (Get-MenoPartsLike -Role $r -Like "*")) { if ($p.Name -match '/Users/|/home/|\\Users\\|Saved:|\.png|\.exr|\.blend') { throw "the finished render shows a line of this computer: stopped, no page" } } }
Step let-go Click -At (Point 300 1400)
Start-Sleep -Seconds 1
Rest-Pointer
