# Meno's page worked through its debugging port (MenoPage.psm1): what is sent
# for a press, a key and a turn of the wheel, what the guard is given to read,
# and the connection itself - with a stand-in for the page, and a small server
# of the test's own in place of the web view, on this computer alone. Run by
# hand on either desktop (no app is started):
#   pwsh -NoProfile -NonInteractive -File scripts/gui/tests/page.tests.ps1
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$gui = Join-Path $PSScriptRoot ".."
Import-Module (Join-Path $gui "MenoPage.psm1") -Force
Import-Module (Join-Path $gui "MenoConsent.psm1") -Force
Import-Module (Join-Path $gui "MenoOwn.psm1") -Force

$failed = 0
function Check([string] $what, $got, $want) {
    if ("$got" -ceq "$want") { Write-Host "  ok    $what" }
    else { Write-Host "  FAIL  $what - got '$got', want '$want'"; $script:failed++ }
}
function Stops([scriptblock] $do) { try { $null = & $do; "" } catch { "$($_.Exception.Message)" } }

# (the page: on a display at 200%, showing what $script:page says)
$script:sent = @()
$script:page = '{"Page":true,"Buttons":[]}'
$script:focus = '{"Chain":[]}'
$standIn = {
    param($method, $given)
    if ($method -eq "Runtime.evaluate") {
        $v = if ($given.expression -eq "window.devicePixelRatio") { 2 } elseif ($given.expression -like "*activeElement*") { $script:focus } else { $script:page }
        return [pscustomobject]@{ id = 1; result = [pscustomobject]@{ result = [pscustomobject]@{ value = $v } } }
    }
    $script:sent += [pscustomobject]$given
    [pscustomobject]@{ id = 1; result = [pscustomobject]@{} }
}
function Said([string[]] $Names) { $r = ($script:sent | ForEach-Object { $e = $_; ($Names | ForEach-Object { if ($e.PSObject.Properties[$_]) { "$($e.$_)" } else { "-" } }) -join " " }) -join "; "; $script:sent = @(); $r }

Write-Host "nothing sent without a page"
Set-PageCall -Call $null
Check "a press with no page connected stops" ((Stops { Set-PageButton 10 10 }) -like "*not connected*") $true

Write-Host "the pointer"
Set-PageCall -Call $standIn
Move-PageMouse 200 100
Set-PageButton 200 100
Move-PageMouse 300 100
Set-PageButton 300 100 -Up
Check "a drag, in the page's own pixels, its button said on the way" (Said type, x, y, button, buttons) "mouseMoved 100 50 none 0; mousePressed 100 50 left 1; mouseMoved 150 50 left 1; mouseReleased 150 50 left 0"
Set-PageButton 200 100 -Count 2; Set-PageButton 200 100 -Count 2 -Up
Check "a double-click's second press says so" (Said type, clickCount) "mousePressed 2; mouseReleased 2"
Set-PageButton 200 100 -Right; Set-PageButton 200 100 -Right -Up
Check "the right button" (Said type, button, buttons) "mousePressed right 2; mouseReleased right 0"
Send-PageWheel 200 100 -DY -100
Check "the wheel" (Said type, x, deltaX, deltaY) "mouseWheel 100 0 -100"
Send-PageSwipe 200 100 0 60 3
Check "a swipe begins as fingers do, with a small step" (Said deltaY) "2; 20; 20; 20"

Write-Host "the keys"
Set-PageKey 0x10; Set-PageButton 200 100; Set-PageButton 200 100 -Up; Set-PageKey 0x10 -Up; Set-PageButton 200 100; Set-PageButton 200 100 -Up
Check "a key held is said by the presses under it, and no longer once let go" (Said type, modifiers) "rawKeyDown 8; mousePressed 8; mouseReleased 8; keyUp 0; mousePressed 0; mouseReleased 0"
Send-PageChord -Vk 0x0D
Check "Return types a return" (($script:sent | ForEach-Object { $_.type }) -join " ") "keyDown keyUp"
Check "as a page reads one" ($script:sent[0].text -eq "`r") $true
$script:sent = @()
Send-PageChord -Modifiers 0x11, 0x10 -Vk 0x53
Check "a shortcut types nothing, its keys let go in reverse" (Said type, key, code, modifiers, text) "rawKeyDown Control ControlLeft 2 -; rawKeyDown Shift ShiftLeft 10 -; rawKeyDown S KeyS 10 -; keyUp S KeyS 10 -; keyUp Shift ShiftLeft 2 -; keyUp Control ControlLeft 0 -"
Send-PageChord -Vk 0x31
Check "a digit alone types itself" (Said type, key, text) "keyDown 1 1; keyUp 1 -"
$null = Stops { Send-PageChord -Modifiers 0x11 -Vk 0xFF }
Check "a key not known: the one held is let go all the same" (Said type, key) "rawKeyDown Control; keyUp Control"
Send-PageChar ([char]0x00E9)
Check "a character of any layout" (Said type, text, modifiers) "keyDown $([char]0x00E9) 0; keyUp - 0"

Write-Host "what the guard reads"
$script:page = '{"Page":true,"Buttons":[{"Name":"Not now","X":10,"Y":10,"Width":40,"Height":20},{"Name":"Allow and download","X":100,"Y":10,"Width":60,"Height":20}]}'
$look = Read-PageButtons -Read { Read-PageButtonsNow }
Check "a press on the yes stops, in the shot's pixels" ((Stops { Assert-NotPressingYes -Look $look -At @{ X = 250; Y = 40 } -What "a click" }) -like "*for the person at the computer*") $true
Check "one on the no goes" (Stops { Assert-NotPressingYes -Look $look -At @{ X = 50; Y = 40 } -What "a click" }) ""
$script:page = '{"Page":false,"Buttons":[]}'
Check "a page with nothing in it yet stops it" ((Stops { Assert-NotPressingYes -Look (Read-PageButtons -TimeoutMs 50 -StepMs 10 -Read { Read-PageButtonsNow }) -At @{ X = 1; Y = 1 } -What "a click" }) -like "*could not be read*nothing was sent.") $true
$script:focus = '{"Chain":["SPAN\t","Button\tAllow and download"]}'
Check "a key while the yes has the keys stops" ((Stops { Assert-NotNetworkYes -Look (Read-Part { Read-PageFocus }) -What "the Enter key" }) -like "*for the person at the computer*") $true
$script:focus = '{"Chain":["INPUT\t","DIV\t"]}'
Check "one into a field goes" (Stops { Assert-NotNetworkYes -Look (Read-Part { Read-PageFocus }) -What "typing" }) ""
Set-PageCall -Call { param($method, $given) [pscustomobject]@{ id = 1; error = [pscustomobject]@{ message = "no" } } }
Check "a page that refuses is not read as no question" ((Stops { Assert-NotNetworkYes -Look (Read-Part { Read-PageFocus }) -What "typing" }) -like "*could not be read*") $true
Check "and a call it refuses stops the run" ((Stops { Invoke-Page "Input.dispatchKeyEvent" }) -like "*refused Input.dispatchKeyEvent: no") $true

Write-Host "an answer read"
$m = Get-Module MenoPage
function Answer([string] $Text) { & $m { param($t) Read-PageAnswer $t } $Text }
$a = Answer '{"id":7,"result":{"data":"ab\/c\/d=="}}'
Check "a picture's text, its escaped slashes slashes" "$($a.id) $($a.result.data)" "7 ab/c/d=="
$a = Answer '{"id":123456,"result":{"data":""}}'
Check "an empty one" "$($a.id) [$($a.result.data)]" "123456 []"
$text = '{"id":8,"result":{"result":{"type":"string","value":"it says \"result\":{\"data\":\"x\"}"}}}'
Check "the same words in a page's own text are left as they are" (Answer $text).result.result.value 'it says "result":{"data":"x"}'
$a = Answer '{"method":"Page.event","params":{"text":"a text of some length before it","result":{"data":"x"}},"result":{"data":"\u0041"}}'
Check "and an answer that does not begin with a picture is read as it is" $a.result.data "A"

Write-Host "whose port it is"
Check "the started Meno's web view's" (Stops { Assert-OwnPort -Port 9 -Owner 42 -Family 40, 42 }) ""
Check "another program's: nothing is sent" ((Stops { Assert-OwnPort -Port 9 -Owner 43 -Family 40, 42 }) -like "*but of pid 43: nothing was sent to it") $true
Check "one of its and one not" ((Stops { Assert-OwnPort -Port 9 -Owner 42, 43 -Family 40, 42 }) -like "*nothing was sent*") $true
Check "nobody's that could be told" ((Stops { Assert-OwnPort -Port 9 -Owner @() -Family 40, 42 }) -like "*nothing was sent*") $true

Write-Host "the connection"
$dir = Join-Path ([System.IO.Path]::GetTempPath()) "meno-page-$PID"
New-Item -ItemType Directory -Force $dir | Out-Null
$port = Get-FreePort
$server = $null
try {
    # (a web view's port as DevTools has it: its pages listed, a socket to each; an event sent before each answer, and none to "Test.silent")
    [System.IO.File]::WriteAllText((Join-Path $dir "server.ps1"), @'
param([int] $Port, [string] $Ready)
$ErrorActionPreference = "Stop"
$l = [System.Net.HttpListener]::new(); $l.Prefixes.Add("http://127.0.0.1:$Port/"); $l.Start()
Set-Content $Ready 1
$end = [DateTime]::UtcNow.AddSeconds(60)
while ([DateTime]::UtcNow -lt $end) {
    $next = $l.GetContextAsync()
    while (-not $next.Wait(200)) { if ([DateTime]::UtcNow -ge $end) { exit } }
    $c = $next.Result
    if (-not $c.Request.IsWebSocketRequest) {
        $b = [Text.Encoding]::UTF8.GetBytes("[{`"type`":`"worker`",`"url`":`"http://tauri.localhost/w.js`",`"webSocketDebuggerUrl`":`"ws://127.0.0.1:$Port/no`"},{`"type`":`"page`",`"url`":`"http://tauri.localhost/`",`"webSocketDebuggerUrl`":`"ws://127.0.0.1:$Port/page`"}]")
        $c.Response.ContentType = "application/json"; $c.Response.OutputStream.Write($b, 0, $b.Length); $c.Response.Close(); continue
    }
    $ws = $c.AcceptWebSocketAsync([NullString]::Value).GetAwaiter().GetResult().WebSocket
    $none = [Threading.CancellationToken]::None; $buf = [byte[]]::new(65536)
    while ($ws.State -eq "Open" -and [DateTime]::UtcNow -lt $end) {
        $got = $ws.ReceiveAsync([ArraySegment[byte]]::new($buf), $none)
        while (-not $got.Wait(200)) { if ([DateTime]::UtcNow -ge $end) { exit } }
        if ($got.Result.MessageType -eq "Close") { break }
        $m = [Text.Encoding]::UTF8.GetString($buf, 0, $got.Result.Count) | ConvertFrom-Json
        if ($m.method -eq "Test.silent") { continue }
        # (a picture, larger than Windows PowerShell reads as JSON; its first characters say it is whole)
        if ($m.method -eq "Test.picture") { $answer = '{"id":' + $m.id + ',"result":{"data":"iVBOR' + ("A" * 5000000) + '=="}}' }
        else { $answer = @{ id = $m.id; result = @{ method = $m.method; long = ("x" * 200000) } } | ConvertTo-Json -Compress -Depth 5 }
        foreach ($t in '{"method":"Page.event","params":{}}', $answer) { $ws.SendAsync([ArraySegment[byte]]::new([Text.Encoding]::UTF8.GetBytes($t)), "Text", $true, $none).GetAwaiter().GetResult() | Out-Null }
    }
}
'@)
    $ready = Join-Path $dir "ready"
    $server = Start-Process (Get-Process -Id $PID).Path -ArgumentList (ConvertTo-ArgumentLine "-NoProfile", "-NonInteractive", "-File", (Join-Path $dir "server.ps1"), "-Port", $port, "-Ready", $ready) -NoNewWindow -PassThru
    $until = (Get-Date).AddSeconds(30)
    while (-not (Test-Path $ready) -and (Get-Date) -lt $until) { Start-Sleep -Milliseconds 100 }
    Check "the page among what the port lists is joined" (Stops { Connect-MenoPage -Port $port -TimeoutSec 10 }) ""
    Check "an answer is the call's own, a long one whole" "$((Invoke-Page 'Test.one').method) $((Invoke-Page 'Test.two').long.Length)" "Test.one 200000"
    $m = Get-Module MenoPage
    $big = (Invoke-Page 'Test.picture').data
    Check "a picture of 5 million characters whole" "$($big.Length) $($big.Substring(0, 6)) $($big.Substring($big.Length - 3))" "5000007 iVBORA A=="
    Check "no answer: the wait ends" ((Stops { & $m { Send-PageSocket "Test.silent" @{} 400 } }) -like "*no answer to Test.silent in 0.4 s") $true
    Disconnect-MenoPage
    Check "let go: nothing more is sent" (Test-PageOpen) $false
    $server.Kill(); $server.WaitForExit(5000) | Out-Null
    Check "no page on the port: the run stops" ((Stops { Connect-MenoPage -Port $port -TimeoutSec 0.6 }) -like "*did not answer on its debugging port*") $true
} finally {
    Disconnect-MenoPage
    if ($server -and -not $server.HasExited) { $server.Kill() }
    Remove-Item -Recurse -Force $dir -ErrorAction SilentlyContinue
}

if ($failed) { Write-Host "$failed failed"; exit 1 }
Write-Host "all passed"
