# Driving the app on a real desktop

Everything else in this repository checks the drawing without drawing it: the
layout is a pure function, so a test can ask where a line ended up and an SVG
can be rendered from the same code and compared by eye. That catches geometry,
and it caught nearly all of it.

What it cannot see is the part of the app that only exists while a pointer is
down. The preview that carries an atom under the cursor is drawn by a
different layer from the picture at rest, and that is where the regressions
have been: a cap left behind at the old position, a cap appearing where the
drawing has none, a wedge that squares off until it is dropped, bonds
vanishing at high zoom. A screenshot taken after the release shows none of it.

This harness starts the built app, works it as a hand would - pointer, wheel
and keys - and photographs the window, including in the middle of a drag. It
runs on Windows and on macOS: `run.ps1` and the scenarios are shared, and only
the module underneath them is the platform's own.

**It touches nothing but the Meno it starts.** That one runs in a home of its
own, is known by its process id, and is the only one closed, looked at or
given input; a Meno a person has open, and their settings, workspaces,
pointer, keyboard and clipboard, stay theirs (*What a run may touch*, below).

## Running one

```
npm run tauri build                          # the app under test
pwsh scripts/gui/run.ps1 -Check              # could a run start here? nothing is started
pwsh scripts/gui/run.ps1 -Scenario open-and-look
pwsh scripts/gui/run.ps1 -Scenario drag-atoms
```

On a Mac add `-RealHands` to the last two: a run there moves the real pointer
and types on the real keyboard, there being no other way, and without the
switch it says so and ends. The rest is the same on either platform; `run.ps1`
picks `MenoGui.psm1` on Windows and `MenoGui.macOS.psm1` on a Mac. On a Mac,
`pwsh` comes from `brew install powershell`.

On Windows the scripts are written for the PowerShell that comes with it,
5.1 (what has been seen there: *Known rough edges*), called so - here and
wherever `pwsh` is said below:

```
powershell -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File scripts\gui\run.ps1 -Check
```

(`-ExecutionPolicy` for that one process: a Windows not told otherwise runs no
script.) `tests/edition.tests.ps1` holds them to it, by reading them: ASCII
alone, since 5.1 reads a script in the computer's own code page - a sign in
one of Meno's labels is written by its name, `$Sign.Ellipsis` - and none of
the words, parameters or .NET members that only later ones have. A how-to page (`-Tutorial`) and a prepared home
(`-ReadyHome`) are a Mac's.

Shots land in `.gui-runs/<scenario>-<timestamp>/`, numbered in the order they
were taken. `-Out` puts them somewhere chosen, which is how two builds are
compared: run the old one into `before/`, the new one into `after/`, and diff
the pairs.

`-Exe` points at a different build - on a Mac, an `.app` bundle or a bare
executable - `-KeepOpen` leaves the app running to poke at by hand, and
`-Width`/`-Height` change the window size the scenarios are written against -
if you change it, the coordinates in them no longer mean anything.

**No prompt.** A verb missing a part of what it needs stops; still, run it
`pwsh -NoProfile -NonInteractive -File scripts/gui/run.ps1 ...` where nobody
is at the keyboard, so that PowerShell never waits at a prompt for one.

**Settings.** Each run's Meno starts in a home made for it in the run's
folder (`home`), its first questions answered no, and keeps it from one
`Start-Meno` to the next; `Start-Meno -Fresh` makes another, with nothing in
it, as someone opening Meno the first time has it. A scenario that needs
plugins is given a prepared home (*The prepared home*, below) with
`-ReadyHome <folder>`, on a Mac, and starts in a copy of it. Nothing has to be
backed up before a run or put back after it.

## What a run may touch

- **The process it started, by its id** (`MenoOwn.psm1`). Nothing is found by
  its name or its window's title. An id that has since gone to another
  process, one started at another time, is not it. On a Mac, where Launch
  Services starts the app and gives no id back, it is the one Meno whose own
  surroundings name the run's home; where none does, or two, the run stops
  and touches neither.
- **No other Meno.** On Windows only one runs in a session: a second hands
  over to the first and goes, and the run would drive the person's. So where
  one is open already the run says so and ends, with nothing started: close it
  yourself, or run where none is. On a Mac the test app runs beside it.
- **A home of its own**, never the account's, which is refused. On Windows the
  system is asked first, by a program started as Meno will be, where it keeps
  its applications' data: unless that is inside the run's home, Meno is not
  started. Once its window is up, its log and its web view's folder are
  looked for in the run's home, and the run stops where they are not made
  there. What a home does not move on Windows is said below.
- **The pointer, the keyboard and the front of the screen: only with
  `-RealHands`.** On Windows a run needs none of them. It works the page
  through its own debugging port (`MenoPage.psm1`), open to this computer
  alone while Meno runs and spoken to only where the started Meno's own web
  view is what listens on it; the window stays where it is among the others,
  and may be covered. With the switch, the run says what it is going to do and
  then uses the real ones - for what only they show, a drag from another
  program or how Windows itself counts clicks. Every verb is the same either
  way.
- **The file dialog of its own process**, told by the window's class and by
  whose it is. Another program's dialog, in front or not, is left alone, and
  the run stops with nothing typed.
- **The clipboard, put back.** What was on it before the run first wrote to it
  is kept in the run's own memory and put back as the run ends - unless
  someone else has written there since, which is then left. A run that is
  killed puts nothing back.

`tests/own.tests.ps1`, `tests/page.tests.ps1` and `tests/windows.tests.ps1`
check these with stand-ins for the processes, the windows and the page, on
either desktop and with no app started.

**What stays the account's own on Windows.** Windows gives a program started
so its folders for applications' data and local data, Documents and the
desktop in the run's home, but not these, which the test app shares with the
person's:

- **The profile folder itself**, where a program asks Windows for it rather
  than reading `USERPROFILE`. Meno asks for it in one place only
  (`src-tauri/src/folders.rs`): in a build whose configuration keeps its
  folders under `$HOME`. The configurations here name none there. A build
  that did would keep its data in the person's own profile, so none is to be
  run by this on Windows; the run stops at one, as its log is not in the
  run's home, but only once it has started.
- **The registry's part for the account.** Meno reads there which program
  opens its files, and writes there only when a button of its Settings is
  pressed, or as it is installed or removed. Windows' own file dialog keeps
  there which folder it was last used in, and shows the person's folders.
- **Keys kept in Credential Manager**, for a plugin that has one. A run's home
  holds no plugin on Windows.
- **What a session has one of**: the clipboard (above), and the running Meno.
  A Meno the person opens during a run hands over to the run's and goes.

A scenario that would press such a button in Settings, or type into the file
dialog anything but a path of its own, is not to be written.

## What it needs

**A desktop.** A signed-in session, with windows of its own. So this cannot
run in CI, and nothing in the workflow calls it. With `-RealHands`, and so on
a Mac always, it has to be unlocked and on screen, and the run takes over the
pointer and keyboard for its length: leave the computer alone meanwhile.

On Windows without `-RealHands`, nothing the scripts do asks for an unlocked
session: the pointer, the keys and the pictures go through the page's
debugging port, the window is placed without coming to the front, and the
file dialog is given its path by messages to its parts. The same means have
worked in a signed-in session that was not on screen (another user's was),
where a real press and a picture off the screen did not. Not measured: this
harness itself in such a session or in a locked one; whether the clipboard
can be used there; and whether the web view goes on drawing in a remote
session once it is disconnected. A computer that sleeps, or a session signed
out, ends the run.

**On Windows with `-RealHands`, nothing covering the window.** The picture is
then taken off the screen rather than out of the window, because `PrintWindow` hands back a black
rectangle wherever the page is drawn with the GPU - which here is everything
worth looking at. Without the switch it is the page's own, and what covers the
window does not matter.

**On a Mac, two permissions**, and the window in front. The picture comes out
of the window itself (`screencapture -l`), GPU-drawn canvas and all, so a
window over Meno's does not end up in the shot; the app even goes on drawing
while it is completely covered. Input is another matter: it goes to the app in
front and to whatever window is under the pointer, not to Meno by name. So the
module brings Meno forward, and every input verb checks it is still there
first - if something else has taken the front, the run stops rather than type
into it.

Meno can be the app in front with a window of the system's floating over it:
a password or authorization prompt (`SecurityAgent`, `coreauthd`), a
notification (`UserNotificationCenter`), an accessibility warning
(`universalAccessAuthWarn`), or anything set at layer 1000 or higher. A key
or a click sent then can answer it - on 2026-10-14 three clicks of a run
landed on an authorization prompt that something else had left up. So every
input verb also lists the windows on screen first (`Find-SystemWindow`; the
list is taken again at most every 200 ms, under 2 ms when it is), and if one
of those is up the run stops, naming it, with nothing sent. A click, a drag,
a wheel turn or a swipe also checks that its point lies on Meno's own window
and stops if it does not; a pointer only moved may go anywhere. The point is
asked of Accessibility (`[MacGui]::PidAt`), which sees through windows that
clicks go by - Notification Center keeps an empty one over the whole screen,
in front of every app's - and takes a web view's content process for the app
it draws for; where Accessibility cannot say, the window in front there
(`Find-WindowAt`, which leaves such a host out). Windows are matched by their
owners' executables, not their names, which are in the user's language
("Mitteilungszentrale" in German, say). The Window Server's own small marks at the top layer - the
recording dot, the pointer - no larger than 64x64 pt, are no such window. The two checks have tests
of their own, run by hand on a Mac with no app started:
`pwsh -NoProfile -File scripts/gui/tests/guard.tests.ps1`.

A question Meno asks before it uses the network - "Download RDKit?", "Keep
Meno up to date?" (`src/ui/network/ConsentDialog.tsx`) - is answered by the
person at the computer, never by a run, on either desktop. Every such
question has one yes, *Allow and download*; the card Meno shows as it
first starts, "Set up chemistry?", has *Set up*, as has Settings' *Set up
<plugin>*, and its question about keeping Meno up to date *Keep up to date*.
What fetches or applies again something allowed before is taken for a yes
too: the card's *Try again*, Settings' *Update all (n)* and *Update to
<version>* of a plugin, and *Restart now* into a newer Meno. A click or a drag whose press
or release would land on it, or a key, a shortcut or typing sent while it
has the focus, stops the run before anything is sent; Escape, which answers
no, always goes. The platform module reads the part at the point, or the
one with the focus, and what it sits in (`[MacGui]::ChainAt` and
`FocusedChain`, from the same hit test as `PidAt`, some 12 ms; UI Automation
on Windows), and `MenoConsent.psm1` decides: a button named `Allow...`,
`Set up`, `Set up ...`, `Keep up to date`, `Try again`, `Update all...`,
`Update to ...` or `Restart now`.
On Windows a press is told by the buttons themselves: Tauri lays a pane
for its resize borders over the whole page, which lets the mouse through
but stops UI Automation, so what is at any point reads as that pane. Every
button of Meno's windows is read instead (`FindAll`, some 40 ms), with its
bounds, and a press inside one named `Allow...` is stopped. A reading
is trusted once it holds the page's parts - the page itself (a Document)
with something in it, whatever it shows, during a talk too; never its
buttons, as the window frame's are named in the system's language - read
again for up to 5 s until it does, as the web view builds what it shows UI
Automation only once asked; one that fails, never holds them, or holds
the yes with no bounds stops the press. So does a point whose window is
not Meno's own or one of its own processes' (its web view's) - another
copy's, another app's - and a point read as that pane counts as unread.
That is how it is with `-RealHands`; without, the page itself is asked, which
has each button's name and place and what has the keys, and the same rule
decides.
What could not be read is never taken for "not the yes": a lookup that
fails - an error, or nothing given - stops the input as the yes does, and
only "nothing has the keys" (`kAXErrorNoValue` for the focus) lets a key
go. On a Mac the web view builds its page's parts for Accessibility only
once asked, so a run's first press or key waits, up to 5 s, until the hit
test at the window's middle reaches one; a hit test landing on the page
itself said nothing of what is on it.
`MENO_GUI_ANSWER_NETWORK_YES=1`, set by hand for one run, lets such input
through, saying so; nothing in the repository sets it, and
`tests/consent.tests.ps1` checks that, with what is taken for the yes:
`pwsh -NoProfile -File scripts/gui/tests/consent.tests.ps1`.

macOS will not let a process capture another app's window or post input until
it has **Screen & System Audio Recording** and **Accessibility**, both in
System Settings > Privacy & Security. They are granted not to `pwsh` but to
the app the run answers to: the terminal it was started from, or for a run
started by Claude Code, that CLI's own bundled `claude.app` (under
`~/Library/Application Support/Claude/claude-code/<version>/`), not the Claude
desktop app. The module checks both before it does anything and names the app
it needs them for. When macOS offers to quit and reopen that app, "Later" is
enough: the next `pwsh` picks the permission up.

## Writing a scenario

A scenario is a script in `scenarios/`, dot-sourced by `run.ps1` with these
available:

| | |
|---|---|
| `Start-Meno [-Fresh] [-HomeFolder]` | start the app under test, sized, in the run's own home (*Settings*, above), the one it started before closed first; `-Fresh` in a new, empty one; `-HomeFolder` as if that folder were the user's home, with settings, plugins and all there |
| `Find-MenoPart -Role -Name [-Within] [-Row] [-Reveal] [-TimeoutSec]` | a part of the window found by what Accessibility calls it, as a reader of the window sees it - `Find-MenoPart Button "Not now"`, or `-Within` the part it sits in, or `-Row` the words of its row, to tell two apart - with its `Role` and `Name`, in shot pixels: `X`, `Y`, `Width`, `Height` and its middle, `CX`, `CY`. Waited for, since the web view builds what Accessibility sees of its page only once asked; not there, the run stops and says what is. On a Mac only. A menu's rows (PartMenu's) are role `MenuItem`: `Find-MenoPart MenuItem "Copy as SMILES"` |
| `Get-MenoPartsLike -Role -Like` | every part of the window now of that role whose name is like a wildcard (`Button "Allow*"`), with its name, in shot pixels: `X`, `Y`, `Width`, `Height`, `CX`, `CY`. An array however many: assign it first (`$found = Get-MenoPartsLike ...`), then count or pipe it. On a Mac only |
| `Get-MenoMenu [-TimeoutSec]` | the menu that is open, read as text rather than off a picture: `Name`, `Heading` (what it acts on), `Rows` (each `Name`, `Greyed`, `Open`, `Group` - `Frequent` for the icons) and `Text`, a line to each; nothing where no menu is open. On a Mac only |
| `Get-MenoPartAt -X -Y` | what is under a point, as Accessibility names it: `Role`, `Name`, and `Chain`, what it sits in. The canvas's drawing has no parts. On a Mac only |
| `Open-MenoFile -Path [-All] [-PassThru]` | open a structure with Ctrl/Cmd+O: in place of the first tab's blank canvas, or in a tab of its own; `-PassThru` gives back the time the dialog was seen to close, where a timed open starts |
| `Invoke-MenoQuickAdd -X -Y -Item` | a double-click on empty space there, and one of Quick Add's icons, clicked where Quick Add is seen to stand in a shot (where it stands depends on the plugins added and procedures saved): `Chain` begins a chain at the point, `SMILES` opens its field, `Shapes`, `Projections` and `Calculations` theirs; an item of a row (`Print frame`, `Chair`, ...) is clicked there, its group opened first; on a Mac each is clicked by its name |
| `Add-MenoSmiles -Smiles [-X -Y] [-WaitSec]` | a structure from a SMILES, by Quick Add, centred at the point (the middle of the canvas unless told), and let go of |
| `Save-MenoFile -Path` | Save As (Ctrl/Cmd+Shift+S), under a path not already taken - a workspace (`.meno`), say |
| `Save-Step -Name` | a numbered screenshot |
| `Invoke-MenoClick -X -Y [-Count] [-Right] [-Hold]` | client coordinates, not screen; `-Right` for the other button; `-Hold Shortcut, Shift, Alt, Control` holds those keys through it (Shortcut: Ctrl on Windows, ⌘ on a Mac) |
| `Invoke-MenoHeldPress -X -Y [-Hold] [-LeadMs] [-PressMs] [-TailMs] [-Right]` | a press with a key held as a hand makes it: the key (Control unless told) down 250 ms before the button, held through, let go 150 ms after. A Mac's Ctrl-press, which opens a menu, is this |
| `Invoke-MenoDrag -FromX -FromY -ToX -ToY [-Steps] [-PressMs] [-Count] [-AtStep] [-Right] [-Hold] [-Via]` | press, travel, release; `-PressMs 600` holds the button still first - a long press; `-Count 2` after an `Invoke-MenoClick` there is a double-click that drags, `-Count 3` after an `Invoke-MenoClick -Count 2` a triple; `-Right` with the other button; `-Hold` as for a click; `-Via @(@(x, y), ...)` passes through those points on the way - a lasso |
| `Move-MenoPointer -X -Y` | hover |
| `Move-MenoPointerAlong -Path @(@(x, y), ...) [-StepMs] [-AtStep]` | the pointer led through points with no button down - a chain traced with the button up |
| `Invoke-MenoWheel -X -Y -Notches` | the wheel turned over a point: positive upwards, as a page reads a turn (deltaY below 0), the same on every machine - which way that zooms is Meno's setting's to say; over what takes the wheel itself, a frames chip |
| `Invoke-MenoZoom -X -Y -Notches` | zoom the page with the wheel: positive in, negative out, on every machine - the wheel turned the way the Meno under test's Settings (General, The wheel turned upwards) have it zoom as meant, read from its `settings.json` |
| `Invoke-MenoSwipe -X -Y [-DX] [-DY] [-Steps] [-Held]` | two fingers on a trackpad: moves the view; positive DY scrolls down; `-Held` swipes where the pointer is without moving it there first - in a drag's `-AtStep`, with the button down |
| `Send-MenoText`, `Send-MenoKey` | typing, and a key alone: Enter, Escape, Tab, Backspace, Space, the four arrows, F5, the full stop, 1 2 3 (`-Shift` and `-Shortcut` hold those with it: `Send-MenoKey Enter -Shift` for Shift+Enter; `Send-MenoKey Space` twice opens the Space-twice field) |
| `Send-MenoShortcut -Key [-Shift] [-NoClaim]` | Ctrl (Windows) or Cmd (Mac) with a key: `Z` is undo, `1` fits the drawing to the view; `V`, `C` and `X` go by the clipboard (below) |
| `Invoke-MenoPaste -Text` | text pasted into Meno |
| `Invoke-MenoCopy [-Cut] [-By { ... }]` | a copy made - Cmd+C, Cmd+X, or the script's own, a menu's *Copy as SMILES* clicked - and its text given back |
| `Set-MenoClipboard -Text` | text put on the clipboard as this run's, to paste later |
| `Set-MenoHeldKeys -Hold [-Up]` | presses `Shortcut`, `Shift` or `Alt` and keeps it down - what the pointer shows with a key held, Option over an atom - until `-Up` lets it go; a scenario lets it go before it ends, and what is still held is let go as the run ends |
| `Close-MenoQuestion [-TimeoutSec]` | a question Meno asks as it starts - a first start's card at the corner ("Set up chemistry?", "Keep Meno up to date?"; on a Mac), or one over a dimmed page - waited for, however late it comes, and answered "Not now"; true where there was one |
| `Get-ClientSize`, `Wait-MenoSettled` | |
| `$Sign` | the signs in Meno's labels that are not ASCII, by name: `$Sign.Ellipsis`, `$Sign.Dot` (the raised one between two parts of a label), `$Sign.EnDash` - `"Styles$($Sign.Ellipsis)"` |

**The clipboard is one for the whole computer, and a run pastes only what
it put there.** A paste (`Send-MenoShortcut V`, or a press on a menu's
*Paste* on a Mac) stops the run unless the clipboard still stands as this
run last left it: by `Set-MenoClipboard`, `Invoke-MenoPaste`, its own
`C`/`X`, or `Invoke-MenoCopy`. `Set-Clipboard` alone, or another program's
writing since, does not count; nor does a copy made by a click that was
not inside `Invoke-MenoCopy -By`. Every paste and copy holds one lock,
`~/.meno-clipboard.lock` (a file held open, so a run that is killed leaves
it free; waited for at most 30 s), so that two runs at once each read their
own text. `-NoClaim` sends `C` or `X` without waiting for the copy, for a
run that times it; `Confirm-MenoCopy` then says that the copy it waited for
is its own. `MenoHands.psm1`, with `tests/hands.tests.ps1`:
`pwsh -NoProfile -NonInteractive -File scripts/gui/tests/hands.tests.ps1`.

Coordinates are pixels of the window's own screenshot, so they can be read
straight off one. Take `open-and-look` first on a new machine and read the
positions of the atoms you want out of `03-fitted.png`.

Two things worth knowing:

- **Drag in steps.** `Invoke-MenoDrag` breaks the travel up because the editor
  needs it: it waits a few pixels before it calls a press a drag at all, and
  the preview follows the moves rather than the release. `-AtStep` is where a
  mid-flight screenshot goes. On a Mac the poster says how many clicks a
  press is, so the drag of a double-click that drags wants `-Count 2`, as a
  real mouse would give it; Windows counts for itself.
- **A scenario shares `run.ps1`'s scope.** It is dot-sourced, so a variable
  named like one of that script's own quietly replaces it. Names in a scenario
  should be its own.
- **Jobs outlive the run.** A workflow's job runs as Meno's own executable
  (`Meno --job <folder>`); `run.ps1` closes only the app (`Get-MenoApp`),
  so that a job goes on as it would when the chemist closes Meno - and a
  scenario that starts jobs leaves them running, to be stopped or waited for.
- **Only the app the run started is closed.** The executable has other modes
  besides jobs, each a flag as its first argument: the PDF reader the app
  starts for itself (`Meno --pdf <cache>`) and, on Windows, the installer's
  Office registration. Copies running in any of them are no Meno a person has
  open, so what looks whether one is passes them over: the list is
  `MenoModes.psm1`'s, and `tests/modes.tests.ps1` checks it against the
  flags `src-tauri/src` defines. A new mode there wants its flag added.

## Recording a how-to page

`run.ps1 -Tutorial <page>` runs `tutorials/<page>.ps1` and records the
manual's page of that name (docs/MANUAL.md, *How do I...?*): before each
step, a shot of the window and where the step is done; after the last, the
window as the page leaves it. They go into `site/manual/how-to/<page>/`:
the shots as WebP (`cwebp`, from `brew install webp`) and `steps.json`,
with the build's version, which the page shows under its pictures. A shot
the same as the one there is written the same, byte for byte, so a run
that changes nothing changes nothing in git. The window is 1200x780 points
unless told otherwise. The verbs are MenoTutorial.psm1's:

| | |
|---|---|
| `Set-Tutorial -Needs chemistry` | what the page says a reader needs, in its own words |
| `New-TutorialHome` | an empty home for `Start-Meno -HomeFolder`, in the run's folder: Meno as someone opening it the first time sees it, its first start's questions and all; left in the run's folder with the shots |
| `New-TutorialHome -Ready [-PluginEnvironments] [-Network]` | a fresh copy of the prepared home (below) in the run's folder, for `Start-Meno -HomeFolder`: its plugins there and its first start's questions answered; taken away as the run ends, unless `-KeepOpen` |
| `Part Button "Not now" [-Within] [-Row] [-Reveal]` | a part of the window by its name (`Find-MenoPart`) |
| `Point 600 400` | a point of the window, for the drawing on the page |
| `Step <id> Click -At <part>` | a step: shot, mark kept, done. Also `DoubleClick`, `RightClick`, `LongPress`, `Drag -Path` (`-Traced`: led with the button up and ended by a click), `Type -Text`, `Key -Text`, `Shortcut -Text`. `-NotDone` records a step the run must not take - the yes of a question about the network, which is the reader's to answer - and leaves it undone. A step done goes through the verbs above, so the guard stops it before it would answer such a question yes |
| `Suspend-Steps`, `Resume-Steps` | steps done unrecorded: answering what the page is not about |
| `Deny-UpdateQuestion [-TimeoutSec]` | right after a fresh home's first edit: "Keep Meno up to date?" comes once the page has rested; waited for and answered "Not now", unrecorded, so that no picture holds it. A tutorial that opens Settings for it instead answers it there |

A part found `-Within` another (a dialog) or by its `-Row` keeps that one's
place as well: the page shows the picture near the spot wide enough to take
it in. A page's steps are its ids; its words, in `en.md` and `ja.md`, carry
the same ids in the same order, or the website's build refuses them.
`tests/tutorial.tests.ps1` checks what a step keeps, a drag's way and the
copy of a prepared home, with no app:
`pwsh -NoProfile -File scripts/gui/tests/tutorial.tests.ps1`.

### The prepared home

Most pages need a plugin, and Meno adds one only after the person's own
yes to a question about the network - which a run never gives, in any
home. So the steps a page records after such a question are recorded from a
**prepared home**: a folder a person made once, by hand, never a run, in
which Meno was started as if it were the home, its first questions answered
and the plugins the pages need added, and Meno quit. A run never starts
Meno in that folder and never writes in it: each `New-TutorialHome -Ready`
copies it into the run's folder and Meno is started on the copy.

- **Made** on a Mac, with the app that records:
  `open -n --env HOME=<folder> <Meno.app>`, in a new empty folder. In it:
  the card Meno shows as it first starts answered, the plugins the pages
  need added in Settings, *Plugins*, and each used once, so that it is set
  up. Nothing else is needed, and nothing else is copied (below).
- **Kept** outside the repository: nothing of the computer it was made on
  goes into git. A run is given it by `run.ps1 -ReadyHome <folder>`, or else
  `MENO_TUTORIAL_HOME=<folder>`; a tutorial asks for it with one line,
  `Start-Meno -HomeFolder (New-TutorialHome -Ready)`, and without it the
  run stops, saying where to give it. Refused, saying which, as the disk
  has each place (links followed, in any case): a folder that is not there,
  one Meno was never started in, one whose first card was never answered,
  this account's own home, one in the repository or holding it, and one in
  the run's folder or holding it. A home in which plugins were set up
  before Meno showed that card, and its question about them answered, keeps
  no answer to the card and never shows it: it is taken as answered, as
  Meno takes it.
- **Copied** (`Copy-ReadyHome`, which a script may also call itself) - each entry cloned as a whole tree where the disk can, and its links followed without starting a program for each: a home of some 170,000 files takes a minute or so. Taken from its Meno folder
  (`Library/Application Support/Meno`) alone - nothing of the prepared home
  outside the entries named here is read or copied: the
  plugins added, with the list of plugins online Meno keeps beside them,
  its signature and state (`plugins`); uv's and pixi's folders - their caches, the
  Pythons, the plugins' downloaded files and the records of each set up
  (`uv`, `pixi`); the tools Meno fetched (`tools`). Left out: the log
  and the network log, the window's place, jobs, the jobs kept and the
  working folder chosen for them, presets, whatever else is there, and the
  rest of the home - the caches, the web view's folders, the fonts Meno puts
  in the home's own.
- **Links**: a copy holds none. Each link in what is copied is followed in
  the prepared home: one leading into those entries is replaced in the copy
  by a copy of what is there; one leading to nothing is left out; one
  leading anywhere else - elsewhere in the prepared home or out of it - back
  into a folder it is in, or round with other links, stops the copy at
  once, saying which, and what was copied is taken away. A link inside
  what is taken out below (a venv's Python leads to the prepared home's own
  by its full path) is not followed: that part goes at once. Only then is
  anything taken out - of the
  copy alone, by its literal name, after checking that it lies inside the
  copy as the disk has it: what names the folder it was made in (each
  plugin's `venv`, `.pixi`, `activation.json`), which Meno leaves out itself
  when its folder moves and makes again at the first use, and a plugin's
  set-up cut short (`plugins/.staging`).
- **Settings** are made afresh, as a fresh home has them, with only this of
  the prepared home's: `format`; of `plugins`, `firstSetUp` (how the card
  was answered), `usedBeforeAsked`, `roles` and `removed` (plugins' ids) -
  so that the card and the question about plugins set up before do not come
  again; and `updates.asked`, set, so that Meno does not ask to keep itself
  up to date. Nothing else is carried: no style, colour set, program
  located, procedure, option or key Meno adds later.
- **The network**: a copy allows no purpose to use it, so a run from it
  asks as a fresh home would - and a run never answers yes. Keeping Meno up
  to date is never carried: with it not allowed, Meno does not look for a
  newer Meno, download one or show its notice.
- **The plugins' environments**: a copy holds each plugin but not its
  environment, which Meno sets up again the first time the plugin is
  asked, under the plugin's own purpose (`python-env:plugin-<id>`). So a
  recording that uses a plugin needs `New-TutorialHome -Ready
  -PluginEnvironments`, which carries over the prepared home's yes to that
  purpose for each plugin in the copy and nothing else (the purpose matched
  exactly, letter case included, as Meno matches it) - and may be used
  only where the person who prepared the home agreed that recordings set
  the plugins' environments up again, and fetch the plugins' own files,
  over the network. That one yes covers both: setting the environment up
  (`py_env_setup_uv`, `py_env_setup_pixi` in `src-tauri/src/lib.rs`) and
  downloading the files a plugin needs besides its packages
  (`plugin_files` in `src-tauri/src/plugfiles.rs`). Each goes out through
  Meno's own network, only to the hosts that set-up names
  (`src/lib/plugins/setUpSources.ts`):
  - uv, the first time, and Python itself: releases.astral.sh;
  - the packages a uv plugin takes from the Python Package Index: pypi.org
    and files.pythonhosted.org;
  - a pixi plugin's: pixi itself, the first time, from github.com and
    release-assets.githubusercontent.com; its packages from
    conda.anaconda.org; and pypi.org and files.pythonhosted.org where it
    takes some from the Python Package Index;
  - a package the plugin's lock fixes to a web address of its own, and the
    plugin's own files: the hosts in those addresses, which the plugin
    names (its lock and its manifest), so they are known only from that
    plugin - and, where such an address is on github.com, also
    codeload.github.com (a repository's archive) or
    release-assets.githubusercontent.com (a release's file), and, where it
    is on huggingface.co, any host under hf.co.

  It is not told to stay offline, so it may ask those hosts even where the
  copied caches hold all it needs. It reaches no other host, and the yes
  lets nothing else in Meno use the network: not the plugin catalogue, not
  keeping Meno up to date, and not another plugin's set-up.
  `-Network` carries every purpose allowed there over - only where that
  person agreed that recordings use all those hosts.
- **Taken away** as the run ends, with Meno closed (`Remove-TutorialHomes`),
  unless `-KeepOpen`: the shots stay in the run's folder.
- **Out of a copy's reach**: what macOS keeps for the account rather than in
  the home - a key kept in the keychain, the open and save panels' last
  folders, the apps chosen to open a kind of file. A page that would show
  any of them is not recorded from a prepared home, and its pictures are
  each looked at before they are committed.

A page about a conversation with an assistant cannot be recorded this way
yet. A conversation needs a key that is kept in the system's keychain, and the
keychain is reached only from the account's own data, which a run does not
start Meno in. So `tutorials/ask-an-assistant.ps1` says so and stops before
anything is started; the pictures of that page are the ones recorded before.

## What a platform module provides

Besides the verbs above that come from it, `run.ps1` asks the module for:

| | |
|---|---|
| `Get-MenoBuild` | where `npm run tauri build` leaves the app on this platform |
| `Get-MenoProfile` | the folder of the Meno under test's settings (`settings.json`), for what a run reads of them - the wheel's way, `MenoSettings.psm1` |
| `New-MenoHome -Run [-Fresh]` | a home for the run's Meno, in the run's folder |
| `Assert-MenoCanStart -HomeFolder` | stop where a run could not start, with nothing started: `-Check` |
| `Start-MenoProcess -Path -HomeFolder` | start a build in that home, and keep which process it is (`Set-OwnMeno`) |
| `Close-MenoProcess -Process` | ask the started one to quit, and put it down if it will not; any other process is refused |
| `Get-MenoWindow`, `Set-MenoWindow` | the started one's main window; put it at a known size - in front of the others with `-RealHands` |
| `Reset-MenoHands`, `Restore-MenoClipboard` | as a run ends: keys left held let go, the person's clipboard put back |
| `Save-MenoShot -Path` | the window's picture |
| `Complete-FileDialog -Path` | the system's open dialog is up: choose this file in it |

Nothing else in `run.ps1` or a scenario should know which platform it is on.

## The coordinate spaces, and the one that bites

Windows hands a process that has not said otherwise a pretend desktop, scaled
down by the display's scaling factor. Window positions then come back in
pretend pixels while a screen grab is taken in real ones. On the 175% display
this was first written against, that put every capture a third of a window up
and to the left of where it should have been, with a strip of desktop down the
side - and a screenshot that looks *almost* right is worse than one that
obviously is not. `MenoGui.psm1` declares itself per-monitor DPI aware before
it measures anything, so every number here is a real pixel.

A Mac sizes windows and posts input in points, while a shot of a Retina
display comes out at two pixels to the point. Coordinates stay pixels of the
shot there too: `MenoGui.macOS.psm1` measures the ratio off a real shot when
it sizes the window, rather than asking the display, and converts to points at
the last moment. The window size is the one number in points - in pixels,
1280x860 would be under the app's minimum of 480 points high - so
`-Width 1280 -Height 860` is a 2560x1720 shot there. It follows that
coordinates read on one display do not carry over to another with a different
ratio, Windows at 175% included.

## On a Mac

What turned out not to be the same:

- **The open panel will not take a path until it has asked for one.** There is
  no name field to type into; `/` opens the "Go to the folder" sheet. The
  sheet takes a moment to arrive, and anything typed before it has does land
  in its field - but the sheet never looks it up, shows no suggestion, and
  Return then does nothing at all. `Complete-FileDialog` types `/`, waits for
  the sheet to exist as a window, types the rest, waits for the lookup to show,
  and presses Return twice: once to go there, which leaves the file selected,
  and once to open it. The panel and the sheet are windows of their own, so
  none of this is in a `Save-MenoShot` picture.
- **A click carries its own count.** Whoever posts it sets the click count, so
  a double click is two posts counted 1 and 2; left at 1, the page sees two
  single clicks and no `dblclick`.
- **A move with the button down is a drag event**, and posted as such.
- **A shortcut presses its modifier.** A key event that only carries the
  Command flag never reaches the page. Cmd goes down as a key of its own,
  then the key, then Cmd comes up.
- **A wheel notch is not a unit macOS has.** WebKit turns one line of scroll
  into 40 pixels, where Chromium, and so WebView2, gives a page 100 for a notch
  of a Windows wheel. A notch here is posted as 100 pixels, so `-Notches 5`
  asks the editor for the same zoom on both.
- **The picture is a WKWebView rather than WebView2**, so a shot from one
  platform is not a reference for the other: compare builds within a platform,
  not across.

## Known rough edges

- `Open-MenoFile` types a path into the system file dialog, which is the most
  brittle step here. `Save-MenoFile` does the same in the save dialog; on a
  Mac it types the name over the one offered and goes to the folder with
  Command-Shift-G, as a '/' would only go into the name there. It has not
  been run on Windows yet. The app takes no file on its command line; if it ever
  does, this becomes one argument to `Start-Meno` and the step goes away.
  On Windows it waits for the dialog of the Meno it started, puts the path in
  its name field and presses its button by messages to those two parts - with
  `-RealHands`, types into it, in front - and waits for it to go, and fails
  if any of these does not happen: a path typed
  too early went to Meno instead, the file was never opened, and the rest
  of the scenario ran against an empty tab without saying so. (One way the
  dialog never came: `Get-MenoWindow` had taken the window Tauri's event
  loop makes for itself, which is briefly the process's main window, and
  placed that - so the app's own window stayed where it opened and the
  click on its Open button landed elsewhere. It now waits for the app's,
  and opens with Ctrl/Cmd+O.)
- `Wait-MenoSettled` compares whole screenshots, so a blinking cursor or a
  clock in shot would keep it waiting until it times out. Nothing in the app
  does that today.
- Scenario coordinates are written against one window size, one fixture and
  one display: the ones in `drag-atoms` were read on a Mac. A change to any of
  them means reading them off a fresh `open-and-look` run.
- On Windows, working the page through its debugging port and starting Meno in
  a home of its own have been checked with stand-ins, not yet with the app.
  In Windows PowerShell 5.1 the platform's module has been seen to load, and a
  program started in a home so made to be given its folders there; a whole
  run in it has not been seen yet.
  What the port cannot do: a drag into or out of Meno's window, and the
  system's own menus and dialogs, the file dialog aside.
- The run's home is in the run's folder, and Windows holds many paths to 260
  characters: where Meno's own folders in it do not fit, give a short `-Out`.
