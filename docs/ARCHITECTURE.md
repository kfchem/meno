# Meno architecture

This document describes how Meno is put together today (pre-alpha). It is meant
as a map for contributors: where things live, which layer owns what, and how the
pieces talk to each other. For open problems and planned work see
[`AUDIT-2026-09.md`](./AUDIT-2026-09.md); for where the 2D canvas goes next -
a workspace holding 2D and 3D together - see [`WORKSPACE.md`](./WORKSPACE.md).

## Layers and responsibilities

| Layer | Location | Owns |
| --- | --- | --- |
| Tauri shell (Rust) | `src-tauri/src/` | Window, Tauri's plugins (`fs`, `os`, `opener`, `dialog`, `updater`, `single-instance`), and the only code that starts other processes: uv and pixi - fetched, not bundled, the first time an environment needs one (`tools.rs`) - making plugins' environments (`lib.rs`, `pixienv.rs`); plugins' workers (`lib.rs`); job runners and their programs (`jobs.rs`); the PDF reader, Meno itself (`pdf.rs`); and unpacking a plugin's downloads (`plugfiles.rs`). No chemistry logic lives here. |
| App shell (React) | `src/App.tsx`, `src/lib/core/`, `src/ui/layouts/`, `src/ui/views/` | Tab model (open/close/reorder/rename), mapping a tab's `kind` to a view component. |
| The platform (TS) | `src/lib/platform/` | The shell Meno runs in, and what it has: the one place that knows (*The platform*, below). No chemistry and no drawing is defined here. |
| Features (React) | `src/ui/features/*` | One folder per view: the workspace (2D drawing, molecules in 3D, texts, PDFs, workflows) and settings, with the text and style editors they share. |
| Chemistry helpers (TS) | `src/lib/chem/`, `src/utils/` | File parsing (MOL/SDF/RXN/XYZ/PDB), editor model conversion, 2D depiction layout (bond lines, wedges, labels) and ACS-style sizing. Pure functions — no React, no Tauri. |
| Python workers | `plugins/<id>/<version>/worker.py`, in Meno's local data folder (kfchem/meno-plugins) | Each plugin's worker: JSON lines over stdio, run in the plugin's own environment, made by uv or pixi. (The Python Console, a REPL in a tab of its own, was removed from the UI on 2026-10-10, and its worker with it on 2026-10-13.) |

Rule of thumb: parsing and geometry are pure TypeScript (testable with Vitest),
rendering is React + react-three-fiber, and anything touching processes goes
through a Tauri command.

### Meno in a browser page

The same page opens in a browser, without the desktop shell (the dev server, or
a build served as files): drawing and editing work there, and what needs the
shell - files and their dialogs, the system's clipboard, plugins, programs -
does not. These checks keep it so:

- The files that import `@tauri-apps` outside the platform's own folder for the
  app are listed, each with how many places it has, in
  `src/lib/platform/shellTies.json`: Meno's two entries, `main.tsx` and
  `App.tsx`, which are to stay, and the files whose calls are not behind the
  platform yet. The lint rule refuses such an import in any other file, and
  `shellTies.test.ts` holds each count as a ceiling, so the list can only
  shrink. A listed file brought down has its count lowered; one with none left
  leaves the list. Tests are exempt.
- The files that ask which shell this is (`isTauri`) outside
  `src/lib/platform` are listed in `shellAsks.json`, and held the same way.
- `src/test/shellTrace` (its README) records every command that reaches the
  desktop shell in a fixed set of runs, and holds it to the byte: a call moved
  behind the platform leaves the trace as it was.
- `npm run browser-page` (`scripts/browser/README.md`) builds the page and, in
  a browser without a window, draws, edits, undoes and writes an SVG; any error
  in the console fails it. The repository's checks run it on Linux and Windows.

### The platform

`src/lib/platform` is the one place that knows which shell Meno runs in.
Everything else asks it for a thing - `platform().storage` - and gets it, or
null where the shell has none; never which shell this is, nor how many there
are: another shell is a maker beside `app/` and `page/`, and no caller changes.
What is not there is not offered: no entry is drawn for it, rather than one
that fails when pressed. A single ability a shell lacks is a method that is not
there, never a flag that names a shell.

What is asked can cross to any shell: a method answers by a promise, or is told
a listener and gives its end (or a promise of it, given once it listens); what goes in and comes out is plain data (text,
numbers, lists, records, bytes). A file is a `Target` the platform gave out,
which only its maker reads: no caller takes it for a path. `src/test/plainOnly`
wraps a platform and refuses anything else; each part's tests run once through
it.

- `types.ts`: what may be asked for, part by part. A part marked `NotYet` is
  planned, and its calls are still made straight to the shell by the files in
  `shellTies.json`; asking for it does not compile. The change that moves its
  calls takes the mark off.
- `app/`: the desktop app's, a file a part: the calls as they were, moved. Each
  of Meno's own commands goes through one `call`, each event through one
  `listen` (`listenHere`: those told to this window alone), what one window says to another through one `tell`
  (`transport.ts`), handed in to the maker; what a package of the
  shell's asks for itself stays inside this folder, by the package's own
  functions.
  `page/`: a browser page's, what a browser has of its own. `none/`: nothing at
  all, for scripts, tests and workers, and what holds until a shell has said
  which it is.
- `start.ts`: says which it is, once, imported by `main.tsx`, and by
  `presenter.tsx` for the presenter's view, before anything asks. The platform is asked when a thing is done, never as a module loads.

Behind it so far: Settings' text (`storage`) - `settings.json` in the app's
data folder, `meno.settings` in the browser's storage in a page, and none where
the browser keeps nothing for the page: Settings are then the defaults, and a
change lasts while the page is open.

The typefaces of the computer's own (`typefaces`): their list and each one's
file, in the app; none in a page. Which come with Meno, and what stands in for
one that is not there, is `ui/fonts/typefaceFiles.ts`'s; `typefaces.ts` beside it is
what components ask, and the canvas's text renderer.

The window (`window`): made full screen for a talk (`fullScreen`), the talk's
screen and the presenter's changed over (`swapScreens`), and whether it can be
seen (`onSeen`); and what a talk's window and the presenter's view say to each
other (`say`, `onSaid`: `ui/presenter/link.ts`). A page has its own full screen,
or a second window where there is a second screen, a channel of the browser's
between the two, and neither of the others; and it tells of its full screen left by the
browser's own way out (`onFullScreenLeft`), which comes to a page as no key.

Structures in Office documents (`office`, asked by `lib/ole.ts`): the app's
alone, and null in a page, which no document hands one.

PDFs (`pdf`, asked by `lib/pdf` and by what reads a page's figures,
`utils/readFigure` and `utils/pdfStructures`): the app's reader, and null in a
page: `lib/pdf/host.ts` says in words that there is none, where one is needed.
A web page or a mail a link goes to (`open.link`): the system's own browser in
the app, a tab of the browser's in a page. The folder a file is in, shown
(`open.folderOf`): the app's alone.

Files the chemist chooses (`files`): where to write one, asked (`askSave`, the
file ending as its kind does, whatever it was called) and written whole or not
at all (`write`); one to read (`askOpen`, `read`); in the app besides, whether a
file is there, its size and time, the one target a file has however it was
reached, and what the app is told of the window's files and answers after a page
that stopped (`lib/pageBack`). A page has the browser's own: its picker, or a
download where there is none to save with; it has no paths, cannot tell whether a
file is there, and shows no folder. `lib/io/chosen.ts` asks, and is where a
`Target` goes to the text the store and the steps' job files know a file by
(`savedPath`) and back: that text is still a path in the app, and the names
suggested beside a file are still made from it (`lib/io/beside.ts`). Files
opened, by Open's dialog or from outside Meno, are still read by `App.tsx`.

A file in a folder the app keeps - what a job made, for a render or a step - is
read by its folder and its name (`files.readIn`, asked through
`lib/io/chosen.ts`): the app's alone, as jobs are.

Programs outside Meno (`entrance`, asked by `conversation/outside.ts`): a code
for one conversation, changed in what it reaches or taken away; what the app
tells this window alone - a session joined, a call of it, a pair or a code
ended - and the answers given back; and the bridge a program starts
(`command`). The app's alone, and null in a page, which no such program reaches:
nothing is asked there, and no code can be had. Which session is paired with
which conversation, what it may do there and what the person is told are
`conversation/outside.ts`'s and the back end's (CONVERSATIONS.md, *The outside
entrance, as built*).

The network (`network`, asked by `lib/net`): the app's record of it, read as
Meno starts and kept up with, offline mode, a purpose's leave given and
withdrawn, and the components fetched from the wwPDB's dictionary. The app's
alone, and null in a page: nothing is asked there, and a component is not looked
up, which is said. Whether a purpose may use the network is asked of the chemist
on the page, before anything is asked of the app (`lib/net/network.ts`
`askToConnect`), and the app lets nothing through that was not allowed.

Jobs (`jobs`, asked by `lib/runners` and `lib/jobs`): a program run for a
workflow's step, begun, looked at, stopped and taken away, each known by its id;
what the computer has and what jobs may use of it; the folder they are made in;
and their files as a workspace's file keeps them, listed, found, set down for a
save and written back out. The app's alone, and null in a page, which runs no
program: nothing is asked there, and a saved workspace's own files are sent from
the page. What a job is, when one is the same and what a save keeps of it are
`lib/jobs`, `lib/jobKeys` and `workflow/keptJobs`'s. A calculation's output no
longer held is read again where it was, or asked of the chemist, through `files`
(`lib/io/chosen.ts` `bytesAt`, `askWhich`).

Plugins (`plugins`, asked through `lib/plugins/ofPlugins.ts`): the list of those
online, one's files got and taken away, those in place; their environments made,
stopped and taken away, with the records of them in Meno's own folder; their
workers started, handed a line, heard and stopped, and the computer kept awake
for them; where a program installed separately is; and a model plugin's key, kept
or forgotten and never given back. The app's alone, and null in a page, which
runs no plugin: what is asked there all the same fails, saying so. What a plugin
may do, what is asked of the chemist first and when a worker runs are
`lib/pyEnv`'s and `lib/plugins`'s. Which system and processor this computer has
(`plugins.computer`) is the one thing known without a call: a list of plugins is
drawn by it at once, and it never changes while Meno runs; everything else is
answered by a promise, and `platform.test.ts` holds it to that.

The clipboard (`clipboard`) and what is dragged in from other programs
(`drops`), both asked for by `lib/clipboard` and `lib/drop` in Meno's own
terms, `ClipItem` and `Flavor`: in the app the system's clipboard and the
shell's reading of a drag; in a page the browser's clipboard, a copy kept on the
page as well (`page/clipboard.ts`; *A structure edited in any page*), and where no
shell has said which it is, a clipboard of Meno's own that lasts while it runs;
neither holds files, and there are no `drops`: only what the page's own drag
events carry. Which kinds a
copy has, how they are framed and that a paste waits for a copy being made
(`copying`) are `lib/clipboard`'s, the same in every shell.

What only shows a structure needs less: the drawing laid out and written as a
picture (`drawingLayout`, `drawingSvg`, `exportPxPerWorld`). They are in
`src/ui/features/Workspace/drawingLayout.ts`, which reaches no file, no store
and nothing of the shell, by any of its imports; `fileActions.ts`, where Save
and Export are, gives them on to the rest of the app.
`drawingLayoutReach.test.ts` follows every import from there and fails with the
way to the first that does. What they take of Settings - the colour sets, how
molecules in 3D look - they ask of `src/lib/settings/drawnBy.ts`, which the
settings' store tells where to read, and which has Meno's own until then.

A structure given as text is drawn for a page by one function, `renderStructure`
(`src/web/workspace/renderStructure.ts`): a SMILES, a molfile or an RXN file, told
by what it holds as Open tells it, comes back as the SVG the app exports of it, or
as a sentence saying why there is none - whole, or not at all. It needs no window
and fetches nothing; its letters are text, their typeface named only, so a page
that shows it has the style's typeface itself, or the reader's nearest stands in.

- `src/web` defines no chemistry and no drawing: it calls Meno's modules.
  `src/web/boundary.test.ts` refuses either there, and holds how many lines of
  code it may have.
- `src/web/workspace/reach.test.ts` follows its imports: no file, no store,
  nothing of the shell, no React and nothing drawn in 3D.
- A structure whose atoms have their places is read and drawn with nothing that
  lays one out reached, and the same test holds it: what a label stands for is read
  in `lib/chem/labelRead.ts` (`abbreviationPlace.ts` lays it out), a drawing is
  counted with its labels written out in `lib/chem/writtenOut.ts` (`molWriter.ts`
  writes the file, its groups laid out), and what lays out a file with no places
  (`lib/io/unplaced.ts`) is handed to its reader.
- What it draws is held to the app's own pictures: both are held to the same
  prints (`Workspace/testdata/picturedStructures.ts`).

What it takes stands in files the app takes too, under `src/ui/features/Workspace`:
`chem/smilesLaidOut.ts` (a SMILES laid out through the one door; the app's
`chem/fromSmiles.ts` adds the plugin's drawing, where one was chosen),
`utils/ctfileDrawn.ts` (a file's atoms where they are) and `flatLayout.ts` (the
picture; the app's `drawingLayout.ts` hands in what lays molecules in 3D out).
Where a page holds a molecule in 3D or a sheet of text, how much room each takes of
the words over an arrow is said by `utils/arrowWords.ts`, which the app's pages
take; `utils/arrowWordsLaid.ts` alone refuses such a page.

### One page's own state

A page of Meno (`ui/page.ts` `Page`) is what shows one corner, one menu for
words, one set of notices. The app's window is one page, every tab in it. An
element in a site's page is one of its own, so two of them side by side share
nothing a person sees.

- A store that belongs to a page is made by `perPage`, not by zustand's
  `create`, and the page keeps it: made the first time that page asks for it,
  gone with the page. So far `useNotices`, `usePageCorner`, `useTextMenu`,
  `useProtonationMark` and `useDropSaid`. Timers and what else such a store
  keeps to itself are made inside it, never as its module loads.
- In React the hook gives the store of the page round it (`PageContext`; with
  none, the app's window). Outside React the page is reached from what the code
  acts for: `useNotices.on(doc)`, of a workspace's document or its store.
  `EditorProvider` puts both on the page it is drawn in (`standsOn`). No
  variable holds "the page now": two pages would fight over it.
- `useNotices.getState()`, with no page named, is the app's window's, and is
  for the window's own parts: `App.tsx`, `ui/network`, a file being opened in
  a tab. In a page's own files it is a fault that `ui/page.test.ts` finds, as
  is a `sayOfWorkspace` that names no page.
- What is the app's stays one for all: settings, plugins, the network, updates;
  whether a talk has the screen (`usePresentingWindow`); and what is known of
  a file by its contents (`useLocked`, `useNotHad`, `useReadings`).

### The two style sheets

What the app's page is and how Meno looks are written apart:

- `src/window.css` holds what is true of the app's own windows alone, whose
  whole page is Meno's: it never scrolls, bounces nor is pinched. The entries
  of the app's two pages (`main.tsx`, `presenter.tsx`) load it, and nothing
  else does.
- `src/App.css` is Meno's look: the framework, the typefaces, the theme's
  variables and the parts' own rules. It names neither `html`, `body` nor
  `#root` (`ui/theme/sheets.test.ts`), and what it writes on `:root` it writes
  on `:host` too, as the framework writes its own variables and reset, so that
  it holds in an element that keeps its inside in a shadow root as well.

Two things a shadow root does not take from a sheet, whoever gives it one. A
property registered there (`@property`, by which the framework gives a border
its style and a shadow its layers their first values) is not registered:
`sheetInRoot` (`ui/theme/sheetInRoot.ts`) makes the sheet for such a root, with
those first values said by a rule. And a typeface declared there is not loaded:
the page is given the faces itself. One thing it would take from the page: a rem
is the size of the letters of the site's own `html`. `sheetInRoot` writes the
sheet's sizes in rem in pixels, 16 to each as in the app's window, and a size
written on a part itself is in pixels everywhere, app and element alike
(`sheetInRoot.test.ts`). `npm run browser-page` puts a few of Meno's
parts in the app's page and in such a root in a page that is not Meno's, and
holds every value the browser works out for them to be the same.

### Where a page hears its keys

A page's keys, the wheel, and the focus lost and come back are heard through
its **host** (`src/lib/page/host.ts`), not on the window by name. In the app
the host is the window (`windowHost`), so a listener is put on the window as it
always was, with its own flags and in its own turn. For an element in a site's
page the host is the element (`elementHost`): it hears only while the focus is
inside it, and `blur` and `focus` are the focus going out of it and coming in.
Nothing in the app makes such a host; an element that edits does
(`src/web/workspace/editor.tsx`).

- **A part drawn on the page** asks `useHost()`; what goes by the page's store
  instead - a drag, a guide, the view's pan and zoom, a talk being given - asks
  `hostOf(store)`. Whoever mounts a page in an
  element gives it its host both ways, `HostGiven` and `giveHost`, before the
  page is drawn.
- **The host puts the listener itself** where it is heard. Nothing is sent on
  from one listener to another, so no key and no turn of the wheel waits.
- **`inner`** is one step further in, the document in the app: a key comes there
  after all that hear it first on the window, and on its way back before them
  (a question's keys, `ui/layouts/asking.ts`; a press's own Escape,
  `store/pressStep.ts`).
- **The pointer stays on the window**: its press, moves and release, and the
  click or the menu that come of them. A drag that leaves the element must end.
  The window is told of each as one on the element, so what it was on is
  `heardAt(e)` (`src/lib/page/heardAt.ts`), never `e.target`: the two are the
  same in the app, and there alone. What has the keys is asked of the host
  (`active()`, `hasKeys`) and what lies at a point of `topmostAt`, never of the
  document. `src/web/workspace/heardInside.test.ts` reads all an element's page
  runs on for a listener on the window that asks the plain way, and names the
  few that may.
- **The app's own stay on the window** too: the tabs, the top bar's menus, the
  settings, the window given to a talk's notes, the save and open keys.
- **Whether a key is typed into something** is asked of `typesInto`
  (`src/lib/page/typesInto.ts`): a field, a text area, words edited in place. A
  place that counts more as typing says so beside it (`typedIntoField`: a list,
  and the elements words on the page are typed through); the shortcuts have a
  question of their own (`lib/doc/shortcuts.ts` `isTextTarget`).

### A structure shown in any page

What a site's author writes is told in the manual's page `web-pages`, whose examples are
run as they stand there (docs/MANUAL.md); how it is made, here.

`src/web/workspace/meno-workspace.ts` is what a page that is not Meno's loads to
show structures: a custom element, its name held in one constant
(`WORKSPACE_ELEMENT`). It is given a SMILES (`smiles`), a file of the site's own
(`src`), a text written into it (`<script type="text/plain">`) or a picture made
beforehand by `renderStructure`, which it keeps as it is. What it shows first is a
picture; a visitor who reaches into it is on the app's own page, to look, or with
`edit="on"` to edit (*A structure looked at in any page*, below). `parts="picture"`
leaves it the picture alone, copied and nothing else, and nothing more is fetched:
for a long list made by a program, or a site that must stay light.
In a box larger than its drawing, looked at or edited, the drawing stands in the
middle, no larger than its own size but with `zoom="fit"`.

`ground` is what it lies on: "white", the default, or "transparent", the site's own
ground, for its pictures and its page alike, looked at or edited. Nothing else changes
with it, no colour of the drawing, an atom or a selection: another look is a style's. A
picture is then written with no paper, as Copy writes one (`shownSvg`), and
`renderStructure` takes `ground` too. The page is cleared to nothing (`NoPaper`), in a
context made to be seen through, which the element alone asks for
(`pagesSeenThrough`; the app's stays opaque). What on the page goes over from its white
to a colour, so as to be even where its parts overlap, has its white cut out
(`cutOut`); the shade of what is selected, where it lies over other things, is laid
under what is drawn and only where there is room (`pageGl/levels`). Sheets, handles, a
value's pill and the white round a molecule's R and S are things, and stay white, as
in the app's own transparent picture; what fades with depth fades toward white, as
there. While the picture and the page fade into each other the two are added up, so
that no pixel leaves the drawing. Changed while it is shown, the white is eased in or
off and the drawing, its undo and its selection stay. `npm run browser-ground` holds
it to this over a dark, a middling and a patterned ground.

To a screen reader it is a picture called by its formula, or by the author's
`label`; of several structures, each one's formula, as the app names structures
in a sentence (`Workspace/chem/formulasWritten.ts`: "C2H6O and H2O"). It takes the
focus as a field does and shows it by a hairline in the highlight's blue; a key
pressed then is the page's still. `get` gives the picture, or the structure as
SMILES, a molfile, an SD file or an RXN file, in the words of Export and Copy as
SMILES (`Workspace/chem/drawnText.ts`, which both call): a promise, what writes
it being fetched when it is asked for. What has none of a kind says why.

While it is a picture, the Copy key copies the whole drawing once the element has
the focus, as a click gives it; nothing is shown. It is what the app's Copy puts on a
page's clipboard (*A structure edited in any page*), by the same code: the forms and
their writing (`Workspace/copyForms.ts`), the PNG with Meno's record in it
(`Workspace/copiedPng.ts`) and the clipboard (`lib/platform/page/clipboard.ts`). Where
words of the page's are selected, the key is the page's. `copying.ts` holds the rest of
it, fetched with the first copy and built by itself into `dist-web/copying/`, as what
edits is into a folder of its own; nothing of what edits is fetched for it, and it
reaches no 3D engine, no React and no worker (`tiers.test.ts`): the record and the flat
files are `utils/copyRecord.ts`'s, molecules in 3D written by `copyPaste.ts` in the app
alone. Once what edits is on the page, that copies, by its own modules. A picture
made beforehand copies the structure written beside it (`smiles`, `src` or a text); with
none beside it there is no structure to copy, and the clipboard is left as it was.

`copy()` does the same for the page's script, or, while a visitor works in the element,
what the Copy key would copy there. It is a promise of whether the browser's clipboard
has the copy, its words at least, and is never refused: what is wrong goes to the
console. A browser may let a page write its clipboard only from a person's press, so
call it from one, a button's click; called outside one it gives `false` where the
browser refuses, the copy then kept for a paste on this page alone.

`npm run build-web` (`vite.web.config.ts`) builds it into `dist-web/`, apart from
the app's build: ES modules, with the typefaces beside them, each found from where
the module is, and the licences of all it holds (docs/RELEASING.md, *Third-party
notices*), and what makes the folder a package (*The package for web pages*
there). It comes in parts, each fetched when something given needs it:

- the element (`element.ts`, `faces.ts`): attributes, what is shown, faults in a
  sentence. No chemistry and no drawing.
- the picture (`picture.ts`): what draws. Nothing that reads a file or lays a
  structure out.
- the reader (`reader.ts`): a molfile or an RXN file, read.
- the layout (`layout.ts`): a SMILES, or a file with no places. The engine is a
  file of its own beside it, which the layout's worker takes too, and so is what
  the app's page has of it from the first (`layoutShared`).
- the writer (`writer.ts`): the structure as text, fetched where its text is asked
  for, by `get` or by the form it is a field of.

The engine runs in the app's own layout worker (`Workspace/chem/layOut.ts`). A
browser starts one only from the page's own site, and a page's policy may forbid
it, so before its first layout the element looks for a way that is let be
(`lib/work/workerWays.ts`): the worker from its address; a worker made in the page
that imports that address (`worker-src blob:`); and, where neither starts, the
page's own thread. The drawing is the same in all three. A policy that asks for trusted
types (`require-trusted-types-for 'script'`) lets neither a picture be read into the page
nor a worker be made: no structure is shown under one, and the mark says what the browser
said. The app does not look:
it starts its workers as it always did. The workers of what edits are not asked:
where the files stand on another site than the page, which a browser can tell
beforehand, the build has each started from a line made in the page
(`workersFromAnywhere`, vite.workers.ts).

A site that is built imports the package in a script of its own, and its build takes
the files apart: it takes a worker by its address for one file, and copies it without
what it imports. So the package holds the element twice. What a page asks for by a
`<script>` is the set told here; what a build takes by the package's `exports` is in
`bundled/` (`forBundlers`, vite.web.config.ts), of the same modules, with every
worker whole, a module, and every address written `new URL("x.js", import.meta.url)`
(`addressesWritten`). A worker that may start another names it in the same way.
The typefaces and the licences are there once, for both. A worker in `bundled/` is
not started from a line made in the page: a build knows one by `new Worker` of the
browser's own, so its files have to stand on the page's own site.

The app's build bundles each worker whole, by itself. Here the worker is one more
entry of the same modules (`vite.web.config.ts`): a module worker imports as a page
does, from the site its files are on, so it takes the picture's and the engine's
files the page has already fetched, and each is fetched once. That is the browser's
cache at work: a site that forbids its files to be kept (`no-store`) has them
fetched again for the worker. Their names change with what they hold, so they may
be kept for good.

`tiers.test.ts` follows the imports of each part and holds what it may reach; none
reaches the app's page, a store, React or 3D. `npm run web-sizes` builds them and
fails where a part, or all that a page of one kind fetches (`scripts/web/parts.ts`
`PAGES`), gzipped, is over its ceiling in `src/web/sizes.json`, or has none; so too
where a part built apart is in more files than its ceiling there. `npm run
browser-element` works the built element in a page that is not Meno's
(`scripts/browser/README.md`).

A typeface declared inside an element's own root is not taken by browsers, so the
faces are made by script and added to the document's set (`faces.ts`), once, under
their own names, for the picture and for the page where it is edited alike. There is
one for each weight a label can be set in - regular, medium, semibold and bold, each
with its italic - of the same face as the app's (`faces.test.ts`). Added, a face is
fetched only when a letter asks for it: the italic for italics, the medium for a
drawing in the style Slides, the Japanese one for Japanese letters. A drawing is shown once
its faces are there. Meno's colours are held on the element, not on the page.

With a `name` the element is a field of the form around it (a form-associated
custom element). The form is sent the structure as SMILES, or with
`form-value="molfile"` as a molfile, by the same writers as `get`: from when `ready`
is settled, and after each change by the time `change` is told; a call of `clear`,
`undo`, `redo` or, once settled, `cleanUp` is in it at once. An element with nothing
on it sends an empty value; one whose structure was not read, or has none of that
kind, sends nothing, so that a site is never told of an empty drawing that is not
one. Without a `name` it sends nothing and fetches nothing for it; with one, what
writes the text is fetched as the page opens. A form's reset puts back what the
attributes give, as a field's does, not what the page's script set by `value`.
Disabled, by its own attribute or a `fieldset`'s, it is looked at alone: the page
goes and the drawing stays. Where the browser fills a form in again, a page gone back
to, what was drawn comes back as it lay, but not its undo: the browser is given a
molfile, or an RXN file of a reaction, to keep, and nothing of an element that was not
changed.

### Steps and results in any page

A workspace's file with a workflow that has been run stands on an element's page as
it was left: its sets, wires and cards, the tables, energy diagrams, lists, molecules
and pictures its steps gave. Nothing is run there: a page in a browser has no jobs, so
the part `calculations` is not there, and with it no Run, Stop or Adopt, nor *Show files*, which
opens a folder.

- **What a step says.** Whether what comes into a step is still what it ran on is told by
  a key (`workflow/flow.ts` `inputKey`), and its options are in it, whose defaults its
  plugin says. Where no plugin can be had (`workflow/doers.ts` `beyondReach`: the shell
  has none, and the step's is not known) they are taken from its run, which keeps
  them all however it ended, with the step's own over them; one of its own that the run
  has not is one its plugin no longer takes. So a step done, failed or stopped says so
  still, and one set otherwise, or given another input, says that it has changed. Two
  runs have no key to be made again (`keyTells`): one in a file saved before runs kept
  every option, and one of a step made from its plugin alone or from seeds, whose key
  has the plugin's version in it. They go by what the run does keep, its options and
  the structures drawn that came in, and say nothing has changed that these do not
  tell. In a shell that has plugins nothing of this holds.
- **Looked at**, a card is opened, its options and its runs read, and shut. What would
  change them cannot be pressed (`StepCard` `looked`), as the store would do nothing.
- **Who did it and with what** are said as the card said them in the app: each run
  keeps the plugin's name and its options in words, and a picture rendered with a
  look from a plugin that plugin's version, so that it is still what it ran on
  (`workflow/doneBy`; docs/FILE-IO.md). The options themselves are not shown, since
  nothing there says what they may be. In a file saved before these were kept, the card says what
  the app says of a plugin it does not know, and such a picture is said to have changed.
- **A log** is offered (*Show log*) only where the file kept it (`workflow/keptJobs`
  `logHad`), and is read out of what the page holds of the file; saved again, the file
  keeps the job files it had, and a job it had nothing of is left so. A step saved while it ran says
  *Running*, with nothing turning: whether it runs still is not known there.
- **A table is opened**, sorted and scrolled, a diagram's level pressed and conformers gone through and shown
  together whether or not the page may be changed. What opens in the column is offered where the column is (the part `texts`).
- Parts left out leave the document whole: it is drawn and saved with its steps and results.

`npm run browser-element -- steps` opens such a file, looked at and edited.

### A structure looked at in any page

Looking is the app's own page too, with `use="looked at"` (*The parts of the page*):
a visitor moves, zooms, selects and copies on it, and what was given stays as it is.
`editor.tsx` mounts it as it does for editing, by the same switch from the picture
(*A structure edited in any page*, below); what follows is what differs.

- **Fetched on sight.** Once the first element comes near what is seen and the browser
  is idle, the page's modules are fetched, once for all of the elements, looked at or
  edited; at once where a visitor reaches into one before that. It is mounted in an
  element only when that one is first reached into: the pointer over it, the focus, a
  tap. Where the modules cannot be had the picture stays, and the console says so.
- **The last frame stays.** One page is drawn at a time. The one left keeps its last
  frame on its own canvas for as long as it is not in front (`pageRenderer.ts`
  `STILL_KEPT`; in the app a tab left keeps it for a moment), so the visitor's zoom and
  selection stay as they were, to the pixel. No picture is written anew. Such a page still
  draws what changes on it (`Workspace` `seenBeside`), on the one renderer, which the page
  in front has again before the screen is drawn: a light or a mark on its way as the page
  was left comes to its end, and an element made another size shows the page at that size.
  Till that is drawn the frame stands about the middle, as large as it was, never stretched.
- **Within its corners.** The page is cut to the rounding a site's `border-radius` gives the
  element, inside its border. Menus and tips lie in a layer of their own and stand out of it.
- **One press, one thing.** A drag moves the view wherever it begins, but on a molecule in
  3D it turns that. Which it is, is told by what the press is on (`Molecules3D`, `pressed3d`),
  not by what was last found under the pointer: a finger comes with no move before it.
- **Any size.** An element looked at is as large as its picture, or as the site says;
  only one that is edited asks for room to draw in.
- **Copy** with nothing selected copies the whole, wherever the pointer is.
- **What is given is what is given back.** `get`, the form's value and `empty` are of
  the structure as it was given; no `change` is told. An element disabled by its form
  is looked at.
- **No structure, no page.** A picture made beforehand with no structure beside it, and
  an element with nothing on it, have no page.

### Molecules in 3D in any page

A file of places given by `src` or `value` - XYZ, PDB, a MOL or SD file whose atoms
spread in depth - and an SD file of several records are shown on the app's page alone:
`picture.ts` says so of them (`onPage`), and `editor.tsx` opens the file as the app
opens a tab with one (`processFileContent`, `readEach.ts` `openStructure`), seen whole.
So a molecule is turned, its frames and a stack gone through by their chip, and its
distances, angles and torsion angles measured, as in the app; with `edit="on"` they are
set and typed. What needs saying of the file is said by the app's own notices.

- **Before the page is there** the element shows what its author wrote inside, an
  `<img>` made beforehand; with none, an empty box of 240 x 180 px at least. Nothing is
  drawn in place of the molecule.
- **Shown in turn.** With no `<img>`, each such element that is seen has its page drawn
  without being reached into, one after the other on the page's one renderer, and keeps
  the last frame. None takes its turn while a visitor is at another. With an `<img>` it
  waits for the visitor.
- **Turning.** With `turning="on"` the molecules turn by themselves, each once round in 20
  seconds, about the upright through its middle, while in sight: beside the page in front
  too, each drawn on the one renderer in turn (`STILL_KEPT`). The visitor's first press, key or wheel in
  the element ends it for good; pointing at it does not. Where the visitor asks for less
  motion (`prefers-reduced-motion`) nothing turns. Nothing written is no turning.
- **What it gives.** `get("sdf")` gives each molecule as a record, as Export does; a
  molecule in 3D has no SMILES, molfile or picture there, and says so. Its form is sent
  nothing of one only looked at. `ready` is settled once the file is had: it is read on
  the page, and one that does not read is told by `error` then.

`parts` names the parts of the app's page the element has (*The parts of the page*),
apart by spaces or commas: `parts="drawing molecules"`. Nothing written is every part a
browser's page can have. `calculations`, `conversations` and `pdfs` need a program of
the computer's: named, they are left out, and the console says so once.

### Files in any page

With the part `files` - there too where nothing is written in `parts` - an element with `edit="on"`
opens, saves and exports as the app does, by the browser's own means
(`lib/platform/page/files.ts`). The keys are the app's, heard only by the element that has
the keys (`Workspace/saveKey.ts` `keysOf`); its *Open*, *Save* and *Save as* have no button
there, as those stand in the app's title bar, which is not the page's. For a button of the
site's own - a phone has no keys - `open()` and `save()` do what the two keys do
(`hearOpenKey`'s chooser, `askSave`), and each is a promise of whether it was done:

```html
<button onclick="document.querySelector('meno-workspace').open()">Open</button>
```

To be called from a person's press, as a browser asks for a file only then. Of an element
only looked at, `save()` writes nothing, as the key there, and `open()` is refused in a
sentence; so is it without the part `files`.

- **A workspace's file** (`.meno`) given by `src`, or its JSON by `value`, stands on the
  page whole: drawings, molecules, words, texts, tables, pictures, slides. It is told by
  how it begins, so its address need not end in `.meno`. What of it could not be read is
  said by the element's mark. No picture shows it, so it waits for its turn as a file of
  molecules does.
- **Opened** by Ctrl/Cmd+O from the browser's chooser, or by a drop on the element: put
  down as the app puts them (`giveFiles`, `openFilesAt`). A workspace's file takes the
  place of all there is, as one step, so undo brings back what was there: the page has no
  tabs (`Workspace` `inPlace`). Of several, the first is opened and the others are named.
- **A drop** is told by the node under it (`lib/page/heardAt.ts`), which outside the
  element's root is hidden. Files dragged over an element whose page is not there yet
  bring it, and are opened once it is there.
- **Saved** where the browser asks where, which then takes the next save without asking;
  downloaded where it does not ask. Save suggests the name of the file given or opened.
  A shell that adds nothing to a file it writes says so (`takesWhole`): what the workspace
  keeps - texts, pictures - is then put into the file by the page (`workflow/keptJobs.ts`
  `piecesPutIn`), where the app's shell adds it as it writes. So Meno opened whole in a
  browser saves them too.
- **Exported** by the menu of what is selected, as in the app, the plugins' kinds aside.
- **Looked at**, an element takes no file and saves none: its save and open keys and a
  drop on it are the site's, and *Export* and *Save picture* stay where the menu has them.

### The column in any page

Texts, tables and pictures stand on an element's page as in the app, and texts and tables are
read in the app's column (`TextColumn.tsx`), which lies over the page's right side within the
element's box. A file saved with its column open is given with it open, and is seen whole in
what the column leaves of the page, as small as that takes, down to a tenth; the column shut, it is
as large as the whole of the element lets it (`utils/viewRoom.ts` `LEAST_OPENED`).

- **Edited**, a text is typed in there with the app's keys, each a step to undo. The keys of a
  text's field are its own: neither the page under it nor the site hears what is typed.
- **Looked at**, a text is read, selected and copied, and nothing typed, pasted or taken away
  changes it, on the screen either (`TextEditor/editor.ts` `asRead`). The column is shut and a
  text's tab closed as in the app, and two clicks on its sheet on the page open it again.
- **A narrow element.** The column is never wider than the canvas: in an element narrower than
  the least it is dragged to in the app, it lies over all of the page, and its own button shuts it.
- **The wheel and a finger over it are the site's** until the element has the keys, as they are
  over the page (`editor.tsx` `keysOf`).
- **A PDF** is read by no page in a browser yet: its sheet keeps its place on the page, blank
  with its name, what is kept of it is saved as it was given, and the console says so, once for
  all of them. Its own bytes are not in a file saved there, and the app says so as it saves.
- **None of the site's look comes in.** What a site writes on what is round an element - a
  colour, letters' size, weight and spacing, the way they run - would come down to what the app
  draws in HTML, as to anything in a page; the element's page begins anew from the browser's
  first values (`OWN`), and so do the picture and the mark (`element.ts` `LOOK`). `all` leaves the
  direction as it is, so that is said by itself. Two things come in: whether the site hides what
  the element is in, and the pointer it shows there.
  Nor does the size of the site's own letters, which a rem follows (*The two style sheets*).

### A talk in any page

Slides on an element's page are gone through as in the app (docs/PRESENTING.md), looked at or
edited: *Present* in the menu on empty space, *Present from here* on a slide, and the app's
keys while the element has them. `presenting/Presenter.tsx` gives the talk, and nothing of it
is written again; what is the page's is where it is given.

- **The element's own full screen.** `lib/platform/page/window.ts` is given the element whose
  page is in front (`editor.tsx` `inFront`) and makes that alone full screen, as the browser
  does it, never the site's document. There it goes to the screen's edges, without the border
  and corners its author gives it.
- **No second window.** The presenter's view is a page of Meno's own, which a site has not:
  with a second screen too the talk is given on one, the notes while S is held.
- **Over with Escape, or as full screen is left.** A browser's Escape out of full screen
  reaches no page as a key, so the window's part tells of it (`onFullScreenLeft`), and the
  talk ends; so it does in Meno opened whole in a browser. The site's page is then as it was,
  scrolled as far down, and the element has the keys it had.
- **Where the browser gives no full screen** - a phone's, a frame that does not allow it - the
  talk is given in the element's own box, at its size. It ends with Escape too, and once the
  keys have gone from the element to elsewhere on the site's page, as by a tap there.

### A structure edited in any page

With `edit="on"` the element's drawing can be changed, on the app's own page; any
other word is "off", the default, looking only. The element draws nothing of its
own to say which: no icon, no button.
`src/web/workspace/editor.tsx` mounts `Workspace` in the element's root, over the
picture. Nothing the app does is written again for it. `Workspace` takes the
parts of the app's page it has by one prop, `parts` (*The parts of the page*,
below), from the element's attribute of that name. With `parts="drawing"` it is the
drawing alone: no column, no slide, nothing made in 3D - so no menu offers a render, a
slide, a step or a table there, and no file is opened, dropped or saved. What is kept for
another time is not there with any.

- **There when it is reached into.** The pointer over the element, or the focus
  coming to it, mounts the page, which one import fetches (`tiers.test.ts`) - on
  sight, as above. Till it is drawn the picture stays. The least room to draw in
  is 240 x 180 px, which an element with `edit="on"` takes by itself.
- **The switch.** The page is seen from where every atom lies where the picture has
  it, at the picture's bond length (`utils/seenFrom.ts`: `seeFrom` sets a page's view
  at once, by its store; `seenAsIn` works out from where). It fades in over the
  picture only once `Workspace` has told `wholeDrawn`: the first frame drawn since it
  came in front with nothing on its way and every letter set
  (`components/wholeFrame.tsx`; what waits for its letters says so in its
  `userData`). Each showing has a `wholeDrawn` of its own, told even where the page was
  put by and shown again before it was drawn in between. Till then the page is not seen (`components/pageSeen.ts`), and nothing
  on it eases: letters, structures and the lines of tables stand there as they are
  given, and what is taken off is gone, so that no easing is waited for. From then on
  all of it eases as in the app, whose page is seen from the start. Given back, the picture written anew is laid under the page atom on
  atom, the page fades off it, and only then does the picture go to its own place,
  where the page had been panned or zoomed. The element keeps its size throughout.
- **Built with the picture's parts, each module they share cut in two.** What only the
  page asks for is in `dist-web/editing/`, its workers with it, which have a ceiling of
  their own (`editorWorkers`); the parts in `parts/` that showed the picture are the
  page's too, and no visitor fetches them twice. A bundler keeps a module in one file,
  with all that anyone calls of it, so every page that shows a structure would fetch what
  only the editor calls of the modules both run on. `vite.shared.ts` therefore cuts each,
  between its statements, as the build reads it: what the picture calls, with all that
  calls and all that is done as the module loads, and the rest, which imports that. Each
  statement is in one of the two, as it was written, so what a module keeps is kept once
  for the picture and the page. The sources, and the app's build, know nothing of it.
  What the picture calls comes first, so a constant of the rest may be worked out after a
  statement written below it: where one of the two reads what the other changes, by the
  names said there, the build stops and names the module and the constant (`outOfOrder`).
  What a function called there reads or changes is not followed.
  The one helper of the bundler's that the picture's parts call is written into each: in a
  file of its own, which the page asks for too, a picture would wait for one more answer
  from the site. What copies a structure only looked at is still built by itself.
- **Its workers' files, cut otherwise than the app's.** The source is one; the two builds
  put it in files each for where it is run. The app reads its files off the disk, so each
  of its workers is built whole: a file shared with the page holds all the page calls of
  it, and the worker would take in more than it runs and answer later, for nothing. A
  visitor fetches them over a line, so there the four largest workers (what lays out, what
  a molecule is read by, what drafts a conversation's rewrite, what reads the structures
  of a PDF's figures) import the page's files, for some 400 kB each not fetched a second time,
  and each is a thread of its own as before. The others stay whole there too, for little
  to fetch, or because they would answer later by more than the fetch takes:
  `vite.workers.ts` names every worker, with the reason. The build ends at one it does not
  name. A new worker gets a question in `scripts/browser/workers.ts` as well, by which
  `browser-element` starts each as built and holds its answer.
- **One page drawn at a time.** The app's pages share one renderer (`pageRenderer.ts`),
  so of several elements the one reached into last has its page; the others show the
  picture of what they hold, their documents, undo and selection kept. So however
  many there are, the site's page holds one WebGL context of Meno's.
- **What it is given.** The drawing the picture was made from is put down as a paste
  is, and its history begins there. `smiles` and `molfile` are then had at once;
  `get` gives what is drawn now; `undo`, `redo`, `clear` and `cleanUp` do what the
  app's do. `change` is told once for each step made, taken back or done again,
  `editchange` as `edit` changes. With `edit` turned off the picture is written anew.
- **Keys** are heard by the element's host while the focus is inside it: from a
  press or a tap on it, or Enter on the element reached by Tab. The undo keys are
  the app's own (`lib/doc/undoKey.ts`); the save and open keys are the site's without the part `files`. An Escape
  with nothing under way gives them back, the focus then on the element itself, from
  where Tab goes on; what is under way - a gesture, words typed, a menu, a
  selection - it ends first (`columnEscape.ts` `onceEscapeHeard`, which shuts the
  app's panels by the same rule). So does a click elsewhere, and Tab leaves
  always. A key the page did something with, or that types, is no key of the site's
  as well. Where what had the focus is taken away - a menu shut, a field done with -
  the page has it again, as the app's window does.
- **The wheel and fingers** are the page's only while it has the keys (`Host.hears`):
  before that the site scrolls as over a picture, also by a finger begun on the
  element (`pageTouches.ts`, which decides whose a touch is on the element as it
  does on the app's window). A pinch zooms the page and never the site
  (`lib/page/noPageZoom.ts`, put on the window by the app). A pointer passing over
  another element leaves the one being worked in its page.
- **The site's selection and clipboard** are its own: what keeps Select all and Copy
  from the app's own words is heard on the element's host, so only with the focus in
  it.
- **Copy, Cut and Paste** are the app's (`clipboardActions.ts`), for the element that
  has the keys. The page's clipboard takes a `smiles` beside the record, so a copy is
  a SMILES in plain text, a PNG, and HTML that holds that PNG whole
  (`lib/pictureHtml.ts`): a browser writes a PNG anew, without the record in it, and
  keeps HTML. The app reads the record out of that HTML too, where the PNG beside it
  has none. The page keeps its last copy whole besides, one for
  every element whether looked at or edited, known again by its words and
  the size of its picture, so a paste on the same page needs nothing of the browser
  but that. A paste into another element while something is still being copied takes
  what is copied. A paste's key is held until the browser's own paste event tells what is
  pasted, for which it asks no leave; one that tells nothing within 300 ms, and the
  menu's Paste, read the clipboard, for which it may ask. Where the browser refuses a
  copy, the words and the record go by a copy event, or stay on this page alone, and
  the app says that there is no picture.
- **What a paste brings** beyond drawings - molecules in 3D, pictures, PDFs, texts,
  slides, a workflow's parts - is not put on the page (`copyPaste.ts` `keptOf`):
  the rest is, and that something was left out is said where the app says what a paste
  could not read; of a copy with no drawing in it, that nothing reads as one. A list of
  SMILES and a text of coordinates, which the app shows first, are words there.
- **Nothing is kept** in the browser's storage: the platform it runs on is a browser
  page's without it.

### An element in any author's page

What an author's page does with an element, beyond a line written in it. `scripts/browser/anyPage.ts`
holds each (`npm run browser-element -- any`).

- **Attributes are properties too.** A library that puts a page together by script sets a property
  where an element has one of the name, and an attribute elsewhere; one that can only be read stops
  it. So each attribute is a property that writes it, those of two words as script writes them
  (`drawingStyle`, `formValue`); nothing, or `false`, takes it away. `smiles` read is still the
  structure as it is being edited. `molfile`, `empty` and `ready` are no attributes, and are only read.
- **Given at any time.** A property set before the element's script has come hides the class's own:
  it is taken off and set again as the element comes into the page. What is given while the element
  is out of the page is drawn there; what was on its way as it was moved is begun again.
- **Scaled by what is round it.** Under a `transform` or `zoom` a pixel of the element's is not one
  of the screen's, and the app reads both. The page is laid out as large as it is seen and scaled
  back into its box (`utils/fitsScreen.ts`), so that in it the two are one: the pointer, the canvas and
  the menus agree as in the app's window, a drawing is as sharp as it is large, and a menu's letters
  are as large as anywhere. What is fixed to the window is fixed to a corner of the site's there, so
  the layer of menus is moved to the window's. The scale is read as the page is shown, at each move
  of the pointer and as the window has another size, and what is seen of the page stays. An element
  turned round is not reckoned with.
- **Out of the page nothing holds it.** What draws an element's page listens on the window, watches
  the element and has a view on the shared renderer. Once the element is out of the site's page, and
  not only moved, all of that is let go (`away`); its document, with its undo, its selection and where
  it was seen from are the element's own, and are freed with it, or drawn from again where it is put
  back. No timer throws a drawing away.
- **A canvas that cannot draw.** `Workspace` tells of it (`canvasStopped`), and the element says why
  by its mark and an `error`, code `part`: no WebGL, or the app's own words. Its picture stays, where
  it has one, and one only looked at says nothing. A press tries again.
- **Printed,** a page of the element's is its canvas as it was last drawn; a molecule in 3D that has
  not been in sight yet has none, and its place is blank.

### The parts of the page

The app's page is made of parts, each with a name (`Workspace/pageParts.ts`
`PARTS`): the drawing, molecules, pictures, files, texts, PDFs, slides, steps,
calculations, results and conversations. A workspace is mounted with "all" - every
part there is, now and later, as the app is - or with the names of some, as the
element is with "drawing". The drawing is the page itself and always there. A part that is not there is not greyed: nothing
of it is offered, and no key is taken for it.

A workspace is also told its use (`use`, `PageUse`): edited, as the app always is, or looked at. On a page looked at the lists
offer only the entries that say they change nothing given (`changes: false`) - copied, exported, turned, measured, selected; an
entry that says nothing of it counts as changing, and a menu left with no entry is not drawn. What only shows, copies or saves a file
is offered too, and a rule stands between two groups that both have something left (`menuRules.ts` `offeredWithRules`).

On a page looked at, what would change what it was given does nothing, quietly, and that is held in three places. The store's calls
(`store/lookedAt.ts`): each not named there as leaving what was given alone does nothing, so a call nobody has thought of is held
back too. The press (`PanZoom2D`): a drag moves the view wherever it begins, but on a molecule in 3D, which it turns; a click and a
long press select, and a box is drawn, as ever; what goes through frames under the pointer, and what is laid over the page, keeps the
drag it has. The document (`keepGiven`): an edit that changes more than the measurements and the
other look of molecules in 3D, and what is read of the page's texts and PDFs in the column, is refused - in development and in tests it throws, naming the edit - and undo goes back over the
visitor's own steps alone. What a reader learns by itself of what was given (`learnt`) - of a molecule, of a PDF's pages - goes through, and so does what the page is given
anew (`reset`). `npm run browser-looked` walks over such a page in a browser: every menu entry and every key on one of every kind of
thing (scripts/browser/README.md).

- **A part's record** says what it brings and what of the platform it cannot be
  without (`needs`): where the shell has no PDF reader there is no `pdfs`, whatever
  was asked for. `partsHere` works out once, as a workspace is mounted, which parts
  it has; nothing asks which shell this is.
- **Each entry of a list says its part**: a row of Quick Add, a command of the empty
  page's menu, a kind a copy may hold (`copyPaste.ts` `COPY_KINDS`). A menu is of the
  part of what it is on (`PartMenu.tsx` `MENU_PART`), and an item of another part
  says so - *Export* on a slide is of `files`. An entry of two parts names both, and
  is there only with both. The types ask for the part, so a new row, command, kind
  or menu without one does not compile.
- **The list is filtered once, where it is made**, by one function (`useOffered`). A
  component handed something to do by the workspace is handed it whatever the parts
  are; it is the list that leaves it out.
- **What mounts a whole part** - the column, the drop of files, the save key - asks
  for that one part at its door (`usePartsGiven`).
- An entry can say whether it changes what the page holds (`changes`); one that does
  not say is to be taken as changing it. Nothing reads it yet.
- `partsLists.test.tsx` keeps every list, entry by entry, with all the parts and with
  the drawing alone: a new entry is a line there.

Whether Tab sets a list's item in, or leaves the words for what is after them on the
page, is no matter of parts: it is whose keys they are, asked of the host.

### A part fetched when it is needed

What a part runs may have a door: one module of its own in `Workspace/parts/` that gives, as one object, the components the page mounts
of it and the functions the store asks of it. Everything outside the part takes it from the registry (`parts/registry.ts`) and by no
import: `part(name)`, the door or null and never a promise; `usePart(name)`, the same for what is drawn, drawn anew as the part comes,
which ends no drag on the page: one is heard on the window or by the canvas, and neither is made anew;
`need(name)`, which fetches it, once however many ask; `whenThere(name, act, lost)`, a gesture done at once where the part is there, else
kept and done in its order as it comes. Those with a door:

- `calculations`, what runs a workflow's steps: a step's run from its start to what it gave put on the page (`store/slices/stepRuns.ts`),
  the work of Meno's own steps (`workflow/meno`, `structureSteps`, `run`) and the reading of what a program gave (`workflow/programs`). A
  document needs it for a run under way alone, and in a browser, which runs no job, for nothing: there a job a file names is neither
  looked at nor stopped, and only an earlier run asked to be shown fetches it. The store has the acts of a run from its making
  (`store/slices/runs.ts`), each kept till the part has come. The page keeps what a step is and what it gave, how a set is laid and which
  runs still stand (`workflow/setsLaid`), what makes two structures one compound (`compoundKeys`), and what a file and a card ask of a
  program's answer (`programsKept`);
- `cleaning`, what lays structures out and makes them in 3D: Clean-up and *Draw flat*, a structure read from a SMILES, a MOL block, a name or a
  ring's size laid out, molecules in 3D made from a drawing and a drawing from one. All go by the one door (`chem/cleaningAsked`), so a
  structure is drawn the same whichever way it is asked for. It is no part by name, and no document needs it: what it makes is a drawing or
  a molecule like any other. In a browser it is asked for as Quick Add, or the menu of the page, of what is drawn or of a molecule in 3D,
  opens, by a SMILES pasted, by the key and by the element's `cleanUp()`; a way to start the layout's workers that the page lets be is
  looked for with it, so a page only looked at starts none. Asked before it has come, a Clean-up is done as it comes, of the structures
  still as they were: one edited meanwhile, undone or taken away is let go of, as one edited while it is laid out is, and one drawn since
  is none of them. The page keeps what
  draws, what reads what a drawing states, and what is asked before: which structures a Clean-up is of (`chem/piecesAsked`,
  `partSelected`, `mappedSteps`), what of a drawing a 3D structure is made of (`chem/blocks3d`), whether two drawings say the same
  (`chem/sameStereo`), and the engine itself where a label's group is placed by it (`lib/chem/abbreviationPlace`);
- `exporting`, what is written of the page for other programs: the card *Export* opens, the pictures of a drawing (`exportMade`, `picture`,
  `render3d`), a PDB file, and the pictures a copy has with it, Office's among them. In a browser it is asked for as something is selected on
  a page being edited or a menu opens, so that a copy finds it there: a browser lets a page write its clipboard only for a few seconds after
  the press. A copy made before it has come waits for it; where it cannot be had, the structure is copied without its picture, and that is
  said. The page keeps a drawing's text as a MOL, SD, RXN or XYZ file (`fileActions` `drawnFileText`), what a copy holds for Meno, the
  reading of a PNG pasted (`structureInPicture`), and the saving of a workspace, which needs none of it;
- `column`, the texts and their column: the column at the page's side with all it shows (texts, PDFs, sets' tables, the slides' steps), what
  the canvas draws of it, the texts' sheets on the page, and the grammars both are read by. In a browser a document that holds a text, or a
  PDF read in the column, is shown once it is there; else it is asked for as a menu that offers a text, a table or the slides' steps opens,
  by a text's file dropped or opened, or by a copy pasted that holds a text. What opens the column or puts down a text is an act of the
  store, and `store/columnOpened.ts` keeps each till the part has come. The page keeps the texts, which of them the column shows
  (`utils/texts`), the room each sheet takes (`utils/textSheets`: a Markdown text's, laid out formatted, is measured by the part), and what a
  text is coloured as by its name and first lines (`lib/text/colouredAs`), told without a grammar;
- `conversations`, never fetched in a browser, whose page has none;
- `looks`, the styles' panels beside the page: the workspace's own styles and a reaction arrow's, with the style editor they show (which
  Settings in the app's window shows too). What a document carries of its styles, and what draws in them, is the page's. In a browser it is
  asked for as the page's menu, or an arrow's, opens; a panel is opened once it is there, so that it slides open whole;
- `pictureReading`, what reads structures out of pictures and figures (`lib/figure`, `utils/readFigure`, `pageStructures` ...). It is no part
  by name in `pageParts.ts`: a document never needs it, *Read as structure* does. In a browser it is asked for as a picture's menu opens.
  The tracing is done in its workers, there as in the app, and no plugin is needed for Meno's own reading. What the page asks of a figure
  already read - where it goes, which atom lies at a place, which structure the pointer is over, how a compound's number is written - is the
  page's own (`utils/figurePlaces`, `structureAt`, `compoundWords`, `boxWords`);
- `plugins`, the plugins online: the list of them fetched and read, the files of one got and checked, and the manifests of those in place
  read (`lib/plugins/online`, `catalogue`, `manifest`, `inPlace`). It is no part by name, and no document needs it: it is asked for by what
  offers a plugin where none here does what was asked. In a browser, where the shell runs no plugin, that is the line under Quick Add's
  field for a text nothing reads (`RoleOffer`), which asks for it as it appears and says from the press on that the plugins are listed, and
  the button that lists them for a file nothing reads (`ui/views/openFile` `sayNoneTold`). `lib/`, which imports nothing of the page's,
  asks no door: who has an entry of the list has it of what read the list, and gets its files by that (`lib/plugins/listed` `getPlugin`).
  The page keeps the list as it was read (`listed`), what is offered of it on this computer (`offers`), the plugins Meno knows of (`known`),
  what is asked of a manifest once read (`declared`: its marks looked for in a file, the names it is known by) and how far a first set-up
  has come (`setUpCard`). In the app the set-ups as Meno starts (`firstSetUp`, `usedBefore`) and Settings take the files as they are;
- `renders`, the card a render is asked in, the scene written of what is rendered (`render/renderScene`, `lib/scene`) and the renders under
  way with their frames (`render/renders`). What it makes is a picture, which no document needs it for. The page keeps which plugin renders
  and how far a job is said to be (`render/renderer`), and what may be asked of one, a step's options among them (`render/renderOptions`,
  `presets`, `filmSteps`). It is asked for as a menu that offers *Render* opens, or by a step that renders; where no plugin renders, as in a
  browser today, never;
- `workflow`, what draws a workflow on the page (`components/Workflow2D`): its sets' frames, its steps' cards, the wires and ports between
  them, what a step asks, and what a pointer does with each. In a browser a document that holds a set or a step is shown once it is there;
  else it is asked for as the pointer comes onto a selection's port or a selection's menu opens, by a step, a procedure or a table put down,
  or by a copy pasted that holds one. It is no part by name: a workflow is drawn on a page given without `steps` too. The page keeps what a
  set, a step and a wire are, and the port that makes a selection an input, with a wire pulled out of it (`components/SelectionPort2D`,
  `wireDrawn`): pulled before the part has come, the set is made and the wire let go where it was, as it comes; Escape, or the window
  left, ends the wire and not the set;
- `presenting`, the slides and print frames as they lie on the page, the talk given from them with its fades, morphs and the presenter's
  view, what a slide's steps are worked out by as one is added (`presenting/pairs`, `morphs`, `stepThings`), and what is written for paper:
  a frame's print, the slides' PDF, Export's PDF and columns. In a browser a document that holds a slide is shown once it is there; else it
  is asked for as the pointer comes onto one of Quick Add's icons for slides and print, as a selection's menu opens where the drawing is
  edited, or by a copy pasted that holds one. It is no part by name: `slides` in `pageParts.ts` says whether a page offers them, and they are
  drawn on a page given without it too. The page keeps what a slide and its steps are, how they are put down, moved, reordered, deleted and
  copied (`presenting/slideSteps`, `printFrames`). A talk asked for before the part has come begins as it comes, once, and not where a key,
  a press or a scroll came meanwhile (`present` in the store's slides).

What a step says of itself is of `calculations` and `workflow` alike: how it does its work and what it still needs of its options, each kind's in words of
its own (`workflow/kindSaid`, `stepNeeds`), and the files those words come from (`barrierStep`, `substituents`, `lib/nodes`,
`lib/energyDiagram` ...). A card says it and a run refuses by it; a page with no step asks for none of it, and the store asks it of the door
as a step is put down (`optionsNeed`). The page keeps the record of each kind (`workflow/kinds`: what it takes and gives, its name, its
options), by which a step is copied, saved and read back. A file goes to a page whole or not at all, so what the page asks of such a file
stands in one of its own: `entries` beside `entriesMade` (what a run makes of a set's entries), `converged` beside `convergedSaid`,
`checkOptions`, `stereoOptions`, `positions`, `enumerateRead`, `stereoColumn`, `lib/steps/numbering`, `lib/nodes/constitution`,
`lib/energyDiagramKept`. A new kind's words go in `kindSaid`, never in its record.

How they are kept:

- **One source, two lists.** `parts/all.ts` gives every door as it is loaded; `Workspace/index.ts`, which the app takes its page from,
  begins with it, so in the app every part is there before the first frame, a gesture is done in the turn it is made in, and nothing is
  fetched. `parts/onNeed.ts`, which `src/web/workspace/editor.tsx` begins with, says how each is fetched. They are the whole difference,
  and the types ask both for every door.
- **The records stay with the page.** What reads, settles, moves, selects, undoes and saves a part's things is the page's own (of
  conversations `conversation/ops`, `saved`, `scope`, `selected` ...), so a document is kept whole, to the byte, with a part never there
  (`parts/keptWithout.test.ts`). A thing whose part is not there is not drawn, and what is not drawn is not selected: Select all, a box and
  a lasso leave it (`conversation/selected` `inSight`), so nothing is moved or deleted unseen.
- **Nothing comes later than the rest.** `parts/needs.ts` says which parts a document needs to be shown, those that draw what it holds, and
  the element mounts its page once all of them are there: till then its picture stands. One that does not come is a fault of the element's,
  `part`, as its file's not coming is, and the page is not shown.
- **A gesture whose part is still coming is kept** and done as it comes (`parts/asked.ts`: `doWith` for one act, `onceThere` for one
  that only puts down what the part draws, `doorFor` for what waits anyway; `toCome(name)` says that a part is fetched here and not there yet, never so in the app). `useAhead` asks for a part before the
  gesture, once, where what is drawn offers something that needs it.
- **What is kept so comes out as it would have with the part there** (`onceThere`; of the selection, `onceThereAbout` in
  `parts/askedAbout.ts`). It is kept with the things it was asked about, by their ids: the place it takes is worked out from them as they
  stand when the part comes, what is gone of them left out, and with none left nothing is done. The same asked again while it waits is
  done once. It lets go of the selection, and takes the keys, only where the person has not gone on to something else. It goes on the page
  between two of their steps, and is one step to undo with the frames it fits and what those move. While it waits, an undo with nothing done
  since takes back that alone, as it would have with the part there; any other undo or redo lets go of all that waits, since done
  afterwards it would put out of the history what is to be redone.
- **One that does not come** is let go: what was kept for it is never done, and the page says so by its notice mark, one mark for a part
  however many gestures waited; the next need asks for it anew. `npm run browser-element` refuses the part of a picture's reading once and
  holds all of this (`scripts/browser/pictureRead.ts`), and holds the styles' panel back to see it slide open whole once it comes
  (`stylesOpened.ts`), and the texts' part, for a new text and for a file that holds one (`textsFetched.ts`), and the workflow's,
  for a wire pulled out of a selection, twice, and for a file that holds a set (`workflowFetched.ts`), and the slides', for one put down from Quick Add and for a file that holds
  some (`slidesFetched.ts`), and the plugins', for a text nothing reads offered to be looked up as a name (`pluginsFetched.ts`).
- **Work stays where it was.** A part's workers are started by the part as before, and nothing of theirs runs on the page's thread.
  `npm run browser-element` prints the longest a part holds the page as it is read in, and holds it under 100 ms.
- **Kept apart by tests.** `parts/files.ts` names each part's own files, and those in its folders that are the page's.
  `parts/apart.test.ts` holds that what the element loads with the page reaches none of a part's own, and that nothing outside a part
  imports a file inside it; files of more than one part, which no page may load, are listed there too (`OFF_THE_PAGE`); the app's own window (`App.tsx`, `main.tsx`, Settings) is named there. `src/web/sizes.json` has a ceiling for each part
  and one for the page by itself.

### What is laid over a page

Menus, lists, tips, questions and a card carried are drawn over the page, not
in it, so that nothing round them cuts them off. The page says where they go:
`usePage().layer`, the target of every such `createPortal`. In the app's window
that is the document's body. A page drawn in a root of its own, as an element
in a site's page keeps its inside (a shadow root), is given a layer in that
root - `new Page(layerIn(root))` - where the page's styles hold and the site's
do not. The layer is fixed to the window, so the element's box does not cut it
off (an element round it with a `transform`, a `filter` or paint containment
does: the browser then fixes it to that element). The title bar's menus, Undo's
and Save's, are the app's own and go on the body.

- An event out of such a root is told outside it as begun on the element, so a
  press elsewhere is told by `heardAt(e)`, the node it began on, never by
  `e.target`. The root must be open.
- A scroll, and the pointer going from one part of the root to another, are
  never heard outside it: what listens for them listens on `page.within`, which
  in the app is the window.
- A press that closes a menu or Quick Add only closes it, and goes no further -
  where it is on the page (`page.has(e)`). On the site beside the element it
  closes them and is the site's press all the same.
- What is drawn over the canvas as HTML (`PageHtml`) has a React root of its
  own, and is told its page again there.
- The menu for words (`TextMenuHost`), a compound's card and a structure
  carried out of a PDF are drawn where they stand in the tree, fixed to the
  window: whoever draws a page in a root of its own puts the first in the
  layer, or what the site shows over the element covers it.

`src/ui/overlays.test.tsx` holds what the app does, and `overlaysInARoot.test.tsx`
the same for a page in a root of its own, and that no file goes round either.

## Directory map

```
src/
  App.tsx                 tab reducer wiring, TopBar + Deck
  lib/core/               tab state: types.ts (TabKind, State, Action), state.ts (reducer)
  lib/chem/               layout2d.ts (2D depiction primitives), style.ts / styleFields.ts (drawing style),
                          labelFonts.ts (label typefaces, letter by letter), kerning.ts (how a typeface's
                          letters stand together, from its file), readerFaces.ts (the typefaces a
                          metafile names for letters its own has not: docs/FILE-IO.md), ctfile.ts (molfiles,
                          SDfiles and Rxnfiles read as CTfile Formats has them: docs/CTFILE.md),
                          pdb.ts (PDB files read and written as the wwPDB's format v3.3 has them)
  lib/platform/           which shell Meno runs in, and what it has (*The platform*): types.ts, app/, page/, none/, start.ts;
                          shellTies.json, shellAsks.json: the files that still reach the desktop shell, or ask which it is,
                          for themselves
  test/plainOnly.ts       a platform held to plain data, for its parts' tests
  test/appsPdf.ts         the app's reader of PDFs as the platform, for tests that stand in for its commands
  test/appsFiles.ts       the app's files likewise
  test/appsPlugins.ts     the app's plugins likewise
  test/shellTrace/        what reaches the desktop shell in a fixed set of runs, held to the byte
  lib/page/               host.ts: where a page hears its keys, the wheel and the focus (*Where a page hears
                          its keys*); typesInto.ts: whether a key is typed into something
  web/                    what shows Meno's drawings in a page, calling Meno's modules alone (*Meno in a browser page*):
                          workspace/renderStructure.ts, a structure given as text, as the app's SVG;
                          workspace/meno-workspace.ts, the element that shows one in any page; sizes.json, its parts' ceilings;
                          THIRD-PARTY-NOTICES.txt, the notices of the packages its files hold (npm run notices)
  lib/net/                network.ts: the network's record, consent, offline mode
  lib/io/                 kinds.ts: every kind of file Meno takes in, and what a file is - one
                          decision, by content, for Open, a drop and pasted text (docs/FILE-IO.md);
                          kindTold.ts: what a file is among kinds given, without those registered;
                          structures.ts: Meno's own reading of MOL, SD, RXN, XYZ and PDB files, run in
                          its worker, and the page's checks of what comes back (ctfiles.ts: of the first three); structures3d.ts: of files
                          with places in 3D - PDB, XYZ, and a MOL or SD file's records in 3D (ctRecords.ts) - reaching
                          no layout engine, SMILES reader or drawing's reader (structures3d.test.ts); drawingGiven.ts: the
                          fields a drawing a plugin's reader gives may hold, and its check; picturesGiven.ts: the
                          pictures handed over with it, gathered in parts and checked; writers.ts: who
                          writes each kind Export offers - Meno, or a plugin added - and what a
                          plugin's writer is given (`WrittenMolecule`, `knownOf`)
  lib/settings/           appSettings.ts: the app's settings and their text (kept by lib/platform `storage`); drawnBy.ts: what a drawing takes of them, without the store
  lib/input/              wheel.ts: a mouse wheel told from two fingers on a trackpad
  lib/pyEnv.ts            creates/validates the uv venv for a Python profile; how far its download has come; its
                          set-up stopped
  lib/options.ts          options in a general form: drawn by Meno, declared by Meno or a plugin
  lib/units.ts            Meno's units table (CODATA 2018): energies, temperatures, lengths, converted within a dimension only
  lib/boltzmann.ts        Meno's one Boltzmann distribution, and the one rule of how much a conformer counts in it (weightsOf): the 3D view's
                          shares, Populations, Ensemble energy, Put onto structures
  lib/entry.ts            the entry record a workflow's molecule is (docs/WORKFLOWS-FOUNDATION.md, PR 1)
  lib/chem/identity.ts    a structure's identity (its canonical text, Kekulé-free) and symmetry: orbits from the
                          automorphisms Clean-up's canonical search finds, and the group they generate, capped
  lib/doc/                documents and undo; savers.ts; saving.ts: which tabs say "Saving…"; beingWritten.ts, closing.ts:
                          the files being written, and the window's closing, which waits for them; menoFile.ts: the workspace file, a zip
                          (mimetype, workspace.json, files kept by SHA-256), written off the page
                          (menoFileWorker.ts) - docs/FILE-IO.md, *The workspace file*
  lib/roles/              the roles' workers (RDKit's, for now): client, sidecar, the MOL blocks they are asked about
  lib/calc/               readers of calculation output: the catalog, reading, promises, Meno's own reading
  lib/plugins/            plugins' manifests (data), read and checked; the plugins Meno knows of, found in their folders;
                          the roles and kinds of step Meno defines; each plugin's one worker (process.ts), its queue (queue.ts)
  lib/jobs.ts             jobs: programs run for a workflow's steps, apart from Meno (src-tauri/src/jobs.rs)
  lib/log.ts              the page's errors and warnings into Meno's log (see *Meno's log*)
  lib/chem/elements.ts    the one element table: symbol, number, name, colour, van der Waals and covalent radii, each column's source cited
  lib/ownMath.ts          Meno's own sin, cos, tan, atan, atan2, asin, acos, hypot, cbrt and pow, built only from + - * /, Math.sqrt and
                          BigInt, so that they give the same bits in every JavaScript engine: the engines round their own Math.sin and
                          the rest differently in the last bit, and the 2D layout, which weighs near-ties, drew differently on the Mac
                          and on Windows by it. Everything the layout runs takes these, and no ** (ownMath.sq, ownMath.powInt); eslint
                          (sameEverywhere) and src/lib/layout/sameEverywhere.test.ts hold it, `npm run layout-engines` measures it on a
                          Mac (docs/LAYOUT-2D.md, *The same drawing in every engine*)
  lib/chem/reactionSmiles.ts a reaction SMILES read into its compounds, side by side (docs/FILE-IO.md, *A reaction SMILES*)
  lib/chem/reactionMap.ts a reaction's full atom map in 3D, hydrogens included (accelMapper.ts: ACCeL's mapper, ported; docs/ATOM-MAPPING.md)
  lib/chem/atomOrder.ts   two geometries of one compound listed in two atom orders: which atom of one is which of the other, by bonds and by
                          where they stand, or why it is not certain (docs/ATOM-MAPPING.md, *One compound, its atoms in another order*)
  lib/chem/equalAtoms.ts  of a molecule's equal atoms, which is which so that one geometry lies nearest another: the least RMSD, every
                          atom counted, and whether every way was tried (the same place)
  lib/chem/writtenForms.ts whether two ways one structure is written are one by resonance, told by its electrons (the same place)
  lib/chem/superpose.ts   one structure in 3D laid on another: which atoms correspond - by their bonds (pairing.ts), or chain on chain
                          (chainsOnto.ts: by their sequences, align.ts, where these are more alike than chance makes them, kinship.ts, and
                          not only by what repeats in them, repeatedStretches.ts; by their fold, foldFit.ts; by their numbers) - what
                          the two hold otherwise, centres, double bonds, axes and metals (pairedUnits.ts, donorShape.ts), and what was
                          not compared (unreadHands.ts), the part of a chain that stands still (stillPart.ts), the rigid move and how
                          near it brings them (rigidFit.ts, which the conformers and the workflow take their fits and RMSDs from too;
                          docs/WORKSPACE.md, *Superposition*)
  lib/chem/reference.ts   a reference: the one way to name a thing on a page - an atom, its written H's, a bond, a gap, a ring and
                          its faces, a group, a structure, any other thing, a region of a PDF's page - its text, and how it is kept
                          through edits and copies (docs/REFERENCES.md)
  lib/chem/labelHydrogen.ts  the H a group's label writes, and the atom it is on (NHBoc's N, the O of CO2H's OH; none for a group's
                          name, THP): what a reference to a label's H's is kept by
  lib/chem/cip/           R/S and E/Z by Meno's own reading of the CIP rules: prepare.ts (the 1966 conventions), digraph.ts,
                          rank.ts (rules 1a to 5), in3d.ts (a molecule in 3D's) - docs/CIP.md; on the drawing by Workspace/chem/cipMarks (cipWorker.ts)
  lib/chem/names/         a compound's name read by the 2013 IUPAC rules: the one table of words, and every structure a name can be - docs/NAMES.md
  lib/chem/forcefield/mmff/  MMFF94 and MMFF94s (Halgren, J. Comput. Chem. 1996, 17, 490 to 641; 1999, 20, 720): every atom's type and charge, every term's numbers, the energy and its gradient; nothing in the
                          app calls it. molecule.ts puts a nitro group, an N-oxide, an azide and a sulfilimine in one form, however drawn; rings.ts says which rings the field's types take as aromatic (of five and
                          six, six pi electrons; used for the types alone, never shown: Meno's own rule is perception/aromatic.ts); types.ts gives each atom its symbolic type by its neighbours, then what an
                          aromatic ring makes of it, a hydrogen its own by the atom it is on, and the numeric type of each, or says in words why an atom has none; charges.ts shares each formal charge, adds the bond
                          charge increments, and names the bonds whose increment the tables do not list and the field's rule made. tables/index.ts reads the field's tables, which are in tables/text as numbers and
                          type names. Three readings are the tables', where the paper's list of types leaves a choice or says otherwise: a hydrazone's N-N=C nitrogen has an amine's type, since the field lists bonds
                          between those two types; a phosphonamide's nitrogen has a type of its own only on a phosphorus with two end oxygens; an amide's nitrogen on a sulfone is a sulfonamide's. A type depends on
                          how a cation or an anion is drawn where the forms are not alike: an aminopyridinium drawn with its charge on the amine, an amidinium drawn through a C=C.
                          parameters.ts looks up the numbers of every bond, angle, stretch-bend, out-of-plane centre, torsion and pair, by the types and then by the plainer types that stand for them, and says at which
                          level each was found; rules.ts makes what the tables have not (an angle's size and force constant, a torsion, a bond, by published radii and electronegativities). A bond the rule has no known strength for, between
                          two halogens, is refused, its atoms named. terms.ts holds the terms on flat typed arrays, energy and gradient in one pass and nothing
                          made in a call; index.ts puts them together as a field with `energy(x, g)` and `parts(x)`, the variant and the dielectric its options. Read from the tables where the text is silent or says
                          otherwise: a torsion has the class of a single bond beside it only about a single bond that is not aromatic, and the class of a ring of five only where no bond gives it another; a ring of four
                          with a bond across it is two rings of three; an atom whose type has four neighbours has no out-of-plane term with three; sulfur's V in the torsion rule is 0.48; a bond's length by rule has nothing taken off, and no part for multiple bonds at a hydrogen.
  lib/chem/perception/    the core of what the chemistry reads of a structure (one definition per concept): graph.ts (the graph the core
                          reads), facts.ts (a graph's neighbours, bonds, pieces and rings, worked out once per graph object), rings.ts (the smallest set of smallest rings, every ring alike in size to one - `ringsAlike`, which `Facts.everyRing` gives for one ring system on its first asking, the same rings whatever the order of the atoms - and what two rings share: spiro, fused, bridged - `sharesThreeAtoms`, the one test of two rings bridged), cages.ts (whether rings are bridged as a set, whether a ring system is a cage and which part of one is its cage core - read from every smallest set of its rings - and a cage's atoms whose configurations are tied, with the sizes they are read at named once: the one answer the layout, the stereo count, the CIP and the UI ask), aromatic.ts (Meno's rule for an aromatic ring: an atom's pi electrons, counted 4n + 2 by ring and by pair of rings fused at a bond; its count of an atom's pi electrons, charge and all, is the one lib/chem/aromaticSides takes for a five-ring drawn as aromatic), elements.ts (what kind of element: the metals, the elements that are none, and each set a reader takes, under its name), faceOn.ts (a ring, a chain or an alkene bound to a metal face-on, and what the metal takes of its atoms' valence: the one answer the hydrogens, the block a plugin is asked with and the over-bond rule ask; and which of its atoms' hydrogens the drawing leaves open, and which C=C it reads as an alkyne's complex, for *Check structures*), plainPair.ts (a plain line that holds a donor's pair - a ring's carbene carbon on a transition metal, an adduct of a boron or an aluminium - counted as the arrow it stands for: the one answer the hydrogens, the labels, the files and the over-bond rule ask), hydrogens.ts (an atom's hydrogens that are no atoms of their own, counted once - hydrogenCounts, an aromatic bond by its Kekulé order - the valence they are counted against, and Meno's other valence tables side by side, each under its name - a formula's, a label's, a carrier's, OpenSMILES's, and the lone pair's and the CIP's valence electrons - each imported back by the file whose table it is; lib/chem/molecule re-exports the count), acyls.ts (an acyl carbon and its kind, read from what it is bound to, never a name: an acid, an ester, an anhydride, an amide, a carbamate, a carbonate, a urea, a thioester, an acyl halide, a ketone, an aldehyde, with the atom of its double bond - an O, or the S or N of a thioamide's or an amidine's - and whether it is in a ring; `Facts.acyls` gives it on its first asking, and `isAcidCarbonyl` is the one test of an acid's carbonyl the layout asks), residues.ts (at a peptide's alpha carbon, the neighbour that carries the backbone on: what the layout grows a peptide by), steroids.ts (the steroid skeletons of a structure, each of its seventeen carbons at its locant and C-18 and C-19, read from locantParents.ts's cyclopenta[a]phenanthrene: what the layout sets a steroid's frame by, `Facts.steroids`), ringPairs.ts (two ring systems on one bond, the only two of their piece, and the principal one of them by the graphical rules' four steps - more rings, larger rings, more multiple bonds, more heteroatoms: what the layout sets at the lower left of the other), macrolactones.ts (the rings of twelve or more with an ester in them, each ring numbered from each ester's carbonyl carbon away from its ring O: what the layout lays a macrolide's ester on the left by, and reads which way its ring runs by where two drawings score alike), skeletonParents.ts (the parent skeletons whose way of lying is a fact of the skeleton, not a rule - ingenane, saxitoxin, artemisinin, gibberellane, one line each: where a structure has one, found by the graph alone, its atom at each locant, and which of its parts lies at the left, which to the right rising so many degrees, and which below: what the layout sets the frame of a bridged or compact polycycle by), kekule.ts (Kekulé orders for aromatic bonds; lib/chem/kekulize re-exports them), fold.ts (the one test of a plain hydrogen, plainHydrogen, and the one fold of them into the atoms they are on, hydrogensFolded, its configuration carried; lib/chem/identity re-exports the fold), chalcogenEnds.ts (the end chalcogens on P, As, Sb, S, Se and Te as identity compares them: the uncharged form, and the ends of one centre sharing their double bonds, charges and - within one element - hydrogens), donorEnds.ts (the like donors of a delocalised ligand on a metal, or on a main-group atom of six bonds, as identity compares them: an acetylacetonate's two oxygens one kind, whichever is drawn with the double bond), flatRings.ts (the rings a structure holds flat and its aromatic atoms as drawn, by aromatic.ts's rule: what a conformer search, what a structure leaves open and the lone-pair rule ask; lib/chem/aromaticity and lib/chem/conformersSought re-export them), stereo/units.ts (where a structure can carry a configuration and carries none, and identity's fill of each that sets nothing - filledIn; lib/chem/identity imports it back and re-exports it), stereo/candidates.ts (Meno's candidates by shape: every atom and bond that can carry a configuration, whether it carries one or not, each with why, and why not for a place asked that cannot - centres of four groups and of three with a lone pair, double bonds, runs of cumulated double bonds, axes the drawing states; the drawing's reader, stereo/from2d, reads a configuration only where it puts a centre), stereo/open.ts (which candidates are open - none read, and one would say something - and which read are stated, with what a centre's bonds and hydrogen are for its marks: the one answer, `openIn`, asked by identity's `placesOpen` by the input's atoms, and by stereo/from2d with nothing read for which end of a hashed or bold line is a stereocentre; docs/CIP.md, *Open places*), stereo/movingCN.ts (the C=N bonds whose E/Z is none of their own, with why; lib/chem/stereoOpen re-exports it), stereo/from3d.ts (a configuration read from atoms' places in space - a centre's sense, a double bond's side, an allene's axis and an odd cumulene's cis or trans - by stereo/geometry, each under its reader's named tolerance; lib/chem/stereoOpen re-exports `configuredFrom`, and the CIP's reading of a molecule in 3D reads its runs here), stereo/lonePairs.ts (which atoms of three keep a configuration by their lone pair - Meno's rule, with its known answers - the one test of a double bond's end as trigonal-planar, trigonalEnd, and the other callers' lists of atoms with a lone pair, each under its name; lib/chem/lonePairCentres re-exports the rule), stereo/types.ts (the
                          types for a centre, a double bond, an axis and an odd cumulene), stereo/from2d.ts (the reader of a drawing's
                          configuration: wedges, depth, the lines that say none; a cage's solid fitted to the drawing is handed in by its caller -
                          the layout's by lib/layout/drawn, which keeps every name it had, the core's own, projection/cageFit, by
                          projection/cageWords through `fitsRead`; where a cage's atom has its free places is read from the solid the drawing itself shows, projection/drawnSolid), stereo/senses.ts (a volume and an axis's turn as drawn, a
                          tetrahedron's free corners; the layout imports them back), polyhedral.ts (how the donors of a centre of five or six stand, by the corners of its shape), shapeDrawn.ts (that, read from a drawing's wedges), ringAxis.ts (a lone six-ring that is its piece's parent, its one pair of opposite atoms that both carry a group, the end on top and the ring atom whose principal group is to the right: what the layout stands the ring upright by), symmetry.ts (a structure's symmetry classes,
                          its orbits under the automorphisms found, and its canonical ranks and text: the one refinement and search,
                          which identity and the layout's own orders (lib/layout/canonical) take; a drawing of several molecules searched with what each says of itself, so that
                          like ones are not tried against each other, the text the same; and atoms alike on one atom, a CH2's hydrogens written as atoms, known to be, so that none is tried), parts.ts (a drawing's parts - its molecules and ions - each as a structure of its own). Two rules, each kept by a test: it imports nothing of the layout's,
                          the UI's or any other lib/chem file but the element table, and of the rest of lib nothing but lib/ownMath, arithmetic as pure as it is (boundary.test.ts), and a concept it is to define
                          has no new copy outside it (oneDefinition.test.ts: the copies still standing are listed, each with the part
                          that moves it, and the list only shrinks). The layout and the rest of lib/chem import from it, never the reverse.
  lib/scene/              gltf.ts: a scene written as glTF 2.0, for a renderer; shapes.ts: the ball and stick it is made of (docs/RENDER.md)
  utils/structureParsers  parseSDF (V2000/V3000), parseXYZ (multi-frame, distance-based bonds)
  utils/importers         readMoleculesFromText, RXN grouping/layout, EditorModel conversion
  lib/chem/forcefield/    a molecule brought to its lowest energy from where it is, in any field that gives its energy and gradient at given places: MMFF94's and MMFF94s's in mmff/, UFF's in uff/, asked by the step *Minimise with restraints* (lib/calc/minimisers, WORKFLOWS.md) through fieldFor.ts alone. lbfgs.ts is the
                          minimiser (limited-memory BFGS, numbers in and out) and lineSearch.ts its step (the Wolfe conditions; by the slope alone where the value's change is lost in rounding). It ends where no part of the
                          gradient is over 1e-4 kcal/mol/A - measured with a molecular force field, places are then within 0.001 A of where a limit a thousand times smaller leaves them, a tenth of what Meno calls the
                          same conformer - or says why not: out of steps, stopped, no lower place found, no energy at the start. restraints.ts adds a distance, an angle or a dihedral held by a strength, as an entry's
                          restraints state it (lib/entry.ts); settle.ts puts these together, leaves the places of fixed atoms out of what is varied, moves every other coordinate by up to 0.001 A first, so that a start of
                          perfect symmetry does not come to rest at the top of a pass, and gives nothing of a higher energy than it was given. That the end is a minimum is not checked. stereoKept.ts names each
                          centre, double bond, allene and cumulene that is no longer as asked, by Meno's own reading in 3D: a field does not hold them.
  lib/chem/perception/projection/  the solids the projection tools draw and read (pure geometry, bond length 1): solids.ts - the ideal chair and its flip, boat,
                          half-chair, envelope, Haworth ring, Newman pair, rings fused on a chair - and views.ts - the standard views, the textbook's
                          chair and Haworth ring as drawn (`drawn`) and their depth - and embed.ts, the solid of a structure's rings found from its bonds alone (`embed`, `solidOf`: the order of
                          atoms the structure leaves alike is handed in), ringShape.ts, which ring of it is a chair, a boat or flat, and crossed.ts, which of two bonds that cross in a flat drawing is behind. The layout draws these solids and asks them of the core. cageFit.ts fits a cage's solid to a
                          drawing of it in perspective, drawnSolid.ts gives the solid such a drawing shows by its own places alone, and cageWords.ts tells from that, and from how the rings are drawn, where a bond out of the cage is axial or equatorial (docs/EDITOR-2D.md,
                          *Projections*); the pointer's tip asks it in a worker (Workspace/projections/cageTip, cageTipWorker.ts). cageModels.ts reads the centres of a cage drawn any way from which bond passes in front (docs/PDF.md). It imports nothing outside the core.
  lib/chem/forcefield/    the energy of a molecule at given places, and its gradient. field.ts is what every force field gives, MMFF94 and UFF alike: made for a molecule, it says in
                          words what it cannot do, and for which atoms (`refused`), and what it took in place of something it has not (`told`), and gives the energy with its gradient, as a minimiser takes it, and the
                          energy by kind of term: a caller asks whichever is chosen in one way. uff/ is the
                          Universal Force Field (Rappe and others, J. Am. Chem. Soc. 1992, 114, 10024): table.ts, its atom types and barriers, electronegativities.ts, those in print, types.ts, an atom's type and a
                          bond's order by the core's own perception, parameters.ts, each term's numbers by the paper's equations, terms.ts, the terms and their gradients, index.ts, `uff`. Where the paper's
                          words leave a choice, or an equation does not give its printed results, the reading that gives them is taken and said at its place. A double bond that is more than its sulfur's or phosphorus's valence is of order 3, and a nitro group's or a carboxylate's end atoms are resonant, as in the lengths the field's authors calculated. It has no charges, as it was fitted. It
                          refuses only what is no structure (an R group, a dummy atom); what it has nothing in print for stands in, and is told. A bond of an element whose electronegativity is not in print - every
                          metal but the alkali ones, and boron - is as long as the caller says (`lengths`); else, for boron and the main groups, as ../singleLength.ts has it (published radii and electronegativities,
                          the one place for both fields), and for a metal's bonds, and whole double and triple ones, as the core's covalent radii have it. bound.ts finds a ring or chain bound to a metal through all its
                          atoms, from a star or from a bond to each: every atom is held at one distance from the metal, the star in their middle, and the ring takes the place of as many bonds as it lends pairs. An atom
                          with more bonds than any type has, or a metal whose only type has another shape, has the angles of types.ts `Round`: a line, a square at d8, a tetrahedron, an octahedron, or its bonds as far
                          apart as they can be. A main-group atom below the second period with five or more places for its bonds and its own pairs of electrons stands as a trigonal bipyramid or an octahedron with the
                          pairs' places left free - a seesaw, a T, a square pyramid, a square - and its most electronegative atoms across from each other. The bonds beside a pair lean from it, by one number
                          for each angstrom the ligand is smaller than the atom, set by seven molecules measured in the gas (iodine pentafluoride's are at 83 degrees, 82 measured); two pairs and five bonds are a flat pentagon, one pair and six
                          bonds an octahedron opened at one face where the atom has room for the pair, as xenon and iodine have among fluorines, and a regular one where it has not. A metal in the plane of a porphyrin's or a salen's four atoms is a
                          square whatever its electrons, and two atoms of one small ring on it are at a right angle. A radical carbon of three neighbours is flat. An element past lawrencium has the numbers of the one above it, a pair lent to boron or its like is half a bond. What a field of this kind does not know: the lengthening of a
                          d9 octahedron, the influence of one ligand on the one across from it, and a metal's spin state: a d8 metal of four bonds is a square, but nickel(II) goes by its donors, as
                          complexes are measured - a tetrahedron where two or more are halides and the others amines, oxygen donors or triarylphosphines, or where all four are single thiolates, else a square; those with one alkyl on each phosphorus are found as
                          both and taken as square - and which it was taken as is told. Where three metals, or two and the atom that bridges them, are bonded each to the others, their lengths say the angles. Six donors of one small macrocycle on a large metal, as gadolinium, reach no octahedron. A
                          trigonal atom in a ring of three or four is pushed far by its angle term, which has its lowest energy at 120 degrees only and nothing in the paper for such a ring. fieldFor.ts is the one entry
                          for a caller: the field chosen, or, where it refuses, UFF for the whole molecule and never two in one, with the name of the one used and why. lib/calc/minimiseWork.ts asks it, and nothing else in the app asks `mmff` or `uff` itself.
  lib/chem/conformers3d/  places in space for a structure from the distances its bonds allow, every configuration asked of it held: the first half of a structure in 3D, which needs no force
                          field, and nothing in the app calls it yet. bounds.ts - the least and the most two atoms may be apart, by lengths and angles its caller gives - smooth.ts, those bounds by
                          the triangle inequality, random.ts, a stream of numbers for each try, embed.ts, places from distances in four dimensions, errorFunction.ts, how far places are from what is asked,
                          with its gradient, minimise.ts, a small minimiser for it, shape.ts, what lies flat, stereoHeld.ts, the configurations as volumes and as the core's readers read them back - and
                          tries.ts, the entry: `readyFor` a structure with its hydrogens as atoms, then `tries`, which hands each back as it is made and counts why others were thrown away; a try whose distances come
                          to nothing starts again from places at random, and says so. canBeMade.ts - whether a stereoisomer can stand in 3D: yes, with places; no, and which bridgeheads or double bond its rings
                          refuse; or not settled, and why. The two ends of cumulated double bonds are asked for at the end of a try (stereoHeld.ts `runsStand`), and are to be asked for again after a force field, which
                          does not hold them. Pure: it makes no worker, and a try depends on its seed, draw and index alone, so workers can share them out in any way.
  samples/                textbook structures and reactions for the tests and the workflow's 3D node
                          (see samples/README.md)
  ui/layouts/TopBar       custom title bar: tabs, "+" (a new workspace), online/offline, Save (the workspace in front), Settings,
                          and the window's buttons - Meno's own on Windows and Linux (WindowButtons), the system's
                          on a Mac, whose window keeps the system's frame, rounded corners and shadow with the
                          title bar laid over the page (tauri.macos.conf.json: titleBarStyle Overlay,
                          trafficLightPosition; SystemButtonsRoom keeps their room, none in full screen)
  ui/layouts/Tabs         the tab strip: reorder by dragging, the chosen tab's curved corners, the one line under
                          the tabs (the bar's, which a tab not chosen leaves showing)
  ui/layouts/commands     files asked to be opened from inside a view (a workspace file dropped or pasted on a canvas), opened by App as Open opens them
  ui/layouts/SaveButton   the title bar's Save: a click saves the front tab; held or right-clicked, a small menu of Save, Save As… and Open…
  ui/layouts/ErrorBoundary a part that fails as it is drawn, and the card left in its place (see *When a part fails*)
  ui/fonts/               the typefaces labels are drawn in, read from their files; troika, which draws
                          them, takes each letter from the first font that has it and places letters
                          by GPOS's kerning and marks alone, as a browser does (scripts/patch-troika.mjs,
                          run after every install) - and by the older kern table only in a file with no
                          GPOS; a written picture's letters by the same rule (lib/chem/kerning.ts)
  ui/features/Workspace/components/PageHtml
                          drei's Html, laid over the canvas. After every install (scripts/patch-three-react.mjs)
                          its root is kept while its place changes and unmounted after React's commit once it
                          has gone, and fiber's store keeps time with a clock of its own that reads as
                          three's Clock does, which three now warns of at every start. Where the packages
                          were installed before this script came in, run it once (`node scripts/patch-three-react.mjs`)
                          or install again, and start a running dev server again
  ui/network/             consent dialog, activity cards, Settings › Network
  ui/views/registry       TabKind -> { Component, create } table
  ui/views/Deck           renders every open tab, hides inactive ones with CSS
  ui/views/leaving        a tab, or the window, closing: what would go with it,
                          what is asked, and what each answer does
  ui/views/openFile       a file to the tab it opens in: Open (Ctrl/Cmd+O)
  ui/features/
    Workspace/            the workspace: 2D editor, molecules in 3D, texts, PDFs, workflows (see below)
    TextEditor/           a text Meno draws: its editor, line pictures, and the field typed through
    StyleEditor/          every drawing setting, with a preview
    SettingsPanel/        Settings, a tab each: General, Drawing, 3D, Chemistry, Files, Calculations
                          and their jobs, Plugins, Dictionary, Network
src-tauri/
  src/lib.rs              Tauri commands (see table below)
  src/fonts.rs            the system's typefaces
  src/net.rs              the network: tasks, the proxy, the record
  src/sysproxy.rs         the proxy this computer's own settings name, which a connection goes by
  src/catalogue.rs        the plugins online: the catalogue checked by its signature and kept; a plugin's
                          files fetched, checked, staged and taken into use (see *The plugins online*)
  src/setupstop.rs        a plugin's set-up under way, and stopped: its downloads and its programs
  src/jobs.rs             jobs: Meno's job mode (`--job <folder>`), the queue, logs, stopping
  src/logfile.rs          Meno's log, `<app data>/logs/meno.log` (see *Meno's log*)
  src/pinch.rs            Windows: the main window made with WebView2's pinch let through, before its page loads
                          (EDITOR-2D.md, *Touch and pinch*); elsewhere it is made from its config in setup
  src/present.rs          a talk's windows: the main one made to cover the audience's screen, and the presenter's
                          view's on the other (PRESENTING.md, *The presenter's view*)
  src/screens.rs          which screen is whose in a talk, and as they were swapped, kept in `talk-screens.json`
  build.rs                one permission of all of Meno's commands, made from lib.rs's list, for the main window alone
  capabilities/           permission sets for the main window, and for the presenter's view's (events alone)
  (no plugins)            Meno carries none: each is got online (kfchem/meno-plugins), and in
                          place is <local app data>/plugins/<id>/<version>/ (src/installed.rs,
                          PLUGINS.md *Where plugins are*): manifest.json, its worker, its lock
                          (uv's requirements.lock, or pixi's pixi.toml and pixi.lock);
                          Meno names none of them (docs/PLUGINS.md). uv and pixi are not
                          bundled but fetched the first time an environment needs one,
                          pinned by version and SHA-256 (src/tools.rs)
  resources/licenses/     the licences of what Meno is built with and carries, shown in Settings (General,
                          Licences): THIRD-PARTY-NOTICES.txt, every npm package and crate built in, written
                          by scripts/licenses/notices.mjs (docs/RELEASING.md, *Third-party notices*); and
                          PDFium's, pdfium-render's, the typefaces' and ACCeL's, each in a file of its own
site/                     the website, kfchem.github.io/meno: plain HTML, CSS and JS, no build. The
                          Pages workflow (.github/workflows/pages.yml) writes the latest release
                          into it (scripts/site/release.mjs); scripts/site/wordmark.mjs draws the
                          wordmark, and scripts/site/structures.stage.ts the structures behind the
                          home page's heading (Meno's own Clean-up and SVG, npm run site-structures);
                          frames/ holds the app's pictures its story steps through
  agents/, llms.txt       the page for agents and its twin in plain text, made from one source by
                          scripts/site/agentsSite.ts (npm run manual-agents; docs/MANUAL.md)
  manual/                 the manual, in English and Japanese, built from its Markdown into the
                          website by scripts/site/manual.mjs (docs/MANUAL.md)
scripts/complexes         the finished drawings of the dictionary's larger compounds, made ahead by the app's
                          own code (npm run complexes; docs/LAYOUT-2D.md, *A complex put down*)
scripts/figure/draw, scripts/figure/still, scripts/document
                          figures as SVG, pictures in 3D as PNG and a workspace, each made from a manifest
                          by the app's own code, without the app (docs/MANIFESTS.md)
```

## Tabs and views

`src/lib/core` holds a small reducer (`ADD_TAB`, `CLOSE_TAB`, `REPLACE_TAB`,
`SELECT_TAB`, `REORDER`, `SET_CONTENT`, `PATCH_DATA`, `RENAME_TAB`, `SET_DIRTY`). Each tab is
`{ meta: { id, label, dirty? }, content: { kind, data? } }`.

- `tabOrder` is the visual order in the title bar; `mountOrder` is the stable
  render order so reordering tabs never remounts a WebGL canvas.
- No tab is refused unseen in three ways it once was: `SELECT_TAB` takes
  only a tab that is open (one gone meanwhile leaves the one in front as
  it is, never a window with no page); `REORDER` keeps every open tab in
  the bar once, whatever order a drag gives (one added or put in another's
  place during it comes after the rest); and a drag of a tab is over at
  every way it ends - its own end, its pointer let go or cancelled
  anywhere on the window, the window left, Escape - in one place
  (`ui/layouts/tabDrag` `endDrag`, `watchDragEnds`), a press by the same
  pointer the last guard, so that no drag left marked under way refuses
  the tabs pressed after it. A drag ended by Escape or by the window left,
  its pointer still down, goes no further: the tab back in its place, no
  other order taken from it, its release choosing nothing. A new primary
  pointer of the drag's kind going down - a touch is primary only with no
  other on the screen - finds a drag whose end never came over, and is a
  press; a second pointer pressing during a drag chooses nothing and
  leaves that drag as it is. Closing the tab in front
  brings the one beside it forward - on its right, else on its left - and
  opens none.
- `Deck` renders **all** open tabs and hides the inactive ones; views receive an
  `active` flag and are expected to pause expensive work (e.g. set the R3F
  `frameloop` to `"never"`) while inactive. (Workflow tabs, whose nodes held
  canvases of their own, are gone: a workflow is drawn on the workspace's
  page.)
- What is drawn deep in a view and hears keys on the window - a question
  (`ui/layouts/asking`), a card over the canvas - asks `InFront`
  (`ui/layouts/inFront`), which `Deck` gives each tab: one left open in a
  tab behind waits, unanswered, the keys the tab's in front, Escape too,
  until its own tab comes back.
- A window holds three WebGL contexts, however many workspaces are open,
  molecules copied and previews shown: the pages' (`Workspace/utils/pageRenderer`),
  the pictures' (`Workspace/utils/pictureRenderer`) and the letters'
  (troika's own, kept by `ui/fonts/letterSheet`). The system's web view lets
  a window hold 16, those let go of among them for a while, and past them
  takes the one used longest ago away for good: a page or every letter is
  blank from then on. So nothing makes a renderer of its own: a `Canvas` is
  given one (`gl`), and a picture asks `pictureGl` for one. What it gets is
  a view of the kept renderer (`Workspace/utils/sharedRenderer`), with a
  size, colours and shadows of its own.
  - The pages' canvas goes to the workspace in front, its page drawn on it
    before the screen shows it; the one left keeps its page's picture on its
    own canvas while it fades out. The workspace's own canvas takes the
    pointer and the keys, and is what places are measured from.
  - What the graphics card holds for a page as large whatever is on it is
    held once for them all, not for each workspace open: the map its
    shadows are cast in (`pageShadow`), 32 MB, cast anew as a workspace
    comes to the front.
  - A context taken away all the same is made again, and everything drawn
    with it is drawn again, the workspaces as they were. What only the
    graphics card held - a picture drawn into a target - is drawn again by
    what made it, keyed on `useRenewals`.
  - `contexts.test.tsx` counts the contexts over many workspaces, copies
    and previews in a stand-in for such a window (`src/test/fakeWebGL`), and
    takes them away.
- `lib/core/limits.ts` lets 16 workspaces be open at once; opening past
  them is refused with a notice.
- Meno starts on a workspace, and "+" makes another: the canvas is
  the workspace (docs/WORKSPACE.md), so there is no start page.
- **Open** (Ctrl/Cmd+O, or the menu) reads the files picked in the system's
  dialog - Tauri's, which gives their paths - and opens each in a tab of its
  own, by what it is (`ui/views/openFile`, `lib/io/kinds`), told to the tab
  so that it is not asked again: in place of the tab in front if that is a
  canvas nothing is drawn on (`REPLACE_TAB`). A structure from an Office
  document opens the same way, as Meno's own record; the document gone, its
  tab closes, or stays as its own file's (docs/FILE-IO.md, *Save and Export*).
- **Closing the last tab quits Meno.** Cmd+W (Ctrl+W on Windows and Linux)
  closes the tab in front, as its × does, asking what the × asks, and nothing
  while a question is asked (`lib/doc/closeTab`). On a Mac it is an item of the
  app menu, File > *Close Tab* (`src-tauri/src/editmenu.rs`); with one tab the
  item is *Close Window*, and closes the window as its red button does. Window >
  *Close Window*, without a key, always does. With another window in front - the
  presenter's - the key closes that window. On Windows and Linux the page
  hears the key itself, and with one tab leaves it alone.
- **Commands.** The canvas carries nothing but the drawing. Commands are
  on the right-click menus, with their keys: what is under the pointer, or
  the selection, has its own (docs/EDITOR-2D.md, *What a right-click
  gives*); on empty space, what the workspace does as a
  whole - New text file, Fit to content (Ctrl/Cmd+1), R/S and E/Z,
  the texts, Drawing style, Run all. Undo is a button in the title bar,
  before Save (`ui/layouts/UndoButton`): a click is Edit > Undo's
  (`editFromMenu`), held for the long press (`longPressMs`) or
  right-clicked it opens the front tab's history under it - its steps by
  their labels, a conversation's said as its, those to redo faint above
  *Now* - and a step chosen is gone to in one change (`travel`). The keys,
  Edit > Undo and Redo, the button and the list take steps one way
  (`lib/doc/takeSteps`): the page's hold is asked first - a gesture let
  go, nothing while words are typed, a question before a running step
  is taken away - whichever asked. A press on the button or the list is
  no press on the page (`ui/layouts/pressKeepsPage`): the focus, and what
  is under way there, are left as they are. There is no button for redo:
  the keys, Edit > Redo and the list do it. Save is a
  button in the title bar, by
  Settings (`ctl.save`, the front tab's saver from `lib/doc/savers`), and
  Ctrl/Cmd+S, from a field too (`features/Workspace/saveKey`; docs/FILE-IO.md,
  *The save keys*); held for the long press or right-clicked, it opens a small
  menu under it, as Undo's history opens (`ui/layouts/SaveButton`): Save,
  Save As… (`ctl.saveAs`, the front tab's from `setSaverAs`) and Open…
  (`ctl.openFiles`, App's file dialog), each with its keys. Export is the selection's (Select all first, for the whole
  page); a SMILES is drawn from Quick Add. (Meno's
  menu, from its logo, held them all until 2026-10-10, when the maintainer
  found it full of what Select all and a right-click do already.) The
  system's own menu bar is left as the system has it.

## Documents and undo (`lib/doc`, being adopted)

A tab's content is a **document**: undoable, saveable, and readable by anything
holding the tab. Everything else a view needs - hover, drag previews, camera,
edit buffers - is **ephemeral**: owned by the view, never undone, never saved.
Drawing that line is what makes one undo mechanism work for every view, lets a
2D and a 3D view share one molecule, and keeps a new view to a small amount of
wiring.

`createDocument(initial)` returns a store with `edit(label, updater)`, `undo`,
`redo`, `reset`, `markSaved` and `history()`; `steps()` names every step to
undo and to redo (label, and maker where not the person), and `travel(n)`
goes `n` steps back or forward as one change, told once - the title bar's
history. A label is shown to the chemist (capitalised): it says what the
step does, as an instruction - "add bond", "change drawing style". History is snapshots: updates are
immutable, so untouched parts are shared rather than copied. Each document has
its own history (Ctrl+Z belongs to the active tab, not the whole app), edits
sharing a `coalesceKey` inside a short window collapse into one step (a drag
must not need one undo per frame), and the stack is capped.

A choice taken for something that may yet not happen - raw outputs left out
for a save that is then cancelled, or fails - is made with
`trial(label, updater, without)`: one step like any other, and what takes it
out of the history again wherever it is by then, as if it had never been.
The steps made since stay, each state of theirs given without it, so that no
Undo or Redo comes to a page with the choice still on; and where nothing was
done since, what was there to redo before it is there again.

On a Mac the app menu's Edit > Undo and Redo go the same way as the keys
(`lib/doc/editMenu`, `src-tauri/src/editmenu.rs`): Tauri's own items undo only
what the web view edits, so the two are Meno's. Choosing one tells the page,
which undoes or redoes the active tab's document - or, with a field of the
browser's own undo in focus (a single-line input, rich text, a text box that
says so), that field - and the page tells the menu which has a step to take,
the other greyed (both stay on in such a field). Each item says the step it
would take ("Undo Move", "Redo Clean-up"; only "Undo" in such a field), in
the words the title bar's tip and history use (`lib/doc/stepWords`, one
table). A field that leaves the page while it is typed in - a label's box, once
Enter puts the label down - leaves the focus with no word from the web view, so
the menu looks again as the page's parts change while such a field has the
focus (`watchFocus`). A drag is named for what it made: a copy dragged is
*Copy*, not *Move* (`gestureLabel`). Every name an edit is made with in the
source is held to a list with what the menu says for it, and each way of
drawing, typing, dragging, pasting, setting and conversing is done and read
back (`store/menuSays.test`): an edit with no name, or with a new one, fails
there until its words are looked at. Windows and Linux show no app menu, so the
keys are all there is. (The menu's other item of Meno's own is *Close Tab*, above.)

An edit may say who made it where it was not the person at the keyboard
(`EditMeta.by`: "a conversation, by <its connection>"). The history keeps it
with the step (`history().undoBy`, `redoBy`), and a step made by one is never
merged into a step made by another, whatever their keys: the person's edits
and another's are always steps of their own. `actAs(label, meta, act)` runs
`act` as one **change set** (`changeSet(key, by)`): every edit it makes,
through whatever store call and with whatever label and key it is made, is
one step to undo, `label`, said as `by`'s - so a turn of a conversation that
places a set, a step and a wire and sets the step's options is taken back by
one undo (2026-11-04). Its first edit always begins a step of its own, and
it is given a key of its own, by which its caller can always `drop` it. Where
`act` throws, what it made stays one step, for the caller to take back.

A change set does its work at once. One whose `act` waits - returns a
promise - is refused, by its type and as soon as it returns: what it edited
after its wait would be told from no edit of the person's. What it made
before stays one step, to drop. While a change set runs, nothing of the
history may be gone back on (undo, redo, a drop, a take-back, a trial, a
reset), so that none takes back a step it did not make. An edit a listener made as it
was told of one would be made within the change set too; no listener edits
today.
`subscribe` matches React's `useSyncExternalStore`; nothing in `lib/doc`
imports React.

Adoption is incremental. The workspace, with its molecules in 3D
and the texts in its column, is on a document.

## When a part fails

A part of the window that throws as it is drawn takes nothing else with
it. Without a boundary React unmounts the whole tree, and the window goes
white - title bar, tabs and all - with no way back but quitting.
`ui/layouts/ErrorBoundary` puts a card in the failed part's place, drawn as
Meno's notices are (`StoppedCard`): what stopped, that what it showed is
kept, the error in grey beneath, and **Reload**, which makes the part again
from nothing. Each logs the error with `console.error`, naming the part
("Meno: the canvas stopped working.") and where in the tree it was - into
Meno's log too (*Meno's log*).

| Part | Where | Its card | Reload also |
| --- | --- | --- | --- |
| The canvas | `Workspace.tsx`, `CanvasBoundary` round `WorkspaceContent` | in the middle of what the column leaves in view | lets go of what the canvas was in the middle of (`letGo`) |
| The column | `Workspace.tsx`, `ColumnBoundary` round `TextColumn` | at the column's top right; **Hide** closes the column, its texts and PDFs kept | slides the column back in |
| A tab | `ui/views/Deck.tsx`, round each tab's view | at the top of the tab | lets go of what its canvas was in the middle of |
| The window | `App.tsx`, round all it draws | at the top of the window, which can be dragged by any of it meanwhile; **Close Meno** | lets go of what every canvas was in the middle of |

What is laid over the drawing and is not it fails by itself: the selection
and the marks on the drawing are each in a boundary of their own inside the
canvas (`components/DrawnAlone`). Nothing is in their place then, the rest of
the page is drawn and worked with as before, a notice says which cannot be
shown, and it is drawn anew once the drawing or what is selected changes.

A part's own step of a frame (`useFrame`) reaches no boundary, and thrown on
from it an error ends the frame before the page is drawn, at every frame: the
canvas stands still. So each step on a workspace's canvas is run by itself
(`components/FramesAlone`, first on the canvas): one that throws is logged
once ("Meno: a part of the canvas failed in a frame."), is asked again at the
next frame, and the other steps and the page's drawing go on. What a menu on a
molecule in 3D can complete is worked out as the canvas is drawn, and is kept
the same way (`utils/menuOn3d` `completedAt`): the menu then offers none of it.

Each part is caught by the nearest of them: the canvas's scene (react-three-
fiber passes an error inside its `<Canvas>` out to the tree round it) and
the canvas's own HTML by the canvas's; the panel beside the canvas and
Settings by their tab's; the title bar and the notices by the
window's. Errors thrown in event handlers, timers and promises
reach no boundary and do not blank the window; they are not shown.

Nothing a part shows lives in the part, so a part made again shows the same:

- **Documents** are held by `App.tsx`, outside every boundary, and so are
  the tabs. The window's boundary sits inside App's root, so even its Reload
  keeps them; the dialog asking before closing, and the bridges that keep
  each tab's dirty marker, are drawn beside it, not in it.
- **The canvas's store** is kept with its document (`storeOf`), not made
  per provider: a canvas made again - at any of the three levels - finds the
  molecules in 3D turned as they were, the column as it was, the selection,
  and Save writing where it wrote.
- **What a canvas was opened with** - a file, a workspace - is taken into
  its store once (`takeOpening`), not once per mount: taken again, the file
  would stand in for everything done since.
- **A gesture under way** is let go as the canvas is made again (`letGo`:
  before it is made, when the canvas itself failed; as it is, with its tab
  or the window): the press that would have ended a drag, a lasso or a
  bond being drawn was lost with the canvas. Hover, the label and words
  being typed, words being carried out of a PDF, Quick Add, a workflow
  menu and a PDF's menu asked for go with it; what is selected (words in
  a PDF and pictures too), how the molecules in 3D are turned and the
  column stay. A gesture lost while the canvas stays - the window left,
  the pointer taken from it - is let go by its own Escape, and the flags
  it leaves are cleared (`endGestures`, `letLostGesturesGo` in
  store/gesture): a flag left set would take every undo after it. A
  press whose release the page never hears - let go outside the window -
  is ended by a release Meno sends itself, where the press was last seen
  held, as soon as its button is found up: a mouse or a pen back with no
  button down, the same pointer pressed again, its capture lost with no
  release, or the window left (`watchReleases` in store/gesture, heard on
  the window before every other listener but the touches' and a Mac's
  Ctrl-press's: releasesFirst, imported third in main.tsx). Every drag ends
  by its own release that way, in one place; the view's pan (PanZoom2D) also ends a press on a move
  with no button down and on a release heard anywhere on the window, and
  does not glide on after a release Meno sent. Meno's own moves - the view moved under a
  still pointer - are marked (`madeByMeno`) and never taken for a sign.
  The Escape Meno sends to let a gesture go is sent to the window, which
  is no element: a listener of keys that asks whether a key went into a
  field - one of the page's own (`data-text-field`) among them - asks it
  by `typedIntoField` (components/pageField), which takes the window, or
  anything with no tag and no dataset, for no field, so that none fails on
  it and the undo that sent it is not lost.

A part that fails again as it is made shows its card again. The column's
Hide is the way on when the column itself is what fails. For the canvas
there is none yet, but its document is kept while Meno runs, and Save is
the tab's, not the canvas's (`TabFiles` round `CanvasBoundary`:
`useFileActions`, `setSaver`, Ctrl/Cmd+S): while the canvas is stopped,
the title bar's Save, Ctrl/Cmd+S and closing the tab with Save still write
the document, and a save that fails says so under the canvas's card.

## When the page stops (`pagestop.rs`)

The page itself can stop under Meno: the system takes its process away
(short of memory), or it ends of itself. The back end goes on; what it does
(`src-tauri/src/pagestop.rs`, `lib/pageBack.ts`):

- **One line in Meno's log**: that the window's page stopped, how where the
  system says (its process ended; on Windows, the web view's own process
  ended), whether a save was under way - never which file - and what Meno
  did.
- **The page started again** in the same window, at once. The workspace
  files its tabs were tied to as it stopped - each tab's file however it
  was opened (Open, a double-click, a second Meno handing it over, a
  come-back), where it is saved now after a Save As, a tab closed not
  among them (`savedPaths` in `lib/doc/savers.ts`: where the tab's view
  says it is saved, or else the file it was opened from, the view not yet
  knowing it) - are opened again from their files, as a file opened
  from outside Meno is (`opened.rs`): each as it was last saved. The page
  tells the back end which they are as its tabs change and after each save
  (`page_files`, looked at off the window's thread); only workspace files it
  may read are kept, in memory alone - each list numbered by the page that
  sends it, so that a page started again is believed from its first list
  and a stopped page's late list never. Tabs never saved, Settings and the
  like are not opened again: where nothing was saved, the page comes back
  empty, never half of what was there.
- **Said once**, by the page started again as it comes up
  (`page_came_back`; none at any other start), in the window's notice -
  kept before anything said after it, a file that could not be read among
  them, till OK: "Meno's window stopped working and was started again. What
  was not saved is lost.", then "The files that were open are open again,
  as they were last saved." - by the page, once it has opened every one of
  them (`Back`; `allOpen` in `lib/pageBack.ts`), never before: "The other
  files ..." while one is held back for its save, below. A file gone, or
  that does not read, is named instead, once, as Meno names a file it
  could not open ("b.meno could not be read: it is no longer where it
  was."), by the back end where it is not to be opened at all, else by the
  page as it finds it damaged. What came back the back end holds till the
  page started again has tried to open it (`Held.coming`; `tried`, told
  with its files), so a second stop before it has opens the same again; a
  file it was only opening for the chemist is not among them.
- **A save under way.** The page tells the back end the name of each
  workspace file it saves as the save begins - and is given a token for
  that save, which its write is sent with - and that it ended as it ends
  (`page_saving`, `page_saved`, round `saveTo` in `fileActions.ts`;
  `writeDocument`'s `save` header). Its bytes are written by the back end
  (`write_document`; FILE-IO.md, *Save and Export*), apart from the page,
  and the write's end is marked however it ends - written, failed, or its
  task gone without saying (`Mark`, dropped at its end). So what is said is
  what the file is:
  - its bytes not yet handed over as the page stopped: never written after
    it (a write with that save's token is refused; a later save of the same
    file has a token of its own) - "Route.meno was being saved, and that
    save did not happen: Route.meno is as it was before.";
  - written already, or failed: "... and the save was finished: Route.meno
    is as saved." or the words above, at once;
  - still being written: said at once that what came of it is said once it
    has ended ("Route.meno was being saved: what came of that save is said
    here once it has ended."). That file is not opened again till then -
    the rest are, at once - nor is it opened meanwhile by any way the
    chemist opens it by its path (Open, a double-click from outside: the
    page asks before it reads anything, `page_hold_opens`): each is opened
    once, after the write's end, as saved, so that no tab holds the file as
    it was before while the save puts the new one in its place. That file
    is the one the save writes, however its path is spelled
    (`savefile::same_file`: links followed; then the system's own count of
    the file on macOS and Linux, so another case on a volume that does not
    tell case apart is the same file; on Windows the paths compared without
    case) - never another file of the same name. A save over it meanwhile -
    Save As onto it from another tab - waits on the back end for that
    write's end, never writing alongside it, at most as long; past it, it
    is refused: "Route.meno is still being written by the save made as
    Meno's window stopped; save again once that save has ended". Once it has ended (waited
    for at most `REOPEN_WAIT`, ten minutes, as a large file to a slow disk
    may take), it is opened again and what it is said after the first words
    (`page_came_back_later`, told by `page-came-back`): finished, did not
    happen, or, where its write ended without saying how, "Meno cannot tell
    whether that save was finished: look at Route.meno before saving over
    it."; then "Route.meno is open again.", once it is. Past the limit it is
    not opened, and it is said: "that save has not
    ended yet: open Route.meno again later, to see what it holds."
  - A save waited for so is a file being written to the page started again as
    well (`Back.waits`, noted by `noteWrites` in `lib/pageBack.ts` till
    `Back.ended` names it): Meno closed meanwhile waits for it, as for any
    save (FILE-IO.md, *Not closed on a file being written*).
  - A page may stop again while the save an earlier one left is still being
    written: that save is waited for on, from the stop it was under way at,
    its file held back from the next page as from the last and opened in
    the page there is once it has ended. So with every save under way at a
    stop, whichever page it was of (`Held.saves`, `Held.waiting`): each is
    waited for its ten minutes, none forgotten for a later one, a save's end not told to a page before it
    stopped is told to the next, and a file saved again meanwhile is opened
    after the last of its saves.
- **Never a loop.** A page that stops again within two minutes of being
  started again (`SOON`: long enough to read the files opened again, so
  that one that stops the page as it opens is caught) is not started a
  third time; nor is one where, on Windows, the web view's own process
  ended and no page can be shown. Then a native message - the one place
  Meno uses one, as no page is there to say it - says the same ("Meno's
  window stopped working again, soon after it was started again." or
  "Meno's window stopped working.", what was not saved, the save, "Meno
  will close."), and Meno closes as a quit closes it once it is
  dismissed (`RunEvent::Exit`: its sidecars ended, a file still being
  written given a moment and else given up - `underway.rs`; a running job
  goes on apart from Meno, as after any quit). A save being written - the
  save of an earlier page too - is waited for
  first, at most `CLOSE_WAIT`, half a minute, as the window shows nothing
  meanwhile; past it the message says "that save had not ended: once Meno is
  started again, open Route.meno to see what it holds." Stops after Meno has
  begun to close are let be: one message only.
- **A page that stops answering** but has not ended (Windows tells this
  apart): logged once, nothing more. It is not started again: a long piece
  of work in the page may still end, and starting it again would lose it.

How it is heard: on macOS through Tauri's `on_web_content_process_terminate`
(any other window's page, the talk's, is started again, as the web view
does where nothing is asked of it); on Windows through WebView2's
`ProcessFailed`, its kind read - the page's process ended, it stopped
answering, or the web view's own process ended; the others (a frame's, the
GPU's, a helper's) WebView2 sees to. On Linux it is not handled: nothing in
Tauri tells of it there, and Meno does nothing of its own.

## The main window's size and place (`windowstate.rs`)

The main window's frame - its size in logical pixels, its place in the
desktop's physical ones - and whether it was maximized or full screen (never
minimized) are kept in `window-state.json` in Meno's data folder, not in the
settings: written a moment after the last move or resize, and as it closes.
They are put back in setup, before the window is first shown: its config makes
it hidden, and `restore` shows it, so it never appears at the default size and
moves (the no-abrupt-changes rule). Where the kept frame is not mostly on a
monitor there is now - one unplugged, a resolution or scale changed - it is
brought onto the nearest, its title bar within reach, or centred at the default
size where there is none (`place`, with its tests). The size kept is the
inner one - what `set_size` takes - and the place the outer one, so that a
frameless window's larger outer frame on Windows does not grow it at every
start. On Windows the window's own placement is kept as it is
(`GetWindowPlacement`: the normal frame, maximized or not) and given back
with the window still hidden (`SetWindowPlacement`, `SW_HIDE`: the system's
own caption is never seen), maximized hidden where it was, and then shown by
Tauri as elsewhere, so that the frame it goes back to as it is unmaximized
round-trips exactly. Elsewhere the inner size is kept. The talk's window and any
other are not kept. Tauri's window API only; no crate of its own.

## Meno's log

A release started from the Finder or Explorer has no terminal, so what
Meno says of itself is written to a file as well, `<app data>/logs/meno.log`
(on a Mac in `~/Library/Application Support/Meno/logs/`, on
Windows in `%APPDATA%\Meno\logs\`). Everything still goes where it
went before, to stderr and the page's console.

- **What goes in**: a line saying which Meno started (its version, the
  system and the processor); the backend's own lines (`logfile::logged!`,
  where `eprintln!` was) and a panic, with where it happened; and the
  page's `console.error` and `console.warn`, and errors thrown and never
  caught (`lib/log.ts`, set going by the first module `main.tsx` imports,
  through `log_page`). Each line has the time in UTC and what it came
  from: `meno`, `page error` or `page warn`.
- **Nothing from documents, nor files' names**: a line says what went
  wrong. Of an error it has the name and the stack's frames; the message
  only of a `TypeError`, `ReferenceError` or `RangeError` - the engine's,
  about the code that ran - and of that, what it quotes in double or single
  quotes left out (a single quote only with no letter or digit on its outer
  side, so that the apostrophe of can't or Meno's is kept), as any other
  message may quote what was read (a file's text, a SMILES, a name); and,
  failing closed, a line with any quote mark left after that - one never
  closed, one after a letter that is no contraction's, a curly quote, a
  backtick - cut from its first quote mark to its end. Of
  words logged it has only Meno's own messages (`KNOWN` in `lib/log.ts`, a
  tab's name in them left out), any others as `[text]`;
  a number as it is; and of any other thing only what it is (`[Object]`,
  `[Map]`). A message newly logged by Meno's code is added to `KNOWN`.
- **Under 5 MB**: past that the log is begun again, the one before kept as
  `meno.log.1`, one only. Where it cannot be moved there it is emptied,
  and where it cannot be emptied either nothing more is written until Meno
  starts again. The file is opened for each line and closed, its size read
  from it each time, as another Meno - one Office started, on Windows - may
  write to it too. The page sends at most 100 lines a minute; those past
  that are counted, and the next line says how many were left out. A line
  from the page is cut at 4000 bytes.
- The log is begun before Tauri is built, in Meno's data folder as
  `folders.rs` finds it - the one Tauri has too (*Where Meno keeps what*) -
  so that a panic as Meno starts is in it; where Tauri has the folder
  elsewhere it carries on there. Lines from before either, in the first moments, are
  kept, up to 200, and written once it is begun.
- **Settings > General, *Open log folder*** shows the log in the Finder or
  Explorer (`log_spot`: the log itself, or its folder, made first where
  there is none yet), to send with a report. Meno shows no log of its own.

## How things move

Nothing on screen changes at a jump (asked for by the maintainer, for all
of Meno): a highlight eases in and out, a menu, a card or a mark comes into
view and goes out of it, and the drawing and the view go where they are
sent rather than appear there. Short and understated; what belongs together
moves together, in the same time and the same way.

- **One place** for how long and how: `ui/theme/motion.ts` - `DURATION`
  (quick 0.12 s for colours and highlights, base 0.16 s for things coming
  and going, move 0.22 s for the drawing and the view), one easing (CSS's
  `--ease-meno`) - save a panel sliding beside the canvas, which moves the
  drawing and so starts as gently as it ends (`EASE_SLIDE`; the page drawn
  at each of its steps before the screen shows it, `followRoom` in
  `components/coverLayer.tsx`), and anything
  going out of view, which starts as gently too (`EASE_LEAVE`, CSS's
  `--ease-meno-leave`: quick out of the start, a closing menu was half
  gone in its first frame and read as gone at once) - `TAU` for following
  a moving target, the spring, and motion's `FADE` and `RISE`, whose exits
  go with `LEAVE`.
- **The page's elements**: motion's `AnimatePresence` for what mounts and
  unmounts (menus, dialogs, notices, cards, panels, tabs); CSS
  `meno-fade-in` for what comes into view as a class goes on, and
  `meno-fade-out` with `ui/theme/presence.ts#usePresence` for what has just
  gone; every button's colours ease (one rule in `App.css`). What goes does
  nothing more as it fades (`ui/theme/leaving.ts`: `useLeaving`, or
  `Leaving` under a component's own `AnimatePresence`): its presses and
  clicks are its own and its window listeners off, so a double-click's
  second click does not do the first's again. The keys are given up as it
  begins to go, not when it has faded (`giveUpKeys`): a field in it lets go of
  the focus, so that what is typed next is the page's, however slowly the fade
  runs; and Quick Add asked for again while the last fades is a new one
  (`openingOf`), its field empty. A question - a consent, a
  discard - takes no click for `QUESTION_ARRIVING_MS` as it comes, or as
  Meno's window comes back in front with it up, nor while the window is
  not in front (`arrival`: on Windows the click that brings Meno back
  reaches the page), and
  each consent is a dialog of its own (`ui/network/questionKey.ts`), so a
  click meant for the one just answered is not the next one's answer.
- **The canvas**: each layer eases its own parts in `useFrame` - each
  part its own way in and out, so one can go while the next comes - and
  invalidates only while something moves (see *Frame loop*). The drawing
  itself goes from shape to shape in `DrawnLayout` (`utils/glide.ts`), and
  a fit goes there through `components/viewGoal.ts`. Few structures on
  their way are laid out at each frame as they stand; where 150 atoms or
  more move at once - a Clean up of the page, its undo - the drawing they
  go to is laid out once, and between it and the one they leave each line,
  shape, cap and label goes with the atoms it is drawn by
  (`utils/layoutOnWay.ts`, by whose each is: `Whose`, lib/chem/layout2d).
  What only one of the two has goes by its shape (`utils/bondShapes.ts`): a
  line parts from the nearest of its bond, closes onto it, or slides over to
  the next bond, and a bond drawn as another kind is carried from the outline
  of the one to that of the other, piece by piece; its marks on the way are of
  the way alone. Only a fill and a highlight fade (`Layout.faint`); what
  is not there at a moment is in none of its lists. The first frame is the
  drawing they
  leave and the last the one laid out, to the digit. The same way is gone
  where no atom moves and a structure is only drawn otherwise - an order, a
  wedge, a colour, a ring's circle or fill (docs/LOOK.md, *Motion*): laid
  out once at the change, whatever its size, and `DrawnLayout.end` is that
  drawing meanwhile, which is what is hit. Its first step is drawn as it is
  changed, so that the frame of the input is drawn once, and only the bonds
  that are drawn otherwise are gone through.
  A layer of many parts - shapes, writing by hand, words on the page - has
  one frame callback for them all (`components/partFrames.ts`): a part has
  work at each frame (`usePartFrame`) only while something of it moves - a
  light coming and going, a press held (`HeldGlow`) - and none at rest. Its
  parts are drawn again only as they change (`memo`), share what they draw
  with where they can (`SQUARE`, `UNSEEN`; the selected shapes' handles in
  one set of instances), and take a press by the box they give as it comes
  (`boxRaycast`), at the zoom of the press, not by a plane made again as
  the view zooms. What of them is sized on the screen - a light, a
  handle, a caption's edge - is there only while it is shown, and drawn at
  the zoom the drawing is taken up at (`useDrawnZoom`), so a part at rest
  is not drawn again as the view zooms. `manyParts.test.tsx` counts what
  they make.
  While a Clean up is worked out, what stays on the page's own thread - a
  layout taken on (`chem/engineLayout` `relayingFrom`), the labels cleared
  round a metal (`chem/labelsAtMetals` `labelsClearing`) - is written as
  steps and gone through in turns that let the page draw between them
  (`utils/inTurns` `stepsInTurns`); who cannot wait goes through the same
  steps at once (`atOnce`), to the same drawing. The configuration a
  drawing shows, asked for some ten times in one Clean up, is read once
  for one drawing (`lib/layout/drawnOnce`).
  What a Clean up of 150 atoms or more puts on the page is made ready
  first, in the same turns and on a copy of the document (store
  `relayoutAhead`): the edit and all that settles with it, what its
  structures state (`configuration/keptAhead`), and the page as it will be
  drawn (`utils/drawnAhead`): laid out, with the way there and its first
  step (`components/DrawnLayout`), its marks read
  (`components/DrawingMarks2D`), and where each structure will lie, for the
  view (`components/cleanedInView`) - each answered by the part of the page
  that draws it. `relayout` then takes it as it is, and
  the move starts at once and goes evenly: a label set as it was is taken
  along, not set again (`components/textBatch` `carry`). Made for the page as it was: one
  edited in the meantime has it made again, twice at most and then at once.
  What a drawing states is read a structure at a time and kept while its
  atoms and bonds are the same objects, up to 40,000 atoms of the
  structures read last (`configuration/readings`), so that a change of one
  structure reads that one. What need not be there at once waits until the
  page's move is over (`utils/pageMoving` `onceStill`), two seconds at most.

## Pointers

Meno draws its own pointers wherever it shows one other than the plain
arrow (asked for by the maintainer, 2026-10-07). Each says
what a drag there does, not what grabs it, and none is a hand:

| Pointer | Where | The system's behind it |
| --- | --- | --- |
| `turn`, a ring with its arrowhead | over a molecule in 3D, which a drag turns; over the turn handle of what is selected in 2D | `grab` |
| `turning`, the same in Meno's base colour (#317689) | while it turns - held through the drag, from the handle too | `grabbing` |
| `move`, four arrowheads | over a molecule in 3D selected, which a drag moves, and while it moves | `move` |
| `sideways`, a double arrowhead | a slider, and a chip's bars, dragged along; a caption's edge; a shape's side; a set's or a conversation's frame at its left or right side, which a drag sizes | `ew-resize` |
| `updown`, a double arrowhead upright | a shape's top or bottom; a frame's top or bottom side | `ns-resize` |
| `corner-down`, `corner-up`, a double arrowhead aslant | a selected picture's, a shape's, a slide's or a frame's corner, which a drag makes larger or smaller, as the corner points on the screen | `nwse-resize`, `nesw-resize` |
| `crosshair`, four short arms about an open middle | a workflow's port, and a wire pulled from it, held through the drag; an electron-pushing arrow being drawn; ink being written - aimed at a point, what lies under the spot seen | `crosshair` |

- **One place**: `ui/theme/cursors.ts` draws each as SVG on a 24-pixel
  grid, dark with a white edge to be seen on anything, its spot in the
  middle, and writes their rules once as Meno starts (`installCursors`).
  An element asks for one with `data-cursor` (`setCursor`); a mode that is
  to win over any asked for under it - a drawing tool's crosshair, over a
  molecule that asks for its turn - writes it on the canvas itself
  (`writeCursor`), and takes it off as the mode ends. The page's regions
  (`pageGl`) name theirs, a frame's sides and corners `FRAME_CURSOR`.
- **Held for a drag**: `holdCursor` puts one over the whole page until
  the drag lets it go (`data-cursor-held` on the root, its rule
  `!important`), so that the pointer stays what the drag does wherever
  it runs - over words, whose text cursor would otherwise take its place.
  A drag lost (the window left, the pointer cancelled) lets it go too,
  and each release lets go only its own hold.
- **Sharp on any screen**: each rule gives the SVG at 1x, then
  `-webkit-image-set` at 1x, 2x and 3x, which WebKit and Chromium read;
  the system's pointer stands behind it.
- **The arrow and the text cursor stay the system's**, as the chemist has
  set them up (size, colour). Clickable rows and buttons show the arrow,
  as a desktop program's do, not a pointing hand.

## Work off the drawing thread

What takes longer than a frame is worked out in a web worker, and every worker
kept for one kind of job goes by one rule, written once
(`lib/work/keptWorker.ts`):

- **A job is worked out as long as somebody waits for it.** Who asks may leave
  (an `AbortSignal`): the drawing it was asked of is changed or gone, the paste
  is undone or stopped, the step is stopped, the view closed. A job the last of them has
  left is dropped - at once while it waits its turn; where the worker is at it, it
  has a moment more to end (a quarter of a second), and then the worker is let go
  and a new one made for the rest.
- **A job has a limit suited to what it is**, counted from its own turn, never
  from its asking. Past it the worker is let go and the job refused, and that is
  said where its result would stand.
- **A worker that fails takes the job it was at with it, and no other.** The rest
  go to a new one.
- **What did not come is not begun again in a circle.** A job with a name (`key`)
  that failed or ran out of time is refused for a minute; asked anew after that it
  is tried again, and each time it fails once more the wait is twice as long, so
  that two structures that never end cannot take turns for ever. An answer
  forgets it. Who keeps answers by name keeps no failure past that
  (`givenUp`).
- **What a person asked for comes, within its limit.** A structure pasted,
  typed or found by its name arrives also where the page was edited, or wiped,
  meanwhile; it is dropped by an undo, by *Stop* and by the workspace closed, and
  one typed in Quick Add by its closing. An undo takes the latest thing: what was
  done on the page since the paste began first, and the paste only when nothing
  of it is left (`lib/doc/begun.ts`). It comes in between two of the chemist's
  own edits, never inside a drag or a word being typed (`store/gesture.ts`
  `onceFree`). Longer than a moment, it is said on the page (EDITOR-2D.md, *Laid
  out while you draw*).
- **Nothing falls back on the drawing thread.** What is worked out there is small
  by a count: a structure's identity up to 16 atoms (weighed by its AND and OR
  groups), a file's grammar that a worker made in 50 ms or less, one tile of a
  PDF's page.
- **A worker with nothing to do is let go** after a minute, and its memory with it.

| Worker | What it works out | Limit | Dropped when | Where it did not come |
| --- | --- | --- | --- | --- |
| `chem/identityWorker.ts` | a structure's identity, its constitution's key, a cage's labels | 60 s | who asked left; what is only shown: nobody read it for 3 s | a table's cell says so; a record is kept by its drawing; the structure is the same as no other |
| `chem/cipWorker.ts` | R/S and E/Z of a structure | 30 s | the drawing changed | no label; its tip: "No R or S: it was not worked out in time." |
| `chem/layoutWorker.ts` | a structure laid out; its next trial beside it | 10 min: a chain of a hundred residues takes some minutes | stopped by the person, the paste undone, the Quick Add it was typed in closed, the workspace closed; for Clean up and *Draw flat* that structure changed | "It was not laid out in time."; Clean up leaves the drawing as it was |
| `chem/decidingWorker.ts` | which open places decide; a structure's stereoisomers | 3 s for a paste; the step's *Time for one*, else 60 s | the structure gone from the page; edited, or brought back by redo, it is counted anew | "Whether it leaves any stereochemistry open was not worked out." |
| `chem/patternWorker.ts` | where a pattern typed in the field is found on the page | 30 s | the text changed, the field closed | no row offers it |
| `workflow/stereoWorker.ts` | which stereoisomer each entry of a step is | 20 s each | - | that entry is said not to be read, and why |
| `chem/pageConformersWorker.ts` | conformers set side by side for the page | 60 s | - (most of a second for thousands of them; let go with its last job) | the step or the card says why |
| `conversation/rewriteWorker.ts` | a rewrite's new drawing | 60 s | the answer stopped | the reply says it |
| `projections/cageTipWorker.ts` | which corners of a cage are free, for the pointer's tip | 10 s | the pointer elsewhere | no tip |
| `utils/atomsSharedWorker.ts` | which atoms two structures share, as the one becomes the other in a talk | 10 s | the talk over; the row of the list closed | the two fade; the row says nothing of what they share |
| `utils/occlusionWorker.ts` | the shade in a molecule in 3D | 30 s | the molecule gone, its look changed | drawn without it |
| `utils/surfaceWorker.ts` | a grid's surface | 60 s | the molecule gone | no surface is drawn |
| `utils/pictureWorker.ts`, `utils/structuresWorker.ts` | a figure read from a picture; the structures in a PDF's figure, and the one *Read as structure* asks for (`utils/askedOff.ts`) | 60 s | - (a PDF's kept for the next look at it) | the column says it was not read; the pointer shows none |
| `lib/pdf/decodeWorker.ts` | a tile of a PDF's page | 10 s | - | that one tile is decoded on the drawing thread: a page is never left without its pictures |
| `lib/doc/menoFileWorker.ts` | the workspace file written | 5 min | - | the save fails, saying why; the file on disk as it was |
| `lib/calc/builtinWorker.ts` | a calculation's output read | 10 min | - | the reading fails, saying why |
| `lib/calc/minimiseWorker.ts` | a molecule minimised by Meno's own step, one to a worker, several workers (`minimisers.ts`) | 10 min | - | that molecule goes out of *Failed*, saying why |
| `lib/text/grammarWorker.ts` | a plugin's grammar tried | 5 s | - | the text is shown without colours |
| `chem/atomMapWorker.ts`, `chem/productsMapWorker.ts`, `chem/roundsWorker.ts`, `chem/growingWorker.ts`, `workflow/enumerateWorker.ts` | a step's or a card's own work | none | its step stopped, its card closed: the worker ended with it | the step or card says why |

## 2D structure editor (`ui/features/Workspace`)

What is left before the editor counts as finished, and in what order, is in
[`EDITOR-2D.md`](./EDITOR-2D.md).

- **State**: the structure itself - atoms, bonds, arrows, aromatic circles and
  the id counters - lives in the tab's document (`document.ts`), which is what
  undo, redo and saving act on. A Zustand store per document (`store/index.tsx`,
  `storeOf`: a canvas made again after it failed finds it as it was) holds the ephemeral half (hover, drag and extend gestures, fit requests, the
  label edit buffer) **and mirrors the document**, so components keep reading
  `model` and `arrows` from the store with `useEditor(selector)`.
  `connectStoreToDocument` maintains that mirror; the slices never write model
  state directly, they call `document.edit()` with the pure operations from
  `document.ts`. A gesture is one undo step: extending a bond adds the atom and
  its bond together, an import replaces the model in one go, and repeated moves
  of one atom coalesce.
- **Rendering**: a react-three-fiber `<Canvas>` whose page is the plane z = 0,
  seen straight from above by an orthographic camera (since 2026-10-05):
  `camera.zoom` is CSS pixels per world unit on the page, and a molecule in
  3D is seen as large as it is, however high it stands. What sees molecules
  - picking, a fit, the selection's handle, where made molecules come to
  rest, pictures - follows the camera's eye (`utils/page.ts#eyeOf`, none
  for an orthographic camera; `seenAt`), so a view that is to show depth
  can have a perspective camera instead (`PageCamera`, which keeps
  `camera.zoom`'s meaning on the page). The zoom a box fits a room of the
  screen at is `utils/page.ts#boxFitted`: the page's fit, and a molecule's
  shown outside it (`components/Shown3D`). A point of the screen is taken to
  the page with `utils/page.ts#pageAt`, never by unprojecting alone. Page layers keep to the page (z within a few
  thousandths) and are ordered by drawing order. Each visual layer
  is its own component in `components/` (`Bonds2D`, `Atoms2D`, `Wedges2D`,
  `Labels2D`, previews, hover overlays, `PanZoom2D`, `FitToContent2D`, …).
  `DrawnLayoutProvider` lays the drawing out once - the model, with an atom
  being dragged or a bond being drawn out where the gesture has them - and
  the drawing layers read that one layout (`useDrawnLayout`), with the zoom
  it was laid out at, which changes only as the layout does. The view's
  zoom is read apart from it (`useDrawnZoom`), each layer taking only what
  it needs of it - a line kept as wide as the screen's least, say - and
  drawn again only as that changes: a zoom draws again what it changes, not
  every layer at every frame of it. The move and
  extend previews only work out where the atom goes and publish it
  (`moveDrag.preview`, `extend.preview`); they draw nothing of the molecule
  themselves, so a gesture looks exactly as its result will. Model bonds
  reach the layout through `layoutBond(s)` in `layoutOptions.ts`.
  A drawing of tens of thousands of atoms - an SD file of a thousand
  records - has to come up in well under a second, so nothing in the
  layout or the layers goes over every atom or bond for each atom or bond:
  rings are found ring system by ring system (`lib/layout/rings.ts`), a
  bond's neighbours from its atoms' own bonds. A zoom does not lay the
  drawing out again while the layout made at the zoom it was laid out at
  is the same drawing at this one (`sameAtZooms`: world units, lines wider
  than the least they are kept at, a wave's turns in as many steps). Nor
  does a change lay out what it does not touch: the drawing is laid out a
  structure at a time (`lib/chem/layoutStructures.ts`), each atom and bond
  reaching the layout as the same object while it is unchanged, and what a
  structure was laid out to is taken again while all of its atoms and bonds
  are; structures are laid out together where a name's letters, a note on
  a bond or a bond in perspective reaches from one to the other, and a
  drawing with a bracket (an S-group) is laid out whole. A glide moves only
  the structures that changed. While a gesture carries a structure whole, each
  frame costs only what the gesture can change (docs/EDITOR-2D.md,
  *Pointer and keys, in 2D and 3D*): shifted, its layout is shifted with it (`carriedLayout`);
  turned by the selection's handle, it is laid out at each place by
  `layoutMolecule` with a `Turning`, which notes at the first place what a turn
  leaves as it is - bond orders, groups, the letters' outlines, each bond as it
  was drawn - and draws anew only the bonds a label stands at, and a double
  bond whose second line goes over to its other side. What is made of a
  structure from its atoms and bonds alone (`utils/byStructure`: the stereo
  marks) is kept while it is only carried, by the same test (`rigidMotion`), and
  made again once the gesture ends; and the page itself, its menus and its
  panels, are not drawn again at each move, only the layers that show the
  drawing (`DrawingMarks2D`). The round caps are one instanced mesh; the hit areas of atoms and bonds are
  never drawn (picking does not ask whether a material is); the ring
  circles the canvas offers are found without a second layout
  (`ringCircles`), when the pointer looks for one; R, S, E and Z are placed
  against what is near them (`MarkObstacles`) and shown in one HTML layer.
- **Depiction**: `lib/chem/layout2d.ts` turns atoms/bonds into line segments,
  polygons, text and circles. How big everything is comes from a drawing
  style (`lib/chem/style.ts`): each length in points or as a fraction of the
  bond length, layered from a default up, with ACS 1996 as the preset.
  `lib/chem/acs.ts` turns that preset into layout options at
  `NOMINAL_BOND_LENGTH` world units. Labels are set in IBM Plex Sans by
  default (`lib/chem/labelFonts` `DEFAULT_LABEL_FAMILY`), or in the style's
  own typeface: `lib/chem/labelFonts.ts` holds each typeface's advance
  widths and the outline of each letter (Arimo's for Arial, brought to
  Arial's capital height and x-height), so
  `placeLabel` places every run - a count after a closing bracket nearer to
  it than the bracket's width has it, `lib/chem/countGap.ts` - and bonds
  stop the label margin clear of the letters without measuring anything at
  run time. The canvas draws the
  runs where `placeLabel` puts them, in that typeface's own font file - the
  one the layout measures - and draws nothing until it is in
  (`Labels2D`, `useLabelFontUrl`). The SVG names the typeface and, for the
  typefaces Meno ships, carries the letters it uses (`lib/chem/svgFonts.ts`):
  an `@font-face` rule with a `data:` subset of each face used, cut by
  `lib/chem/fontSubset.ts`, so that a reader without the typeface sets the
  text as it was placed. The faces are handed in - by the app from its own
  files (`ui/fonts/embeddableFaces.ts`), by the figure scripts from the
  same files (`scripts/fonts/embeddableFaces.ts`) - and `lib/chem` stays
  pure. A typeface picked from the computer's own is only named. An SVG
  that is itself made a bitmap - a copied PNG - has its letters drawn as
  shapes in place of text (`lib/chem/svgOutlines.ts`; docs/FILE-IO.md).
- **Bold and italic**: a run set bold, italic or both - a word's, a label's
  prefix, R, S, E or Z - is drawn in the typeface's own file of it: Meno's
  own for IBM Plex Sans, the system's for one of the system's (`font_file`),
  read as the first letter is set so and never before
  (`ui/fonts/typefaceFiles.ts` `requestCut`). Until it is read, what was drawn
  stays as it was, and a label new to the page is not drawn; then it fades
  in, so no letter is seen in one form and then the other
  (`components/letterCuts.ts`). A typeface with no such file, and a letter
  the file lacks - a Japanese one in a Latin typeface - keep the upright
  letters, thickened by an outline or leaned by 12 degrees. The drawing and
  its pictures measure such runs by those letters (`LayoutOptions.ownCuts`,
  which `editorLayoutOptions` sets); a clean-up measures labels by the
  upright ones, so that it comes out the same whatever has been read.
- **Hover, then act**: `hovered.atomId` / `hovered.bondId` is the subject
  of a key (Delete, the clean-up key) and of the menu a right-click opens at
  the pointer (`PartMenu.tsx`), which offers the same actions to the mouse
  alone. Only the main button works atoms and bonds; the other is the
  menu's. Over a button or a card nothing counts as hovered.
- **A press keeps its hover**: a handler that stops a press lets R3F take
  back the hover of the object it is on, where the mesh pressed is not the
  mesh the object was first hovered by - a PDF's page drawn finer since the
  pointer came to it is another of its meshes - and the object is told the
  pointer is out. What is pressed is under the pointer, so a PDF pressed is
  hovered again (`components/keptHover`); its hover goes at the next move
  unless the canvas hovers it again by then.
- **Strokes**: bonds drawn in one gesture are a stroke (`utils/stroke.ts`,
  with the angles in `utils/extendSnap.ts`) - a bond, or a chain - held in
  `extend.stroke` while it is drawn. A chain walks a honeycomb
  (`utils/honeycomb.ts`, `utils/chain.ts`) and may start on empty space
  (`NEW_ATOM`) or be traced with the button up (`extend.tracing`,
  `ChainGuide2D`). The store, `ExtendPreview2D`, `SnapArc2D` and the drawn
  layout all read the same stroke, so what is shown is what is added;
  `addStroke` (or `addStrokeAt`) adds it in one edit when it ends.
- **Long presses**: a press held still is `pressHold` in the store, which
  `HoldProgress2D` shows; `Atoms2D`, `BondsPick2D` and `Selection2D` time it
  (`LONG_PRESS_MS`) and select the structure, or begin a box.
- **Import**: what a file is, `lib/io/kinds.ts#kindOf` (once, by whoever
  takes it in) → `utils/io.ts#processFileContent` → `utils/importers.ts`, or
  the calculation readers (`lib/calc`).
- **Templates**: a chemist's own drawings kept by a name (`utils/templates.ts`,
  `SaveTemplatePanel`), each in Settings (`appSettings.ts#SavedTemplate`) as
  the record a copy writes (`utils/copyRecord.ts`), and put down as a paste is
  by its name typed in Quick Add's field (`utils/quickAddSmiles.ts#templateTyped`) -
  docs/EDITOR-2D.md, *Templates*.
- **Chemistry**: RDKit's marks on the structure, in `chem/` and
  `ChemMarks2D` (see the chemistry worker below); clean-up and a SMILES's
  layout by Meno's own engine (`src/lib/layout`), run in a web worker
  (`chem/layoutWorker.ts`), what it is given read out of the drawing
  (`chem/engineLayout.ts`, `lib/layout/drawn.ts`), and the drawing made of
  its answer held to the structure's own atoms (`chem/atomsHeld.ts`) and
  to the configurations it said (`chem/stereoOf.ts`), a group held under a
  label among them (`chem/heldGroup.ts`; how such a group lies now, for
  every reader of it, `lib/chem/labelRead.ts#heldAsItLies`, by
  where the label's neighbours stand, `#standingBeside`; what a label
  reads as on the bonds it is drawn on, `#labelRead` there, by the rules
  of `lib/chem/labelOnBonds.ts`; what is said of one that is only words,
  `chem/keptAsWords.ts`; one from an earlier version's file,
  `chem/groupsSince.ts`, its mark `utils/labelMarks.ts`). A
  structure's identity
  (`lib/chem/identity`: up to many seconds for one of hundreds of atoms with
  like metals) is worked out in a web worker of its own
  (`chem/identityWorker.ts`, asked through `chem/identityOff.ts`) - for
  *Duplicates* on structures drawn, *Number compounds*, and the numbers lit in
  words, too -, each
  answer kept by the structure's content: on the drawing thread a structure
  not yet answered is worked out in place only where it is small
  (`IN_PLACE_MOST`), and is otherwise pending - a record kept as it stands, a
  table's cell said to be still worked out, re-made as the answer lands, as is
  an open menu's *Join as conformers* (`PartMenu`, kept in its row) - while a
  step putting its structures down, Re-bond (the constitution keys of the
  entries it bonds onto, `workflow/structureSteps.ts#rebondKeysAsked`), a file
  being written, a 3D make and a conversation's search ask first and wait. One
  that could not be worked out, or not in its minute, is an answer too: the same
  as no other structure, a table's cell saying so, a record kept by its drawing.
  Enumerate and Substituents, for each product they make, and the constitution
  keys a step's grouping uses, still work theirs out on the drawing thread. A
  pasted structure is put down as soon as it is laid out; what stereo it leaves
  open - which of its open places decide, told by the symmetry of the whole -
  is worked out once it is there, in a worker of its own
  (`chem/decidingWorker.ts`, asked through `chem/decidingOff.ts`) within 3 s, and
  said then (`utils/opensSaid.ts`). A structure's stereoisomers are counted in
  the same worker. A molecule in 3D of more than 150 atoms is
  read as a formula in a worker too (`chem/formulaReadWorker.ts`, asked through
  `chem/formulaReadOff.ts`), and which stereoisomer each entry of a step is in
  another (`workflow/stereoWorker.ts`, asked through `workflow/stereoOff.ts`) -
  as is, where a plugin was chosen to tell it, what its answer may leave out.
  Every such worker goes by one rule: *Work off
  the drawing thread*, below.
- **Frame loop**: the canvas runs `frameloop="demand"` at a fixed `CANVAS_DPR`
  (2x). React commits (store changes) request a frame automatically; anything
  that animates or mutates the scene imperatively must call `invalidate()`
  while it is still moving — see `PanZoom2D` (inertia), the hover layers and
  the drag/extend previews. A new animated layer that forgets this will appear
  frozen; a layer that invalidates unconditionally brings back the old
  always-on loop.

- **Molecules in 3D** (`Molecules3D`, `Molecule3DView`, `Frames3D`,
  `utils/molecule3d.ts`, `utils/measure3d.ts`, `utils/edit3d.ts` - a
  distance, an angle or a torsion angle set: docs/WORKSPACE.md, *Editing
  in 3D*):
  - What they are: the document's `molecules3d`. Each has its atoms in
    ångströms, its other frames and their energies, its look (the 3D
    style's primary, or its secondary), what is chosen to be seen of a PDB
    entry's chains in each (`chainsDrawn`), its measurements, and where on the page its
    centre stands. How each is turned and which frame it shows are the
    store's (`turns3d`, `frames3d`), not the document's, and so are what
    is selected of them (`sel3d`) and the atoms and bonds chosen in one
    (`chosen3d`). A turn of several as one body moves them, so it is the
    document's too: `store/turnJournal.ts` keeps the turns with that undo
    step, which stays one step however long the hand pauses in it. A turn
    by the selection's handle where they stand moves nothing, but is a
    step all the same (`keepTurns3d`), for the turns to go with.
  - How they are drawn: a molecule stands as high as it reaches, so no
    turn takes it behind the page - or where a turn of several as one body
    put it (`at.z`). It is instanced, lit, drawn after the
    page and depth-tested; double and triple bonds are two and three
    lines. Another frame, another look, or a place set by an undo is gone
    over to, not jumped to. Its look is a style (`lib/chem/style3d.ts`):
    a list of styles, the old 3D viewer's first, two of them given the
    roles of primary and secondary, each with its own changes, and the
    light and turning they share - kept in the app's settings (`style3d`)
    and edited in Settings by `StyleEditor/Style3DEditor`; the canvas
    reads it through `Workspace/style3d.ts`. `solidOf` works out each
    atom's radius in both looks (none for an atom a look leaves out) and
    which ribbons each draws (`lib/chem/biopolymer` `chainLayers`), and
    the view eases between them (docs/WORKSPACE.md, *Styles in 3D*,
    *Ribbons*; `utils/layersShown.ts`). A 1.5 Å bond is as long as a drawn one.
    Its depth (docs/WORKSPACE.md, *Depth in 3D*): each atom's ambient
    occlusion as nine spherical-harmonic terms and each bond line's two
    ends (`utils/occlusion3d.ts`), worked out for the frame shown in both
    looks by a worker and kept by what they were worked out from
    (`utils/occlusions.ts`, `occlusionWorker.ts`), read by the atoms' and
    bonds' material (`utils/occlusionMaterial.ts`) from instance
    attributes that `components/shading3d.ts` eases; and the key light's
    shadow (`components/KeyLight3D.tsx`, one for the canvas, as the
    settings' preview has its own), cast by coarse instanced balls and
    sticks sharing the drawn ones' instance matrices and drawn as none on
    the canvas (`utils/shadows3d.ts`), the shadow map cast again only when
    they move or the box it is fitted to changes. A style may shade on
    the screen instead (`utils/screenShade.ts`, `components/ScreenShade3D.tsx`):
    three.js's `GTAOPass` given a pass camera on the molecules' own layer
    (`SCREEN_LAYER`) and a normal material whose alpha is each mesh's
    weight (`shadeWith`), run each frame any molecule wants it, at half
    resolution, and a full-screen sheet drawn just after the molecules
    (`renderOrder` `OVER_PAGE + 0.5`) multiplying the canvas by the shade
    where a molecule is. `KeyLight3D` counts the atoms and marks a very
    large drawing (`utils/largeDrawing.ts`), which the molecules read, and
    says so once through `src/ui/notices.ts` (shown beside the network's
    cards). `render3d` draws a picture's the same way, instanced, with
    every ball and stick casting, and a screen shade at full resolution
    per tile, each tile drawn with a margin as wide as the shade looks.
  - Outside the page: `components/Shown3D` shows one molecule on a canvas of
    its own, drawn by the page's own `Molecule3DView` and turned by a drag at
    the style's speed, with its coasting. It is given all it shows - the
    molecule, its style and look, how it is turned at first, its size, which
    camera sees it - and asks no store for any of it. The camera is a
    perspective one as far off as the molecule needs however it is turned
    (`StyleEditor/framing`), or the page's orthographic one at the zoom that
    fits it so (`utils/page.ts#boxFitted`). Settings' preview
    (`StyleEditor/Preview3D`) is this with its sample, seen in perspective.
    However many are shown, the pictures' one renderer draws them. What it
    draws with still reaches the stores by itself: `KeyLight3D` the
    settings, for a very large drawing's notice, and `Molecule3DView` the
    workspace's, for whether a talk is given.
  - The pointer: hovered, its outline lights up faintly and the atom under
    the pointer swells on a spring. A drag on it - its atoms, bonds or
    within its rings - turns it, with inertia; on one selected, it moves
    it and all that is selected. Let go while turning, it coasts
    (`utils/coast`): on from the pointer's last move, a moment held still
    before the release counted as a frame at most, each frame turning it as
    far as it went since the one before, its time kept in the frames'
    clock. The coast is worked out each frame before the molecules are
    placed (`components/useCoasting`, at `FRAME_ORDER.turning`: the page's,
    a talk's and Settings' preview's alike), as a molecule turning once
    round is (`utils/turnOnce`), and each view reads its turn from the
    store as it is placed (`turnOf`). So a coasting molecule is drawn in
    the frame that turns it, as a dragged one is. A turn that waited for
    React to draw the page again showed each frame the frame before's, and
    stood still for one frame as the drag became a coast. A long press selects it, the outline
    spreading from the atom pressed on; a click chooses an atom or a
    bond. The selection's handle (`Selection2D`) turns molecules alone as
    one body in 3D, and with a drawing in its plane.
  - The rest: measurements, made from its menu, are measured afresh in
    whatever frame is shown. Its frames are a chip under it that opens to
    a slider, with each frame's energy as a bar.
  - See [`WORKSPACE.md`](./WORKSPACE.md).
- **The workspace file** (`.meno`; `lib/doc/menoFile.ts`, FILE-IO.md, *The
  workspace file*): a zip, its `mimetype` first. Inside, `workspace.json`
  holds everything on the canvas (`utils/workspace.ts`: the molecules in 3D
  turned and shown as they are, the document's own style) and `files/`
  each file it keeps by its SHA-256 - calculations' outputs opened, PDFs,
  pictures - listed in `files.json`. Save writes `.meno` alone; every other
  format is Export's.

## Workflows

Calculations built as workflows are on the page itself - the workspace is
the node editor - as [`WORKFLOWS.md`](./WORKFLOWS.md) specifies (stage 6).
The Workflow Builder tab, a prototype on React Flow, was removed with
React Flow on 2026-10-08: the workspace's editor is written anew, its code
not taken from either.

- **The document holds it** (`Workspace/document.ts`): `sets`,
  `steps` and `wires`, numbered from `nextWorkflowId`; each change is an
  edit (`workflow/model.ts`), so undo takes it back and the workspace file
  keeps it (`utils/workspace.ts`, read back by `workflow/saved.ts`).
- **What a set holds is what lies inside its frame** (`workflow/entries.ts`):
  never a list of ids, so moving a molecule in or out is all it takes, and
  a workspace opened again needs no ids mapped. A set the chemist makes is
  a compound set; a set a step made says what it holds (`made.holds`).
- **How parts join** (`workflow/flow.ts`): what a port gives, what may be
  wired to what (`canWire`), what comes into a step, and its state - the
  key of what it ran on, kept with the run, tells *Changed*, and beside it
  which compound each structure drawn was (`workflow/compoundOf.ts`), so
  that one only drawn another way is none.
- **Kinds and who does them** (`workflow/kinds.ts`, `workflow/doers.ts`):
  Meno's table of kinds; Meno does the steps on entries alone
  (`workflow/meno.ts`, the RMSD in `lib/chem/rigidFit.ts`; an entry put in
  another atom order, all it keeps by atom with it, in
  `workflow/renumbered.ts`), and a run
  (`workflow/run.ts`) puts what it gave in a result set to the right of
  its step, in one edit. What came in, worked out by a program (*Optimise*,
  *Energy*, *Frequencies*), is then turned in the view (`turns3d`) to lie
  over what it was worked out from (`laidOver`, Horn's quaternion in
  `utils/align3d`), room made for it so turned: a program may hand a
  molecule back turned (Gaussian's standard orientation).
- **Drawn** by `components/Workflow2D.tsx`: wires are the canvas's own
  ribbons; sets, step cards (`workflow/SetFrame.tsx`, `StepCard.tsx`) and
  ports are HTML on **one** layer laid on the page at its scale (drei's
  `Html` in transform mode, `workflow/look.ts` `PX`). One layer, not one
  per part: WebKit finds what is under the pointer among layers in their
  order, and a part's layer covered the parts on the layers below it.
  Lines are a page pixel wide; thinner than a device pixel, they are drawn
  a device pixel wide and as much fainter: the layer's `--hair` and
  `--hair-ink` are set from the zoom, and wires are drawn the same way. The layer is laid out in its own pixels, which Chromium rounds to
  before it scales them: ports are laid out in the screen's, the layer's
  `--scale` undone on them, and the cards' and sets' hairlines are inset
  shadows, not borders (WORKFLOWS.md, *Laid out in the screen's pixels*).
  Colours, cards and icons are Meno's own (WORKFLOWS.md, *How it
  looks*): its palette, its cards' hairlines, Heroicons' outline
  icons (`workflow/icons.tsx`).
- **Who does a step** (`workflow/doers.ts`): a step is a plugin's - or
  Meno's, which stands among them for the steps on entries alone - and
  of one of the kinds its manifest's `steps` fill (`kindsOf`); who does
  it says what options it takes (`optionsFor`); their defaults are set in
  Settings alone, by plugin and kind (`step:<who>:<kind>`), and a step
  starts with them, its own changes never written back. Quick Add offers
  the plugins added, each with its kinds (`workflow/offered.ts`).
- **Running** (`store/slices/stepRuns.ts`): the steps to run - those
  asked for, and before each the furthest back that has not run or has
  changed, and every step from it on (`chainTo`: a step done takes anew
  what one changed before it gives) - each started once the step before
  it has ended well, those that do not wait on one another at once
  (`runSteps`; *Run from here* adds the steps after, *Run all* every step
  not done and every step after one); each run - Meno's at once, as
  one edit; a plugin's conformer search on structures drawn in its worker
  (RDKit's, through the roles' `conformers`, with the step's options); a
  plugin's step on entries alone at once, `run`
  asked of its worker and the entries it kept brought in, the rest set
  aside (none of the bundled plugins does one); a plugin's
  program as jobs: `prepare` asked of its worker, a job started for each
  (lib/jobs), the run kept in the document as `running` - amended in, so
  that undo does not take a run back, but the workspace is unsaved until
  saved, and saved keeps it - its jobs looked at each second while there
  are any (Workflow2D), and, all ended, `collect` asked for each and the
  results brought in as one edit - a conformer search's as a conformer
  set, each geometry it gave a conformer of its entry's compound, and on
  a conformer set one job for each compound (`jobEntries`,
  `conformersWorked`) - or, where its plugin says so (`collect`'s `read`),
  read by Meno's readers as an output opened is, every reader of its kind
  added put together, and kept by its kind as what the molecules were read
  from (`readWithReaders`): ORCA's and Gaussian's. A step whose program
  installed separately is found nowhere says so on its card, and its *Run*
  opens Settings, Plugins. A workspace opened with steps running
  is looked at the same way, and picks them up. What a plugin sends and
  reads back is checked as data (`workflow/programs.ts`). A step keeps
  the run before its last and every run kept, with what each gave
  (`keepRun`, `keptRun`, `showRun` in `workflow/run.ts`, `dropsOnRun` in `setsLaid.ts`), as
  a new run's results come in. What a run would drop is said before it
  (`workflow/earlierRuns.ts`).
- **A workflow's parts in the selection** (`selFlow`, beside `sel` and
  `sel3d`): taken by a box or a lasso by their middles (`workflow/parts.ts`
  `flowIn`), by Ctrl or ⌘ and a click, or *Select all*; deleted, moved
  (`utils/dragSelection.ts`, `placeMarks`) and copied with the rest - a
  copy's record carries them as `flow`, read back as a workspace's
  workflow is (`readWorkflow`), pasted numbered on and wired as they were
  (`appendParts`). What a step did never goes with it.
- **Procedures** (`workflow/procedures.ts`): a whole flow (`flowOf`) as
  `procedureParts` - its steps, the sets the chemist drew, emptied, the
  wires among them - kept in Settings (`procedures`) as data, read as a
  workflow each time; put down from Quick Add (`putDownProcedure`), listed
  and written as a workspace in `SettingsPanel/ProcedureSettings.tsx`.
- Settings, Calculations, is `SettingsPanel/CalculationSettings.tsx` - by
  plugin, each with its kinds' options - and its jobs
  `SettingsPanel/JobSettings.tsx`.

### Jobs

A program a step runs - xTB's, say - runs as a job (`src-tauri/src/jobs.rs`,
`lib/jobs.ts`): in a folder of its own, `<local app data>/jobs/<id>/`, apart from
Meno, so that it goes on when Meno closes (WORKFLOWS.md, *When Meno
closes*).

- **Meno's own executable runs it.** `job_start` writes the job's folder -
  `job.json` (the program, its arguments, its environment), its input in
  `work/` - and starts Meno's executable as its runner, `Meno --job
  <folder>`: `run()` hands that to `jobs::job_mode` before anything else, so
  it opens no window and needs no webview. The runner is started in a
  process group of its own (detached, on Windows), in the jobs' folder -
  never Meno's own, which it would hold, nor its job's, which is taken away
  as soon as the job is over - and nothing of Meno's waits on it.
- **A runner is started only as a job's turn nears.** However many jobs
  are asked for, and by whatever step, there are never more runners than
  jobs can run at once and a few whose turn is next (`most_runners`: one
  for each core, and as many again, 2 to 8 of them). Every other job is
  its folder and an empty file in a line, `jobs/.waiting/`, named for its
  place in it: no process, and nothing that looks at anything. One
  function starts runners (`start_next`), under the queue's lock, the
  first in line first: as a job is asked for, and as each runner leaves,
  its own job over - so the line goes on with Meno closed. Before, each
  job asked for had its runner at once, and each of those waiting read
  every other's folder: a step of 1,260 entries was 1,260 processes, and
  the computer did little else. A runner holds a shared lock on
  `jobs/.runners.lock` while it is there; a job in line where nobody
  holds it has none left to start it - the computer restarted - and reads
  as *gone*. A runner started and not yet at its job's record counts for a
  few seconds as there (`runner-started`). *Stop* of many is one call
  (`jobs_stop`): those in line are recorded stopped under the one lock,
  before any of them could be started, and the others told.
- **Jobs wait their turn.** A runner takes its turn under `jobs/.queue.lock`
  (`File::lock`): the earliest asked for among those waiting starts where
  its cores and memory (`JobSpec.cores`, `.memory`) fit beside those of
  the jobs running within what jobs may use (`jobs/.limits.json`, written
  by Meno from Settings; this computer's cores and three quarters of its
  memory where there is none) - or where none runs, whatever its size.
  One behind it never starts first. How often a waiting job looks is
  reckoned as if as many of its size ran at once as fit.
- **Only those near the head wait on the queue's lock** (2026-11-06). A
  waiting runner first sees where it stands from the jobs' records alone,
  without the lock and writing nothing (`glance`); one far back is told so
  and sleeps, and only those near the head (`near_head`) look again under
  the lock, where the head takes its turn. Each runner remembers the jobs
  it has seen finished and reads them no more. A waiting job whose runner
  is gone (a Meno ended with a queue) is not counted ahead in the glance,
  so a live one behind is never held back for ever: near the head, the
  look under the lock records it gone, as before. So the head of a queue of
  hundreds never waits behind them all for the lock as a job ends: every
  runner looking at hundreds of folders under the one lock held it most of
  the time, and on a computer whose files open slowly the next job started
  seconds after one ended. 300 jobs of 0.3 s one at a time, on a Mac: from
  one's end to the next one's start 60 ms on average and 2.2 s at most
  before, 42 ms and 0.2 s after (`a_long_queue_starts_the_next_job_as_one_ends`,
  run by hand).
- **A stop is seen at the queue's lock too** (2026-11-11). A runner near
  the head never waits on the lock blind: it tries for it every 10 ms
  (`lock_watching`), looking for its stop between tries, and asked to stop
  it ends without taking it. Waiting on the lock itself, a runner saw no
  stop until the lock came to it, after each before it had looked at every
  job's folder under it: on a computer whose files open slowly, a step's
  Stop left hundreds of runners waiting at the lock, each stopping only as
  its turn at the lock came
  (`a_waiting_job_asked_to_stop_ends_while_another_holds_the_queues_lock`).
- **Looked at often while young** (2026-10-13). The runner looks for its
  turn every 400 ms, and at its program every 200 ms - but every 50 ms
  for the first 3 s of a program, and of a job at the head of the queue,
  easing back to its old step by 6 s (`step_at`). The page looks at a
  run's jobs every 100 ms for its newest run's first 3 s, easing back to
  once a second by 6 s (`workflow/lookEvery`). A step whose program takes
  0.2 s is seen done within a few tenths of a second, and what runs on, or
  waits behind others, is watched no more often than before.
- **Its program** runs in `work/`, its output and errors in `log.txt` -
  given one of its input files as what it reads, where its plugin says so
  (`stdin`: Gaussian's, run as `g16 <input`), else nothing - in a
  process group of its own (macOS, Linux) or a job object that kills what
  is in it when it closes (Windows; the program started held, put in the
  job object, then let go, so that nothing it starts at once is outside
  it - one that cannot be put in a job object is ended before it runs, and
  its job fails, saying so), so that *Stop* - a `stop` file the
  runner looks for - stops it and everything it started: asked, then made
  to after 3 s (macOS, Linux); at once (Windows). The runner writes how it
  ended in `state.json`, whole each time (written beside it, then renamed).
- **A runner asked to go** - SIGTERM, SIGINT or SIGHUP (macOS, Linux: a
  logout, `kill`, Activity Monitor's *Quit*) - stops its program as *Stop*
  does, writes the job stopped, and goes (`run_as_runner`): its program,
  in a group of its own, is never left running with the job read as gone.
  On Windows the job object takes it with the runner, however it goes.
- **A finished job's folder is taken away** (*Remove*, *Clear finished
  jobs' files*) by moving it out of the jobs' way first, under a name no
  job has (`.taken-…`), then removing it: one a program still holds a file
  in (Windows) is never left half there as a job - nor read as one in the
  queue; what was left goes at the next clearing.
- **What a finished job made can be taken out of its folder** alone
  (`job_trim`): every file in its work folder it was not given - its
  spec lists those (`given`) - and the folders that leaves empty; its
  log, its record and its input stay, to be read. A failed render's is,
  as it fails: a film's frames, which the job can make again, are
  hundreds of megabytes at 1080p. Settings says how much the finished
  jobs' folders hold (`jobs_finished_bytes`).
- **Gone is told by a lock, not a process id.** The runner holds
  `runner.lock` for as long as it is there; a record that says waiting or
  running whose lock nobody holds was left by a runner that went without
  saying how it ended - the computer restarted - and reads as *gone*. A
  process id would be another program's after a restart.
- **A program installed separately** - ORCA, Gaussian - is one a plugin's
  manifest declares in `installed`: its name, its file on each system, the
  folders put first where programs are looked for, and the variables it is
  given, each a place in its installation (`{folder}`, where its file is;
  `{parent}`, the folder above). `installed_found` lists every copy there
  is: where the chemist located it, where that is still a program of that
  file's name (that alone, for one just picked); each where PATH finds it;
  then the folders it is usually installed in, newest first.
  `installed_choice` asks each its version where the manifest says how,
  and takes the one located where it is new enough, else the newest that
  is, else the first with why it will not do ("Meno needs ... 5.0 or
  later"). `installed_program` gives the one chosen its folders and
  variables (`installed_env`) - never one that loads code into it, nor
  PATH itself, nor what Meno sets. `program_where` answers the page's
  question of where it is (`lib/plugins/installed.ts`, which keeps the
  answers for the step cards and Settings, Plugins, and what was located
  in the settings' `plugins.programs`).

## Python sidecars

```
worker ──ensurePyEnv(profile)──▶ py_env_python_path_uv / py_env_setup_uv (Rust)
       │                          ├─ tools::ensure(Uv): <data>/tools/uv/<version>/uv[.exe], fetched once
       │                          └─ runs it: `uv venv`, `uv pip install -r <lock>`
       │                             stdout/stderr → events uv:log / uv:err
       └─ext_spawn_sidecar({ entry: <venv python>, args: ["-u", <worker.py>] }) → id
          ext_stdin(id, JSON line) ─▶ worker ─▶ events ext:stdout / ext:stderr / ext:exit
          ext_kill(id)
```

Each plugin has one worker, its one process (`lib/plugins/process.ts`),
asked for its roles (`lib/roles/worker.ts`) and for the files it reads and
writes and the steps it does (`lib/calc/workers.ts`), each through a client
of its own sharing the process's question ids. Its requests wait on Meno's
side, in its queue (`lib/plugins/queue.ts`), and are handed to it one at a
time, each one's time running from its hand-over; a request past its time,
or let go of while the worker is on it, stops only that worker, and what
waits goes to the one started in its place. What can take long
(`lib/plugins/long.ts`) is asked of a second process, where the plugin
asks for both kinds.

The roles (`lib/plugins/roles.ts`: SMILES; structures read from pictures;
stereoisomers; conformers; a formula of a molecule in 3D; and pictures and
films rendered) are filled by plugins that say so in their manifests - RDKit
the chemistry roles, MolScribe and MolNexTR the pictures, Blender the
renders - each a folder of its own like any plugin (`meno-plugins/plugins/rdkit/`, its environment `plugin-rdkit`).
A worker is a sidecar, started by `lib/roles/worker.ts` (`chemWorker(role)`:
the plugin chosen for the role in Settings, else the first that fills it)
and asked through `lib/roles/client.ts`: JSON lines, a fixed set of
requests (to_smiles, rxn_to_smiles, from_smiles, read_picture, and for 3D
stereo_elements, stereoisomers, conformers, drawing_of, and orders_from_smiles and add_hydrogens, which Meno no longer asks;
a render is a job, `render/renders.ts`; the worker says its version in its
first line, ready), MOL blocks in (written by
`lib/roles/molblock.ts`, a label that is not an element as `*`) and V3000
blocks or coordinates out. It is set up the first time a role it fills is
needed, asking first, unless the chemist took it away in Settings, Plugins
(`plugins.removed` in the settings); then the role says to add it. It runs
no code it is sent, and the app keeps it off the network. Its tests need
RDKit and run by hand (`meno-plugins/tests/test_chem_worker.py`).

Reader plugins (docs/FILE-IO.md, docs/PLUGINS.md) are sidecars too, one
profile each, named `plugin-<id>` as every plugin's is. Each is a folder
of its own, `meno-plugins/plugins/<id>/`, and stands alone: it knows of no
other plugin, and Meno names none of them. Its manifest (`lib/plugins/manifest.ts`;
the folders read by `lib/plugins/inPlace.ts` into `known.ts`, the plugins Meno knows of) is data saying what it is, what makes its environment (its lock and
`worker.py` in its folder), every kind of file it knows - each it reads
told by marks, text, never a pattern - and the kinds it reads by id, its
own or Meno's; it is checked as data however it came (docs/PLUGINS.md,
*The manifest*).
`lib/calc/catalog.ts` makes the readers of the manifests, with Meno's own
reading (`MENO`) first. Meno's core knows no program (the maintainer,
2026-10-06): `lib/io/kinds.ts` knows Meno's own kinds only, and registers
the kinds of the plugins added - while they are added (`lib/calc/workers.ts`)
- refusing a mark that one of Meno's own sample files holds. A plugin not
added is never started or asked: a file no plugin added reads is told by
the kinds the plugins here or on offer online (their catalogue entries'
`fileKinds`) but not added say they read, by their own marks
(`offeredKinds`, `catalogued`), to say which plugins would read it (`lib/calc/probe.ts` `kindOfFile`, `lib/calc/read.ts` `whoReads`).
- A plugin is added in Settings, *Plugins*: `ensurePyEnv`, with the
  network's consent under `python-env:plugin-<id>`. It is taken away there
  too: `py_env_remove`, which removes only its own folder.
- *Files* in Settings says who reads each kind: one reader (`readerFor`:
  the one chosen, else Meno where Meno reads it, else the plugin added whose
  own program writes it - its manifest's `writtenBy` - else the first
  added), and
  the readers chosen to read it as well (`alsoReadersFor`), kept as
  `files` in the settings.
- The document, and what it calls, load no reader, no plugin's code and no
  job's: they ask `lib/calc/reading.ts`, which names what reads a file or a
  SMILES for them, and which the app fills in as it starts
  (`lib/platform/startReaders.ts`, `lib/calc/readingHere.ts`). In a browser
  page, a script or a worker nothing is filled in: Meno still reads what it
  reads by itself - a structure's own file, a cube, a WFX file - its reading
  loaded as the first one comes (`lib/calc/menoAlone.ts`), and a file only a
  plugin reads is one nothing reads, said in the words for one. What is only asked of the plugins - which are
  added, listed online, where their programs are - stands apart from the code
  that finds it out (`lib/plugins/added.ts`, `listed.ts`, `whereInstalled.ts`).
  `lib/calc/reading.test.ts` reads the imports, and holds this; and that nothing
  the document loads reaches the desktop shell.
- `lib/calc/workers.ts` starts a reader's worker the first time it is asked
  to read, as `lib/roles/worker.ts` does, and asks it through
  `lib/calc/client.ts`: `{"op": "read", "kind", "name", "text"}` - Meno has
  told the kind already; the file's text, never a path - and back Meno's
  own plain data (`lib/calc/output.ts` `ReaderOutput`); `ask` for a
  promise, `probe` for a kind its plugin tells itself (`lib/calc/probe.ts`).
  Like the chemistry worker, it runs no code it is sent and is kept off the
  network. A reader is known by its id: a molecule keeps its readers as
  "id version" (`readerIdOfLine`), its results their reader's id.
- A plugin that writes a kind declares it in its manifest's `writes` (one
  of its `kinds`, by id - its name and files' extensions the kind's - and
  its options as data, checked by `acceptOptions`). Export offers it while the plugin is added, for
  molecules in 3D: the molecules chosen become one `WrittenMolecule`
  (`Workspace/utils/written.ts`; several as they stand on the page),
  the worker is asked `{"op": "write", "kind", "name", "molecules",
  "options"}` through the same client, and the text it gives back is
  written where the chemist chose. The first is Gaussian's input
  (`meno-plugins/plugins/gaussian/`, Python alone, whose steps run Gaussian
  as well; its tests, `meno-plugins/tests/test_plugin_gaussian.py`, run in CI).
- Where the line is between a plugin and Meno: a plugin knows the file,
  Meno where and how what it found shows, and what can be done with it.
  What Meno does something with has a form of its own in `ReaderOutput` -
  the atoms, each geometry, each one's energy in hartrees, and what the
  calculation was (program, method, basis, charge, multiplicity). Every
  thing else is a result, in one general form (`lib/calc/results.ts`): it
  belongs to the molecule, each frame, each atom, pairs of atoms or a list;
  it has a group and a name; and its values are numbers or texts, each as a
  quantity Meno knows - an energy in hartrees, a charge, a spin population
  (signed, as a charge is), a wavenumber (an
  imaginary one negative), a length, an angle, a dipole - or with its own
  unit. `readResults` keeps those that read as results for the molecule
  (the right count, indices it has, no markup), and `valueText` writes
  them, the same whoever gave them. A list's row can be of atoms, a frame or
  a motion; a molecule's result can rank for the chip's line (`chipLine`).
- One reader reads a kind (`lib/calc/read.ts` `readOutput`): the molecule
  stands on the page as soon as it answers, with its geometries and what
  the calculation was. The readers chosen to read it as well read it
  alongside; what each finds - or that it could not read it - is put out by
  the output's SHA-256 (`lib/calc/readings.ts`) and joined to each molecule
  read from that output wherever it stands (`withReadings`, applied by the
  document's `amend`: learnt of the document, not done to it, so nothing
  to undo), a reader that could not read it said in the chip's card.
  `combine` puts findings together as they are joined: the geometries are
  the reader's, a reader whose atoms are not those is left out, and every
  reader's results are kept, each with the reader it came from: a result is
  known by its reader and its name with that reader (`resultKey`), and
  names are never matched across readers. Where two
  readers' results stand in one place, each reader's are under its name
  (`lib/calc/sources.ts`: `cardGroupsOf` for cards and the chip's details,
  `titled` for the menu's lists); the chip's line is the first's that
  ranked any. Where none is added, opening the file says which plugin to add.
- An opened file that is no structure file but a kind of output
  (`openedAs`, `processFileContent`) is read so, and its geometries come in
  as an XYZ file's frames do (`calcResult`), its last shown; what the
  calculation was, the readers that read it and its results are kept on
  the molecule (`calc`, saved in `.meno` and read back by `readCalc` as a
  plugin's are), so that they show as they were where no reader is
  added. A record with any one-value field not as Meno writes it (a charge
  that is not a whole number, a program that is no words) is refused whole
  and counted among those that could not be read, never read back without
  that field.
- Where results show (3c), as the look stays as it is: the molecule's -
  and the frame's shown - above the frames chip, as its text is pointed at,
  its line saying the ranked ones (`Frames3D`); an atom's, or a bond's, on a
  card beside it once it has been pointed at a moment (`PointedCard3D`,
  placed each frame by `Molecule3DView`; its title the element, its first
  rows the atom's numbers of each kind, utils/atomNumbers `atomCardHead`);
  and each list from the
  molecule's menu, under it (`CalcList3D`; the view's `lists3d`, by
  molecule, with the row chosen and the row pointed at). Opened with too
  little room below it, a list asks for room, and the view glides - zooming
  out, where it must - until the molecule and the list are both seen. A
  row pointed at outlines its atoms; one chosen shows its frame or moves the
  molecule. No colouring (the maintainer).
- Vibrations (3b) are a list whose rows move the molecule: one chosen, its
  atoms move in it each frame (`Molecule3DView`): what the motion added is taken
  off the atoms' places before the frame is placed and put on again after
  (`utils/vibration3d` `vibrationOffsets`), so frames, measurements and
  labels follow as for any motion; its swing eases in and out, and another
  chosen waits for the one moving to come to rest. The atom that moves most
  goes 0.3 Å, once every 1.2 s, whatever the frequency. No arrows and no
  spectrum (the maintainer). What the menu, the page and a film read is
  `utils/motions` `listsAt`: the calculation's lists, and the frame in
  sight's own vibrations, made a list once for what the frame holds, so that
  a redraw begins no motion anew. A step's key takes the displacements by a
  short sum (`motionsKey`), and an edit of the molecule passes them on
  uncopied: undo's states hold them once.
- A program's output is read by that program's own plugin, where it is
  added (PLUGINS.md, *Several plugins, one role*): ORCA's by the ORCA
  plugin, Gaussian's by the Gaussian plugin and xtb's by the xTB plugin
  (each its `reader.py`; FILE-IO.md) - each written from its program's
  manual and its own outputs - and a job's output and a file opened by
  hand alike.
- The cclib plugin (`meno-plugins/plugins/cclib/worker.py`) gives cclib's
  reading of many programs' outputs, as a reading of its own: chosen in
  Settings, *Files*, never the default where the program's own plugin is
  added. cclib is used as a library, its version pinned in its folder's
  `requirements.lock`, its manifest bringing every program cclib reads,
  each told by its own banner. It is an adapter, and no more
  (2026-10-31): the output is given to cclib as it
  is, and what cclib returns is mapped into Meno's form - the atoms, each
  geometry, each one's energy, what the calculation was, each atom's mass,
  and its results in the general form - with nothing read from the text
  besides, and nothing cclib returns changed but the vibrations: the
  translations and rotations an output lists among them, at a frequency
  of naught (under 1 cm-1), are left out and the rest numbered from one,
  as the ORCA and xTB plugins' readers do. Its tests
  (`meno-plugins/tests/test_reader_cclib.py`) run in the plugins' CI in its
  environment from its lock; those that read a sample output are skipped
  where it is not there. No program's output is committed; the app's side
  is tested with the plain data written by hand. An answer
  never holds a number that is not one (JSON has none).
- The PySCF reader (`meno-plugins/plugins/pyscf/worker.py`, in a pixi
  environment: PySCF from conda-forge, which has it for Windows) is a
  plugin of its own, sharing no code with another (the maintainer,
  2026-10-06). It reads a Molden file with PySCF's own reader
  (`pyscf.tools.molden.load`) and gives its molecule - its atoms and their
  places, as PySCF reads them - and its orbitals and densities. The format
  holds no charge or multiplicity, so it says neither. The orbitals are
  checked orthonormal in their basis, as PySCF reads them, before any
  surface is promised - where they are not, it says to open a Molden file
  the program wrote. It gives every orbital in Meno's general form (each
  its spin, energy in hartrees, occupation and symmetry; Meno names and
  lists them, `lib/calc/orbitals.ts`), each promising its surface, and a
  list of the densities, each promising its own (`orbital:<spin>:<index>`,
  `density:total`, `density:spin`); asked for, it works the values out
  from the file sent again on the grid Meno's request gives (`grid`,
  `lib/calc/grids.ts`), the basis functions' values a chunk of points at
  a time, and says whether each grid is an orbital or a density - the
  value it is drawn at first is Meno's. Its tests
  (`meno-plugins/tests/test_reader_pyscf.py`) run by hand in an environment made
  from its lock.
- A plugin's reader may give a drawing (docs/PLUGINS.md, *A reader that
  gives a drawing*): its kind is a `Kind` with `drawing` and no `output`,
  so nothing that handles a calculation's output meets it. `readDrawingFile`
  (`lib/calc/read.ts`) asks the reader and holds the answer to
  `drawingGiven`, and the pictures that came with it to `picturesGiven`,
  which puts those that are as said in the record; `drawingOfFile` (`utils/drawingFiles.ts`) reads the clean
  record as a pasted copy is read, and says what is not on the page as the
  file has it. Opening, dropping and pasting all go through it, and what
  it gives is put down by `pasteModel` - or, where a canvas starts with
  the file, by `openModel`, as a structure's file is (`openGiven`,
  `utils/readEach.ts`).
- Meno's own reading under the same contract (`MENO` in the catalog,
  `lib/calc/menoReads.ts`, the one list of what it reads so) is asked as a
  plugin's worker is - the same `Reader`: what it makes of a file, and a
  promise it gave - but runs in the app, in a web worker of its own
  (`lib/calc/builtin.ts`, `builtinWorker.ts`, which reads that list): always
  there, nothing downloaded. It reads every file Meno reads but its own
  workspace and record, which are Meno's core's (docs/FILE-IO.md, step 4):
  - MOL, SD, RXN, XYZ and PDB files (`lib/io/structures.ts`): what each holds -
    the drawing, laid out, a reaction's arrow and "+" signs, and the
    molecules in 3D with their frames and energies - as `structures` in its
    answer. The page checks it (`checkedStructures`) as it would a plugin's.
    What has places in 3D is read by `lib/io/structures3d.ts`, which can be
    imported without the layout engine, the SMILES reader and the drawing's
    readers: `readPdbStructures`, `readXyzStructures`, and `readCtRecords`,
    a MOL or SD file's records, those drawn flat only named (`flatAt`).
  - The cube (`lib/calc/cube.ts`), from the layout Gaussian's documentation
    gives: a cube's molecule, in ångströms, and its grids as a list, each a
    promise, shown as it comes (a list's `shown`, opened by `shownLists` as
    a file is opened).

  Its answers come back with their runs of numbers - frames, atoms'
  coordinates - in buffers handed over, not copied (`lib/calc/packed.ts`),
  as measured (docs/FILE-IO.md, *Response*). Where there is no worker - the
  tests - it answers in place, carried the same way. The worker has the
  label typefaces' ASCII tables only, not those the page reads from font
  files: an RXN file's reaction laid out round a label of other letters is
  spaced by a capital's box for them, a full-width one's an em wide.
- Promises (stage 3d): a row's motion or surface may be `{ "ask": key }`.
  Chosen, it is asked for of the reader that gave it (`lib/calc/asks.ts`
  `askFor`), the output's text and kind sent again - each opened output is
  kept for the session by its SHA-256, which the molecule keeps, with its
  name and kind, as its `source` -
  and kept once given; a promise whose output is not open says to open it
  again. A workspace saves the shown row's promise given, as what it came
  to (`calcShowing`, from `carriedOf`), and the open list - its row and its
  surface's value - with the molecule (`Carried3D.list`).
- Surfaces (stage 3d): a grid (`lib/calc/results.ts` `Grid`) is an origin,
  three axes and counts in ångströms, and its values as little-endian
  32-bit floats in base 64; `signed`, drawn at the value and at its
  negative. `Surface3D`, in its molecule, asks the surfaces' worker
  (`utils/surfaces.ts`, `surfaceWorker.ts`) for the surface at the value:
  marching cubes over axes that may lean (`utils/isosurface.ts`, three.js's
  tables), each point's normal down the values' slope; the grid sent once,
  its values as the text they came in, which the worker reads, so that the
  page's thread does not; the value as often as it changes, one at a time,
  the last value asked for winning. Placed about the shown frame's centre, as the atoms are; in
  the 3D style's two colours (`surfacePlus`, `surfaceMinus`; at first a
  muted blue and orange), seen through. It goes from one value, grid or
  colouring to the next by its shape (`utils/surfaceShape.ts`; LOOK.md,
  *Motion*), each frame a surface the worker works out for it
  (`utils/surfaceWay.ts`): the question says what was seen, what it is to be
  and how far it is gone, and the answer is as it is drawn - coloured, its
  triangles in order for the way it is looked along - so that the page's
  thread has only to hand it to the graphics card. Steps are asked for one at
  a time, at most two ahead of their frames; where one takes longer than a
  frame they are fewer. On the way a grid has at most 96 points a side or as
  many in all (`MOST_ON_THE_WAY`: more, and every second or third is taken);
  at rest it is whole. Grids of other boxes or points are mixed on the new
  one's points, over both boxes. Both phases
  are one mesh, each point coloured by its phase, its triangles drawn in
  one go from the farthest to the nearest as seen (`utils/backToFront.ts`,
  a counting sort by depth), put in order again only as the molecule turns:
  drawn as two meshes, the positive one was laid over the other wherever
  they crossed on the screen, whichever was in front. The atoms are drawn
  before it and keep their depth, so one inside a lobe shows through it.
  A picture (`render3d`) draws the surface a carried molecule shows - its
  open list's chosen row's, given (`utils/surfaceMesh.ts` `shownSurface`) -
  the same way, worked out at once and kept (`surfaces.ts` `surfaceNow`),
  and keeps room for where it reaches (`pictureSurface`).
  The value is
  set by a slider under the list (from 0.0001 to 0.5, by its logarithm),
  kept in `lists3d` as `iso`.

On the 2D canvas (`Workspace/chem/`), the marks - too many bonds
(`chem/marks`), R/S and E/Z where asked for (`chem/cipMarks`) - are Meno's
own reading of the drawing, laid over it as HTML by `ChemMarks2D`; no plugin
is asked. *Check structures* reads a drawing by the same rules
(`workflow/checkStructures`), many of them in a worker (`workflow/checkOff`).
`clean` lays each fragment out afresh and then over the drawing - turned,
turned over, and its chains turned over their single bonds, whichever
lies closest - keeping the drawn wedges when they still say the same
stereochemistry and otherwise giving RDKit's; the editor applies it as one
undo step.

A drawn structure made in 3D (`Workspace/chem/make3d.ts`, stage 2 of
docs/WORKSPACE.md): what its drawing leaves open is Meno's to say
(`chem/openStereo`, on Meno's candidates read from the structure's own
blocks - chem/menoIsomers, foundation part 13), and Meno counts its
stereoisomers (lib/chem/isomers `isomersOf`; with AND or OR groups, its
halves, `isomersOfGroups`) - or a plugin chosen in Settings to find them does,
alone (`stereoisomers`, each tried in 3D); `conformers` makes each stereoisomer asked for
(ETKDG, half the tries free of its rules for torsions, then MMFF94 or UFF,
on every core - a metal complex held as Meno
works it out, `lib/chem/metalHolds.ts`, sent as `holds`: its bonds
embedded at their covalent lengths and the metal typed for UFF, or, where
UFF has no type for it, a lighter metal of its group standing in, its
energies given as the model's and none as the molecule's; a ring bound
through all its atoms, written as a multi-centre bond by
`chem/etaBound.ts`, held over its metal; every conformer as made - which
are kept Meno's, `keptMade`, a salt's parts set side by side,
`chem/partsApart.ts`; every conformer kept in the order made, with every centre's CIP
label; of two enantiomers, the one whose identity with its configuration
comes first is made, and the other as its reflection, `chem/pageMirror`),
and the page keeps each once, lowest first,
laid over the first, equivalent atoms in the first's places
(`chem/pageConformers`, in a worker of its own: `chem/shownConformers`;
WORKSPACE.md, *The page's conformers*). Both take
`like`, a molecule in 3D made before from the
drawing - where it has the block's atoms - so that what the drawing leaves
open is made as it was (*Make again*). The molecule in 3D that comes of it
keeps which drawing atom each of its atoms is and what the drawing was (`drawnFrom`, `drawnAs`;
`utils/drawnLink`), so that hover is shared and a changed drawing is seen:
its atoms and bonds, and each configuration the drawing states as identity
reads it (what it keeps, where it keeps any) - so that (Z) made (E) by moving a methyl, or a centre's two
groups exchanged in place, is a changed drawing too, and a wedge moved to
another bond that states the same, as Clean-up moves one, is not; nor is
a plain hydrogen Clean-up draws on a centre to wedge it, which is the
structure's as identity folds it in. A wedge whose configuration is not
read (at no centre, leaving the structure) is kept as drawn. A configuration
that sets nothing (a wedge at an isopropyl's CH) states nothing, so a
structure that states none keys by its atoms and bonds alone, each bond's
order and no mark. The key is read again at every edit of the page - every
step of a drag or a turn - for each molecule in 3D made from a drawing and
each structure a set holds (its lasting id, `workflow/entries#memberRecord`);
whether a configuration sets anything is a writing of the whole structure,
so each answer is kept by the structure's content, as identities are, and a
structure moved or turned whole is answered at once.
`drawing_of` goes the other way: a molecule in 3D's heavy atoms in their
order, and among them the hydrogens a drawing keeps as atoms (H2's, a
proton's, a hydride's on a metal, the one on an imine's nitrogen that says
which side its groups are on), wedged as they are in 3D, its bonds' orders found where a file of
coordinates gave none - where it has its hydrogens, which the method
works from (docs/WORKSPACE.md, *Hydrogens and bond orders*) - for Meno's
engine to draw, each metal bound to the middle of a ring as the molecule is
(`centres`) and, where the ring's groups make its two faces unlike, on the
face it is on in 3D (`chem/facesDrawn` `facesInSpace`); it says whether it found them (`perceived`), which the
3D view takes too (`chem/bondOrders.ts`). The other way, of what
`conformers` gives of a drawing, those with the metal on the face drawn
are kept (`chem/facesMade`). A formula is drawn without it:
Meno reads the molecule itself (`lib/chem/drawingFrom3d`), and asks
`drawing_of` only of a plugin chosen for that, which then reads it alone
(`chem/make3d` `formulaOf`, `lib/roles/chosen`). Meno's reading takes a bond to the middle of a
ring as one to each of the ring's atoms, and either way the layout is given
the faces the molecule's places show: a drawing with a metal on the other
face is never taken. Which atom of the drawing each atom of the
molecule is, Meno's own reading says itself; else, and wherever a drawing
and a molecule stand side by side later, it is read from both
(`lib/chem/tiedAtoms`): the heavy
atoms in their order, element for element, and a hydrogen the drawing keeps
by the atoms it is bonded to. What the drawing shows of the molecule hangs on
it - the ring on the atom pointed at in the other view, the numbers of the
molecule's file, whether it is still its drawing, an allene's configuration -
so where the two do not agree the atom is tied to none. A molecule's
hydrogens are put on it by Meno itself (`lib/chem/hydrogensByShape`), and its
orders from a SMILES are Meno's own (`lib/chem/ordersFromSmiles`: the SMILES
read by `lib/chem/smiles`, laid on the molecule whole by
`lib/chem/wholeMatch`). The plugin's answers take as long as
they take (`CONFORMERS_MS`, fifteen minutes at most, as many conformers
being tried as the molecule needs, or the chemist asks - Meno works the
number out and sends it: `lib/chem/conformersSought`; Stop, while a 3D
structure is being made, stops the worker and lets the question go at
once). What the worker lays out
in 2D (`from_smiles`, `drawing_of`) it lays out by Meno's rule for which of
RDKit's two depictors runs (`lay_out_2d` in the worker): CoordGen, except
for a structure with a ring of 34 atoms or more, or 25 rings or more, which
RDKit's own depictor lays out. The rule is by how long CoordGen takes:
measured on 2026-11-01 (RDKit 2026.03.6, Apple M4), its time grows unevenly
past some 25 rings or a ring of some 30 atoms - 9.0 s for a chain of 35
para-linked benzene rings, 18.9 s for a ring of 37 carbons - where RDKit's
own took 0.01 s at most; the bounds are those set on 2026-10-11. A SMILES
whose CoordGen layout does not read back as the SMILES - (E)-cyclooctene's,
its double bond drawn cis - is laid out by RDKit's own depictor instead.
Meno lays both drawings out again with its own engine; only their
stereochemistry and scale come from these coordinates.

The venv lives under the local app data dir at `uv/<profile>/venv`; a stamp
file (`env-stamps/uv/<profile>.json`, outside `uv/`, where the page may not
write: *Files the chemist's own* below) stores the lock-file hash so setup
reruns only when the lock or Python version changes. A stamp a Meno before
this one kept in `uv/stamps/` (or `pixi/stamps/`) is read there and written
in its new place, nothing written in `uv/`, so an environment set up then is
not set up again (`lib/pyEnv` `readStamp`). uv runs with its Python downloads
(`uv/python`) and cache (`uv/cache`) under the local app data dir too, only
uv-managed Pythons, and no user uv configuration (`uv_command` in `lib.rs`):
nothing of Meno's environments lands in the user's own directories.

### Where Meno keeps what

Meno's folders are named `Meno` in the system's folders for applications'
data, local data and caches (`folders.rs`; tauri.conf.json's
`appDirectoriesOverride`, so that Tauri's `app_*_dir`, the webview's
`BaseDirectory`, the file scopes and the job runner all find the same ones):

| | Mac | Windows | Linux |
| --- | --- | --- | --- |
| data: settings, the log, the window's place | `~/Library/Application Support/Meno` | `%APPDATA%\Meno` | `$XDG_DATA_HOME/Meno` |
| local data: environments, tools, jobs, plugins' downloads | the data folder | `%LOCALAPPDATA%\Meno\data` | the data folder |
| caches: PDFs' pages, ligand data | `~/Library/Caches/Meno` | the local data folder | `$XDG_CACHE_HOME/Meno` |

A build given other folders - a release candidate built with a config of
its own beside tauri.conf.json, whose `appDirectoriesOverride` names folders
apart from the released Meno's - keeps everything in those: at a start,
before anything uses them, Meno takes the folders from the config it was
built with (`folders::built_with`), so its log, its settings and a job's
runner, which has no window to ask, find the same folders as Tauri's
`app_*_dir` and the window. Meno works a named folder out as Tauri does
where it begins with `$DATA`, `$LOCALDATA`, `$CONFIG`, `$CACHE` or `$HOME`,
or is absolute; a folder the config does not name is Tauri's own, under
the build's identifier. Two failures are told apart. A name the config
gets wrong - another of Tauri's variables, or a relative path, which Tauri
puts beside the app in a place that differs by system - Meno does not
guess: it does not start, a job's runner with it, rather than keep
anything in the released Meno's folders in their place. It says why on its
standard error, which a windowed build shows nobody, so the refusal is for
whoever builds such a config and starts it from a terminal or a runner. A
known variable this computer gives no folder for (no data folder; on a Mac
or Linux a relative `HOME`) is no fault of the config: Meno starts as it
did before, with no such folder - no log, and a job's runner that finds no
folder ends without running the job - and never the released Meno's
folders in its place. What a Meno
before 0.1.14 kept is still moved into the released Meno's folders, whose
it is.

The local app data dir (`local_data_dir` in `lib.rs`, `BaseDirectory.AppLocalData`
in the webview) holds what is large and of this computer alone: uv's and pixi's
environments, caches and Pythons, the tools (`tools.rs`), jobs and what plugins
download. On Windows it is in the local application data folder, not the
roaming `%APPDATA%` one, which a domain may copy to a server and back at each
sign-in and keep within a quota; the settings and the network log stay in the
roaming one. A Meno started from inside a packaged app - a terminal in it,
say - has folders it makes there kept by Windows in that app's own
(`...\Packages\<app>\LocalCache`), under the usual names: other settings and
plugins than those of a Meno started from the Start menu, and a set-up that
can fail at a link leading out of it. Meno makes a file in each of its two
folders as the page starts, asks the system where it truly lies, and takes it
away (`apart.rs`); where that is another app's, the page says so
(`ui/keptApart`). The app's identity is not asked: a program further down has
its folders kept so with none. The local data folder is a folder of its own in `%LOCALAPPDATA%\Meno`, where Meno is
installed for one user: the page may write in its local data folder (the file
scopes in `capabilities/main.json`), and never over Meno itself, its PDF
library or the plugins' scripts it runs. The installer writes only its own
files there, so an update leaves the folder as it is; the uninstaller takes
it away only when asked to delete Meno's data as well. On a Mac and on Linux
the data and local data folders are one.

**From before 0.1.14.** A Meno before 0.1.14 named its folders by its
identifier then, `com.kfchem.meno`. At a start, before anything uses them,
what is in those is moved into Meno's folders (`folders::move_old`), entry by
entry: renamed (the same volume), or copied and then taken away where it
cannot be renamed; never over a file already in Meno's folder - each entry is
renamed whole, so one there was moved already, and what is in the old folder
after the first move was written by an earlier Meno started since, whose
fresh settings must not replace the real ones (the old copy is dropped, and
the log says so; folders merge entry by entry, so an earlier Meno's new jobs
still come across); links moved as links. Cut short, it is done again from
where it stopped at the next start, and the old folder goes once it is
empty. What the move does goes in Meno's log. Not moved:

- the webview's data (`EBWebView`, Windows): caches, made again;
- the Python environments made (`uv/<name>/venv`, and pixi's `.pixi` and
  `activation.json`), which name the folder they were made in, and links in
  `uv/python` left pointing nowhere: each environment is set up again at its
  first use, from uv's and pixi's caches and Pythons, which move, so that
  little or nothing is downloaded - and nothing asked, as the settings with
  what was allowed move, and each plugin's record of being set up (its
  stamp) and its downloaded files stay;
- while a job of the old folder waits or runs: the environments, tools and
  jobs, as its program may be using them; they move at a start after it has
  ended (where meanwhile uv's or pixi's was made again in the new folder,
  that one is kept and the old one taken away);
- on a Mac and on Linux, of the old caches folder only Meno's own (`pdf`,
  `ccd`): the rest is the system's.

A Meno before 0.1.13 kept all of it in the roaming folder on Windows; nothing
of that is moved - plugins are set up again as they are next used - and what
was left there is taken away (`roaming.rs`), by name only: `uv`, `pixi` and
`tools` at each start while they are there, and a plugin's environment there
as the plugin is removed; `jobs` only where it holds no job. While a job there
still waits or runs, everything there is left, as its program may be using its
environment; jobs kept there are left with their files - said in Meno's log
at the start the rest is moved, or something is taken away, not again at every
start. The rest of that folder - the settings, the log, the window's place -
moves as above, and the folder goes once it is empty. What is left, and why,
goes in Meno's log.

### PDFs

A PDF on the page (docs/PDF.md) is read and drawn by PDFium, in a process of
its own (`src-tauri/src/pdf.rs`, `lib/pdf`).

- **Held by its SHA-256.** A PDF opened or dropped is written once to Meno's
  cache, `<app cache>/pdf/<sha256>.pdf` (`pdf_hold_path`, `pdf_hold_bytes`),
  and is known by that hash from then on: the document's `PdfItem` names
  it, a workspace's file keeps its bytes (`pdf_bytes`, `utils/workspace`),
  and a workspace's file opened writes them to the cache again
  (`holdPdfsOf`).
- **The reader** is Meno's own executable started as `Meno --pdf <cache>`,
  as a job's runner is (`run()` hands it to `pdf::pdf_mode` first). It binds
  PDFium's library - inside the app on a Mac, beside the program among the
  resources elsewhere (`scripts/fetch-pdfium.mjs` fetches it for the build)
  - opens a PDF from the cache when first asked about it, and answers a
  line of JSON at a time on its standard output: a frame of JSON, then
  bytes. Meno starts it when a PDF is first wanted and again if it has
  gone, so that a PDF that stops the reader stops that process alone.
- **Parts of pages drawn** (`pdf_render`) come back as PNGs - a page is
  mostly white, so a 512-pixel tile is a quarter of its pixels or less, and
  carrying bytes is what takes the time - and are taken apart off the main
  thread (`createImageBitmap`) as WebGL textures. `lib/pdf/reader` queues
  them, three at a time, nearest the middle of the view first, and drops
  those the view has moved on from.
- **On the page** (`components/Pdfs2D.tsx`, `lib/pdf/layout`): each PDF a
  stack at the size it is printed - a 14.4-point bond is a bond - or its
  pages spread, in rows or each in a place of its own kept from the PDF's
  (`placed`); a small picture of each page shown at once, tiles at the
  screen's resolution asked for once the view is still, each fading in.
  The pictures are the canvas's, shared by the stacks and the column
  (`components/pdfPictures.tsx`): a tile drawn for one is drawn for both.
- **In the column** (`components/PdfColumn.tsx`, `lib/pdf/column`): the
  column of texts lies over the canvas's right side (`TextColumn.tsx`, which
  says how much it covers: `cover`), and a PDF read there is drawn by the
  canvas under its header. While one is, the canvas is drawn in three goes:
  the page; the column's part, its own scene and camera, cut off where the
  column is (a scissor); and a page on its way between them. Where the
  column is read lives in its reader (`components/pdfColumnReader.ts`), one
  a canvas, which the column's HTML moves - the wheel, a pinch, the keys, a
  link - and the canvas eases and draws; it is kept with the PDF
  (`reading`) once it rests, by amending the document rather than editing
  it, so that it is no step to undo.
- **A text in the column** (`components/ColumnText.tsx`): drawn in the
  column's pass as a PDF's pages are, on a white sheet of its own, from the
  text's editor (`TextEditor/editor.ts`: its lines, what is selected, how
  far it is scrolled, what the IME composes), which its HTML half
  (`TextEditor/TextBody.tsx`) shares, kept for each workspace by the text's
  id (`TextEditor/columnText.ts`). Each line is a picture drawn by the
  system's type (`TextEditor/linePictures.ts`), only those in view,
  coloured by what the text is (`lib/text/colouring.ts`: Lezer's grammars
  for Python, JSON and XML; a plugin's grammar, made into a parser as it
  is first wanted, `lib/text/grammars.ts`, for a calculation's input or
  output), what does not read as its grammar says underlined. Typing
  goes through a field kept out of sight (`TextEditor/typingField.ts`): an
  EditContext on Windows, a textarea elsewhere; what it holds and how a
  change in it is read is `lib/text/field.ts`, an editor's keys
  `lib/text/keys.ts`, moving and selecting `lib/text/editing.ts`.
- **A Markdown text read formatted** (`components/MarkdownText.tsx`, docs/
  PDF.md, *Markdown*): read into blocks by `lib/text/markdown.ts` (Lezer's
  Markdown parser with GitHub's extensions), laid out in rows at the
  column's width by `TextEditor/markdownLayout.ts` - its words measured by
  the canvas in IBM Plex (`TextEditor/markdownType.ts`), its code coloured
  as a text is (`TextEditor/markdownCode.ts`) - and each row in view drawn
  as a picture (`TextEditor/markdownPictures.ts`). Its HTML half
  (`TextEditor/MarkdownBody.tsx`) and the canvas share its reader
  (`TextEditor/markdownReader.ts`: where it is read, what is selected).
  *Source* in the column's header shows it written, as any text
  (`TextEditor/columnText.ts`, `showsSource`). Its sheet on the page, and
  its way between the sheet and the column, draw the same layout in
  troika's type (`components/MarkdownRows.tsx`).
- **Texts' sheets on the page** (`components/TextSheets2D.tsx`,
  `utils/textSheets.ts`): a text with a place (`WorkspaceText.at`) lies on
  the page, its first lines in troika's signed-distance type (IBM Plex Mono,
  bundled). Selected with the rest (`selTexts`), moved with a dragged
  selection (`MarkPlaces.texts`); whether it is read in the column is the
  text's (`reading`), amended as a PDF's is. Read or closed, its lines go
  between its sheet - or an output's molecule - and the column
  (`textFlight`, drawn in the column's last pass by
  `components/TextFlight.tsx`, set at either end as `textFlightSetting.ts`
  says), handing over to the column's own lines once settled.
- **Words** (`pdf_text`, `lib/pdf/text`): each page's letters, read by
  PDFium when first wanted, each with its box in points from the page's
  top left and whether it is set bold. The place nearest the pointer, words, lines, the marks of a
  selection, the words to copy and a search are all worked out from them
  in the window. A selection (`pdfSel`) and a search (`pdfFind`,
  `components/pdfFind.ts`) are the view's, marked on the pages by
  `components/pdfMarks.ts`. Words carried out of a PDF
  (`components/wordsDrag.ts`) become words on the page that keep where
  they came from (`Caption.from`), set as wide and lying as their lines
  did (`blockOf`). As they are carried (`pdfWords`), the column's last
  pass draws them (`components/WordsFlight.tsx`): each word a text of its
  own, from the box it had on the page (`wordBoxesBetween`) to its place
  in the words as they will be set (`captionWords`).
- **Links** (`pdf_links`): each page's, read by PDFium when first wanted -
  where each lies, in points from the page's top left as it is drawn
  (`FPDF_PageToDevice`), and where it goes: a page and how far down it, or
  a web page's address.
- **Figures** (`pdf_objects`, `lib/pdf/figures`): what each page is made
  of - its words, paths, pictures, shadings and forms - each with its box,
  read by PDFium when the page's words are first wanted; the figures are
  worked out from them in the window (`figuresOf`) and kept a page at a
  time. A box on a page (`pdfBox`, the view's, as `pdfSel` is) is marked
  by `components/pdfMarks.ts`. Carried out (`components/boxDrag.ts`), it
  is drawn again by PDFium at the copy resolution (`boxPicture`) and
  becomes a picture that keeps where it came from (`PictureItem.from`); as
  it is carried (`pdfPicture`), the column's last pass draws it
  (`components/PictureFlight.tsx`), its shadow worked out in a shader.
- **Figures read as structures** (`pdf_figure`, `lib/figure`; docs/PDF.md,
  *Stage 5*): what a figure within a box is drawn with - its paths' steps,
  filled or stroked and how thick, and its letters with where their lines
  start and their sizes, read through forms under their matrices - read in
  the window as bonds and labels (`lib/figure/read.ts`) - letters drawn as
  outlines matched against the system's own letters, drawn once on a
  canvas (`lib/figure/glyphs.ts`, `utils/glyphShapes.ts`) - then as a
  structure in Meno's units (`lib/figure/structure.ts`), its labels read
  as typed ones are (`utils/figures.ts` `figureLabels`). Each atom keeps
  where it was drawn (`Atom.seen`), and what was unsure of a part keeps
  what the part was then (`unsure.as`), so that its mark goes once it is
  changed (`readMarks`, drawn by `ChemMarks2D`). The place an atom under
  the pointer was read from is ringed on the PDF's pages and on pictures
  cut out of it (`components/figureTie.ts`), and an atom whose place is
  under the pointer there is lit in the drawing (`figureLit`, drawn by
  `LinkedHover2D`).
- **Pictures read as structures** (docs/PDF.md, *A picture read*): a
  figure that is a picture, drawn by PDFium (`boxPicture`), or a picture
  on the page, sent to the plugin that fills the role *Structures read
  from pictures* (`read_picture`, `lib/roles/client.ts`), and its answer
  read as a figure read is (`lib/figure/picture.ts`) - the same structure,
  marks and tie, the tie in the picture's own pixels where it came from
  no PDF (`FigureSpot` without a page). The plugin's trained model is
  fetched by Meno as the plugin is set up (`plugfiles.rs`, its manifest's
  `downloads`), into its environment's folder, which its worker is given.

### Pictures

A picture on the page (docs/PDF.md, *A picture*, step 4a) is an image the
window decodes; nothing of it goes through Rust but the clipboard.

- **Held by its SHA-256** for the session (`lib/picture/held`): its bytes,
  what the document's `PictureItem` names, what a workspace's file keeps,
  and what a copy carries. `lib/picture/image` reads what it is, its size
  in pixels and its resolution from its headers, and the size it would be
  printed at; `utils/pictures` decodes it as the window shows it
  (`createImageBitmap`), and makes a PNG of a JPEG or of a Windows bitmap
  read off the clipboard (`lib/binary/dib` `rgbaOfDib`).
- **Drawn** by `components/Pictures2D.tsx`: a texture each, shared by
  SHA-256 and let go once nothing draws it (`components/pictureTextures`),
  on a plane turned and scaled as the picture is; under the drawing and
  over the PDFs, each one put there later a step over the one before in
  depth. Its frame and corner handles, and its hold's light
  (`components/HeldLight.tsx`, shared with the PDFs), are drawn in its own
  turned frame.
- **A film** (docs/RENDER.md) is a picture whose media is `video/mp4`, held
  as its bytes are (`lib/picture/held` `holdFilm`): drawn from a video
  element playing it, over and over and muted, its texture a
  `VideoTexture`, a frame of the canvas drawn for each of the film's
  (`requestVideoFrameCallback`) - none while it is paused. A film on a
  transparent background (`PictureItem.matte`, `forSlides`) is played the
  same way; its material (`components/matteMaterial.ts`) takes its alpha
  from the video's other half (`lib/picture/matte.ts`) and blends it
  premultiplied; its film with transparency is held and kept beside it,
  media `video/quicktime`, and is what Save film writes.

### Renders

A render (docs/RENDER.md) is the molecules in 3D asked for, written as a
glTF 2.0 scene (`lib/scene/gltf.ts`, its shapes `lib/scene/shapes.ts`;
built from the canvas's own geometry by
`ui/features/Workspace/render/renderScene.ts`), given to the plugin that
fills the role *Render* and run as a job (`render/renders.ts`: prepared by
the plugin, the scene put into the job's folder, looked at each second,
its `progress` lines read, and what it made read from the job's folder and
put on the page with `putPicture`). The card asking for one is
`render/RenderCard.tsx` (Meno's own choices in `render/renderOptions.ts`),
the frames standing where renders will put what they make
`render/Renders2D.tsx`, and Save picture or film `render/savePicture.ts`.
Renders are kept for each workspace's store, not in its document, so its
tab closing stops them (`App.tsx`'s `closeTab`, through `letGoOf`:
`stopRenders` on the store `madeStoreOf` finds) - their jobs stopped, the
wait between looks cut short, nothing put on the page; the last tab's
closing quits Meno once they have been asked to stop.
- **Selected** with the rest (`selPictures`): a box or a lasso takes those
  whose middle it holds (`molecules3dIn`), a dragged selection carries
  them (`utils/dragSelection`, `MarkPlaces.pictures`), and the selection's
  handle turns them about its middle with it (`Selection2D`).

### Tauri commands

| Command | Called from | Purpose |
| --- | --- | --- |
| `log_page` | `lib/log.ts` | A line of the page's errors or warnings into Meno's log (`logfile.rs`), cut at 4000 bytes. |
| `log_spot` | `ui/features/SettingsPanel/LogSettings.tsx` | Where the log is, for Settings, *General*, to show: the log itself, else its folder, made first (`logfile.rs`). |
| `edit_menu_state` | `lib/doc/editMenu.ts` | macOS: which of Undo and Redo can do anything, and the step each would take, for the Edit menu (`editmenu.rs`). |
| `close_menu_state` | `lib/doc/editMenu.ts` | macOS: how many tabs the window has, so that the menu's item with the key says what it closes (`editmenu.rs`). |
| `unsaved_state` | `lib/doc/unsavedWork.ts` | Whether any tab has unsaved work, or a file is being written, told as it changes, for the asking as Meno is quit (`quitask.rs`). |
| `py_env_python_path_uv` | `lib/platform/app/plugins.ts` | Resolve the venv's Python path under app data. |
| `py_env_setup_uv` | `lib/platform/app/plugins.ts` | Create the venv and install the lock file with `uv`. |
| `py_env_setup_uv_here` | `lib/platform/app/plugins.ts` | Create the venv of a plugin whose lock names no package out of the `uv` and the Python already in the data folder, `uv` told to use no network; says whether it did, and touches nothing where either is missing. |
| `py_env_setup_pixi` | `lib/platform/app/plugins.ts` | Make a plugin's environment with pixi from its `pixi.toml` and `pixi.lock` - pixi itself first, where it is not here - and keep what activation sets (`pixienv.rs`). |
| `py_env_setup_stop` | `lib/platform/app/plugins.ts` | The set-up under way for a purpose ended: its download let go of, uv or pixi ended with what it started (`setupstop.rs`). |
| `py_env_remove` | `lib/platform/app/plugins.ts` | A plugin's environment and its record of being set up taken away as it is removed in Settings, *Plugins* - and, with the last pixi made, pixi's cache and home. |
| `plugin_files` | `lib/platform/app/plugins.ts` | A plugin's files besides its environment (its manifest's `downloads`): where they stand, and - asked to - fetched under its setting-up purpose, checked by their SHA-256, kept in `files` beside its environment (`plugfiles.rs`; `plugin-files:progress` as they come). |
| `catalogue_get` | `lib/platform/app/plugins.ts` | The catalogue of the plugins online: fetched and checked (`fetch`), or the one kept; the one kept, saying why, where a fetch fails (`catalogue.rs`). |
| `plugin_stage`, `plugin_commit`, `plugin_discard` | `lib/platform/app/plugins.ts` | A plugin's files from the catalogue: fetched, checked and unpacked into a stage; taken into use as its version, `current` naming it; or thrown away (`catalogue.rs`). |
| `plugin_files_remove` | - | A plugin's files taken away: `current` first, then its folder (`catalogue.rs`). |
| `plugins_installed` | `lib/platform/app/plugins.ts` | The plugins in place, each with its manifest and its grammars (`installed.rs`). |
| `plugins_set_up_before` | `lib/platform/app/plugins.ts` | The plugins whose environments an earlier Meno, which carried its plugins, had set up here, by id (`installed.rs`). |
| `plugin_jobs_running` | - | Whether a job of a plugin waits or runs in any of the jobs' folders: asked before a version no longer in use is taken away. |
| `ext_spawn_sidecar` | `lib/platform/app/plugins.ts` | Spawn a process with piped stdio; returns an id. |
| `ext_stdin` | `lib/platform/app/plugins.ts` | Write to a sidecar's stdin: to a model plugin's worker, whole lines alone, each a JSON object and none a converse (`model.rs`). |
| `ext_kill` | `lib/platform/app/plugins.ts` | Kill a sidecar and emit `ext:exit`; `takenBack`: because the person took back what it was on. |
| `ext_converse` | `lib/platform/app/plugins.ts` | A converse request to a model plugin's worker, the person's key added from the keychain; the one way such a request reaches it (`model.rs`). |
| `model_key_set`, `model_key_forget`, `model_key_held` | `lib/platform/app/plugins.ts` | A model plugin's key kept in the system's keychain, forgotten, or whether one is kept - never read back (`model.rs`). |
| `entrance_command` | `lib/platform/app/entrance.ts` | The bridge of a plugin that fills the outside entrance, copied the person's alone to `<local data>/entrance/<plugin>/bridge.py`, the tools given written beside it as `tools.json`; and where Meno listens - the folder, or on Windows the pipe's name - given, nothing made there (`entrance.rs`; CONVERSATIONS.md, *The outside entrance, as built*). |
| `entrance_code` | `lib/platform/app/entrance.ts` | A code for one conversation of the asking window's, its scope `frame` or `page`: its signs, shown as `K7Q2-M9XD`, and its end (ms); refused, said why, where no plugin in place fills the role, where the conversation holds a pair, or where another Meno is taking sessions. |
| `entrance_cancel`, `entrance_end` | `lib/platform/app/entrance.ts` | A conversation's live code taken away; its pair ended by the person. |
| `entrance_scope` | `lib/platform/app/entrance.ts` | What a conversation reaches, `frame` or `page`, changed by the person while its code waits or its pair holds: the code and the pair go on, saying it from then on; nothing is told. |
| `entrance_answer` | `lib/platform/app/entrance.ts` | The page's answer to a pair's call, `{n, ok, text, picture?}`, written to that pair's connection; dropped where the pair is gone or the call never asked. |
| `entrance_reset` | `lib/platform/app/entrance.ts` | The asking window's codes and pairs ended, as its page loads (the backend does so too as any page starts loading, and as a window closes). |
| `pdf_hold_path`, `pdf_hold_bytes` | `lib/platform/app/pdf.ts` | A PDF held in Meno's cache by its SHA-256; its pages' sizes (`pdf.rs`). |
| `pdf_bytes` | `lib/platform/app/pdf.ts` | A PDF held, as its bytes, for a workspace's file. |
| `pdf_unlock` | `lib/platform/app/pdf.ts` | A PDF locked with a password opened with the one given, which is kept in memory alone, as long as Meno runs. |
| `pdf_make` | `lib/platform/app/pdf.ts` | A new PDF made from pages of PDFs held - which, in what order, how turned, how numbered - and held as one opened is (`pdfmake.rs`). |
| `pdf_printing` | `lib/platform/app/pdf.ts` | What the PDF's author allows of printing it: `full`, `low` or `no`. |
| `pdf_print_window` | `lib/platform/app/pdf.ts` | The system's own print dialog, over the pages the reader laid out for the printer. |
| `pdf_render` | `lib/platform/app/pdf.ts` | A part of a page drawn by PDFium, as a PNG. |
| `pdf_links` | `lib/platform/app/pdf.ts` | A page's links: where each lies, and where it goes. |
| `pdf_text` | `lib/platform/app/pdf.ts` | A page's letters, each with its box and whether it is set bold. |
| `pdf_objects` | `lib/platform/app/pdf.ts` | What a page is made of - words, paths, pictures, shadings, forms - each with its box. |
| `pdf_figure` | `lib/platform/app/pdf.ts` | What a figure within a box is drawn with: its paths' steps, its letters, its pictures' boxes. |
| `pdf_figure_raw` | `lib/platform/app/pdf.ts` | The same as `pdf_figure`, as its JSON in bytes: a worker unpacks it (`structuresRead`), so that megabytes of paths are never parsed on the drawing's thread. |
| `kept_apart` | `lib/defaultApps.ts` | Whether what this Meno writes in its folders is kept in another app's, which it was started from (Windows; `apart.rs`). |
| `defaults_state` | `lib/defaultApps.ts` | Which formats Meno can be made the default app for here, and what opens each now (`defaults.rs`). |
| `defaults_use` | `lib/defaultApps.ts` | macOS: Meno, or the app it replaced, made the default for a format. |
| `defaults_offer` | `lib/defaultApps.ts` | Windows: Meno offered for a format in Default apps, and its page there opened. |
| `defaults_open_settings` | `lib/defaultApps.ts` | Windows: Meno's page in Default apps opened. |
| `defaults_withdraw` | `lib/defaultApps.ts` | Windows: Meno no longer offered for a format. |
| `write_document` | `lib/platform/app/documents.ts` | A document the chemist chose where to put - saved, exported, a picture, a PDF - written whole or not at all: beside it first, then put in its place, the file there left as it was where anything fails, and what it had besides its bytes kept; with `keep-old`, the file there kept beside it first as `<name>.bak`; only where the fs plugin's scope lets the page write (`savefile.rs`; docs/FILE-IO.md, *Save and Export*). |
| `true_path_of` | `lib/platform/app/documents.ts` | The one true path of a file picked in a dialog, or saved (`truepath.rs`). |
| `file_now` | `lib/platform/app/documents.ts` | A file's size and when it was written, as it is now; none where it is not there, or is none the page could have read (`keptjobs.rs`). |
| `page_saving` | `lib/platform/app/documents.ts` | A workspace file's save begun, by its name: the token its write is sent with (`pagestop.rs`). |
| `page_saved` | `lib/platform/app/documents.ts` | That save ended, as the page saw it. |
| `page_files` | `lib/platform/app/documents.ts` | The workspace files the page's tabs hold, kept to be opened again if the page stops: of those given, the ones it may read. |
| `page_hold_opens` | `lib/platform/app/documents.ts` | Of the files the page is to open, those it opens now: one still being saved as the page stopped is opened once that has ended. |
| `page_came_back` | `lib/platform/app/documents.ts` | What a page started again after it stopped is told at once: once, and nothing at any other start. |
| `page_came_back_later` | `lib/platform/app/documents.ts` | What it is told once a save under way as it stopped has ended (`page-came-back` as one has), one at a time. |
| `write_app_file` | `lib/io/writeDocument.ts` | One of Meno's own files - its settings, its environments' notes - written whole or not at all, as a document is; only a path inside Meno's data folder or its local one, and in none of the folders whose contents Meno or a plugin runs (`savefile.rs`; `folders.rs` `RUN`). |
| `leave_at_once` | `lib/doc/unsavedWork.ts` | `yes`: *Leave at once* pressed as Meno closes: the documents still being written are given up as it goes, not waited for; else that was called off (`underway.rs`; docs/FILE-IO.md, *Not closed on a file being written*). |
| `opened_kept` | `lib/platform/app/jobs.ts` | A copy of a workspace file that keeps steps' job files, made for the session as it is opened, so that the page need not hold the file (`openedcopy.rs`; docs/FILE-IO.md, *A step's jobs*). |
| `font_families` | `lib/platform/app/typefaces.ts` | Every typeface installed (fontdb), for the label typeface picker. |
| `font_file` | `lib/platform/app/typefaces.ts` | One family's regular face - or its own bold, italic or bold italic, refused where it has none - as a font file of its own: out of its collection, its character map made plain (`fonts.rs`). |
| `label_fonts_installed` | `ui/features/SettingsPanel/PictureSettings.tsx` | Whether Meno's label fonts are installed for Office, for Settings, *Copied pictures* (`labelfonts.rs`). |
| `clipboard_write`, `clipboard_read`, `clipboard_takes` | `lib/platform/app/clipboard.ts` | The system clipboard, for structures: what a copy puts on it, in place of what was there; the first of the kinds asked for that it holds; the kinds a copy may put on it on this platform (`clipboard.rs`). HTML, beside the text of a table: `public.html` on a Mac, "HTML Format" on Windows, its header of byte offsets written and read by `to_html_format` and `from_html_format`; a header that says what cannot be, more than 4,000,000 bytes, and a writing not known are as no HTML. |
| `clipboard_file_names`, `clipboard_file` | `lib/platform/app/clipboard.ts` | The files copied in the Finder or Explorer: their names, in order, and one's bytes by its place - the page names no path. |
| `open_workspaces_from` | `lib/platform/app/drops.ts` | The workspace files the clipboard holds, or that were just dropped (`board`), opened by their paths as one opened from the system is - saved back to where they lie - and how many there were (`clipboard.rs`, `opened.rs`; none of a drop on Windows, whose files are read from their bytes). |
| `drag_read` | `lib/platform/app/drops.ts` | The first of the kinds asked for in what was just dropped - a picture or an object dragged out of Word or PowerPoint - read as the clipboard is: on a Mac the drag pasteboard, on Windows what Meno's window over the page read (`drop.rs`). |
| `drop_catch`, `drop_release`, `drop_takes` | `lib/platform/app/drops.ts` | Windows: a drag from another program, not of files, over a part of the page that takes such drags, taken from the webview by a window of Meno's laid over it (`native-drag` tells the page where it is); that window taken away once the page can read the drag; whether the page takes it where it now is. `drop_catch` says whether this platform does so - a Mac's page reads drags as they are. |
| `ole_started_for_office`, `ole_in_use` | `lib/platform/app/office.ts` | Windows: whether Windows started this Meno for Office, and whether Office still holds any of its structures (`ole.rs`); elsewhere, no. |
| `ole_take_pending`, `ole_update`, `ole_close` | `lib/platform/app/office.ts` | Windows: the structures Office has asked to have opened since the page last looked; one drawn afresh, given back to its document; one done with, its tab closed. |
| `net_state` | `lib/platform/app/network.ts` | Offline or not, what is allowed, tasks under way, recent connections. |
| `net_set_offline`, `net_grant`, `net_revoke` | `lib/platform/app/network.ts` | Offline mode; a purpose's leave to use the network, given or withdrawn. |
| `net_note_blocked` | `lib/platform/app/network.ts` | Records a connection the window was kept from making. |
| `ccd_components` | `lib/platform/app/network.ts` | Chemical components by id: those kept, and - asked to - the rest fetched from the wwPDB under the purpose `ccd` and kept, else listed as missing (`ccd.rs`). |
| `present_window` | `lib/platform/app/window.ts` | The window made to cover its screen for a talk, or back; whether that changed it, how far down from the top a slide keeps clear of, and whether the presenter has a view on another screen (`present.rs`). |
| `present_swap` | `lib/platform/app/window.ts` | The talk's window and the presenter's view each put on the other's screen, and so again the next time these screens are there (`present.rs`, `screens.rs`). |
| `opened_files` | `lib/openedFiles.ts` | The workspace files opened from outside Meno that the page has not taken yet, taken (`opened.rs`; `opened-files` as one comes). |
| `update_state`, `update_check`, `update_restart_check`, `update_restart` | `lib/update.ts` | Where keeping Meno up to date is; a look (and download) through the proxy; whether a restart into the update downloaded may be asked for (not while jobs wait or run that installing would stop); that restart, once the window is left for good - Meno quits, the update installed as it does, and is started again. |
| `window_seen` | `lib/platform/app/window.ts` | Whether the main window can be seen now - not where its own state says it is minimised or hidden (`windowseen.rs`; `window:seen` as it changes): the page's running marks ask no frames while it cannot. |
| `job_start` | `lib/platform/app/jobs.ts` | A job's folder made, its input written, its runner started; returns its id. |
| `program_where` | `lib/platform/app/plugins.ts` | Where a plugin's program installed separately is, as a job would take it - where the chemist located it (that alone, `exact`, for one just picked), where the system finds programs, or where it is usually installed - with its version and, where it is too old for Meno, why; none, where it is found nowhere. |
| `program_stamp` | `lib/platform/app/jobs.ts` | A program's true path, its size and when it was written, as one text: another one where the program has changed. |
| `worker_awake` | `lib/platform/app/plugins.ts` | The computer held awake while a plugin's worker is at work, or let go. |
| `job_state`, `jobs_list` | `lib/platform/app/jobs.ts` | A job's record, or every job's - *gone* where its runner went without saying how it ended. |
| `job_log`, `job_files`, `job_read`, `job_folder` | `lib/platform/app/jobs.ts` | A job's log from a byte on; the files in its folder, one read; where they are. |
| `jobs_stop`, `job_remove`, `jobs_clear_finished` | `lib/platform/app/jobs.ts` | Jobs asked to stop, together; a finished job's folder taken away, or every finished one's. |
| `job_stop_alone` | `lib/platform/app/jobs.ts` | One job of a step stopped alone, the step going on without it. |
| `job_digest` | `lib/platform/app/jobs.ts` | What a job gave, as one digest, its files read through the hash and never held whole. |
| `job_trim`, `jobs_finished_bytes` | `lib/platform/app/jobs.ts` | What a finished job made taken out of its folder, its log and input kept; the bytes every finished job's folder holds. |
| `computer_resources` | `lib/platform/app/jobs.ts` | This computer's cores and memory, for Settings to say what jobs may use of them. |
| `jobs_limits` | `lib/platform/app/jobs.ts` | What this computer's jobs may use at once, as Settings says; those waiting take it up as it is set. |
| `jobs_folder` | `lib/platform/app/jobs.ts` | The working folder jobs are made in, whether it is Meno's own, and whether it is missing. |
| `jobs_folder_choose` | `lib/platform/app/jobs.ts` | That folder chosen, or Meno's own again; only while no job waits or runs. |
| `job_kept` | `lib/platform/app/jobs.ts` | A job's files a workspace may keep, and those that could not be read; none where its folder is not on this computer (`keptjobs.rs`). |
| `job_files_where` | `lib/platform/app/jobs.ts` | Where Meno finds the job files a save keeps whose job's folder the page did not find, so that the page sends only those found nowhere. |
| `kept_files_where` | `lib/platform/app/jobs.ts` | The same of a workspace's own files a save keeps, and whether the file last saved to may hold something of those found nowhere. |
| `job_file_staged` | `lib/platform/app/jobs.ts` | One file sent for a save, with its SHA-256, set down until the save is written. |
| `job_files_unstaged` | `lib/platform/app/jobs.ts` | The files set down for a save that was not written, taken away. |
| `job_write_back` | `lib/platform/app/jobs.ts` | A file a workspace kept of a job written out again, in Meno's local data folder, where the job's own folder is not on this computer. |
| `job_clear_saved` | `lib/platform/app/jobs.ts` | After a save, the folders of the finished jobs it holds whole - read back and checked - moved to the system's Trash. |

Events: `uv:log`, `uv:err` (plain strings); `ext:stdout`, `ext:stderr`,
`ext:exit` (JSON strings `{ id, line? }`). `ext:exit` is emitted exactly once
per sidecar, whether it exits by itself or through `ext_kill`. `net:task` and
`net:connection` carry the network's record (see below); `update:state`, where
keeping Meno up to date is; `plugin-files:progress` (`{ plugin, done, total }`,
in bytes), how far a plugin's files have come as they download; `opened-files`
(no payload), that a workspace file was opened from outside Meno - the page
takes it with `opened_files`; `window:seen` (true or false, to the main window), whether
the main window can be seen as its own state says, at each change. To the window a code was asked from, of the outside entrance (`entrance.rs`): `entrance:joined` (`{ pair, workspace, conversation, scope, client, folder, code, at }`), `entrance:call` (`{ pair, workspace, conversation, n, tool, args }`), `entrance:ended` (`{ pair, workspace, conversation, why }`) and `entrance:code_ended` (`{ workspace, conversation, why }`) - never a pair's key, not even in a call's `args`; all sent from one thread, in the order the backend made the changes they say. On Windows only: `native-drag` (`{ phase, x, y }`,
to the main window: `enter`, `over`, `leave`, `drop` or `gone`, and where the
drag is, in the page's coordinates); `ole-open` and `ole-close` (a structure's
id), as Office opens one of Meno's structures or closes it; `ole-idle` (no
payload), once Office has let go of the last of them in a Meno it started.
Between the pages of a talk's two windows, not from the backend: `talk:told`
(to the presenter's view) and `talk:asked` (from it), in the forms of
`ui/presenter/talk.ts`.

The tools that make the environments - uv, and pixi for those that need
conda-forge - are not bundled (docs/WORKSPACE.md, stage 3d): `tools.rs`
pins each one's version and its archive's SHA-256 for every computer Meno is
built for, and fetches it the first time an environment needs it - through
that environment's network task, under its consent - checks the archive
against the hash, and keeps the program in `<data>/tools/<tool>/<version>/`,
taking away a version no longer pinned. uv comes from Astral's host
(releases.astral.sh), as the Pythons it installs do; pixi from its releases
on GitHub. A new pin is a change to `tools.rs`, its hashes the release's
own, checked against the archives (`cargo test -- --ignored` fetches and
runs both for the computer it runs on).

An environment pixi makes (`pixienv.rs`, `py_env_setup_pixi`) comes from the
manifest and the lock in a plugin's folder, `meno-plugins/plugins/<id>/pixi.toml`
and `pixi.lock` - every package for every platform pinned by its SHA-256 -
copied into `<data>/pixi/plugin-<id>/`, where `pixi install --frozen` makes it
(`.pixi/envs/default`). pixi keeps its cache and home under `<data>/pixi/`
and reads no configuration of the user's (`PIXI_NO_CONFIG`). A conda
environment expects to be activated - on Windows its libraries are found
only on the PATH activation sets - so what activation sets is asked of
pixi once, as the environment is made (`shell-hook --json`, a mark put
before the PATH), and kept beside it (`activation.json`): a worker
started in it (`ext_spawn_sidecar`, which takes an interpreter of
`<data>/uv` or `<data>/pixi`) is given the variables, and the folders before
its PATH. The consent says what the lock downloads on the computer - its
packages, and their size (`lib/pixiLock.ts`) - and from where: pixi, the
first time, from GitHub; conda-forge (conda.anaconda.org); PyPI.

Every consent to set a plugin up names every host the set-up contacts
(`lib/plugins/setUpSources.ts`): the tool's own (releases.astral.sh for uv
and the Pythons it installs; github.com for pixi), the index or channel
its lock takes packages from, each package its lock fixes to a URL of its
own, and each file besides that it downloads. Each host is named with
where it hands a fetch on: a repository's archive on github.com goes on to
codeload.github.com, a release's file to
release-assets.githubusercontent.com, and a file on huggingface.co to
Hugging Face's content delivery network (hosts under hf.co). A test reads
every plugin's lock and downloads and checks that the consent names each
host they fetch from. Each line is made together with the hosts it names
(`SetUpReach`), and those go with the set-up (`py_env_setup_uv`,
`py_env_setup_pixi`) and with the fetch of its files (`plugin_files`): the
proxy lets each reach those alone (net.rs). Another test reads the hosts
back from every consent's words and checks they are the ones its task is
kept to, both ways. The proxy carries a connection both ways until both have
ended, and ends it where nothing came either way for two minutes (`carry`):
a download's client says nothing for minutes while the file comes to it,
and until 0.1.18 that way alone was ended after two minutes of its own
silence, the host told the client was done - every download longer than
that cut short. The record says how each connection ended ("the server
closed it", "the connection to the client broke", "nothing came either way
for 120 s"), and a task that failed, why. A reader
plugin says it is made so by `environment: "pixi"` in its manifest; its record of being set up is
`env-stamps/pixi/<profile>.json`, and taking it away removes `pixi/<profile>` -
and, with the last environment pixi made, its cache and home, which nothing
else uses (pixi itself stays, in `tools/`).

### The plugins online

The catalogue of the plugins online (PLUGINS.md, *Plugins online*) and a
plugin's files got from it are the backend's to fetch and check, before the
page reads anything of them (`catalogue.rs`):

- **The catalogue** is fetched with its signature from the newest release of
  the plugins' repository, under the purpose `plugin-catalogue`, its task
  kept to github.com and the two hosts its releases send files from
  (`HOSTS`); the proxy follows it to those alone. It is checked against
  Meno's own public keys (minisign, `minisign-verify`) - the one in use and
  the next, so that a key is changed by a Meno that carries both first -
  before it is parsed at all. Then its form, and when it was issued against
  the one kept: an earlier one is refused, and one of the same second only
  taken where it is that very list, so that an older list replayed never
  undoes a plugin taken off it. None but a list checked is kept:
  `catalogue-2.json`, its `.minisig` and `catalogue-2-state.json` (when it
  was issued, its SHA-256, and when it was fetched), each written whole. The
  one kept is checked again each time it is read. This Meno fetches
  `catalogue-2.json`, the whole list; an earlier Meno fetched
  `catalogue.json`, the plugins every Meno in use reads whole (PLUGINS.md,
  *Plugins online*). Until this Meno's is first fetched, the one an earlier
  Meno kept is shown, and holds a fetched one to when it was issued, and
  that alone: the two of one release are issued the same second, as
  different files, and an older list, signed, served in this Meno's place
  is still refused. Until a key is carried, no list is
  taken. Only minisign's own signatures, made over the list's hash, are
  taken - never its older form, made over the list itself.
- **A plugin's files** (`plugin_stage`) are found by their id and version in
  the catalogue kept - checked again, never as the page gives them - and
  fetched under the same purpose: on https, at those hosts exactly, no
  more than the entry's size nor than 512 MB. Their size and SHA-256 must be
  the entry's; then they are unpacked into `.staging/<stage>`, and their
  manifest's SHA-256 must be the entry's too. Anything not so refuses the
  whole, and what was unpacked is taken away, all before it answers. The
  entry the stage was got for is written beside it (`<stage>.for`) before
  anything is unpacked, and kept until it is in place. A stage left by a
  Meno stopped mid-way is no plugin; as a plugin is next got,
  each stage a day old or more, or with no entry beside it, is taken away.
- **The archive** is the plugin's folder as a `.tar.gz`: its contents at the
  top - `manifest.json` there - with no folder around them. Regular files
  and folders alone: a link, a path that is absolute or goes up, a name
  with a colon in it, a file named twice, more than 10,000 files or more
  than 1 GB unpacked refuses it. A backslash is read as the system reads
  it: on Windows it parts a path, so `..\x` is refused as going up, and
  `a\b` is unpacked as `a/b`; elsewhere it is in a name, which is refused.
- **Taken into use** (`plugin_commit`): the stage becomes
  `<id>/<version>` by its manifest's id and version - which must be those
  of the entry it was got for, or it is thrown away - and `<id>/current`,
  written whole, names it. A version once in place is never changed: got
  again, the stage is thrown away and `current` names the one there. An
  older version is left where it is; core takes it away as Meno starts,
  where no job of it waits or runs.
- **Taken away** (`plugin_files_remove`): `current` first, so that a folder
  left half taken away is no plugin in use, then its folder. The page asks
  the person, and stops the plugin's jobs, before it asks for this, as it
  does before a plugin is removed. While Meno still carries plugins, one it
  carries is put back as it next starts.

What is in the plugins' folder (`<local app data>/plugins`), and whose:
`<id>/<version>/` and `<id>/current` are core's to read as the plugins in
use; `.staging/` and the catalogue's files are `catalogue.rs`'s alone.

### What the backend accepts

The webview is not trusted with process execution, so `lib.rs` validates every
path it is given:

- `py_env_*`: the webview names no tool - uv is the one `tools.rs` pins;
  `lockPath` must be a plugin's own lock in the folder of its version in use,
  `plugins/<id>/<version>/` in the local app data (installed.rs): uv's `requirements.lock`, made in exactly
  `<local app data>/uv/plugin-<id>/venv` (`venvHome`), or pixi's `pixi.lock`, made in
  `<local app data>/pixi/plugin-<id>` - Meno has no Python environment of its own
  (2026-10-13: the console's and the workflows' locks are gone); relative paths may not contain `..`, `.` or absolute/drive
  prefixes; `pythonVersion` must look like `3.12` or `3.12.4`; `purpose` must
  be `python-env:<name>` - never a purpose that needs no asking.
- Every Python Meno starts - a sidecar, or a job's program - reads and writes UTF-8
  (`python_in_utf8`: `PYTHONUTF8=1`, `PYTHONIOENCODING=utf-8`), whatever the
  system's code page, so that a request naming a file in Japanese reaches a worker
  whole, and comes back so, on a Windows in any language. What a sidecar or a setup says is read a line at a time,
  a line not UTF-8 read as near as it can be (`each_line`) - never taken for its end.
- `ext_spawn_sidecar`: `entry` must be an absolute `python`/`python3`/`python.exe`
  inside `<local app data>/uv/` or `<local app data>/pixi/`; `args` may start with `-u` / `-B`, followed by an
  absolute `.py` script that is a plugin's `worker.py` in `<local app data>/plugins/<id>/<version>/`, of its
  version in use, in that
  plugin's own environment (`SIDECAR_SCRIPTS`); later arguments go to the script unchanged.
- A worker is pointed at the proxy with no task, so what it reaches for is
  refused and on the record. Every purpose waits on the user's yes: the
  Python Console, whose worker ran the user's own code as a `python-code`
  task that needed no asking, was removed from the UI on 2026-10-10, and its
  worker and that purpose on 2026-10-13.
- `job_start`: the webview names a plugin and a program, not a path. The
  program must be one the plugin's manifest names (`steps[].programs`),
  never a shell or an interpreter that takes code in its arguments, found
  in that plugin's environment - the folders its activation puts on the
  PATH (pixi), or its venv's `bin`/`Scripts` (uv) - or, one installed
  separately that its manifest declares (`installed`: ORCA, Gaussian),
  where `installed_program` finds it, or Meno's own copy of a program the
  plugin fetched (`downloads[].provides`: Blender; PLUGINS.md, *A program
  Meno fetches*); and, where it is Python, with the rules of
  `ext_spawn_sidecar`, a script in the plugin's folder. Its input files must lie inside its folder. A program
  installed separately, and each program beside it, is given as arguments
  only the files written for its job (or one by its name without its
  extension, as orca_2aim takes `input`), those its plugin reads back of
  the job once it is done (its `reads`, by name exactly: Gaussian 16W takes
  the output it writes by name, `input.log`), each inside its work folder,
  options (`-nt`) and numbers (`names_only_written`; the runner reads the
  files read back from the job's kept roles). It is given its
  environment's activation, and is pointed at the proxy with no task, as
  a worker is. A job's id must be one of Meno's (a UUID) whose folder holds
  a `job.json`; a file read from it must lie inside it, reached by no
  link, and be no larger than 256 MB (one larger fails its step, saying
  its size); the file its program reads as its input (Gaussian's) is
  opened by the same rules. Its files are listed without following links,
  32 folders deep, and no more than 10,000 files and folders are looked
  at - 50,000 as a workspace is saved (FILE-IO.md, *A step's jobs*). The runner (`Meno --job <folder>`) checks it all again before it
  runs anything, whoever started it: its folder must be
  `<local app data>/jobs/<id>`, links resolved (`runner_folder`, which runs the
  job in the folder it checked), and what it is to run - the program, the programs after it, their arguments against
  the files in its work folder, their environment - what `job_start`
  would give (`spec_allowed`). Otherwise it writes a Failed record into
  the folder, saying why, and runs nothing.
- A known boundary: the text of a job's input files is not checked on the
  Rust side. What a plugin writes into a program's input is checked by
  the plugin's worker (PLUGINS.md: a text option names no program and no
  file), and `job_start` writes the files as the page gives them. A page
  that ran script of its own could give ORCA an input that names another
  program (`%method ProgExt`). The webview's content security policy runs
  no script but Meno's own; the input texts are not checked again in Rust.
- A lock with hashes (`--hash=`) is installed with `--require-hashes`.
- Sidecars are reaped when their stdout closes or on `ext_kill`, and all of
  them are killed when the app exits.
- A sidecar's stdin is written to with its own lock, the table of
  sidecars let go first (`write_stdin`), and off the commands' threads.
  A worker that stops reading holds up only what is written to it until
  it is killed, which fails the write; every other sidecar is written
  to, started and stopped meanwhile (2026-10-13: the table was held
  through the write, and one stuck worker, sent a file bigger than its
  pipe holds, held up every plugin's).

Adding a new worker or interpreter flag means extending these rules
(`PYTHON_FLAGS`, `SIDECAR_SCRIPTS`) together with the unit tests in
`lib.rs`.

Files the chemist's own: the webview's file scope
(`capabilities/main.json`) reaches only the app's data (roaming and
local) and resources. Within the local data, the page may write in no
folder whose contents Meno or a plugin runs (`folders.rs` `RUN`):
`plugins/` (PLUGINS.md), `entrance/`, where the bridge a program outside
Meno starts is copied (CONVERSATIONS.md, *The outside entrance, as
built*), `uv/` and `pixi/`, the plugins' environments, `tools/`, uv's
and pixi's own programs, and `jobs/`, each job saying what its runner
runs. Each permission that writes there denies them all - the scope
matches a name in any case - and the two that name the local data to
read deny `entrance/` too; `write_app_file` refuses them as well, by
their names in any case, with dots and spaces at the end left off, and
by where the system says a folder really is. The page still reads in
`uv/` and `pixi/`; its notes of what is set up are kept in
`env-stamps/`. A file is
written elsewhere only where the system's save dialog was answered -
Save, Save As, Export - since the dialog plugin adds the path it gives
back to the file scope, for that path alone and for the session; nothing
else outside the app's own folders can be written.

## The network

Every connection Meno makes is seen, recorded and answerable for. It is a
research tool: what it sends out, and when, has to be knowable, and it has
to be able to work with nothing going out at all.

- **The window reaches nothing.** Its content security policy
  (`tauri.conf.json`) keeps it to the app: fonts, workers and pictures come
  from the app or from blobs it made. Anything it is kept from reaching is
  put on the record (`securitypolicyviolation`). A letter no typeface of
  Meno's has - an emoji - is drawn on the canvas as a white square, and
  measured as one (`lib/chem/labelFonts` `STAND_IN`; one that is about an em
  wide wherever it is had, an emoji or a Korean letter, as that em), so that
  the canvas's text renderer never looks for it on the network, which the
  window does not reach.
- **Everything else goes through the app's proxy** (`src-tauri/src/net.rs`),
  on the loopback address. A child process that may use the network - uv
  or pixi setting up a plugin's environment - is begun as a *task* with a
  *purpose* (`python-env:plugin-<id>`) and pointed at the proxy with the
  task's token in its proxy credentials. The proxy carries a connection
  only for a task under way, only for a purpose the user has allowed
  (every one is asked for), only to a host the task's consent named, only
  over HTTPS, and never in offline mode. Each task is begun with the hosts
  its consent named (`ConsentRequest.hosts`, made with the consent's lines
  from one list and sent with what begins the task), each exact or with a
  leading dot for any host under one (`.hf.co`), at HTTPS's port, 443,
  unless one is named with another (`host:port`); a task that names none
  is not begun, and a connection elsewhere is refused (403) and on the
  record as blocked, "not a host its consent named" or "not a port its
  consent named". Each connection - host, bytes each way, times, outcome -
  goes to the window as it happens (`net:connection`, every half second
  while open) and to `network-log.jsonl` in the app's data folder when it
  ends; like Meno's log, it is kept under 5 MB, begun again past that with
  the one before kept as `network-log.jsonl.1`, one only. A child that may
  not use the network - a plugin's worker, a job - is pointed at the proxy
  with no task, so whatever it reaches for is
  refused and on the record. A worker whose plugin fills a role that names
  hosts - talking with a model, or a structure found by its name - is the
  one other: begun as a task under its own purpose (`model:<id>@<hosts>`,
  `lookup:<id>@<hosts>`) with the hosts its manifest in place names, read
  by the backend (`model.rs` `hosted_of`), never taken from the page; till
  that purpose is allowed it has no task, and goes nowhere. Its task is
  begun at rest (`Net::begin_resting`): its way out stands for as long as
  the worker runs, but it is under way - told to the window, its notice in
  the corner, on the network's record - only while something holds it
  (`net.rs` `Spell`): a request written to the worker that waits for its
  answer (`model.rs` `asking`, `heard`), or a connection open on its token,
  which the proxy holds it by from the moment it is opened, so nothing goes
  out on it unshown or off the record. Each time it is held from rest is a
  task of its own (a spell), and a connection's bytes count under the spell
  they flow in. A connection holds its spell while bytes move on it, or a
  request waits; kept open for reuse and quiet for two seconds (`net.rs`
  `QUIET`) with no request waiting, it lets go - the spell ends with its
  answer, its notice going - and is on the record as done for then. Bytes
  on it again begin a spell of their own before they are carried, and it
  is on the record again under that spell. Every chunk either way, on such
  a connection held or let go of, is looked at first (`Holding::moved`):
  where Meno is offline, the yes for its purpose has been withdrawn
  (`Net::revoke`) or its task has ended, nothing more is carried, the
  connection is cut, and it is on the record as refused, saying why - under
  the spell it held, which then fails, or as a line of its own, kept from
  the network. Where it is the chemist's own switch - Meno set offline, or
  the yes withdrawn - that stopped a spell under way, the spell ends done,
  saying what stopped it (`Task::stopped`), and its notice goes as a
  finished one's does with no fault shown; the connection's refused line on
  the record is as any other's. Where the person took back what the worker
  was asked - Stop, Escape, another name typed, which stops the worker
  (`ext_kill` with `takenBack`; `Net::take_back`) - the spell ends done, its
  `stopped` "person", whatever had gone wrong in it before; a connection it
  holds is closed at once, however silent the service, and is on the record
  as "stopped by you", with how long after (`endedSaid`). No card says it. A
  worker stopped for anything else with a request unanswered - past its
  time, gone of itself - fails its spell as ever. A server's closing of it once let go of -
  its end, and the few bytes that come just before it (`CLOSING`, at most
  `CLOSING_MOST`), where the host said the last that went before it let go
  - begins no spell and passes nothing on (where the worker said last, what
  the host says may be its reply, and goes as any bytes do): the worker's side is closed, and
  the closing is on the record as a closed line of its own, its bytes
  counted, with no notice. A worker that closes such a connection with no
  bytes is on the record the same way; one that says bytes as it closes
  (its own closing notice) begins a short spell for them, as any bytes do. The last hold let
  go, the spell ends and its notice goes as any finished task's does:
  failed where anything in it went wrong (an answer that said `"ok":
  false`, a connection that failed or was refused, a request made while
  Meno is offline - "Meno is offline", as the proxy says it), done where
  nothing did; the worker gone with a request unanswered, that spell fails
  too. A plugin fills at most one such role. What Meno fetches itself is a task too, under
  the purpose of what asked for it: uv and pixi the first time an
  environment needs one (`tools.rs`), a plugin's downloads as it is set up
  - a model's weights, Blender (`plugfiles.rs`, under the plugin's
  setting-up purpose, each checked by its SHA-256 and size and kept in
  `files` beside its environment) - and a chemical component looked up
  (`ccd.rs`).
  What comes back is read up to a bound: a tool's archive 256 MiB, a
  chemical component's file 4 MiB (`tools.rs` `body_within`); a plugin's
  downloads, the `bytes` its manifest gives.
  Whether a connection may go is one decision (`Net::refused`), asked as it
  is requested and again at each step of its being opened (`step`): before
  this computer's proxy settings are read, a name looked up, a host or a
  proxy reached, the proxy asked for the host - and, as each is done, before
  anything comes of it, the last time right before the client is told that it
  is open. While a step waits, it is looked at every 50 ms (`LOOK`): once Meno
  is offline, the yes withdrawn, the task ended or what it was asked for taken
  back, the step is given up, what was being opened is closed, and the
  connection is on the record as refused, saying why - or, where its task had
  ended, as done, "its task had ended": nobody refused it, and its card does not
  name the host, which was not reached. An open connection of a
  task begun under way is cut by the same two switches, offline and a yes
  withdrawn, at the next bytes either way; its task's own end does not cut it.
  Such a task, failing after, ends done, saying what stopped it, as a spell
  does (`Net::stop`); why its program says it failed is in the file beside it
  (`failed`). It is told no only once what stopped it is known (`Net::refuse`),
  and what it asks for meanwhile is on the record as cut by
  the same switch. Where one of its connections has opened again since, or it did
  what it was for all the same, it ends as it says itself.
  The proxy is bound, and offline mode and the purposes allowed are read
  from the saved settings, as the app starts: before the window has loaded,
  nothing can be started that would go out on its own.
- **On by the computer's own proxy** (`src-tauri/src/sysproxy.rs`). Where
  the settings of the computer name a proxy, as an institute's network asks
  for, the app's proxy opens each connection by it (`CONNECT`), and
  straight to its host where they name none. They are read as each
  connection is made: `HTTPS_PROXY`, else `ALL_PROXY`, where Meno was started
  with one (in capitals or small letters; one set to nothing is as one not
  set); else, on Windows, the person's proxy settings (the proxy for `https`,
  else the one for all, the first where there are several, and what they
  except - an exception for `http://` alone says nothing of Meno's
  connections, which are all of `https`), on a Mac those of the network in
  use (`scutil --proxy`, its own keys alone: not those it lists in braces for
  each network). A setting that names a proxy
  and cannot be read as one - of another kind than one spoken to in plain
  HTTP (`socks5://`, `https://`), or not written so that its host stands apart
  from a name and a password, as where one of them holds a `/`, a `?` or a `#`
  not written as `%2F`, `%3F` or `%23`, or as where the one taken of Windows'
  list stands before the list's last `@`, or has it and is not the first of
  all (`a:80;http=ann:pw@b:81`, `http=ann:pw;24@a:80`: what parts the list may
  stand in a password, so all before that `@` may be one name and password) -
  is not gone round: the connection
  fails, and the record says "this computer's proxy setting could not be read"
  (`NotRead`), never what the setting is, which may hold a password. It says
  the same where the system names a SOCKS proxy and none for `https`, and
  where the settings cannot be had from it, or not within 5 s. No other proxy
  that is set somewhere is taken in its place. What `NO_PROXY` names goes
  straight to its host with a variable's proxy and with the system's, at one
  port alone where one is said with it. What may go out at all is decided
  first and as ever, so a connection refused never reaches that proxy. A connection to this computer itself (`localhost`, a loopback
  address) never goes by it, nor does anything by Meno's own; one to another
  computer of the same network does, as any other, unless the settings except
  it. The proxy is asked for the host by its name, and looks it up - but for
  a plugin's role that goes out, whose host is looked up and checked
  here, and which it is asked for by the address checked. The record has
  the proxy with the connection (`Connection.via`) from when it is gone to,
  not where the connection was refused, or its host not found, before that;
  Settings, Network says *through* it. The token of Meno's task stays in Meno. A proxy that
  asks for a sign-in the settings do not hold, or refuses, is said in words
  on the record. One a script finds is not read - reading the script would
  be a connection of its own - and a connection that fails straight there
  says so.
- **The proxy holds what honours proxy variables** - uv, pip, Python's
  `urllib`, `requests`; what opens a socket of its own, or ignores those
  variables, is not held by it. The Python Console, which ran the user's
  own code without a sandbox, was removed from the UI on 2026-10-10.
- **The window asks and shows** (`lib/net/network.ts`, `ui/network/`): a
  purpose's first use of the network waits on the user's yes
  (`askToConnect`, remembered in the settings until withdrawn); each task
  has a card in the corner while it runs, and for 6 s after. What the
  person asked for and the page says is under way - a name looked up, its
  field closed since (docs/EDITOR-2D.md, *A name looked up*) - is on that
  same card: `askedOnPage.ts` keeps what was asked, under which purposes,
  and `cornerCards.ts` gives each task to the one that asked for it, so
  that one thing has one card, in one place, from the task's own words to
  the asked one's and back; the top bar switches offline mode;
  Settings › Network holds the allowed purposes and the record. While a
  talk is given in the window (docs/PRESENTING.md), the cards and the
  question wait until it ends; the record is kept as ever. The corner is
  the page's (`ui/pageCorner.ts`), and what stands there is one stack
  (`ui/CornerStack.tsx`): at the bottom what a workspace says is under way
  - a structure made in 3D, atoms mapped, a copy made (`InCorner`,
  `CornerPill`, whose width eases as its words change: `PillWords`) - over it the notices and the network's cards, 8 px apart,
  each moving along as one under it comes or goes. A notice about one
  workspace (`ui/notices.ts` `of`, its tab) is shown while that is in
  front, and gone as it is closed. What a workspace's page says is said of
  it (`sayOfWorkspace`): of the one in front as it is asked, and what comes
  later - an atom map, a file written - of the one it was asked in,
  whichever is in front by then; another's of the same kind stands beside it.
  *Not in the print*, which stays, goes with what it speaks of too: once the
  frame is gone, or none of what was left out is on it any more
  (`Workspace/presenting/notInSaid`). *Two kinds of notice*: what only tells -
  what was done, what was left as it is and why - has the mark of
  information and goes by itself after 9 s (`NOTICE_MS`), as the corner's
  do, unless it `stays`; what went wrong, or is to be looked at, is said in the
  line over the canvas (`Workspace/utils/alerts`) with the warning sign, and
  stays as long as what it is of (*What takes a notice away*, below). Words in that line that only tell
  (`tells`: *Hydrogens added: C7H8*) are of the first kind there too. Words
  about a structure go with it, as it is undone, deleted, or drawn otherwise,
  and come back with the redo (`utils/tiedSaying`); of a structure just put
  down they are about all of it, or about the stereocentres they count
  (`utils/opensSaid` `aboutPutDown`). *What takes a notice away* follows
  from what it was said of, and its X always does. (a) A thing on the page:
  a structure, by its atoms (`sayAbout`); molecules in 3D, an arrow, a
  picture or a PDF, by id (`sayAboutMolecule`), whatever is done to them
  short of taking them away. An undo or a delete takes the words with it,
  and the redo or the undo brings them back. (b) What was asked and could
  not be done, with nothing of it on the page - a name not found, a file or
  a pasted text not read, no coordinates in a selection: the next paste,
  drop, file opened or structure typed or named lets go of it (`asked`), and
  nothing brings it back. (c) What Meno or a program it runs failed at - a
  save, a print, a copy: each in a line of its own, the newest first, over
  which nothing else is said, until the same works, or fails again and is
  said in its new words (`useFailedSaying`). `utils/noticeKinds.test`
  has every one by its kind. Nothing is placed there
  at a distance of its own. While a panel stands at the window's
  right side - a conversation, a text or a PDF in the column, a style
  panel - the cards sit left of it, as far from its edge as from the
  window's with none, and move with it as it slides or is dragged; the
  workspace in front says where (`PageEdge`), from the canvas's own box
  and the column's width as the store has it - never from a box that
  width sizes, which, resized while the browser tells what changed size,
  would be told a frame late (`followPageEdge`).
- **Which question goes where.** A question that answers the user's own
  click comes over the page (`ConsentDialog`), one at a time. A question
  Meno asks of its own accord comes on a card at the edge of the window,
  which takes no key and holds up no other question: setting chemistry up
  as Meno first starts (`lib/plugins/firstSetUp`, docs/PLUGINS.md, *First
  start*). The card's yes allows only what it named before the click
  (`allowAnswered`); anything beyond stops it, asking in its place.

- **Meno keeping itself up to date** (`src-tauri/src/update.rs`,
  `lib/update.ts`) is such a task, of its own: its requests - latest.json
  on the project's GitHub Releases, then the update itself - are the
  app's own (tauri-plugin-updater), sent through the proxy with the task's
  token (`TaskHandle::proxy_url`). Its purpose, `app-update`, is asked for
  once of Meno's own accord (remembered as `updates.asked` in the settings)
  and after that only when the user turns it on in Settings › Network. That
  once is asked on the card at the edge of the window, never over the
  page, after the user's first action - a workspace's first edit, a file
  opened, Settings opened (`lib/firstAction.ts`) - once the page has rested
  for `REST_MS` (4 s, a look number): nothing done (no pointer held, no
  key, no edit) and nothing under way (no text field, Quick Add, menu or
  guide open, no plugin being set up or started, no other card or
  question showing), each of these starting the stretch again. With no
  action, it is not asked. Each look shows its notice in the corner as every task does,
  unless the user turned that off (`updates.notice`, Settings › Network) -
  the one notice of the network that can be; the record keeps it either
  way. The
  update is checked against the updater's public key (`tauri.conf.json`)
  before it is installed, which is as Meno quits; a development build, one
  made to be tried before a release (version 0.1.99: docs/RELEASING.md), and
  a Meno Windows started for Office, neither look nor install. On Windows
  it waits while jobs wait or run (`held`, `INSTALL_STOPS_JOBS`): the
  installer ends every process of Meno's executable, the jobs' runners
  among them, so it is installed neither as Meno quits nor by *Restart
  now* until none do (docs/WORKFLOWS.md, *When Meno closes*). *Restart
  now* closes the window, so that unsaved work is asked about first; the
  restart is kept by the page alone till the window is left for good
  (`windowLeft`, lib/update.ts: *Cancel*, or a save that does not happen,
  forgets it; a file still being written is waited for first, as at any
  closing), then asked of Meno (`update_restart`), which quits - the
  update installed as it does (`install_on_exit`) - and is started again by
  the quit itself, whatever the install came to. On Windows
  the installer is left in a folder of the temporary directory
  (`Meno-<version>-updater-…`), which Meno takes away as it starts once it
  is some minutes old (`tidy_after_updates`). Releases:
  `docs/RELEASING.md`.

- **Chemical components** (`src-tauri/src/ccd.rs`, `lib/net/components.ts`; read by `lib/chem/ccd.ts`):
  a PDB entry's residues looked up in the wwPDB's Chemical Component
  Dictionary, asked for from its menu (docs/WORKSPACE.md, *Hydrogens and
  bond orders*). Each component's file is fetched from files.wwpdb.org
  by the app itself (reqwest, through the proxy with the task's token),
  under the purpose `ccd`, and kept in the app's cache (`ccd/<id>.cif`),
  so that each is fetched once; the window asks for those kept first, and
  for the network only when some are not.

Anything new that needs the network begins a task in `net.rs` and routes
its process, or its own requests, through the proxy; nothing may reach the
network another way.

## File format support

Every way into Meno and out of it - files, the clipboard, Office - and
who reads and writes each kind: [`FILE-IO.md`](./FILE-IO.md); what plugins
do beyond files, and which are kept running: [`PLUGINS.md`](./PLUGINS.md).

The kinds, as the table of kinds has them (`lib/io/kinds.ts`, `MENO_KINDS`),
with the kinds Meno writes (`lib/io/writers.ts`, `WRITERS`) and every kind
the plugins Meno knows of know - those they read, write, or only colour as
text (their manifests' `kinds`, `meno-plugins/plugins/*/manifest.json`).
A plugin's kinds are registered only while it is added. `src/lib/io/architecture.test.ts` checks
that every kind of these is in this table, by its id, and no other.

| Kind | Id | Files | Told by | Read by | Written by | Becomes |
| --- | --- | --- | --- | --- | --- | --- |
| Meno workspace | `meno-workspace` | `.meno` | a zip whose first entry is its mimetype (`isMenoFile`) | Meno's core (`readMenoFile`, `readWorkspace`) | Save, Save As (`menoFileWorker.ts`) | the workspace, outputs it keeps held for the session |
| Meno structure | `meno-record` | none: the clipboard, a picture, an Office object | its JSON's `format` | Meno's core (`readRecord`) | Copy, Office | pasted |
| RXN file | `rxn` | `.rxn` | `$RXN` | Meno, in its worker (`readStructures`) | Export (`reactionFileText`), Copy | a drawing with its arrow and "+" signs |
| MOL file | `mol` | `.mol` | `V2000` / `V3000`, `M  END` | Meno, in its worker | Export, Copy (`molWriter.ts`) | a drawing; a molecule in 3D where it says it is 3D or spreads in depth |
| SD file | `sdf` | `.sdf` | the same, and its name | Meno, in its worker | Export: each structure of a set as one record, the rest of the drawing as one, each molecule in 3D as one, or each frame (`utils/sdRecords`) | a drawing, and each 3D record a molecule in 3D beside it |
| XYZ file | `xyz` | `.xyz` | its layout: an atom count, a comment, atoms | Meno, in its worker | Export: molecules in 3D, a block a frame, energies on the comment line | a molecule in 3D, its frames and their energies (`utils/xyzEnergies.ts`); bonds from covalent radii (`bondsByDistance`: a fifth over, or 0.15 Å, the more; none within 0.1 Å; a metal's to what binds it, `lib/chem/metalBonds.ts`: FILE-IO.md, *Bonds by distance*), frame by frame - forming and breaking as the frames go (`frameBondsOf`) |
| PDB file | `pdb` | `.pdb` | its records (`RECORD_NAMES`), an atom's coordinates in their columns | Meno, in its worker (`lib/chem/pdb.ts`) | Export: molecules in 3D as HETATM and CONECT records, a MODEL for each frame where asked | a molecule in 3D: every atom, MODELs as frames, bonds from CONECT and distances (FILE-IO.md, *As step 7 was built*) |
| Cube file | `cube` | `.cube`, `.cub` | its layout (`CUBE_MARK`) | Meno, under the readers' contract, in its worker (`lib/calc/cube.ts`) | never | a molecule in 3D, its grids promises drawn as surfaces |
| SVG picture | `svg` | `.svg` | - | never | Export (`drawingSvg`) | - |
| PNG picture | `png` | `.png` | its name (`isPictureName`) | Meno, as a picture (`lib/picture`; PDF.md, step 4a), as it does a JPEG | Export (`picture.ts` `drawnPng`), at the resolution asked for | a picture on the page |
| PDF | `pdf` | `.pdf` | its name (`utils/readEach.ts`) | Meno, as a PDF (PDF.md) | Export: one page as large as what is selected (`presenting/partPdf.ts`) | a PDF on the page, its pages as they are |
| Calculation programs' outputs | `adf`, `cfour`, `dalton`, `gamess`, `gamess-uk`, `gaussian`, `gaussian-fchk`, `jaguar`, `molcas`, `molpro`, `mopac`, `nwchem`, `orca`, `psi4`, `qchem`, `turbomole`, `xtb` | each its own: `.out`, `.log`, `.fchk`... | each program's banner, as the manifest of each plugin that reads it brings it | each program's own plugin, where one is added, by default - the ORCA interface for `orca`, the Gaussian interface for `gaussian` and `gaussian-fchk` (plugin, uv), the xTB plugin for `xtb` (plugin, pixi); cclib (plugin, uv) for every kind listed, as a reading of its own where chosen | never | a molecule in 3D, each geometry a frame - its bonds by distance, frame by frame - and what the calculation found |
| xTB's frequencies in Gaussian's form | `xtb-g98` | `.out` (xtb's `g98.out`) | "frequency output generated by the xtb code", as the xTB plugin's manifest brings it | the xTB plugin (pixi) | never | a molecule in 3D, its vibrations and their motions |
| Molden file | `molden` | `.molden`, `.mld` | `[Molden Format]` at a line's start, any case, its first line (the Molden format's page) | PySCF (plugin, pixi); Meno tells it | never | a molecule in 3D, its orbitals and densities promises |
| WFX file | `wfx` | `.wfx` | `<Number of Primitives>` at a line's start, any case, a section the WFX specification requires | Meno, under the readers' contract, in its worker (`lib/calc/wfx.ts`), as the specification (1.0.4c) has it | never | a molecule in 3D, its energy, charge and spin where the file gives them, its virial ratio and RMS gradient, its orbitals (Meno's general form, listed by Meno), each orbital's surface on asking (its values on Meno's grid, worked out from the file's primitives); given to Multiwfn's NCI as its wavefunction |
| Gaussian input | `gaussian-input` | `.gjf`, `.com` | - | never | Export, by the Gaussian plugin (uv, Python alone) | - |
| ORCA input | `orca-input` | `.inp` | its name, and what its lines begin with (`!`, `%`, `*`), as the ORCA interface's manifest brings it | the workspace, as text coloured by the plugin's grammar, while it is added | never | a text in the workspace's column |
| KET | - | `.ket` | - | not read | never | Open does not offer it; one dropped says "not supported yet" |
| Text | - | anything not told otherwise | its name, or nothing else telling it; dropped, no NUL in its start (`opensAsText`) | the workspace, as it is | Export, from the column of texts (`TextColumn.tsx`) | a text the workspace holds, in its column; saved in `.meno` |

## Verification commands

See the README "Development" section. In short: `npm run typecheck`,
`npm run lint`, `npm test`, `npm run build` for the frontend, and
`cargo check` / `cargo clippy` / `cargo test` in `src-tauri/`. How long
a test may take before it fails: docs/TESTING.md, *Timeouts*.
