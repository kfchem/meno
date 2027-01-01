# What a run may touch: the one Meno it started itself, in a home of its own
# - on either desktop, with no desktop in here (tests/own.tests.ps1 has
# stand-ins for the processes and the windows).
#
# The process: a run closes, reads and drives only the process it started,
# told by its id and when it started - an id is given again once its process
# is gone. A Meno a person has open is never closed, counted or driven. On
# Windows Meno runs once in a session: a second one hands what it was
# started with to the first and goes (src-tauri/src/lib.rs, the single
# instance), so there a run beside an open Meno would drive that one; it
# says so and ends, with nothing started.
#
# The home: each run's Meno finds its folders - settings, workspaces kept,
# plugins, logs - in a folder of the run's, never the person's: asked of
# the system before the start (Assert-HomeTaken), and looked for in it once
# Meno runs (Assert-HomeUsed).
#
# The system's file dialog: typed into only where the dialog is the started
# process's.

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# --- the process ---------------------------------------------------------------

$script:Own = $null

function Set-OwnMeno {
    # The process this run started: the only one it may drive or close.
    param([Parameter(Mandatory)] $Process)
    $script:Own = [pscustomobject]@{ Id = [int]$Process.Id; Started = $Process.StartTime }
}

function Get-OwnMeno {
    <#
      .SYNOPSIS
      The Meno this run started, while it runs, or nothing: -Find gives the
      process of an id. One of the same id that started at another time is
      another process, and is none of the run's.
    #>
    param([scriptblock] $Find = { param($id) Get-Process -Id $id -ErrorAction SilentlyContinue })
    if (-not $script:Own) { return $null }
    $p = & $Find $script:Own.Id
    if (-not $p -or $p.HasExited) { return $null }
    if ([Math]::Abs(($p.StartTime - $script:Own.Started).TotalSeconds) -gt 2) { return $null }
    return $p
}

function Get-OwnMenoId {
    # The started process's id, for what is held against it (a window's, a dialog's): 0 before one is started.
    if ($script:Own) { return $script:Own.Id }
    return 0
}

function Close-OwnMeno {
    # The started process closed (-Close, given it), where it still runs; nothing else ever is.
    param([Parameter(Mandatory)] [scriptblock] $Close, [scriptblock] $Find)
    $p = if ($Find) { Get-OwnMeno -Find $Find } else { Get-OwnMeno }
    if ($p) { & $Close $p }
}

function Assert-NoOtherMeno {
    # On Windows, before a start: any Meno open in this session, the run's own aside, ends the run here (above).
    param([AllowEmptyCollection()] [AllowNull()] [object[]] $Open = @())
    $others = @($Open | Where-Object { $_ -and $_.Id -ne (Get-OwnMenoId) })
    if (-not $others.Count) { return }
    throw ("a Meno is open here already (pid $(($others | ForEach-Object { $_.Id }) -join ', ')), and on Windows only one runs at a time: " +
        "the test app would hand over to it, and this run would drive it. It was left as it is, and nothing was started. " +
        "Close it yourself and run again, or run in a session where none is open.")
}

function Wait-StartedMeno {
    <#
      .SYNOPSIS
      The process a start through the system made, which gives no id back:
      the one Meno whose own surroundings name the run's home (-Read gives
      each Meno running, its Home as it was started with, or "" where that
      cannot be read) - never one taken for it because it is new.
    #>
    param([Parameter(Mandatory)] [scriptblock] $Read, [Parameter(Mandatory)] [string] $HomeFolder, [double] $TimeoutSec = 20, [int] $StepMs = 200)
    $until = [DateTime]::UtcNow.AddSeconds($TimeoutSec)
    while ($true) {
        $mine = @(& $Read | Where-Object { $_ -and $_.Home -and $_.Home -ceq $HomeFolder })
        if ($mine.Count -eq 1) { return $mine[0] }
        if ($mine.Count -gt 1) { throw "more than one Meno runs in this run's home (pid $(($mine | ForEach-Object { $_.Id }) -join ', ')): which is the one started cannot be told, and none was touched" }
        if ([DateTime]::UtcNow -ge $until) { throw "the Meno started was not seen running in $TimeoutSec s (no Meno whose home is '$HomeFolder'): none was touched" }
        Start-Sleep -Milliseconds $StepMs
    }
}

# --- the home ------------------------------------------------------------------

function Assert-NotAccountHome {
    # Stop where a run was given the person's own home (-Account), or a folder that holds it, to start Meno in.
    param([Parameter(Mandatory)] [string] $HomeFolder, [string] $Account = [Environment]::GetFolderPath("UserProfile"))
    $sep = [System.IO.Path]::DirectorySeparatorChar
    $given = [System.IO.Path]::GetFullPath($HomeFolder).TrimEnd($sep) + $sep
    $own = [System.IO.Path]::GetFullPath($Account).TrimEnd($sep) + $sep
    if ($own.StartsWith($given, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "'$HomeFolder' is this account's own home, or holds it: a run's Meno is started in a home of its own, never the person's. Nothing was started."
    }
}

function Assert-HomeTaken {
    <#
      .SYNOPSIS
      Stop unless the system itself puts the folders for applications' data
      (-Roaming, -Local: as a program started in the run's home is told
      them) inside the run's home: where it does not, Meno would read and
      write the person's.
    #>
    param([Parameter(Mandatory)] [string] $HomeFolder, [AllowEmptyString()] [AllowNull()] [string] $Roaming, [AllowEmptyString()] [AllowNull()] [string] $Local)
    $sep = [System.IO.Path]::DirectorySeparatorChar
    $in = [System.IO.Path]::GetFullPath($HomeFolder).TrimEnd($sep) + $sep
    foreach ($f in @(@("applications' data", $Roaming), @("applications' local data", $Local))) {
        if ($f[1] -and [System.IO.Path]::GetFullPath($f[1]).StartsWith($in, [System.StringComparison]::OrdinalIgnoreCase)) { continue }
        $said = if ($f[1]) { "'$($f[1])'" } else { "nowhere" }
        throw ("this computer does not give a program started in a home of its own ('$HomeFolder') its folders there: $($f[0]) is $said. " +
            "Meno would use the person's own settings and workspaces, so it was not started.")
    }
}

function Test-InHome([string] $HomeFolder, [string] $Place) {
    # Whether a place is there in a home: its parts apart by /, * a folder of any name. (Walked by hand: a home's own name may hold what a wildcard is made of.)
    $at = @($HomeFolder)
    foreach ($part in $Place -split "/") {
        $at = @(foreach ($d in $at) {
            # (a folder may go while it is looked in)
            if ($part -eq "*") { try { [System.IO.Directory]::GetDirectories($d) } catch { } } else { [System.IO.Path]::Combine($d, $part) }
        })
        $at = @($at | Where-Object { [System.IO.Directory]::Exists($_) -or [System.IO.File]::Exists($_) })
    }
    return $at.Count -gt 0
}

function Assert-HomeUsed {
    <#
      .SYNOPSIS
      Stop unless the started Meno made in the run's home what every start
      makes. -Signs: each a name and the places it may be at in the home, *
      for a folder of any name, the first one there being enough; each is
      waited for up to -TimeoutSec. A build whose settings name other
      folders for its data would make them there instead.
    #>
    param([Parameter(Mandatory)] [string] $HomeFolder, [Parameter(Mandatory)] [System.Collections.IDictionary] $Signs, [double] $TimeoutSec = 15, [int] $StepMs = 200)
    foreach ($what in $Signs.Keys) {
        $until = [DateTime]::UtcNow.AddSeconds($TimeoutSec)
        while (-not @($Signs[$what] | Where-Object { Test-InHome $HomeFolder $_ }).Count) {
            if ([DateTime]::UtcNow -ge $until) {
                throw ("the Meno this run started has not made $what in the run's home ('$HomeFolder') in $TimeoutSec s: it may keep its data elsewhere, " +
                    "the person's among it, so nothing was done with it.")
            }
            Start-Sleep -Milliseconds $StepMs
        }
    }
}

function New-RunHome {
    <#
      .SYNOPSIS
      A home for this run's Meno, made in the run's folder: the first free of
      home, home-2, ... - with Meno's first questions answered no in its
      settings (at -Settings, the settings file's place in a home), so that
      no card comes over what a scenario looks at; or, with -Fresh, with
      nothing in it, as someone opening Meno the first time has it.

      .DESCRIPTION
      The answers are a no to setting chemistry up and to keeping Meno up to
      date (src/lib/settings/appSettings.ts): nothing is allowed the network.
      -Folders are made in it too: those the system gives out only where
      they are there.
    #>
    param([Parameter(Mandatory)] [string] $Run, [Parameter(Mandatory)] [string] $Settings, [string[]] $Folders = @(), [switch] $Fresh)
    $n = 1
    do { $dir = Join-Path $Run $(if ($n -eq 1) { "home" } else { "home-$n" }); $n++ } while (Test-Path -LiteralPath $dir)
    [System.IO.Directory]::CreateDirectory($dir) | Out-Null
    foreach ($f in $Folders) { [System.IO.Directory]::CreateDirectory((Join-Path $dir $f)) | Out-Null }
    if (-not $Fresh) {
        $file = Join-Path $dir $Settings
        [System.IO.Directory]::CreateDirectory([System.IO.Path]::GetDirectoryName($file)) | Out-Null
        [System.IO.File]::WriteAllText($file, (ConvertTo-Json ([ordered]@{ format = 1; plugins = [ordered]@{ firstSetUp = "no" }; updates = [ordered]@{ asked = $true } }) -Depth 4) + "`n")
    }
    return $dir
}

# --- starting a program ----------------------------------------------------------

function ConvertTo-ArgumentLine {
    <#
      .SYNOPSIS
      A program's arguments as the one line Windows hands it: each put in
      quotes where it is empty or holds a blank or a quote, so that the
      program reads back what was given. (Windows PowerShell's
      ProcessStartInfo takes a line only, no list.)

      .DESCRIPTION
      As Windows' own reading of a line has it (CommandLineToArgvW, and the
      C runtime's): a backslash is a backslash, but where backslashes come
      before a quote each two of them are one, and one left over makes the
      quote a character. So those before a quote in an argument are doubled
      and the quote given one more, and those at the end of one put in
      quotes are doubled, the closing quote coming next.
    #>
    param([AllowEmptyCollection()] [AllowEmptyString()] [string[]] $Arguments = @())
    return @($Arguments | ForEach-Object {
        if ($_ -and $_ -notmatch '[\s"]') { $_ }
        else { '"' + ($_ -replace '(\\*)"', '$1$1\"' -replace '(\\+)\z', '$1$1') + '"' }
    }) -join " "
}

# --- the system's file dialog (Windows) -------------------------------------------

# The window class of the system's dialogs, the open and save dialogs among them - and any other program's.
$script:DialogClass = "#32770"

function Find-OwnDialog {
    # The started process's dialog among -Windows (Class, Pid), front to back, or nothing.
    param([AllowEmptyCollection()] [AllowNull()] [object[]] $Windows = @(), [Parameter(Mandatory)] [int] $OwnPid)
    if ($OwnPid -le 0) { return $null }
    foreach ($w in @($Windows)) { if ($w -and $w.Class -eq $script:DialogClass -and $w.Pid -eq $OwnPid) { return $w } }
    return $null
}

function Wait-OwnDialog {
    <#
      .SYNOPSIS
      The started process's dialog, waited for - -Read gives the windows to
      look among (Class, Pid): all of them, or the one in front where keys
      will be typed. Another program's dialog is never taken for it: the
      wait then ends in a plain word, and nothing is typed. With -Gone,
      waited for to go.
    #>
    param([Parameter(Mandatory)] [scriptblock] $Read, [Parameter(Mandatory)] [int] $OwnPid, [string] $What = "file dialog", [switch] $Gone, [int] $TimeoutMs = 15000, [int] $StepMs = 150)
    $until = [DateTime]::UtcNow.AddMilliseconds($TimeoutMs)
    while ($true) {
        $windows = @(& $Read)
        $own = Find-OwnDialog -Windows $windows -OwnPid $OwnPid
        if ($Gone) { if (-not $own) { return } } elseif ($own) { return $own }
        if ([DateTime]::UtcNow -ge $until) { break }
        Start-Sleep -Milliseconds $StepMs
    }
    if ($Gone) { throw "the $What of the Meno this run started was still there after $($TimeoutMs / 1000) s: the path may not have been taken" }
    if ($TimeoutMs -le 0) { throw "the $What of the Meno this run started (pid $OwnPid) is not there any more, or not in front, so nothing more was typed" }
    $other = @($windows | Where-Object { $_ -and $_.Class -eq $script:DialogClass })
    $seen = if ($other.Count) { " A dialog of another program's (pid $($other[0].Pid)) is there, and was left alone." } else { "" }
    throw "the $What of the Meno this run started (pid $OwnPid) did not come in $($TimeoutMs / 1000) s, so nothing was typed.$seen"
}

Export-ModuleMember -Function Set-OwnMeno, Get-OwnMeno, Get-OwnMenoId, Close-OwnMeno, Assert-NoOtherMeno, Wait-StartedMeno,
    Assert-NotAccountHome, Assert-HomeTaken, Assert-HomeUsed, New-RunHome, ConvertTo-ArgumentLine, Find-OwnDialog, Wait-OwnDialog
