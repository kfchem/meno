# Meno's page worked through its own debugging port, so that a run on
# Windows needs neither the mouse nor the keyboard of the person at the
# computer: WebView2 opens the port on this computer alone (127.0.0.1) where
# it is started with --remote-debugging-port, and takes the pointer, the
# keys and pictures of the page there (the DevTools protocol: Input, Page,
# Runtime). What is pressed goes to that page and to nothing else, wherever
# the real pointer is and whichever program is in front.
#
# Nothing of a desktop in here: tests/page.tests.ps1 has a stand-in for the
# page. Points are pixels of the window's own shot, as every verb's are, and
# made the page's (CSS) at the last moment.

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# (a call to the page: a method and what it is given, and what came back)
$script:Call = $null
$script:Socket = $null
$script:CallNo = 0
$script:Scale = 0.0
# (what is held down now, as each event must say: modifiers Alt 1, Ctrl 2, Shift 8; buttons left 1, right 2)
$script:Mods = 0
$script:Buttons = 0

function Get-FreePort {
    # A port free on this computer now, for a page of the run's own.
    $l = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
    $l.Start()
    try { return $l.LocalEndpoint.Port } finally { $l.Stop() }
}

function Assert-OwnPort {
    # Stop unless the program that listens on the port (-Owner, its id) is the started process or one of its own (-Family): another program may have taken it.
    param([int] $Port, [int[]] $Owner = @(), [int[]] $Family = @())
    $mine = @($Owner | Where-Object { $_ -gt 0 -and $Family -contains $_ })
    if ($Owner.Count -and $mine.Count -eq $Owner.Count) { return }
    $whose = if ($Owner.Count) { "pid $($Owner -join ', ')" } else { "no program that could be told" }
    throw "the debugging port $Port is not the started Meno's but of ${whose}: nothing was sent to it"
}

function Set-PageCall {
    # How the page is called (-Call: a method, what it is given), its scale read afresh and nothing held.
    param([AllowNull()] [scriptblock] $Call)
    $script:Call = $Call; $script:Scale = 0.0; $script:Mods = 0; $script:Buttons = 0
}

function Test-PageOpen { return $null -ne $script:Call }

function Read-PageList([int] $Port, [int] $TimeoutMs = 5000) {
    # What the debugging port says it has open. Asked of this computer directly, whatever proxy the person has set (Windows PowerShell's Invoke-RestMethod cannot be told so).
    $ask = [System.Net.WebRequest]::CreateHttp("http://127.0.0.1:$Port/json/list")
    $ask.Proxy = $null
    $ask.Timeout = $TimeoutMs
    $ask.ReadWriteTimeout = $TimeoutMs
    $said = $ask.GetResponse()
    try {
        $text = [System.IO.StreamReader]::new($said.GetResponseStream(), [System.Text.Encoding]::UTF8)
        try { $list = $text.ReadToEnd() | ConvertFrom-Json } finally { $text.Dispose() }
    } finally { $said.Dispose() }
    # (each by itself: Windows PowerShell gives a list read from JSON as one thing)
    return $list | ForEach-Object { $_ }
}

function Connect-MenoPage {
    <#
      .SYNOPSIS
      Meno's page on its debugging port, waited for up to -TimeoutSec, and
      told to act as in front though its window is not (its caret, its focus).
    #>
    param([Parameter(Mandatory)] [int] $Port, [double] $TimeoutSec = 30)
    Disconnect-MenoPage
    $until = [DateTime]::UtcNow.AddSeconds($TimeoutSec)
    $page = $null
    while (-not $page) {
        # (the app's page: not a DevTools window, nor a worker)
        try { $page = @(Read-PageList $Port | Where-Object { $_.type -eq "page" -and $_.url -match "^(https?|tauri):" })[0] } catch { $page = $null }
        if ($page) { break }
        if ([DateTime]::UtcNow -ge $until) { throw "Meno's page did not answer on its debugging port ($Port) in $TimeoutSec s" }
        Start-Sleep -Milliseconds 250
    }
    $ws = [System.Net.WebSockets.ClientWebSocket]::new()
    $ws.Options.Proxy = $null
    $cancel = [System.Threading.CancellationTokenSource]::new(10000)
    try { $null = $ws.ConnectAsync([Uri]$page.webSocketDebuggerUrl, $cancel.Token).GetAwaiter().GetResult() } finally { $cancel.Dispose() }
    $script:Socket = $ws
    Set-PageCall -Call { param($method, $given) Send-PageSocket $method $given }
    $null = Invoke-Page "Emulation.setFocusEmulationEnabled" @{ enabled = $true }
}

function Disconnect-MenoPage {
    if ($script:Socket) { $script:Socket.Dispose(); $script:Socket = $null }
    Set-PageCall -Call $null
}

function Read-PageAnswer([string] $Text) {
    # An answer of the page's as an object. A picture's text goes round the reading of the JSON, which Windows PowerShell may refuse past some 2 million characters.
    $from = '"result":{"data":"'
    $at = $Text.IndexOf($from, [System.StringComparison]::Ordinal)
    # (only in an answer that begins so: elsewhere it may be words in a text of the page's)
    if ($at -lt 0 -or $at -gt 40) { return $Text | ConvertFrom-Json }
    $at += $from.Length
    $end = $Text.IndexOf('"', $at)
    if ($end -lt 0) { return $Text | ConvertFrom-Json }
    $answer = $Text.Remove($at, $end - $at) | ConvertFrom-Json
    # (base64 holds nothing JSON must escape, but may have its slashes escaped)
    $answer.result.data = $Text.Substring($at, $end - $at).Replace("\/", "/")
    return $answer
}

function Send-PageSocket([string] $Method, $Given, [int] $TimeoutMs = 20000) {
    # A call sent on the socket and its own answer waited for, others' passed over; no answer in time ends the connection and the run.
    $script:CallNo++
    $id = $script:CallNo
    $bytes = [System.Text.Encoding]::UTF8.GetBytes((ConvertTo-Json @{ id = $id; method = $Method; params = $Given } -Depth 8 -Compress))
    $cancel = [System.Threading.CancellationTokenSource]::new($TimeoutMs)
    try {
        $null = $script:Socket.SendAsync([ArraySegment[byte]]::new($bytes), [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $cancel.Token).GetAwaiter().GetResult()
        $buffer = [byte[]]::new(1MB)
        while ($true) {
            $all = [System.IO.MemoryStream]::new()
            do {
                $r = $script:Socket.ReceiveAsync([ArraySegment[byte]]::new($buffer), $cancel.Token).GetAwaiter().GetResult()
                if ($r.MessageType -eq [System.Net.WebSockets.WebSocketMessageType]::Close) { throw "the page closed its debugging port" }
                $all.Write($buffer, 0, $r.Count)
            } while (-not $r.EndOfMessage)
            $answer = Read-PageAnswer ([System.Text.Encoding]::UTF8.GetString($all.ToArray()))
            if ($answer.PSObject.Properties["id"] -and $answer.id -eq $id) { return $answer }
        }
    } catch {
        if ($cancel.IsCancellationRequested) { throw "Meno's page gave no answer to $Method in $($TimeoutMs / 1000) s" }
        throw
    } finally { $cancel.Dispose() }
}

function Invoke-Page {
    # A call to the page and its result; one the page refuses stops the run.
    param([Parameter(Mandatory)] [string] $Method, [hashtable] $Given = @{})
    if (-not $script:Call) { throw "Meno's page is not connected: Start-Meno first" }
    $answer = & $script:Call $Method $Given
    if ($answer.PSObject.Properties["error"] -and $answer.error) { throw "Meno's page refused ${Method}: $($answer.error.message)" }
    if ($answer.PSObject.Properties["result"]) { return $answer.result }
}

function Read-Page {
    # What an expression is in the page.
    param([Parameter(Mandatory)] [string] $Expression)
    $r = Invoke-Page "Runtime.evaluate" @{ expression = $Expression; returnByValue = $true; awaitPromise = $true }
    if ($r.PSObject.Properties["exceptionDetails"] -and $r.exceptionDetails) { throw "Meno's page could not be read: $($r.exceptionDetails.text)" }
    if ($r.result.PSObject.Properties["value"]) { return $r.result.value }
}

function Get-PageScale {
    # A shot's pixels to one of the page's (CSS): 1.75 on a display at 175%.
    if ($script:Scale -le 0) {
        $k = [double](Read-Page "window.devicePixelRatio")
        if ($k -le 0) { throw "Meno's page gave no scale" }
        $script:Scale = $k
    }
    return $script:Scale
}

function Reset-PageScale { $script:Scale = 0.0 }

function Save-PageShot {
    # The page's picture, in the display's own pixels, whatever covers the window.
    param([Parameter(Mandatory)] [string] $Path)
    $r = Invoke-Page "Page.captureScreenshot" @{ format = "png" }
    $dir = Split-Path -Parent $Path
    if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }
    [System.IO.File]::WriteAllBytes($Path, [Convert]::FromBase64String($r.data))
    return $Path
}

# --- what the guard reads (MenoConsent.psm1) ----------------------------------------

# (a part's name as Accessibility would say it, and its role, a button's as UI Automation has it)
$script:NameJs = 'const nm=e=>{const by=e.getAttribute("aria-labelledby");const t=by?by.split(/\s+/).map(i=>document.getElementById(i)?.textContent??"").join(" "):e.getAttribute("aria-label")||e.textContent||e.value||e.title||"";return String(t).replace(/\s+/g," ").trim()};const isB=e=>e.tagName==="BUTTON"||e.getAttribute("role")==="button"||(e.tagName==="INPUT"&&/^(button|submit)$/.test(e.type));'

function Read-PageButtonsNow {
    # Every button of the page that is drawn, with where it is in shot pixels, and whether the page holds anything: Read-PageButtons' reading.
    $k = Get-PageScale
    $json = Read-Page ('(()=>{' + $script:NameJs + 'const b=[...document.querySelectorAll("button,[role=button],input[type=button],input[type=submit]")].filter(e=>e.getClientRects().length||getComputedStyle(e).display==="contents").map(e=>{const r=e.getBoundingClientRect();return{Name:nm(e),X:r.x,Y:r.y,Width:r.width,Height:r.height}});return JSON.stringify({Page:!!(document.body&&document.body.childElementCount),Buttons:b})})()')
    $read = $json | ConvertFrom-Json
    foreach ($b in @($read.Buttons)) { $b.X *= $k; $b.Y *= $k; $b.Width *= $k; $b.Height *= $k }
    return $read
}

function Read-PageFocus {
    # What has the keys in the page, as the guard takes it: its chain of "role<TAB>name", itself first.
    $json = Read-Page ('(()=>{' + $script:NameJs + 'const c=[];for(let e=document.activeElement;e&&c.length<6;e=e.parentElement)c.push((isB(e)?"Button":e.tagName)+"\t"+(isB(e)?nm(e):""));return JSON.stringify({Chain:c})})()')
    $read = $json | ConvertFrom-Json
    return [pscustomobject]@{ Chain = @($read.Chain) }
}

# --- the pointer and the keys --------------------------------------------------------

function Send-PageMouse {
    param([Parameter(Mandatory)] [string] $Type, [double] $X, [double] $Y, [string] $Button = "none", [int] $Count = 0, [hashtable] $More = @{})
    $k = Get-PageScale
    $null = Invoke-Page "Input.dispatchMouseEvent" (@{ type = $Type; x = $X / $k; y = $Y / $k; button = $Button; buttons = $script:Buttons; clickCount = $Count; modifiers = $script:Mods } + $More)
}

function Move-PageMouse { param([double] $X, [double] $Y) Send-PageMouse -Type mouseMoved -X $X -Y $Y -Button $(if ($script:Buttons -band 1) { "left" } elseif ($script:Buttons -band 2) { "right" } else { "none" }) }

function Set-PageButton {
    # A button pressed, or let go (-Up); -Count which click of a double or triple one it is.
    param([double] $X, [double] $Y, [switch] $Right, [switch] $Up, [int] $Count = 1)
    $bit = if ($Right) { 2 } else { 1 }
    $script:Buttons = if ($Up) { $script:Buttons -band (-bnot $bit) } else { $script:Buttons -bor $bit }
    Send-PageMouse -Type $(if ($Up) { "mouseReleased" } else { "mousePressed" }) -X $X -Y $Y -Button $(if ($Right) { "right" } else { "left" }) -Count $Count
}

function Send-PageWheel {
    # The wheel over a point: what the page is given as deltaX and deltaY (down and right positive).
    param([double] $X, [double] $Y, [double] $DX = 0, [double] $DY = 0)
    Send-PageMouse -Type mouseWheel -X $X -Y $Y -More @{ deltaX = $DX; deltaY = $DY }
}

function Send-PageSwipe {
    # Two fingers' stroke: a first step of a pixel or two, as a touchpad's begins (lib/input/wheel.ts tells it from a wheel by that), then the way in steps.
    param([double] $X, [double] $Y, [int] $DX, [int] $DY, [int] $Steps)
    if ($DY) { Send-PageWheel $X $Y -DY (2 * [Math]::Sign($DY)) } elseif ($DX) { Send-PageWheel $X $Y -DX (2 * [Math]::Sign($DX)) }
    Start-Sleep -Milliseconds 16
    for ($i = 0; $i -lt $Steps; $i++) { Send-PageWheel $X $Y -DX ($DX / $Steps) -DY ($DY / $Steps); Start-Sleep -Milliseconds 16 }
}

# A key's name, its code on the keyboard, and what it types, by its virtual key.
$script:Keys = @{
    0x0D = @("Enter", "Enter", "`r"); 0x1B = @("Escape", "Escape", ""); 0x09 = @("Tab", "Tab", ""); 0x08 = @("Backspace", "Backspace", ""); 0x20 = @(" ", "Space", " ")
    0x26 = @("ArrowUp", "ArrowUp", ""); 0x28 = @("ArrowDown", "ArrowDown", ""); 0x25 = @("ArrowLeft", "ArrowLeft", ""); 0x27 = @("ArrowRight", "ArrowRight", ""); 0x74 = @("F5", "F5", "")
    0x10 = @("Shift", "ShiftLeft", ""); 0x11 = @("Control", "ControlLeft", ""); 0x12 = @("Alt", "AltLeft", ""); 0xBE = @(".", "Period", ".")
}
$script:ModBits = @{ 0x12 = 1; 0x11 = 2; 0x10 = 8 }

function Set-PageKey {
    # A key pressed, or let go (-Up), by its virtual key; a modifier stays in what follows until it is let go.
    param([Parameter(Mandatory)] [int] $Vk, [switch] $Up)
    if ($script:ModBits.ContainsKey($Vk)) { $script:Mods = if ($Up) { $script:Mods -band (-bnot $script:ModBits[$Vk]) } else { $script:Mods -bor $script:ModBits[$Vk] } }
    $shift = [bool]($script:Mods -band 8)
    $k = if ($Vk -eq 0xBE -and $shift) { @(">", "Period", ">") }
         elseif ($script:Keys.ContainsKey($Vk)) { $script:Keys[$Vk] }
         elseif ($Vk -ge 0x30 -and $Vk -le 0x39) { @("$([char]$Vk)", "Digit$([char]$Vk)", "$([char]$Vk)") }
         elseif ($Vk -ge 0x41 -and $Vk -le 0x5A) { $c = if ($shift) { "$([char]$Vk)" } else { "$([char]$Vk)".ToLowerInvariant() }; @($c, "Key$([char]$Vk)", $c) }
         else { throw "no key $Vk is known here" }
    $given = @{ key = $k[0]; code = $k[1]; windowsVirtualKeyCode = $Vk; nativeVirtualKeyCode = $Vk; modifiers = $script:Mods }
    # (what a key types it types alone or with Shift; with Ctrl or Alt it is a shortcut)
    if (-not $Up -and $k[2] -and -not ($script:Mods -band 3)) { $given.text = $k[2]; $given.unmodifiedText = $k[2] }
    $given.type = if ($Up) { "keyUp" } elseif ($given.ContainsKey("text")) { "keyDown" } else { "rawKeyDown" }
    $null = Invoke-Page "Input.dispatchKeyEvent" $given
}

function Send-PageChord {
    # Modifiers down in order, the key, and the modifiers up in reverse, whatever happens between.
    param([int[]] $Modifiers = @(), [Parameter(Mandatory)] [int] $Vk)
    try {
        foreach ($m in $Modifiers) { Set-PageKey $m }
        Set-PageKey $Vk
        Set-PageKey $Vk -Up
    } finally { for ($i = $Modifiers.Count - 1; $i -ge 0; $i--) { Set-PageKey $Modifiers[$i] -Up } }
}

function Send-PageChar {
    # One character typed, as a keyboard of any layout gives it.
    param([Parameter(Mandatory)] [string] $Text)
    if ($Text -eq "`n" -or $Text -eq "`r") { Send-PageChord -Vk 0x0D; return }
    $null = Invoke-Page "Input.dispatchKeyEvent" @{ type = "keyDown"; key = $Text; text = $Text; unmodifiedText = $Text; modifiers = $script:Mods }
    $null = Invoke-Page "Input.dispatchKeyEvent" @{ type = "keyUp"; key = $Text; modifiers = $script:Mods }
}

Export-ModuleMember -Function Get-FreePort, Assert-OwnPort, Set-PageCall, Test-PageOpen, Connect-MenoPage, Disconnect-MenoPage, Invoke-Page, Read-Page, Get-PageScale, Reset-PageScale, Save-PageShot,
    Read-PageButtonsNow, Read-PageFocus, Move-PageMouse, Set-PageButton, Send-PageWheel, Send-PageSwipe, Set-PageKey, Send-PageChord, Send-PageChar
