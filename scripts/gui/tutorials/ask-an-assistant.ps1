# How do I ask an assistant about a molecule? A molecule is put down near the top of the page from a SMILES, a conversation is put down
# under it, the molecule is held and moved into the conversation's frame, a question is typed into the card's field, and the reply stands
# on the card. Where Meno asks, the first time, whether the conversation may be sent, that question is a step with its picture, and it is
# not answered here: the script waits with no input of any kind until a person at the computer has answered it.
#
# It cannot be recorded now, and stops before Meno is started. A conversation needs a key that is kept in the system's keychain, and the
# keychain is reached only from the account's own home - while a run's Meno is started in a home of its own, never the person's
# (MenoOwn.psm1). What follows the stop is the page's steps, for when a run's Meno can be given a key of its own. The script never opens
# Settings, never touches the key, and never presses the question's Allow.
#
# MENO_ASK_FINAL=1 asks for the run whose page is kept: it stops, with nothing completed, if the question does not come. Without it the
# question may be absent (a yes given earlier is remembered) and the page then has one step fewer.

Set-Tutorial -Needs "RDKit", "Claude"
throw ("this page needs the key kept in the account's keychain, which only a Meno in the account's own home reaches, " +
    "and a run never uses the person's own home. Nothing was started.")

$QuestionMarker = $env:MENO_ASK_QUESTION_MARKER
$Final = ($env:MENO_ASK_FINAL -eq "1")

function PartsOf([string] $role, [string] $like) {
    $r = Get-MenoPartsLike -Role $role -Like $like
    return $r
}
function Rest-Pointer {
    # the pointer over empty page, then up on the window's bar, nothing pressed: no tip or hover mark in the next picture
    Move-MenoPointer -X 300 -Y 1450
    Start-Sleep -Milliseconds 200
    Move-MenoPointer -X 1600 -Y 40
    Start-Sleep -Milliseconds 600
}
function Test-Question { return (@(PartsOf Button "Allow*" | Where-Object { $_ }).Count -gt 0) }
function Test-Busy {
    if (@(PartsOf Button "Stop*" | Where-Object { $_ }).Count) { return $true }
    foreach ($like in "Talking*", "Working*") { foreach ($role in "StaticText", "TextField", "TextArea", "Group") { if (@(PartsOf $role $like | Where-Object { $_ }).Count) { return $true } } }
    return $false
}
function Test-Replied {
    # the card has the reply when a quiet line says what the assistant looked at and nothing is busy any more
    return ((@(PartsOf Button "Listed what lies in the frame*" | Where-Object { $_ }).Count -gt 0) -and -not (Test-Busy))
}

function Get-DarkBox {
    # where the dark marks of a drawing stand in the frame's part to the left of the card, read off a shot (shot pixels)
    $png = Join-Path $Out "guard.png"
    $bmp = Join-Path $Out "guard.bmp"
    Save-MenoShot -Path $png | Out-Null
    & /usr/bin/sips -s format bmp $png --out $bmp | Out-Null
    $b = [System.IO.File]::ReadAllBytes($bmp)
    $off = [BitConverter]::ToInt32($b, 10); $w = [BitConverter]::ToInt32($b, 18); $h = [BitConverter]::ToInt32($b, 22); $bpp = [BitConverter]::ToInt16($b, 28)
    $bytes = [int]($bpp / 8); $stride = [int]([math]::Floor(($bpp * $w + 31) / 32) * 4); $bottomUp = $h -gt 0; $h = [math]::Abs($h)
    $xmin = 99999; $xmax = -1; $ymin = 99999; $ymax = -1; $count = 0
    for ($y = 440; $y -lt [math]::Min(1200, $h); $y += 2) {
        $row = if ($bottomUp) { $h - 1 - $y } else { $y }
        for ($x = 100; $x -lt [math]::Min(1440, $w); $x += 2) {
            $i = $off + $row * $stride + $x * $bytes
            if ($b[$i] -lt 90 -and $b[$i + 1] -lt 90 -and $b[$i + 2] -lt 90) {
                $count++
                if ($x -lt $xmin) { $xmin = $x }; if ($x -gt $xmax) { $xmax = $x }; if ($y -lt $ymin) { $ymin = $y }; if ($y -gt $ymax) { $ymax = $y }
            }
        }
    }
    return [pscustomobject]@{ Count = $count; XMin = $xmin; XMax = $xmax; YMin = $ymin; YMax = $ymax }
}

Start-Meno
Start-Sleep -Seconds 12
# Meno is online here: its notices at the foot of the window come at the start and go by themselves; the first step waits for them
$prev = ""; $quiet = 0
for ($i = 0; $i -lt 20 -and $quiet -lt 2; $i++) {
    $names = @()
    foreach ($role in "Group", "StaticText", "Button") { foreach ($p in @(PartsOf $role "*" | Where-Object { $_ })) { $names += $p.Name } }
    $cur = $names -join "|"
    if ($cur -eq $prev -and -not ($cur -like "*Open the network record*")) { $quiet++ } else { $quiet = 0 }
    $prev = $cur
    Start-Sleep -Seconds 3
}
if (Test-Question) { throw "Meno asks '$((PartsOf Button 'Allow*')[0].Name)' before the first step: the reader's to answer. Stopped; nothing pressed." }
Rest-Pointer

# the molecule, near the top and left of the middle
Step open-quick-add DoubleClick -At (Point 800 300)
Step type-smiles Type -Text "NCC(=O)O"
Start-Sleep -Seconds 1
Step put-down Key -Text "Enter"
Start-Sleep -Seconds 5
Wait-MenoSettled -TimeoutMs 8000 | Out-Null
Rest-Pointer

# the conversation, under it: the frame, and the card against its right edge (the column stays shut: it is opened there on purpose)
Step open-quick-add-again DoubleClick -At (Point 786 522)
Step conversation Click -At (Part Button "Conversation")
Start-Sleep -Seconds 4
Wait-MenoSettled -TimeoutMs 8000 | Out-Null
Rest-Pointer

# the molecule moved into the frame, to the left of the card: one gesture - press and hold on a bond until the whole structure is
# chosen, and without letting go drag it in. The step's own verb moves at once, so the step is recorded undone and the move is made
# here with the same input, holding 600 ms first. The shot is the window before it, the structure not chosen.
$bond = Point 768 332
$inside = @(504, 828)
Step move-in Drag -At $bond -Path @(, $inside) -NotDone
Invoke-MenoDrag -FromX $bond.X -FromY $bond.Y -ToX $inside[0] -ToY $inside[1] -PressMs 600 -Steps 25
Start-Sleep -Seconds 2
Wait-MenoSettled -TimeoutMs 8000 | Out-Null
Rest-Pointer
# the guard: nothing is typed, and nothing can be sent, unless the structure now stands whole inside the frame, left of the card
$box = Get-DarkBox
Write-Host ("  the structure's box after the move: {0}" -f ($box | ConvertTo-Json -Compress))
if (-not ($box.Count -gt 150 -and $box.XMin -ge 130 -and $box.XMax -le 880 -and $box.YMin -ge 480 -and $box.YMax -le 1180)) {
    Save-MenoShot -Path (Join-Path $Out "not-inside.png") | Out-Null
    "stopped before anything was typed: the structure was not whole inside the frame after the move ($($box | ConvertTo-Json -Compress))" | Set-Content (Join-Path $Out "stopped.txt")
    throw "the structure is not whole inside the frame, left of the card: stopped before anything was typed"
}

# the question typed into the card's field and asked
Step field Click -At (Point 1100 1168)
Start-Sleep -Seconds 1
Step type-question Type -Text "Which functional groups does this molecule have? Answer in one short line."
Start-Sleep -Seconds 1
Rest-Pointer
Step ask Key -Text "Enter"

# the first-time question, if it comes: a step, never answered here
$asked = $false
$until = (Get-Date).AddSeconds(25)
while ((Get-Date) -lt $until -and -not $asked) {
    if (Test-Question) { $asked = $true; break }
    if (Test-Replied) { break }
    Start-Sleep -Milliseconds 700
}
if ($asked) {
    Start-Sleep -Seconds 1
    Step allow Click -At (Part Button "Allow") -NotDone
    $words = @()
    foreach ($r in "StaticText", "Group", "Button") { foreach ($p in @(PartsOf $r "*" | Where-Object { $_ })) { $words += $p.Name } }
    if ($QuestionMarker) { ($words | Where-Object { $_ } | Select-Object -Unique) -join "`n" | Set-Content $QuestionMarker }
    Write-Host "  the question came: waiting, with no input, for a person to answer it"
    $waitUntil = (Get-Date).AddMinutes(20)
    while ((Get-Date) -lt $waitUntil -and (Test-Question)) { Start-Sleep -Seconds 2 }
    if (Test-Question) { Save-MenoShot -Path (Join-Path $Out "still-asked.png") | Out-Null; throw "the question was not answered within twenty minutes: stopped, nothing pressed" }
    Write-Host "  the question was answered"
} else {
    Write-Host "  no question: the yes given earlier is remembered"
    if ($Final) { Save-MenoShot -Path (Join-Path $Out "no-question.png") | Out-Null; throw "the question did not come in the run asked to show it: stopped, nothing completed" }
}

# the reply: nothing is done until it has stood on the card
$sent = Get-Date
$ended = $false
while (-not $ended) {
    Start-Sleep -Seconds 2
    $since = ((Get-Date) - $sent).TotalSeconds
    if ($since -gt 240) { Save-MenoShot -Path (Join-Path $Out "not-ended.png") | Out-Null; throw "the reply had not ended 240 s after the question: stopped" }
    if ($since -ge 3 -and (Test-Replied)) { $ended = $true }
}
"waited about {0} s" -f [int]((Get-Date) - $sent).TotalSeconds | Set-Content (Join-Path $Out "waited.txt")
Start-Sleep -Seconds 3
Rest-Pointer
# nothing of this computer may stand in a picture
foreach ($r in "StaticText", "Group", "Button", "TextField", "TextArea") { foreach ($p in @(PartsOf $r "*" | Where-Object { $_ })) { if ($p.Name -match '/Users/|/home/|\\Users\\|\.json|keychain') { throw "the window shows a line of this computer: stopped, no page" } } }
Step let-go Click -At (Point 300 1450)
Start-Sleep -Seconds 1
Rest-Pointer
