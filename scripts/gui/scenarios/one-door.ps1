# One drawing on every path (docs/LAYOUT-2D.md, *One door*): a structure
# placed by Quick Add's SMILES field is drawn as the Clean-up key draws it,
# so the key moves nothing of it.
#
# - Aconitine typed without its stereo marks, paclitaxel and lactose, each
#   placed by Quick Add's SMILES field in empty space of its own, the page
#   zoomed out first so that all three fit.
# - The page saved; the key pressed, Ctrl/Cmd+Shift+K with nothing selected
#   and the pointer on nothing (everything drawn); saved again; the key
#   pressed a second time; saved a third time.
# - The saved pages compared structure by structure, as the one door's gate
#   compares two drawings (src/ui/features/Workspace/chem/testdata/
#   oneDrawing.ts, `apart`): on the atoms both hold by id - a label, a group
#   written by name, and the atoms it hides are not compared - after the one
#   translation that brings their middles together, no atom more than a
#   millionth of a bond from where it was; every wedge and hashes on the same
#   bond from the same end; every atom at the same depth (a sugar drawn as a
#   chair is so in both); the same H drawn as an atom at every centre.
#   Placed against after the key, and after the key against after the second
#   press. One line for each structure and each comparison, in one-door.txt
#   beside the shots; the run fails where any differs.
#
# Nothing here asks the network: a typed SMILES is read by the plugin that
# reads SMILES, set up on first use.

$OneDoorBond = 1.8                       # a bond, in the page's own units (lib/chem/acs NOMINAL_BOND_LENGTH)
$OneDoorNoMove = 1e-6                    # the largest move, in bonds, that counts as none
$OneDoorPlain = @("C", "H", "N", "O")    # the elements of these three structures: any other symbol is a label
$OneDoorNames = @("aconitine, no stereo marks", "paclitaxel", "lactose")

function ConvertTo-OneDoorTable($Value) {
    # (what was read from JSON with its objects as tables, in which a key not there reads as nothing)
    if ($Value -is [System.Management.Automation.PSCustomObject]) {
        $table = @{}
        foreach ($p in $Value.PSObject.Properties) { $table[$p.Name] = ConvertTo-OneDoorTable $p.Value }
        return $table
    }
    if ($Value -is [array]) { return , @($Value | ForEach-Object { ConvertTo-OneDoorTable $_ }) }
    return $Value
}

function Read-OneDoorPage([string] $Path) {
    # (the page's workspace.json out of the saved .meno, a zip: waited for, at most 20 s, as the save writes it)
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $deadline = (Get-Date).AddSeconds(20)
    while ($true) {
        try {
            $zip = [System.IO.Compression.ZipFile]::OpenRead($Path)
            try {
                $reader = [System.IO.StreamReader]::new($zip.GetEntry("workspace.json").Open())
                try { return ConvertTo-OneDoorTable ($reader.ReadToEnd() | ConvertFrom-Json) } finally { $reader.Dispose() }
            } finally { $zip.Dispose() }
        } catch {
            if ((Get-Date) -gt $deadline) { throw "'$Path' was not saved in 20 s: $_" }
            Start-Sleep -Milliseconds 300
        }
    }
}

function Get-OneDoorStructures($Page) {
    # (the atoms bonded together, each structure in the order it was placed - by its lowest id)
    $up = @{}
    foreach ($x in $Page.atoms) { $up[[int]$x.id] = [int]$x.id }
    $top = { param($i) while ($up[$i] -ne $i) { $i = $up[$i] }; $i }
    foreach ($o in $Page.bonds) {
        $p = & $top ([int]$o.a); $q = & $top ([int]$o.b)
        if ($p -ne $q) { $up[[Math]::Max($p, $q)] = [Math]::Min($p, $q) }
    }
    $groups = @{}
    foreach ($id in $up.Keys) {
        $t = & $top $id
        if (-not $groups.ContainsKey($t)) { $groups[$t] = [System.Collections.Generic.List[int]]::new() }
        $groups[$t].Add($id)
    }
    $groups.Keys | Sort-Object | ForEach-Object { , $groups[$_].ToArray() } | Where-Object { $_.Count -gt 1 }
}

function Compare-OneDoor($A, $B, [int[]] $Ids) {
    $inA = @{}; foreach ($x in $A.atoms) { if ($x.el -in $OneDoorPlain) { $inA[[int]$x.id] = $x } }
    $inB = @{}; foreach ($x in $B.atoms) { if ($x.el -in $OneDoorPlain) { $inB[[int]$x.id] = $x } }
    $shared = @($Ids | Where-Object { $inA.ContainsKey($_) -and $inA[$_].el -ne "H" -and $inB.ContainsKey($_) -and $inB[$_].el -eq $inA[$_].el })
    $marks = [System.Collections.Generic.List[string]]::new()
    foreach ($x in @($A.atoms) + @($B.atoms)) { if ($x.id -in $shared -and $x.ContainsKey("magnified")) { $marks.Add("atom $($x.id) shown magnified") } }
    $n = [Math]::Max($shared.Count, 1)
    $tx = (($shared | ForEach-Object { $inB[$_].x - $inA[$_].x }) | Measure-Object -Sum).Sum / $n
    $ty = (($shared | ForEach-Object { $inB[$_].y - $inA[$_].y }) | Measure-Object -Sum).Sum / $n
    $move = 0.0; $worst = $null
    foreach ($id in $shared) {
        $p = $inA[$id]; $q = $inB[$id]
        $d = [Math]::Sqrt([Math]::Pow($q.x - $p.x - $tx, 2) + [Math]::Pow($q.y - $p.y - $ty, 2)) / $OneDoorBond
        if ($d -gt $move) { $move = $d; $worst = $id }
        $zp = $p["z"]; $zq = $q["z"]
        if (($null -eq $zp) -ne ($null -eq $zq) -or ($null -ne $zp -and [Math]::Abs($zp - $zq) / $OneDoorBond -gt $OneDoorNoMove)) { $marks.Add("depth at $id") }
    }
    $set = [System.Collections.Generic.HashSet[int]]::new([int[]]$shared)
    $key = { param($p, $q) if ($p -lt $q) { "$p-$q" } else { "$q-$p" } }
    $drawnAs = {
        param($o)
        $s = $o["stereo"]
        if ($s -eq "up" -or $s -eq "down") { "$s from $(if ($null -ne $o['narrow']) { $o['narrow'] } else { $o.a })" }
        elseif ($s -eq "wavy" -or $s -eq "either") { $s } else { "" }
    }
    $bondsOf = { param($m) $h = @{}; foreach ($o in $m.bonds) { if ($set.Contains([int]$o.a) -and $set.Contains([int]$o.b)) { $h[(& $key ([int]$o.a) ([int]$o.b))] = $o } }; $h }
    $bA = & $bondsOf $A; $bB = & $bondsOf $B
    foreach ($k in $bA.Keys) {
        if (-not $bB.ContainsKey($k)) { $marks.Add("bond $k gone"); continue }
        $was = & $drawnAs $bA[$k]; $now = & $drawnAs $bB[$k]
        if ($was -ne $now) { $marks.Add("bond ${k}: $(if ($was) { $was } else { 'plain' }) -> $(if ($now) { $now } else { 'plain' })") }
    }
    # (an H drawn as an atom, by the centre it is on)
    $hsAt = {
        param($m, $at)
        $h = @{}
        foreach ($o in $m.bonds) {
            $p = $at[[int]$o.a]; $q = $at[[int]$o.b]
            if ($p -and $p.el -eq "H" -and $set.Contains([int]$o.b)) { $h[[int]$o.b] = 1 + [int]$h[[int]$o.b] }
            if ($q -and $q.el -eq "H" -and $set.Contains([int]$o.a)) { $h[[int]$o.a] = 1 + [int]$h[[int]$o.a] }
        }
        $h
    }
    $hA = & $hsAt $A $inA; $hB = & $hsAt $B $inB
    foreach ($id in $shared) { if ([int]$hA[$id] -ne [int]$hB[$id]) { $marks.Add("H at ${id}: $([int]$hA[$id]) -> $([int]$hB[$id])") } }
    [pscustomobject]@{ Shared = $shared.Count; Move = $move; Worst = $worst; Marks = $marks.ToArray() }
}

Start-Meno
Wait-MenoSettled | Out-Null
$oneDoorSize = Get-ClientSize
$oneDoorW = $oneDoorSize.Width; $oneDoorH = $oneDoorSize.Height
Invoke-MenoZoom -X ([int]($oneDoorW / 2)) -Y ([int]($oneDoorH / 2)) -Notches -4
Wait-MenoSettled | Out-Null

Add-MenoSmiles "CCN1C[C]2([CH](C[CH]([C]34[CH]2[CH]([CH]([CH]31)[C]5([CH]6[CH]4C[C]([CH]6OC(=O)C7=CC=CC=C7)([CH]([CH]5O)OC)O)OC(=O)C)OC)OC)O)COC" -X ([int]($oneDoorW * 0.25)) -Y ([int]($oneDoorH * 0.32)) -WaitSec 20
Wait-MenoSettled -TimeoutMs 8000 | Out-Null
Save-Step "aconitine-placed"
Add-MenoSmiles "CC1=C2[C@H](C(=O)[C@@]3([C@H](C[C@@H]4[C@]([C@H]3[C@@H]([C@@](C2(C)C)(C[C@@H]1OC(=O)[C@@H]([C@H](C5=CC=CC=C5)NC(=O)C6=CC=CC=C6)O)O)OC(=O)C7=CC=CC=C7)(CO4)OC(=O)C)O)C)OC(=O)C" -X ([int]($oneDoorW * 0.68)) -Y ([int]($oneDoorH * 0.36)) -WaitSec 20
Wait-MenoSettled -TimeoutMs 8000 | Out-Null
Save-Step "paclitaxel-placed"
Add-MenoSmiles "C([C@@H]1[C@@H]([C@@H]([C@H]([C@@H](O1)O[C@@H]2[C@H](O[C@H]([C@@H]([C@H]2O)O)O)CO)O)O)O)O" -X ([int]($oneDoorW * 0.35)) -Y ([int]($oneDoorH * 0.78)) -WaitSec 15
Wait-MenoSettled -TimeoutMs 8000 | Out-Null
Save-Step "lactose-placed"

$oneDoorPlacedAt = Join-Path $Out "placed.meno"
Save-MenoFile -Path $oneDoorPlacedAt
Save-Step "saved"

Move-MenoPointer -X ([int]($oneDoorW * 0.9)) -Y ([int]($oneDoorH * 0.15))   # on nothing: the key cleans up everything
Send-MenoShortcut K -Shift
Start-Sleep -Seconds 10
Wait-MenoSettled -TimeoutMs 15000 -QuietMs 800 | Out-Null
Save-Step "key"
$oneDoorKeyedAt = Join-Path $Out "key.meno"
Save-MenoFile -Path $oneDoorKeyedAt

Move-MenoPointer -X ([int]($oneDoorW * 0.9)) -Y ([int]($oneDoorH * 0.15))
Send-MenoShortcut K -Shift
Start-Sleep -Seconds 10
Wait-MenoSettled -TimeoutMs 15000 -QuietMs 800 | Out-Null
Save-Step "key-again"
$oneDoorAgainAt = Join-Path $Out "key-again.meno"
Save-MenoFile -Path $oneDoorAgainAt

$oneDoorPlaced = Read-OneDoorPage $oneDoorPlacedAt
$oneDoorKeyed = Read-OneDoorPage $oneDoorKeyedAt
$oneDoorAgain = Read-OneDoorPage $oneDoorAgainAt
$oneDoorStructures = @(Get-OneDoorStructures $oneDoorPlaced)
if ($oneDoorStructures.Count -ne 3) { throw "three structures placed, but the saved page holds $($oneDoorStructures.Count)" }
$oneDoorLines = [System.Collections.Generic.List[string]]::new()
$oneDoorDiffer = 0
for ($oneDoorI = 0; $oneDoorI -lt 3; $oneDoorI++) {
    foreach ($oneDoorPair in @(@("placed", "key", $oneDoorPlaced, $oneDoorKeyed), @("key", "key again", $oneDoorKeyed, $oneDoorAgain))) {
        $oneDoorD = Compare-OneDoor $oneDoorPair[2] $oneDoorPair[3] $oneDoorStructures[$oneDoorI]
        $oneDoorSame = $oneDoorD.Move -le $OneDoorNoMove -and $oneDoorD.Marks.Count -eq 0
        if (-not $oneDoorSame) { $oneDoorDiffer++ }
        $oneDoorLines.Add(("{0}: {1} -> {2}: {3}, {4} atoms compared, largest move {5:g3} bond{6}{7}" -f $OneDoorNames[$oneDoorI], $oneDoorPair[0], $oneDoorPair[1], $(if ($oneDoorSame) { "same" } else { "DIFFERS" }), $oneDoorD.Shared, $oneDoorD.Move, $(if ($null -ne $oneDoorD.Worst -and -not $oneDoorSame) { " (atom $($oneDoorD.Worst))" } else { "" }), $(if ($oneDoorD.Marks.Count) { "; " + ($oneDoorD.Marks[0..([Math]::Min(5, $oneDoorD.Marks.Count) - 1)] -join ", ") } else { "" })))
    }
}
[System.IO.File]::WriteAllLines((Join-Path $Out "one-door.txt"), $oneDoorLines)
$oneDoorLines | ForEach-Object { Write-Host $_ }
if ($oneDoorDiffer) { throw "$oneDoorDiffer of 6 comparisons differ" }
