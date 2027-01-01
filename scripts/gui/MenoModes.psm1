# Which running copies of Meno's executable are the app, on either desktop.
#
# The same executable also runs in modes that are not the app, each started
# by a flag as its first argument (src-tauri/src/lib.rs, `run`): a workflow
# job's runner (`--job`, jobs.rs `JOB_FLAG`), which outlives the app; the PDF
# reader the app starts for itself (`--pdf`, pdf.rs `PDF_FLAG`); and, on
# Windows, the installer's Office registration (`--register-ole`,
# `--unregister-ole`), the uninstaller's removal of what is left of
# Meno's listing in Default apps (`--unregister-defaults`, defaults.rs)
# and the label fonts put in and taken out (`--install-label-fonts`,
# `--remove-label-fonts`, labelfonts.rs), each lib.rs `registration_asked`,
# run from windows/hooks.nsh. None of them
# has the window a run drives, and any of them may belong to another copy of
# Meno - another session's - so the harness never counts or closes them.
# tests/modes.tests.ps1 checks this list against the flags the Rust side
# defines.

$script:MenoWorkerFlags = @("--job", "--pdf", "--register-ole", "--unregister-ole", "--unregister-defaults", "--install-label-fonts", "--remove-label-fonts")

function Get-MenoWorkerFlags {
    # The flags that start Meno's executable as something other than the app.
    $script:MenoWorkerFlags
}

function Test-MenoWorkerLine {
    <#
      .SYNOPSIS
      Whether a command line is Meno's executable started in one of those
      modes: the executable (`Meno`, `Meno.exe`, quoted or not, its folder
      however named) and then one of the flags as its first argument.
    #>
    param([AllowEmptyString()] [AllowNull()] [string] $Line)
    if (-not $Line) { return $false }
    $flags = ($script:MenoWorkerFlags | ForEach-Object { [regex]::Escape($_) }) -join "|"
    return $Line -match "(^|[\\/])Meno(\.exe)?""?\s+($flags)(\s|$)"
}

function Test-MenoWorker {
    <#
      .SYNOPSIS
      Whether a running process named Meno is one of those: its command line
      read from the system (`ps` on a Mac, WMI on Windows); one whose line
      cannot be read is taken for the app.
    #>
    param([Parameter(Mandatory)] $Process)
    # (the variable, which Windows sets for every program: Windows PowerShell has no $IsWindows, nor a process's CommandLine)
    if ($env:OS -ne "Windows_NT") { return Test-MenoWorkerLine ((& /bin/ps -o command= -p $Process.Id) -join " ") }
    $asked = Get-CimInstance Win32_Process -Filter "ProcessId = $([int]$Process.Id)" -Property CommandLine -ErrorAction SilentlyContinue
    return Test-MenoWorkerLine $(if ($asked) { $asked.CommandLine })
}

Export-ModuleMember -Function Get-MenoWorkerFlags, Test-MenoWorkerLine, Test-MenoWorker
