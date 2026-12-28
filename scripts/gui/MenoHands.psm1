# What both desktops' modules share of a run's hands, with no desktop in it:
# the clipboard, which is one for the whole computer, the words a menu read
# by Get-MenoMenu is said in, and the signs in Meno's labels a keyboard has
# no key for (tests/hands.tests.ps1).
#
# The clipboard: a run pastes only what it put there itself. Every paste and
# copy holds one lock, so that two runs at once each read their own text,
# and the clipboard's change count (NSPasteboard's changeCount on a Mac,
# GetClipboardSequenceNumber on Windows) says whether it is still what this
# run last put or copied there; where another program has written it since,
# the paste is not sent.

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$script:LockFile = $null
$script:LockDepth = 0
# (the clipboard's change count when this run last wrote it: -1, never)
$script:Mine = [long] -1

# (whether this run may move the person's pointer and type on their keyboard)
$script:RealHands = $false

function Set-MenoRealHands { param([Parameter(Mandatory)] [bool] $On) $script:RealHands = $On }
function Test-MenoRealHands { return $script:RealHands }

function Get-MenoSigns {
    # The signs in Meno's labels that are not ASCII, by name ($Sign in a script): the scripts hold ASCII alone, as Windows PowerShell reads one without a mark
    # at its head in the computer's own code page.
    return [pscustomobject]@{
        Ellipsis = [string][char]0x2026  # ends a label that opens something more
        Dot = [string][char]0x00B7       # the raised dot between two parts of a label
        EnDash = [string][char]0x2013
    }
}

function Assert-RealHands {
    # Stop before anything that needs the person's own pointer, keyboard or the front of the screen, unless the run was told it may.
    param([Parameter(Mandatory)] [string] $What)
    if ($script:RealHands) { return }
    throw ("$What needs a real hand: the pointer and the keyboard of this computer, and Meno in front of everything else. " +
        "Nothing was sent. When nobody is using the computer, run it again with -RealHands.")
}

function Get-RealHandsWords {
    # What -RealHands lets a run do, said before it does.
    return ("moves this computer's pointer, presses its buttons, types on its keyboard and brings Meno's window to the front, " +
        "from now until it ends: leave the computer alone meanwhile")
}

# What the person had on the clipboard, kept while this run uses it: how to
# take it and put it back is the platform module's to say (Set-MenoClipboardKeeper).
$script:Take = $null
$script:PutBack = $null
$script:Kept = $null

function Set-MenoClipboardKeeper {
    # -Take gives what is on the clipboard, whole, as an object of this process's; -PutBack, given that, puts it there.
    param([Parameter(Mandatory)] [scriptblock] $Take, [Parameter(Mandatory)] [scriptblock] $PutBack)
    $script:Take = $Take; $script:PutBack = $PutBack; $script:Kept = $null
}

function Save-PersonClipboard {
    # Before this run first writes the clipboard: what is there, the person's, kept. Once a run.
    if ($script:Kept -or -not $script:Take) { return }
    $script:Kept = [pscustomobject]@{ What = (& $script:Take) }
}

function Restore-PersonClipboard {
    <#
      .SYNOPSIS
      As a run ends: the person's clipboard put back, where this run wrote
      it and it still stands as this run left it (-Read gives its change
      count). Written since by anyone else, it is theirs, and is left.
    #>
    param([Parameter(Mandatory)] [scriptblock] $Read)
    if (-not $script:Kept) { return }
    Use-MenoClipboard {
        if ($script:Mine -eq [long] (& $Read)) {
            $null = & $script:PutBack $script:Kept.What
            Write-Host "  the clipboard as it was before the run"
        } else { Write-Host "  the clipboard was written after this run last did: left as it is" }
        $script:Kept = $null
        $script:Mine = [long] -1
    }
}

function Get-MenoClipboardLockPath { Join-Path $HOME ".meno-clipboard.lock" }

function Use-MenoClipboard {
    <#
      .SYNOPSIS
      -Do, with the clipboard's lock held: waited for up to -TimeoutSec, then
      the run stops.

      .DESCRIPTION
      The lock is a file held open and shared with nobody, so it goes with
      the process that holds it: a run that is killed leaves no lock behind.
      Taken again inside itself, it is held till the outermost ends.
    #>
    param([Parameter(Mandatory)] [scriptblock] $Do, [double] $TimeoutSec = 30, [string] $Path = (Get-MenoClipboardLockPath))
    if ($script:LockDepth -eq 0) {
        $until = [DateTime]::UtcNow.AddSeconds($TimeoutSec)
        while ($true) {
            try {
                $script:LockFile = [System.IO.File]::Open($Path, [System.IO.FileMode]::OpenOrCreate, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
                break
            } catch [System.IO.IOException] {
                if ([DateTime]::UtcNow -ge $until) { throw "the clipboard's lock ($Path) was not free in $TimeoutSec s: another run holds it. Nothing was pasted or copied." }
                Start-Sleep -Milliseconds 100
            }
        }
    }
    $script:LockDepth++
    try { & $Do } finally {
        $script:LockDepth--
        if ($script:LockDepth -eq 0) { $script:LockFile.Dispose(); $script:LockFile = $null }
    }
}

function Set-MenoClipboardMine {
    # The clipboard as it stands, at change count -Count, is this run's.
    param([Parameter(Mandatory)] [long] $Count)
    $script:Mine = $Count
}

function Assert-MenoClipboardMine {
    # Stop before a paste of what this run did not put or copy there: -Count is the clipboard's change count now.
    param([Parameter(Mandatory)] [long] $Count)
    if ($script:Mine -ne $Count) {
        $why = if ($script:Mine -lt 0) { "this run has put or copied nothing there" } else { "another program has written it since this run did" }
        throw "the clipboard is not this run's ($why), so a paste was not sent. Put the text there with Set-MenoClipboard, or paste it with Invoke-MenoPaste."
    }
}

function Wait-MenoClipboardChange {
    <#
      .SYNOPSIS
      The clipboard's change count once it is no longer -Before and has stood
      for -QuietMs, or -1 where it did not change in -TimeoutMs: a copy is
      written a moment after its keys, a large one a second or so after.
    #>
    param([Parameter(Mandatory)] [scriptblock] $Read, [Parameter(Mandatory)] [long] $Before, [int] $TimeoutMs = 3000, [int] $QuietMs = 300)
    $until = [DateTime]::UtcNow.AddMilliseconds($TimeoutMs)
    $now = [long] (& $Read)
    while ($now -eq $Before) {
        if ([DateTime]::UtcNow -ge $until) { return [long] -1 }
        Start-Sleep -Milliseconds 50
        $now = [long] (& $Read)
    }
    # (written in more than one go: till it stands, for no longer than the time over again)
    $end = [DateTime]::UtcNow.AddMilliseconds($TimeoutMs)
    do {
        $last = $now
        Start-Sleep -Milliseconds $QuietMs
        $now = [long] (& $Read)
    } while ($now -ne $last -and [DateTime]::UtcNow -lt $end)
    return $now
}

function Write-MenoClipboard {
    # -Text put on the clipboard and claimed: -Read gives the change count.
    param([Parameter(Mandatory)] [AllowEmptyString()] [string] $Text, [Parameter(Mandatory)] [scriptblock] $Read)
    Use-MenoClipboard {
        # (pbcopy and pbpaste go by the locale: without one, what is not ASCII is mangled)
        if (-not $env:LANG) { $env:LANG = "en_US.UTF-8" }
        Save-PersonClipboard
        Set-Clipboard -Value $Text
        Set-MenoClipboardMine -Count ([long] (& $Read))
    }
}

function Invoke-MenoClipboardPaste {
    # A paste sent (-Send) only if the clipboard is this run's, the lock held till the app has had time to read it.
    param([Parameter(Mandatory)] [scriptblock] $Read, [Parameter(Mandatory)] [scriptblock] $Send, [int] $AfterMs = 500)
    Use-MenoClipboard {
        Assert-MenoClipboardMine -Count ([long] (& $Read))
        & $Send
        Start-Sleep -Milliseconds $AfterMs
    }
}

function Invoke-MenoClipboardCopy {
    <#
      .SYNOPSIS
      A copy made (-By) with the lock held, and claimed once the clipboard
      has changed. With -Text, what was copied comes back, and a copy that
      wrote nothing stops the run: what is there is someone else's.
    #>
    param([Parameter(Mandatory)] [scriptblock] $Read, [Parameter(Mandatory)] [scriptblock] $By, [switch] $Text, [int] $TimeoutMs = 3000)
    Use-MenoClipboard {
        Save-PersonClipboard
        $before = [long] (& $Read)
        $null = & $By
        $now = Wait-MenoClipboardChange -Read $Read -Before $before -TimeoutMs $TimeoutMs
        if ($now -ge 0) { Set-MenoClipboardMine -Count $now }
        if ($Text) {
            if ($now -lt 0) { throw "nothing was copied: the clipboard did not change in $TimeoutMs ms, and what is on it is not this run's to read" }
            if (-not $env:LANG) { $env:LANG = "en_US.UTF-8" }
            Get-Clipboard -Raw
        }
    }
}

function Format-MenoMenu {
    <#
      .SYNOPSIS
      A menu's parts (Kind, Name, Greyed, Group, Open), as Get-MenoMenu reads
      them, as an object - Name, Heading, Rows and Text, a line to each.
    #>
    param([Parameter(Mandatory)] [string] $Name, [AllowEmptyCollection()] [object[]] $Parts = @())
    $heading = ""; $rows = @(); $first = $true
    $lines = @("menu: $Name")
    foreach ($p in $Parts) {
        # (what the menu acts on is said first, before any row: its heading)
        if ($first -and $p.Kind -eq "note") { $heading = $p.Name; $lines += "heading: $heading"; $first = $false; continue }
        $first = $false
        if ($p.Kind -eq "separator") { $lines += "  ---"; continue }
        if ($p.Kind -eq "note") { $lines += "  ($($p.Name))"; continue }
        $rows += $p
        $marks = @()
        if ($p.Group -eq "Frequent") { $marks += "icon" }
        if ($p.Greyed) { $marks += "greyed" }
        if ($p.Open) { $marks += "open" }
        $said = if ($marks.Count) { " [$($marks -join ', ')]" } else { "" }
        $lines += "  $($p.Name)$said"
    }
    [pscustomobject]@{ Name = $Name; Heading = $heading; Rows = @($rows); Text = ($lines -join "`n") }
}

Export-ModuleMember -Function Set-MenoRealHands, Test-MenoRealHands, Assert-RealHands, Get-RealHandsWords, Get-MenoSigns,
    Set-MenoClipboardKeeper, Save-PersonClipboard, Restore-PersonClipboard, Get-MenoClipboardLockPath, Use-MenoClipboard, Set-MenoClipboardMine, Assert-MenoClipboardMine, Wait-MenoClipboardChange,
    Write-MenoClipboard, Invoke-MenoClipboardPaste, Invoke-MenoClipboardCopy, Format-MenoMenu
