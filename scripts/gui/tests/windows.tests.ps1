# The Windows module's own verbs (MenoGui.psm1), on either desktop: its
# functions as they are, with stand-ins for what Windows gives (its windows,
# the real pointer and keyboard, UI Automation) and for the page. What a run
# without -RealHands never does, whose file dialog is given a path, and when a
# Meno is started. Run by hand (no app is started, nothing is typed):
#   pwsh -NoProfile -NonInteractive -File scripts/gui/tests/windows.tests.ps1
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$gui = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Import-Module (Join-Path $gui "MenoHands.psm1") -Force
Import-Module (Join-Path $gui "MenoOwn.psm1") -Force
Import-Module (Join-Path $gui "MenoPage.psm1") -Force

$failed = 0
function Check([string] $what, $got, $want) {
    if ("$got" -ceq "$want") { Write-Host "  ok    $what" }
    else { Write-Host "  FAIL  $what - got '$got', want '$want'"; $script:failed++ }
}
function Stops([scriptblock] $do) { try { $null = & $do; "" } catch { "$($_.Exception.Message)" } }

# (Windows, as far as the module asks it: what is open, what is in front, and a line for all that was done)
Add-Type -TypeDefinition @'
using System; using System.Collections.Generic;
public static class NativeGui {
  public struct POINT { public int X, Y; }
  public struct RECT { public int Left, Top, Right, Bottom; }
  public class Win { public IntPtr Handle; public int Pid; public string Class; }
  public static List<string> Did = new List<string>();
  public static List<Win> Open = new List<Win>();
  public static IntPtr Front = IntPtr.Zero;
  public static uint Count = 1;
  public static Win Add(int h, int pid, string cls) { var w = new Win { Handle = (IntPtr)h, Pid = pid, Class = cls }; Open.Add(w); return w; }
  public static Win[] Windows() { return Open.ToArray(); }
  public static Win WindowOf(IntPtr h) { return Open.Find(w => w.Handle == h) ?? new Win { Handle = h, Pid = 0, Class = "" }; }
  public static IntPtr GetForegroundWindow() { return Front; }
  public static uint GetClipboardSequenceNumber() { return Count; }
  public static string Refuse = null;
  public static string FillFileDialog(IntPtr h, string path) { Did.Add("fill " + h + " " + path); if (Refuse != null) return Refuse; Open.RemoveAll(w => w.Handle == h); return null; }
  public static bool IsIconic(IntPtr h) { return false; }
  public static bool ShowWindow(IntPtr h, int cmd) { Did.Add("show " + cmd); return true; }
  public static bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int t, uint flags) { Did.Add("place " + flags.ToString("X")); return true; }
  public static bool Raise(IntPtr h) { Did.Add("REAL raise"); Front = h; return true; }
  public static bool ClientToScreen(IntPtr h, ref POINT p) { p.X += 1000; p.Y += 500; return true; }
  public static void MoveTo(int x, int y) { Did.Add("REAL move " + x + " " + y); }
  public static void LeftDown(int x, int y) { Did.Add("REAL down"); }
  public static void LeftUp(int x, int y) { Did.Add("REAL up"); }
  public static void RightDown(int x, int y) { Did.Add("REAL right down"); }
  public static void RightUp(int x, int y) { Did.Add("REAL right up"); }
  public static void Wheel(int x, int y, int n) { Did.Add("REAL wheel"); }
  public static void Swipe(int x, int y, int dx, int dy, int n) { Did.Add("REAL swipe"); }
  public static void TypeChar(char c) { Did.Add("REAL type " + c); }
  public static void Chord(ushort[] m, ushort vk) { Did.Add("REAL chord"); }
  public static void Hold(ushort[] k, bool up) { Did.Add(up ? "REAL let go" : "REAL hold"); }
  // (Return, into a file dialog of Meno's: it closes)
  public static void TapKey(ushort vk) { Did.Add("REAL key"); if (vk == 0x0D) Open.RemoveAll(w => w.Handle == Front && w.Class == "#32770"); }
}
'@

# The module's functions and what it starts from, without its loading: that asks for Windows.
$file = Join-Path $gui "MenoGui.psm1"
$tree = [System.Management.Automation.Language.Parser]::ParseFile($file, [ref]$null, [ref]$null)
$body = @($tree.EndBlock.Statements | Where-Object {
        $_ -is [System.Management.Automation.Language.FunctionDefinitionAst] -or
        ($_ -is [System.Management.Automation.Language.AssignmentStatementAst] -and $_.Left.Extent.Text -like '$script:*') } | ForEach-Object { $_.Extent.Text }) -join "`n"
$win = New-Module -Name WinUnderTest -ScriptBlock ([scriptblock]::Create("Set-StrictMode -Version Latest`n`$ErrorActionPreference = 'Stop'`n" + $body + @'

# (stand-ins: UI Automation's guard, tried in consent.tests.ps1, and the processes under Meno)
function Get-MenoFamily { param([int] $Root, [switch] $Again) return @($Root, 41) }
$script:Guarded = 0
function Assert-NotYesAt { param($At, [string] $What) $script:Guarded++ }
function Assert-NotYesKeys { param([string] $What) $script:Guarded++ }
function Get-OpenMeno { return $script:TestOpen }
$script:TestOpen = @()
Export-ModuleMember -Function *
'@))
Import-Module $win -DisableNameChecking
function Within([scriptblock] $do) { & $win $do }

$script:page = @()
$standIn = {
    param($method, $given)
    if ($method -eq "Runtime.evaluate") { return [pscustomobject]@{ result = [pscustomobject]@{ result = [pscustomobject]@{ value = 1 } } } }
    $script:page += "$($given.type)"
    [pscustomobject]@{ result = [pscustomobject]@{} }
}
Set-PageCall -Call $standIn
function Real { @([NativeGui]::Did | Where-Object { $_ -like "REAL*" }).Count }
function Clear-All { [NativeGui]::Did.Clear(); $script:page = @() }

$dir = Join-Path ([System.IO.Path]::GetTempPath()) "meno-windows-$PID"
New-Item -ItemType Directory -Force $dir | Out-Null
try {
    $main = [NativeGui]::Add(1, 40, "Tauri Window")
    [NativeGui]::Front = [IntPtr] 9   # (a person's own window, in front throughout)
    $null = [NativeGui]::Add(9, 77, "Editor")
    Within { $script:Window = [IntPtr] 1; $script:MenoPid = 40 }

    Write-Host "without -RealHands every verb goes to the page"
    $verbs = [ordered]@{
        "Invoke-MenoClick" = { Invoke-MenoClick 10 10 -Count 2 -Hold Shift }
        "Invoke-MenoClick -Right" = { Invoke-MenoClick 10 10 -Right }
        "Invoke-MenoHeldPress" = { Invoke-MenoHeldPress 10 10 -LeadMs 0 -PressMs 0 -TailMs 0 }
        "Invoke-MenoDrag" = { Invoke-MenoDrag 10 10 40 40 -Steps 2 -StepMs 0 -PressMs 0 -Hold Alt }
        "Move-MenoPointer" = { Move-MenoPointer 10 10 }
        "Move-MenoPointerAlong" = { Move-MenoPointerAlong -Path @(@(1, 1), @(2, 2)) -StepMs 0 }
        "Invoke-MenoWheel" = { Invoke-MenoWheel 10 10 -Notches 1 }
        "Invoke-MenoSwipe" = { Invoke-MenoSwipe 10 10 -DY 20 -Steps 2 }
        "Send-MenoText" = { Send-MenoText "ab" -CharMs 0 }
        "Send-MenoKey" = { Send-MenoKey Enter -Shift }
        "Send-MenoShortcut" = { Send-MenoShortcut Z }
        "Set-MenoHeldKeys" = { Set-MenoHeldKeys -Hold Alt; Reset-MenoHands }
    }
    foreach ($v in $verbs.Keys) {
        Clear-All
        $said = Stops $verbs[$v]
        Check "$v" "$said$(Real) real, page told: $($script:page.Count -gt 0)" "0 real, page told: True"
    }
    Clear-All
    Set-MenoWindow
    Check "the window placed, neither raised nor made the one in front" ([NativeGui]::Did -join "; ") "place 54"
    Clear-All
    Set-MenoHeldKeys -Hold Alt, Shift
    $script:page = @()
    Reset-MenoHands; Reset-MenoHands
    Check "keys left held are let go as a run ends, once" ($script:page -join " ") "keyUp keyUp"
    Clear-All
    $null = Stops { Invoke-MenoDrag 10 10 40 40 -Steps 3 -StepMs 0 -PressMs 0 -Hold Alt -AtStep { throw "stopped" } }
    Check "a drag that stops on its way lets the button and the key go" (($script:page | Select-Object -Last 2) -join " ") "mouseReleased keyUp"
    Check "and past the verbs too, a real hand is refused" ((Stops { Within { Invoke-RealHand "a press" { [NativeGui]::LeftDown(1, 1) } } }) -like "a press needs a real hand*-RealHands.") $true
    Check "with nothing sent" (Real) 0

    Write-Host "the file dialog given a path"
    Clear-All
    $null = [NativeGui]::Add(20, 77, "#32770")
    [NativeGui]::Front = [IntPtr] 20
    $said = Stops { Complete-FileDialog -Path "C:\x.meno" -TimeoutMs 250 }
    Check "another program's, in front: not touched, and the run stops" "$([NativeGui]::Did.Count) $($said -like '*(pid 77) is there, and was left alone.')" "0 True"
    $null = [NativeGui]::Add(21, 40, "#32770")
    $null = Complete-FileDialog -Path "C:\x.meno" -TimeoutMs 2000
    Check "Meno's own behind it: that one, by its parts" ([NativeGui]::Did -join "; ") "fill 21 C:\x.meno"
    Clear-All
    [NativeGui]::Refuse = "no name field"
    $null = [NativeGui]::Add(21, 40, "#32770")
    Check "one that cannot be filled stops the run" (Stops { Complete-SaveDialog -Path "C:\x.meno" -TimeoutMs 500 }) "Meno's file dialog could not be given the path: no name field"
    [NativeGui]::Refuse = $null

    Write-Host "with -RealHands"
    Set-MenoRealHands $true
    Clear-All
    $said = Stops { Complete-FileDialog -Path "C:\x.meno" -TimeoutMs 250 }
    Check "a dialog of another program in front: nothing typed" "$(Real) $($said -like '*nothing was typed*')" "0 True"
    foreach ($v in "Invoke-MenoDrag", "Move-MenoPointer", "Invoke-MenoWheel", "Invoke-MenoSwipe", "Send-MenoText", "Send-MenoKey", "Send-MenoShortcut", "Set-MenoHeldKeys") {
        Clear-All
        $said = Stops $verbs[$v]
        Check "${v}: another program in front, and it stops" "$(@([NativeGui]::Did | Where-Object { $_ -match '^REAL (move|type|key|chord|hold|wheel|swipe|down)' }).Count) $($said -like '*no longer in front*pid 77*')" "0 True"
    }
    Within { $script:HeldDown = @() }
    [NativeGui]::Front = [IntPtr] 21
    Clear-All
    $null = Complete-FileDialog -Path "ab" -TimeoutMs 2000
    Check "Meno's own in front: the path typed, and Return" ([NativeGui]::Did -join "; ") "REAL type a; REAL type b; REAL key"
    [NativeGui]::Front = [IntPtr] 1
    Clear-All
    Invoke-MenoClick 10 10
    Check "a click, on the screen's own points, and nothing by the page" "$([NativeGui]::Did -join '; ')|$($script:page.Count)" "REAL move 1010 510; REAL down; REAL up|0"
    Clear-All
    Set-MenoWindow
    Check "the window brought to the front" ([NativeGui]::Did -join "; ") "place 40; REAL raise"
    Set-MenoRealHands $false

    Write-Host "a start"
    Check "no settings folder before one: never the person's" ((Stops { Get-MenoProfile }) -like "no Meno was started by this run*") $true
    $h = New-MenoHome -Run $dir
    $marker = Join-Path $dir "never-started.exe"
    Within { $script:TestOpen = @([pscustomobject]@{ Id = 88 }) }
    Check "beside a Meno a person has open: nothing started" ((Stops { Start-MenoProcess -Path $marker -HomeFolder $h }) -like "a Meno is open here already (pid 88)*nothing was started*") $true
    Within { $script:TestOpen = @() }
    Check "in the person's own home: nothing started" ((Stops { Start-MenoProcess -Path $marker -HomeFolder $HOME }) -like "*own home*Nothing was started.") $true
    # (a system is asked where a program started so keeps its data: off Windows USERPROFILE moves nothing, which is what this must catch)
    $said = Stops { Assert-MenoCanStart -HomeFolder $h }
    if ($env:OS -eq "Windows_NT") { Check "Windows gives a program started so its folders in the run's home" $said "" }
    else { Check "where the system gives the person's own folders all the same: nothing started" ($said -like "*Meno would use the person's own*not started.") $true
        Check "and it is said which folder that is" ($said -like "*applications' data is '$([Environment]::GetFolderPath("ApplicationData"))'*") $true }
    Check "and no process is the run's" (Get-OwnMenoId) 0
    $s = & $win { param($at) New-HomeStart "C:\Meno.exe" $at } $h
    Check "every folder of the person's it could be told of is the run's" (@("USERPROFILE", "APPDATA", "LOCALAPPDATA", "TEMP", "TMP" | Where-Object { -not $s.Environment[$_].StartsWith($h) }) -join ",") ""
    Check "its settings are read from there" (& $win { param($at) $script:StartedIn = $at; Get-MenoProfile } $h) (Join-Path $h "AppData/Roaming/Meno")

    # (its window up: a stand-in for its process, and its folders looked for no longer than a moment)
    Within {
        $script:PSDefaultParameterValues = @{ "Assert-HomeUsed:TimeoutSec" = 0.1 }
        function script:Get-OwnMeno { return ([pscustomobject]@{ Id = 40; MainWindowHandle = [IntPtr] 1 } | Add-Member -MemberType ScriptMethod -Name Refresh -Value { } -PassThru) }
    }
    # (the starts above let the page go)
    Set-PageCall -Call $standIn
    Clear-All
    Check "started, but its log made elsewhere: the run stops" ((Stops { Get-MenoWindow -TimeoutSec 1 }) -like "*has not made its log in the run's home*nothing was done with it.") $true
    Check "with nothing sent to it" "$([NativeGui]::Did.Count) $($script:page.Count)" "0 0"
    foreach ($d in "AppData/Roaming/Meno/logs", "AppData/Local/Meno/data/EBWebView") { [System.IO.Directory]::CreateDirectory((Join-Path $h $d)) | Out-Null }
    [System.IO.File]::WriteAllText((Join-Path $h "AppData/Roaming/Meno/logs/meno.log"), "")
    Check "both its folders in the run's home: its window is the run's" (Stops { Get-MenoWindow -TimeoutSec 1 }) ""

    # (PowerShell's names go by any case: a module's own "Home" is its $HOME too)
    $hidden = foreach ($f in Get-ChildItem $gui -Filter *.psm1) {
        $t = [System.Management.Automation.Language.Parser]::ParseFile($f.FullName, [ref]$null, [ref]$null)
        foreach ($v in $t.FindAll({ param($n) $n -is [System.Management.Automation.Language.VariableExpressionAst] -and $n.VariablePath.UserPath -eq "script:Home" }, $true)) { "$($f.Name) line $($v.Extent.StartLineNumber)" }
    }
    Check "no module hides the account's home from itself" (@($hidden) -join ", ") ""

    Write-Host "nothing goes past the switch"
    $inputs = "MoveTo", "LeftDown", "LeftUp", "RightDown", "RightUp", "Wheel", "Swipe", "TypeChar", "Chord", "Hold", "TapKey", "Raise", "SetForegroundWindow"
    function Calls($Tree, [string] $Class) {
        $Tree.FindAll({ param($n) $n -is [System.Management.Automation.Language.InvokeMemberExpressionAst] -and "$($n.Expression)" -eq "[$Class]" }, $true)
    }
    function Up($Node, [scriptblock] $Is) { $n = $Node.Parent; while ($n -and -not (& $Is $n)) { $n = $n.Parent }; $n }
    $past = @(Calls $tree "NativeGui" | Where-Object { $inputs -contains "$($_.Member)" } | Where-Object {
            -not (Up $_ { param($n) $n -is [System.Management.Automation.Language.CommandAst] -and $n.GetCommandName() -eq "Invoke-RealHand" }) })
    Check "on Windows, every real press, key and raise is in Invoke-RealHand" (($past | ForEach-Object { "line $($_.Extent.StartLineNumber)" }) -join ", ") ""
    # (on a Mac each verb asks for the switch itself, or through Assert-MenoFront; the two that only let go or travel are called by those)
    $macInputs = $inputs + "DragTo", "RightDragTo", "Scroll", "TypeText", "HoldKeys", "Activate"
    $mac = [System.Management.Automation.Language.Parser]::ParseFile((Join-Path $gui "MenoGui.macOS.psm1"), [ref]$null, [ref]$null)
    $bare = @(Calls $mac "MacGui" | Where-Object { $macInputs -contains "$($_.Member)" } | Where-Object {
            $call = $_
            $f = Up $_ { param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }
            -not ($f -and $f.Find({ param($n) $n -is [System.Management.Automation.Language.CommandAst] -and $n.GetCommandName() -in "Assert-MenoFront", "Assert-RealHands" -and $n.Extent.StartOffset -lt $call.Extent.StartOffset }, $true)) })
    Check "on a Mac, every one comes after the switch was asked for" (($bare | ForEach-Object { "line $($_.Extent.StartLineNumber)" }) -join ", ") ""
    $loose = foreach ($f in Get-ChildItem (Join-Path $gui "scenarios"), (Join-Path $gui "tutorials") -Filter *.ps1) {
        $t = [System.Management.Automation.Language.Parser]::ParseFile($f.FullName, [ref]$null, [ref]$null)
        foreach ($c in @(Calls $t "MacGui") + @(Calls $t "NativeGui")) { if ($macInputs -contains "$($c.Member)") { "$($f.Name) line $($c.Extent.StartLineNumber)" } }
    }
    Check "and no scenario or tutorial presses past the verbs" (@($loose) -join ", ") ""
} finally {
    Set-MenoRealHands $false
    Remove-Item -Recurse -Force $dir -ErrorAction SilentlyContinue
}

if ($failed) { Write-Host "$failed failed"; exit 1 }
Write-Host "all passed"
