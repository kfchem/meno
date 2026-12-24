# Driving the built app on a real desktop: find its window, take its picture,
# and work it as a person would - through the page's own debugging port
# (MenoPage.psm1), so that the pointer, the keyboard and the front of the
# screen stay the person's; or, where the run was told -RealHands, with the
# real pointer and keyboard. Only the Meno this run started is touched, in a
# home of its own (MenoOwn.psm1).
#
# Every function here speaks in the window's own client coordinates, so a
# scenario can be written against what a screenshot shows rather than against
# where the window happens to sit. See README.md for the verbs a sibling
# implementation on another platform has to provide.

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms

Add-Type -TypeDefinition @'
using System;
using System.Drawing;
using System.Runtime.InteropServices;

public static class NativeGui {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }

  [DllImport("user32.dll", SetLastError = true)] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll", SetLastError = true)] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll", SetLastError = true)] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, System.Text.StringBuilder name, int size);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  delegate bool EachWindow(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(EachWindow f, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr h, EachWindow f, IntPtr p);
  [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SendMessageTimeoutW")] static extern IntPtr SendText(IntPtr h, uint msg, IntPtr w, string l, uint flags, uint ms, out IntPtr r);
  [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SendMessageTimeoutW")] static extern IntPtr ReadText(IntPtr h, uint msg, IntPtr w, System.Text.StringBuilder l, uint flags, uint ms, out IntPtr r);
  [DllImport("user32.dll", EntryPoint = "PostMessageW")] static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);

  // A window: whose it is and what kind.
  public class Win { public IntPtr Handle; public int Pid; public string Class; }
  public static Win WindowOf(IntPtr h) {
    var name = new System.Text.StringBuilder(256); GetClassName(h, name, name.Capacity);
    uint pid; GetWindowThreadProcessId(h, out pid);
    return new Win { Handle = h, Pid = (int)pid, Class = name.ToString() };
  }
  // Every window on screen, front to back.
  public static Win[] Windows() {
    var all = new System.Collections.Generic.List<Win>();
    EnumWindows((h, p) => { if (IsWindowVisible(h)) all.Add(WindowOf(h)); return true; }, IntPtr.Zero);
    return all.ToArray();
  }
  // A part of a dialog by its number and class, or nothing.
  static IntPtr Part(IntPtr dialog, string cls, int[] ids) {
    IntPtr found = IntPtr.Zero;
    EnumChildWindows(dialog, (h, p) => {
      if (Array.IndexOf(ids, GetDlgCtrlID(h)) < 0 || WindowOf(h).Class != cls || !IsWindowVisible(h)) return true;
      found = h; return false;
    }, IntPtr.Zero);
    return found;
  }
  // A path put in a file dialog's name field - 1148 of the open dialog, 1001 of the save dialog - and its Open or
  // Save (1) pressed, by messages to those parts themselves: no pointer, no keyboard. What went wrong, or null.
  public static string FillFileDialog(IntPtr dialog, string path) {
    IntPtr edit = Part(dialog, "Edit", new[] { 1148, 1001 }), ok = Part(dialog, "Button", new[] { 1 }), r;
    if (edit == IntPtr.Zero) return "it has no field for a file's name";
    if (ok == IntPtr.Zero) return "it has no button to open or save with";
    const uint SetText = 0x000C, GetText = 0x000D, Click = 0x00F5, AbortIfHung = 2;
    if (SendText(edit, SetText, IntPtr.Zero, path, AbortIfHung, 5000, out r) == IntPtr.Zero) return "its name field did not take the path";
    var there = new System.Text.StringBuilder(4096);
    if (ReadText(edit, GetText, new IntPtr(there.Capacity), there, AbortIfHung, 5000, out r) == IntPtr.Zero || there.ToString() != path) return "its name field does not hold the path it was given";
    return PostMessage(ok, Click, IntPtr.Zero, IntPtr.Zero) ? null : "its button could not be pressed";
  }
  [DllImport("kernel32.dll")] public static extern void Sleep(uint ms);

  // Windows hands a process that has not said otherwise a pretend desktop,
  // scaled down by the display's scaling factor, and window positions come
  // back in those pretend pixels while a screen grab is taken in real ones.
  // On a 175% display that is a capture offset by a third of the window.
  // Say we understand the real thing, before anything asks where a window is.
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

  public static void BeDpiAware() {
    try {
      // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2
      if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return;
    } catch (EntryPointNotFoundException) { }
    SetProcessDPIAware();
  }
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();
  [DllImport("user32.dll")] public static extern uint SendInput(uint n, INPUT[] p, int size);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll")] public static extern IntPtr SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);

  [StructLayout(LayoutKind.Sequential)]
  public struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)]
  public struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)]
  public struct INPUT {
    [FieldOffset(0)] public uint type;
    [FieldOffset(8)] public MOUSEINPUT mi;
    [FieldOffset(8)] public KEYBDINPUT ki;
  }

  const uint INPUT_MOUSE = 0, INPUT_KEYBOARD = 1;
  const uint MOUSEEVENTF_MOVE = 0x0001, MOUSEEVENTF_LEFTDOWN = 0x0002, MOUSEEVENTF_LEFTUP = 0x0004;
  const uint MOUSEEVENTF_RIGHTDOWN = 0x0008, MOUSEEVENTF_RIGHTUP = 0x0010;
  const uint MOUSEEVENTF_ABSOLUTE = 0x8000, MOUSEEVENTF_VIRTUALDESK = 0x4000, MOUSEEVENTF_WHEEL = 0x0800;
  const uint KEYEVENTF_KEYUP = 0x0002, KEYEVENTF_UNICODE = 0x0004;

  // Absolute mouse input is in 0..65535 over the whole virtual desktop, not
  // in pixels, and not over the primary screen alone.
  static void Normalise(int x, int y, out int nx, out int ny) {
    int vx = GetSystemMetrics(76), vy = GetSystemMetrics(77);   // SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN
    int vw = GetSystemMetrics(78), vh = GetSystemMetrics(79);   // SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN
    nx = (int)Math.Round((x - vx) * 65535.0 / Math.Max(1, vw - 1));
    ny = (int)Math.Round((y - vy) * 65535.0 / Math.Max(1, vh - 1));
  }

  static void Send(INPUT[] inputs) {
    uint sent = SendInput((uint)inputs.Length, inputs, Marshal.SizeOf(typeof(INPUT)));
    if (sent != inputs.Length) throw new InvalidOperationException("SendInput sent " + sent + " of " + inputs.Length);
  }

  static INPUT Mouse(uint flags, int x, int y, uint data) {
    int nx, ny; Normalise(x, y, out nx, out ny);
    INPUT i = new INPUT(); i.type = INPUT_MOUSE;
    i.mi.dx = nx; i.mi.dy = ny; i.mi.mouseData = data;
    i.mi.dwFlags = flags | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK;
    return i;
  }

  public static void MoveTo(int x, int y) { Send(new[] { Mouse(MOUSEEVENTF_MOVE, x, y, 0) }); }
  public static void LeftDown(int x, int y) { Send(new[] { Mouse(MOUSEEVENTF_MOVE | MOUSEEVENTF_LEFTDOWN, x, y, 0) }); }
  public static void LeftUp(int x, int y) { Send(new[] { Mouse(MOUSEEVENTF_MOVE | MOUSEEVENTF_LEFTUP, x, y, 0) }); }
  public static void RightDown(int x, int y) { Send(new[] { Mouse(MOUSEEVENTF_MOVE | MOUSEEVENTF_RIGHTDOWN, x, y, 0) }); }
  public static void RightUp(int x, int y) { Send(new[] { Mouse(MOUSEEVENTF_MOVE | MOUSEEVENTF_RIGHTUP, x, y, 0) }); }
  public static void Wheel(int x, int y, int notches) { Send(new[] { Mouse(MOUSEEVENTF_WHEEL, x, y, (uint)(notches * 120)) }); }
  // Two fingers on a precision touchpad reach a page as wheel messages of a
  // fraction of a notch each, sideways ones too - beginning with a step of
  // a pixel or two, however fast the stroke, which is how Meno tells them
  // from a wheel's notch (lib/input/wheel.ts reads a run by its first
  // step): so a stroke begins with one such step, 2 units, about 1.7 px.
  const uint MOUSEEVENTF_HWHEEL = 0x1000;
  public static void Swipe(int x, int y, int dx, int dy, int steps) {
    const int first = 2;
    if (dy != 0) Send(new[] { Mouse(MOUSEEVENTF_WHEEL, x, y, (uint)(dy > 0 ? -first : first)) });
    else if (dx != 0) Send(new[] { Mouse(MOUSEEVENTF_HWHEEL, x, y, (uint)(dx > 0 ? first : -first)) });
    Sleep(16);
    for (int i = 0; i < steps; i++) {
      int wy = -(dy / steps) * 120 / 100, wx = (dx / steps) * 120 / 100;
      if (wy != 0) Send(new[] { Mouse(MOUSEEVENTF_WHEEL, x, y, (uint)wy) });
      if (wx != 0) Send(new[] { Mouse(MOUSEEVENTF_HWHEEL, x, y, (uint)wx) });
      Sleep(16);
    }
  }

  // Text goes in as Unicode scan codes, so it does not depend on the
  // keyboard layout the machine happens to have.
  public static void TypeChar(char c) {
    INPUT down = new INPUT(); down.type = INPUT_KEYBOARD; down.ki.wScan = c; down.ki.dwFlags = KEYEVENTF_UNICODE;
    INPUT up = down; up.ki.dwFlags = KEYEVENTF_UNICODE | KEYEVENTF_KEYUP;
    Send(new[] { down, up });
  }

  // A shortcut: the modifiers down in order, the key, and the modifiers up
  // in reverse - the order a hand presses them - in one SendInput call.
  public static void Chord(ushort[] modifiers, ushort vk) {
    INPUT[] seq = new INPUT[modifiers.Length * 2 + 2];
    int n = 0;
    foreach (ushort m in modifiers) seq[n++] = Key(m, false);
    seq[n++] = Key(vk, false);
    seq[n++] = Key(vk, true);
    for (int i = modifiers.Length - 1; i >= 0; i--) seq[n++] = Key(modifiers[i], true);
    Send(seq);
  }

  static INPUT Key(ushort vk, bool up) {
    INPUT i = new INPUT(); i.type = INPUT_KEYBOARD; i.ki.wVk = vk;
    if (up) i.ki.dwFlags = KEYEVENTF_KEYUP;
    return i;
  }

  // Modifier keys pressed, in order, or let go, in reverse: held through a
  // click or a drag.
  public static void Hold(ushort[] vks, bool up) {
    if (vks.Length == 0) return;
    INPUT[] seq = new INPUT[vks.Length];
    for (int i = 0; i < vks.Length; i++) seq[i] = Key(vks[up ? vks.Length - 1 - i : i], up);
    Send(seq);
  }

  public static void TapKey(ushort vk) {
    INPUT down = new INPUT(); down.type = INPUT_KEYBOARD; down.ki.wVk = vk;
    INPUT up = down; up.ki.dwFlags = KEYEVENTF_KEYUP;
    Send(new[] { down, up });
  }

  // Windows only lets the process that owns the foreground put a window
  // there. A process that has just sent input counts as one the user is
  // driving, so a keystroke nobody uses buys the right to raise the window.
  public static bool Raise(IntPtr h) {
    INPUT nudge = new INPUT();
    nudge.type = INPUT_KEYBOARD; nudge.ki.wVk = 0x12; nudge.ki.dwFlags = KEYEVENTF_KEYUP;  // VK_MENU up
    Send(new[] { nudge });
    for (int i = 0; i < 20; i++) {
      SetForegroundWindow(h);
      if (GetForegroundWindow() == h) return true;
      Sleep(50);
    }
    return false;
  }
}
'@ -ReferencedAssemblies System.Drawing, System.Windows.Forms

# Before any window is measured or any pixel read.
[NativeGui]::BeDpiAware()

# (a question about the network is answered by the person at the computer,
# never by a run: MenoConsent.psm1 decides, from what UI Automation names
# the part a press lands on, or the part that has the keys)
Import-Module (Join-Path $PSScriptRoot "MenoConsent.psm1")
# (the clipboard's lock and whose it is: MenoHands.psm1)
Import-Module (Join-Path $PSScriptRoot "MenoHands.psm1")
# (the one Meno a run may touch, and its home: MenoOwn.psm1; its page through the debugging port: MenoPage.psm1)
Import-Module (Join-Path $PSScriptRoot "MenoOwn.psm1")
Import-Module (Join-Path $PSScriptRoot "MenoPage.psm1")
Import-Module (Join-Path $PSScriptRoot "MenoModes.psm1")
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase

$script:Window = [IntPtr]::Zero
# (Meno's process, for the guard's reading of its windows' buttons)
$script:MenoPid = 0
# (the home this run's Meno was started in, and its page's debugging port)
$script:StartedIn = ""
$script:Port = 0
# (the modifier keys Set-MenoHeldKeys left down)
$script:HeldDown = @()

# The person's clipboard, whole: each kind of thing on it, held in this process alone, and put back so.
Set-MenoClipboardKeeper -Take {
    $there = [System.Windows.Forms.Clipboard]::GetDataObject()
    $kept = [ordered]@{}
    if ($there) { foreach ($f in $there.GetFormats($false)) { try { $d = $there.GetData($f, $false); if ($null -ne $d) { $kept[$f] = $d } } catch { } } }
    $kept
} -PutBack {
    param($kept)
    if (-not $kept.Count) { [System.Windows.Forms.Clipboard]::Clear(); return }
    $data = [System.Windows.Forms.DataObject]::new()
    foreach ($f in $kept.Keys) { $data.SetData($f, $false, $kept[$f]) }
    [System.Windows.Forms.Clipboard]::SetDataObject($data, $true, 10, 100)
}

function Invoke-RealHand {
    # The one way to the real pointer, keyboard and front of the screen: only where the run was told -RealHands (MenoHands.psm1).
    param([Parameter(Mandatory)] [string] $What, [Parameter(Mandatory)] [scriptblock] $Do)
    Assert-RealHands -What $What
    & $Do
}

function Assert-WinFront {
    # Real keys go to whatever is in front: stop unless that is the started Meno's own.
    $front = [NativeGui]::WindowOf([NativeGui]::GetForegroundWindow())
    if ($front.Pid -ne $script:MenoPid -and (Get-MenoFamily -Root $script:MenoPid) -notcontains $front.Pid) {
        throw "Meno is no longer in front - a window of pid $($front.Pid) is - and input sent now would go there. Stopping; nothing was sent."
    }
}

function Get-MenoBuild {
    # Where `npm run tauri build` leaves the app on this platform.
    return [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot "../../src-tauri/target/release/Meno.exe"))
}

function Get-MenoProfileIn {
    # Where a Meno started in this home keeps its settings.json (src-tauri/src/folders.rs, data_dir: the roaming one).
    param([Parameter(Mandatory)] [string] $HomeFolder)
    return Join-Path $HomeFolder "AppData\Roaming\Meno"
}

function Get-MenoProfile {
    # The folder of the Meno under test's settings, in the run's own home: never the person's.
    if (-not $script:StartedIn) { throw "no Meno was started by this run: Start-Meno first" }
    return Get-MenoProfileIn -HomeFolder $script:StartedIn
}

function New-MenoHome {
    # A home for this run's Meno (MenoOwn.psm1), with the folders Windows gives out only where they are there.
    param([Parameter(Mandatory)] [string] $Run, [switch] $Fresh)
    return New-RunHome -Run $Run -Fresh:$Fresh -Settings "AppData\Roaming\Meno\settings.json" -Folders "AppData\Roaming", "AppData\Local\Temp", "Documents", "Desktop", "Downloads"
}

function New-HomeStart([string] $Path, [string] $HomeFolder) {
    # How a program is started as if this folder were the user's own (Windows works its folders out from USERPROFILE).
    $s = [System.Diagnostics.ProcessStartInfo]::new($Path)
    $s.UseShellExecute = $false
    $s.WorkingDirectory = $HomeFolder
    $s.Environment["USERPROFILE"] = $HomeFolder
    $s.Environment["HOMEDRIVE"] = [System.IO.Path]::GetPathRoot($HomeFolder).TrimEnd("\")
    $s.Environment["HOMEPATH"] = $HomeFolder.Substring([System.IO.Path]::GetPathRoot($HomeFolder).Length - 1)
    $s.Environment["APPDATA"] = Join-Path $HomeFolder "AppData\Roaming"
    $s.Environment["LOCALAPPDATA"] = Join-Path $HomeFolder "AppData\Local"
    $s.Environment["TEMP"] = Join-Path $HomeFolder "AppData\Local\Temp"
    $s.Environment["TMP"] = $s.Environment["TEMP"]
    return $s
}

function Get-OpenMeno {
    # The copies of Meno open as the app in this session (MenoModes.psm1): one whose command line cannot be read counts.
    $here = (Get-Process -Id $PID).SessionId
    return @(Get-Process -Name Meno -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $here -and -not (Test-MenoWorker $_) })
}

function Assert-MenoCanStart {
    <#
      .SYNOPSIS
      Before a start, with nothing started yet: no other Meno open here, and
      a program started in the run's home is given its folders there by
      Windows itself - asked of another PowerShell started the way Meno will
      be, whose folders come from where Meno's do (Windows' known folders).
    #>
    param([Parameter(Mandatory)] [string] $HomeFolder)
    Assert-NoOtherMeno -Open (Get-OpenMeno)
    Assert-NotAccountHome -HomeFolder $HomeFolder
    $ask = New-HomeStart (Get-Process -Id $PID).Path $HomeFolder
    # (said as base64 of UTF-8: a home's name may hold characters the console's code page does not)
    $say = 'foreach ($f in "ApplicationData", "LocalApplicationData") { [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes([Environment]::GetFolderPath($f))) }'
    $ask.Arguments = ConvertTo-ArgumentLine "-NoProfile", "-NonInteractive", "-Command", $say
    $ask.RedirectStandardOutput = $true
    # (no window of its own on the person's screen; and nothing to read, or a Windows PowerShell may wait for this run's own input to end)
    $ask.CreateNoWindow = $true
    $ask.RedirectStandardInput = $true
    $p = [System.Diagnostics.Process]::Start($ask)
    $p.StandardInput.Close()
    $said = $p.StandardOutput.ReadToEndAsync()
    if (-not $p.WaitForExit(30000)) { $p.Kill(); throw "Windows did not say in 30 s where a program started in the run's home keeps its data: Meno was not started" }
    $told = @($said.GetAwaiter().GetResult() -split "\r?\n" | Where-Object { $_ } | ForEach-Object { try { [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($_)) } catch { "" } })
    Assert-HomeTaken -HomeFolder $HomeFolder -Roaming $(if ($told.Count) { $told[0] }) -Local $(if ($told.Count -gt 1) { $told[1] })
}

function Start-MenoProcess {
    <#
      .SYNOPSIS
      Start a build in a home of the run's own - checked first
      (Assert-MenoCanStart) - with its page's debugging port open to this
      computer, and keep which process it is.
    #>
    param([Parameter(Mandatory)] [string] $Path, [Parameter(Mandatory)] [string] $HomeFolder)
    Disconnect-MenoPage
    Assert-MenoCanStart -HomeFolder $HomeFolder
    $start = New-HomeStart ([System.IO.Path]::GetFullPath($Path)) $HomeFolder
    # (the port only where the run works by it; and the page drawn on though another window covers it)
    if (-not (Test-MenoRealHands)) {
        $script:Port = Get-FreePort
        $start.Environment["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = "--remote-debugging-port=$($script:Port) --disable-backgrounding-occluded-windows"
    }
    $script:StartedIn = $HomeFolder
    $script:Window = [IntPtr]::Zero
    $script:MenoPid = 0
    Set-OwnMeno -Process ([System.Diagnostics.Process]::Start($start))
}

function Find-MenoPart {
    # Parts found by what Accessibility calls them: the tutorials are
    # recorded on a Mac (MenoGui.macOS.psm1), and this has no UI Automation.
    param([string] $Role, [string] $Name, [string] $Within, [string] $Row, [switch] $Reveal, [double] $TimeoutSec)
    throw "Find-MenoPart is on a Mac only"
}

function Get-MenoPartsLike {
    # (as Find-MenoPart)
    param([string] $Role, [string] $Like)
    throw "Get-MenoPartsLike is on a Mac only"
}

function Get-MenoVersion {
    # The version of a build, as its executable says it.
    param([Parameter(Mandatory)] [string] $Path)
    return (Get-Item $Path).VersionInfo.ProductVersion
}

function Close-MenoProcess {
    <#
      .SYNOPSIS
      Ask the Meno this run started to close its window, and put it down if
      it will not. Given another process, nothing is done.
    #>
    param([Parameter(Mandatory)] [System.Diagnostics.Process] $Process)
    if ($Process.Id -ne (Get-OwnMenoId)) { throw "pid $($Process.Id) is not the Meno this run started: it was left alone" }
    Disconnect-MenoPage
    $Process.CloseMainWindow() | Out-Null
    if (-not $Process.WaitForExit(4000)) { $Process.Kill() }
}

function Complete-FileDialog {
    <#
      .SYNOPSIS
      The system's open dialog is on its way up: choose this file in it.

      .DESCRIPTION
      Only a dialog of the process this run started is ever given anything
      (MenoOwn.psm1, Wait-OwnDialog): with none in time, or another
      program's there, the run stops and nothing is typed. It is waited for,
      not slept for: a path sent before it is up would open nothing, and
      everything after would be checked against the wrong drawing. The path
      is put in its name field and its button pressed by messages to those
      parts; with -RealHands, typed into it where it is in front, and
      Return. It has to go again then; if it stays (a path it could not find
      brings a message up in the same kind of window), that fails too.
    #>
    param([Parameter(Mandatory)] [string] $Path, [int] $TimeoutMs = 15000)
    if (Test-MenoRealHands) {
        $front = { [NativeGui]::WindowOf([NativeGui]::GetForegroundWindow()) }
        $null = Wait-OwnDialog -Read $front -OwnPid $script:MenoPid -TimeoutMs $TimeoutMs
        Start-Sleep -Milliseconds 400 # (it takes keys a moment after it is in front)
        # (and in front still, as the keys go)
        $null = Wait-OwnDialog -Read $front -OwnPid $script:MenoPid -TimeoutMs 0
        Send-MenoText -Text $Path
        $null = Wait-OwnDialog -Read $front -OwnPid $script:MenoPid -TimeoutMs 0
        Send-MenoKey Enter
    } else {
        $dialog = Wait-OwnDialog -Read { [NativeGui]::Windows() } -OwnPid $script:MenoPid -TimeoutMs $TimeoutMs
        Start-Sleep -Milliseconds 400 # (its parts are made a moment after it is)
        $wrong = [NativeGui]::FillFileDialog($dialog.Handle, $Path)
        if ($wrong) { throw "Meno's file dialog could not be given the path: $wrong" }
    }
    Wait-OwnDialog -Read { [NativeGui]::Windows() } -OwnPid $script:MenoPid -Gone -TimeoutMs $TimeoutMs
    $closed = Get-Date
    Start-Sleep -Milliseconds 800
    # (when it was seen to have gone)
    return $closed
}

function Complete-SaveDialog {
    <#
      .SYNOPSIS
      The system's save dialog is on its way up: save under this path in it.

      .DESCRIPTION
      Its name field takes a whole path, as the open dialog's does.
      (Not yet run on Windows.)
    #>
    param([Parameter(Mandatory)] [string] $Path, [int] $TimeoutMs = 15000)
    $null = Complete-FileDialog -Path $Path -TimeoutMs $TimeoutMs
}

# What every start of Meno makes in its folders, by which a run sees that they are the ones in its home: Meno's log in the roaming one, begun
# before its window (src-tauri/src/logfile.rs), and the web view's own folder in the local one, in Meno's folder there or one in that.
$script:HomeSigns = [ordered]@{
    "its log" = @("AppData/Roaming/*/logs/meno.log")
    "its web view's folder" = @("AppData/Local/*/EBWebView", "AppData/Local/*/*/EBWebView")
}

function Get-WindowClass([IntPtr] $Handle) { return [NativeGui]::WindowOf($Handle).Class }

function Get-MenoWindow {
    <#
      .SYNOPSIS
      The main window of the Meno this run started, waited for rather than
      assumed: a freshly started app has no window for a second or two. No
      other Meno's is ever taken.

      .DESCRIPTION
      Nor is the first window it has always the one on screen: Tauri's event
      loop makes a window of its own, and for a moment that is what Windows
      calls the process's main window. Placed, it moves nothing anyone sees -
      the app's window stays where it opened, and every click misses - so it
      is passed over until the app's own window is there.
    #>
    param([int] $TimeoutSec = 30)
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    while ((Get-Date) -lt $deadline) {
        $p = Get-OwnMeno
        if (-not $p) { throw "the Meno this run started is not running any more: no other is driven in its place" }
        $p.Refresh()
        if ($p.MainWindowHandle -ne 0 -and (Get-WindowClass $p.MainWindowHandle) -ne "Tao Thread Event Target") {
            $script:Window = $p.MainWindowHandle
            $script:MenoPid = $p.Id
            Assert-HomeUsed -HomeFolder $script:StartedIn -Signs $script:HomeSigns
            if (-not (Test-MenoRealHands)) { Connect-OwnPage }
            return $script:Window
        }
        Start-Sleep -Milliseconds 250
    }
    throw "the Meno this run started (pid $(Get-OwnMenoId)) has no window after ${TimeoutSec}s"
}

function Connect-OwnPage {
    # The page's debugging port, once it listens and only where the started Meno's own web view does.
    if (Test-PageOpen) { return }
    $until = (Get-Date).AddSeconds(30)
    do {
        $owner = @(Get-NetTCPConnection -LocalPort $script:Port -State Listen -ErrorAction SilentlyContinue | ForEach-Object { [int]$_.OwningProcess } | Sort-Object -Unique)
        if ($owner.Count) { break }
        Start-Sleep -Milliseconds 250
    } while ((Get-Date) -lt $until)
    Assert-OwnPort -Port $script:Port -Owner $owner -Family (Get-MenoFamily -Root $script:MenoPid -Again)
    Connect-MenoPage -Port $script:Port
}

function Set-MenoWindow {
    <#
      .SYNOPSIS
      Put the window at a known size, so that a screenshot taken now and one
      taken next week can be compared - where it is among the others, unless
      the run was told -RealHands: then in front of them.
    #>
    param(
        [int] $Width = 1280,
        [int] $Height = 860,
        [int] $Left = 40,
        [int] $Top = 40
    )
    if ($script:Window -eq [IntPtr]::Zero) { throw "call Get-MenoWindow first" }
    if (-not (Test-MenoRealHands)) {
        if ([NativeGui]::IsIconic($script:Window)) { [NativeGui]::ShowWindow($script:Window, 4) | Out-Null }  # SW_SHOWNOACTIVATE
        # (SWP_SHOWWINDOW, and neither its place among the windows nor the front changed: SWP_NOZORDER, SWP_NOACTIVATE)
        [NativeGui]::SetWindowPos($script:Window, [IntPtr]::Zero, $Left, $Top, $Width, $Height, 0x0054) | Out-Null
        Start-Sleep -Milliseconds 400
        Reset-PageScale
        return
    }
    if ([NativeGui]::IsIconic($script:Window)) { [NativeGui]::ShowWindow($script:Window, 9) | Out-Null }  # SW_RESTORE
    # SWP_NOZORDER is deliberately not set: the window has to be on top for
    # the screen to hold its picture at all.
    [NativeGui]::SetWindowPos($script:Window, [IntPtr]::Zero, $Left, $Top, $Width, $Height, 0x0040) | Out-Null
    if (-not (Invoke-RealHand "bringing the window to the front" { [NativeGui]::Raise($script:Window) })) {
        throw "the window would not come to the front. A capture would then show whatever is over it, so there is no point going on: check that the desktop is unlocked and that nothing is holding the foreground."
    }
    Start-Sleep -Milliseconds 400
}

function Get-ClientOrigin {
    # Where the window's drawing area starts on the screen.
    $p = New-Object NativeGui+POINT
    $p.X = 0; $p.Y = 0
    [NativeGui]::ClientToScreen($script:Window, [ref] $p) | Out-Null
    return @{ X = $p.X; Y = $p.Y }
}

function Get-ClientSize {
    $r = New-Object NativeGui+RECT
    [NativeGui]::GetClientRect($script:Window, [ref] $r) | Out-Null
    return @{ Width = $r.Right - $r.Left; Height = $r.Bottom - $r.Top }
}

function ConvertTo-Screen {
    param([int] $X, [int] $Y)
    $o = Get-ClientOrigin
    return @{ X = $o.X + $X; Y = $o.Y + $Y }
}

function Save-MenoShot {
    <#
      .SYNOPSIS
      The window's drawing area: the page's own picture, taken through its
      debugging port, whatever covers it - or, with -RealHands, as it is on
      screen.

      .DESCRIPTION
      On screen, off the screen rather than out of the window, on purpose: PrintWindow
      hands back a black rectangle where the page is drawn with the GPU, which
      is every part of this app worth looking at. The window therefore has to
      be unoccluded, and the desktop unlocked.
    #>
    param([Parameter(Mandatory)] [string] $Path)
    if (-not (Test-MenoRealHands)) { return Save-PageShot -Path $Path }
    $o = Get-ClientOrigin
    $s = Get-ClientSize
    if ($s.Width -le 0 -or $s.Height -le 0) { throw "the window has no drawing area" }
    $bmp = New-Object System.Drawing.Bitmap $s.Width, $s.Height
    try {
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        try {
            $g.CopyFromScreen($o.X, $o.Y, 0, 0, (New-Object System.Drawing.Size $s.Width, $s.Height))
        } finally { $g.Dispose() }
        $dir = Split-Path -Parent $Path
        if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }
        $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
    } finally { $bmp.Dispose() }
    return $Path
}

function Get-HeldKeys {
    # -Hold's names as virtual keys: Shortcut is Ctrl here, Command on a Mac.
    param([string[]] $Hold)
    # The comma keeps the array whole: returned bare, an empty one unrolls to
    # $null and a single key to a scalar, and Hold() is handed neither.
    return , [uint16[]] @($Hold | ForEach-Object { @{ Shortcut = 0x11; Shift = 0x10; Alt = 0x12; Control = 0x11 }[$_] })
}

function Set-MenoHeldKeys {
    <#
      .SYNOPSIS
      Press the modifier keys -Hold names and keep them down - or, with -Up,
      let them go: what the pointer shows with a key held (Option, Alt here
      on Windows, over an atom: docs/EDITOR-2D.md, *A bond by one click*).
      A scenario lets them go before it ends.
    #>
    param([Parameter(Mandatory)] [ValidateSet("Shortcut", "Shift", "Alt", "Control")] [string[]] $Hold, [switch] $Up)
    $keys = Get-HeldKeys $Hold
    if (-not $Up) { $script:HeldDown = @(@($script:HeldDown) + $keys | Select-Object -Unique) }
    Set-HandKeys $keys ([bool] $Up)
    if ($Up) { $script:HeldDown = @($script:HeldDown | Where-Object { $keys -notcontains $_ }) }
    Start-Sleep -Milliseconds 100
}

function Reset-MenoHands {
    # As a run ends, however it does: every key Set-MenoHeldKeys left down let go.
    if (-not $script:HeldDown.Count) { return }
    $keys = [uint16[]] $script:HeldDown
    $script:HeldDown = @()
    # (let go whatever is in front: a key left down is down for every program)
    if (Test-MenoRealHands) { Invoke-RealHand "letting the keys go" { [NativeGui]::Hold($keys, $true) } }
    elseif (Test-PageOpen) { foreach ($k in $keys) { Set-PageKey $k -Up } }
}

# --- a run's hands -----------------------------------------------------------------
# Each verb below goes through these: to the page through its debugging port, or, where the run was told -RealHands, by
# the real pointer and keyboard. A point (Get-HandPoint) is in the units its hand takes: the window's own pixels, or the
# screen's.

function Get-HandPoint([int] $X, [int] $Y) {
    if (Test-MenoRealHands) { return ConvertTo-Screen $X $Y }
    return @{ X = $X; Y = $Y }
}

function Move-Hand($p) {
    if (Test-MenoRealHands) { Invoke-RealHand "moving the pointer" { Assert-WinFront; [NativeGui]::MoveTo($p.X, $p.Y) } } else { Move-PageMouse $p.X $p.Y }
}

function Push-Hand($p, [bool] $Right, [int] $Count = 1) {
    if (-not (Test-MenoRealHands)) { Set-PageButton $p.X $p.Y -Right:$Right -Count $Count; return }
    Invoke-RealHand "a press" { if ($Right) { [NativeGui]::RightDown($p.X, $p.Y) } else { [NativeGui]::LeftDown($p.X, $p.Y) } }
}

function Pop-Hand($p, [bool] $Right, [int] $Count = 1) {
    if (-not (Test-MenoRealHands)) { Set-PageButton $p.X $p.Y -Right:$Right -Up -Count $Count; return }
    Invoke-RealHand "letting the button go" { if ($Right) { [NativeGui]::RightUp($p.X, $p.Y) } else { [NativeGui]::LeftUp($p.X, $p.Y) } }
}

function Set-HandKeys([uint16[]] $Keys, [bool] $Up) {
    # Modifier keys pressed in order, or let go in reverse.
    if (-not $Keys) { return }
    if (Test-MenoRealHands) { Invoke-RealHand "holding a key" { if (-not $Up) { Assert-WinFront }; [NativeGui]::Hold($Keys, $Up) }; return }
    for ($i = 0; $i -lt $Keys.Count; $i++) { Set-PageKey $(if ($Up) { $Keys[$Keys.Count - 1 - $i] } else { $Keys[$i] }) -Up:$Up }
}

function Send-RealText([string] $Text, [int] $CharMs = 8) {
    foreach ($c in $Text.ToCharArray()) {
        Invoke-RealHand "typing" { Assert-WinFront; [NativeGui]::TypeChar($c) }
        Start-Sleep -Milliseconds $CharMs
    }
}

function Send-RealKeys([uint16[]] $Modifiers, [uint16] $Vk) {
    Invoke-RealHand "a key" { Assert-WinFront; if ($Modifiers) { [NativeGui]::Chord($Modifiers, $Vk) } else { [NativeGui]::TapKey($Vk) } }
}

function Send-HandKeys([uint16[]] $Modifiers, [uint16] $Vk) {
    if (Test-MenoRealHands) { Send-RealKeys $Modifiers $Vk } else { Send-PageChord -Modifiers @($Modifiers | Where-Object { $_ }) -Vk $Vk }
}

function Invoke-MenoClick {
    <#
      .SYNOPSIS
      Click - or right-click - at a point, with the modifier keys -Hold names
      held: Shortcut (Ctrl here, Command on a Mac), Shift, Alt.
    #>
    param(
        [Parameter(Mandatory)] [int] $X, [Parameter(Mandatory)] [int] $Y, [int] $Count = 1, [switch] $Right,
        [ValidateSet("Shortcut", "Shift", "Alt", "Control")] [string[]] $Hold = @()
    )
    $keys = Get-HeldKeys $Hold
    Set-HandKeys $keys $false
    try { Invoke-WinClick $X $Y $Count $Right } finally { Set-HandKeys $keys $true }
}

function Get-UiaChain($Element) {
    # A part as UI Automation names it, and what it sits in: "role<TAB>name" each, itself first, a few levels up.
    $links = @()
    $walker = [System.Windows.Automation.TreeWalker]::RawViewWalker
    $e = $Element
    for ($i = 0; $i -lt 6 -and $e; $i++) {
        $role = $e.Current.ControlType.ProgrammaticName -replace '^ControlType\.', ''
        $links += "$role`t$($e.Current.Name -replace "`t", ' ')"
        $e = $walker.GetParent($e)
    }
    return , $links
}

function Read-WinButtons {
    # Every button of Meno's windows, as UI Automation names them, with where each is, in screen pixels - the guard's reading: the part at a point is Tauri's resize-border pane, over the whole page.
    $pidIs = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ProcessIdProperty, [int]$script:MenoPid)
    $isButton = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)
    $windows = [System.Windows.Automation.AutomationElement]::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, $pidIs)
    if (-not $windows -or $windows.Count -eq 0) { throw "UI Automation gave no window of Meno's (pid $script:MenoPid)" }
    $isDocument = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Document)
    # (the page itself, with something in it: built for UI Automation, whatever it shows - a talk hides the top bar's buttons)
    $page = $false
    foreach ($win in $windows) {
        $doc = $win.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $isDocument)
        if ($doc -and [System.Windows.Automation.TreeWalker]::ControlViewWalker.GetFirstChild($doc)) { $page = $true }
    }
    $buttons = foreach ($win in $windows) {
        foreach ($b in $win.FindAll([System.Windows.Automation.TreeScope]::Descendants, $isButton)) {
            $r = $b.Current.BoundingRectangle
            # (one with no bounds kept as such: a yes read so stops a press - MenoConsent.psm1)
            if ($r.IsEmpty) { [pscustomobject]@{ Name = $b.Current.Name; X = 0; Y = 0; Width = 0; Height = 0 }; continue }
            [pscustomobject]@{ Name = $b.Current.Name; X = $r.X; Y = $r.Y; Width = $r.Width; Height = $r.Height }
        }
    }
    [pscustomobject]@{ Buttons = @($buttons); Page = $page }
}

$script:MenoFamily = @()
function Get-MenoFamily {
    # Meno's own processes under it - its web view's (WebView2) - for a point UI Automation answers with one of theirs; read again where a pid is not among them.
    # (it holds whatever Meno started too - a calculation's program, a window of its own: a press there counts as on Meno's. No harm to the
    # guard: the yes it stops is told by Meno's buttons, read apart from this, and only Meno asks a question about the network)
    param([int] $Root, [switch] $Again)
    if ($Again -or -not $script:MenoFamily.Count -or $script:MenoFamily[0] -ne $Root) {
        $all = @(Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId)
        $family = [System.Collections.Generic.List[int]]::new(); $family.Add($Root)
        for ($i = 0; $i -lt $family.Count; $i++) { foreach ($p in $all) { if ($p.ParentProcessId -eq $family[$i] -and -not $family.Contains([int]$p.ProcessId)) { $family.Add([int]$p.ProcessId) } } }
        $script:MenoFamily = $family.ToArray()
    }
    return $script:MenoFamily
}

function Assert-NotYesAt {
    # A press at a point (Get-HandPoint's), that would land on the yes of a question about the network - or whose buttons could not be read - stopped before it is sent.
    param([Parameter(Mandatory)] $At, [string] $What = "a press")
    $label = "$What at ($($At.X), $($At.Y)) px"
    if (-not (Test-MenoRealHands)) { Assert-NotPressingYes -Look (Read-PageButtons -Read { Read-PageButtonsNow }) -At $At -What $label; return }
    # (the window at the point: Meno's, the one whose buttons are read - not another copy's; UI Automation's own answer there, Tauri's pane included, is the window's process)
    $readAt = {
        $el = [System.Windows.Automation.AutomationElement]::FromPoint([System.Windows.Point]::new($At.X, $At.Y))
        if (-not $el) { throw "UI Automation gave nothing for the point" }
        [int]$el.Current.ProcessId
    }
    $family = Get-MenoFamily -Root $script:MenoPid
    # (a process of Meno's started since its family was last read: read again once)
    $atPid = try { & $readAt } catch { $null }
    if ($atPid -is [int] -and $atPid -ne $script:MenoPid -and $family -notcontains $atPid) { $family = Get-MenoFamily -Root $script:MenoPid -Again }
    Assert-OnMeno -MenoPid $script:MenoPid -Family $family -What $label -Read $readAt
    Assert-NotPressingYes -Look (Read-PageButtons -Read { Read-WinButtons }) -At $At -What $label
}

function Assert-NotYesKeys {
    # Keys sent while a question about the network has its yes in focus - or while what has the keys could not be read - stopped before they are sent.
    param([Parameter(Mandatory)] [string] $What)
    $look = if (-not (Test-MenoRealHands)) { Read-Part { Read-PageFocus } } else { Read-Part {
        $el = [System.Windows.Automation.AutomationElement]::FocusedElement
        if (-not $el) { throw "UI Automation gave nothing for what has the keys" }
        [pscustomobject]@{ Chain = (Get-UiaChain $el) }
    } }
    Assert-NotNetworkYes -Look $look -What $What
}

function Invoke-MenoHeldPress {
    <#
      .SYNOPSIS
      A press with a key held, as a hand makes it: the pointer there, the key
      down -LeadMs before the button, held through the press, let go -TailMs
      after it (Control is Shortcut's key here).
    #>
    param(
        [Parameter(Mandatory)] [int] $X, [Parameter(Mandatory)] [int] $Y,
        [ValidateSet("Shortcut", "Shift", "Alt", "Control")] [string[]] $Hold = @("Control"),
        [ValidateRange(0, 5000)] [int] $LeadMs = 250,
        [ValidateRange(0, 5000)] [int] $PressMs = 80,
        [ValidateRange(0, 5000)] [int] $TailMs = 150,
        [switch] $Right
    )
    $p = Get-HandPoint $X $Y
    Assert-NotYesAt -At $p -What "a held press"
    Move-Hand $p
    Start-Sleep -Milliseconds 80
    $keys = Get-HeldKeys $Hold
    Set-HandKeys $keys $false
    try {
        Start-Sleep -Milliseconds $LeadMs
        Push-Hand $p $Right
        try { Start-Sleep -Milliseconds $PressMs } finally { Pop-Hand $p $Right }
        Start-Sleep -Milliseconds $TailMs
    } finally { Set-HandKeys $keys $true }
    Start-Sleep -Milliseconds 120
}

function Get-MenoMenu {
    # (as Find-MenoPart)
    param([double] $TimeoutSec)
    throw "Get-MenoMenu is on a Mac only"
}

function Get-MenoPartAt {
    # (what UI Automation gives for any point is Tauri's pane for its resize borders)
    param([int] $X, [int] $Y)
    throw "Get-MenoPartAt is on a Mac only"
}

function Set-MenoClipboard {
    # (as MenoGui.macOS.psm1's)
    param([Parameter(Mandatory)] [AllowEmptyString()] [string] $Text)
    Write-MenoClipboard -Text $Text -Read { [NativeGui]::GetClipboardSequenceNumber() }
}

function Confirm-MenoCopy {
    # The clipboard as it stands is this run's: after a copy the run waited for itself (Send-MenoShortcut C -NoClaim).
    Set-MenoClipboardMine -Count ([NativeGui]::GetClipboardSequenceNumber())
}

function Restore-MenoClipboard {
    # run.ps1's, as a run ends: the person's clipboard put back (MenoHands.psm1).
    Restore-PersonClipboard -Read { [NativeGui]::GetClipboardSequenceNumber() }
}

function Invoke-MenoPaste {
    param([Parameter(Mandatory)] [AllowEmptyString()] [string] $Text)
    Use-MenoClipboard {
        Set-MenoClipboard -Text $Text
        Send-MenoShortcut V
    }
}

function Invoke-MenoCopy {
    param([switch] $Cut, [scriptblock] $By, [double] $TimeoutSec = 5)
    $do = if ($By) { $By } elseif ($Cut) { { Send-ShortcutKeys X } } else { { Send-ShortcutKeys C } }
    Invoke-MenoClipboardCopy -Read { [NativeGui]::GetClipboardSequenceNumber() } -By $do -Text -TimeoutMs ([int]($TimeoutSec * 1000))
}

function Invoke-WinClick([int] $X, [int] $Y, [int] $Count, [bool] $Right) {
    $p = Get-HandPoint $X $Y
    Assert-NotYesAt -At $p -What "a click"
    Move-Hand $p
    for ($i = 1; $i -le $(if ($Right) { 1 } else { $Count }); $i++) {
        if ($i -gt 1) { Start-Sleep -Milliseconds 90 }
        Push-Hand $p $Right $i
        try { Start-Sleep -Milliseconds 30 } finally { Pop-Hand $p $Right $i }
    }
    Start-Sleep -Milliseconds 120
}

function Invoke-MenoDrag {
    <#
      .SYNOPSIS
      Press, travel, release - with the travel broken into steps.

      .DESCRIPTION
      A jump straight from one point to the other is a single pointermove, and
      the editor asks for several: it waits a few pixels before it calls a
      press a drag at all, and the preview it draws follows the moves rather
      than the release.

      -Count says which click of a double or triple one the press is, for
      the page, which is told it; Windows counts a real hand's itself.

      -Hold names the modifier keys held through it, as Invoke-MenoClick's;
      -Via, points it passes through on its way, @(@(x, y), ...) - a lasso's;
      -PressMs, how long the button is held still before it travels: 600
      makes the press a long press.
    #>
    param(
        [Parameter(Mandatory)] [int] $FromX, [Parameter(Mandatory)] [int] $FromY,
        [Parameter(Mandatory)] [int] $ToX, [Parameter(Mandatory)] [int] $ToY,
        [int] $Steps = 12,
        [int] $StepMs = 25,
        [int] $PressMs = 80,
        [int] $Count = 1,
        [scriptblock] $AtStep,
        [switch] $Right,
        [ValidateSet("Shortcut", "Shift", "Alt", "Control")] [string[]] $Hold = @(),
        [int[][]] $Via = @()
    )
    $path = Get-DragPath $FromX $FromY $Via $ToX $ToY $Steps
    $keys = Get-HeldKeys $Hold
    Set-HandKeys $keys $false
    try { Invoke-WinDrag $FromX $FromY $ToX $ToY $path $StepMs $PressMs $AtStep $Right $Count } finally { Set-HandKeys $keys $true }
}

function Get-DragPath {
    # The points a drag passes through, in client coordinates: -Steps of them
    # on each leg, from the start through each of -Via to the end.
    param([int] $FromX, [int] $FromY, [int[][]] $Via, [int] $ToX, [int] $ToY, [int] $Steps)
    $corners = @(, @($FromX, $FromY)) + @($Via | Where-Object { $_ }) + @(, @($ToX, $ToY))
    $path = @()
    for ($k = 1; $k -lt $corners.Count; $k++) {
        $p = $corners[$k - 1]; $q = $corners[$k]
        for ($i = 1; $i -le $Steps; $i++) {
            $t = $i / $Steps
            $path += , @([int]($p[0] + ($q[0] - $p[0]) * $t), [int]($p[1] + ($q[1] - $p[1]) * $t))
        }
    }
    return , $path
}

function Invoke-WinDrag([int] $FromX, [int] $FromY, [int] $ToX, [int] $ToY, $path, [int] $StepMs, [int] $PressMs, [scriptblock] $AtStep, [bool] $Right, [int] $Count = 1) {
    $a = Get-HandPoint $FromX $FromY
    $b = Get-HandPoint $ToX $ToY
    # (where the button goes down and where it comes up)
    Assert-NotYesAt -At $a -What "a drag's press"
    Assert-NotYesAt -At $b -What "a drag's end"
    Move-Hand $a
    Start-Sleep -Milliseconds 80
    Push-Hand $a $Right $Count
    # (let go whatever happened on the way: a button left down is down for every program)
    try {
        Start-Sleep -Milliseconds $PressMs
        for ($i = 1; $i -le $path.Count; $i++) {
            Move-Hand (Get-HandPoint $path[$i - 1][0] $path[$i - 1][1])
            Start-Sleep -Milliseconds $StepMs
            if ($AtStep) { & $AtStep $i }
        }
    } finally { Pop-Hand $b $Right $Count }
    Start-Sleep -Milliseconds 200
}

function Move-MenoPointer {
    <#
      .SYNOPSIS
      Put the pointer over a point and leave it there: hover.

      .DESCRIPTION
      It arrives from a few pixels to the left, so the page sees a move over
      the point rather than a pointer that was simply found there.
    #>
    param([Parameter(Mandatory)] [int] $X, [Parameter(Mandatory)] [int] $Y)
    $p = Get-HandPoint $X $Y
    Move-Hand @{ X = $p.X - 4; Y = $p.Y }
    Start-Sleep -Milliseconds 60
    Move-Hand $p
    Start-Sleep -Milliseconds 200
}

function Move-MenoPointerAlong {
    <#
      .SYNOPSIS
      Lead the pointer through points with no button down, as a hand would:
      a chain traced with the button up.

      .DESCRIPTION
      Each point is one move, straight on from the one before - not arrived
      at from the side, as Move-MenoPointer's is, which would make the way
      traced a zigzag. -AtStep is called after each, with its number: where
      a screenshot on the way goes.
    #>
    param([Parameter(Mandatory)] [int[][]] $Path, [int] $StepMs = 25, [scriptblock] $AtStep)
    for ($i = 1; $i -le $Path.Count; $i++) {
        Move-Hand (Get-HandPoint $Path[$i - 1][0] $Path[$i - 1][1])
        Start-Sleep -Milliseconds $StepMs
        if ($AtStep) { & $AtStep $i }
    }
    Start-Sleep -Milliseconds 200
}

function Invoke-MenoSwipe {
    param(
        [Parameter(Mandatory)] [int] $X, [Parameter(Mandatory)] [int] $Y,
        [int] $DX = 0, [int] $DY = 0, [int] $Steps = 10, [switch] $Held
    )
    $p = Get-HandPoint $X $Y
    # (-Held: where the pointer is, a button held down - in a drag's -AtStep)
    if (-not $Held) {
        Move-Hand $p
        Start-Sleep -Milliseconds 60
    }
    if (Test-MenoRealHands) { Invoke-RealHand "a swipe" { Assert-WinFront; [NativeGui]::Swipe($p.X, $p.Y, $DX, $DY, $Steps) } }
    else { Send-PageSwipe $p.X $p.Y $DX $DY $Steps }
    Start-Sleep -Milliseconds 200
}

function Invoke-MenoWheel {
    # Turn the wheel over a point: positive notches upwards, as a page reads a
    # turn (deltaY below 0), negative downwards. Which way that zooms is Meno's
    # Settings' to say: to zoom by what is meant, Invoke-MenoZoom (run.ps1).
    param([Parameter(Mandatory)] [int] $X, [Parameter(Mandatory)] [int] $Y, [int] $Notches = 1)
    $p = Get-HandPoint $X $Y
    Move-Hand $p
    Start-Sleep -Milliseconds 60
    # (a notch is 100 of the page's pixels)
    if (Test-MenoRealHands) { Invoke-RealHand "the wheel" { Assert-WinFront; [NativeGui]::Wheel($p.X, $p.Y, $Notches) } }
    else { Send-PageWheel $p.X $p.Y -DY (-100 * $Notches) }
    Start-Sleep -Milliseconds 200
}

function Send-MenoText {
    param([Parameter(Mandatory)] [string] $Text, [int] $CharMs = 8)
    Assert-NotYesKeys -What "typing"
    if (Test-MenoRealHands) { Send-RealText -Text $Text -CharMs $CharMs; return }
    # A character at a time, but never half of one.
    $e = [System.Globalization.StringInfo]::GetTextElementEnumerator($Text)
    while ($e.MoveNext()) {
        Send-PageChar $e.GetTextElement()
        Start-Sleep -Milliseconds $CharMs
    }
}

function Send-MenoKey {
    param([Parameter(Mandatory)] [ValidateSet("Enter", "Escape", "Tab", "Backspace", "Space", "Up", "Down", "Left", "Right", "F5", ".", "1", "2", "3")] [string] $Key, [switch] $Shift, [switch] $Shortcut)
    # (Escape answers a question no: always let through)
    if ($Key -ne "Escape") { Assert-NotYesKeys -What "the $Key key" }
    # (a digit too, alone - a bond key: docs/EDITOR-2D.md, *Bond keys*)
    $vk = @{ Enter = 0x0D; Escape = 0x1B; Tab = 0x09; Backspace = 0x08; Space = 0x20; Up = 0x26; Down = 0x28; Left = 0x25; Right = 0x27; F5 = 0x74; "." = 0xBE; "1" = 0x31; "2" = 0x32; "3" = 0x33 }[$Key]
    # (with the shortcut key, or Shift, if asked: Shift+Enter)
    $mods = @(if ($Shortcut) { 0x11 }; if ($Shift) { 0x10 })
    Send-HandKeys ([uint16[]] $mods) ([uint16] $vk)
    Start-Sleep -Milliseconds 150
}

function Send-MenoShortcut {
    <#
      .SYNOPSIS
      The platform's shortcut key - Ctrl here, Cmd on a Mac - with a letter
      or a digit, and Shift if asked: Send-MenoShortcut Z is undo. V, C and X
      as MenoGui.macOS.psm1's: V only where the clipboard is this run's, C and
      X claiming the copy unless -NoClaim.
    #>
    param([Parameter(Mandatory)] [ValidatePattern("^[A-Za-z0-9]$")] [string] $Key, [switch] $Shift, [switch] $NoClaim)
    # (a paste, a copy and a cut go by the clipboard, which is one for the computer: MenoHands.psm1)
    if ($Key -eq "V") {
        Invoke-MenoClipboardPaste -Read { [NativeGui]::GetClipboardSequenceNumber() } -Send { Send-ShortcutKeys $Key -Shift:$Shift }
    } elseif (($Key -eq "C" -or $Key -eq "X") -and -not $NoClaim) {
        Invoke-MenoClipboardCopy -Read { [NativeGui]::GetClipboardSequenceNumber() } -By { Send-ShortcutKeys $Key -Shift:$Shift }
    } else {
        # (a copy the run waits for itself: the person's kept all the same)
        if ($NoClaim) { Save-PersonClipboard }
        Send-ShortcutKeys $Key -Shift:$Shift
    }
}

function Send-ShortcutKeys {
    # Send-MenoShortcut's keys themselves.
    param([Parameter(Mandatory)] [string] $Key, [switch] $Shift)
    Assert-NotYesKeys -What "a shortcut"
    $mods = @([uint16] 0x11)                  # VK_CONTROL
    if ($Shift) { $mods += [uint16] 0x10 }    # VK_SHIFT
    # A letter's or digit's virtual key is its upper-case ASCII code.
    Send-HandKeys ([uint16[]] $mods) ([uint16][char] $Key.ToUpperInvariant())
    Start-Sleep -Milliseconds 150
}

function Wait-MenoSettled {
    <#
      .SYNOPSIS
      Wait until the drawing stops changing, rather than sleeping a guess.
      Animations here run for a few hundred milliseconds after a gesture.
    #>
    param([int] $TimeoutMs = 4000, [int] $QuietMs = 400)
    # (this run's own: two runs at once each compare their own)
    $tmp = Join-Path $env:TEMP "meno-settle-$PID"
    New-Item -ItemType Directory -Force $tmp | Out-Null
    $a = Join-Path $tmp "a.png"
    $b = Join-Path $tmp "b.png"
    $deadline = (Get-Date).AddMilliseconds($TimeoutMs)
    try {
        Save-MenoShot -Path $a | Out-Null
        while ((Get-Date) -lt $deadline) {
            Start-Sleep -Milliseconds $QuietMs
            Save-MenoShot -Path $b | Out-Null
            if ((Get-FileHash $a).Hash -eq (Get-FileHash $b).Hash) { return $true }
            Copy-Item $b $a -Force
        }
    } finally { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }
    Write-Warning "the drawing was still changing after ${TimeoutMs}ms"
    return $false
}

Export-ModuleMember -Function Get-MenoBuild, Get-MenoProfile, New-MenoHome, Assert-MenoCanStart, Reset-MenoHands, Confirm-MenoCopy, Restore-MenoClipboard, Start-MenoProcess, Close-MenoProcess, Complete-FileDialog, Complete-SaveDialog,
    Get-MenoWindow, Set-MenoWindow, Get-ClientOrigin, Get-ClientSize,
    ConvertTo-Screen, Find-MenoPart, Get-MenoPartsLike, Get-MenoVersion, Save-MenoShot, Invoke-MenoClick, Invoke-MenoDrag, Move-MenoPointer, Move-MenoPointerAlong, Invoke-MenoWheel, Invoke-MenoSwipe,
    Send-MenoText, Send-MenoKey, Send-MenoShortcut, Set-MenoHeldKeys, Wait-MenoSettled,
    Invoke-MenoHeldPress, Get-MenoMenu, Get-MenoPartAt, Set-MenoClipboard, Invoke-MenoPaste, Invoke-MenoCopy
