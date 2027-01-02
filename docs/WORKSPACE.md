# The workspace

Where Meno goes after the 2D editor: the 2D canvas becomes a workspace in
which everything about a molecule and the work on it is laid out together.
Agreed with the maintainer on 2026-10-03; judge it, like everything else,
against [PURPOSE.md](PURPOSE.md).

## What the workspace is for

One place, built on today's 2D canvas, where an organic chemist works
without changing tools:

- a structure drawn in 2D becomes its 3D structure, and back;
- 3D structures from calculations come in and sit beside the drawing;
- text, and the PDF of a paper, its pages shown and its content read;
- structures read out of a PDF's figures and drawn by Meno, editable;
- procedures built as workflows and run, their results coming back as
  molecules in the same space;
- and what a 3D library makes possible that a structure editor has not
  offered: a 3D structure rising out of the flat formula where it is
  drawn, groups of molecules arranged in depth.

All of it should be easy for anyone to use. The ways of working agreed for
the 2D editor stay: hover, then act; the mouse alone is enough; the same
hands do the same things in 2D and 3D (`EDITOR-2D.md`, *Pointer and keys*);
the interface says what things are, not how Meno reads them.

## Where it starts from

Both views already draw with react-three-fiber, which is why one canvas can
hold both.

- **The 2D canvas** (`ui/features/Workspace`):
  - an orthographic camera, drawn only when something changes;
  - instanced bonds and pick targets, troika text, unlit materials;
  - its structure is the tab's document, with undo and saving: one flat
    model with no notion of separate molecules; undo goes back a thousand
    steps per document, held to about 100 MB - each step costing the atom
    and bond lists it copies (`stepCost`) - the oldest dropped first
    (`DEFAULT_HISTORY_LIMIT`, `DEFAULT_HISTORY_BUDGET`, lib/doc; the
    maintainer, 2026-10-13 - it was a hundred steps);
  - atoms carry a depth (`Atom.z`) only for cages Clean-up draws in
    perspective.
- **The 3D viewer** (`ui/features/MoleculeViewer`, retired in stage 1):
  - a perspective camera with trackball controls, redrawn continuously
    while shown;
  - one mesh per atom and per bond, and every bond drawn single;
  - ball-and-stick or space-filling, 2 to 4 atoms measured (distance,
    angle, dihedral), a slider through a file's frames, and a ladder of
    several files by energy (nothing supplies the energies yet);
  - its state is the component's own: nothing is saved, and it is lost
    when the tab closes.
- **3D coordinates.** Nothing makes them from a drawing: the chemistry
  worker gives 2D coordinates only. A MOL or SDF file's z is dropped as it
  opens in 2D, and only XYZ files reach the 3D viewer.
- **Graphics contexts.** All workspaces are drawn with one renderer, on one
  canvas that goes to the workspace in front (docs/ARCHITECTURE.md); 16
  workspaces are open at most (`lib/core/limits.ts`).

The 3D viewer is simple enough that the canvas gets its own 3D layers,
built the way the 2D layers are, rather than the viewer moved in as it is.

## Principles

1. **One space.** The canvas is a 3D space whose page is the plane z = 0.
   - A 2D drawing lies on the page; a 3D molecule is an object in the
     space beside it.
   - A drawing can also be a card set in front of the page or behind it.
   - The camera looks straight down at the page. It was to see depth in
     perspective (stage 1's spike); since 2026-10-05 it is orthographic
     (see Decisions), and a view that is to show depth can still have a
     camera in perspective.
   - A molecule rising out of a drawing is seen in perspective for the
     moment of its rise, and back, by a dolly zoom that leaves the page as
     it was: it alone, the other molecules in 3D staying as they are (the
     maintainer's trial, 2026-10-07, and their choice of 2026-10-08:
     `utils/rise.ts` `dollyMatrix`, through which `Molecule3DView` draws it).
2. **The molecule relates everything.** A structure's 2D drawing, its 3D
   structures, its conformers and the results of its calculations are
   tied by which atom is which (a 2D atom's id, a 3D atom's index).
   - Any of them can be taken up from any view.
   - Hovering or selecting atoms in one shows the same atoms in the others.
3. **The workspace is a document.**
   - What is on the page - drawings, 3D molecules, text, PDFs, workflow
     steps - are items of one document. Each item has a place, and a 3D
     item an orientation.
   - Undo, saving and the clipboard work through it, as they do for the
     2D structure today (`lib/doc`).
   - 3D structures and PDFs do not fit in a molfile, so the workspace is
     saved in a file of Meno's own (`.meno`). It holds what the clipboard's
     record holds, and the document's own style and how each 3D molecule
     is turned and shown. MOL, SDF and RXN stay for exchange. Text that
     belongs to a structure (EDITOR-2D.md, *Text*) keeps its tie there
     and in a copy, `of`: one of its drawing's atoms by id, or a molecule
     in 3D by its place among the molecules held; a file without it opens
     with all its text free.
4. **One canvas, drawn only when needed.**
   - A 3D molecule's turning, with its inertia, requests frames while it
     moves, as panning does.
   - What moves on its own for as long as something lasts - a running
     step's marks - asks for frames only while the page is seen, and not
     where the system asks for less motion (`pageGl/runningTick`: the one
     place that decides it).
   - Atoms and bonds are instanced, so that a hundred conformers overlaid
     stay smooth.
5. **The rules already in place hold.**
   - Anything fetched from the network - models, programs - is a task of
     Meno's network, asked for and shown (`ARCHITECTURE.md`, *The
     network*).
   - Outside tools run in the sidecar, their licences checked one by one;
     no code is taken from other chemistry toolkits.

## Stages

| Stage | What | Needs |
| --- | --- | --- |
| 0. Groundwork | One molecule type (audit A1: bonds are still by id in the editor and by index elsewhere); typed tab data (A2); 3D files keep their z. | - |
| 1. 3D in the canvas | 3D molecules on the canvas, with everything the 3D viewer does, in the document and saved; the 3D tab retired. | 0, in part |
| 2. 2D and 3D joined | A drawing to 3D (RDKit's ETKDG and MMFF, the drawn stereochemistry kept); the 3D structure rising out of the drawing where it is, turned to match it, and back; hover and choice shared; a 3D structure drawn as a formula by Meno's engine; conformer sets (overlaid, by energy, Boltzmann weights). | 1 |
| 3. Calculation output | Geometries, optimisation paths, energies, vibrations (modes animated) and charges read from ORCA, Gaussian, xTB and CREST, attached to their molecule; later orbitals and densities (cube files) as surfaces. Each program's reader a plugin, added and removed online. | 2 |
| 4. Text and PDF | Notes on the page; a PDF on the page (PDFium): its pages, its text searched, its figures cut out. Notes built (#172, #177); PDFs, pictures and texts as things on the page specified in [PDF.md](PDF.md) (2026-10-09). | can run beside 3 |
| 5. Structures from PDFs | Figures read as structures, drawn beside the figure they came from and tied to it atom by atom, for the chemist to check and correct: a figure drawn with lines and letters read from PDFium's paths and letters, in Meno itself (part A, built 2026-10-11); a figure that is a picture, or any picture, read by a model, as a plugin - MolScribe or MolNexTR, as the chemist chooses - its trained model fetched with consent (part B, built 2026-10-11); since 2026-11-18 traced and read by Meno itself first, the chosen plugin offered by name where Meno reads nothing. Specified in [PDF.md](PDF.md), *Stage 5*. | 4 |
| 6. Workflows that run | Workflow steps as items on the page, tied to molecules: RDKit conformers, xTB, CREST, and ORCA or Gaussian where installed. Jobs started, stopped and logged by the app. Procedures saved and shared with their results. Specified in [WORKFLOWS.md](WORKFLOWS.md) (2026-10-08): the workspace is the node editor. | 2, 3 |
| 7. Depth | Analogue series, conformers and reaction steps arranged in depth; detail that changes with zoom. Tried as prototypes and shown before anything is settled. | 1 on |
| 8. Conversations | A conversation with a language model as an object on the page: a card in a frame, its frame what it may see, its changes one undo step for the person to keep or discard, running left to the person. Designed in [CONVERSATIONS.md](CONVERSATIONS.md) (2026-11-04). | 6 |

## Stage 1, in order

1. **A spike, not merged.**
   - The 2D canvas with the head-on perspective camera, compared pixel for
     pixel with today's orthographic one.
   - One 3D molecule on the same canvas, beside a drawing.
   - Shown to the maintainer as pictures; the camera and the turning
     gesture are decided on them.
2. **3D layers.**
   - Instanced spheres and cylinders, with double and triple bonds drawn
     as such.
   - Light that reaches the 3D layers only (the 2D layers are unlit, so
     they do not change).
   - Drawn on demand; atoms picked.
3. **In the document.** A 3D molecule's place, orientation, frames,
   energies and measurements, with undo, the clipboard and the workspace
   file.
4. **Opening.** XYZ files, and MOL or SDF files with real 3D coordinates,
   open as 3D molecules on the canvas, by the Open button or a drop.
5. **Working them.**
   - Turn, move, zoom and select, as the pointer table has it.
   - Measurements from the right-click menu, holding across frames.
   - The frame slider and the energy ladder beside their molecule.
   - Ball-and-stick and space-filling.
6. **The old viewer retired.** Once everything it does is matched, the
   `3d` tab goes, and the workflow's 3D node uses the canvas's layers.

Steps 2 to 6 depend on each other, so they go in one pull request, a commit
for each topic (one pull request per dependent chain).

**Where it stands** (#112): every step is done.
- 3D layers: instanced, double and triple bonds as two and three lines,
  light of their own, drawn on demand.
- In the document: place, look, frames, energies and measurements, undone;
  the clipboard and the workspace file.
- Pictures: in a copy's EMF, SVG and PNG, molecules in 3D are drawn as the
  canvas draws them - lit, in depth - each seen from straight above its
  centre, a bitmap at the resolution copied pictures are made at (Settings,
  Files; 600 dpi unless changed) - drawn in tiles of at most 2048 pixels a
  side, each its part of the view, so that a picture is as sharp as asked
  however large (until 2026-10-11, the bitmap was held to
  1600 pixels across for each 300 dpi). Only past 48 million pixels, as a
  copied picture is, is it made at a lower resolution. Its balls are as
  smooth as they are large in it - at 1200 dpi a ball can be hundreds of
  pixels across, and one of a fixed 48 sides showed them - within twenty
  million triangles for all of them. The smoothed edge of a ball or a stick
  is its own colour, part clear, as is a surface seen through: the
  picture's context holds its colours premultiplied by their alpha
  (`render3d`'s `PICTURE_CONTEXT`), as the GPU writes them, so no edge
  shows as a darker line on a slide. A structure opened from Word or PowerPoint
  goes back with its molecules in 3D, turned as they are, and one holding
  only molecules in 3D is updated too.
- Opening: XYZ files, and 3D MOL and SD records, by Open, a drop or a new
  tab.
- Working them: as the pointer table has it, with the right-click menu.
- The old viewer: retired, and the workflow's 3D node is a canvas.

Left for later:
- values of measurements that overlap each other on the canvas (a
  picture keeps them apart);
- energies only from XYZ comment lines, until stage 3's readers.

## Decisions

Taken on 2026-10-03:

- **3D molecules are objects on the page**, not a switch of the whole
  canvas between 2D and 3D. A drawing and its 3D structure sit side by
  side, which is also what lets the 3D structure rise out of the drawing
  later.
- **The 3D tab is retired** once the canvas does everything it does.
- **MOL and SDF files with 3D coordinates open as 3D molecules**; XYZ
  files too.
- **The workspace has a file of Meno's own**, `.meno`.

- **The camera looks at the page head-on, in perspective** (agreed on the
  spike's pictures). The spike compared the page pixel for pixel with
  today's orthographic camera:
  - identical at four zooms, and for taxol 8 pixels out by 1/255;
  - only the selection shading, which lies 0.04 behind the page, moved,
    by under a pixel at its edges, so every page layer is to lie on the
    page and be ordered by drawing order alone.

  The camera stands 60 bond-units from the page and keeps today's zoom:
  CSS pixels per world unit on the page.

  **Changed on 2026-10-05: the camera is orthographic.** On Windows the
  maintainer saw a camera standing so far off that it is nearly
  orthographic, and found it far better to look at. So the canvas's camera
  is orthographic:
  - a molecule in 3D is seen as large as it is, however high it stands, at
    the same scale as the drawing beside it (a 1.5 Å bond as long as a
    drawn one);
  - a picture of it for another program is exactly what the canvas shows.

  What goes is the molecule growing as it rises out of the drawing; depth
  for stage 7 is to be shown by other cues, tried when it is built. The
  perspective is kept, not deleted: everything that sees molecules follows
  the camera's eye (`utils/page#eyeOf` - none for an orthographic camera),
  and `PageCamera` sets up a perspective camera for a view that is to show
  depth, a workflow's view say.
- **Each 3D molecule turns by itself; the page never tilts.** With a
  drawing and its 3D structure side by side, turning the view would show
  the drawing askew. So what is under the pointer decides:

  | Under the pointer | Left drag | Right or middle drag | Wheel, pinch | Click |
  |---|---|---|---|---|
  | A 2D drawing | as today | moves the view | zooms the page | as today |
  | A 3D molecule | turns it about its centre, with inertia; selected whole, moves it and all that is selected with it | moves the view | zooms the page | on an atom or a bond, selects it after those clicked before |
  | Empty page | moves the view | moves the view | zooms the page | selects nothing |

  - **A 3D molecule's reach** follows its shape: its atoms, its bonds and
    within its rings, and a few pixels about them, so a drag between two
    atoms still turns it.
  - **Hovered, its outline lights up**, very faintly, and the atom under
    the pointer swells a little on a spring. No frame: the maintainer
    asked for a highlight along the outline, in a modern way, rather than
    a rectangle round it.
  - **Held still, a press selects the molecule** (a long press, as in 2D), the
    selection's outline spreading out from the atom pressed on as it is
    held; a drag from there moves it. It alone, what else was selected
    let go - or, it selected already, the selection kept; none with Shift
    or Alt (Option) held, and with Ctrl (⌘) it is added (docs/EDITOR-2D.md,
    *What a long press takes*). A molecule selected moves when
    dragged, with all that is selected; one not selected turns. (Agreed
    on 2026-10-03, in place of a rim outside the outline that moved it:
    the maintainer expected to select and drag by reflex.)
  - **A structure rising out of its drawing** ends beside it, not on top,
    so that the drawing can still be edited.
  - **A drawing and its 3D structure.** Turning the 3D structure leaves
    the drawing as drawn. Hovering an atom in one lights the same atom in
    the other. *Turn like the drawing* is in the menu.
  - **The selection's handle turns molecules in 3D** (agreed 2026-10-03;
    in the page's plane since 2026-10-24, the maintainer: the handle turns
    round, so it turns them round, as it does a drawing):
    - selected alone, in the page's plane about the line of sight, freely
      and never in steps (the maintainer, 2026-11-11: a molecule in 3D has
      no grid to keep to), the same with Shift, each about its own centre,
      even with a drawing selected; selected with a drawing, they are
      carried round with it, in its steps of 15 degrees:
      several as one body about their common middle - so that molecules
      placed together, a complex say, stay as they are to one another -
      which moves them; one about its own centre, where it stands. Either
      is one undo step, the undo putting their turns back too, and Escape
      lets it go. (Until 2026-10-24 the handle turned them in 3D, as a
      drag on one does - and on a touch screen seemed to do nothing.) A
      drag on a molecule itself still turns it in 3D;
    - selected with a drawing, everything in the page's plane, the
      molecules carried round and turned with it, in one step: the depth
      worked out for a ring in perspective drawn with none
      (docs/EDITOR-2D.md, *Drawn in perspective*) is stored in that step
      too, and undo and Escape take it back with the rest;
    - with Shift, each molecule about its own centre, the drawing staying.

    Every turn by the handle is one undo step, Shift's and one molecule's
    alone too (agreed 2026-10-04), and the undo puts the turns back; a
    drag on a molecule itself turns only the view.
  - **Turn once** (the maintainer, 2026-10-16: the one motion Meno's
    own canvas makes of itself; every other is a renderer's - docs/RENDER.md).
    In a molecule's right-click menu, beside *Reset orientation*: it turns
    once round about the screen's up, through its centre - the near side
    going right - over 4 s along the quintic smootherstep
    (6t^5 - 15t^4 + 10t^3), so that it starts and stops with neither speed
    nor acceleration; and it comes to rest exactly as it was turned
    before. What goes with the molecule - its labels, its surfaces - turns
    with it. Several selected, chosen on one of them, turn together, each
    about its own centre. It is the view's, as a drag's turn is: no undo
    step, and nothing to undo, since it ends where it began. No setting:
    its length and its way round are fixed. Any press, Escape, or a turn
    given one of them meanwhile - a drag, *Reset orientation* - stops it
    gently: it slows to rest over 0.4 s from the speed it had, its speed
    falling along 1 - smoothstep, so nothing jumps, and is the chemist's
    from there (`utils/turnOnce`). In a talk, a right-press on a molecule
    turns it once (docs/PRESENTING.md).
- **What a 3D molecule looks like** starts from the 3D viewer's look:
  - atom size and colour, material and light, and the turn's inertia,
    near enough;
  - held as a style, as the 2D drawing's is, so that it can be set the
    same way later.
  - Since 2026-10-04 it is set in Settings, under 3D (named *Molecules in
    3D* until 2026-10-19), as
    the drawing style is: a preset - Ball and stick (the viewer's look;
    named Meno until 2026-10-10), Glossy or Space-filling - and what was
    changed from it, each change marked and taken back alone or all at
    once. The settings are how molecules are drawn unless one has a look
    of its own, ball size, bond thickness and colour, the surface, the two
    lights, and how a molecule turns and coasts when let go. A molecule
    beside them shows the look and can be
    turned, to try the turning. The canvas, the selection's handle, a fit
    and the pictures for other programs all take the look from there. A
    workspace of its own look, as a workspace has its own drawing style, is
    not there yet.
  - Since 2026-10-10 it is two looks, a primary and a secondary, each a
    style chosen from a list: *Styles in 3D* below.

Taken while stage 1 was built, on 2026-10-03:

- **Selecting.** The gestures are those of 2026-10-03; since 2026-12-02
  they make one selection (the maintainer: the atoms clicked for measuring
  are the selection itself, not something beside it).
  - A click on an atom or a bond of a 3D molecule selects it, or lets it
    go. Atoms are selected in order, up to four, as in the old viewer, and
    bonds up to three; one more, or one in another molecule, starts
    afresh. What is selected makes a measurement: atoms in the order
    clicked, or along the bonds - one bond's length, two bonds' angle,
    three in a row their torsion angle - an atom besides going on from an
    end it is bonded to. Each is drawn with a ring round its ball, a bond
    with a sleeve.
  - The page has one selection. Atoms or bonds selected in a 3D molecule
    let go of everything else selected - the drawing's atoms and bonds,
    molecules selected whole, and every other kind - and anything else
    selected, by any gesture, lets go of them.
    A page of a PDF spread, selected by a click on it, is held alone in
    the same way: it lets go of everything else, and anything else
    selected lets go of it (docs/PDF.md, *Pages placed one by one*).
  - A long press selects the molecule whole, drawn with a broad pale
    outline. A click with Ctrl (⌘ on a Mac) takes it into the selection or
    out of it.
  - A box, a lasso or select all takes 3D molecules by their centres,
    with the drawing.
  - Delete, Cut, Copy and Escape include molecules selected whole. With
    only atoms or bonds of a 3D molecule selected, Cut and Copy take that
    molecule, whole, where the pointer is on it with nothing in front - a
    molecule in 3D cannot lose an atom - and else nothing, and say why: not
    a structure drawn, or another thing, that is under the pointer and is
    not selected.
  - Delete, with such a part of one thing selected - atoms or bonds in a 3D
    molecule, words or a box in a PDF - or with nothing, takes the thing in
    front under the pointer, and nothing behind it (`pointedAt`): a bond, a
    caption or a picture that lies on a PDF, and the PDF only where nothing
    lies between. With such a part selected and the pointer on nothing, it
    says that no part of a molecule in 3D or of a PDF can be deleted.
  - Escape lets the atoms and bonds go. A drag on any of what is selected moves all of
    it, drawing and molecules, as one step; a drag on a molecule not
    selected whole turns it, atoms selected in it or not.
- **The right-click menu on a 3D molecule.** In 3D the thing under the
  pointer is the atom or the bond, as in 2D (the maintainer, 2026-12-02):
  - on an atom or a bond, the menu of the atoms and bonds selected in the
    molecule - that one selected alone first, unless it is among them; the
    molecule is not selected by it. The first line says what is selected
    (*This atom*, *3 atoms*, *This bond*); then a measurement of it (two,
    three or four atoms), and its R/S and atom numbers; then *Select this
    molecule*, which selects it whole and lets the atoms go, and the
    molecule's own rows, each acting on it alone: its other look, Turn
    once, reset orientation, its frames and conformers, cut, copy and
    delete (named as the molecule's);
  - on the molecule selected whole, or off its atoms and bonds (between
    them, within a ring), the molecule's own menu, it selected: its other
    look, the 3D style's secondary or back to the primary (since
    2026-10-10: *Styles in 3D*); reset orientation; cut, copy and delete.
- **Measurements** are the document's:
  - a dashed line for a distance, or an arc and a faint fan for an angle
    or a torsion angle (IUPAC's sign), with the value beside;
  - measured afresh in whatever frame is shown;
  - the pointer goes through a value to the molecule, but the menu and
    Delete over it are the measurement's.
  - pictures - SVG, PNG, and the EMF for Office - draw them too: the line
    (a distance's dashed) and a faint fan in the measurement's blue, in
    depth among the atoms, and the value on its chip as the canvas draws
    it - as large on the page, where the canvas puts it. The frames chip
    is not drawn: it is a control.
  - The lines and fans are drawn into the molecules' image, with Meno's
    own drawing of them, so that they stand in depth among the atoms as on
    the canvas: a line running behind a ball is hidden by it (the
    maintainer, 2026-10-05: drawn over the image, they had come in front of
    atoms they pass behind). The values are drawn into that image too,
    over the lines and the atoms, by the code the canvas draws them with
    (pageGl/valueChips): the canvas, a copy, an export and a still are one
    drawing of them, not a second one made for pictures. A molecule in 3D
    is in a picture only as Meno drew it (the
    maintainer, 2026-11-25, and for Export, Copy and the Office object
    2026-12-02): where that image cannot be had, no picture is made in
    its place. Export to SVG writes no file, and the line under the page
    says that the molecules in 3D could not be drawn and nothing was
    saved; Copy puts the structure on the clipboard - Meno's record and
    the text forms - with no picture of any kind, not one of the 2D part
    alone either, and the line says that no picture was made and that what
    was copied can still be pasted into Meno; an Office document's object
    keeps the picture it has, and the next change tries again. The
    picture writers refuse such a drawing outright (`SolidsNotDrawn`,
    lib/chem/layout2d), so that no molecule is left out of a picture
    without a word.
  - In a picture, a value is placed as the canvas places it, by the same
    function (pageGl/valueChip `valuesPlaced`): on its point while that is
    clear of the values before it; else off it - square to a distance's
    line, out from an angle's atoms - clear of them (*Measurements'
    values keep apart*, below). Values of different molecules that run
    into one another are then parted as the canvas parts them. The chip is
    as large on the page as on the canvas, and its words are the app's
    typeface at the page's size; so at the size a picture is printed, it
    stands where it stands on the canvas, at rest. A value covers the
    atoms under it as it does on the canvas.
  - What a molecule says over itself in a picture (*No H in file*, *C–H
    hidden* and the rest: *Said over it*, below) is written over the
    image, as text, after the values are placed, and goes round them: up, or sideways along the molecule's top,
    only as far as it must to stand clear of each by as much as a value
    keeps; the picture grows to hold it.
- **Frames.**
  - A molecule with frames has a chip under it: which frame, of how many.
    Clicked, the chip opens to a slider; clicked again, or with a press
    anywhere else or Escape, it shuts (the maintainer, 2026-10-13: it
    opens on a click, not as its molecule is pointed at or selected).
    Opened near the lower edge of what is in view, it rises as it opens by
    as much as it would run out there, its bars over its line, and never so
    far that its top runs out above (`pageGl/liveChip` `chipRise`). It takes
    the room there is as it opens and keeps its place by its molecule as
    the view moves; what hangs under it follows its foot.
  - The old viewer's ladder of energies became bars above the slider:
    each frame as high as it is above the lowest, and the chip says by
    how much in kcal/mol. One control serves both a trajectory and a
    conformer set. The slider's thumb lies under the middle of the bar of
    the frame shown, and a drag shows the frame whose bar is over the
    pointer; with no energies, so no bars, it goes from end to end.
  - Its atoms go over to another frame rather than jump.
- **What is the view's.** How a molecule is turned and which frame it
  shows are not undone, save a turn by the selection's handle - and a
  turn or a frame a conversation sets, which waits in its change set for
  *Keep* or *Discard* as all it changes does (docs/CONVERSATIONS.md, *A
  molecule in 3D*). They are kept by a copy and by the workspace file,
  so that what is pasted or opened looks as it did.
- **Saving.**
  - `.meno` is a zip (since 2026-10-06, #158: docs/FILE-IO.md, *The
    workspace file*). Its `workspace.json` is the JSON `.meno` was at
    first (`meno-workspace`, now version 3: docs/FILE-IO.md); the outputs, texts, PDFs and
    pictures it keeps are files beside it (`lib/doc/menoFile.ts`).
  - The drawing's atoms and bonds carry the configuration they state,
    kept (`config`: docs/EDITOR-2D.md, *The configuration kept*), from
    the version after 0.1.26. A file from before has none: what it
    states is kept with the first change made to it, and nothing is said
    for that. One that does not read whole, or names an atom the drawing
    has not, is left out and read again. How the donors of a centre of five
    or six stand (`about`) is such a field, with no new version: a file
    without it is read by its wedges, and a step's record of a structure
    that states it, given before Meno read it, is made that structure's as
    the file opens (`utils/handsSettled.ts`).
  - Save is the icon in the title bar, between Undo and Settings, and
    Ctrl/Cmd+S. Held, or right-clicked, it opens a small menu under it,
    eased in and out as the app's menus are: *Save*, *Save As…*
    (Ctrl/Cmd+Shift+S) and *Open…* (Ctrl/Cmd+O), each with its keys - Save
    and Save As… shown but not to be chosen where the tab in front is no
    workspace (the maintainer: they had been on the menu on empty space,
    among the page's own; `layouts/SaveButton`). Where the workspace has
    slides, *Slides as PDF…* stands above *Open…* (docs/PRESENTING.md,
    *Slides as a PDF*).
  - Save and Save As write `.meno`, and nothing else (since 2026-10-06,
    #151; before, with 3D molecules on the canvas, Save offered a
    workspace or an SD file). Other kinds are written by *Export…*, on
    the selection's menu: MOL, SDF, RXN, PDB and SVG, by Meno
    (`lib/io/writers.ts`), and, for molecules in 3D, what the plugins
    added write. An SD file holds each 3D molecule as a record in 3D
    beside the drawing, in the frame shown or every frame a record; a PDB
    file holds the molecules in 3D alone, an entry's atoms in their
    residues and chains as its own file has them (docs/FILE-IO.md, *What is
    written*).
- **Calculation readers** (the maintainer): reading what calculation
  programs write is to be plugins, added and removed online. Meno itself
  reads geometry. The one reader so far, energies on an XYZ file's comment
  lines (CREST, xtb, ORCA), lives apart (`src/utils/xyzEnergies.ts`), and
  what it finds is plain data on the molecule.

Taken on 2026-10-04:

- **The structure canvas is the workspace** (named Workspace from 2026-10-10), and everything else is to be
  reached from it. The New Tab page is gone: Meno starts on a canvas, "+"
  makes another, and Open puts a file in a tab of its own (until
  2026-10-13: Open adds to the workspace in front, below). The New… menu
  goes too, later: the text editor, the Python console and the workflow
  builder are to be reached from the canvas. (Done 2026-10-10: "+" opens
  a workspace and nothing else, and the Python console was removed.)
- **Text files and PDFs on the page**: a small preview of each sits on the
  workspace, and is edited in a split view or in a window inside Meno's.
- **No buttons on the canvas.** The right-click menu has what concerns
  what is under the pointer, and the canvas as a whole on empty space;
  keys are kept to what is used most, and reachable by the left hand
  (Ctrl/Cmd+1 fits, not Ctrl/Cmd+0). (Commands were also in Meno's menu,
  from its logo, until 2026-10-10: see below.)
- **The system's menu bar stays as the system has it.** On a Mac, Meno's
  commands do not go into it. A Mac's window is to get its own controls
  (the close button and its neighbours) at some stage.
- **The system's right-click menu only where it edits words** (2026-10-13).
  In a text box - a field in Settings or Quick Add - it gives Cut, Copy and
  Paste; anywhere else - Settings, the tab bar, a tab, Quick Add's row, a
  dialog, the column's text, which Meno draws itself - all it gave was the
  webview's Reload, which starts the whole window afresh, unsaved work and
  all, so it is kept shut there (`keepSystemMenuShut`, lib/doc/shortcuts).
  Meno's own menus - the canvas's, a PDF's, a colour set's - open as they
  do.
- **Meno's own menu on words written or read in place** (the maintainer,
  2026-10-13). A right-click on the column's text, on words being written
  on the page or on an atom's label being written opens a small menu of
  Meno's, as the canvas's look: Cut, Copy, Paste and Select All, with their
  keys, each that does not apply now shown but not to be pressed - Cut and
  Copy with nothing selected, Paste with no text on the clipboard, Cut and
  Paste on a Markdown text read (`textMenu`, TextEditor). On words being
  written on the page, Bold, Italic, Superscript and Subscript besides, for
  the letters selected - or, nothing selected, all of them - and under them
  *Typeface* (the maintainer, 2026-12-11): pointed at, a list beside the
  menu of the typefaces to set those letters in, scrolled in place
  (docs/EDITOR-2D.md, *Text*). On a link in a Markdown text read, the
  link's row first, a rule under it - *Open link*, or *Go to “Results”* -
  the one way to follow it (docs/PDF.md, *Markdown*). Where nothing is
  selected, the caret goes
  where the right-click was first. The words keep
  the keys while it is open: Escape closes it alone, and a press elsewhere
  only closes it.
- **Closing the last tab quits Meno.**

Taken on 2026-10-07:

- **Texts.** A workspace is a tab, and a tab is a workspace: text no
  longer opens in a tab of its own. A text file opened, or dropped on the
  canvas, a molecule's output shown and a new text (*New text file*, on the
  menu on empty space) are held in the workspace in front - one
  of its own where none is in front - and shown in a column on the
  canvas's right (the maintainer chose the column over a window inside
  Meno's). It is the workspace's:
  - edited there, its typing undone as any edit, and saved with it in
    `.meno` (docs/FILE-IO.md, *The workspace file*);
  - written to a file by Export, the column's button: beside the file it
    came from, numbered from 2, never over it unasked;
  - closed from the workspace by its name's ×, and back with an undo; the
    column hidden (*Hide texts*, its own button) keeps them all, and
    *Show texts* on the menu on empty space brings it back;
  - the column slides open and shut as the panels beside the canvas do,
    and is as wide as its left edge is dragged;
  - since 2026-10-09 it lies over the canvas's right side, the view
    moving with it and what was seen whole kept whole, and the PDFs read
    there are named among its texts (docs/PDF.md, step 2); the steps of the
    talk's slides are listed there too (docs/PRESENTING.md, *Steps*).
  - **it fills the workspace** (the maintainer, 2026-10-17): *Fill the
    workspace*, the column's button beside *Hide texts*, or Ctrl/Cmd+Shift+F,
    has the PDF or text it shows cover the whole canvas, easing out to it as
    the column opens - the tabs and the column's header kept; *Back beside
    the canvas* (the same button, or the key again, or Esc once Find is
    closed) eases it back to the width it had. It is the tab's while it is
    open, not saved; hiding the column ends it, or closing the last of
    what is read there, and another PDF or text shown in it keeps it.
  - **it is searched** as a PDF read there is: Ctrl/Cmd+F while the column
    has the keys opens the same field over the text's top (the words
    selected in it already there), with the same keys and count. A
    Markdown text read formatted is searched as it reads, its source where
    that is shown; case does not count, and a space finds a line's end as
    well. The places are marked on the text, the one gone to more strongly,
    and found again as the text changes. Esc closes it.
  - **opened from outside Meno** - double-clicked, or opened with Meno
    from the system: a Markdown text, `.md` or `.markdown` - it is opened
    as a PDF is (docs/PDF.md, *Step 1*): on a canvas of its own, its sheet
    on the page, read in the column, which fills the workspace from the
    first drawing. The tab has the file's name and is not marked changed,
    closing it asks nothing until something is changed, and Save suggests
    the file's name with `.meno`. One a tab holds already brings that tab
    forward: the same name and words, from the same place - its words as
    they are in the tab, or as they were when the tab was opened for it, so
    one written on in Meno since is that text still, and one whose file has
    changed since is opened anew. One rule for both, `ui/views/documents.ts`.
  The small previews on the page, decided on 2026-10-04, are made: each
  text has a sheet on the page with its first lines and its name under it,
  coming as an icon (docs/PDF.md, *A text*).

Taken on 2026-10-10 (menus and gestures):

- **Meno's logo and its menu go.** Doing something to the whole workspace
  is Select all and a right-click, as for any selection: *Clean up all*
  and *3D structures* went with the menu. Save is a button in the title
  bar, by Settings (and Ctrl/Cmd+S); Export is the selection's; a SMILES
  is drawn from Quick Add; Open…, Save As…, New text file and what concerns the
  view - fitting, R/S and E/Z, the texts, the drawing style - and *Run all*
  are on the right-click menu on empty space, with their keys. (Open… and
  Save As… are on the save icon's menu since: *Saving*, above.)
- **Quick Add opens at once.** The chain from empty space is one of its
  icons, so a double-click need not wait to see whether a third click
  comes (docs/EDITOR-2D.md, *Quick Add*).
- **A double-click on the canvas shuts the column** beside it: the work
  comes back to the canvas (docs/PDF.md, *One canvas*).

Taken on 2026-10-13:

- **Open adds to the workspace in front.** A structure's file, a
  calculation's output or a PDF opened (Ctrl/Cmd+O) is added to the
  workspace in front, as a drop on its canvas adds it: in free space near
  the middle of the view, one step to undo, an SD file as a stack. Free
  space is clear of all on the page - the page's labels as far as the
  layout sets their letters, as they are drawn, so that an NHBoc or a
  PO3H2 is not grazed (`pageBoxes`) - and of a workflow's sets and steps'
  cards - a structure put down in a set's frame would be taken as what the
  set holds - its own labels and "+" signs counted. The page's shapes are
  among it, each with all it draws: a box or a circle with its inside, a
  line by its own box, brackets with the word at them; and of what a file
  brings, its own shapes are counted in its room. To put a thing in a box,
  it is dropped or pasted with the pointer there, or dragged in. Only a `.meno` opens a
  tab of its own, untouched: opened with other files at once, it opens
  beside the workspace in front, which takes the rest (the maintainer,
  2026-10-13). A file that cannot be read says so in the workspace, and no
  tab is made; where a plugin could read it, adding the plugin reads it
  again there. With no workspace in front, the one last in front is
  brought forward; with none, a canvas is opened for it.

## Stage 2, as built

- **A drawing to 3D.** A structure's right-click menu, or a selection's,
  has *3D structure*; *3D structures* on the selection's menu makes
  everything selected (Select all first, for everything drawn). Where the
  drawing stands for more than one stereoisomer, Meno asks *Which
  stereoisomer?* - every one it gives, one, or none for now - and rings on
  the drawing the places left without a configuration where the choice
  changes the compound: a centre, a double bond, an allene's chiral axis.
  A place whose two senses are one compound is not ringed (the ring CH of
  methylcyclohexane, whose two paths round the ring are alike); places that
  decide only together are (both ring CH of 1,4-dimethylcyclohexane, cis
  or trans; C3 of pentane-2,3,4-triol). The card says how many places and
  how many stereoisomers - "1 stereocentre is drawn without a
  configuration, so this structure can be either of 2 stereoisomers" - the
  count being the different compounds, never two to the power of the
  places. Up to 32 the card states how many there are, none counted that its
  rings cannot take (a bridgehead its rings hold one way is not counted twice:
  2-methylbicyclo[2.2.1]heptane drawn without configurations is 4; nor
  is a centre the rings through its bond hold to its neighbour: ibogaine
  is 4), and
  *Make all* makes those. Past 32 it states the most there can be ("...
  any of up to 528 stereoisomers": the chain HOCH2-(CHOH)10-CH2OH; past ten
  open places, two to the power of the places; aconitine, its two cages
  counted one by one, up to 256) and offers *Make one*
  alone, which makes the first of them that can be made in 3D. The count is
  Meno's, or a plugin's chosen in Settings to find stereoisomers. A
  *Stereoisomers* step makes more, up to its own *At most*.
  A drawing that stands for one stereoisomer is made at once,
  nothing asked; the note a structure read from text shows of its open
  stereo counts the same places. Which places decide is found by trying
  each place turned alone, from one way of the others and then from more
  only for a place not yet shown to decide, so finding them does not
  need every stereoisomer; the stereoisomers are counted only where their
  number is asked for. Each is
  made as a conformer set (RDKit's ETKDG, half the tries free of its rules
  for torsions - PLUGINS.md, *No rule of the plugin's leaves a conformer
  out* - then MMFF94, MMFF94s or UFF as
  chosen - where MMFF has no parameters for the molecule, UFF in its place,
  said in how it was made, or the molecule refused, as Settings' *Where
  MMFF has no parameters* says: UFF unless chosen otherwise) and comes
  onto the page as a molecule in 3D, its frames the conformers, each once,
  lowest first (*The page's conformers*, below). Of two enantiomers, one is
  made as the other's mirror image, so the two have the same conformers and
  shares: the one whose identity with its configuration comes first is
  made (lib/chem/identity) - a choice either way would be as right, this
  one fixed so that a pair is always made alike - and the other's
  conformers are its
  reflections, each checked to have the configuration drawn - one whose
  drawing Meno cannot read whole (a wedge it does not read, a label
  written out, a ring bound to a metal through a star) made itself.
- **Centres in AND and OR groups** (foundation part 7, 2026-11-16). A
  structure whose centres are drawn in a group ("and1", "or1") is its
  halves (WORKFLOWS.md, *Stereoisomers is Meno's*), and Meno asks first,
  as for stereo left open: *Make all* makes each half that can be made in
  3D as a molecule of its own, the half as drawn first, each saying which
  it is on its rows of how it was made ("and1 as drawn", "and1 turned
  over"); *Make one*, the half as drawn, saying "and1 as drawn only". A
  half that is the mirror image of one before it (one group and nothing
  else with a hand: a racemate) is not searched again: every conformer of
  the other is reflected through one plane, its energies kept and its R
  and S read anew, and it says "and1 turned over: the mirror image of the
  half as drawn (same energies)" and "made as the mirror image of and1 as
  drawn: not calculated". Where the structure has an axis, a cumulene or
  a metal, which a reflection would turn too, each half is searched. A
  *Conformers* step makes the half as drawn, said so.
- **The page's conformers** (the plugin boundary, 2026-10-31). The plugin
  gives every conformer it made, as it made them (PLUGINS.md); the page
  makes them its own (`chem/pageConformers`), in a worker of its own so
  that the page goes on meanwhile (`chem/shownConformers`: 5000 conformers
  of butyl octanoate kept as 3027 in 0.37 s there, no frame of the page
  more than 40 ms apart, in the app on an Apple M4, 2026-11-01):
  - **lowest first**, by their energies - or, where the molecule's are not
    given, by those of the model they were optimised in (a lighter metal
    standing in, η rings held), as the line that says how they were made
    says ("ordered by the model's energies") - else in the order they came;
  - **each once**, by Meno's one definition (WORKFLOWS.md, *The same
    conformer*), each against those kept before it, how many set aside and
    within what said with how they were made (*The same*, *The same
    within*). Where rings were held over a metal (PLUGINS.md), the model has
    nothing between the pieces the metal holds: how a free ring is turned
    about it is no result of the method, and tells no two apart. Each piece,
    with its metal, is compared by itself, on the same 0.01 Å
    (`chem/heldPieces`), and *The same within* says so:
    2-methylferrocenecarbaldehyde has the four conformers its CHO and its
    methyl give it, and its search ends at the round that brings no other;
  - **laid over the first** by their heavy atoms, turned and moved, never
    reflected - of a search that goes on, over what it first showed
    (*As its search goes on*);
  - **equivalent atoms in the first's places** - of a search that goes
    on, in those of what it first showed (2026-10-15;
    `chem/settle`): an embedding does not say which of a CH2's two
    hydrogens, or of an isopropyl's two methyls, is which, so each
    equivalent group - neighbours of one atom of the same symmetry class,
    each the root of a branch joined to the rest through it, and a pendant
    ring symmetric about its bond - is laid as it is in the first, by whole
    branches: which way round they go first, then the fit in the parent's
    frame. Where three bonds lie in a plane (an =CH2's), they go no way
    round - a triple product under 0.05 Å³, where a tetrahedral centre's
    are some 0.9 - and the fit alone decides. No heavy atom moves but as a
    whole equivalent branch, and no whole-molecule symmetry is searched.

  A workflow's entries are never so moved: its *Conformers* step gives
  every one, as made, and its *Remove duplicates* and *Rank* steps keep each once
  and order them, where asked.
- **Conformers tried.** As many as the molecule needs - by the bonds in
  it that turn, more where a ring of it can flip, ten where nothing turns
  (PLUGINS.md, *How many conformers are tried is Meno's to say*) - or a
  number of the chemist's own, up to 5000: *Conformers sought*, in
  Settings, *Chemistry*, under *3D*, shown where the plugin chosen there
  takes a number of tries. A workflow's *Conformers* step says its own,
  this choice its default. Where the plugin's search takes draws, as many
  as the molecule needs are asked in rounds, until a round brings no new
  conformer within the chemist's window of the lowest, the most tried, or
  ten minutes (PLUGINS.md, *As many as the molecule needs, in rounds*):
  the window, *New conformers within*, Meno's 5 kcal/mol until the
  chemist gives one (the maintainer's choice, 2026-11-08: a 3D structure
  is made from fresh Settings with nothing asked first); its first round
  and most tried are there too. How the rounds ended is said with how it
  was made.
- **As its search goes on** (2026-11-13, the maintainer's ruling). Asked
  in rounds, the 3D structure is put on the page as soon as each
  stereoisomer has had its first round, and its search goes on after:
  each round's conformers join it as they come - each once, lowest first,
  laid over what it first showed, so that it never turns as a lower one
  is found - and its chip says *searching*, the line under *3D* says
  *Searching for more conformers*, until the search ends as above (or at
  the ten minutes its rounds may take, all of them together: the time
  they ran, not the time they waited). Everything a round brings is
  judged and made the page's off the page's thread (`chem/growing`):
  the page never waits on it.
  - A structure that is not small - 20 atoms or more besides its
    hydrogens - is put on the page before its first round, as a first
    look: a few conformers of that round's own draw, one for each thread
    the search may use and eight at most, asked of each stereoisomer
    before any first round (`firstLookOf` in `chem/make3d.ts`). The first
    round holds them as its first, so it changes nothing of the search: a
    look is neither judged nor counted among the rounds or what they
    tried, and its *Rounds* row says *a first look: searching on*. Each
    first round then lands as later rounds do, laid over its look: the
    look's conformers stay where they stood, and the lowest of the round
    is shown, eased, unless a conformer was picked. A smaller structure has
    no look, its first round soon there itself; nor does a structure of
    parts searched alone. Stop while a first round runs ends the search
    there, the look kept as what it brought; an undo takes the whole
    making away.
  - Another 3D structure asked while a search goes on ends that search
    after its round in hand, what it brought kept; but its first picture
    does not wait for that round: the round gives way, and is begun again
    after the new one's first round, the same draw, so it brings the same
    conformers.
  - Until the chemist picks a conformer, the lowest found so far is
    shown: where a round finds a lower one, the molecule goes to it by
    the same eased step as a press on the chip's bars, and the chip reads
    1 / N throughout. Nothing else says so. A step never starts while the
    chemist turns or drags that molecule; it waits for the release. Where
    nothing lower came, nothing moves.
  - Once a conformer is picked - by the chip's bars, slider or a press on
    it, the keys, a workflow or a step - the conformer shown never changes
    by itself: where a lower one is found before it, its number goes up
    with it. Where a later round finds one lower than the lowest at the
    pick, a small dot in Meno's own colour rests on the chip's outline at
    the upper right; the chip keeps its width and its words. Pointed at,
    the page's tip says *Lower conformer found*. A press on the dot shows
    the lowest, eased, and the molecule follows the lowest again; a pick
    of any conformer makes the dot go too.
  - Where the conformer shown leaves the energy window, so that it is no
    longer among them, the lowest is shown instead, eased, and the same
    dot tells it in the accent colour; its tip says *The conformer shown
    left the energy window: the lowest is shown*. This is the view's:
    never saved, so a molecule read from a file never changes by itself.
  - Nothing of a conformer shown changes as more come: each
    keeps the frame it was first shown as, its own energy with it, every
    atom where it was - its equivalent atoms in the places they had in
    what it first showed, not in a later round's lowest. Each conformer
    is kept once in the order the rounds came, lowest first within a
    round, each against those kept before it, then put lowest first: a
    later round's frame of a conformer already shown is set aside, the
    same, even where its energy is a little lower. Of a search of one
    round this is the rule above.
  - What the search brings is the view's until it ends, then written
    into the document once - as one step with the 3D structure's making,
    where nothing was done between; else as a step of its own. Undo takes
    back what it brought, then the structure.
  - *Stop* ends it there, what came kept. Asking for another 3D structure
    ends it as its round in hand finishes. A round that fails ends it,
    what came kept, its *Rounds* line saying it failed - never taken for
    *Stop* - and its error in Meno's log. An undo that takes the structure away, the
    structure made again, or an edit of it meanwhile - an atom moved, a
    conformer taken away - ends it,
    nothing written: the edit is kept, never written over.
    The *Searching for more conformers* line goes with it at once, not
    when the round in hand ends; a redo does not start the search again.
  - The document holds its first round as soon as it is shown, its
    *Rounds* line saying it was cut short - what it is, should the search
    end with nothing more written - and the page shows it searching on.
    A molecule whose search never came to its end - deleted meanwhile and
    back by an undo, or read from a file saved meanwhile - says so in its
    mark (*A thing's notice*), in grey, not in a set; one whose search
    *Stop* ended does not.
    Saved while it searches, the file holds what came so far, said cut
    short; opened again, the search is not taken up again.
  - Each stereoisomer's search is judged in a worker of its own, kept
    until its search ends: at most one for each stereoisomer asked for.
  - An atom map's 3D structures are made as before: their search is asked
    to its end, the map waiting on it.
- **A structure of several parts** (2026-11-13; the chemistry check's ruling, the
  maintainer's idea) - a salt, a mixture, drawn as one structure: each
  part's conformers are searched as the part alone, in rounds of its own
  (`chem/partsAlone`) - its own first round, as the part drawn alone would
  be asked (a first round set in Settings is kept as set: `partRounds`),
  its own charge and electrons, its own lowest, Meno's
  one definition of the same conformer - for nothing between parts is
  modelled, and a search of the whole found each embedding's parts at a
  place of their own, every one new, to its most. A part alike to one
  before it - written alike, atom for atom, and configured alike atom
  for atom, as its wedges and places say and as the page chose where its
  drawing leaves anything open - is searched once. (R)- and
  (S)-butan-2-ol, or (E)- and (Z)-but-2-ene, drawn side by side are each
  searched; so is a meso compound drawn beside its mirror drawing - one
  compound, its R and S on each other's atoms. A bare atom with no hydrogens (Na+, Ca2+, Cl-) is not searched
  at all; a water or a methane drawn as its one O or C is.
  - Its conformers are put together of its parts': the first every part at
    its lowest; then, part by part, each other conformer of a part not
    alike to one before, the rest at their lowest - never every
    combination. They are set side by side as before (*Parts*: where they
    lie against each other is not modelled).
  - Each energy is its parts', summed, and said so (*Energies*: nothing
    between parts is counted): above the first, a conformer's is its own
    part's.
  - No share of the whole is given - on its chip, nor by a *Populations*
    or *Ensemble* step it goes into, which refuse it, saying why: one part
    varied at a time, its frames are no compound's population
    (`Molecule3D.partsAlone`, kept in its file and through the steps it
    passes).
  - Its rows say how each part was searched (*Part 1: Rounds*, *Part 2*:
    "Na+: one atom, no search"; "Ca2+: ...").
  - Each stereoisomer of the whole the page makes has its parts searched
    for it: a part configured alike in two of them (the anion of a salt
    of a chiral cation) is searched once for each.
  - Searched whole, as before: a structure of several parts one of which
    holds a ring bound to a metal through all its atoms; one made with a
    number of conformers of the chemist's own, not in rounds; and a
    workflow's *Conformers* step.
- **Conformers kept** (2026-10-26). Those within 30 kcal/mol of the
  lowest are kept; those above are set aside. The window is set in
  Settings, *Chemistry*, under *3D*, and is said with how they were made
  (*Energy window*, with how many it set aside). A force field can trap a
  ring in a minimum far above the rest: the MMFF94 search of cyclooctane
  finds two some 66 and 77 kcal/mol up, which nobody drawing a structure
  asks for. Nothing else is filtered out of what the plugin gives. Without
  energies, none is set aside, and that is said. A workflow's *Conformers*
  step keeps every one; there, only an *Energy window* step sets any aside
  ([WORKFLOWS.md](WORKFLOWS.md)).
- **A metal's bonds hold** (2026-10-17). A bond drawn to a d- or f-block
  metal is embedded at its covalent length (Pyykkö's radii, as Meno's own)
  with the metal's ligands kept apart where that is sound (PLUGINS.md, *A
  metal's ligands are kept apart*), and the metal is given UFF's own
  geometry for it: square planar for Ni, Pd, Pt and Au (their angles held
  at 90 and 180 degrees), tetrahedral or octahedral for the rest. Where UFF
  has no type for the metal - Ru, Os, Rh, Ir, W, Zr, Hf, Y - a lighter
  metal of its group stands in for its shape while its bonds are held at
  their own lengths, and no energies are given: the chip says so, and the
  conformers are not weighted. The page orders them by the stand-in's
  energies, as the line that says how they were made says. Before, UFF without terms for a
  metal pushed it 8 to 25 Å off its ring, or stopped.
- **A ring bound to a metal through all its atoms** (η; 2026-10-17) is
  asked about as the CTfile's multi-centre bond - a bond from the metal to a
  star at the ring's centre, ENDPTS its atoms, ATTACH=ALL - however it is
  drawn: a haptic bond; a label on the metal that names a ligand bound so
  in a complex (Cp, allyl - and CO, NH3 and the rest of the ligands named
  only in a complex, as those ligands); or a ring, a chain or an alkene with
  a bond from the metal to each of its atoms (ferrocene by hand;
  lib/chem/perception/faceOn), its double bonds given it where it is drawn
  with single bonds alone. Each of its
  atoms is held at the covalent length plus 0.15 Å from the metal - plus
  0.5 Å from a metal of the p block, Tl, In, Sn or Pb, which binds a ring in
  its low oxidation state, further out - a main-group metal's ring as a
  transition metal's (magnesocene's Mg-C 2.29 Å). The plugin counts a ring of
  five or a chain of three drawn neutral as the cyclopentadienide or allyl
  anion it is bound as (not a CH2, nor radical carbons), and gives no
  energies; the star is no atom of the molecule in 3D. Two rings of one
  metal are kept from overlapping, at least 2.9 Å apart atom from atom
  (RDKit plugin 0.1.4; before, Cp2ZrCl2's rings could fold onto each
  other, the force field counting nothing between fragments). Nothing more
  is held: the angle between a sandwich's rings is UFF's, and ferrocene
  comes out within about 6 degrees of straight, Cp*2Fe within about 10 -
  as it was made, and said so (below).
  - A label for a ligand bound through more pi systems than it has bonds
    drawn - cod, nbd: two C=C - bonded to a metal by one bond is bound
    through each of them, one multi-centre bond each, to that metal (the
    writer, `prepared`); no star is left unbound, as an atom of nothing.
  - A metal's valence as the drawing states it (a SMILES's bracket atom,
    [Fe] in C[Fe]C, or a file's VAL) is left out where its bonds bind
    ligand labels or rings so (etaBound): it counted them as plain bonds,
    and left in, the metal stays two-valent - each Cp bound by one carbon,
    an H on the metal. The drawing keeps it. (The other way, dropping it
    from the drawing as its bonds change, would lose it for a file written
    from the drawing; asking leaves the drawing as it was.)
  - Made so, the molecule in 3D is as drawn: a label at the place of a pi
    system's star - Cp, cod - is no atom of it, so no atom it is tied to,
    and what it was made from takes in the labels bonded to its atoms
    (utils/drawnLink `signatureOf`), on making and since. Before, Cp2Fe
    and PtCl2(cod) drawn with labels said *Its drawing has changed* at once.
  - What its drawing says of itself, for *Its drawing has changed*
    (`signatureOf`): its atoms with their charges and masses, its bonds,
    each configuration it states - and what makes it another compound with
    all those the same (`moreSaid`): an atom's unpaired electrons, a
    valence it is given, a pair lent (an arrow and a coordination line are
    one), which centres are an AND or an OR group together (not the
    group's number), and the face of a ring of unlike groups its metal is
    on, so that such a ferrocene mirrored is a change. An atom map holds
    the same of its reaction. A workspace saved before told the first part
    only. Its ties are compared by that (`signedAs`), so none is lost, and
    are said whole as it is opened (`signedAnew`): a radical drawn from
    then on is a change. That they are said whole stands in each of them,
    also where there is nothing more to say, or the two could not be told
    apart. A step's key keeps the first part as it was (`structureText`).
  - Drawn another way, it is its drawing still, and nothing is said
    (utils/drawnAlike): a ring in its other Kekule form, an aromatic one or
    any of 4n + 2 atoms in turn, as the eighteen of a porphyrin on its
    metal; an allene turned over; a plain H drawn or left to its atom,
    where the atom has as many H's as it had (a hydride taken from a metal
    is a change); a nitro group's =O and O- changed over, a carboxylate's or
    a sulfonate's - a double bond and a charge of -1 between two ends of one
    element on one atom, no atom moved - or its N drawn with five bonds,
    N(=O)=O, an N-oxide's as N=O; a group written by its label or drawn out of it (NO2,
    CO2Me, a group under a name of the chemist's own), so that Clean-up,
    which writes and draws out groups and drops H's, does not say of itself
    that the drawing has changed. It is found from what the drawing said, atom by
    atom, so the saved form is as it was. Narrower than one compound: a
    group moved to another atom of a symmetric ring is a change, for each
    atom is tied to its own; so are the shifted double bonds of a
    cyclooctatetraene, one identity (WORKFLOWS-FOUNDATION) but another
    geometry, as of any ring of 4n. An atom map stands the same way, but
    where a group is written by its label or an H left to its atom, whose
    atoms it numbers.
- **The isotopes drawn are its isotopes** (chem/make3d `moleculeOf`): a 13C, a
  D or a T of the drawing, and those of a label drawn out for it (CD3, OD),
  as the block that was asked with names them (MASS=), since the program that
  makes the places answers with elements alone; a file written of the 3D
  structure says them. Known answers: made3d.test.ts, make3d.test.ts.
- **A 3D structure made from a drawing is a starting geometry**
  (the maintainer, 2026-10-18): embedded and tidied by a force field, with
  only what that force field cannot say held - a metal's bonds at their
  covalent lengths, an eta ring at its distance over its metal, two rings
  apart, a square-planar metal's angles - never a shape it is expected to
  have. How it was made is said in one line with it, in the plugin's
  words (`method`: "ETKDG v3 and KDG + UFF; restrained: eta rings: metal-ring
  atom distances, rings ≥ 2.9 Å apart"), first under *How it was made*
  where it is pointed at, and kept with it in a workspace. Shut, *How it
  was made* takes no room: the card it is on is as wide as what it shows,
  no wider (the maintainer, 2026-10-28). Opened, the card first grows to
  it, wider and taller together in 160 ms, and only then do its lines fade
  in, in 120 ms, as gently at first as at the end; shut, they fade out
  first, the same way, and the card then shrinks back. It widens both
  ways about its middle as *How it was made* opens, and back, as it does
  opening at all (the maintainer, 2026-11-06; until then it widened to the
  right only, the toggle at its left kept under the pointer). Its toggle
  is a chevron alone, in the middle (the maintainer, 2026-11-06): pointing
  down, turned up as it opens, it stays under the pointer as the card
  widens about it; its name, *How it was made*, is said in the page's tip
  as it is pointed at, shut.
  A frames chip opens to its details the same way. Opened or shut again
  part way, it goes back from where it is (the maintainer, 2026-10-29;
  `theme/opening`). An eta complex's
  shape most of all is held, not modelled: a real geometry comes from
  optimising it - an xTB or DFT step of a workflow.
- **A bond to a ring's centre is one stick** (eta; 2026-10-17): a molecule
  made in 3D from a drawing with a multi-centre bond - a Cp, an arene, an
  allyl, an alkene bound through both carbons - shows one stick from the
  metal to the centre of the atoms it binds, and no stick from the metal to
  each of them; the atoms keep their own bonds, and the star at the centre
  is no atom of it (`Molecule3D.centres`, utils/molecule3d `withCentres`).
  Every way the molecule is drawn - the canvas, its shading, a render and
  a picture of it - draws that stick; a press on it is a press on the
  molecule, and a calculation's pair results are not said of it.
- **A haptic bond binds its ring whole** (2026-10-13; 2026-10-17): where
  an atom of the ring it binds is deleted or merged onto another, or it is
  pasted or taken as part of a structure without its ring, it goes, and its
  star with it - rather than name atoms gone, bind the ring it was copied
  from, or leave its star on the drawing as an atom of its own (chem/eta
  `etaHeld`, on every edit; a part Clean-up lays out keeps the bond to its
  star, `endpointsHeld`).
- **A lone atom** (the maintainer, 2026-10-13) is made in 3D where it stands
  for a molecule: an element with the H it carries - C is methane, O water,
  N ammonia - or a label Meno knows, written out as the molecule it stands
  for (THF, DMSO, MeOH, Et3N). A bare atom - Na+, Cl-, a lone metal, a label
  of nothing known - is not: alone, Meno says that one atom alone has no 3D
  structure; beside others made - a salt's counter-ions - it is left out,
  and a notice names it and the way to take it along: "Na+ was left out:
  one atom alone has no 3D structure. To take it with its counter-ion,
  select both, right-click and choose Make one structure first." Made one structure,
  an ion and its counter-ion are made in 3D as one molecule
  (`standsForMolecule`, `bareWords`, chem/make3d).
- **Rising out of the drawing.** Turned to lie over the drawing (Horn's
  quaternion, `utils/align3d`), its atoms grow on the drawing's, go over
  to their places in 3D as it comes up off the page, and it moves to rest
  beside its own drawing (*Beside its drawing*, below). Several rise one
  after another.
- **Beside its drawing** (chem/besideDrawings `placeBeside`). Each
  molecule in 3D comes to rest next to the drawing it was made from, in
  the order the drawings stand in, so that each is plainly its drawing's -
  never past an arrow, a "+" or another drawing while a place next to its
  own is free, and never over anything on the page.
  - *Lines.* The drawings made in 3D at once - a scheme selected, *3D
    structures* - are read as the lines they stand in. Drawings level with
    one another (their heights overlap, directly or through another) are a
    row, read left to right; drawings one over another (their widths
    overlap), a column, read top to bottom. They are taken as rows where
    that makes no more lines than columns would - a scheme reads across -
    else as columns; rows are placed top to bottom, columns left to right.
  - *A row* - a reaction drawn across, or two drawings side by side with
    no arrow - has its molecules in a row under it: each centred under its
    own drawing, their tops on one line a bond and a half under the row's
    lowest drawing. Where it is not free, over it: each centred over its
    own drawing, their feet on one line a bond and a half over its highest.
    So cyclohexanol + iodoethane -> the ether + HI gives four molecules
    under the four drawings, cyclohexanol's first and HI's last.
  - *A column* - a scheme drawn downwards - has its molecules to its right,
    each level with its own drawing (its middle at the drawing's middle
    height), a bond and a half from the column's widest drawing; where
    that is not free, to its left.
  - *A drawing alone* in its line - one made alone, or one of a selection
    standing apart - goes to its right, its left, below or above it, as
    before: in a row to its right where nothing is there.
  - *Several from one drawing* - the stereoisomers its drawing leaves
    open - stand side by side in its place, the first nearest it (to the
    right, left to right; under or over it, left to right). Where two
    drawings' molecules would overlap, they are moved apart along the line,
    in their order and a bond and a half apart, as little as they can be
    (least squares: those in each other's way moved together about where
    they are wanted).
  - *Which side.* A side is free where nothing on the page is in the way
    of what would stand there: a drawing (those made from too), an arrow, a
    "+", words, a picture, a PDF, a text, a slide, a shape, writing by
    hand, a set, a step's card, a render under way, a molecule in 3D with
    its chip and its notes' mark. Of the line's sides, in order, the first
    free one seen whole in the view is taken; else the first free one, the
    view easing to take it in with the drawings (*Putting things down*).
    Only where no side is free do they go on out past what is in the way,
    all of the line's together so that they stay one line: on the side
    seen whole that goes out least, else the side that goes out least -
    the first of those as far out. The lines placed before count as in the
    way.
  - *Made again* (*Make again*), a molecule stands where the one before
    stood.
  - A conversation's 3D structure is placed by the same rule, its frame
    the view, which does not move: a side seen whole in the frame first -
    free, else the one that goes out least - and none where nothing fits.
- **Told apart.** Made with the other stereoisomers its drawing leaves
  open, a stereoisomer's centres that were left open carry their R and S
  until it is asked otherwise; made alone - one configuration chosen - it
  carries them only where they are asked for, on it, an atom of it or a
  selection holding it (the maintainer, 2026-10-10: hidden unless asked
  for; 2026-10-15: asked for on what they are shown on, docs/EDITOR-2D.md,
  *R and S*). They are
  as large as the drawing's R and S, and written as the drawing's style
  writes them (bare, or in parentheses), in blue. Each is set clear of
  its atom - beyond its ball by as much as the drawing's style sets them
  off - in the widest gap between its bonds as it is seen - or the
  nearest way round that covers no other atom, no measurement's value
  and no bond (an atom hidden counts for more than a bond covered) - and
  a little way off the others (2026-10-05: on Windows, an (S) sat on a
  value or on a bond in some frames as the molecule turned). As the
  molecule turns and the best way changes, a label glides round its atom
  to it, the shorter way, on a 70 ms time constant - never across the
  atom, never in a jump (the maintainer, 2026-10-15). A picture of the
  molecule - copied, saved as SVG, or with the drawing it is on - has
  the same labels where the canvas puts them, kept clear in the same way
  of the balls, the bonds, the measurements' values and each other
  (`utils/molecule3d`, `stereoSpot`, which the canvas and the picture
  share), as large as the drawing's in print. The canvas places them as
  the picture does, by the one placing both share (`stereoSpotsAmong`):
  at the drawing's own letter size, though it draws the letters no
  smaller than its least size; in the order a picture takes them (a
  molecule's atoms', then its double bonds'), not the order they came to
  be shown in; with every ball as at rest, none swollen under the
  pointer; and those going counted after those shown, clear of them and
  of what is written over the molecule, but no obstacle to them or to
  each other, so a label going stands where it would alone
  (`stereoSpotsShown`). What counts as clear of the balls and bonds
  is a share of the label's own size (a hundredth of its half height),
  not a fixed length: a fixed 0.05 was nothing in the canvas's pixels and
  much of a letter in the page's units, and a picture took another way
  than the canvas. So a picture made now has each label where the canvas
  has it, at any zoom. In SVG, and the PNG drawn
  from it, they stand on a white halo as on the canvas; in an EMF the
  letters are written without one. As in a picture of the drawing, a view
  zoomed so far out that the canvas leaves them out does not leave them
  out of the picture (the maintainer, 2026-10-21: in every picture, as
  the canvas shows them).
  Where R and S are shown on a molecule, a unit it shows none on though
  it is one is said in its card, under *Stereo*, in the drawing's words:
  "No R or S: its groups lie nearly in a plane here." where its places
  do not show a sense clearly (its groups' directions span a quarter of an
  ideal centre's volume or less, never a sign guessed; a double bond whose
  two ends are turned within 30 degrees of a right angle has no E or Z in
  the same way, for turned on a little its places would show the other), "No R or S: this N does not keep a configuration." for an N
  that exchanges its H (as the drawing's tip says it), "No Ra or Sa: the
  groups at its two ends lie nearly in one plane here." for an allene
  whose places give it no hand, and the drawing's
  words for a structure too large to work out; the units of one reason on one row,
  named by their atoms (C4, C7), counted past six. Nothing is said of an
  atom or a bond that is no unit - two of its groups alike (under the
  maintainer's rule above; lib/chem/cip/in3d, `utils/stereoSaid`). The
  words are of the places its labels are read from, its first frame's,
  as its R and S are.
- **Measurements' values keep apart.** Each value stands on its point
  while that is clear of the values before it; where another is in its
  way it moves off - square to a distance's line, out from an angle's
  atoms - and stays where it went until its point is clear again by
  3 px, so that two side by side, the view turning, keep their places
  rather than trading them. It glides where it goes, as the R and S do.
  Values of every molecule on the canvas that still run into one another
  are then parted up and down, half the overlap each way, 2 page pixels
  between them (pageGl/valueChip `partedValues`) - in a picture too.
- **Under what is beside and over the page.** R and S, chips and
  cards are drawn in the page's HTML layer: its own stacking context,
  clipped to the canvas (the values, drawn by WebGL with the canvas, are
  cut at its edge as it is). They are cut at the canvas's edge as the drawing
  is, and never stand over the panel beside it, the window bar, the
  tabs, the column, the cards or the menus (the maintainer, 2026-10-15).
- **Tied to the drawing.** An atom hovered in either lights in the other.
  Drawn otherwise since - atoms, bonds or wedges, not where they are - the
  molecule stays as it is and says so under its frames, with *Make
  again*, made where it stood. What the drawing leaves open is made as
  the molecule had it (so an (S) stays (S), and an (E) (E): 2026-11-04,
  before which a double bond came back as the first way it could go), and Meno asks only about
  stereo that is new. An undo brings the molecule back as it was turned.
  *Turn like the drawing* is in its menu.
  Pasted with its drawing, it is tied to the pasted drawing.
- **And back.** *Draw as formula*: a molecule in 3D with no drawing is
  drawn by Meno's engine, wedged as it is in 3D, its bonds' orders found
  where a file of coordinates gave none, and tied to it - with no plugin
  set up (*A drawing of a molecule in 3D*, below).
- **Conformer sets.** Each conformer's share at room temperature
  (Boltzmann) stands beside its energy; *Show all conformers* draws the
  others with the one shown (`utils/together3d.ts`,
  `components/togetherLayer.ts`): each in the molecule's own look - its
  balls, sticks and ribbons, its colours, its hydrogens as the look has
  them - the one shown at full strength and the others paler, the likeliest
  at 0.45 of it, one a hundredth as likely or less at 0.22, by the logarithm
  of the share between (0.36 each, where there are no shares: a file's
  frames, *Show all frames*). The others are one see-through layer
  (`utils/paleMaterial.ts`): a pass that writes only their depth, then their
  colours where nothing of theirs is nearer, so that they never add up where
  they overlap; and they stand behind the molecule, the paler the further,
  so that nothing lies over the one shown and the likeliest of the others is
  seen whole. Going to another conformer, the molecule leaves the first
  one's paler self where it was and covers the second's; a conformer that
  joins the set grows in, one that leaves it shrinks away. Many are drawn
  less finely, within 1.5 million triangles a pass; past what fits at the
  coarsest - about 500 frames of a molecule of 63 atoms - the likeliest are
  drawn, or as many evenly from the first to the last. Nothing is made while
  it is off. A picture and a film draw the molecule alone, one conformer at
  a time.
  *Paleness by share*, under it on the menu while they are shown together,
  draws each in proportion to its share instead: the largest share of the
  set at 0.6 of full strength, half that share half as strong. There is no
  least strength, so the look says no more than the shares do: one of a
  hundredth of the largest share is there, but not to be seen. The shares
  are those the chip shows (`sharesOf`), and it is not offered where there
  are none: a file's frames, a set without every energy. The proportion is
  each conformer's own. Where several overlap only the strongest shows - of
  two nearly as strong, the nearer - and shares are never added up: a place
  many unlikely conformers take looks as likely as the likeliest of them.
  Whether they are shown together, and how pale, is the view's and not the
  file's: both go and come back as the molecule is undone and redone, a
  copy has neither, and a file opens with one conformer shown.
- **Frames taken as conformers** (`utils/asConformers.ts`). A molecule
  read from a file with several frames stays a molecule with frames, and
  a file's records stay compounds of their own; nothing is asked as a
  single file is read. Several files dropped or pasted together that are
  each read as a molecule in 3D with the same atoms in the same order -
  whatever their formats - are asked about every time (the maintainer,
  2026-12-02; `utils/framesOfFiles.ts`). The same atoms in the same order is
  the same elements down the list, which a reaction's path has, and also two
  files of one molecule that list its atoms otherwise. Where the atoms are
  bonded otherwise in some of the files than in the first, the card names
  those files, says that it is a path or another order, and that as frames
  each atom is the one at its place in the list (`bondedOtherwise`). The
  answers: *Each on its own*, a molecule of
  each file, side by side; or *As frames of one molecule*, one molecule
  whose frames are the files', in their names' order (numbers in names
  counted as numbers: a2 before a10), each frame named by its file - not
  a conformer set, and not judged one compound (`asFrames`). One question
  for the drop, its answer for every such group; either is one step to
  undo. Escape, or a press elsewhere, lets it go, and none of those files
  is put down; the drop's other files are put down without waiting for
  it. Nothing is remembered: the next drop is asked again. A molecule so
  made is like any molecule with frames: *Frames are conformers* applies
  to it. On purpose, the chemist says otherwise:
  - *Frames are conformers*, ticked, on the menu of a molecule whose
    frames each have the same atoms in the same order and the same joins
    as Meno perceives them - bonds where the atoms stand close enough,
    frame by frame, for a file that gives none. Not offered otherwise:
    a file of a reaction path, whose joins break and form, or whose
    frames' elements differ, is no conformer set. Chosen, the molecule
    is a conformer set, showing its lowest where every frame has an
    energy; chosen again, the mark is taken off. Undo takes the mark back
    and shows again the frame shown before it; redo gives both again.
  - *Join as conformers*, on the menu of molecules in 3D selected - on
    any of them, or on the page beside them - that have the same atoms
    in the same order (each atom the same element at the same place in
    its file, the same atoms bonded to each other, whatever the bonds'
    orders), as their frames are joined atom by atom, and are of one
    constitution as *Group* by constitution takes one (the same atoms
    bonded the same way, a ring drawn in either of its Kekule structures
    one, of the same charge and spin). Not offered where they are of
    another constitution, nor where they are one compound whose atoms
    one file lists in another order: the menu then has no *Join as
    conformers*. A large molecule's constitution takes a moment to work
    out, off the page's way; until it is known the item is offered, and
    chosen, waits for it. Found, while the menu is open, not to be one
    compound, the item stays where it is - nothing under it moves -
    reads *Join as conformers (not one compound)* and cannot be chosen;
    the menu opened again has none. Chosen, they are judged as *As conformers*
    judges them - one compound, then which stereoisomer each is asked,
    as that step asks it, then the same stereoisomer, energies from one
    source - and, one compound, made one set of them, in the page's
    order, where the first stands: each frame keeps the name it had (a
    frame's own, else its record's title) and the energy it had - none
    where it had none, so that, as for a file, shares are given only
    where every frame has an energy - each frame at its file's
    coordinates (none is turned onto another), each atom on the one of the
    first that it is: two files that list the atoms alike down to the
    elements and bonds may still have a CH2's two hydrogens, or two like
    branches, in each other's place, and those are matched by where they
    stand, as *As conformers* matches them (docs/ATOM-MAPPING.md, *One
    compound, its atoms in another order*) - a one-frame XYZ file's
    name and energy too, read from its comment line (docs/FILE-IO.md). Where
    atoms were matched so, one line says of how many frames, and what the
    step would say of them (a nearer way could be missed; atoms left as
    listed): *Joined as conformers: atoms of 1 frame put in the first's
    order.* Where they are not one compound they are not
    joined, and why is said in one plain sentence of the molecules
    selected - not all one compound; not all the same stereoisomer; nothing added tells which
    stereoisomer they are; one's stereoisomer could not be told; what
    one's geometry does not clearly show, a stereocentre, a double bond or
    an axis; from different calculations; energies from different sources; stereo labels that
    differ - never a count alone. Undo gives a joined set back as the
    molecules were, each at its place, with its own names and energies,
    and showing the frame it showed. Saved and opened again, a joined set
    is one molecule with its frames, their names and energies, and the
    mark.
  - Either way the set is as any conformer set: its lowest shown, where
    every frame that finished has an energy, until one is picked
    (WORKFLOWS.md, *A conformer set shows its lowest*); shares where every frame has one; its
    conformers numbered. What was worked out of the molecules as wholes -
    a calculation's results, numbers, shares - is not carried into a
    joined set. No card, no setting; and nothing is said where every atom
    was at its place already.

Taken on 2026-10-04, for stage 2:

- *3D structure* is on a structure's right-click menu and the selection's.
- A drawing changed after its molecule in 3D was made: the molecule stays,
  and is made again only when asked.
- What is made is a conformer set from the first.
- Stereo left open is asked about before anything is made, and *all the
  stereoisomers* is one of the answers.

## Stage 3, planned

Calculation output: what a program's output says besides the geometry,
read and attached to its molecule. Agreed with the maintainer on
2026-10-05.

### Readers are plugins

- **Meno's core knows no program's format.** It reads geometry itself -
  XYZ frames, MOL and SDF - and the energies CREST, xtb and ORCA write on
  an XYZ file's comment lines, needing nothing else. Everything else is
  handed to a reader, and comes back as plain data on the molecule.
- **A reader is a plugin.** Each runs as a worker in a Python environment
  of its own, as RDKit does: set up from a lock that Meno carries, every
  package pinned by its hash, and only when asked for, with the network's
  consent. Readers are added and removed in Settings, *Plugins*, and which
  reads a kind that several read is chosen in *Files*; opening a file that
  no reader added reads says which would. Which readers there are is
  Meno's own list for now. A list fetched online needs a way to trust it
  (signing), and comes later.
- **Each program's output is read by that program's own plugin**
  (2026-10-31): the ORCA interface ORCA's, the Gaussian interface
  Gaussian's, the xTB plugin xtb's, each written from its program's
  outputs and documentation.
  cclib (BSD-3) is a plugin of its own, installed into its environment as
  a library, giving its reading of an output where the chemist chooses
  it; Meno copies none of its code.
- **Readers are alike, and several can read one output.** The reader of
  a kind and each chosen to read it as well read it, and what they find is
  put together: cclib's reading, say, beside what the Gaussian interface
  read from the same output. No reader's results are set above another's
  (the maintainer, 2026-10-05); the program's own plugin is the one
  chosen, by default, to give the geometries and what the calculation was.
- **Each reader's results are its own.** A result belongs to the reader
  that gave it, and its name is that reader's own: names are never
  matched across readers, and two readers' results of the same name are
  two results, each shown as it says. Where two readers' results stand in
  one place - a card, the menu's lists - each reader's are under its name;
  with one reader, no name is said (the maintainer, 2026-10-06).
- **Where readers overlap, the chemist chooses** what Meno keeps one of:
  Settings lists, for each kind of output, the installed readers that read
  it, and the one chosen gives the geometries and what the calculation
  was, its results coming first - or else the plugin whose own program
  wrote it (PLUGINS.md, *Several plugins, one role*), or else the first in
  Meno's order. What
  a reader finds of atoms is kept only where its atoms are those of the
  geometries, in the same order.

### Where the line is

Agreed with the maintainer on 2026-10-05, so that what comes later - NBO,
orbitals, programs and analyses not yet thought of - needs a plugin, not
a change to Meno.

- **A plugin knows the file.** It reads the format, says what each thing
  it found is, in the terms chemists use for it (a Mulliken charge, a
  donor-acceptor interaction's E(2)), and gives it in Meno's units.
- **Meno knows where it shows, how, and what can be done with it:** where
  it goes, how it looks, how it shows when pointed at, how numbers are
  written, the motion, saving, and the link to the drawing.
- **What Meno does something with has a form of its own; what it only
  shows comes in one general form.**
  - Meno's own forms: the atoms and their geometries (the frames), each
    frame's energy (the bars, a conformer set's shares), and what the
    calculation was - program, method, basis, charge and multiplicity,
    which a procedure run again needs.
  - Everything else is a *result*, in the general form below: partial
    charges, spin densities, NBO's charges, bond indices and
    interactions, the dipole moment, thermochemistry, orbital energies,
    vibrations.
- **A plugin gives data, never code.** Nothing it gives is run, or shown
  as markup. A molecule's results are saved in `.meno` with it, and open,
  shown as they were, where the plugin is not installed.

### Results

Each result says what it belongs to, and Meno puts it there:

| Belongs to | For instance | Shown |
|---|---|---|
| The molecule | the dipole moment, ΔG, ⟨S²⟩ | its chip: in its line, and all of them when pointed at |
| Each frame | an optimisation step's gradient | its chip, for the frame shown |
| Each atom | partial charges by scheme, spin densities, shieldings | pointing at the atom, under its element and number |
| Pairs of atoms | bond indices, couplings | pointing at the bond |
| A list | vibrations, orbitals, NBO's interactions | from the molecule's menu, under the molecule |

- **A value says what quantity it is,** in Meno's unit for it - an energy
  in hartrees, a charge in e, a spin population in e (signed, as a charge
  is), a wavenumber in cm⁻¹ (an imaginary one
  negative), a length in ångströms, a dipole in debye, a number, a text,
  a symmetry - and Meno writes it, the same way whichever plugin gave it.
  Any other gives its unit, and is written with it.
- **A symmetry is in standard notation** (2026-10-31): a point group
  (C2v, D3h, C∞v, D∞h) or a Mulliken symbol (A1, Bu, B1g, A', E'', Σg,
  Πu) - a value of a symmetry, a list's column of them, and the
  thermochemistry's point group. A reader writes its program's own
  spellings in it (a word for a Greek letter, a letter for ∞); Meno puts
  the case right whatever it was printed in - the first letter upper, the
  rest lower: "c2v", "C2V" and "C2v" are one - for display and for every
  comparison, a barrier's of its two sides' point groups among them.
- **A charged molecule's dipole is taken about its centre of mass**
  (2026-10-14). An ion's dipole depends on the point it is taken about -
  H3O+ moved 6 Å from the origin its program took it about reads 28.9 D
  there, 2.1 D about itself - and programs take it about different points
  (the origin of the coordinates, the centre of nuclear charge, the centre
  of mass). Its reader gives it as the program printed it, with its
  components (`vector`, in debye) and the point it was taken about
  (`origin`, in ångströms), and the centre of mass where the program
  printed one (`centre`); and the output gives each atom's mass where the
  program printed them (`masses`, daltons). Meno takes it again about the
  centre of mass (2026-10-31: Meno's rule, once kept by each reader) - the
  one printed, else the one those masses give at the output's last
  geometry, else the one the elements' standard atomic weights give
  (NIST's, lib/chem/isotopes: an interval's midpoint, an element with no
  stable nuclide its listed nuclide's mass) - and calls it *Dipole moment about the centre of mass*
  wherever it is shown, its origin then that centre, so that a workspace
  read again takes it nowhere else. A neutral molecule's is the program's
  own; so is a charged one's where there is no centre to take it about.
- **A list's row can point at atoms, a frame or a motion.** Pointed at,
  its atoms are marked; chosen, its frame is shown, or the molecule moves
  in it. A conformer set's vibrations are those of the conformer in sight:
  another brought in sight, the motion eases over to the same row of its
  own list, and one that none were worked out for stands still, its menu
  naming none. Vibrations are a list whose rows move the molecule - no arrows
  and no spectrum; its chip, the list under it and the mark of its notes
  stand still meanwhile, placed by its atoms at rest. Its columns are those the output holds: the reduced
  masses, IR intensities and Raman activities where it gives them, and
  no empty column where it does not (2026-10-14). These are what Meno can do with a row, and more come
  as Meno learns them: a surface, for an orbital's row.
- **A list that opens on a row keeps the rows about it** (2026-10-31):
  the ten up to that one, it among them, and the ten after - an orbitals'
  list, given in full and opening on the LUMO, keeps the ten virtual
  orbitals from it and the ten occupied below - and says so where it
  shows them: "rows 22–41 of 50". Read again, it is kept as it was.
- **Orbitals are listed by Meno** (2026-11-01; `lib/calc/orbitals.ts`). A
  reader gives each orbital as its program does - its spin (of both, a
  restricted calculation's, or alpha or beta), its energy in hartrees,
  its occupation, its symmetry as printed, and where it can, its surface
  as a promise - all of them, in the program's order; or, where the
  program printed only those about the frontier and left the rest out
  between them (xtb), those alone, each with its number as the program
  counts them (2026-11-02). Meno makes the lists:
  - one for each spin, from the highest down - by energy, where every
    energy is given, as a program may write them otherwise (a Molden file
    by symmetry block) - its energies in electronvolts and its symmetries
    where any is given;
  - the HOMO the highest orbital with an electron in it, named only where
    every occupation is whole and every energy is given; the others named
    from it ("HOMO−1", "LUMO+2") - by their numbers where they have them,
    so that one printed past those left out is named as it is, never by
    its place among those given, and none left out is made up - the list
    opening on the LUMO, or on the HOMO where no virtual orbital is given;
  - where no HOMO can be named - natural orbitals, fractional and with no
    energies - each by its number, with its occupation;
  - the HOMO-LUMO gap of a restricted calculation with a LUMO - the one
    after the HOMO, by number where they are numbered.
  A list a reader still gives itself, under the same name, is shown as it
  gave it. Of a job with excited states, the orbitals a reader gives are
  the SCF's - the ground state's - and so is the gap, labelled as any
  other's: nothing on it says "ground state".
- **Surfaces: one place for their grids and values** (2026-11-01;
  `lib/calc/grids.ts`). A grid Meno has a reader work out lies 4 Å past
  the atoms each way, its points 0.2 Å apart - farther apart, alike each
  way, only where it would have more than 729,000 points, as many as the
  readers' own grids had before at 90 to a side, so that a surface takes
  no longer to work out and send (`GRID_LAID_MOST`).
  Meno lays it about the atoms of the row's frame and gives it to the
  reader as it asks for the promise (`grid` in `ask`); the reader works
  its values out there. A surface is drawn first at 0.05 a.u. for an
  orbital - chosen, so that its lobes show apart - and at 0.002 a.u. for an
  electron density - a value in common use for the contour taken as a
  molecule's outer surface (such contours: Bader, Carroll, Cheeseman and
  Chang, "Properties of atoms in molecules: atomic volumes", J. Am. Chem.
  Soc. 1987, 109, 7968-7979); the chemist moves it on each. A grid says
  which it is (`quantity`), else its signs do. A value a program was run
  with (NCIPLOT's RDG) is the program's, and kept.
- **What the chip's line says:** a plugin ranks which of a molecule's
  results it says; Meno fits as many as the line holds, in that order,
  after what the calculation was and its energy. One ranked 0 - how the
  run went, "Run ended with an error" - is said however long the line
  (2026-10-13). So is what geometries that are no optimisation's are -
  "Relaxed scan · 5 points" (a rigid one "Scan"), "Reaction path · 21 points" (a Gaussian
  reaction path's points in the order of its coordinate, as its summary
  lists them) - none of them called optimised; and "Excited state ·
  energies not read" where an excited state was optimised, whose energies
  at each geometry are not the ground state's that the output also gives
  (2026-10-14).
- **Of a job with excited states, a dipole and charges say which state
  they are of** (2026-10-22): "Dipole moment, ground
  state", "Mulliken, excited state 1" - as the output says which density
  they were worked out from (Gaussian's "Population analysis using the SCF
  Density"; ORCA's dipole block's Method and State, and the root heading its
  relaxed density's population analysis). Before, the same words stood for
  either: Gaussian's TD optimisation gave the ground state's at the excited
  state's geometry, ORCA's its root's. Where the output does not say, they
  are left out. The orbitals are always the ground state's (the SCF's), and
  so is the HOMO-LUMO gap Meno works out from them: since Meno lists the
  orbitals itself (2026-11-02), the gap no longer says "ground state".
- **No colouring.** Results are seen by pointing at them; the look stays
  as it is.
- **Grouped and named by the plugin:** "Partial charges", "NBO".

### Asked for when wanted

A result can be too big to send with the rest - an orbital's values on a
grid, say. Any result, of whatever kind, can then be sent as a promise:
what it is, and a key to ask the plugin for it with. Meno asks for it when
it is wanted - its row chosen - and keeps it once it has it. Saved, a
molecule keeps every result it has, and every promise it has not yet been
given with where its output was, to be asked for from there.

### Tests

No program's output is committed (the maintainer, 2026-10-05); CI tests
Meno's side with data written by hand.

### In order

1. **3a.** The reader plugins: the worker, the environment, Settings'
   *Calculation readers* with the choice where they overlap, and cclib's
   (since then, the readers are in Settings' *Plugins* and the choice in
   *Files*).
   Geometries, an optimisation's steps, energies, and what the chip says.
2. **3b.** Vibrations.
3. **3c.** Results in the general form: what the calculation was in
   Meno's own, and everything else as results - partial charges pointed
   at, the dipole moment and thermochemistry on the chip, vibrations and
   orbitals as lists - with several plugins reading one output.
4. **Later.** Orbitals and densities drawn as surfaces, asked for when
   wanted.

## Stage 3, as built

Stages 3a to 3c, built in #143 and checked on a Mac and on Windows on
2026-10-05.

- **Readers.** A program's output is read by that program's own plugin;
  cclib (1.9rc1) gives a reading of its own where it is chosen. Settings,
  *Plugins*, adds a reader - asking first for the network - and takes it
  away again, its environment and its record with it; *Files* holds the
  choice where readers overlap. A kind of output is told by what its file
  starts with. The one chosen for that kind - the program's own plugin, by
  default - reads the output and gives the geometries and what the
  calculation was; each chosen to read it as well does, and each one's
  results are kept, its own.
- **Opening an output.** It opens on a canvas tab of its own, its last
  geometry shown, an optimisation's steps as its frames. With no reader
  added that reads it, Meno says which to add; an output with no geometry
  says so.
- **The general form.** What Meno does something with - atoms,
  geometries, each one's energy, what the calculation was - has a form of
  its own; everything else is a result belonging to the molecule, each
  frame, each atom, pairs of atoms or a list, its values quantities Meno
  writes or values with their own unit. A reader gives partial charges and
  spin populations, thermochemistry, the dipole moment, the HOMO-LUMO gap,
  each step's RMS gradient, the vibrations and the orbitals about the
  frontier.
- **Seen by pointing.** The chip says what the calculation was, its energy
  and the results ranked for it; its text pointed at, the molecule's and
  the frame's results stand above it. An atom or a bond pointed at a moment
  says its results on a card beside it, under its element and its numbers
  of each kind (*Atom numbers*, *On the card*). The molecule's menu opens each list
  under it: a row pointed at outlines its atoms, one chosen moves the
  molecule or shows its frame. A list opened with too little room below it
  glides the view until the molecule and the list are both seen. A chip
  stands only where its molecule puts it: opened at the window's edge, it
  goes past the edge rather than chase it, and moves with its molecule as
  the view moves (the maintainer, 2026-10-28: following the edge, it
  jittered). No colouring.
- **Vibrations** are a list whose rows move the molecule: the atom that
  moves most goes 0.3 Å, once every 1.2 s, eased in and out.
- **Found on Windows** and put right: the reader's tests read the samples
  in the system's encoding (now UTF-8, as the app does); a list long enough
  to scroll had its last column cut by its scroll bar, and its heading stood
  apart from its values (the heading is now the list's first row, held at
  its top).
- The wheel over a list zooms the canvas, as over the chip; scrolling a
  list with it waits until it is missed (the maintainer, 2026-10-05).

## Stage 3d, planned

Orbitals and densities drawn as surfaces. Agreed with the maintainer on
2026-10-05.

### The tools that make environments

- **Fetched when first needed, both of them.** uv and pixi are each
  downloaded the first time an environment needs it, the version and its
  hash pinned in Meno, under the network's consent for that environment.
  Neither is bundled: either alone needs the network, and
  bundled, every update of Meno carried it again (uv was 37 MB of a 54 MB
  app).
- **uv** makes the environments PyPI fills, as now: the chemistry worker's
  and cclib's.
- **pixi** makes those that need conda-forge's builds - PySCF for
  Windows among them - from conda.anaconda.org (free of
  Anaconda's terms, which cover its own channels). A conda environment
  is started with its activation, as Windows needs for its libraries.

### Surfaces

- **A grid is a kind of value** a result can carry: an origin, three
  axes and the number of points along each, and a value at each point. A
  list's row can carry a surface, as one can carry a motion: chosen, Meno
  draws it.
- **Drawn by Meno.** The surface where the grid takes a value (marching
  cubes, worked out off the main thread), its shape changing into the next
  one's as the value, or the row, changes. An orbital's two phases in two colours, a density's in
  one, seen through - a lobe behind another, of either phase, showing
  through it as it lies (since 2026-10-11: before, the positive
  phase was laid over the negative wherever they crossed on the screen).
  A picture made of the molecule - copied or exported - shows the surface
  as the canvas does, and is as large as its lobes reach (before, pictures
  left surfaces out).
  The colours are the chemist's to choose in Settings;
  at first a muted blue and orange. The value is set by a slider under the
  list, the surface following it.
- **Asked for when wanted.** Any result, of whatever kind, can come as a
  promise: what it is, and a key to ask for it with. Meno asks the plugin
  for it when it is wanted - its row chosen - sending the output's text
  again, the plugin keeping nothing between. Saved, a molecule keeps the
  results it has been given and is showing; a promise not yet given is
  kept, with where its output was, to be asked for from there.

### Where grids come from

- **Cube files**, which the programs write themselves (Gaussian's cubegen,
  ORCA's orca_plot and others): read by a reader that comes with Meno - no
  download - under the same contract as the plugins, and as easily taken
  out. A cube's molecule comes with its grids as a list of surfaces.
- **The PySCF plugin** (Apache-2.0), in a pixi environment: orbitals and
  densities worked out on a grid from a Molden file, read and worked out
  by PySCF - each grid a promise.
  No GPL library (iodata, gbasis).
- **WFX files**, read by Meno itself: each orbital worked out from the
  file's own primitives (`lib/calc/wfx.ts`).
- **Gaussian formatted checkpoints**: the Gaussian interface gives the
  file's basis and orbitals whole, in Meno's form of a wavefunction, and
  Meno works out each orbital on its grid itself - once it has found the
  orbitals a list offers orthonormal over that basis, which catches a
  basis converted wrong in a molecule, though not every such mistake
  (docs/PLUGINS.md, *Gives a wavefunction whole*).

### In order

1. **3d-1.** The tools fetched when first needed; pixi beside uv.
2. **3d-2.** Grids, promises, surfaces, the value's slider, the colours in
   Settings, and cube files.
3. **3d-3.** The PySCF plugin.

## Drawing style

- **Styles of the user's own** (the maintainer, 2026-10-15: "in both 2D and
  3D, I can't add new styles of my own"). *Save as style…*, under the
  presets in a workspace's Drawing style or Settings', keeps the style as
  it is set as one of the user's own, named, in Meno's settings - not in a
  workspace - and offered below the built-in presets in every workspace,
  marked *Your own*. A right-click on a style duplicates it into the user's
  own, exports it (*Export style…*, FILE-IO.md, *What a .meno holds*), and
  renames or deletes one of theirs; the built-in ones are only duplicated.
  A workspace drawn in an own style carries the whole of it
  (`StyleChoice.own`), so it opens the same where that style is not: there
  it is offered as *In this workspace*. An own style is known by "own-"
  and a random UUID, so that one carried from another computer is never
  taken for one made here; and where the workspace's copy is not the
  user's own of that id as it is now - changed or renamed since - it is a
  card of its own too, the one chosen, and picking or renaming the user's
  acts on theirs alone. Style files opened together are asked about in
  turn. Styles in 3D follow the same rules (*Styles in 3D*, *A workspace's
  styles in 3D*).

Planned on 2026-10-14 from the maintainer's decision, to be built in one
pull request (`agent/style-one-per-workspace`): the change of style and
what it converts, the style's place and its card, and the molecules in
3D.

- **One style to a workspace.** The page's unit is the bond. A bond is 1.8
  units (`NOMINAL_BOND_LENGTH`) in every style, and the style says how long
  it prints (`bondLengthPt`), so a point is 1.8 / `bondLengthPt` units
  (`pointPx`): 0.125 in ACS 1996's 14.4 pt, more in a style of shorter
  bonds. Every structure in a workspace is drawn in its one style; no
  structure has a style of its own.
- **Fixed as the workspace is made.** A new workspace takes the style
  Settings has then, and keeps it; Settings' style is for new workspaces
  only. The fallback that let a workspace without a style follow Settings
  as it changed (`docStyle ?? drawingStyle`) goes: `style` is always set,
  in the document, the store and the saved file.
- **Settings changed while it is open: asked** (the maintainer,
  2026-10-19). A drawing style changed in Settings - another preset, or
  any value of it - or the 3D styles in their roles, while a workspace is
  open and not drawn in them, is offered to it by a question over its
  canvas, *Settings has a new style*, naming what differs: "Drawing: this
  workspace is drawn in ACS 1996; Settings now has RSC", "3D: this
  workspace shows Ball and stick and Space-filling; Settings now has …" -
  and where two 3D styles of one name differ, the setting that does, by its
  name in Settings ("Ball and stick (Hydrogens on carbon: Hidden)").
  *Apply to this workspace* (highlighted as it opens; Enter gives the
  highlighted answer, and Tab goes to the other, the highlight with it -
  so for every question of this kind) takes them as one step to
  undo - the drawing style as a preset chosen in its card is, its bond
  eased in; its two looks as a slot's style is, its molecules eased over,
  its light its own; *Keep its style* - and Escape, or a press elsewhere -
  leaves it as it is. Asked in each workspace open, each its own answer,
  when it is in front - never in Settings itself, and never over a talk:
  it waits for the workspace to be in front after it. Asked once a
  change: kept, it is not asked again until Settings' styles change
  again. A workspace opened in a style of its own - someone else's, or
  saved in another - is never asked for that alone: only a change made in
  Settings while it is open asks (`styleOffer.ts`, `SettingsStyleAsk`).
- **Taken from its Styles card** (the maintainer, 2026-10-27). Wherever a
  workspace's styles differ from Settings' - its drawing style, or its 3D
  styles in their roles - its *Styles…* card shows *Use Settings' styles*
  under its words, coming and going eased as they differ or not. It does
  what *Apply to this workspace* does: those that differ taken as one step
  to undo, eased. A workspace opened in another style is offered it too:
  the card is opened to change its styles (`settingsDiffer`,
  `DocumentStylePanel`).
- **Opened, drawn in its own style at once** (2026-11-05). A workspace's
  3D styles come with its molecules as it opens: with nothing drawn in 3D
  before they came, there is nothing to go over from, and its molecules
  are made in them at once - not made in the style the canvas had and
  eased over, each made again at every step and its hollows worked out
  twice (Workspace/style3d `styleGoesOver`). A change of style on a
  canvas with molecules on it is eased as before.
- **A change of style is one command,** from the canvas's Drawing style
  card, and it changes the whole scheme by one ratio (the maintainer,
  2026-12-26: the gaps, the arrows and the words grow or shrink by the same
  ratio as the structures, so that a scheme looks the same at another
  size; in place of the ruling of 2026-10-14 that they keep their size in
  pt). The ratio is the new bond's length in pt over the old one's: Nature
  to ACS 1996, 14.4 / 10.8. The page's unit is the bond, so a page with
  anything drawn on it - a structure, an arrow, a "+", words, a cycle, an
  orbital, a shape, a molecule in 3D, a workflow's step or set
  (`holdsDrawn`) - keeps every place and size it has in units, and what it
  has in points is changed by the ratio:

  | On the page | What it does | Why |
  |---|---|---|
  | A structure in 2D, a stack's records, abbreviations, electron arrows | its places in units kept: by the ratio; its labels and lines are the style's own | the bond is the unit |
  | A molecule in 3D | its place, height and turn kept: by the ratio | 1.5 Å is a drawn bond in every style |
  | A reaction arrow | its place, length and bends kept: by the ratio; its head, weight and stroke are the style's as it is drawn, or its own where it was given them; drawn out for its words, it is as long for them as before, and they are in the lines they were in - by a little longer or shorter where the new style's typeface is wider or narrower | it is as many bonds long as it was, and the gaps on either side of it are |
  | A "+", a cycle, an arrow between atoms, an orbital | kept: by the ratio | part of the scheme |
  | Words, captions, compounds' numbers, a table | their place, the width given them and a table's columns kept: by the ratio; their size in pt times the ratio (below) | they fill as much of their arrow or their column as before |
  | A shape | its corners kept: by the ratio; a rectangle's rounded corners, held in pt, times the ratio; a line 1 or 2 pt wide stays so, one as wide as the bonds is as wide as the new style's | the scheme's box fits it as before; a line's width is a pen, as the bonds' is |
  | Handwriting | its strokes kept: by the ratio; its pen as wide as before | it lies on what it was written over |
  | A picture, a PDF, a text's sheet | kept: by the ratio | beside a scheme they are part of it: with their own size in print they would run into it, or into each other, as it shrinks |
  | A slide, a conversation's frame | kept: by the ratio | it frames what it framed |
  | A workflow's step and set | kept: by the ratio | its cards are drawn in units |
  | A print frame | as large as its paper, in units times old over new, under the same middle of its top edge | paper is paper; what is on it is laid from its top, so a scheme at the top of a page stays there |

  On a page with nothing drawn on it - PDFs being read, pictures, texts,
  slides of them, handwriting - there is nothing the style draws, and all
  of it keeps its printed size and its place: a PDF is read at the size it
  is printed.
- **Which size words have.** A style states a size for its labels, and none
  for words. Words given a size by hand have it times the ratio. Words
  given none were at the old style's labels' size, and are at that times
  the ratio, as their own - Nature's 6 pt, 8 pt in ACS 1996, whose labels
  are 10 pt: at 10 they would be a quarter longer for their arrows than
  they were drawn to be, and go into more lines or over what stands beside
  them. Words that come to the new labels' size are given none again, so
  that going back leaves them as they were (`wordsBy`). A label's letters
  are always the style's.
- **About the middle of the view.** A point is as large on the screen before
  and after, so the scheme grows or shrinks there by the ratio it prints
  by. In the document nothing moves; the view alone has a middle to choose,
  and it is the view's own: what is looked at stays where it is, wherever
  on the page that is, and the camera's zoom alone is changed - with the
  command, its undo and its redo (`FollowStyle`, `stillPoint`). On a page
  with nothing drawn the view goes with the page, and all of it holds still.
- **PDFs and texts at their own point.** A PDF's pages and a text's sheet
  were drawn at ACS 1996's point in every style (`POINT`, 1.8 / 14.4). Each
  now keeps the point it was laid at (`point`, units in a point: lib/pdf/layout
  `pointOf`): one put on the page takes the workspace's (`pointFor`), and a
  change of style on a page with nothing drawn on it multiplies it by old
  over new, so a PDF being read keeps its own size in print; beside a scheme
  it keeps its point, and is larger or smaller with the scheme. Its
  icon, its name's room, the gaps between its pages and what is carried out
  of it (a picture, words) are laid at it too. A PDF or a text from before
  keeps none and stays at `POINT`, as large as it was.
- **One undo step.** The style and the converted page go together, in one
  edit ("drawing style"). A preset chosen is one step and does not jump:
  the new style is taken at once but its bond's length and its labels' size
  ease from the old ones, the words' sizes with them, as one movement,
  over `DURATION.move` (`EASE`), each frame converting from the page as it
  was, coalesced, the preset itself set as the ease ends (the command
  centre, 2026-10-14). A slider in the card
  converts live at every tick, always from the page as it was when the drag
  began (the starting style to the current one, never tick upon tick, so no
  error builds up), and the ticks coalesce into one step as it is let go.
  Nothing jumps on release; undo gives the page back exactly as it was.
- **Pasted from a workspace in another style.** A copy's record
  (`meno-structure`, version 2 since electron-pushing arrows became
  relations) carries its style's bond in pt.
  Pasted where that differs, what it carries is changed as above by the
  ratio of this workspace's bond to its own: a scheme, or a part of one, by
  that ratio whole, its words' sizes too; pictures, PDFs and texts copied
  alone keep their printed size, about their middle. A template put down
  and a drawing opened again from an Office document go the same way. A
  record without it pastes as it is.
- **Labels are the style's.** Of a page changed so, a structure's labels
  alone go by another ratio than the bonds - 6 pt on 10.8 in Nature, 10 on
  14.4 in ACS 1996 - as a journal states them: a label may come up to a
  quarter of its size closer to an arrow drawn right up to it.
- **Exports.** `exportPxPerWorld(style)` stays the style's bond at 96 px to
  the inch over 1.8. A unit prints `bondLengthPt` / 1.8 pt, so page objects
  export at their sizes in pt and structures at the style's bond: after a
  change, a scheme exports larger or smaller by the bonds' ratio, all of it.
- **Office re-edit.** A structure placed in Word or PowerPoint keeps its
  record, now with its style. Opened from the document again, it opens in
  that style - not Settings' - so its picture comes back as it was. A
  record without a style opens in Settings' style, fixed into it then.
- **Files from before** (pre-alpha: no shims, the break noted).
  - A workspace saved without a style takes Settings' style as it is
    opened, kept from then on, without marking the tab changed. It looks
    different from when it was drawn if Settings has changed since.
  - A PDF or a text's sheet laid before keeps ACS 1996's point, so in a
    workspace of another style it prints as large as it did - not at its
    own size - until the style is changed and back, or it is laid again.
  - Copies made before carry no style and paste unconverted.
- **Magnified display, later.** A per-object display state (100% being true
  size, an "n%" mark, Back to 100%): a transform after the layout in 2D and
  after `solidOf` in 3D that never enters the document's units, Å readouts
  or writers. A change of style keeps each object's magnification: the
  conversion moves an object's middle and leaves its factor alone.
- **The functions.** `restyle.ts`: `bondPtOf(style)`; `restyled(parts, k,
  about = { x: 0, y: 0 })`, which changes whatever page parts it is given -
  a whole document or a copy's - with k the old bond over the new, units in
  a point after over before, and gives them back unchanged where k is 1;
  `wordsBy(words, k, from, to)`, words' sizes, the labels' going from `from`
  pt to `to`; `restyledDocument(doc, style)`, both, for the command. The
  store's action keeps the document as a slider's drag began and converts
  from it at each tick.
- **Tested by** a scheme of four rows from each built-in style to each
  other, nothing lying on what it did not before, and back (to 1e-9;
  `styleScheme.test.ts`); its gaps and arrows as many bonds long as
  before; a print frame as large as its paper; a page with nothing drawn on
  it printed as it was; undo exact; a slider's ticks converting from the
  start; the ease's bond, labels and words going together; a paste across
  styles.

## Hidden chips

The chip under a molecule in 3D is in the way of a figure at times. Its own
menu hides it (*Hide*, last), and the molecule's shows it again (*Show chip*,
there only where it is hidden) - of every molecule selected with it, where the
menu is on a selected one. It fades out and in, and nothing else on the page
moves: what stands keeps its place, words under the molecule too. New things
are put beside it, and new words under it, with no room kept for the chip.

Hidden, it is not drawn at all: not while its molecule is pointed at, as a
single geometry's else is. The chip of a stack is the stack's, hidden for all
of it; of a stack laid out as a grid, each molecule's is its own. The chip
that superposed structures share is hidden for them all from its menu; one
structure's own chip alone from that one's, the others staying where they
hang, and the shared one is seen while any of them has not its chip hidden.

It is the molecule's (`chipHidden`, docs/FILE-IO.md): one step of Undo each
way, kept with a copy, as its frames change, and as it is made again from its
drawing.

## Magnified display

Planned on 2026-10-16 (agreed by the maintainer on 2026-10-14 as a special
state, for 2D and 3D alike), and approved with its three choices as
proposed on 2026-10-16: the magnifications below, a 3D molecule made from
a magnified drawing taking its magnification, and a selection's objects
each about its own centre. Molecules in 3D built first
(`utils/magnified`), then structures in 2D.

**What it is.** A structure in 2D, or a molecule in 3D, may be *shown* larger
or smaller than it is - 100 % being its true size - without changing the
workspace's one style underneath. It brings back a bigger and a smaller
structure on one slide without mixing styles: the workspace's style still
says how long a bond is; the magnification says only how large this one
object is shown.

- **A display transform, per object.** It is held on the object, never in
  the style and never in k (the style change's factor, *Drawing style*):
  - a structure in 2D is held where it is shown - its atoms k times as far
    apart, about the middle of its box - and every atom of it says
    `magnified: k`, in the workspace's file too; it is laid out in the
    workspace's style with every length k times over (layoutStructures
    `magnifiedOptions`): lines, labels, wedges, marks and the gaps between
    them all scale together, as a zoomed copy of it would. (Planned at
    first as true places drawn through a transform; held as shown instead
    on 2026-10-16, so that the pointer, the selection, snapping and the
    page's boxes, which read where atoms are, need nothing new.)
    **All chemistry reads it at its true size**
    (lib/chem/magnified2d `atTrueSize`, in `writeMolfile`): MOL, SD and
    RXN files, a copy for another program, what a plugin or a job is
    given and so a workflow's inputs, the drawing a 3D structure rises
    from - a magnified drawing writes the very same MOL file as it does at
    100 %. Every structure says one magnification: an edit that leaves a
    structure saying several - two joined - gives it the one most of its
    atoms say;
  - a molecule in 3D carries `magnified: k`, applied after `solidOf`, about
    the molecule's own place: it is shown k times as large and stands k
    times as high (`poseOf`'s `scale`, `heightOf`, `reachOf`; on the canvas
    its turned group scaled, the lines round it as wide as it is shown, the
    widths in pixels of its highlights as they are). Its ångströms stay
    true - measurements, writers and Fit's units are untouched.
  Each kept with the object, in the workspace's file and in a copy.
- **Edited as at its true size.** What is drawn on a structure shown
  magnified - a bond, a chain, a ring - is drawn k times the style's bond
  long, as the rest of it (`bondLengthFrom`); what lays out by itself - a
  label drawn out, Clean-up, a group shown as a label - is done on the
  structure at its true size and shown as large again about the same
  middle (utils/trueSize `editAtTrueSize`): an edit at k is the same edit
  at 100 %, k times as large (tested, edit by edit). A drag moves it as it
  is shown. Joined to another structure, the one drawn from keeps its
  magnification and the other takes it; split, each part keeps it; pasted,
  it comes as large as it was copied. A stack's records share it.
- **What the page knows of it is what is shown**: hover, the selection's
  frame and handle, Fit, free places for what is opened or pasted, guides
  and snapping, a set round it, a slide over it - each from its shown box.
- **Exports follow what is shown**: pictures (PNG, SVG, the Office picture
  and its EMF), copies as pictures, a talk, a render *as the canvas draws
  it*. A structure file (MOL, SD, RXN, PDB, a plugin's writer) holds the
  structure as it is, at true size: magnification is not chemistry.
- **A style change keeps each object's magnification**: it is converted as
  the page is, its `about` moving with its structure, its k as it was.
- **Rising into 3D**, a magnified drawing's structure is made at its
  magnification, so it rises at the size it is shown.
- **No jumps** (*No abrupt changes*): a change of magnification is one step
  to undo - a drag along the mark's run of them one - and what is shown
  goes over to it eased, about `about` (a molecule's on a log scale, as the
  look's change is timed). A result set a molecule no longer fits as large
  is laid out again in the same step.

**How it is set (proposed).**
- In the right-click menu of a structure, a molecule in 3D, or a selection
  holding some: *Magnification*, one row saying how large it is shown
  now, which eases open to 50 %, 75 %, 100 %, 125 %, 150 %, 200 % and
  300 %. A selection's objects each take it, about their own centres.
- While one is not at 100 %, a small mark at its top right - *150 %* -
  shows on hover, while it is selected and while the mark is in use; a
  press on it eases the same choices open under it - 100 % among them, the
  one shown in the accent colour - and a pick sets it and eases them shut
  (`MagnificationChoices`); a drag along
  it sets the magnification freely, 25 % to 400 % - doubling every 120
  pixels to the right, halving to the left, in whole percents - eased as
  it goes, one step to undo when let go. It stands on the top edge's
  level, 4 screen pixels right of the corner - of a structure in 2D, of
  the furthest right its ink reaches at the top (PDF.md, *Read from a
  figure*). Where the object also has a
  notice (*A thing's notice*) - a molecule's, or a structure's read from
  a figure - the two stand in one row, the notice's mark first:
  the sign rises from beside the corner into the mark's row, its middle
  level with the mark's, and the mark stands past it by the sign's room
  (21 page pixels) and its own 4 screen pixels, neither over the other at
  any zoom (`utils/cornerMarks`). The sign stands there for as long as the
  object is shown magnified, whether or not the mark shows, and eases
  there and back as the magnification is set or put back to 100 %. The
  selection's 3D button keeps clear above the row (EDITOR-2D.md, *What is
  done to a selection*).

**Built in one pull request, in two stages**: first molecules in 3D (the
transform after `solidOf`, the page's boxes, the menu and the mark, export),
then structures in 2D (a magnified structure drawn by the same layers in a
group scaled about its `about`, presses taken back through it, the page's
boxes, export). Tests at each: the transform and its inverse, editing
through it at the workspace's bond length, a style change keeping k, true
size in structure files, the shown size in pictures, undo.

## Drawing resolution

How finely the canvas is drawn: Settings, General, *Drawing resolution*
(the maintainer, 2026-10-17, from a comparison of the choices on 100 % and
150 % screens).
- **2×**: twice as many pixels each way as the canvas's size on the page,
  whatever the screen. The sharpest; on a screen that shows things once
  (100 %) the graphics card draws four times the screen's pixels.
- **Matching the screen** (the default since 2026-10-21, the maintainer; a
  choice saved before is kept, whichever it is): as finely as the screen itself shows things -
  once at 100 %, 1.25 at 125 %, 1.5 at 150 %, twice on a Retina screen -
  never finer than twice. Nothing is scaled between the canvas and the
  screen, so thin lines do not shimmer as the view moves; followed as the
  window goes to another screen.
- **1×**: once, whatever the screen: the lightest.

The comparison (2026-10-17), drawn and then shown on a screen as a
compositor shows it, against a drawing four times as fine: 1.25 times was
the least faithful on either screen; on a 100 % screen, 1.5 times was no
sharper than once and shimmered nearly twice as much as the view moved, a
3:2 scaling; on a 150 % screen, 1.5 times - its own - was sharp and still.
Hence the screen's own as the middle choice rather than a number.

The choice applies at once. Everything on the canvas that depends on its
pixels reads them as it is drawn: PDF pages' tiles, a text's or a
Markdown sheet's letters, molecules in 3D (how round their balls are drawn,
their shade and their key light). A line's least width, picking and the
pointer's reach are in the screen's own units and do not change. Pictures
made of the drawing - exported, copied, rendered, a talk's - are drawn at
their own sizes, whichever is chosen.

## Drawn by WebGL

What is placed on the page is drawn by WebGL, with the page, rather than
laid over it in HTML (LOOK.md, rule 7): a page of 283 molecules in 3D held
some 14 700 elements in their chips alone, and laying them out again at
each frame of a zoom held it to a frame every 0.6 s (2026-11-05). What draws
it, in `features/Workspace/pageGl/`:
- **Its lengths** (`units`): in page pixels - a screen pixel at the zoom a
  canvas opens at (utils/pageScale `PAGE_PX`) - so all of it grows and
  shrinks with the page, its lines too. A line thinner than one device
  pixel is drawn one device pixel wide and as much fainter (`thinLine`):
  thinner and fainter far out, as a smaller picture of it would be. The
  drawing's lines - bonds, hashes, the caps where they meet, aromatic
  rings, pluses and reaction arrows - take the same rule: none is laid out
  wider than the drawing makes it at any zoom, and once a bond is thinner
  than a device pixel the drawing is drawn as one ink, its lines a device
  pixel wide at least and all of it - wedges and labels too - as much
  fainter as a bond is (components/drawnInk); a plus or a reaction arrow
  by its own line, painted once as well. Its parts overlap at atoms,
  in double bonds, where a wedge meets its bond, so while it is fainter
  each pixel of the drawing's ink is painted once (the first to reach it
  leaves its depth there, turning the rest away): never darker where its
  parts meet, nor where two structures cross. The gap where a bond passes
  behind another scales with the page as well, two of its line widths
  either side at every zoom. The page's other lines - a shape's (its
  dashes along it, its fill as it is), a mark's box, a guide, the line
  from a slide to the next - take the same rule: a device pixel wide at
  least and as much fainter, each widened about its middle line in its
  shader (components/drawnInk `thinStroke`); not painted once by depth
  as the drawing is - a shape's line and a box's outline meet themselves
  edge to edge, and where a guide's tick crosses its end that corner is
  a little darker while it is faint. Pictures of the drawing -
  SVG, PDF, EMF, PNG at a size - are not the zoom and keep their own line
  widths. A control - a port - is its page pixels too, no more than its
  share of what it belongs to, and scaled with the page at every zoom
  (`Control`).
- **Boxes and rings** (`PageShapes`): one instanced quad each, its shape
  worked out from its distance to its edge in the fragment shader -
  rounded corners, a line inside the edge as a CSS inset ring is, solid or
  dashed - so that thousands are one draw call, smooth at any zoom; the
  zoom told to the shader each frame, nothing packed again for it. They
  are packed into the arrays they had while those have room; where more
  come than those hold, the geometry is disposed before its new arrays
  are put in, so that every shape is drawn, not only as many as it was
  first drawn with (`fillShapesGeometry`).
- **Words** (`PageTexts`): in IBM Plex Sans, the files the app's HTML is set
  in - Regular from its TrueType file and Medium from IBM's WOFF of it, the
  forms troika reads - in batches (components/textBatch); each placed by
  its anchor and cut with an ellipsis past its width, how wide measured as
  the app's text is measured (`textWidth`), so that what holds it is sized
  in the same render it is drawn.
- **Icons** (`PageIcons`): the steps' kinds and states and a warning, drawn
  once into an atlas as the page's HTML draws them (workflow/icons,
  Heroicons) and tinted as each is drawn; a part with icons of its own
  adds them (`addPageIcon`).
- **What the pointer is over** (`PageHits`, `usePageHits`, `useHitAt`): each
  part names the places that take the pointer - a rectangle, a circle at
  the size a hand takes it, a band of screen pixels along a frame's edge -
  and they are asked before anything else on the canvas, the topmost
  first, as the page's HTML was over the molecules and the drawing: a press
  or a move on one is its own. Among circles that both reach the pointer,
  the nearest; a frame's corner over the sides it joins. A drop asks the
  same (`useHitAt`) where HTML asked `elementFromPoint`.
- **Filled shapes** (`PagePolys`): a few polygons - a chip's energy
  profile through many frames - triangulated again as they change.
- **What is placed by what moves** (`PagePlaced`, `usePlaced`): a
  molecule's or a stack's frames chip, hanging below what it is of as that
  turns - every one drawn at once, each where its anchor is at each frame,
  drawn again only where one moved, came or went. Its words go with the
  page's below the size they are read at; one that works the page goes
  while a talk is given (docs/PRESENTING.md); one opened is drawn over all
  the rest of the page's WebGL - its neighbours' words, R and S beside
  their molecules - as its HTML was laid over the rest.
- **The frames chip** (`liveChip`, components/useFramesChip): shut, pointed
  at and opened - a set's bars, on whole device pixels, or one profile
  through a long run of frames; its slider; what its calculation was and
  found; how it was made, folded under a chevron - laid out as its HTML
  was, in page pixels, and opened the same way (theme/opening). A press on
  its bars or its slider shows the frame under it, a drag goes through
  them; one on its dot (*As its search goes on*) shows the lowest, and
  its tip opens over the dot as it is pointed at. Its words are copied
  from its menu (Copy, Copy energies), as no
  words on the page are selected; opened, the workflow's ports under it
  are not drawn. What goes under it - a list of results - is
  HTML still, a control, as far down as the chip is tall.
- **A conversation's card** (`conversationCard`, `conversationCardParts`,
  drawn by `conversation/ConversationFrames`): what was said laid in
  lines at the card's width, by the same rules as the other words on the
  page - a question in a light ground against the right, a reply's
  paragraphs, lists and `inline code` (Plex Mono), a tool call on one quiet
  line, and, last, the changes waiting with their Keep and Discard chips -
  its total height, and the part of it a scroll offset shows. The card lies
  against its frame's right edge, 432 page pixels wide (9 bonds), the
  frame's height less its padding; the ask field at its foot (`askField`,
  typed into a real field unseen: `PageAsk`) takes 44 page pixels at
  least, growing to four lines, and the history the rest. A line, a ground or a
  chip at an edge that more lies past fades over one line as it nears it,
  never cut in two; its words scale with the page at every zoom, and come, go
  and grow by `cardWords` (docs/LOOK.md, *Motion*). It is scrolled by a track, *Earlier*
  and *Latest* chips and keys (`conversationScroll`), never by the wheel:
  no region of the page hears one, so a wheel over the card zooms. The
  frame always holds the card (`framedForCard`: at least `FRAME_LEAST`, its
  top and right edges kept, as it is put down, sized and opened, drawn
  eased to it as a set's frame is - `useShownFrames`); the card's room is
  never scope (`inScope`), what a conversation puts down goes left of it
  (`placingFrameOf`), and a structure, molecule in 3D or picture let go
  with its middle on it is eased off, to the left, in the gesture's step
  (`workflow/fitFrames` `cardsCleared`, part of `framesSettled`).
- **A workflow** (components/Workflow2D): its steps' cards shut
  (`cardFace`) - who does it, what and how, its state in words and an icon
  turning while it runs, a log's last line in Plex Mono and a bar of how
  far its jobs are - at every zoom, scaled with the page. A set's tab says its name and count in page
  pixels at every zoom, scaled with the page as its frame is - laid out as their HTML was, and drawn on under a card
  opened (HTML still, the one HTML on the page), which alone fades in over
  it and out off it, so the card is never paler as it opens or shuts; what
  its card says that a chemist copies - a failure, a program's line -
  copied from its menu. Its sets' frames and tabs (`FrameTabs`): the tab
  drags it, its sides and corners size it (never smaller than its members' room, a side dragged out
  kept where it is let go: the maintainer, 2026-11-27; until then, from 2026-11-11, never sized by hand), two presses on a chemist's
  set's tab write its name anew where it stands (`PageField`): drawn in
  its own size and weight, in a white box, with its caret, what is
  selected and what an input method is composing underlined; typed into a
  real field laid unseen at the caret, so that keys, the input method's
  candidates beside the words, pasting, undoing and a screen reader are
  the system's own - Enter or a press away keeps it, Escape leaves it as
  it was; a tab's words start as far from the frame's left edge
  as its icon stands from its top, a conversation's and a set's alike
  (`TAB_INSET`); what a set holds (a summary, a table, a chart) is
  HTML still, inside its frame. Its ports (`ports`): rings that grow with the
  page at every zoom, lit where a wire being drawn may join them, a wire let
  go on one found by its shape. A set's frame, while something is held,
  showing what letting go would do (`frameSign`): its edge and a wash in
  Meno's colour, or its edge dashed, in page lengths. And its small marks
  (`workflowMarks`): an Enumerate step's positions, a structure's number
  with how it was made in the tip. Frames under cards
  under chips under ports, all over the molecules, as their HTML lay.
- **What a step asks** (`questionCard`, drawn by components/QuestionCard2D):
  a card under the step's (WORKFLOWS.md, *A step that asks*), over the steps'
  cards and under the molecules' chips. Its rows' structures are drawn by the
  drawing's own layers, before every molecule in 3D (components/
  CardDrawing2D); an open row's choices are HTML over it.
- **Measurements' values** (`valueChip`, `valueChips`, components/ValueChips3D):
  each a chip as its HTML was - white at 90 %, the page's hairline round
  it, its number in Plex at 11 page pixels on an 18 px line, 6 px either
  side, round at its ends, two soft shadows - drawn by the shapes' shader
  and the words' batches above; its line goes over to the highlight's blue
  as it is pointed at or typed in, over 150 ms. Every molecule places its
  own each frame (utils/molecule3d `valueSpots`); once all have, one
  drawer parts those that run into one another and draws them all, over
  the molecules and under the page's other WebGL. The pointer finds a
  value by the box it was drawn in; a fit takes them in. A value being
  typed is its chip in HTML at its place, holding the field; what reads
  the page aloud is given the values as a list, unseen. A picture of molecules in 3D draws them with the same code
  (render3d), once their letters are set.
- **The hover tip** (components/PageTip): not placed on the page, it may be
  HTML (LOOK.md, rule 7) - one for all of the page's WebGL: what a mark
  says, why a chip's bar did not finish, under what it is about or over
  it, kept where it can be seen. It eases in as the thing is pointed at
  and, the pointer gone, fades out where it stood with its last words over
  Meno's quick time (as `meno-fade-out`) before it goes - pointed at again
  meanwhile, it is whole again from where it had faded to; pointed straight
  at another thing, the new tip takes its place and eases in, never two at
  once. It goes with what keeps it: a molecule deleted, its tip with it.
  It never takes the pointer.

## Styles in 3D

Built on 2026-10-10. The maintainer's ruling: a molecule in 3D
has two looks, a thin one and a thick one, and goes from one to the other
in a single step - seeing a molecule as ball and stick and as
space-filling side by side is better science than either alone.

- **A list of styles.** Ball and stick (the 3D viewer's look, Meno's
  first), Glossy, Outlined, Print, Pastel, Model kit, Sticks and
  Space-filling. Each is set on its own in Settings, under Molecules in
  3D, every setting in every style (none is hidden or fixed by a style;
  one another setting makes moot is greyed out while it does): whether it
  draws balls and sticks, sticks alone or space-filling, ball size, bond thickness, its sticks in one colour or
  coloured by their atoms, its lines, the surface, whether the hydrogens
  on carbon are shown, and its atoms' colours. Changes are kept per style,
  marked, and taken back one at a time or all at once.
- **Lines** (the maintainer, 2026-10-15: "its mark is the lines"). A
  style may draw a thin line round every ball and every stick - in the
  molecule's own units (the maintainer, 2026-10-15: "the outline's
  thickness to change with zoom"), set in ångströms and shown in Settings
  in picometres, so that it grows and shrinks with the molecule as the
  balls and sticks do; thinner than a device pixel, it is drawn a device
  pixel wide and as much fainter, so that far out it fades rather than
  shimmers (pageGl/units `thinLine`) -
  and in a colour of its own - and fade
  what lies further back in a molecule toward the page, from none to
  strong, so that its front reads first: nothing at the front, growing
  smoothly toward the back, at most 70% of the way to the page. The line
  is each ball and stick drawn again, only its back, pushed out along its
  normal by the line's width (utils/outlineMaterial): it shows round every
  edge, and where one part passes in front of another. It shares the
  balls' and sticks' own instances, so it costs the GPU their triangles
  again and the CPU nothing however many there are - measured on 10 648
  atoms and 30 492 bonds, 14.0 ms a frame with no line and 16.4 ms with
  one, its balls drawn coarser past 2000 atoms (19.7 ms as smooth as the
  balls). A pass over the finished picture finding its edges was set
  aside: it would draw lines round the page's drawing as well, and needs
  the scene drawn again for its normals.
- **Lines on the balls** (the maintainer, 2026-10-15: "the cross lines").
  A style may draw great circles on its balls - two or three, crossing as
  a globe's equator and meridians do, about the molecule's own axes, so
  that they turn with it and lie the same way on every atom - on every
  atom's ball, every one's but hydrogen's, or carbon's alone, in the same
  units as the outline - so the two keep their proportion at any zoom -
  and in a colour of their own. They are worked out
  in the ball's shader from its normal, which in the molecule's frame is
  the ball's own (a ball is never turned on its own): no geometry, and
  nothing on the CPU for each atom.
- **Ball sizes** (the maintainer, 2026-10-15). Ball and stick's balls
  are a fifth of each atom's van der Waals size, Outlined's 15%, and the
  other balls and sticks' - Glossy, Print, Pastel and Model kit - 18%.
- **Outlined.** Glossy balls - hydrogen's small - and thin near-black
  sticks, each ball and stick drawn round with a near-black line 1.5 pm
  wide, the back fading by half, in the Bright colours. Its lines on the
  balls are None (the maintainer, 2026-10-15), to be turned on in
  Settings: three, on every atom, 1 pm wide, as its settings keep them. At caffeine's fit in a window
  1280 pixels wide, a picometre is about a pixel: the widths were chosen
  to look there as they did when they were set in pixels.
- **Print.** Matt balls in Greys, black sticks, a black line 2 pm wide
  round each - a little bolder than Outlined's - and the back fading: for figures printed in black and white.
- **Pastel.** Soft matt balls in the Pastel colours, light grey sticks,
  the hollows gently shaded.
- **Model kit.** Glossy plastic balls in the Bright colours and thick
  sticks, each half in its atom's colour.
- **Sticks.** Sticks alone: each atom a ball exactly as thick as its
  sticks, so that they join smoothly, each half of a stick in its atom's
  colour. Its ball size is moot, and shown faint. Picked, measured and
  drawn in pictures as balls and sticks are.
- **Bond ends** (the maintainer, 2026-10-15). Where a double or triple
  bond ends at a lone atom - nothing else joins it - whose ball is
  thinner than the bond's lines reach, those lines' ends would stick out
  past it: in practice, sticks alone. Each style chooses how they end,
  *Double bond ends* and *Triple bond ends*, each one of:
  - *Curve* (Sticks' own): the lines run straight and side by side till
    as far short of the atom as they stand off the bond's axis, then turn
    round there as one tube - a half circle centred on the axis, its apex
    on the atom - as thick throughout, with no ball; a triple bond's two
    outer lines turn round so, its middle one running straight in, its
    end inside the turn. Each such stick is bent in its vertex shader
    (utils/stickBend): its rings swept round square to the curve, so that
    it stays as thick; its shading, its colours' halves, the line round it
    and its highlight follow the curve. Pictures draw it the same; a render
    plugin is given it as straight pieces along it.
  - *Joint*: the lines as they are, the atom's ball as large as takes all
    their ends in.
  - *Main stick*: one full stick on the axis, the others thinner beside it
    and short of both atoms.
  - *Fork*: each line from where it stands at the other atom straight to
    the lone atom's centre.
  - *Plain*: as they always were.

  The setting is faint where a style's balls cover the ends. **Hidden ends
  cost nothing** (the maintainer: "don't make it heavier for things that
  normally can't be seen"): for a style whose ends are Plain - every
  built-in style but Sticks - or whose balls take every such end in, no
  end is worked out and nothing is drawn apart. The sticks that bend are drawn apart from the others, in a
  material of their own and with rings close together toward their ends,
  so that straight sticks never pay for the bending: measured on 12 170
  atoms and 33 536 sticks (a 22-cube grid with 1 739 lone oxygens on double
  bonds) in ball and stick, 12.1 ms a frame before and 12.1-12.2 ms after,
  and the bond lines worked out in 9 ms either way.
- **Colour sets** (the maintainer, 2026-10-15: "each style decides a
  colour set"). A style draws its atoms in one set of element colours,
  chosen under it in Settings: *Jmol* - Jmol's default element colours
  (jmol.sourceforge.net, *Jmol Colors*; lib/chem/elements.ts), Meno's
  from its first release and its own styles' - *Bright*, Outlined's:
  carbon a mid grey, oxygen a bright red, sulfur yellow, fluorine and
  chlorine light green, the alkali metals lavender, the others as Jmol's -
  and *Greys*, each element a grey as light as its Jmol colour (its
  relative luminance), for figures printed in black and white - and
  *Pastel*, each element's Jmol colour taken two fifths of the way to
  white. Every set gives each of the 118 elements a colour; darmstadtium
  to oganesson (110 to 118) are a light grey (#cccccc, Pastel's paler) in
  every set. A style's sticks coloured by their atoms take each half's
  colour from its atom.
- **Atom colours** (the maintainer, 2026-10-16: every element, not a fixed
  few). Over its colour set, a style can give any element a colour of its
  own, under *Atom colours* in Settings: the periodic table of all 118, as
  the IUPAC's table lays it out (18 groups; group 3 of periods 6 and 7
  holding the lanthanoids' and the actinoids' places, the two series in
  rows of 15 below), each cell filled with the element's colour as the
  style draws it, its symbol in black or white, whichever reads more
  (lib/chem/periodicTable, `inkOn`); and the elements most drawn - H, C,
  N, O, F, P, S, Cl, Br, I, B, Si - in a row above it. A click on a cell
  opens the colour picker. A changed cell is ringed in the accent; it is
  set back to the colour set's from its right-click menu, or from the line
  under the table, which names the element last chosen (*Ruthenium (Ru,
  44)*, its colour) - and all at once from *Back to Jmol's colours (n)*
  beside the heading. Where the column is narrow, the table scrolls inside
  its own box; the page does not.
- **Multiple bonds** (the maintainer, 2026-10-15). A style draws a double
  or triple bond as two or three thinner lines side by side, or as one
  stick, as thick as a single bond - Outlined's, as its reference draws
  them. With one stick, the bond ends are moot, and shown faint. The
  change is eased: the side lines go into the middle one.
- **Settings' page** (the maintainer, 2026-10-15). At the top, two slots,
  Primary and Secondary, each with its molecule drawn live and turnable;
  below them every other style, built in and the user's own, each with a
  still picture (drawn once, a frame apart; the slots, the stills, the
  preview and every copied picture are drawn with one renderer). A
  style dragged onto a slot
  takes it, the one there going back to the list; one slot's dragged onto
  the other, the two change places - the card following the pointer, and
  each card going to its new place eased, not jumping. The style given a
  slot, by a drag or *Use as primary* / *Use as secondary* in its menu, is the
  one set below and shown in the preview beside, at once. A slot's molecule
  is turned by a drag that begins on its atoms or bonds, the pointer the
  turning one only there; a drag anywhere else on the card moves the card
  (the maintainer, 2026-10-28: a drag on the card had always turned its
  molecule, and only its name moved it). A slot's molecule turns by itself
  all the time, slowly - a turn in about half a minute, about the screen's
  upright - but while it is turned by hand or coasting from it, taking up
  its own turn again eased after; its own turn is drawn 30 times a second,
  on every other of the screen's frames at 60 Hz, every slot in the same
  frame, and turning it - by hand or by itself - draws only the frame,
  nothing round it; nothing is drawn for it while the page is out of sight,
  and with no slot seen, nothing keeps time for it either. A card carried has the hand's pointer all the way,
  over the other slot's molecule too; the window left, or Escape, puts it
  back where it came from. A press, or Enter,
  sets a style below; a right-click, or the menu key, offers Use as
  primary, Use as secondary, Duplicate, Export style… - and, for the user's
  own, Rename and Delete. A built-in style's changes are kept apart,
  marked, and taken back by Reset; the user's own is set as a whole.
- **A workspace's styles in 3D** (the maintainer, 2026-10-16: as a
  workspace carries its drawing style). A workspace is drawn in its own
  primary and secondary, fixed as it is made - Settings' then, each whole:
  a built-in style with what was changed of it, or one of the user's own -
  and from then on changed only from it: Settings' are for new workspaces
  (lib/chem/workspaceStyle3d). Its file carries them whole (FILE-IO.md,
  *The workspace file*), so it opens the same on any computer. A
  right-click on empty space, *Styles…*, opens the workspace's styles: its
  drawing style (*Drawing*), and under *3D* the same slots and cards as
  Settings' page - its two in the slots, Settings' styles below, and one
  it carries that this computer's Settings has none like (made on another
  computer, or changed in Settings since) on a card of its own, *In this
  workspace*. A style dragged onto a slot, or given a role from its menu,
  becomes the workspace's as it is now, whole - one step to undo, a result
  set its molecules no longer fit laid out again in the same step - and
  the molecules go over to it: each number and colour of the looks eased
  from what it was (ball size, bond thickness, lines, atoms' colours), the
  rest at once, as a change of drawing style eases its bond (at once past
  20 000 atoms). Duplicate copies a style - a carried one too - into the
  user's own; Rename acts on the user's style alone; nothing is deleted
  from here. **What travels with it** (the lane's call, 2026-10-16): what
  changes the picture - the light from all round and from above right,
  the shadows, an orbital's colours and how ribbons are coloured, set
  under the cards, one step each; how a drag turns a molecule and how it
  coasts, and how a very large drawing is drawn lighter, are the
  viewer's, and stay in Settings. Talks, pictures and files exported, and
  a render asked for *as the canvas draws it* follow the workspace's
  styles. A workspace saved before they were carried opens in Settings'
  as they are then, and keeps them.
- **Two roles.** One style is the primary - every molecule's look to
  begin with - and one the secondary. Each style's card in Settings says
  which it is; giving a style the other's role swaps the two, so the
  secondary is never the primary again.
- **What they share.** The light (from all round and from above right),
  how a molecule turns and coasts, and an orbital's colours are set once
  for all styles: lights light the whole scene, so two molecules side by
  side cannot be lit two ways. Glossy is told apart by its surface and its
  grey bonds.
- **A molecule holds its role, not a style.** `look: "secondary"` in the
  document, unset for the primary: a style changed in Settings changes
  every molecule shown in it. Copies and the saved workspace carry it.
- **One step.** A double-click on a molecule switches it to its other
  look; with others selected with it, they all go to the clicked one's
  other look, in one undo step. The selection is again what it was before
  the double-click's first click. A double-click on a measurement's value is the
  measurement's. The right-click menu's icon row has the same switch,
  named after the style it goes to and drawn as balls or as spheres.
- **No jump.** Going over, each atom's ball grows or shrinks between its
  two radii, the bonds thicken or give way, the bond colour and the
  surface's gloss go over, and the molecule rises or sinks to stand as
  high as it now reaches - all on one 80 ms time constant. So do the
  atoms' colours, the lines' width and colour, the depth fade and the
  sticks' colouring, as the look or a setting changes.
- **A shader that does not compile.** Meno's own shaders - lines on the
  balls, the line round them, sticks that bend - each name themselves
  (utils/menoShader). One that does not compile on a graphics card is said in
  Meno's log, with its name and the card's own words for what was wrong
  (nothing of the document), and from then on is drawn as its plain
  three.js material: a molecule loses a line or a shade, never its atoms.
  A test reads each of them for a word GLSL keeps back - the one that
  once made every ball vanish was `half` - and for brackets that do not
  close.
- **Shaders made ready.** The shaders a molecule in 3D is drawn with are
  made as the page starts, once it is idle, not when the first molecule is
  put on it (components/WarmShaders3D): a molecule of no account, made in
  the workspace's style and off the page, is compiled in the background
  once its colours are given, and again as the style changes.
  It stands under the page's own lights, which are there with no molecule
  in 3D on the page as well, and is compiled once a frame of the page's
  has run with it: a shader is made for the lights it is lit by and for
  whether the key light casts shadows, so one made without them would
  not be the one the first molecule is drawn with.
  It is kept, so its shaders are kept: the first 3D structure made never
  waits a frame on a shader being made for it. Being kept, it does at each
  frame what a molecule on the page does at each frame (it is never drawn):
  the work of a molecule of nine atoms.
  A surface's shader is made with it (`WarmSurface`, one triangle): making
  it was most of the frame the first orbital came in (measured in Meno's
  page in Chrome on a Mac: 245 of 250 ms with the Mac busy, 5.5 of 8.7 ms
  with it quiet). A surface that comes before its shader is there waits
  undrawn, the page going on.
  A drawing's are made ready so too (components/WarmShaders2D): its bonds
  and their caps have their colours from the start, white until a drawing
  gives them its own (components/instances `whiteInstances`) - a shader is
  made for whether an instanced mesh has colours of its own, and they came
  only with the first drawing - and what comes only with a drawing, a
  label and a plain disc, is made off the page too. The label
  is set as soon as the page has drawn its first frame, in the page's
  typeface and as its labels are, with every letter a label is written in -
  each letter of the element symbols, the digits, the charges' signs and a
  group's brackets (`WARM_LETTERS`): the text library reads the typeface
  and makes each letter's shape once, off the page's thread, and draws it
  at every size from that one shape, so the first structure put down after
  a start finds its letters made and is drawn with them from its first
  frame, as every later one is. The label and the disc are compiled once
  the page is idle and the letters are set, again as the typeface changes.
  From then on, four at a time and only while the page has nothing else to
  do, the runs the usual labels are made of - the elements, H and its
  counts, charges, Meno's own groups - are set as well
  (components/lettersAhead), so that a label changed to one of them has its
  letters in the same frame as its bonds.
  What is kept only for its shaders is no part of the page
  (components/OffPage): it stands in a group that is not in the page's
  scene, so it is never drawn, and in a layer whose pointer events are off,
  so nothing the pointer does is asked of it. Unseen and far off is not
  enough: the pointer's events ask what is not visible too, and a molecule
  in 3D is found by its own place on the page, not by where it is put.
  OffPage alone compiles what is kept so, and a test puts every one of them
  under the pointer (offPage.test.tsx).
- **Pictures as the canvas.** A copied or exported picture of a molecule
  in 3D draws its style's colours, lines and depth fade as the canvas
  does - its lines in proportion to the molecule at any size, being in
  its units, and never thinner than half a pixel of the screen (a picture
  at 300 dpi, 300/96 of its own) - and a render plugin is given its atoms'
  colours.
- **Hydrogens on carbon, hidden only past a warning** (the maintainer's
  ruling and wording, 2026-10-10). Many synthetic chemists like them out
  of the way; but a molecule without them looks smaller, flatter and more
  open than it is, so a picture of it misleads. A style hides them only
  when set to in Settings, never by default, and only after a box in the
  way says so in strong words: a box ticked to say the chemist
  understands, before *Hide hydrogens anyway* can be pressed; *Keep
  hydrogens* is what Enter and Escape give. Only hydrogens on carbon go:
  those on a heteroatom take part in hydrogen bonds and in reactions.
  Every picture made of a molecule drawn so (SVG, PNG, EMF) says *C–H
  hidden* over it, for as long as it is. On the canvas it says nothing of
  it (the maintainer, 2026-11-25): the chemist chose the look, and sees
  it on the molecule.
- **Not read from before.** A settings file from before keeps none of
  its 3D look (pre-alpha: no migration).

## Depth in 3D

Built on 2026-10-11, the maintainer choosing each way from
pictures of it beside the others: a molecule's shape should read at a
glance, in the canvas where chemists look at molecules all day, without
slowing it - and in the pictures made of it.

- **Hollows shaded.** Where atoms crowd round, less of the light from all
  round reaches: grooves and pockets darker, a space-filling molecule's
  shape read in depth. Worked out for each atom once for each shape the
  molecule takes - a frame, in a look - never as it turns, which changes
  nothing of it: from each point of its ball a ray goes straight out, and
  how soon another atom stops it, within three ångströms, says how open
  that way is. Some dozens of rays are summed into nine numbers an atom
  (spherical harmonics to the second band, with the cosine every point
  of a surface weighs the sky above it with folded in), which the atom's
  own shading reads at each point; a bond has a number at each end.
  Worked out off the main thread, gone over to as it comes, and as the
  frame or the look changes; drawn at no cost a frame. How deep it is,
  is each style's (*Shade in hollows*): space-filling the deepest. The
  light from all round is taken by it, and a little of the light from
  above right. Chosen over shading worked out on the screen each frame,
  which would take the whole canvas - the page too - through another
  pass, flicker as a molecule turns and cost more; atoms of other
  molecules, and ribbons, do not shade it.
- **Shadows.** The light from above right casts them, on the molecule and
  on others beside it, never on the page (the drawings and words on it
  stay as they are): soft-edged, a quarter of an ångström across, and
  only part of the way dark (*Shadows*, shared by all styles, as the
  lights are). Cast by balls and sticks coarser than those drawn, which
  stand where they do and draw nothing themselves; cast again only when a
  molecule moves, turns or changes - fitted round every molecule, so
  that panning and zooming leave it, until that would make it coarser
  than the screen's pixels, when it is fitted round what is in view.
- **Shade worked out on the screen** (2026-10-11, the
  maintainer finding it the prettier of the two): each style's *Shade in
  hollows* is *None*, *Per atom* (the first) or *Screen-space* - *None*
  the one way to have no shade, *How deep* beside it greyed out while it
  is. On the screen, the shade is three.js's GTAO (ground-truth ambient
  occlusion, worked out from the depth and the normals of what is seen)
  smoothed by its Poisson denoise: molecules shade one another too, and
  the creases where balls meet darken; worked out each frame, at half the
  canvas's resolution, over the molecules alone - their balls, sticks and
  ribbons drawn once more into a pass of their own - and laid over them
  by a sheet multiplying what is under it, one where no molecule is, so
  the page is drawn exactly as it was; close up, this shade is finely
  grained. A molecule shaded per atom still
  hides what is behind it in that pass, its own weight none. Going over to it,
  or from it, the one shade gives way to the other.
- **Very large drawings** (the maintainer's choice, 2026-10-11): past
  twenty thousand atoms on the canvas, drawn lighter - no shadows, and
  hollows shaded per atom where a style shades them on the screen - as
  casting shadows again and shading the screen as such a drawing turns
  cost more than turning it can spare. Said once on the canvas, in a
  notice in the corner (*Many atoms on the canvas*) with *Keep them*,
  which sets *Very large drawings* (Settings, every style) to *As set*
  for good. A picture made of it has its shade and shadows all the same.
  The atoms counted are those drawn and every atom of the residues
  ribbons stand for (the maintainer's choice, 2026-10-13), so a large
  protein in ribbons is drawn lighter as it would be as atoms; those a
  look leaves out otherwise (hydrogens on carbon, water) are not.
- **Balls as fine as their size on the screen needs**, on every canvas,
  not only a very large drawing (the maintainer, 2026-10-13, for very
  large drawings; every canvas since 2026-11-05): a molecule's balls are
  drawn with as many segments as its largest ball's size on the screen
  wants - the style's 32 from about 40 pixels across, down to 8 under
  about 8, never more than the style's own - within about 0.3 of a pixel
  of a circle at each, so that the change is not seen; more at once as
  balls grow, fewer once the zoom has settled (`utils/largeDrawing`
  `ballSegmentsFor`). The line round them follows them. What each ball
  carries - its number, whether it is lined - goes with it to the new
  number, moved, not shared: the old sphere, let go once the new one is
  drawn, keeps none of it, so that letting it go takes nothing the new
  balls draw with (`carriedSphere`; shared, the balls were lost after a
  change of segments). Its size on the screen is the pixels a unit spans
  at the molecule for either camera (`pxPerWorld`): the canvas's zoom, or
  a perspective preview's - Settings' - by how far off the molecule stands. A box of 33 000 waters (100 000 atoms) turned
  at 183 ms a frame with 32, and turns at 33 ms; a large workflow page,
  283 molecules in 3D, drew about 17.8 million triangles a frame at Fit,
  and draws 1.3 million.
- **Sticks the same.** A molecule's sticks are given as many segments as
  the widest stick's width on the screen wants - from 8 where thin, up to
  the style's 32 close up - the fewest that keep its rim within 0.3 of a
  pixel of a circle, so that a stick close up is round where it enters a
  ball, not faceted. More at once as they grow, fewer once the zoom has
  settled; never more than would pass a million triangles between a
  molecule's sticks, and never under 8 (`utils/largeDrawing`
  `stickSegmentsFor`). What a bent stick carries - its bend, its colours -
  goes with it to the new number (`carriedInstanced`).
- **In pictures too.** A picture of molecules in 3D shades their hollows
  and casts their shadows as the canvas does, with every ball and stick,
  in a finer shadow map, however many atoms; shaded on the screen, at the
  picture's own resolution, each tile drawn with a margin as wide as the
  shade looks round (cut off again), so that the tiles meet unseen.
- **No jump.** A change of any of them in Settings is gone over to; so is
  a frame's shade, or a look's, or the change a very large drawing makes.
- **Meno's own.** A render made elsewhere (Blender) finds its own hollows
  and shadows: neither setting is written into a scene handed over.
- **What it costs** (a MacBook Air M4, Chrome, a canvas 2796 by 1796
  pixels, the median frame turning a molecule, before and with both):
  taxol (113 atoms) 9.2 and 12.1 ms as ball and stick, 5.8 and 9.2
  space-filling; 1STP (1001 atoms) 12.5 and 14.4, space-filling 13.5 and
  16.6. Four hundred cholesterols as one molecule (29,600 atoms): 48 and
  49 ms as ball and stick, 51 and 52 space-filling - the hollows' shade
  costing nothing, the shadows, which would cost 22 to 44 ms more, faded
  there. Panning casts no shadow again.

## A forming bond

A bond forming or breaking in a transition state is marked by the chemist
(`Molecule3D.forming`): nothing is guessed from a distance, and no distance
is too long or too short for one.

- **Putting it on.** Two atoms of one molecule in 3D selected, *Forming
  bond* in the right-click menu, after *Measure distance* and *Set
  distance…*; on two atoms marked so already, *Remove forming bond* stands in
  its place. Two atoms that are bonded, or a bond selected, take it alike - a
  breaking bond is the same mark - and the bond is then drawn so instead
  of by its own lines. Each is one step to undo.
- **How it looks.** A stick as thick as the style's bonds, coloured as
  they are - by its atoms, half and half, where the style colours them so -
  cut into four dashes with a gap at its middle, from the one ball to the
  other (`utils/molecule3d` `drawnBonds`, `bondLines`). It is made of the
  bonds' own sticks, so that balls hide it, and the style's line, shade,
  shadow and depth fade are on it, as on a bond. The four dashes grow and
  shrink with the distance: along a path none comes or goes. Seen at a
  slant its gaps stay as long on the screen as they are face on, the dashes
  giving way (`utils/molecule3d` `formingGaps`): where there is no room for
  three such gaps the outer two close, leaving two dashes, and nearly end on
  the middle one, leaving one - little by little as the molecule turns, so
  that nothing jumps. A picture has them as they are seen; a render (RENDER.md)
  and conformers shown together have them as face on.
- **What it is not.** A mark of the picture alone. The molecule's own
  bonds and their orders, its formula, its SMILES, its identity, its
  hydrogens, what a file of another format is written with and what a step
  or a calculation is given are as they are without it.
- **What it goes with.** Its two atoms: numbered anew as others are deleted
  or a part is taken, gone with either of them; with a copy, in the file
  (an optional list of pairs of atoms, one that does not read left out and
  said), in every conformer or frame alike, on a slide, on its way to another
  molecule in a talk, and in a picture, a film and what a render is given.
  What a step makes of the molecule is another molecule, without it.
- **Its distance** is measured as any other. Measured along a forming bond
  it has no thin line of its own - the stick is that - and its value stands
  beside the stick, not on it: clear of all its dashes and of the balls at
  its ends, on the side with more room - the one farther from the
  molecule's other atoms and bonds as they are seen (`utils/molecule3d`
  `besideSpots`) - whichever atom was clicked first. As the molecule turns
  it keeps its side until the other has 3 page pixels more. A picture has it
  there too.

## Editing in 3D

Built on 2026-10-10, as proposed to the maintainer and agreed:
a molecule in 3D is edited as a quantum-chemistry program's builder edits
one, by setting a distance, an angle or a torsion angle to a value. Only
its shape changes; what it is made of stays the drawing's business (draw
it, then *Make again*). Holding values fixed while a force field tidies
the rest is for later, through a plugin.

- **Picking.** As before: atoms (or bonds) clicked in order select what is
  measured. With two, three or four selected, the right-click menu on one
  of them has *Set distance…*, *Set angle…* or *Set torsion angle…* beside
  *Measure …*: it measures them, in the order clicked, and opens the value
  to be typed. A measurement right-clicked has the same item.
- **The value.** A double-click on a measurement's value opens it to type
  a number (a comma and a true minus are read too): Enter sets it, Escape
  or leaving the field lets it go. A drag across the value sets it as the
  pointer goes - a hundredth of an ångström, or half a degree, a pixel -
  in one undo step; the pointer turns to the sideways one over it.
  Distances go from 0.5 to 20 Å, angles from 1 to 179°, and a torsion
  angle goes round (IUPAC's sign, as it is measured).
- **What moves.** The side of the last atom clicked - for a torsion angle,
  of the third - cut off at the bond before it: along the bond for a
  distance, about the middle atom in the three atoms' plane for an angle,
  about the middle bond for a torsion angle. Where that bond is in a ring,
  and cutting it parts nothing, the last atom moves with only what hangs on
  it alone (a methyl's hydrogens); a torsion angle about a ring's bond is
  not offered. Atoms bonded to none of the others (a complex's two
  molecules) take their whole piece with them. Pointing at a value lights
  the atoms setting it would move, as does dragging it.
- **Which frame.** The frame shown, with the bonds that frame has.
- **Results are never edited.** A conformer set, a trajectory, what a
  calculation or a step gave, or a molecule whose file gives its energy is
  a result, and an edited result is no longer that result. The first edit
  of one makes a copy of the frame shown, beside it (out of any set it
  would fall in) and turned as it is: its own molecule, with no other
  frames, energies, populations, numbers or calculation, its drawing,
  look and measurements kept, saying *Edited from conformer 7* (or *frame
  12*, or the output's name) in its grey mark (*A thing's notice*). A drag that began on the result
  goes on editing the copy, and the copy and the drag are one undo step.
  A molecule of its own is edited in place.
- **The copy is seen splitting off** (the maintainer, 2026-10-15). It
  starts over the result, the same shape and turned the same, and glides
  out to its place as the value set goes over from the old to the new -
  0.45 s, longer where its place is far, never faster than 14 bond
  lengths a second, at most 1.1 s. Where its place is out of view, the
  view glides as far as shows it and the result - or, where both do not
  fit, the copy - the zoom kept. Once there it is lit a moment, as
  anything just put down. Undone, it slides back into the result and is
  gone, and the view goes back where it was, unless it has been moved
  since; a redo splits it off again.
- **A metal's ring goes with it.** A ring, a chain or a C=C bound face-on to
  a metal, by a bond to its middle or to each of its atoms, is on the
  metal's side of a bond turned; where an angle or a distance at the metal
  is set to one of its atoms, it goes whole, no atom out of it.
- **Stereo labels follow.** A turn about a bond keeps the hand of every
  centre; one of four neighbours is judged by those four, whatever the
  angles between them. A centre turned inside out has its R and S
  swapped, and a double bond turned past square its E and Z (the
  priorities round them are as they were). The drawing is not told: a 3D
  turned to the other configuration no longer matches it, which the link
  to the drawing does not yet say.
- **Found on the way.** The measurements' values are in the page's HTML
  layer (the one cut off where the column begins) since the column came;
  the molecules looked for them where the canvas's events are, so the
  value under the pointer was never found - no highlight, no menu, no
  keeping values apart. They now look in that layer. Drawn by WebGL
  since, a value is found by where the canvas drew it.

## Atom numbers

Asked for by the maintainer on 2026-10-17: a molecule in 3D can show each
atom's number on its ball. Hover alone showed it before. The number is on
the atom, never beside it: with many atoms, a number set beside its atom,
as R and S are, cannot be told from its neighbours'.

- **What is shown.** The right-click menu has *Show atom numbers* and
  *Hide atom numbers*, beside R/S, and acts as that does: right-clicked on
  an atom or a bond, on the atoms selected in the molecule - *Show this
  atom's number* (or *Hide*) for one atom, *Show these atoms' numbers* for
  more; elsewhere on it, on the molecule whole, or on the molecules
  selected with it. A molecule keeps which
  atoms show their numbers: saved with the workspace and carried by a copy,
  each change one undo step.
- **The kinds.** Three, each worked out by one function and never standing
  in for another: where the kind shown gives an atom no number, it shows
  none (utils/drawnNumbers, utils/atomNumbers `ATOM_NUMBER_KINDS`).
  *Atom order*, the default, numbers the atoms from 1 in the molecule's
  own order - as calculations number them, and as files are written and
  read. *Atom map* shows each atom's atom-map number, a plain number,
  where a reaction's map gives it one (docs/ATOM-MAPPING.md) - one number
  along all the maps of a scheme (*Along a scheme* there). *Locants*
  shows each atom's locant in the parent of its molecule's name - 4a, 1',
  3a with a superscript 1 - and none on an atom of no parent
  (docs/ATOM-MAPPING.md, *IUPAC numbering*); a natural product's show the
  numbers of its class (*A natural product's own numbers* there). The menu offers the kinds a
  group has on one row, *Numbers*, which says the one shown. No element is
  joined to a number shown as a number of a kind.
- **One kind to a group** (the maintainer's ruling, 2026-12-16). A group is
  a structure, the molecules in 3D still its drawing's, and every
  structure a standing map joins to it, with theirs; a molecule in 3D tied
  to nothing is a group of its own. One pick on the *Numbers* row of any
  member's menu - a structure's or a molecule's - changes every member
  that shows numbers, drawings and molecules alike, in one undo step.
  Which atoms show their numbers stays each object's own. A member made
  later - a molecule in 3D made from a structure of the group - takes the
  group's kind in the step that makes it, and *Show atom numbers* on a
  member shows the kind its group shows, else *Atom order*.
- **On the card.** The card of an atom pointed at - where a calculation
  gave results on its atoms - has the element alone for its title, "C",
  and under it the atom's numbers side by side, a row for each kind it has,
  in the list's order, each under its kind's name: *Atom order* 2, then
  *Atom map* 9 - the atom-map number of the conformer shown - then
  *Locant* 4a, whatever kind its ball shows, or none. A kind the atom has
  no number of is left out, never filled from another: with no map, or an
  atom a partial map leaves out, no *Atom map* row; a hydrogen, or an atom
  of no parent, no *Locant* row. Each row says its own kind's number: on
  a molecule whose ball shows 4a, *Atom map* still says its plain map
  number. A molecule in 3D has its locants from its drawing while it is
  its drawing's (`Molecule3D.locants`, written whatever kind it shows:
  utils/drawnNumbers `numbersSettled`); one tied to no drawing has none.
  A bond's card has both elements, "C–I",
  and each kind's two numbers, *Atom order* 2–3, a kind left out where
  either atom has none. An element is never joined to a number: "C 9"
  reads as the ninth carbon (the maintainer, 2026-12-16). One function says
  an atom's number of a kind (`atomNumberSaid`) and one writes the card's
  head (`atomCardHead`, utils/atomNumbers); a kind added to the list gets
  its row there.
- **In a row kept with it.** What Meno keeps with a molecule in 3D of the
  configurations its making did not hold names each atom by its number in
  the molecule's own order, and says that it is that (`chem/placesSaid`):
  "configuration at atoms 9 and 18 (atom order) not kept in 3D", "the
  double bond 3=4 (atom order)". So it does a metal whose donors do not
  stand across from each other as they are drawn - "arrangement round atom 1
  (atom order) not kept in 3D" - and one whose arrangement nobody gave
  ("... not given: this is one it can have"), since what was made shows one
  of them all the same (`arrangementRows`, `chem/make3d.ts`). And so a C=N
  whose E and Z are none of its own (docs/WORKFLOWS.md: an imine's N-H, an
  amidine's), which is asked about nowhere: where the drawing shows no side
  of it, "cis or trans at the double bond 2=3 (atom order) not given: this
  is one it can have". A haptic bond's star (*) is no atom, and
  is not counted; nor is a label bound to a metal through its ring or its
  pi system (Cp, cod), whose own atoms come after the drawing's
  (`chem/atomOrder`, which numbers the drawing's *Atom order* too, the
  same before and after its 3D structure is made). No element is joined
  to the number. Not its atom map
  number, whatever the drawing shows: the map may be made again or taken
  away, and the row stays.
- **How they are drawn.** In the balls' own shader (utils/occlusionMaterial,
  `withBallNumbers`), from a picture of the digits 0 to 9: upright and
  facing the viewer whichever way the molecule is turned, so that they
  never turn with it nor shake. Each is sized to its ball - 0.78 of its
  radius high, at most 0.95 Å, and narrower when it has more digits - in
  dark ink on a light ball and white on a dark one, whatever the style's
  colours. They are drawn flat over the ball, its shading under them and
  never on them, so that they read as well in its shade as in its light
  (the maintainer's choice, 2026-10-17, of two tried by hand: the other
  printed them on the sphere, bent round it and lit with it, and its white
  ink went grey on a dark ball's shaded side).
- **Where on the ball.** In the largest part of the ball not hidden behind
  another ball or a stick, as it is seen now - its middle, where the whole
  ball is seen (`numberPlaces`). Where that part is too small, the number
  is drawn smaller, and not at all under half its size. While the molecule
  turns, a number keeps its place for as long as it still fits there, and
  glides to a new one rather than hopping. Past 600 atoms every number is
  set in its ball's middle. The numbers keep their places while the page
  is moved or zoomed, and are placed again when the molecule is turned or
  changes shape (a film, a conformer's frame, a style going over).
- **Too small to read.** A number whose digits would be under 6 pixels
  high on the screen is not drawn, so that, zooming out, the hydrogens'
  go first. Numbers come and go eased (0.08 s), each on its own.
- **Pictures.** A picture of the molecule, or an export, shows the numbers
  it shows, drawn as the canvas draws them (render3d) - on its balls, or in
  Sticks where the sticks meet - with the 6 pixels counted in the picture's
  own pixels: a picture is drawn at its size in print, so 6 of the canvas's
  pixels would there be some 1.6 mm, and would leave out nearly every
  number (2026-10-21).
- **In 2D.** A drawing shows its atoms' numbers small beside each atom,
  where the map numbers were drawn (lib/chem/layout2d `atomNotes`), with
  the same words and reach as in 3D: on a structure's menu - the
  structures selected - *Show atom numbers* for all their atoms; on an
  atom's, or the atoms selected less than whole structures, *Show this
  atom's number* or *Show these atoms' numbers*. A drawing's own order is
  the place each atom takes as *3D structure* makes it (its structure's
  atoms in order, a haptic bond's star not counted), so the drawing and
  the balls made from it show one number; while it is still a molecule's
  drawing - made with *3D structure*, or with *Draw as formula* from a
  file - it shows that molecule's own numbers, gaps and all where the
  file's hydrogens stand between its heavy atoms. A drawn atom saves the
  kind it shows (`numberShown`); the number itself is written again from
  it after every edit and as the workspace opens. It stands in the most
  open space beside its atom, above where it can, clear of every bond and
  letter, and of the charge's circle and the electrons drawn at its own
  atom too: an iminium's 4 beside the + of its N, never on it.
- **A map shows its numbers at once.** A reaction's map - its arrow's, or
  one between structures - puts its numbers on its structures and on
  their molecules in 3D in the step that makes it, every atom's,
  hydrogens too in 3D, and the same numbers on both: the drawn atom and
  the ball made from it show one number. Its structures show them as
  *Atom map* at once, and so does a molecule the map is the first to
  number; one whose numbers were hidden by hand stays so. *Atom map* is
  the one action that sets a kind without the *Numbers* row. The numbers
  leave both together, where the map is hidden or an edit makes it no
  longer fit, in that step; no member then shows another kind in their
  place until the chemist picks it (docs/ATOM-MAPPING.md, *On a drawn
  scheme*). Nothing says any of this: each is the chemist's own action.

## Ribbons

Built on 2026-10-10, as proposed to the maintainer and agreed:
a protein's or a nucleic acid's chains drawn as ribbons, from what the PDB
entry itself says - written from the wwPDB's format (v3.3), as every PDB
reading in Meno is.

- **Read.** HELIX and SHEET records (Secondary Structure Section), every
  field kept (`lib/chem/pdb.ts`). Each atom's name and residue are kept
  on the molecule in 3D with each residue's secondary structure
  (`lib/chem/biopolymer.ts`): a helix's or a strand's residues are those
  from its first to its last, as the chain lists them. Meno does not work
  secondary structure out itself: an entry without HELIX or SHEET records
  is drawn as a tube all along (a plugin could assign it, later).
- **The chains.** A run is consecutive residues of one chain whose
  backbone atoms - a protein's alpha carbon (named CA, a carbon: calcium
  is named CA too), a nucleic acid's phosphorus - stand near enough (4.5
  and 8.5 Å); further apart, the chain is broken there. A lone residue is
  drawn as its atoms.
- **The ribbon** (`utils/ribbon.ts`). A smooth curve along a run's
  backbone atoms - a cubic B-spline they are the control points of, so a
  helix winds smoothly within its alpha carbons rather than corner to
  corner through them; round it a band, its face turned as each peptide's plane
  is (its carbonyl oxygen says which way, each turned as the one before so
  it never flips): flat and 1.6 Å wide through a helix, so it winds round
  the helix's axis; 1.7 Å through a strand, ending in an arrowhead to its
  C-terminal end; a 0.5 Å tube elsewhere, and all along a nucleic acid.
- **Colour.** By helix and strand (muted rose and yellow, the rest grey),
  by chain, or along the sequence from blue to red: Settings, Molecules in
  3D, *Every style*, *Ribbons*. A chain can be given a colour of its own:
  *Ribbon colour of chain A…*, on the menu of atoms selected in it, opens
  the card of colours a drawing's parts have, with one row, *Ribbon*; no
  colour gives it back to the style. The colour is the ribbon's alone, not
  the atoms', and is kept with what else is chosen of that chain in that
  look (`ribbonsBy`): hiding the ribbon and showing it again keeps it. In a
  superposition it is drawn in place of the structure's own colour, since
  it was given to that chain.
- **With the styles.** Each style says how it draws a PDB entry's chains:
  as ribbons - what is bound to them (ligands, ions) as atoms, with the
  side chains of the residues within 4.5 Å of them, drawn from their alpha
  carbons, so that what holds a ligand shows; water left out - or every
  atom. Ball and stick and Glossy draw ribbons;
  Space-filling every atom, so a double-click goes from the fold to the
  protein's surface and its pockets, and back. Going over, the ribbon
  shrinks to its line as the atoms grow, and back. That is what an entry
  opens with; what is seen of it is then chosen, below.
- **Two layers.** The ribbon is only drawn: a layer over the atoms, in
  whatever look they are in. The atoms stay what is selected, measured,
  copied and saved, whether they are drawn or their ribbon stands for them.
  Each layer is shown or hidden whatever the other is (`chainLayers`), so a
  ribbon runs through balls and sticks, sticks alone or space-filling
  atoms, and a chain is a ribbon beside one that is atoms.
  - *How it is chosen.* On the entry's own menu, *Ribbon* - *Shown* or
    *Hidden* - and *Atoms* - *Near what is bound* (the residues within 4.5 Å
    of a ligand or an ion; offered where there are any), *Shown* (every one,
    water too) or *Hidden* (only what is bound is left). On the menu of the
    atoms selected, the same of what they are of, by name: *Atoms of
    PHE 117*, or of *3 residues*, and, where the entry has more than one
    chain, *Atoms of chain A* and *Ribbon of chain A*. Each is a row whose
    choices open in place; none is ticked where some are otherwise than
    the rest (utils/chainRows).
  - *What takes the place of what.* A choice made of the entry replaces
    those made of its chains and residues, one made of a chain those of its
    residues' atoms. Ribbon and atoms never replace each other - but the
    last thing left to see, hidden, brings up the other, so an entry is
    never nothing. Each is one step to undo, for all the molecules
    selected, and what it shows or hides grows in or shrinks away.
  - *A residue shown under a ribbon* is drawn from its alpha carbon
    outward, a proline with the nitrogen its ring closes on, and the ribbon
    goes through that alpha carbon, so that the side chain stands on it.
    The curve passes within its control points, so for those residues they
    are moved out by as much as brings it to the atom (`controls`, one
    tridiagonal solve a run); the rest of it stays smooth. The residues an
    entry opens with, near what is bound, are drawn as they were, their
    ribbon beside the alpha carbon. Where the ribbon is hidden, a residue
    is drawn whole; a nucleotide always is.
  - *In each look its own.* What is chosen is of the look the molecule is
    in, and a double-click goes to the other as it was left
    (`Molecule3D.chainsDrawn`, docs/FILE-IO.md). What comes to the same as
    the look has is not kept, so a later change of the style still reaches
    it.
- **Water.** Water is a residue named HOH or DOD, as the wwPDB's Chemical
  Component Dictionary names water and heavy water - or one named as a
  molecular dynamics program writes water in a PDB file, where its atoms
  are a water's (one oxygen, otherwise at most two hydrogens; a TIP4P or
  TIP5P model's massless sites have no element and are not read): SOL,
  GROMACS's (its reference manual, *Topology file formats*:
  https://manual.gromacs.org/current/reference-manual/topologies/topology-file-formats.html;
  its `share/top/residuetypes.dat`); WAT, Amber's, as tleap writes it (its
  tutorial *Adding Water and Ions with tleap*:
  https://ambermd.org/tutorials/advanced/tutorial8/loop4.php;
  `residuetypes.dat`); and CHARMM's TIP3, TIP4 and TIP5 (CHARMM's *io*
  documentation: https://academiccharmm.org/documentation/version/c48b2/io;
  `residuetypes.dat`), their fourth letter read with the format's three
  (docs/FILE-IO.md, *What is read*) - or TIP, of a file that has three, and
  of a workspace saved before the fourth was read. The atoms are asked as well because SOL is also a
  dictionary component, L-sorbose. Names that are components and no
  program documents as water are never water: T3P (thymidine
  3'-phosphate), SPC, T4P, T5P, OHH and T3H (all in
  `residuetypes.dat`, all components: https://www.rcsb.org/ligand/T3P and
  so on); nor H2O, which no program's documentation gives (the maintainer,
  2026-10-13). A solvated frame of streptavidin (1STP in 3 778 waters)
  draws the same 103 atoms with its water named HOH, SOL, WAT or TIP3.
- **Pointing.** A ribbon lights its outline as a molecule's does; pointed
  at, a residue says its name, number and chain. A click on a ribbon
  chooses the residue's backbone atom, which can be measured; a ball or a
  stick before the ribbon is taken itself, and one behind it is not
  (*Under the pointer in 3D* below). A chosen atom the ribbon stands for is
  lit on the ribbon, along its residue's stretch, as a ball is round its
  edge; and a value measured to a backbone atom the ribbon goes along is
  written as between two balls, on the page and in a picture. Of an atom
  nothing shows - a side chain's, a water's - no mark is drawn; it is there
  again with the atom.
- **Pictures.** An exported picture draws the ribbons as the canvas does
  (the bitmap), with the atoms shown with them; where there is no WebGL, as
  sticks along each ribbon.
  NMR models and trajectories: the ribbon follows each frame.

## Selecting in an entry

A residue, a ligand or a chain of a PDB entry is selected by name instead of
atom by atom, and what is selected is taken by itself. Atoms are the
selection in 3D, here too: a residue selected is its atoms, and everything
that is done to atoms selected - their numbers, their ribbon and their atoms
shown or hidden - is done to them.

- **Pointing.** An atom of an entry says beside it what it is, once pointed
  at a moment: *HIS 87 (A) NE2* - its residue, its chain and its own name in
  the file. A bond says its residue, or both. Where a calculation gave the
  atom values, the card has those, as on any molecule. Of a molecule that is
  no entry nothing is said.
- **From the menu.** The menu of atoms selected in an entry has a row,
  *Select*, whose choices open in place (utils/selectRow): what the atoms
  are of (*HIS 87*, or *3 residues*), the *Whole ligand* where they are part
  of one of several residues, what is *Near HIS 87*, and *Chain A* - or, of
  water, *All water*. The menu stays open on the new selection, so that the
  rows below it then act on that. The choices are those of the atoms the
  menu was opened on, so another can be taken instead.
  - *Near* is every residue, ligand and ion with an atom within 4.5 Å of
    one of theirs in the frame shown, water and the residue itself left out:
    the reach by which an entry opens with its side chains near what is
    bound (`POCKET_REACH`).
  - *A chain* is every residue the file gives its letter: the polymer, and
    the ligands, ions and water numbered with it.
  - *A residue's hydrogens* are its own wherever the file lists them, after
    all its other atoms too (`ownResidues`, lib/chem/biopolymer): each is of
    the residue of its name, number and chain with the atom nearest to it,
    within 2.5 Å. One that fits none so - of another name, or far from every
    atom of its residue - stays as the file lists it, a residue of hydrogens
    alone.
- **By name.** Typed in Quick Add's field, opened by Space pressed twice or
  by a double-click (`partsNamed`, utils/entryTyped): a residue's number
  (57), with its name (HIS 57, or H57), its chain (A 57) or both, in any
  order, an insertion code after the number (100A); a residue's or a
  ligand's name alone (HEM), every one of them or each; *chain B*; *water*;
  *ligand*. What was found is named under the field, the likeliest first,
  six at the most, and Enter selects it and brings it into view where it is
  not seen whole; the entry is not turned.
  - *Which entry.* The one with atoms selected, the one selected, or the one
    under the pointer as Space is pressed: its parts then come before
    anything else the text may be, those of the chain selected or pointed
    at first. Otherwise the only entry on the page, its parts after the
    rest, so that a structure's name still draws it. With an atom or a bond
    of the drawing selected or under the pointer, the field is the
    drawing's.
  - *One letter* is an element's before it is a chain's: C draws methane,
    and *chain C* is the chain.
- **Copied, cut, deleted.** On atoms selected in an entry the menu's
  icons, the keys and the Edit menu act on those alone (utils/partOf3d). A
  copy is a molecule of its own, named by what it is of (*HEM 142 (A)*),
  turned and drawn as it was in the entry; one without a chain's backbone
  atoms is an ordinary molecule. Bond orders not known in the entry are not
  known in it, and those of a residue taken from its chain with no other
  beside it, or left so by a deletion, are its chain's: known only where
  the chain's were given, whatever its ligands' are. Where a chain is cut,
  what is left of it neither begins nor ends there: the card of its
  hydrogens names the residue as beside a gap or an end not in the entry,
  and puts nothing on the atom the next one was bonded to (`goingOn`).
  After a deletion what is left stands where it stood, a
  ligand's pocket still drawn with the ligand gone, and measurements of
  atoms deleted go with them. All of it deleted, the molecule goes. Each is
  one step to undo. A cut takes nothing from an entry that was changed
  while the copy was made, and says so: other atoms may have those places.
  - *A result is never edited* (*Editing in 3D*, above): from an entry with
    several models, or a trajectory, what is deleted is deleted from a copy
    of the frame shown, set beside it.
  - *Only of an entry.* In any other molecule Delete takes the molecule
    under the pointer, as before, and the menu of its atoms has no icons:
    what it is made of is its drawing's business.
- **In a superposition** (below) what is picked is picked in the one
  structure pointed at, and moves none of them. Its atoms are shown or
  hidden, its chain's ribbon is coloured, and its atoms are deleted, in that
  structure alone. After a deletion all of them stand where they stood, and
  what is said of the fit follows (*Changed after*, below). What is copied
  is laid on nothing.

## Superposition

One structure in 3D laid on another: which atoms of the two correspond,
the one rigid move - a turn and a shift - that brings them nearest, and
how near that is. The reckoning is pure (`lib/chem/superpose.ts`), its
answers checked; the page offers it for whole molecules (*On the page*,
below).

- **The move.** The least sum of squared distances between the atoms
  paired, by the quaternion method (`lib/chem/rigidFit.ts`, the sources
  there), every atom weighing alike. It never reflects and never changes
  a shape, and the structures' own coordinates are left as their files
  have them. Fewer than three atoms, or atoms in a line, fix no turn:
  there is no superposition, and the reason is given - each its own: too
  few atoms in common, too few chosen, those chosen not in the other, a
  ligand chosen together with a residue or two, atoms in a line, a
  coordinate that is no number, chains whose sequences are unlike. Where
  nothing was found and not all could be looked through - a piece of more
  than 400 atoms, more chains than are aligned -, that is the reason given.
- **The same compound** (`lib/chem/pairing.ts`): the same elements,
  hydrogens and bonds, and the same charge. Atoms are paired by their
  bonds, whatever order each file lists them in, hydrogens left out
  unless one is chosen, or unless the other atoms alone fix no turn, as
  methanol's or acetonitrile's do not. Where its double bonds are drawn does not count -
  a ring's, a carboxylate's, an acetylacetonate's on its metal -, and
  hydrogens a file does not have at all are not missed. Where the
  molecule's symmetry allows several ways - a phenyl turned over, a
  tert-butyl's methyls round, a carboxylate's two O either way - the one
  of least RMSD is taken. Up to 1000 ways are all tried; past that the
  best found from several starts, within a number of steps, is taken, and
  said not to be sure. Two that differ only in where hydrogens and double
  bonds are - tautomers - are paired whole too, and it is said that they
  share the skeleton.
- **What the two hold otherwise** (`lib/chem/pairedUnits.ts`), by Meno's
  own reading of places: a centre's configuration, a double bond cis in
  the one and trans in the other, an allene's axis, the arrangement of a
  metal's donors. Atoms are paired so that as little as can be is
  otherwise - an isopropyl's two methyls are not exchanged to make the
  number smaller - and what is left is named.
- **A metal's donors** (`lib/chem/donorShape.ts`), whichever metal it is,
  and those of a P, S, Si or the like with five or six: up to six, which stand opposite one another in the ideal
  shape they are nearest to - of a trigonal bipyramid the two on its axis,
  of a square pyramid the two pairs of its base and the one on top -, so
  that cis on trans and fac on mer are named. Where they stand about as near
  to another shape, the metal is named as one whose arrangement was not
  compared. More than six donors are not.
- **Hands that are not read** (`lib/chem/unreadHands.ts`): a crowded
  biaryl's, a helicene's, a trans double bond's in a ring of eight or nine.
  Meno gives these no name and does not keep them apart. They are found by
  their shape, and where two such stand on one another turned opposite
  ways, or one is too flat to say, the answer names them as not compared.
  What is not looked for: the axis of a crowded amide, anilide or styrene;
  the plane of a cyclophane or of a bridged ring.
- **Mirror images.** Two compounds that are each other's mirror image as
  they stand (within 0.1 Å), a centre or an axis the other way round, are
  refused, and that is the reason given. In other shapes they are laid as
  near as they go, and what differs is named. Where nothing Meno reads is
  the other way round, they are laid too and said to be mirror images,
  no more: that may be two conformers, or two hands that are not read.
- **Different compounds.** The largest connected part they share: the
  same elements, bonds of the same order, ring atoms on ring atoms, three
  atoms at the least. The part, the number and what is named are the same
  whichever of the two moves. Finding the largest is a search that can
  grow without end, so it is cut short at a number of steps, and then said
  not to be sure. It is a part by bonds, not by shape: two molecules alike
  in shape alone share nothing.
- **Water** that stands by itself takes no part, in an entry or about a
  molecule, unless it is all there is or all that is chosen.
  An O with one hydrogen is a hydroxide, and takes part.
- **Chains of PDB entries** (`lib/chem/chainsOnto.ts`). Residues are paired
  by their sequences (`lib/chem/align.ts`: a global alignment, BLOSUM62),
  and the fit is over their alpha carbons, a nucleic acid's phosphorus.
  Every two chains are looked at first for the best stretch they share,
  and those with the best are aligned; of many, those that share no more
  than chance gives are not. The two taken are those that align best - of
  chains as much alike, the one of the same name, then the one that lies
  nearest -; the rest of each entry goes with its chain. How many residues
  were paired and how many of them are the same is always given.
- **What two chains are paired on** is one of these, the first there is:
  - *Their sequences* (`lib/chem/kinship.ts`), where they are more alike
    than chance makes two such sequences: as good an alignment comes up at
    most once in a hundred times when the residues of either are put in
    another order - all of them, those of each window of ten, those at each
    seventh, each third and each second place within 28 residues, the
    greasy ones and the others there. So two membrane proteins or two
    disordered chains are not taken for relatives because they are made of
    the same few residues. At least half of the shorter chain is paired, or
    35 residues that are plainly the same.
  - *What repeats* (`lib/chem/repeatedStretches.ts`) - heptads, collagen's
    threes and other repeats of up to fifteen residues, runs and linkers,
    strands of guanine runs, a row of small domains - is asked more: the
    residues also change places only with those at the same place of the
    chain's own repeat, each part of the chain by the repeat it has, and as
    good an alignment may come up three times in a thousand (once in a
    thousand by the order of a repeat of 20 residues and more, as a row
    of small domains has; once in a hundred in chains of under 56
    residues). Two coiled coils are not relatives by being coiled coils;
    two tropomyosins are, by what they have in common beyond that. No
    share of the same residues is enough without this. In strands, and in
    chains of under 30 residues, what repeats is left out of the count.
  - *Tags*: a stretch at an end of both chains, which may be a purification
    tag, is left out of the count, of a longer one its outer 34 residues, and
    so are residues the entry marks as an expression tag's (SEQADV). What is
    left is often too short to be put in another order, so it is asked place
    by place too, by the chance of the part where that gives most. One chain in two
    entries - nine in ten of it paired and nine in ten of that the same -
    counts as related even so, and in two peptides of under 30 residues,
    four in five of them the same, no stretch is taken for a tag.
  - *Alike, and not shown to be related* (`chains.doubt`): laid, and it is
    said why that is no proof. `repeats`: alike where the sequences repeat,
    and no more than any two coiled coils, collagens or rows of ankyrin
    repeats may be. `ends`: two chains alike only at their ends, as by
    a tag. `short`: a strand or a peptide so short that chance makes as
    much alike - of a strand, one time in a hundred or more, of four
    letters and all the places it could begin at; of a peptide, as two
    turns of unrelated coiled coils are.
  - Chains of under 30 residues are too short to be put in another order.
    They need more of the same residues, place by place, than chance gives
    over all the ways of laying one along the other and of setting a gap; where
    both may be a part of a coiled coil, more than two of these have. Of
    strands of under 20 nucleotides, a run of the same ones too long for
    chance, or as many the same place by place.
  - *Their fold* (`lib/chem/foldFit.ts`), where the sequences do not show
    it and the alignment by them still brings the two together: a
    TM-score of 0.5 or more over the shorter chain, with at least two
    helices or strands not along one line. This is said, with the share of
    the same residues, and no more than that: alike in fold does not mean
    related. Nucleic acids do not go by this, since any strand of a duplex
    lies on any other.
  - *Their residues' numbers*, for strands and for peptides of under ten
    residues: numbered alike, with more of the same at the same numbers
    than chance gives, and where such chains are the greater part of both
    entries. This is said too.

  Chains alike only where they repeat come before those alike in fold;
  those alike only at their ends, or by being short, after all others.
  Otherwise there is no superposition, and it is said that no two of the
  chains are alike enough. A residue whose kind the entry does not know
  is never counted as the same as another.
- **Chains of repeats** go on each other in more ways than one, one repeat
  along or more. Each is tried and the nearest taken; where others lie as
  well, it is said in how many.
- **A part of a chain that moved** (`lib/chem/stillPart.ts`). Pairs further
  than 2.0 Å apart are left out: a loose tail or a turned domain, so that
  the larger part lies on its like. Which part that is does not depend on
  how all of them would fit: it is grown from short runs of neighbours all
  along the chain and from pairs of such runs, and the largest set found
  that comes within 2.0 Å at once is kept. Both numbers are given: over the pairs kept, and
  over all of them. Where no more than twelve come so near at once, and
  fewer than half, two chains of any shape would do as much: the fit is
  over all, and how many do come near is said.
- **Atoms chosen** in the structure that stays: the fit is over those and
  their partners alone, nothing left out, and the rest is carried along.
  A ligand's are paired by its bonds; a residue's by their names, where
  the residue is the same in both, and otherwise by its backbone atom. With
  atoms chosen in several chains each chain goes on a partner of its own,
  and all of them count.
- **The RMSD** is always over exactly the pairs the fit is of, and given
  with their number. It is not the number by which two conformers are one
  (every atom, in the file's order: docs/WORKFLOWS.md), and never feeds it.

### On the page

- **Asked for.** *Superpose*, on the menu of two or more molecules in 3D
  selected, beside *Join as conformers*. The one right-clicked stays where
  it is and turned as it is; from the page beside them, the first in the
  page's order. The others glide onto it. What each is laid by follows
  from what they are, in the order above; nothing is asked. One that
  cannot be laid stays where it is, and why is said in one sentence;
  where several cannot, each for a reason of its own, each reason has the
  names of those it is of.
- **Never in the way.** The reckoning runs in a worker
  (`utils/superposeOff.ts`): the page goes on being drawn and worked on,
  and the glide begins when it is done. A page changed meanwhile so that
  one of them is gone or is another structure: nothing is laid. Where the
  worker fails, nothing is laid either, and the notice says that it could
  not be worked out.
- **What it is.** The structures stay molecules of their own, each with
  its file's coordinates; what is added to each
  (`Molecule3D.superposed`) is which superposition it is of, its colour,
  its move, and what it was laid by: the pairs of atoms, not the number.
  The RMSD is worked out of the pairs and the frames shown each time it is
  said, so it cannot be left standing wrong: another frame shown, and it
  and the place follow; an atom deleted, and what was laid by it changes
  (below).
- **A frame in which the atoms it goes by are in a line**, or on one point:
  any turn about that line would fit as well, so the frame does not say how
  the structure is turned. It keeps the turn it had in the last frame
  before it that said - else in the first after - seen by all its atoms,
  since a file may turn each frame as it likes; and is brought on by the
  least turn that lays the line on its like (`lib/chem/rigidFit.ts`
  `fittedNear`). The RMSD is the same for every such turn and is said, and
  under it that any turn would fit as well.
- **Laid on one of them.** *Superpose* on a structure that was itself laid
  on another: it is the first now, and the one it was laid on is laid on
  it, by the same atoms, where it lay and with the same RMSD; and so on up
  to the one all were on. Only what was laid on a structure that is itself
  laid anew is by no atoms any more: it is kept as it lay, and the chip
  says so.
- **As one.** Selected, dragged, moved by the arrow keys, turned, lined up
  or magnified, one of them takes them all, and they stay on each other at
  every moment of a glide or a turn (`utils/superposedGlide.ts`). A press
  selects one, for its own menu, style and Delete.
- **Told apart.** By colour: each has a colour of its own, taken by its
  carbons and its ribbon, the other elements keeping theirs - teal,
  orange, purple, and so on (`LAID_COLOURS`): the first of them those that
  no common element has, so that a carbon is not taken for a nitrogen.
  Iron, copper, phosphorus and selenium are drawn in colours near the
  orange: where one of the structures has such an atom, orange is given
  after all the others. One without a carbon has its heaviest element in
  its colour (`utils/memberLook.ts`): a metal complex's metal, a
  phosphate's phosphorus. It is one element, so that the others still say
  what they are, the same in every structure of one compound, and never a
  hydrogen, which a look may leave out, beside anything else. Or by
  paleness: the first as it is and the others paler, as conformers shown together are. *Told apart by* on their menu chooses. Each keeps its own
  look either way, and separated, its own colours are back.
- **One ball where two lie on each other.** Two balls whose middles are
  within 0.1 angstrom of each other cut through each other in stripes of
  both colours. Where they are of one element, one is drawn, always that of
  the structure that comes first, however they are turned
  (`utils/superposition3d` `ballsUnder`): the other goes as its structure is
  laid there, eased, and comes back as they are taken apart. Its bonds are
  drawn as ever. Two of different elements are both drawn: that the
  structures differ there is what is looked for. An atom whose ball is not
  drawn is shown while its atom in the drawing is pointed at. Pictures and
  renders are drawn so too; in a film through their frames, where they come
  apart and together, all are.
- **Where its chips are**: its own under the lowest of its structures,
  theirs in a column under it. Where an atom, a bond or a label of a
  drawing lies there, all of them stand right of the structures, left of
  them or over them, the first of these that is clear of the drawings
  (`utils/chipsPlace`), and under them again as soon as nothing is in the
  way. They go there eased, while the structures or the drawing are still
  being dragged. What finds a free place on the page, and the frame round
  what is selected, read the same place (`workflow/selectionSet`
  `chipsRoom`).
- **Its chip**, under the lowest of them, says the RMSD and over how many
  atoms - for chains, over the alpha carbons kept - and for three or more,
  from the least to the most. Clicked, it has a row for each by its
  colour, with its RMSD, and under it, a line each and only where there
  is such a thing to say:
  - how many pairs of two chains were left out as more than 2.0 Å apart,
    and the RMSD if the two are laid over all that were aligned; or that
    too few came near for any to be left out;
  - what it was laid by: the same atoms and bonds, the same skeleton, the
    part they share; which chain is on which, by sequence or by residue
    numbers, and how many of the residues are identical; for two alike in
    fold alone, that they are, and not shown to be related - of several
    chains on several, which pairs are so (`chains.foldOf`); for two alike
    only where they repeat or only at their ends, that, and not shown to be
    related, or that they are too short to show it (`chains.doubt`) - of
    several chains on several, that not all are shown to be; for chains of
    repeats, in how many other places along them they fitted nearly as
    well;
  - what the two hold otherwise: centres, double bonds and axes the other
    way round, metals arranged otherwise;
  - what was not compared: a metal's arrangement, a place's handedness;
  - that they are mirror images as they stand, where nothing that Meno
    reads is the other way round;
  - that another pairing, a larger part or two other chains could do
    better, where not all could be tried.

  Each line is true by itself and short enough for the width of the
  chip, since any of them can stand together. The numbers, and what
  differs, are said of the two as they are now: worked out anew in
  another frame shown, or once an atom is moved. What was found of the
  shapes as they were laid - how many came near, other places along
  repeats - is said as past. The row says its name too, so a chip of its
  own that says no more than the name fades out while they are
  superposed. One with frames keeps its own, under the one they share,
  and the signs of their notices stand in one row at the corner of them
  all. The chips' room counts as theirs: what is put on the page later
  is put clear of it.
- **Changed after.** An atom deleted that was one of a pair: the pairs
  left are what it is laid by now, and the number is theirs; of a chain,
  or with fewer than three pairs left, there is no number any more, and
  the chip says that it is kept as it lies. The structure stays where it is seen. The one the
  others are on deleted: the others stay as they are, without a number, and
  the chip says of each that it is kept as it lies.
  One left alone is a molecule as any other.
- **Taken apart.** *Separate*, on their menu: each goes to the free place
  nearest the first, over nothing on the page, turned as it is seen. *Superpose* again lays them anew. Each is
  one step to undo.
- **Copied and saved.** Copied and pasted, all of them are superposed; one
  alone is a molecule by itself. Some of them, without the one they are
  laid on, are superposed still, as they lie, by the moves they are seen
  by: without an RMSD, as where that one is deleted. A picture and a film
  show them as the page does; in a film through their frames they are laid
  anew at each moment, by where their atoms are then (docs/RENDER.md); at
  a moment when those are in a line, as midway between two frames a file has
  turned half round, they keep the turn of the moment before.
  Written in one set of coordinates - copied as structures for another
  program, a PDB file, what a plugin's writer is given - each has its move
  applied, so that they are superposed there too: the atoms are written at
  their true size, and so are their distances from the first, however
  large they are shown (`utils/superposition3d.ts` `writtenTogether`); and
  so in each model of a PDB file of every frame. A workspace file keeps
  each one's own coordinates and its move (docs/FILE-IO.md).
- **Not yet.** Atoms chosen in each of them as what to lay them by, and
  chains whose residues are paired by their shapes where their sequences
  do not align them.

## Under the pointer in 3D

What a chemist sees in front under the pointer is what the pointer takes:
the light that follows it, a press, a press and hold and a right-click all
ask one function (`components/frontPart.ts`), so that none of them takes a
thing another does not.

- **What is drawn, and nothing else.** A line through the pointer, along
  the camera's view, takes the first ball, stick or ribbon band it meets,
  each at the size and in the place it is drawn: the frame shown, turned,
  magnified, curved sticks along their curve. An atom that is not drawn - a
  chain's, under its ribbon; a water beside ribbons; a hydrogen left out -
  takes nothing. With a ribbon and atoms both shown, the nearer of the two
  at that place is taken.
- **What it is of.** A ball is its atom. A stick is its bond, except where
  a look draws sticks alone: there the joint its sticks make, as far along
  each as the atom's ball is wide, is the atom. A stick from a metal to a
  ring's centre is the molecule's, no bond of it. A ribbon is its residue,
  and a press on it takes the residue's backbone atom - the alpha carbon,
  a nucleotide's phosphorus - as before.
- **Easy reach.** A ball and a stick have none past their own edge. A
  ribbon has 1.3 Å about each residue's backbone atom (`RIBBON_REACH`, an
  arrowhead's half width), and a molecule 16 px round its outline
  (`BODY_PX`), by which it is lit, turned and selected whole. Each counts
  only where nothing drawn is under the pointer, of any molecule: a
  ligand's ball beside a coil is the ball, however near the coil.
- **Several molecules.** The nearest to the eye of what the line meets, not
  the last placed; at one height, the last placed, which is drawn over the
  other. Of a stack, only the one shown.
- **Cost.** It is worked out from the shapes, not read from a picture, so
  it is the same without WebGL. The balls and sticks are kept for as long
  as a molecule stands in one look and frame; of a ribbon, only the
  stretches whose round the line passes are met triangle by triangle. In
  an entry of 5 500 atoms with 110 000 triangles of ribbon, one question
  takes 0.16 ms, and the first in a look or frame 9 ms (measured,
  2026-12-22).

## Stacks

Asked for by the maintainer on 2026-10-12: many molecules opened from one
file are shown the way a molecule's frames are, one at a time.

- **What makes one.** A file that brings several molecules in 3D - an SD
  file's 3D records, a PDB entry's models of different atoms - opened,
  dropped or pasted as a file. They stand in one place, where the first
  stood in a row before, as a stack of their own (`Molecule3D.stack`,
  `utils/stacks.ts`), numbered after the document's own stacks. A file of
  one molecule, a calculation's output (one molecule and its frames) and a
  workflow's results are no stack. One pasted out of its stack, or left
  alone in it as the rest are deleted, is a molecule of its own.
- **One shown.** The stack shows one molecule. Its chip, just below it,
  says which of how many and the record's title where its file gives one
  (*3 / 60  aspirin*: an SD record's first line, kept on the molecule as
  `title`) and, clicked, is a slider
  through them, as a molecule's frames' chip is (`StackChip3D`). It is the
  stack's chip, not its molecules', so a drag along it goes on through the
  stack. Which one is shown is the view's (`stacksShown`), as a frame is,
  not an undo step. Workspace files keep it, as they keep frames.
- **Going over.** The molecule let go of comes towards the viewer, larger
  and fading out of sight, while the next rises from behind, smaller at
  first, fading in: 0.42 s, eased. Gone through quickly, only the last two
  let go of are still drawn as they go. The next is turned as the one let
  go of was, so that each is seen against the last as it was.
- **What it is to the rest.** What is out of sight is not drawn, not under
  the pointer. Pressed and selected by itself, the one shown is what is
  copied, cut or deleted, and the stack shows its next. Taken by a box or a
  lasso round it, or by Select all, the stack is selected whole, by the one
  it shows (`stacksWhole`, `stacksTaken`): Delete, a cut, a copy and a drag
  with the copy key held take every molecule of it, one undo brings them
  back, and a copy pasted is a stack showing the one it showed. It stays
  whole while other things are added to the selection or let go, and as it
  goes over to its next; a press on it alone selects the one it shows
  again. The one shown moved, the stack moves with it: it stands in one
  place.
- **A grid.** *Lay out as a grid*, on the molecule's menu, lays the stack's
  molecules out where it stood, in rows about as many as its columns, each
  cell as wide as the widest molecule and a bond's room between: every one
  shown, each a molecule as any other, one undo step. *Stack again*, on any
  of them, stacks them again where the grid was, that one shown.
- **Saved.** Each molecule says its stack and whether it is laid out as a
  grid; the one a stack shows says so.

### Stacks of drawings

Asked for by the maintainer on 2026-10-12, after the stacks of molecules:
a file's several records drawn flat - an SD file's 2D records - stack the
same way.

- **What makes one.** A file read as several records drawn flat (its
  reader says each record's atoms and its title: `StructureRead.records`).
  Each record's atoms say their stack, their record and its title
  (`Atom.stack`), and every record stands where the drawing's middle was;
  the file is centred on the first. Added to a canvas, a stack is numbered
  after the document's own. One record pasted out of its stack is a
  drawing of its own.
- **One shown.** The stack shows one record, with the chip a stack of
  molecules has (`StackChips2D`): which of how many and the title, and,
  clicked, a slider. Which is shown is the view's
  (`recordsShown`), not an undo step.
- **What is drawn and what is kept.** The canvas works on the drawing as
  shown: the store's `model` is the records shown and the rest, made from
  the document's whole drawing (`fullModel`), so drawing, the pointer, a
  box, Select all, Clean-up and the keys only ever meet what is in sight.
  Every edit goes to the document by atom and bond ids; nothing writes the
  store's `model` back, which would drop the records out of sight. Save,
  Export and a document's link carry the whole drawing, the record each
  stack shows marked (`carriedDrawing`).
- **As a step's input.** A set round a stack holds every record of it, in the
  file's order: its count, its table and its step's state are read off the
  whole drawing (`workflow/wholeFlow`), as a run reads it. Showing another
  record changes nothing of what comes in.
- **Edits keep it whole** (the document's `settle`, `settledRecords`). An
  atom drawn onto a record - bonded to it, however far along - is of that
  record; records bonded together become one. A stack left with one record
  is that record alone, and one whose record shown is deleted shows its
  first. The record shown moved whole, every atom alike, takes its stack
  with it.
- **Lined up as it is opened** (`alignedRecords`; the maintainer,
  2026-11-04). Each record that shares a core with the one before it is
  turned about the middle of what they share to lie as nearly as it can on
  that one - moved, never reshaped:
  - the same structure, atom for atom (`lib/layout/morph` `sameAtoms`: the
    same elements, charges and labels bonded alike, two Kekulé structures
    one);
  - or analogues, on the largest core they share (`commonAtoms`): connected,
    its atoms alike and bonded alike in both, no hydrogen in it, holding at
    least 60 % of the smaller record's other atoms. It is searched as
    McGregor's backtracking does, a bounded number of steps (20,000 for two
    records; 50,000 for a whole stack as it opens, shared out among its
    records), the largest found by then taken. Before it, one core for each
    1,000 of those steps is grown at once, from the atoms about which the two
    drawings are alike the farthest, bond by bond (`lib/layout/coreGrown`):
    in a large molecule that is what they share, or nearly, however many
    units it repeats, and the search has only to do better. The largest are
    grown again by how they then lie, so that a ring or an isopropyl group
    that matches either way about is taken as it is drawn.

  It is mirrored where that lies nearer, only where it has no mark a mirror
  would change: a wedge, a hash, a bold or dashed line, a double bond drawn
  to one side, a mark put by hand. A record sharing too little keeps the
  file's orientation, and those after it line up on it. Of cores as large,
  and the ways each lies, the one by which the fewest bonds change
  (docs/PRESENTING.md, *Two structures*), then the one that lies best, with what is outside it
  nearest what is outside the other's, then the one that moves its atoms
  least, so a ring turns the least it can.
- **Going over** (`StackSwap2D`, 0.42 s, eased). Where the record let go of and
  the next share a core, the one is drawn becoming the other, as a talk draws
  it (`utils/becoming`; docs/PRESENTING.md, *One thing becoming another*): what
  the two share is one drawing all the way, each atom of it going from where it
  stood to where it stands in the next, turned as one the shorter way round,
  a group whose ends change sides turning over about the bond it hangs by;
  what only the first has goes first, and what only the next has comes last, so
  no moment shows an atom with more bonds than it has in either. Records
  sharing too little - or, where what they share does not lie in one place in
  both, past 300 atoms, or 120 for a core - cross where they stand, never
  growing or shrinking. Steps through a stack faster than one can follow fade
  alone. Each record is drawn on a layer of its own in the drawing's style, and
  the drawing draws the next once it is there. The record shown is kept ready
  on that layer, out of sight, so its labels are set when it goes.
- **A grid.** *Lay out as a grid* on a record's menu lays the records out
  round their middle, in rows about as many as its columns, each cell as
  wide as the widest record and as tall as the tallest, two bonds' room
  between; the records come out of the stack to their places, those that
  were out of sight growing on the way. *Stack again*
  stacks them where the grid stood, the record chosen shown; the others
  fade where they stood.
- **Out of the canvas.** A picture shows the record shown. An SD export
  writes every record as a record of its own, titled as its file titled
  it; MOL and RXN exports write the record shown.

## A thing's notice

What a thing on the page has to say of itself - never of what the chemist
has just done - rests in one small mark beside its top right corner, never
in a band, a pill or a line of words under or over it (the maintainer,
2026-12-10; `components/NotesMark3D`).

- **The mark.** Where anything it says is wrong or wants the chemist - its
  data, a drawing changed since it was made, a step that failed or cannot
  run, a picture that could not be read - the mark is the warning sign a
  compound set's table shows before a row to check (a triangle with "!",
  `NOTES_SIGN`), in the accent colour. Where it only says how the thing is
  - where it was read from, what it was edited from, a render's note - it
  is a ring in the page's grey (`INFO_SIGN`). One mark however much it
  says: where it says both, the warning sign. It is drawn by WebGL with the
  page and scaled with it, 18 page pixels square (`NOTES_SIGN_PX`; a bond
  is 48), 6 page pixels right of the corner, its top level with the
  thing's top, and eases in as it comes, out as it goes, and from the one
  sign to the other.
- **Its words** show only while the pointer rests on the mark, in the
  page's tip (`PageTip`), one line to each, what is wrong first - never as
  the thing itself is pointed at. A screen reader reads them at rest.
- **Pointing at it.** The mark takes the pointer in a round a little wider
  than itself, as one of the page's regions: a set's port beside it is
  pressed first, never the mark, and an atom under it is the drawing's.
  Right-clicked, it opens the thing's own menu where it has one - a
  molecule's, a structure's, a step's card's.
- **What says what.**
  - A molecule in 3D: what its data lacks (*Hydrogens and bond orders*,
    below), and *Its drawing has changed* where the drawing it was made
    from has changed since - *Make again from the drawing* is in its menu
    (which bonded atoms lie across from each other at a metal, or at a
    main-group atom of six bonds, is not looked at: a cis complex redrawn
    trans leaves its molecule in 3D as it was, unsaid); what a calculation
    changed of its bonding, *H moved from N to O*, its bonds still drawn as
    they were given (WORKFLOWS.md, *Bonds that changed in a calculation*);
    in grey, *Edited from conformer 7* (*Editing in 3D*), how many of
    its frames are entries, and *Its search for conformers was cut short: 1
    round, 20 tried*, where it may have more than it shows (*As its search
    goes on*).
  - A structure in 2D, words, an arrow, a shape, handwriting or an arrow on
    the atoms read from a file as something near what the file has: *From <file>: 2 half arrows as plain
    arrows.*, with the warning sign, a line to each and the rest counted
    past five (`utils/nearlyRead`, `lib/doc/nearly`; words, arrows, shapes
    and handwriting: `components/NearlyNotes2D`; arrows on the atoms, where
    their curve is laid: `components/PushArrows2D`). What was read is kept on the thing itself,
    with what the thing was then (`nearly`): so it is saved, copied and
    undone with it, and is said only while every part it names is still as
    it was read. Moved, resized, coloured or drawn in another style, a
    thing is as it was. *Checked against the file*, in its menu, takes it
    away, one step. A file of before has none, and needs no converting. No
    picture, print or export draws it.
  - A structure in 2D read from a figure: its parts still unsure; in grey,
    where it came from, *From <file>, p. <page>* (PDF.md, *Read from a
    figure*).
  - A structure in 2D an edit changed a configuration of: each change, as
    *C2: R, now S* or *changed by Clean-up: C8: R, now unspecified*, first,
    while the structure is as the edit left it (EDITOR-2D.md, *When an
    edit changes a configuration*); and what the layout left marked
    (LAYOUT-2D.md, *When the layout cannot draw it right*).
  - Brackets: a charge written at them that is not the charge of what is
    inside, *2+ is written, but what is inside has the charge +*
    (PRESENTING.md, *Brackets*).
  - A structure in 2D something covers, a part of it or all: in grey, while
    it does, and not in a talk (EDITOR-2D.md, *Front and back*).
  - A picture or a PDF that could not be had: *Could not be read from the
    workspace*, its cross kept (FILE-IO.md); a picture had whose image or
    film could not be opened: *Its image could not be opened*.
  - A step: why it failed, or why it cannot run - its card's line says
    only *Failed* or *Cannot run* (WORKFLOWS.md, *States*).
  - A render: its note, in grey (RENDER.md, *On the page*).
- **Not a notice**: what marks an atom, a molecule's chips, a table's
  columns, a conversation's *Keep* and *Discard*, a padlock, a wire
  refused, a render's frame that failed, a failed wire's colour. They stay
  where they are.
- **Out of the page.** A picture of the page - exported, copied or
  printed - has no mark.

## Hydrogens and bond orders

Built on 2026-10-11, as the maintainer asked: a file of
coordinates - XYZ, PDB, a calculation's output - gives no bond orders, and
an X-ray entry no hydrogens. A molecule drawn as if they were known
misleads as one with its hydrogens hidden does, so a molecule says what is
missing, and what can be found is found by Meno itself: bond orders from a
SMILES, from distances, from the CCD, and from the molecule's shape
(`lib/chem/drawingFrom3d`), and hydrogens (`chem/protonate.ts`). No plugin
is asked, at hand or not. Pure logic in
`utils/completeness.ts`, the requests in `chem/bondOrders.ts`.

- **Said over it.** *No H in file* where the molecule - for a PDB entry,
  its chains while they are drawn as atoms, or a ligand - has no
  hydrogens and is a skeleton (below: `lib/chem/skeleton.ts`); *Bond
  orders estimated, protonation unknown* under it where a skeleton's
  orders were estimated from its distances; *Bond orders
  unknown* where they are - for a PDB entry, while a ligand's are, or
  while its chains are drawn as atoms, whose orders no entry gives (the
  side chains round a ligand, in a look with ribbons, among them); *3
  frames left out* where frames of its file were left out as it was read
  (cut short, or with a place that does not read: never without a word);
  *Atoms in one place* where atoms of it stood within 0.1 Å of another as
  it was read - a damaged file, or none of a molecule's - which are given
  no bond; *Mn-O at 2.45 Å: bonded or not, left open* and *H-H at 1.25 Å: H2
  or two hydrides, left open* where its bonds were found from distances and
  one at a metal says neither (docs/FILE-IO.md, *Bonds by distance*); *1 atom
  left out*, *3 atoms left out* where its file has atoms
  whose element does not read - a PDB entry's unknown atom (X, UNX) - and
  the molecule leaves them out; and what an optimisation or a scan it was
  opened from says of its entries and its convergence. On the canvas
  these rest in the molecule's notice (*A thing's notice*, above): one
  small mark beside its top right corner - clear of a set's name over it
  and of its atoms - however many there are, the warning sign, its line
  growing with it so that its "!" reads, the triangle 15 across; their
  words, one line to each, only while the pointer rests on the mark, in
  the page's tip over the mark - under it only where there is no room over
  it in the view (`components/NotesMark3D`; the maintainer, 2026-11-25).
  The mark takes
  the pointer in a round a little wider than itself, as one of the page's
  regions (`usePageHits`, read where the mark stands as the pointer asks,
  since it rides beside the molecule frame by frame): under a set's port,
  so that a port beside it is pressed, never the mark; over a set's tab and
  edges; after the drawing - an atom under it is pointed at first. Where the
  molecule is shown magnified, the sign stands in the magnification mark's
  row, before it, the two side by side (*Magnified display*). A structure
  in 2D read from a figure has the same mark (PDF.md, *Read from a
  figure*). None where there is nothing to say. Every
  picture made of it (SVG, PNG, EMF) says them over it in words, centred
  over its highest atom, moved up or sideways only as far as it must to
  stand clear of a measurement's value (*Measurements*, above) - but not
  the slides' PDF (docs/PRESENTING.md, *Slides as a PDF*).
- **A drawing of a molecule in 3D** (*Draw as formula*) is read by Meno
  itself (`lib/chem/drawingFrom3d`, `chem/make3d` `formulaOf`) and laid
  out as a SMILES of the same compound is, by the same call, so the two
  are one drawing. Where a plugin was chosen for it in Settings, that one
  reads it, its bonds' orders with it, and Meno lays its drawing out
  (PLUGINS.md, *Several plugins, one role*). What follows is Meno's reading.
  - Its plain hydrogens are counted on the atoms they are on, but one: the
    H of a C=N whose N bears nothing else, where the C's two groups are
    not alike - an imine's N-H, an amidine's, an imidic acid's. It is
    drawn as an atom, on the side it is on in 3D, since nothing else would
    say that side. The E and Z of such a bond are none of its own
    (docs/WORKFLOWS.md), so the drawing is the same compound with or
    without it. The groups of any other C=N (an N-substituted amidine's,
    an iminium ion's) are drawn on the sides they are on too.
  - Its bonds' orders and charges are the molecule's own; where every bond
    is single and its atoms have room for more, they are estimated from
    its shape (`lib/chem/ordersFromGeometry`) and taken only where every
    atom then has the hydrogens the molecule shows. Where they are not, the
    bonds are drawn single, no charge is guessed, and Meno says the orders
    are unknown. Where the lengths alone would give atoms charges, one with
    none is sought first (`unchargedRange` in `ordersFromGeometry`): every
    hydrogen is there, so each atom's valence is known, and bonds that give
    each its neutral valence are the neutral molecule's, whichever way its
    lengths lean - a nitrosamine's N-N=O, a porphine's ring, a flavin's.
    Sulfur and phosphorus then have the lowest of their valences that the
    atoms round them allow (2, 4 or 6; 3 or 5), to any neighbour: an
    ylide's P=C, a sulfur diimide's N=S=N, and sulfur trioxide's three S=O
    where the three oxygens are no pyramid, as a sulfite's are. This rule is
    Meno's own. It is not taken where the lengths are those of another
    number of electrons (below): a viologen is read with its two charges,
    said. An oxygen that lends a boron of four neighbours a pair keeps its
    own two bonds: a ketone on boron trifluoride is C=[O+]-[B-]. A molecule
    of oxygen is O=O, and it is said that it has two
    unpaired electrons, which that does not say. A molecule of more than
    750 atoms, hydrogens counted, is refused and the number said
    (`chem/formulaReadOff` `MOST_DRAWN`): as many are read in 30 ms, or in
    half a second where every carbon might be a stereocentre, and the time
    grows by far more than the atoms. One of more than 150 is read in a
    worker, while the page draws on. Each molecule of a file is read by
    itself: one with no hydrogen beside one that has some, carbon monoxide
    in water, is held to that it has none.
  - **Its charge.** A neutral molecule before an ion: a reading of no net
    charge is taken before any that has one - a nitro group's, an N-oxide's
    or a zwitterion's charges make none. Where only one with a net charge
    fits, and the file or its calculation gives none, that is always said,
    of a common ion too: *Read with charge -1: the file gives none.* Where
    the molecule without it has an odd number of electrons, *With none,
    this is a radical.* is said after it: coordinates do not tell an
    acetate from an acetyloxyl radical. A charge the file or its
    calculation gives is used, and said where the reading has another. With
    a metal, the metal's is what is said (below).
    An iodine, bromine or chlorine with two bonds, both to carbon and bent
    (120 degrees or less; a diaryliodonium's are 90 to 100), is a halonium,
    its charge on it; in a line, as an iodanide's two lie, it is not known.
    An oxygen with a double bond and a single one, and the charge - a ketone
    with a proton or a methyl on its O, a pyrylium - is read last, where no
    other reading fits, so that an ion that can have its charge on a
    nitrogen, a protonated amide or a rhodamine, has it there.
  - **A salt's anion** beside its cation is read as what it is
    (`lib/chem/loneIons`): a chloride, bromide or iodide, one atom with no
    bond; a tetrafluoroborate, a hexafluorophosphate, a perchlorate. Its
    charge is counted as if the file gave it, so that a hydrochloride has no
    net charge and nothing is said; where the rest does not balance it, the
    net charge is said as above. The other molecule is read as ever, but of
    two readings with a charge the one that goes with the anion is taken:
    methylene blue's cation, not the anion of the same atoms. A halogen
    nearer to another atom than 0.7 A over a bond's length is leaving it or
    coming to it, and is no ion; a hydrogen between a cation and a halide,
    closer to the halide than 1.9 to 2.2 A, may be either's, and is told.
    Where the other molecule cannot be read, neither is given a charge.
    Other anions of no hydrogens - a sulfate, a phosphate, a cyanide - are
    not told by their atoms alone, but by their valences, as any molecule
    is: beside their cations they are read with their charges.
  - **A metal held by two atoms of one group.** Sodium 2.3 A from both
    oxygens of an acetate is 2.6 A from its carbon, as near as a bonded
    atom may be to so large a metal, and a file's distances bond them. The
    metal is held by the two, in the plane of the three: the line to the
    atom between them is no bond (`heldBetween` in
    `lib/chem/drawingFrom3d`), and goes as the orders are learnt. A ring's
    atom between two nitrogens, with the metal on the ring's face, keeps
    its own. An alkali or alkaline earth metal or a lanthanide has no line
    to the middle atom of an anion however it stands to it, folded out of
    that plane or held by one of its atoms or three: a carboxylate, a
    nitrate, a sulfate, a phosphate, a perchlorate, a tetrafluoroborate, a
    hexafluorophosphate, whose middle atom has every bond it can. Nor has
    an alkali metal one to another such metal, each held by an atom that is
    no metal: two sodiums across an alkoxide's oxygens. A bond of a metal
    to an alkyl's, an aryl's or a carbonyl's carbon is none of these.
  - Atoms of which one that is no metal has more than twelve neighbours by
    distance are a crowd and no molecule - a disordered ion written over all
    its places. Their orders are not read, and stay unknown.
  - An estimate is no answer where the lengths do not settle it
    (`lib/chem/orderSettled`): where the same hydrogens fit a compound two
    electrons away - a hydroquinone's dianion and its quinone, squarate,
    croconate or rhodizonate and the ketone of as many C=O. It is said to be
    unknown. A ring's lengths are placed between the two compounds' usual
    ones: up to 0.4 of the way to the dianion's it is the ketone; a
    diketone or quinone from 0.4 to 0.7 is drawn and told as not certain,
    past 0.7 unknown; a ring of nothing but C=O is unknown past 0.4. Two
    charges the same atoms do without - an amide written C(-O-)=N+ - go
    together.
  - A molecule with its polar hydrogens alone - a crystal structure's
    ligand - is read with its carbons' hydrogens counted by their valence,
    which leaves other compounds of the same atoms: a double bond more or
    fewer, or elsewhere, or a proton away (succinic and fumaric acid, NADH
    and NAD+, a ketone and its enolate). The reading is held against each of
    them (`lib/chem/orderRivals`): every bond's length to the usual range
    of its kind, a carbon's angle or its height off its neighbours' plane, a
    double bond's twist, a charge, a ring's aromaticity - each weighed by
    how poor the molecule's own places are, as its bonds show it. The one
    that fits best is drawn; where another fits about as well, or a bond is
    outside the range of the order it is drawn with (`lib/chem/lengthsOff`),
    the atoms are told: *Bond orders not certain at 3 atoms: O1, C4 and C5*,
    and they are selected on the formula. A double bond as long as a single
    one is never taken, however flat its carbons lie: told. Told too is an
    oxygen with no hydrogen on a carbon with no double bond, unless a metal
    is on it: its ion is in no crystal by itself, and a C=O placed too far
    from its carbon looks so.
    The ranges are the usual ones of organic molecules; the weights and the
    margin were set by measuring: over 79 neutral molecules with polar
    hydrogens alone, their bonds taken by distance as an XYZ file's are,
    each read four times with every atom moved at random by a standard
    deviation of 0.02 A along each axis, 84.5% are right and nothing said,
    12.3% right and told, and 3.2% said to be unknown; at 0.05 A 40.5%, 45.9%
    and 7.6%, and 6.0% wrong and told. None is wrong and not told.
  - With all its hydrogens each atom's valence is known - but a file may
    lack one, or hold a carbene, a radical or an ion, which valences alone
    make another compound of. So its places are asked as well.
    An atom of two double bonds, or of a triple one, has its neighbours at
    150 degrees or more (180, 163 in cyclonona-1,2-diene, 156 in
    cyclooctyne; a carbene's 100 to 115): else the orders are unknown, as
    benzyne's are. A bond outside the range of its order's length is told
    (`lib/chem/lengthsOff`), as without them; so is a sulfur's or a
    phosphorus's single bond to oxygen longer than 1.8 A (1.57 to 1.75), but
    a sulfurane's: sulfur trioxide with a water beside it. Not told is a
    bond to a carbon that has four neighbours, which is single however short
    it is; and a ring of four's bonds are held to their own orders,
    not to ones shared round the ring (cyclobutadiene). A carbon read with a
    double bond to carbon, nitrogen or oxygen whose three angles come to less
    than 340 degrees (360 where it is flat, 328 where it has a fourth bond)
    is told too: hydrogens are missing there. A hydrogen on no atom, one
    between two atoms bonded to both, and a hydrogen bond of 1.5 A or less
    from a cation to an anion, whose proton either may have, are told at
    those atoms.
  - Where the file is a calculation's output, of one molecule with all its
    hydrogens, that says its charge and no unpaired electrons, how many
    electrons it has is known, and every atom is there: neither its lengths
    nor the compounds an electron or two away (below) make its orders
    uncertain. A reading of another charge than the calculation's is not
    taken.
  - The compound two electrons away, or one: a ring system keeps its
    hydrogens as it takes up electrons or gives them, and its lengths alone
    change - cyclooctatetraene and its dianion, naphthalene and its radical
    anion, a tetrathiafulvalene and its cations. For each conjugated part
    of 5 to 48 atoms (`lib/chem/electronsNear`) the lengths a simple
    molecular orbital calculation gives for the electrons read, and for one
    and two more and fewer, are held against those of the molecule: where
    another number fits clearly better, every atom of the part is told. An
    atom holds its electrons the less the more it has, so that a donor and an
    acceptor in one molecule (a squaramide, a dimethylaminobenzylidene
    malononitrile) share them as they do; and all lengths may be 0.01 A or so
    longer or shorter together, as another method's are. For an ion whose
    charge the file does not give, less is enough to tell the radical without
    one: phenoxyl's lengths are not taken for a phenolate's. A
    force field's rings, their six bonds evened out, are not taken for an
    ion's: the evened lengths are one more thing they are held against. A
    metal's porphyrin is told so too, and is drawn as its oxidised ring with
    four pairs lent, its two charges not given: a limit.
  - Over 208 neutral molecules with all their hydrogens, their bonds taken
    by distance as an XYZ file's are, each read four times with every atom
    moved at random by a standard deviation of 0.02 A along each axis,
    98.2% are right and nothing said, 0.8% right and told, 1.0% unknown; at
    0.05 A 67.9%, 27.5% and 3.7%, and 0.8% wrong and told. None is wrong
    and not told, up to 0.1 A; nor is one with any one of its hydrogens
    taken away.
  - A sheet of many fused rings is given up on early, as unknown: the
    search for one conjugated part takes 30,000 steps at most (54 carbons
    take 27,000; phthalocyanine 11,000).
  - One with no hydrogens at all is still refused, as a skeleton, where an
    atom of it would bear some (`lib/chem/skeleton`). One whose atoms would
    bear none - carbon dioxide, a triiodide, a metal's carbonyls and
    cyanides - has all it has, and its valences and electrons are held to
    that as any other's: a triiodide is unknown, no chain of three
    iodines, and a dicyanidocuprate's charge is said not to be given. So
    is one held together by halides on two metals each unknown, with no
    hydrogen in it: Rh2Cl2(CO)4, Al2Cl6.
  - A ring or chain bound to a metal through all its atoms - ferrocene's
    rings, benzene's on chromium, an allyl - is drawn bound at its middle.
    Its atoms' bonds to the metal take none of their valence; an odd number
    of them leaves one with no double bond, its hydrogens as they are, and
    no charge is given. A carbonyl on a metal is written [C-]#[O+], as in a
    complex's formula.
  - Its centres, double bonds and allenes are read from where its atoms
    are, and a flat square's or an octahedron's opposite donors; a donor
    whole without its metal keeps a coordination bond. A configuration the
    places do not show clearly - the bounds a SMILES laid on a molecule in
    3D is held to, and its labels - is not drawn, whichever way they lean
    (here and in the labels one three of a centre's four groups may be
    flat, as beside a ring of three or four, where the other three agree,
    but not the three without its hydrogen, which is most often put there
    by a program, nor the three without a metal, which stands over a flat
    ring or a double bond that it binds; a SMILES is refused by all four
    threes only: `plainSenseAt`; a bridgehead of bicyclobutane, whose rings
    hold all four of its bonds to one side of it, is read by the way round
    its four neighbours stand: `fanned`):
    the bond or the centre is left open, as a drawing leaves one, and one
    sentence says which: *C1 is nearly flat in 3D, and is drawn without a
    configuration*; *C1=C2 is twisted nearly a right angle in 3D ...*; an
    allene whose two ends' groups lie nearly in one plane. A cage's corners
    that could be no other way are given no wedge (cubane, quinuclidine).
    A C=N that moves with a hydrogen beside it, an amidoxime's, is drawn
    with its groups on the sides they are on.
  - What the drawing does not say of the molecule is said once, in words:
    two rings held turned about the bond between them, where the other
    turn is another molecule (three or more of the four places beside the
    bond bear a group other than H and F; a ring's N with no double bond of
    its own is an end as a carbon is, as in methaqualone; no barrier is
    reckoned: a limit); a
    metal's donors arranged in no flat square or octahedron; the way three
    chelates turn round a metal; which face of a chain a metal is on, where
    the other would be another molecule (a ring's is drawn, by its front
    edge: docs/LAYOUT-2D.md, section 7, *Which face the metal is on*; said
    where the drawing has none); a metal's charge (below); a charge
    or multiplicity it was calculated with that the formula does not have.
  - **Held to what is drawn.** Each conformer a search gives is read before
    any is counted, ranked or shown (`chem/heldAsAsked`), and kept only
    where it has every centre, double bond, axis and run the drawing shows,
    and what was chosen of what it leaves open. One that has not is another
    stereoisomer: it is set aside, and *How it was made* says how many ("3
    of 10 came out as another stereoisomer: set aside", *Stereo*). A wedge
    at an atom that is no stereocentre asks nothing: two methyls on one
    carbon, a cyclohexanol's OH. Where none of a search's conformers is as
    asked, what came is shown and what was not kept is said, atom by atom.
    So on the page, in a conversation and in a workflow's step. The mirror
    image's block, where one of two enantiomers is made as the other's, is
    the drawing's own with each wedge turned over (`chem/blocks3d`
    `mirrorBlockOf`): a cage drawn in perspective states its centres in
    both, by the wedges that say its depth.
  - **By relation, not by label.** What a stereoisomer is asked by, and
    held to, is how its centres stand to each other. In the trans
    1,3,5-trimethylcyclohexane, one methyl across from two, either of the
    two turned alone gives the same compound, so neither has a sense of its
    own to keep; both turned give the cis one. So the three are held: a
    centre is left free only where no way of turning it, alone or with the
    other free ones, makes another compound (an isopropyl's CH; the C3 of a
    pentane-2,3,4-triol whose C2 and C4 are alike) - `lib/chem/identity`
    `tellingTogether`, asked by `chem/menoIsomers` `asGiven` and by
    `chem/pageMirror` `elementsOf`.
  - **Which face of a ring in 3D.** A structure drawn with its metal on one
    of a ring's two unlike faces is made in 3D with it there. The toolkit
    that makes conformers has no word for it and gives both, so each that
    comes back is read (`chem/facesMade`), round by round, before any is
    counted, ranked or shown. One with the other face at each such ring is
    the mirror image, and is reflected, where nothing else in the structure
    has a hand; where a centre or an axis has one, it is a diastereomer, and
    set aside. *How it was made* says how many came as drawn, reflected and
    set aside (*Ring face*). None with the face drawn: no 3D structure is
    made, and it says so. So on the page, in a conversation and in a
    workflow's step. A ring drawn flat asks for neither face, and keeps both.
  - **A metal's charge** is not given by a file of coordinates (one metal,
    in a calculation's output, is given what is left of the charge it was
    run at). It is said not to be there where the metal has no bond, or
    only pairs lent it, or its anions are beside it, or the electrons are
    odd in number, or its bonds are not a neutral compound's
    (`lib/chem/metalStates`): by its state, as many as a neutral compound
    of it has (a tetrachloridozincate has four, a hexacyanidoferrate six;
    two on an iron, a cobalt or a chromium that no carbon holds, or one on
    a manganese, are as well a cation's of the next state); and, bound to
    carbon, by its count of electrons, which is eighteen for a neutral
    compound of groups 6 to 9, or sixteen with four donors in group 9 and
    with five in group 8, one of them a carbonyl at most. With no carbon on
    it but a nitrosyl in a line with it, it is an ion's where it would have
    more than eighteen. The count is not asked of a metal bonded to
    another or sharing a donor with one, nor of one in a state of four or
    more with no carbonyl or cyanide on it.
    A few neutral compounds of another count or state are said to lack a
    charge too, their drawing right as it is: chromocene, RhMeCl2(PMe3)2,
    the dihydride of an iridium's PCP pincer, CpRuCl(PMe3), FePh2(PMe3)2,
    BiF5, and decacarbonyldimanganese, whose long bond between the two
    metals is not found by distance.
    What the atoms do not tell stays unsaid, and the ion is drawn as the
    neutral compound: a sandwich of one electron more or fewer (ferrocenium
    as ferrocene, bis(benzene)chromium's cation); a metal with as many
    halides as a neutral compound of a higher state has (WCl6 and its
    dianion, MoF6 and its anion, UCl6 and its dianion); a copper(II) of one
    halide and three neutral donors in no flat square, as a copper(I)'s; a
    zirconocene's dication with two waters; two metals bonded to each other
    (octachloridodirhenate, octachloridodimolybdate); a tellurium's or
    another main-group atom's ion with as many bonds as a neutral compound
    (hexachloridotellurate). A charge from its calculation settles each.
  - **What no file of coordinates tells.** A radical ion or a triplet with a
    neutral molecule's atoms may be read as that molecule, where its
    lengths do not say otherwise, unless its calculation's charge or
    multiplicity is there. And a file may hold one half of a molecule that
    lies on a centre of symmetry: half of an oxalic acid is read as formic
    acid, half of an oxamide as formamide, half of a bitetrazole as
    tetrazole.
- **Found from its shape.** As a molecule comes in, opened or pasted,
  with its orders unknown, they are sought once: with the plugin's
  request that draws one (`drawing_of`, `perceive`: RDKit's
  `DetermineBondOrders`) where the plugin is set up already, and by Meno
  where it is not, or where the plugin does not find them - its own
  reading, the one a drawing of the molecule is
  made from (above; `chem/bondOrders.ts` `ordersRead`). Nothing is set up
  because a file was opened. What is found is learnt of the molecule, with
  no undo step of its own: the 3D view draws it, and what is copied,
  exported or calculated from the molecule has it. A PDB entry's ligands
  are each sought alone; its chains are not.
- **Only what is settled.** By the plugin, a molecule's orders, or a
  ligand's, are sought only where it has hydrogens. By Meno, they are
  given only where its reading is certain at every atom, with the charge
  the file or its calculation gives (none, where they give none) - and,
  where the
  molecule has its polar hydrogens alone, fits its places twice as clearly
  better than any compound beside it as a drawing asks (`CLEAR`), since they
  go on into its files and calculations; else they stay
  unknown, every bond single and no charge given, and the molecule is
  marked so. What no reader can tell is a molecule whose places are
  another's: a double bond modelled with a single one's length and angles
  is given as single. Left unknown too are a molecule whose charge or multiplicity,
  as its calculation has them, is not the one read; one with a metal whose
  charge the file should give and does not (above, what a drawing says of
  it); a ligand bonded to a chain, which is not whole
  without it; and a ring or chain of an odd number of atoms on a metal,
  ferrocene's, whose atom without a double bond a file has no word for. A
  metal's bond to a donor that is whole without it is a coordination bond,
  from the donor. A plugin's answer with another charge than the file's or
  its calculation's is not taken either: Meno's own reading is, or none.
  Neither way seeks them for more than 400 atoms, nor of a file whose
  frames have not all the same bonds - a reaction's path, a scan that
  breaks one: no one set of orders is all of its frames'. The
  orders of a molecule left unknown can be given from a SMILES, or
  estimated from its distances, asked for (below).
- **With a charge the file does not give.** Orders Meno reads only with a
  net charge, an acetate's as well as a radical's, are not given by
  themselves (`chem/ordersOffered.ts`). The mark stays, and says them under
  *Bond orders unknown*: *Read with charge -1: the file gives none. With
  none, this is a radical.* and *Click to set its bond orders with this
  charge.* A click on the mark, its pointer a hand then, gives them with
  their charges, as one undo step (*set bond orders*). Of a PDB entry's
  ligands each is said by its name, three of them, then how many more; the
  click gives them all. What was read is kept beside the document, not in
  it: an edit of the atoms or bonds drops it, and the molecule is read
  again as it then is, as it is when the file is opened again.
- **Estimated from distances** (asked for by the maintainer, 2026-10-11:
  from the menu, worded as an estimate, and no mark once made). *Estimate
  bond orders from distances* on a ligand, or a molecule, works without
  its hydrogens and without the RDKit plugin
  (`lib/chem/ordersFromGeometry.ts`). It weighs three things. A bond's
  length is read as an order between one and three against the sums of
  its atoms' single-, double- and triple-bond covalent radii
  (`lib/chem/elements.ts`: Pyykkö's, as collected in J. Phys. Chem.
  A 2015, 119, 2326, from Pyykkö and Atsumi, Chem. Eur. J. 2009, 15, 186
  and 12770, and Pyykkö, Riedel and Patzschke, Chem. Eur. J. 2005, 11,
  3511). An atom's shape says how many double bonds it can have: a carbon
  with three neighbours in a plane has one; pyramidal, none; with two in
  a line, a triple or two doubles. A flat five- or six-membered ring
  whose electrons make 4n+2 is taken as aromatic, which is how such rings
  almost always are - each atom's electrons counted as a drawing's are
  for the aromatic rings it shows (`lib/chem/perception/aromatic.ts`), so
  a phosphole's P, an arsole's As and a tellurophene's Te give the ring
  their lone pair as a pyrrole's N and a thiophene's S do, and an atom's
  double bond into a ring fused with its own counts for its ring. No atom
  is charged while the orders are chosen, so a ring aromatic only as an
  ion (a cyclopentadienide, a tropylium) is not taken as aromatic; and a
  seven-membered ring is not looked at. The orders chosen
  are those, of all the shapes allow, that fit the lengths best with the
  most aromatic rings: a search over each conjugated part. A sulfonyl
  has two S=O and a phosphate one P=O, to its shortest oxygens, as an
  arsine oxide its As=O and a stibine oxide its Sb=O; a chlorine,
  bromine or iodine holds the oxygens bonded to nothing else by as many
  double bonds as bring it to a valence of 3, 5 or 7 (iodosylbenzene's one,
  an iodyl's and a chlorate's two, a periodate's three); a nitro
  group's charges are N+ and O-. Bonds to metals stay single; a
  metalloid's (B, Si, Ge, As, Sb, Te) count in its neighbours' valences
  as a nonmetal's do, so SbPh3's rings are aromatic and nothing on them
  charged, as AsPh3's (foundation part 3, B3, 2026-11-16; before, Sb's
  bonds were taken as a metal's here). **Groups come before lengths**
  (2026-12-27: the haem of a PDB entry whose acids are badly placed was
  read as C(OH)2 beside a C=C). Without its hydrogens, a group whose heavy
  atoms leave one reading is read so whatever its lengths, and only which
  of its ends has the double bond stays theirs (`usualOf`): a carbon with
  two oxygens at an end is an acid's, one C=O and one C-O; a phosphorus
  with three or four oxygens has one P=O, a sulfur with two or three two
  S=O (one, with three neighbours), a nitrogen with two is a nitro
  group's; a carbon between a nitrogen and an oxygen at an end is an
  amide's, one with two nitrogens an amidine's, with three a guanidine's.
  Where the shape and each length say a saturated carbon, a hemiaminal and
  an aminal stay so; in a ring that may be aromatic a lactam or its lactim
  is the lengths' to say. **A length no bond has is not read**: one shorter
  by 0.15 Å than the double bond's radii (the triple's where there may be
  one; 0.25 Å under them at a P or an S), or longer by 0.25 Å than the
  single bond's, says that an atom stands in a wrong place. The farther
  out it is, the less the lengths and angles of its two atoms count (half
  at 0.15 Å), and a bond with nothing left to go by is single. Where a bond
  that could be double was left so, the molecule's notice says it: *C2-C3
  (2.30 Å) is too long or too short for a bond, so the bond orders beside
  it are a guess. Check them, or undo and give them from a SMILES.* Measured
  on the CCD's five components in `testdata/ccd`, each atom moved a way of
  its own, 200 times: moved by 0.1 Å, 24,212 of 26,200 orders were right
  before and 24,420 are now; by 0.2 Å, 22,850 and 23,264; by 0.3 Å, 21,890
  and 22,611. In their own places, and moved by 0.05 Å, none that was right
  became wrong; by 0.1 Å 23 did, by 0.2 Å 73, by 0.3 Å 211. In a ring that
  may be aromatic, shapes and lengths count as they did: its bonds say each
  other's. **A porphyrin keeps its double bonds** (2026-12-27: a methyl
  and a vinyl of a PDB entry's haem were read as =CH2 and =CH-CH3, where
  the ring's own lengths left a carbon over). Four pyrroles joined in a
  ring by four carbons, none of the twenty saturated by its shape
  (`lib/chem/porphyrinShape.ts`), have eleven double bonds among
  themselves: one at each carbon, and at two of the four N, across from
  each other - the two whose bonds read the shorter. None goes to a
  group on the ring; and where a vinyl's bond to it reads short, that
  counts for the vinyl's own C=C. A group on a saturated carbon stands
  out of its pyrrole's plane, by 30 degrees or more, whatever the
  lengths: so a chlorin's ring, a bacteriochlorin's or a phlorin's, and
  one with an O or an N at an end on it, are read as before; so are
  phthalocyanines, their links N. The bonds of the CCD's haem that are
  right, by either pair of N, of 50 in its own places: 46 before, all 50
  now; of 10,000 in 200 runs, each atom moved by 0.05 Å, 9,210 and
  9,974; by 0.1 Å, 8,968 and 9,925; by 0.2 Å, 8,545 and 9,571; by 0.3 Å,
  8,236 and 8,958. Of these, 35 that were right are wrong now, each a
  propionate's CH2-CH2 beside a bond that was wrong before. The haems of
  4HHB (four) and 8CAT (two) are each read whole, where none was. Where an
  atom's shape asks for a double bond it cannot have, nothing is changed
  and the orders stay unknown. Otherwise they are drawn - with no mark
  but on a skeleton, which says its protonation is unknown (below) - and
  a later SMILES or CCD replaces them. Comparing lengths with bond-type
  radii, and counting a ring's electrons, are ideas from the maintainer's
  ACCeL; the code is Meno's own. Checked (2026-10-11) against 120
  molecules made in 3D by RDKit with their hydrogens taken away: all
  right; 98% with each coordinate shaken by 0.01 to 0.02 Å, 68% at
  0.05 Å. Against the CCD's 41 components on their ideal coordinates, all
  but heme (heme too since 2026-12-27). Against ligands as X-ray entries
  place them (1STP, 1HSG, 3PTB, 1M17, 1IEP, 3ERT, 4HHB, 2RH1, 1ATP, 1F88,
  1A6M): 21 of 24. The three wrong were two hemes (with which of the
  porphyrin's nitrogens carry hydrogens swapped, the same in a complex) and
  dioxygen, read as single.
  Tautomers are the estimate's weak point: which nitrogen of a histidine
  carries the hydrogen.
- **Where a ligand's are given.** A right-click on an atom or a bond of a
  PDB entry's ligand has, below what acts on the atoms, that ligand's
  bond orders and its hydrogens (`utils/menuOn3d.ts`, `completedFrom`):
  *Ligand's bond orders from SMILES…*, *Estimate ligand's bond orders
  from distances* and *Add hydrogens to ligand…*, each where it applies.
  With several atoms selected they are there where one ligand holds them
  all. A metal is its residue's ligand's - a heme's iron, bonded to it in
  the entry or not - or else the one ligand's it is bonded to; a free
  ion, and one that a chain alone or several ligands hold, has none of
  these rows (`utils/completeness.ts`, `ligandOf`). The entry's own menu has the same rows where it can say which
  ligand: the only one the entry has, or, with the entry selected whole,
  the one under the pointer. Each row names the ligand, as an entry's
  chains are not completed (below); a molecule that is no PDB entry has
  the rows on its own menu alone, as *Bond orders from SMILES…*, *Estimate
  bond orders from distances* and *Add hydrogens…*. Where only the bond
  orders are missing, the row for the hydrogens is there, greyed: *Add
  hydrogens to ligand… (needs its bond orders)*.
- **Given from a SMILES.** *Bond orders from SMILES…*, or a ligand's: a
  card over the canvas takes its SMILES, and each bond has the order the
  SMILES has for it, each atom its charge. One undo step. Meno reads the
  SMILES and lays it on the molecule itself, with no plugin
  (`lib/chem/ordersFromSmiles.ts`, `lib/chem/wholeMatch.ts`); the
  molecule may be several apart, a salt or its water with it.
  - *Which atom is which.* The SMILES must be the ligand's heavy atoms and
    bonds, all of them. Where it can be laid on them in several ways, the
    hydrogens the molecule has say which - an acid's OH is the oxygen with
    the hydrogen - then the configurations the SMILES writes (below), and
    then the lengths: the shorter C-O is the C=O, the
    longer C-N of an imidazole's N-C-N the NH's. The orders are weighed by
    `orderFromLength`, a ring's bond that differs between its Kekulé
    structures as one and a half, and so a bond over which a charge or an
    unpaired electron spreads: a phenolate's C-O is shorter than a
    phenol's. Of atoms alike, one of them at a metal, that one has the
    minus charge, or the unpaired electron, that binds it (`metalCost`,
    below). Where the lengths are alike too, one of the ways is taken, the
    same each time. A charge or an unpaired electron that a group alike
    could as well have - on one of a citrate's two outer acids, at one end
    of a butyl radical, with no hydrogen in the file to tell them by - is
    said, with the atoms: the SMILES is laid again with it on the other
    group, on whichever of its atoms, and that fits the file as well, or
    nearly (`elsewhereAsWell`, `LENGTHS_TELL`). Where metals hold both
    groups, a malonate's two ends on one copper, a hydroxide on a zinc
    beside a water on a potassium, which has the charge goes by the metals
    and their bonds (*Metals*, below), and the other is always said, however
    many of a group's atoms are at metals, unless the lengths within the
    groups, their C-O, P-O or S-O, tell the two apart. One pair is told by
    the bonds to the metal alone, an oxide and a water at the same kind of
    metal, the oxide's the shorter by 0.35 angstroms or more
    (`oxideTold`): vanadyl's among its waters, not an oxide between two
    irons, and never a hydroxide and a water. Where a metal holds one group alone, that has the charge; and
    where the lengths are plainly those of the other choice - a C=O and a
    C-OH at the metal, two C-O alike on the group that is free - the card
    names both (`LENGTHS_AGAINST`).
  - *Lengths that disagree.* A SMILES of another compound with the same
    skeleton fits a molecule without hydrogens as well as its own does:
    benzene's on cyclohexane, a nitrile's on an amine. The lengths tell
    (`lib/chem/lengthsOff.ts`): each bond between C, N, O and S has a range
    for the order it is given and for what stands beside it, an amide's C-N
    shorter than an amine's. Where one bond lies 0.10 angstroms or more
    outside its range, or two lie 0.06 or more (`LENGTHS_DISAGREE`), or a
    double bond is nearer a triple one's length between atoms that could
    have one - carbon monoxide's, given as `[C]=O` - the
    orders are given all the same and the card says which ring or bond it
    is, its length, and the order that length fits: the molecule may be
    another compound than the SMILES's, or its coordinates may be rough
    there. The bound is set by public entries' ligands: 6 of 103 were told
    so with their own SMILES, all of them models with a bond no compound
    has, and three in four SMILES of another compound were told. Not told:
    a bond whose length lies between two orders, a ring with one or two
    saturated atoms against its aromatic form where the lengths differ by
    less than that (NADH and NAD+), and an amide against its imidic acid,
    whose C-O and C-N are too nearly alike.
  - *Configurations.* A SMILES that writes them (`@`, `/`, `\`) is held
    against the molecule's coordinates, and one of another stereoisomer -
    the mirror image, an epimer, the other of a cis-trans pair - is
    refused at the first place that differs, with how many others there
    are. To give its bond orders all the same, leave the marks out: a
    centre or a double bond without them is not compared. Compared are
    the tetrahedral centres of every element, a sulfoxide's and a
    phosphorus among them, by their neighbours other than hydrogen;
    double bonds; and an allene or a longer run of double bonds. What the
    coordinates do not show clearly refuses nothing, and is said: a
    centre flatter than a quarter of a tetrahedron (a carbon some 0.1
    angstroms or less off the plane of three carbons;
    `clearSenseAt`), a double bond's groups within 30 degrees of a quarter
    turn (`clearTurnAt`). The orders are given, and the card stays to say
    which atoms those are, by their names in the entry, and whether they
    lean to the opposite configuration from the SMILES's: the ligand in 3D
    may then be another stereoisomer than the one named
    (`chem/ordersSaid.ts`, which has every sentence the card says of orders
    it gave).
    Not compared: a metal's arrangement (`@SP`,
    `@TB`, `@OH`), which the card says, a centre with fewer than three
    neighbours other than hydrogen (one marked for its deuterium), and an
    atropisomer's axis, which a SMILES has no mark for. Of two groups that
    differ in their bond orders alone, in a file without hydrogens - the CHO and
    the CH2OH of glyceraldehyde - the lengths say which is which where
    they show it plainly, and the configuration is then compared: past one
    bond order's difference in all (`LENGTHS_PLAIN`).
  - *Hydrogens.* A molecule with none takes the SMILES's charges as they
    are. One that has its hydrogens is protonated as it is: a SMILES with
    others is refused, naming the atom. A file may have a part of them:
    those on N and O alone, or one here and there, as an entry's ligand
    may. Orders and centres are then compared on the other atoms, the
    hydrogens that are there are kept, and the SMILES's word is taken for
    those that are not - carbons without the hydrogens the SMILES gives
    them, with room left for them (`lacksSome`). An N, O, S or P without a
    hydrogen the SMILES gives it, in a molecule that shows some on such
    atoms, is named by the card, all of them in one sentence (`barer`): the
    file may leave them out, or the molecule be another tautomer or
    protonated another way. A hydrogen that is there and not
    in the SMILES is refused, by its name and its atom's.
  - *Unpaired electrons.* A radical's is written by a hydrogen fewer than
    the atom has room for: the O of `CC1(C)CCCC(C)(C)N1[O]`, TEMPO. The atom
    is given it, as one drawn from the SMILES is (`radicalWritten`), and so
    no hydrogen is added there. A carbene's two are a pair, a singlet, where
    an atom beside the carbon has a lone pair to give it, as an
    N-heterocyclic carbene's are and as they are drawn (`pairedAsDrawn`);
    any other's, and a nitrene's, are taken as a triplet, and the card says
    that the SMILES does not say whether they are paired. An unpaired electron the SMILES does not write is taken
    away, as a charge is. On an atom bonded to a metal, a carbene's two are
    the pair it lends, and one is shared with the metal, the nearest where
    it holds several, in a single bond, as the card says
    (`SmilesOrders.shared`): `[Zn].[CH3].[CH3]` is dimethylzinc with no
    electron unpaired, as with its charges written, and ferrocene is so of
    two radical rings. Where a group alike could as well have that
    electron, the same sentence says where.
  - *Bonds to the chain.* A sugar on an asparagine, an inhibitor on a
    serine: each bond out of the ligand is in place of a hydrogen or of a
    group that left. The atom may be written with a hydrogen there or
    without, not with the OH that left. A SMILES of the ligand as it was
    before it reacted - an acrylamide's C=C, now bonded to a cysteine's
    sulfur and as long as a single bond - is answered with that bond first,
    and with the advice to write the ligand as it is bonded.
  - *Metals.* A pair lent (`->`) is a coordination bond, from its donor. A
    metal written as an ion apart, [Fe+2] beside a porphyrin of two [N-],
    is laid on the metal the molecule has bonded, and each of those bonds
    is a coordination bond from the ligand's atom
    (`lib/chem/metalSites.ts`). Of the ligand's atoms alike, the one at the
    metal is the one written to bind it: phenylpyridine's carbanion on its
    iridium, a carboxylate's O- on its zinc, an allyl cation's C+ on its
    palladium and not the CH3 beside it. Of several alike at metals
    (`sitesOf`), the one at the metal of the higher charge in the SMILES
    has the larger minus charge; at metals of one charge, the one whose
    metal is no alkali or alkaline earth metal; a K-O of 2.65 angstroms
    says nothing beside a Zn-O of 2.1. At metals alike in both the larger
    charge has the shorter bonds, or more of them, as vanadyl's oxide among
    its waters, an oxide between two irons; at a zinc and a copper each
    bond is measured by the single bond of its own two elements. An oxide
    whose bond, so measured, is shorter than the waters' by 0.35 angstroms
    or more goes before the rule of the higher charge (`oxidesAt`):
    vanadyl's beside a tungsten with waters. Before all this, as many
    charged atoms as can be are at metals: of two groups, one at two
    potassiums and one at a zinc, the first is the carbonate and the second
    the hydrogencarbonate, where the other way round would leave a charge
    at no metal.
    What the bond is, `bondAt` says. An atom lends the metal a lone pair,
    or the pair of a double or triple bond between carbons, or of the bond
    of H2, that the metal stands over, or whose two ends it holds; one that
    lies under the metal beside another it holds, and has a pi bond or an
    empty orbital, is bonded too, as the C of a C=N in a pyridine flat on
    its metal, a tropylium's C+ and the C of a side-on C=O. A bond that
    distance alone gave another - the carbon of an acetate whose two
    oxygens hold a sodium - is taken away, and the card says so. An atom
    held by itself at a bond's length, for which the SMILES has no
    electrons there - an iron's CO given as `C=O`, an iridium's phenyl
    given as benzene, its pi bonds edge on - stays bonded, and the card
    says that the two do not agree. Two metals near each other stay
    bonded, and the card says that too.
    Like metals of different charges written as ions apart, FeCl2 beside
    FeCl3, have the higher charge where more anions are bonded, whatever
    the order of the text (`statesLaid`); where the anions do not tell, the
    first in the molecule has it. The card says which is given which, and
    whether by the anions, since the SMILES does not say it.
  - *Refused*, the molecule as it was: the card says why - what cannot be
    read, by the sentence a SMILES has everywhere; other atoms, how many of
    each; the same atoms joined in another way; other hydrogens; a hydrogen
    with two bonds, which a SMILES cannot give it; another
    stereoisomer; coordinates that are no numbers - and selects the
    characters that show it in its field.
    Where a ligand has fewer atoms than its SMILES it says that the entry
    may lack some; or, where the one too many is an OH or a halogen and a
    carbon, phosphorus or sulfur of the ligand is bonded to a residue, to
    write the SMILES without it, by the names of the two atoms.
- **How it is protonated** (the maintainer's decisions, 2026-10-21 and
  2026-10-22). Its orders known, a molecule without hydrogens has *Add
  hydrogens…* in its menu, and a PDB entry's ligand *Add hydrogens to
  ligand…* in its atoms': a card over the canvas, *How it is
  protonated*, with a row for each of its sites and the forms to choose
  from, the site lit on the
  molecule while the pointer is over its row, and the atom a row of an open
  list names - *H on atom 4*, *Nitrogen, atom 5* - while it is on that
  row (`Select` `onLit`). The card stands beside what it asks about, as that is seen
  when the card opens: at its right, its left, under it or over it, the first
  with room, and where none has, at the canvas's side with more
  (`components/cardBeside` `cardBesideThing`, `utils/besideMolecule`). A site is named by what it is
  - *Carboxyl*, *Carboxyl (2 of 3)* where several are alike -, and an atom,
  where one has to be told, by its number in the molecule, *H on atom 3*:
  never by its symbol and a number, which reads as the third of its element.
  An entry's atoms have names, and go by them (*Imidazole ND1, NE2*). Any
  other nitrogen, oxygen
  or sulfur can be given a charge of its own (*Charge another atom…*);
  and the charge and spin the molecule would have. Nothing is chosen for
  the chemist: a pH model may come later.
  - **The sites** (`lib/chem/protonation.ts`), each atom in one at most,
    the first that takes it: a lactam (a flat ring with a nitrogen and an
    oxygen on a carbon of it: 2-pyridone, 4-pyridone, uracil, a
    triazolone); an azole (a flat five-membered ring with two nitrogens or
    more: imidazole, pyrazole, a triazole, a tetrazole, an oxadiazole); a
    cyclic amidine (a flat ring's carbon beside a ring nitrogen, with an
    amino group on it: 2-aminopyridine, 2-aminothiazole, adenine); an
    amidine or a guanidine; a carboxyl; a phosphate and a sulfonate (a
    phosphorus or sulfur with four neighbours, two oxygens or more of them
    bonded to nothing else, named by what else it carries: a phosphonate,
    a phosphinate, a phosphoramidate, a sulfate, a sulfamate); a ring
    nitrogen (a flat six-membered ring's, with no substituent, or a flat
    five-membered ring's one nitrogen, doubly bonded: an oxazole's, a
    thiazole's); a phenol and a thiol; an imine (a nitrogen outside a flat
    ring doubly bonded to a carbon, on carbons alone - not an oxime's nor
    a hydrazone's); an amine (a nitrogen with single bonds only, outside a
    flat ring, and not an amide's, a sulfonamide's, a nitro group's, nor
    an amino group a cyclic amidine holds), called a nitrene, and with its
    hydrogen a nitrenium, where it has two electrons in no bond, and an aminyl,
    with a hydrogen more the amine's radical cation, where it has one. A ring drawn with an imine on
    it - cytosine's or 2-aminothiazole's imino tautomer - is the same ring
    as drawn with its amine. Two sites that would move the
    hydrogens of one atom are one, their forms found together: a
    biguanide's two guanidines, cytosine's lactam and its amino group. A
    site is named by what it is made of - an azole or a ring nitrogen by
    the atoms round its ring (a thiazole's, a pyrimidine's).
  - **The forms.** A form is the hydrogens each atom of a site carries,
    and its charge - every tautomer one of them, by where its hydrogens
    are: imidazole with its hydrogen on N1 or on N3, a tetrazole's four,
    an amidine's two, a guanidine's three, 2-pyridone and
    2-hydroxypyridine, 2-aminopyridine's amino and imino forms, a
    carboxylic acid's hydrogen on either oxygen, a phosphate's on any of
    its oxygens. The orders of the bonds round a form - in a ring, its
    whole flat ring system's - are found again for it so that every atom's
    valence is met, and they follow the form chosen: a carboxylate's one
    C=O, imidazolium's and guanidinium's C=N+. Two ways of drawing the
    same hydrogens and charge are one form. A site's charge is of one
    sign, and a ring's is one at most. Every form carries as many
    hydrogens, less its charge, as the molecule is drawn with: a proton
    more with its charge, never two hydrogens added to the bonds (a
    dihydro tetrazole) nor two taken from them. Not among the forms: a
    hydrogen on a carbon (a pyrazolone's CH form). Not sites yet: acidic
    N-H groups - a sulfonamide's, an imide's, a barbiturate's - whose
    nitrogen can be given a charge of its own on the card.
  - **Bonds to metals.** A bond to a metal that is a pair lent (a
    coordination bond, as a SMILES written as ions apart gives it) takes
    nothing of the atom's valence: ethene's carbons on a platinum have two
    hydrogens each, a cyclopentadienide's one. A carbene's carbon and
    carbon monoxide's have none, by the SMILES (`ProtonAtom.valenceSet`)
    or, in a structure drawn, as a drawing counts them. A single bond to a
    metal from an atom that cannot give it a pair of its own - a carbon's
    on tin or lithium, a chlorine's on mercury - counts in that atom's
    valence. Single lines from a metal to the atoms of a ring, a chain or a
    C=C it binds face-on do not: each carbon of ferrocene's two rings keeps
    its hydrogen, with ten lines drawn to the iron, and the ring's odd
    electron is the one its metal takes (`lib/chem/perception/faceOn.ts`).
    One from an atom that can (a nitrogen, phosphorus, arsenic,
    oxygen, sulfur, selenium or tellurium) may be in place of a hydrogen
    or not: where the two leave it different hydrogens, it is a site of
    its own, *Bond to Zn*, its forms *Covalent bond* (as a single bond
    draws it: an amido, a thiolate, a sodium carboxylate, a pyrrolide) and
    *Dative bond* (as a pair lent draws it: an amine, a thiol, the acid),
    and no other site moves its hydrogens. *Covalent bond* chosen for a
    pair lent makes it a single bond. Between two metals or more it has a
    form for each number of hydrogens its bonds may leave it: a hydroxide's
    oxygen between two coppers none (an oxide), one (*1 covalent and 1
    dative bond to Cu*) or two (a water), a thiolate's sulfur between two
    zincs none or one. A bond to a metal never lifts a phosphorus or a
    sulfur to a higher valence, as in a drawing: a thioether's sulfur and a
    phosphine's phosphorus on a metal have no hydrogen, and nothing is
    asked. A pyridine's nitrogen on a metal has no hydrogen either way.
  - **A pair lent to an atom that is no metal** (a file's own coordination
    bond, N->O) takes nothing of the atom that lends it, and of the atom it
    is lent to what a drawing counts (the core's `valenceOrder`): two of an
    N-oxide's or a sulfoxide's O, which has no hydrogen, and of an ylide's
    C, which has two; nothing of a borane's B, which has an empty place
    for it.
  - **A file whose rings are aromatic** (a molfile's bond type 4): its
    rings are drawn with single and double bonds, pairs lent kept as they
    are, its nitrogens' hydrogens as few as Hückel's rule leaves
    (`lib/chem/kekulize.ts`); which nitrogen carries one the file does not
    say, so every site starts unchosen. Where a ring cannot be drawn so (a
    ring of five carbons), the card says which atoms, and nothing can be
    added.
  - **Where the card starts** (one function, `startingForms`). Where the
    orders and charges were given by a definition - the CCD's (*As the CCD
    defines it*), a SMILES' (*As the SMILES gives it*) or its own file's, a
    molfile's, whose hydrogens are those its valences leave room for (*As
    its file gives it*) - each site starts at the form they draw. Where
    they were estimated from distances, which say nothing of how it is
    protonated, or a file gives its rings as aromatic, every site starts
    unchosen, and *Add hydrogens* waits until each is chosen. A bond to a
    metal (*Bond to Zn*) starts unchosen whatever the source (the
    maintainer, 2026-10-23): a V2000 molfile has no dative bond, so a
    ligand such as water is often drawn with a single bond to its metal,
    which read as drawn would be a hydroxide.
  - **Bonds to the chains.** A ligand's atom bonded to one outside it - a
    glycan's C1 on an asparagine, a covalent inhibitor's carbon on a
    cysteine, an ester's oxygen - has that bond counted with its others,
    each as the molecule has it: by the file's CONECT records, or by
    distance (`chem/bondedOut.ts`). So C1 there has one hydrogen, the
    ester's oxygen none, and an acid whose oxygen the bond took is no
    acid. A chain's own bond orders may be unknown: its carbonyl is known
    by its length, so that a nitrogen on it is an amide's. No atom of the
    chain is changed, or given a hydrogen. The bond itself counts as the
    molecule has it, single: a lysine's imine is taken for its amine.
    An atom that would have more bonds than it can
    (`mostBonds`) - a ketone's carbon that a serine has added to, still
    drawn C=O - is named on the card with the atom at the other end, and
    nothing can be added until the bond orders, or the charge, are those
    of the bound ligand.
  - **The hydrogens.** The forms chosen are drawn together - every site's
    bonds found again at once, the card saying so where they cannot all be
    drawn - and the hydrogens they leave room for are added by Meno
    itself, as many on each atom as its form gives, where the atoms'
    geometry puts them (*Where its hydrogens stand*, below) - the atoms it
    is bonded to outside it taken with it, so that none is put where one of
    those stands - bonded to their atoms and in their residue. No plugin is
    asked, and nothing is waited for. A PDB entry's ligand kept as the CCD defines it is
    given the CCD's own hydrogens instead, by their names, each where the
    component's ideal shape puts it beside its atom: the component's atom
    and its neighbours - and theirs, until three not in a line - fitted
    onto the entry's by Horn's closed-form quaternion fit
    (`lib/chem/ccdHydrogens.ts`), so that it stands as the component has
    it however the residue is turned and bent. A bond to another residue
    takes the place of a hydrogen of its atom - one that leaves as the
    residue bonds (an amino acid's H2), else the one nearest the atom it
    is bonded to (a sugar's HO4, in a chain of them) - unless it takes
    that of an atom that left (a peptide's carbon, its OXT gone). Where an atom of the
    component that does not leave is missing from the entry, it is not
    made whole: the card says which, and nothing is added.
    Either way the atoms there were are seen where they were: a molecule
    is drawn and turned about the middle of its atoms, which more atoms
    move, and its place on the page makes up for it (`heldAt`,
    `utils/molecule3d.ts`), as for a protein's chains.
  - **Checked before anything is written.** Each atom must then have the
    hydrogens its form gives it - its valence met by its bonds and its
    hydrogens, a donor's bond to a metal in place of a hydrogen or not
    (`hydrogensRooms`). Where not, nothing is changed, and the card says at
    which atoms. Nor is anything written where the molecule changed
    while the card was open (an undo, say), or an atom of it moved while
    its hydrogens were being placed, which puts them where the atoms were
    (by more than 0.0001 Å, under any digit a file writes): it is asked
    for again. Given other frames meanwhile, it says how many. HEM,
    as the CCD defines it, gives its O2A and O2D a
    charge and a hydrogen both: its hydrogens are not put on as they are,
    and the chemist chooses its carboxyls' forms on the card.
  - **Said in its pictures.** A picture made of a molecule so completed
    says *Hydrogens added*, or *Hydrogens from the CCD* (`hydrogensAdded`),
    as they were not in its file; on the canvas it says nothing of them,
    as the chemist chose them and sees them (the maintainer, 2026-11-25). One undo step. Not for a molecule with other frames (an NMR
    entry's models, a trajectory), which would be left without them; nor,
    yet, for a set of many in a workflow, which waits for the pH model.
  - **Where its hydrogens stand** (`lib/chem/hydrogensByShape.ts`; the
    lengths and the places round one atom are those a protein's are given
    by too, `lib/chem/placeHydrogens.ts`: *Where a hydrogen stands*,
    below). No atom that is there is moved. Each atom is flat, a
    tetrahedron or in a line by its bonds and what it is bonded to: flat
    where it has a double bond, or where a nitrogen's or a carbanion's lone
    pair stands beside one - an amide's nitrogen, an aniline's, a
    guanidinium's three alike - but in a ring of three, whose nitrogen
    stays a pyramid; a boron's three bonds and a cationic carbon's are flat
    too. Its hydrogens are put opposite its other neighbours, at one angle
    to each, so that a CH keeps the hand its three others give it, or a
    tetrahedron's angle apart across two of them. A nitrogen, a phosphorus
    or a sulfur whose hydrogen could stand on either side has it on the
    side with more room.
    - *What turns about a single bond* is staggered on what is at its other
      end: a methyl, an ammonium, a hydroxyl. On a flat carbon a methyl has
      one hydrogen over the double bond, as propene; an acid's hydroxyl
      lies over its C=O, an enol's and a phenol's in the plane, an oxime's
      away from its C=N; a peroxide's hydrogen is turned 115° from the bond
      beyond, a disulfide's 90°. An alkyne and an allene are looked
      through: the two ends of an allene stand at right angles. Where a
      hydroxyl's or an amine's could stand in several of these places, it
      has the one with the most room; it is not turned towards what it
      could hydrogen-bond to, as a protein's is not.
    - *Room.* What the molecule is among - the rest of its entry within
      5 Å - counts, but is not changed. Where every staggered place has a
      hydrogen nearer than 1.6 Å to an atom it is not bonded to, the group
      is turned 15° at a time to the place that is clear, or the clearest.
      Where the atoms' own places leave none - two groups pressed together
      in the file - the hydrogens stand that near: an optimisation moves
      them.
    - *On a metal.* A metal bonded to an atom takes a corner of it, so that
      a water's and an ammine's hydrogens point away from it. A metal over
      a bond - bonded to two carbons that are bonded to each other, as a
      cyclopentadienyl ring's or an ethene's - takes none: the hydrogens
      stand in the plane of the ring.
      The CH2 at the end of an allyl or a diene on a metal stands half way
      from flat to a tetrahedron's with the metal at its fourth corner: its
      anti hydrogen is bent some 25° out of the ligand's plane, away from
      the metal, and its syn one some 6° to it, both past 2.4 Å from the
      metal (flat, the anti one would be at 2.05 to 2.12).
    - *A metal's hydrides.* A metal's element does not say that it has any:
      a SMILES given for the bond orders does ([CoH], [AlH4-]), and the
      metal keeps what it is to have in all (`valence`) until they are put
      on with the other hydrogens. Till then the molecule lacks hydrogens,
      as a skeleton does. Each stands where the atoms about the metal,
      bonded to it or not, within 4.5 Å, leave the most room, and several
      as far apart as they can: the open place of an octahedron or a
      square, the one between two rings that lean apart. That is a start
      for an optimisation, and no claim of where the hydride is: nothing
      here knows the metal's geometry. A hydride that bridges two metals,
      or two that are one H2, are not known either. Where the molecule has
      hydrogens and only the hydride is missing, none can be put on: the
      SMILES is refused, or, where the file leaves out those on carbon,
      the line under it names the metal.
    - *The lengths* are those of *Where a hydrogen stands*, and an alkyne's
      C-H 1.06 Å; for the other elements those measured in their simplest
      hydrides: B-H 1.19 Å, Si-H 1.48, P-H 1.42, Ge-H 1.52, As-H 1.52,
      Se-H 1.46, Sb-H 1.71, Te-H 1.65, and the hydrogen halides' 0.92,
      1.27, 1.41 and 1.61. An atom by itself has the shape measured too:
      water 0.96 Å and 104.5°, ammonia 106.7°, phosphine and hydrogen
      sulfide near 92°. A hydride on a metal is as long as the two
      elements' single-bond radii together (`lib/chem/elements.ts`: Co-H
      1.43 Å, Ru-H 1.57, Zr-H 1.86, Sn-H 1.72), within 0.15 Å of what is
      measured, short on the later metals of the first row. A hydrogen on any other element is not guessed at:
      the card says that no length is known, and nothing is added.
    - *Time.* A drug's are placed in one or two milliseconds, 500 atoms'
      in 5 to 17, 4,000 atoms' in 90 to 130, and 1,000 waters', each
      looked at every way it could be turned, in 70 to 95. So up to 500
      atoms, those round it counted, they are placed at once, and more in a
      worker of their own (`chem/hydrogensOff.ts`), while the page draws on.
- **A protein's hydrogens.** *Add hydrogens to chains…*, on a PDB entry's
  menu - its ligand's rows beside it, where it has one ligand
  (utils/menuOn3d `completesChains`) - and on that of an atom of its
  chains, where the chains have none
  (`ChainHydrogensCard`, `chem/chainProtonation.ts`,
  `lib/chem/chainHydrogens.ts`). Meno works out no protonation: it does not
  know the pH, and does not guess what a residue's surroundings make of it.
  The chemist chooses, kind of residue by kind of residue, and only then
  are the hydrogens put. Nothing is run and nothing leaves Meno.
  - **What is asked.** A row for each kind the entry has, with how many of
    it there are and how they stand; pressed, it opens in place to the ways
    that kind can be, and *One by one* shows its residues under it, each a
    row of its own. Aspartic and glutamic acid, lysine and arginine stand
    charged, a cysteine as its thiol, a chain's start and its end charged;
    any of them can be chosen otherwise. A histidine stands no way: H on
    Nδ, on Nε or on both is chosen, for all of them or one by one, and *Add
    hydrogens* waits for it. The residues of the row under the pointer are
    lit on the molecule; the card stands beside the entry, or at the canvas's
    side where the entry fills the view, so that they are seen. Under the rows are the hydrogens and the charge that the
    choice gives.
  - **What is not asked, as the bonds say it.** Two cysteines bonded by
    their sulfurs have no hydrogen on them. A bond to a metal is made by a
    lone pair and takes no hydrogen's place: a cysteine on a metal is its
    thiolate and a carboxylate stays one, a histidine on a metal has its
    hydrogen on its other nitrogen, and one between two metals has none and
    is charged 1−; a lysine or a chain's start on a metal is an amine. An
    OH on a metal is asked, as either is found: a serine's and a
    threonine's stand with their hydrogen, a tyrosine's without. An atom
    bonded to another residue beside the chain - a sugar's asparagine, a
    lysine's amide - has one hydrogen fewer, and the card names both
    residues of the pair. Water is bonded to no residue, however near the
    entry has it; a bond to it in a molecule opened before Meno knew that
    goes as the hydrogens are put.
  - **A chain's ends.** A chain's first residue is its start, and is asked,
    unless the entry says that its chain has residues before it that are
    not there (`lib/chem/chainEnds.ts`). The chain's sequence (SEQRES) says
    so first: where the first residues with atoms, as far as their numbers
    run on, stand in one place of it alone, they are the chain's start if
    that is its beginning and are not if it is further on, whatever their
    numbers - a protein made of two has the numbers of each. Else the list
    of residues not located (REMARK 465) does, by number: one of the chain
    before the first with atoms, or none. Residues of one number are told
    apart by a letter, which may go up along the chain or down (1C, 1B, 1A,
    1): as two of them stand in the chain, or else in the list. An end cut
    so is left as one (below), and so is a last nucleotide's. An entry that
    has neither record, or whose chain is not its sequence, does not say;
    nor does one whose list has a residue of the first one's number where
    no two show which way the letters go; and neither does a workspace
    saved before Meno kept it: the first
    residue is asked as a start all the same, and the card says *Not known
    whether this is the chain's start*, by name, so that a cut one can be
    chosen neutral; likewise a nucleotide without its 5′ phosphate, and a
    last nucleotide's end, each with its hydroxyl's hydrogen and nothing to
    choose. A protein's end is
    known by its last oxygen. A cap - an acetyl or a formyl on the first
    nitrogen, an amide's NH2 or an N-methylamide on the last carbonyl (the
    CCD's ACE, FOR, NH2 and NME) - is a residue of the chain it closes: it
    has its own hydrogens, and the residue it is on is no end.
  - **What is left as it is, and said.** Nothing of a residue is made up.
    One with an atom missing is given no hydrogens, and the card names it
    and the atom; so is a residue Meno has no table of (it knows the twenty
    amino acids, selenomethionine, the nucleotides of DNA and RNA, and the
    four caps, `lib/chem/chainResidues.ts`), two residues in one place, and
    one whose atoms or bonds are not its kind's. The residues either side
    of two in one place have all of theirs: whichever of the two is there,
    each is bonded once. The nitrogen after a gap in a chain, or at a start
    the entry says is none, and the carbon of an end whose last oxygen is
    not in the entry, are given nothing where the next residue would be.
    Whatever is odd about one residue, the others are given theirs: one
    whose hydrogens cannot be worked out is left and named like these.
    Ligands and ions are not touched: a ligand has its own card (above).
    Atoms in two places are read in the first, as the whole entry is.
  - **A protein's waters.** Where the entry has waters, the card's last row
    is theirs, with how many there are (`lib/chem/waterHydrogens.ts`), and
    opens in place like the others: *As in the entry*, as it stands at
    first; *With hydrogens*; *Taken off*. It is done with the chains'
    hydrogens, in the same undo step. Where the chains have hydrogens
    already and a water has none, the entry's menu has *Add hydrogens to
    waters…* instead, and the card that row alone.
    - The hydrogens are worked out in turns that let the page go on
      (`utils/inTurns.ts`), and nothing is changed before all of them are
      there. Meanwhile the card says what is being done (*Adding 17,800
      hydrogens…*), its choices still. *Cancel*, Escape or an undo leaves the
      molecule as it was: the first two shut the card, and an undo, which
      takes nothing else back, leaves it open with what was chosen. A
      molecule moved meanwhile is given them where it is now; one whose atoms
      changed is given none, and the card says so.
    - *With hydrogens* gives each water that has none its two. The entry
      says where a water's oxygen is and not how the molecule is turned:
      its hydrogens are placed, not measured, a start for an optimisation.
      Each water has the free molecule's bond length and angle (0.958 Å,
      104.48°; NIST CCCBDB, after Hoy and Bunker 1979). A hydrogen points
      at an atom with a lone pair for it - an oxygen, a nitrogen whose
      neighbours and hydrogens leave it one, a halide ion - within the
      limits a hydrogen bond of water is commonly told by: 3.5 Å from
      oxygen to that atom, and at most 30° off the line between them
      (Luzar and Chandler 1996). Both point at one where two stand at such
      an angle, the nearest two of several; else one points straight at the
      nearest it has room to, or bent past it where straight there is none;
      with none in reach they point away from what is near. No hydrogen is
      put nearer to another atom than the chains' own are (`surroundings`),
      if there is any way to turn the water so; the atom it points at is not
      in its way. A water on a metal keeps a lone pair to it: each hydrogen
      is at least 105° from the metal, seen from the oxygen. The waters are
      turned one after another, in the entry's order, after the chains have
      their hydrogens, and once all have theirs, one whose hydrogen is still
      in some atom's way is turned anew where that leaves it more room; the
      copies of the entry beside it in the crystal are not looked at. A
      heavy water's (DOD) are deuterium.
    - A water less than 2.2 Å from another atom that is neither a hydrogen
      nor a metal cannot be there with it - one of the two is there at a
      time, in the crystal's different molecules - and is given none: the
      card names it. Of a water listed in two places itself, the first is
      read, as for every atom, and it is one water.
    - *Taken off* takes all but two kinds, and the card says how many stay,
      why, and which: one on a metal, which is part of how the metal is
      held; and one that a LINK record names - to a residue, or to a copy of
      the entry beside it, which is not on the page. Of an entry in a
      workspace saved before Meno kept what LINK records say of its waters,
      they are not known (`linksRead`): one as near a metal as a bond is
      stays, as in its file opened now, and the card says that a water the
      entry's own links name goes with the others unless its file is opened
      again. These stay as they are,
      without hydrogens; the card opened again gives them theirs. What is
      said of the other atoms - measures, names, orders, stereo labels - is
      said of them still (`utils/withoutAtoms.ts`), and they are seen where
      they were; a measure to a water taken off goes, and so does a
      selection of atoms that are no longer the same.
  - **What still has none.** While anything that should carry hydrogens has
    none, the entry's mark says what (*3 residues, 2 cut chain ends, 58
    waters without hydrogens*, `stillBareMark`), and it is still a skeleton
    (below). Only what is certain to lack one is counted (`bareOf`), so that
    an entry that came with its hydrogens is whole: a residue or a water
    with none at all; a carbon that its residue's kind gives one, with
    nothing in its place; a chain's end with neither a hydrogen nor a
    neighbour, and no residue within 2.5 Å that its link, too long to be
    found, would be to; an atom by itself that is no ion. An ion is not
    counted, in whichever record a program writes it. Of hydrogens a file
    lists after all its other atoms, one that is not found to be its
    residue's (*Selecting in an entry*, above) is counted as the residue's
    whose atom it is bonded to, or else the residue's that has its name and
    number - and where one is bonded to nothing, nothing else is said of
    that residue. An entry so refused that the card can do no more for can
    be said to be whole by the chemist (*Complete without hydrogens*,
    below).
  - **Bonds.** A residue's bonds, and its link to the next, are known by its
    kind as the entry is opened, up to 3.0 and 2.5 Å (docs/FILE-IO.md, *A
    PDB entry's bonds*). A molecule saved before they were, its bonds found from
    distances alone, may lack one between two atoms too far apart to be
    found so: it is given with the hydrogens. With them too go the bonds'
    orders and the atoms' charges, so that the chains no longer say their
    orders are unknown (`chainOrders` *chosen*); the dictionary, asked
    afterwards, leaves a residue so given as it was chosen.
  - **Where a hydrogen stands** (`lib/chem/placeHydrogens.ts`). At the
    length between the nuclei, by its atom's element and shape: C-H 1.09 Å,
    on a flat carbon 1.08; N-H 1.01, on a flat nitrogen of a charged group
    (a charged arginine's, a histidine's with both hydrogens) 1.02; O-H
    0.97; S-H 1.34. They were checked against the ideal shapes the wwPDB's
    Chemical Component Dictionary gives the twenty amino acids and nine
    nucleotides of RNA and DNA. The median of each kind agrees to 0.01 Å,
    but for a flat nitrogen of an uncharged group: most of the
    dictionary's are near 0.97 Å and the others near 1.02, by the
    component and not by its chemistry. Meno's is an amine's there, 1.01:
    these hydrogens go on into calculations, and 0.97 is short for the
    distance between the two nuclei.
    An atom with two neighbours or three has its hydrogens in the
    room they leave: opposite two in their plane, or a tetrahedron's angle
    apart across them; of three, at one angle to all of them, on the side
    the atom stands out to. So where an old entry has the three nearly in a
    plane with their atom, the hydrogen stands at right angles to it, over
    none of them, and turns there little by little as the atom flattens. An
    amino acid's alpha carbon that stands out by less than a tenth of what
    a tetrahedron's does has its hydrogen on the side that makes it L, as
    its residue's name says; further out, the coordinates say. One at the
    end of a chain has them at its own angle to the bond -
    109.47°, 120° on a flat atom, 96.5° on a sulfur - and staggered. A
    hydroxyl's, a thiol's and an uncharged amine's could stand in more than
    one staggered place: the one with the most room is taken, the first of
    them where all have it. They are not turned towards what they could
    hydrogen-bond to. No atom of the entry is moved, so where two stand too
    near each other their hydrogens do as well: an optimisation moves them.
  - **Named as entries name them**, by the CCD's names: the two hydrogens
    of a CH2 are told apart by the rule of IUPAC and IUB (1970) - a side
    chain's HB2 is the one next clockwise after CG, looking from CA to CB.
    One undo step. The entry is drawn about the middle of its atoms, which
    its hydrogens move: its place on the page is set for it, so that what
    was there is seen where it was. Not for an entry with more than one
    frame, nor for one whose chains have a hydrogen.
- **From the Chemical Component Dictionary** (the maintainer's ruling,
  2026-10-11: asked for, from the menu, not on opening; standard residues
  too). A PDB entry's right-click menu has *Bond orders from the CCD*:
  each residue name it uses - amino acids, nucleotides, ligands, ions,
  water left out - is looked up in the wwPDB's dictionary (CC0), whose
  component files give each component's atoms by name, its bonds' orders
  and its atoms' formal charges (`lib/chem/ccd.ts`, read by the CIF 1.1
  syntax, `lib/chem/cif.ts`, and the PDBx/mmCIF dictionary's definitions
  of `_chem_comp_atom` and `_chem_comp_bond`). A residue takes the
  component's orders and charges where every atom of it is one of the
  component's, by name and element, and every bond within it is one of
  the component's, single, double or triple; any other residue is left as
  it was, and says so. Bonds between residues - a peptide's, a
  disulfide, a ligand's link - stay as they are. A ligand so given can be
  given its hydrogens as the CCD defines them (*How it is protonated*,
  above); chains whose every residue was given no longer say
  their orders are unknown, drawn as atoms. The charges are the
  dictionary's, as its components are drawn, not a protonation worked out
  for the entry. One undo step. The files come from files.wwpdb.org
  (`refdata/chem_comp/<last character>/<id>/<id>.cif`), fetched by the app
  as a task of its own on Meno's network (`src-tauri/src/ccd.rs`,
  `lib/net/components.ts`, purpose
  `ccd`, asked for the first time it is used) and kept in Meno's cache, so
  each is fetched once; only the components' names leave Meno. A PDB file
  with no chain (a ligand on its own) keeps no residue names, and is not
  looked up.
- **A skeleton is not a molecule** (the maintainer's ruling, 2026-10-21:
  "treating a structure without hydrogens as a molecule is itself
  wrong"). A file of coordinates without hydrogens gives a molecule's
  skeleton: how its atoms are protonated, and so its charge and spin, are
  not in it. Meno's one rule for a skeleton (`lib/chem/skeleton.ts`
  `lacksHydrogens`, for a molecule `utils/completeness.ts` `isSkeleton`):
  none of its atoms - a ligand's, a PDB entry's chains' - is a hydrogen,
  and some would carry one. Its orders known, an atom whose valence leaves
  room for one would. Its orders unknown, a carbon whose neighbours leave
  room would (none, or one, whatever it is bound to - hydrogen cyanide's
  heavy atoms are a cyanide ion's too; two not in a line; three whose
  angles at it sum to less than 350° with each bond a single bond's
  length: measured over 1,454 molecules laid out by ETKDG and MMFF, the
  833 such carbons with a hydrogen sum to 347.3° at most and have no bond
  shorter than order 1.28 by its length, the 4,005 without one sum to
  358.9° at least, and C60's - 348° - have a bond of order 1.63); and where no
  carbon says so but another atom could carry one - an oxygen with one
  bond, a nitrogen with two - the orders are estimated from the distances
  (above) and an atom other than carbon they leave room on would: a
  carboxylate's oxygen, an amine's nitrogen. Where they cannot be
  estimated, it cannot be told that none is missing: a skeleton. Carbon
  dioxide, SF6, CCl4, C60, N2 and a metal's carbonyls are whole by
  themselves. Some whole ones are taken for skeletons, the safe way: carbon
  monoxide and an isocyanide's end (one neighbour, as a cyanide's), ozone,
  SO2, SO3, NO2 and N2O (their orders not estimated as they are);
  these, and any other that is whole without hydrogens, are said so by the
  chemist - *Complete without hydrogens* on its menu (`wholeWithoutH`,
  one undo step). A PDB entry has it, on its own menu and on that of any
  of its atoms but a ligand's, where its chains cannot be given
  hydrogens: they have some already, and a residue or its waters have none;
  it has frames; or no residue of it is whole. A skeleton is given no charge or
  spin (`lib/io/writers` `speciesOf` gives none: before, H-less
  methylamine's 13 electrons made it a neutral doublet, and ethane's
  heavy atoms were C2); a step whose plugin needs the whole molecule -
  *Conformers*, *Optimise*, *Energy*, *Frequencies*, *NCI*, a plugin's
  *Remove duplicates* (`whole` in `workflow/kinds.ts`) - refuses it before
  anything is sent, saying what to do: a program's jobs each skeleton
  apart, out of the step's *Failed* exit (kind *refused*), the rest run
  (`skeletonEntries`, 2026-10-23); a step a plugin does at once, the step
  (`skeletonsRefused`). Meno's own steps on its shape and energies, and
  *Render*, take it; *Group* by constitution groups skeletons by their
  heavy atoms alone, however each would be protonated, and says how many.
  It is not drawn as a formula or in a large set's sample (`formulaOf`
  refuses it), which would say how every atom is protonated. A plugin's
  writer, given the molecule with its charge and spin, is not given it;
  Export says so before a file is asked for. An SD file or a copy writes
  it as a skeleton - each atom's valence its bonds' orders summed, an
  aromatic bond by the order a Kekulé structure gives it (a pyrrole's N
  without its H is written 2, never 3 as one and a half each would say;
  the atom block's vvv, 15 for none; V3000's VAL, -1 for none, "CTfile
  Formats"), so that no reader adds hydrogens - and an XYZ or PDB file as
  it is, Export saying that it has none, or, of an entry that has some, what
  has none: *3 residues and 58 waters without hydrogens*
  (`skeletonsWritten`). Estimated orders on a skeleton say so
  over it, their formal charges only those its heavy atoms set (a nitro
  group's, an azide's). The way on is its hydrogens added, the chemist
  choosing how it is protonated - or, for a PDB ligand, the CCD's (*How it
  is protonated*, above). A molecule with hydrogens is no skeleton, but
  for a PDB entry, whose file or chemist may give some of it hydrogens and
  the rest none: it stays one while a residue of its chains has none, or
  none on a carbon that should; while a chain is cut, neither the next
  residue nor a hydrogen on the atom it would be bonded to; and while a
  water, or an atom by itself that is no ion, is bare (`bareOf`,
  `lib/chem/chainHydrogens.ts`). Its charge, spin and formula are not
  stated until then.
- **Hydrogens that can go on in one way only** (the maintainer's ruling). A
  skeleton whose hydrogens can go on in one way only, as toluene's can, is not
  refused: it is given them, and one short line says so where the refusal
  stood, *Hydrogens added: C7H8*: on a step's line (WORKFLOWS.md, *A molecule
  in 3D without its hydrogens*), with the drawing that *Draw as formula* makes,
  and in the Export card for a plugin's writer. With the drawing it is no
  warning: where nothing else is said, it has the mark of information and goes
  by itself after a while (ARCHITECTURE.md, *Two kinds of notice*). What goes on
  is a copy; the
  molecule on the page, its atoms' places and its bonds' orders stay as they
  are. In any doubt it is asked about, or refused, as above.
  `lib/chem/hydrogensOneWay.ts` lists what is known to have one way, never what
  has two. The hydrogens go on carbon, on silicon, on an alcohol's O, on an
  amide's N (on one acyl carbon, and else on a saturated or an aromatic one),
  and on a pyrrole's N where no N of the molecule has a multiple bond. No atom
  may have a site of *How it is protonated*, a metal's bond, an unpaired
  electron, no neighbour, or more bonds than it can have; a charge is taken only
  where it is a nitro group's, an aromatic N-oxide's, an azide's, an
  isocyanide's, or an onium's or a borate's with four bonds. Refused with no
  site to ask about: a carbon that stands flat with three single bonds (a
  trityl), or whose single bond is as short as a double one; a carbon at the end
  of a multiple bond to N or O (HCN or cyanide, formaldehyde or carbon
  monoxide); a CH between two of acyl, cyano, imine, sulfonyl and phosphoryl
  groups, or beside a nitro group; a CH2 between an N and another heteroatom,
  which may be a carbene's; imides, sulfonamides, N-hydroxy compounds, enols,
  sulfinic and boronic acids, selenols, alkylphosphines, cyanohydrins, and an
  alcohol between two perfluorinated carbons. The bonds' orders have to be known:
  not estimated, and, for a pyrrole's N, not given as aromatic. Of a molecule of
  several frames, the frame drawn or worked at is judged by itself; a compound's
  conformers in a step are given them all or none.

## Risks

- **The 2D drawing changing.** The thinnest lines and the place of every
  letter must stay as they are: checked by comparing pictures pixel for
  pixel.
- **The page and 3D objects overlapping.** The page's layers are ordered
  by drawing order, not by depth, so what is in front of the page and
  what is behind it needs ordering of its own.
- **Size.** Conformer sets run to thousands of atoms: everything 3D is
  instanced from the start.
- **Testing.** The GUI harness sees a WebGL canvas only while its window
  is on screen.

## Putting things down

What is put on the page - a structure read from a figure, one opened or
dropped onto a page with something on it, molecules in 3D, a formula drawn
from one - is selected, and shown (utils/viewShow, `requestShow`): where it
is not seen whole, the view eases to it, as Fit eases. What can be seen is
the canvas the column beside it leaves: what lies under the column is not
in view - and a column that opens with what was put down, as a new chat's
does, counts as open: the view goes once, as the column opens, to where it
comes to rest beside it. The view goes along first, as little as takes it in with a
margin; only where that is not enough, out as little as needed, it in the
middle of what can be seen - never in. What is seen whole already leaves
the view as it is. What a menu's row puts down is shown from where the view
goes back to as the menu shuts (docs/EDITOR-2D.md, *Menus on the page*;
`viewAfterMenus`), so that it does not go out of sight again with it. So is all that is put where nobody asked for it, by one
rule (`utils/arrivalView` `putAndShown`): a PDF or a picture opened, a paste
with the pointer off the drawing, a box of a PDF put on the page as a
picture, the structures of coordinates found in a PDF or a text, a PDF's
compounds as a set, and what Quick
Add, opened in a conversation's frame, puts down anywhere but just there, or
what is pasted or dropped in one and goes elsewhere.
What it puts down just where it was opened leaves the view. Molecules made in 3D from a drawing that come out of
view are shown with the drawing they were made from: the view eases to
take both in, along or out as little as needed. And a Clean-up that draws a
structure wider never leaves it cut: what was seen whole as it was asked
for is shown whole after it (`components/cleanedInView`) - not what was
partly out of view before, nor where the chemist has pressed or typed
anything meanwhile. A molecule put down in 3D is seen
whole only with its chip under it and its notice's mark beside it
(utils/fitExtent, `madeRoom`): where it is put down, which side it goes
to, and whether the view moves, all count them.

**A file that comes onto an empty page stands as large as what is pasted
there**, by one rule (the maintainer, 2027-01-01; store `fitAsOpened`,
`components/openingFit` `openedView`): a bond is as long on the screen as
the view as it is has it - on a new page the length a bond drawn there has,
two and a half times what it prints (`startingZoom`) - so that ethanol opened
and ethanol pasted are the same size. It is in the middle of the view: the
middle of a structure's atoms, or of a molecule in 3D; of a drawing's file
from a plugin's reader, the middle of all it holds, its words and arrows
however far to one side. The view is moved as little as shows the whole of
it, and goes farther out only where it does not fit; never nearer - that is
*Fit to content*'s. So however it comes: opened, dropped (what was let go to
one side comes to the middle), one of several, handed to Meno by the system,
the file a tab or the web element starts with, or two files answered as one
molecule's frames; a structure and a molecule in 3D alike. A saved
workspace, and a structure opened from an Office document (`keepFit`), are
fitted in the view as a canvas opens. A page is empty where nothing is seen on it
(`nothingOnPage`): one that holds an arrow, a shape or a stroke alone is
none, and what comes there leaves its view as it would any other's. The step that
put it there undone, the view eases back to where it was, and to it again
as that is redone - on an empty page or one that holds something - unless
anything else has moved the view since (`components/viewBack`). A record of
Meno's own opened is seen too, the view eased to it no further than shows
it, on an empty page as on any other. A drawing's file from a reader
opened or dropped onto a page that holds something is shown as a structure's
file is, its words, arrows and shapes in the box the view eases to; dropped
where all of it is seen, it leaves the view.
Quick Add and a paste put what they make where the pointer is, in view
already (the maintainer, 2026-10-18), and leave the view as it is - but a
paste larger than the view, a page of a PDF or a long scheme, has it ease
out till all of it is seen, and stay there (`utils/arrivalView`
`pastedSeen`). One no larger moves nothing, though some of it lies past the
edge.

**With no place pointed at, it covers nothing**, by one rule
(`utils/freePlace` `roomByItself`): it goes to the middle of the view, just
there where it touches nothing on the page; else to the nearest place a
bond's length clear of all there is - structures, molecules in 3D, arrows,
words, pictures, PDFs, sheets, sets, steps' cards and shapes, the inside of
a box or a circle too - and outside every conversation's frame. What comes
is one block with all it carries, so that no part of it lies over what is
there: its molecules in 3D with their chips and notes, its shapes, pictures,
PDFs, sheets, slides, cycles, sets and steps' cards (`pointedFoot`). So go a
drawing's file opened; whatever is pasted with the pointer off the drawing,
a structure, words, a table, a picture, a PDF or another file; and what is
typed in Space's field and goes to the middle of the view
(docs/EDITOR-2D.md, *Quick Add's field by Space*). A slide, and a catalytic
cycle's circle, are places to put such a thing on - a slide not for another
slide: one pasted, a second time too, or brought by a record so goes clear
of those there. A place the person points
at - a paste under the pointer, a drop, Quick Add double-clicked open - is
theirs: a shape there is in the way of nothing, and what is pasted or
dropped lies over what is there too.

A structure in 2D put down comes into view: it grows from its middle to its
size over 220 ms, eased out - the time and curve the drawing goes to a new
shape with - as a molecule in 3D put down has always grown from its centre
(`utils/appear`). Every way of putting one down marks the atoms it brought,
by the store's one call each (`pasteModel`, `appendModel`, `placeRead`, in
the store's `appeared`): a file dropped or opened, several files, a record, a
SMILES or a name or a group typed in Quick Add or the Space-twice field (a
name from the Japanese names plugin too), a paste, a structure read from a
figure or carried out of a PDF, a molecule in 3D drawn as a formula
(`drawFormula3d`), a conversation's drawing, what a workflow's step makes, a
set or a held result opened on the page, a PDF's compounds as its set fills.
The drawing
(`components/DrawnLayout`) draws each structure all of whose atoms are so
marked at its share of its size, about the middle of its atoms - a metal and
the rings bound to it as a whole, ferrocene, are one structure -, its letters
and lines as small (`magnified`, as a structure shown smaller is), at each
frame until the time is up. Hit areas follow the document's atoms, not the
drawn ones, so that a structure can be pressed and dragged at once, and one
the pointer has hold of is drawn whole. A put-down of more than 400 atoms
(`APPEAR_MOST`) would be laid out afresh at each frame: it comes in at its
size, by its strength alone, as strong at each frame as one that grows
(`Faded`) - and goes the same way; one of more than 4,000 (`FADE_MOST`) comes
and goes at once. Not a put-down,
so not marked: a copy dragged (in hand), an atom or bond drawn, a structure
grown on one there and Clean-up. An Undo or Redo that brings a whole
structure back marks it too (below).

A whole structure in 2D taken off the page leaves the same way in reverse: it
shrinks to its own middle over the same 220 ms, eased in (the time-reverse of
the curve it grows by, `leaveLevel`), its bonds, letters, marks, wedges and
the shade of its selection together. The document is changed at once - the
structure is not in the model, not under the pointer, not selected, not in
the saved file - and only a copy of it, kept in the store's `leaving`, is
drawn on. The store keeps it where the document is mirrored into it
(`connectStoreToDocument`, `leftNow`), so every way of taking one off does it
with no call of its own: Delete and Backspace, the menu's Delete, a cut, a
conversation's delete, an Undo of a put-down and a Redo of a delete. Each
structure none of whose atoms is left is kept when the step put nothing on
the page; a part of a structure taken (an atom, a bond), a structure made
over, a file opened and a deletion of more than 4,000 atoms are not, and go at
once - but where a step of a workflow run again, an Undo or a Redo takes some
structures and brings others, those that go leave as those that come grow in
(those standing exactly where they stood neither go nor come). A structure still coming in leaves from how far it had come, and one
put down in the same place meanwhile is not held up (the copy shares no id
with it). Undo of a delete and
Redo of a put-down, which bring a structure back, grow it in as a put-down
does: the store marks each wholly new structure of the step (`returnedNow`,
in the same place as `leftNow`). An edit that brings structures by itself -
a step's results, a set opened, a page of a PDF's compounds - says so round
its edit (`comingIntoView`), and is marked in the same place: the mark is
there before the first frame with the structure on the page. The store keeps a
mark, and a structure that has left, ten seconds by the page's own time
(`MARK_KEPT_MS`): how far each has come is the drawing's to count, by its
frames, and a mark let go sooner put a structure halfway in at its size at
once where the frames were slow.

Both ways are counted by the frames the canvas draws of them, from the first
frame that draws the structure - not from when the store marked it
(`appearedOnClock`, `leftOnClock`, a `frameClock`). The work before that
frame - the paste read, the new drawing laid out, its first frame made -
takes none of the 220 ms, so the first frame shows a structure coming in at
a twentieth of its size and one going at the size it was last drawn at; each
frame after is a step on, a sixtieth of a second at most, so a frame slow to
come takes it no further than one on time would and none is skipped. Each
step is worked out before its frame is drawn. Another put down, or taken off,
meanwhile starts at its own first step in the frame that first draws it, and
holds up none of those on their way. What moves on the page - the atoms going
to where a Clean-up or an Undo put them, the words tied to them, R and S, an
electron arrow let go - is counted by frames too, by one clock of the
drawing's (`DrawnClock`, `useDrawnClock`): a move sets off as its first frame
is drawn, however long the new drawing took to work out, each frame a step on
(a fifteenth of a second at most, so that a drawing slow to lay out gets
there in fewer), and the words are as far along as the structure they are
tied to. A step is worked out before its frame (`flushSync` in the canvas's
frame): left to React's own time, it may come after that frame, which then
shows the step before again. Every layer of the structure - its lines, joins,
wedges and the shade of its selection, sized as its atoms are drawn - is
written in the commit that brings its layout, so that no frame shows one
layer at one size and another at the last: written after it, the joins of a
growing structure showed as stray dots round the lines of the step before,
and its shade at its whole size round a structure a twentieth of it. The
shade of one that has left goes in the commit that takes its last step off
the drawing, not a frame after its lines.

In every frame of the way in and out, everything of a structure has one size
and one strength: its bonds, wedges, hashes and the caps where they meet, its
letters and the marks of its labels (a charge's sign and circle, a radical's
dots), the circles in its rings and the colours under them, the shade of its
selection and the light of what a conversation drew. What stands by it, its
turn handle, its 3D button and its port, is as strong as it is, and as near
its middle (`components/besideDrawing`); the number under one that a step
numbered is as strong as it too, in its own place, and stays till its
structure has left the page. The electron-pushing arrows, the arrows between
atoms and the orbitals on it are as large and as strong as it, one between two
structures as the less of the two, and leave the page with it, though the
document lets go of them at once (`relationsLeft`, `relationLevels`). Where nothing else is on the page,
the words of the empty one go by what it is short of whole
(`utils/pageComing`), and by their own fade where it is there whole at once,
one drawn by hand. Its strength is the square root of its
size (`strengthAt`, given each part by `strengthOf`, the one rule): about a
fifth at the first frame, so the grow is seen from it, a half at a quarter of
its size, whole at its size; going out by the mirror of it, as it is told the
size and nothing else. Nothing of it has a schedule of its own. The layout
tells which structure each line, shape, filled circle, ring's colour and ring's
circle is of (`parts`, lib/chem/layoutStructures; structures an abbreviation's
group joins are laid out as one). While any of the drawing is fainter
than whole, its ink is painted once: the first of it to reach a pixel writes
the stencil there and the rest is turned away (components/structureStrength,
by a stencil value of its own, as the move preview blends once), so its bonds
are no darker where they meet and under the caps than along a bond; a part
at no strength takes no pixel. Its letters are set at the structure's whole
size and drawn as small as it is by their own transform, where the layout
puts them (components/textBatch, `scale`): troika sets a text's letters off
the page's thread, a frame or more after it is given a new size, so letters
set again at every size were drawn a frame behind the rest, the runs of H3N
apart, and a letter newly set showed as a dot. Set once, they keep pace. The
letters of a structure newly on the page are set once all the same, so the
whole structure is held for them: the labels say which atoms' letters are
asked for and not drawn yet (`LettersWaiting`), and a structure put down
with any of them is drawn at no strength, its clock not started, until the
first frame that draws them - that frame shows it at its first size
(`appearedOnClock`'s `held`). It is never shown without them: they
always come - in its typeface, or in the default one where that cannot be
read - and it waits for them however long the first are in coming at a
start. Only a text library that has stopped answering leaves one waiting
three seconds (`HELD_MOST_MS`, a last resort), and then it comes in without
them rather than not at all. One whose way in is done is not held again:
its letters set anew - the view zoomed, the typeface changed - are drawn as
they come, the structure kept in view. The marks over it - a valence problem's box or
ring, what it shows only by luck, R and S, E and Z - are set at the page's
size, not its own, so they are held back while it grows and fade in once it
is at its size (`components/marksHeld`). A structure
marked more than 220 ms before the drawing first sees it - the canvas made
again - is in view already.

Fit takes in what is drawn round a selection as well as the structures - its turn handle, its port and its 3D button, each as large on the page at any zoom - so that they lie inside the view with a margin (components/selectionHandles).

## An empty page

**An empty page says two short lines under a quiet mark** in the middle of what is seen: a small dot with one faint thin ring round it, in Meno's colour, and under them *Double-click to add* and, smaller, *or drop a file* - where the page in view holds nothing at all and nothing is in hand or being made on it (a chain or bond being drawn out, a text being written, an arrow or a shape being dragged out, a curved arrow begun, the pen's card open), eased out as the first thing is put on it - where that is a structure in 2D, by as much at each frame as the structure has come in, so that neither is read over the other - or taken in hand and back where it is emptied or let go; not while anything is on its way to the page - the file a tab was opened with, a file opened into Meno (with Open, or from the system's file manager, Meno started with it or not), given to it, dropped or pasted, still being read: the page only waits for it, and Meno started by the system waits until it knows whether a file was opened with it (`ui/views/onItsWay`) - nor while a card says what could not be read, Quick Add or a menu is open, something is dragged over the window, or a talk is given (`components/EmptyPageLine`, `utils/emptyPage`). It comes in gently: only once the page has been empty, with nothing on its way, for a still while, and then it fades in (with less motion, at once after the same still while). Once it has come in it shows a double-click drawn as water - the dot dips twice, a double-click apart, and at each dip a ripple is born at it and spreads to the mark's edge, fading as it slows, so that for a moment the second is seen inside the first - and twice more a few seconds apart, then the mark rests still; where the system asks for less motion it only rests. Only the ripples' and the dot's size and strength move; the faint ring and the lines stay as they are (`EMPTY_PAGE_MARK`). Where the pointer rests inside the mark, it wakes: the dot and the ring brighten and one ripple spreads, and it stays bright and still until the pointer leaves - the page under it still hears every double-click, drag, wheel and right-click as anywhere else (with less motion, the brightening only; a touch has no hover). A screen reader is given the whole sentence. It is not on the page: never saved, exported, printed, selected or filmed, and still as the page is zoomed or moved. No other tip is shown.

## Formula and masses

What a structure drawn comes to, as a paper gives it (`lib/chem/masses`, asked of a drawing by `chem/massesOfDrawn`): its labels are the groups they name, the hydrogens it does not show are counted, and a repeat unit comes as often as its count says. A structure is what the page keeps as one compound: a salt drawn as parts is one.

- **Formula**: Hill's order, the charge after it. A nuclide named is an entry of its own after its element: D and T, and [13C] for another (C5[13C]H12O6).
- **Molecular weight**, two decimals: the standard atomic weights of IUPAC's Commission on Isotopic Abundances and Atomic Weights (https://www.ciaaw.org/atomic-weights.htm, 2021 with the changes of 2024), one value an element; the 14 elements given there as intervals by the single value of its abridged table (H 1.0080, C 12.011; https://www.ciaaw.org/abridged-atomic-weights.htm). Lead's is given to one decimal only. A nuclide named counts by its own mass. The electrons an ion lacks or has over are not counted: the weights are not known so well.
- **Exact mass**, four decimals: every atom the most abundant isotope of its element (the same commission's *Isotopic Compositions of the Elements 2024*, https://www.ciaaw.org/isotopic-abundances.htm) - 11B, 80Se, 120Sn, 195Pt, not the lightest - or the nuclide named, by NIST's masses (`lib/chem/isotopes`). **The electron is counted**: 0.000548579909065 u (CODATA 2018) less for each positive charge, and more for each negative one. So acetate is 59.0139 and not 59.0133. With many bromines or tin atoms this is not the tallest peak of the pattern.
- **Elemental analysis**: each element's share of the molecular weight before it is rounded, in per cent: C, H, N, then the rest by the alphabet, O and halogens too. D stands apart from H; another nuclide named is counted with its element.
- **m/z**, four decimals: of a molecule [M+H]+, [M+Na]+ and, where it has an H, [M-H]-, the electron counted in each; of an ion, its own mass over its charge (M+, M2+, M-), and nothing added. A salt drawn as ions has a row for each ion of more than one atom. Of a compound with neutral partners - a hydrochloride, a solvate - M is the heaviest partner with carbon, and the row says its formula. Beside the ion of a metal other than those of groups 1 and 2 there is no row: it may hold its partners in a complex, and the drawing does not say which ion would be seen. A zwitterion is a molecule.

Every sum is made in whole numbers and rounded once, half away from zero. An element without a standard atomic weight (Tc) gives no weight and says so. R, X, a query, a bond to any of several atoms, a unit repeated n times or a label Meno does not read gives no numbers, and one reason.

## Properties under a structure

A structure drawn can show its calculated properties on a chip under it: *Show properties* on the right-click menu of structures selected whole, *Hide properties* there once all of them show it, or *Hide* on the chip's own menu. It stays until it is hidden. The numbers are those of *Formula and masses* (above), worked out again as the structure is edited and not as it is only moved (`utils/propertiesSaid`).

- **Rows**: Formula, Mol. wt., Exact mass, Anal. (elemental analysis, of the formula as drawn: water or solvent a sample holds is counted only if it is drawn), and an m/z for each ion. A structure whose charges do not add up to zero has no Anal. row: an ion is not analysed without its counterion, and percentages of the ion alone would mislead. Where there are no numbers, one row gives the reason.
- **Salts**: ions drawn apart are structures of their own, each with its chip. *Make one structure* gives the salt one chip with the whole formula, and its analysis.
- **Copying**: only from the chip's right-click menu: the row under the pointer first, then each other value, and *Copy all*, a line each. A click on the chip copies nothing.
- **Where it is kept**: one atom of the structure says so (`Atom.propertiesShown`, in the file and through Undo; `utils/propertiesShown`). It goes with a copy of the whole structure and not with a part of one. Its atom erased, the nearest atom left says it; the structure split, it stays with the part that atom is in; two structures joined have one chip. Clean-up, a template, 3D, cut and paste keep it.
- **Where it stands**: under the structure, its number and words and its stack's chip, and it moves as one with the structure. Where it would meet what is not its own there - another structure's bonds or labels, a molecule in 3D, another chip, words - it stands aside by the least that clears it, at least half of the narrower of the two still in line with its structure, and where that is not enough, lower; nothing else moves for it. While something is dragged it keeps the step it has, and glides to its new place once that ends. Its place is said once (`utils/propertiesPlace`): what is put down with no place of its own, or at a point on the chip, goes clear of it, as of a molecule's frames chip (`utils/freePlace`), and *Fit to content* takes it in.
- **Not a part of the drawing**: as the frames chip, it is in no exported or copied picture, slide, talk or print.
- **On a page only looked at** its values are copied, and it is neither shown nor hidden.
