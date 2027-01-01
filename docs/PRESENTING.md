# Research talks from the workspace

A specification of what is added to the workspace so that a research
talk can be given from it: slides on the page and a talk given from them,
text boxes strong enough for a talk's words, basic shapes, guides that
line things up as they are moved, and handwriting - on the page and on a
PDF's pages. Proposed with a working mock and agreed with the maintainer
on 2026-10-11; each part comes as a pull request of its own.

Judge it against [PURPOSE.md](PURPOSE.md). The scope is a research talk
that shows structures and the results of calculations in order (decisions
of 2026-10-10) - not a general replacement for slides software. What a
chemist would otherwise copy into slides - the drawing, the molecule in
3D, its conformers and films, the paper it came from - is already on the
page; a talk is a way through it.

## Decided by the maintainer (2026-10-11)

- **Slides are frames on the page, joined by lines, and a talk zooms from
  one to the next in order** (the maintainer's picture of it).
- **They are called slides**, in the interface and in the code. *Frame* is
  already a molecule's frame in 3D - a step of a trajectory, a conformer.
- **What lies about a slide is chosen slide by slide**: veiled by default,
  so that a slide reads as a slide, or shown, so that the page goes on
  round it.
- **A presenter's view on a second screen** - the next slide, notes, the
  time - as a pull request of its own (*The presenter's view*).
- **The order of the work**: slides and talks, then text boxes, shapes,
  guides, and handwriting.
- **Nothing comes up over a talk**: what the window would say in its
  corners meanwhile waits until the talk ends.

## Slides on the page

- **A slide is a frame round what a talk shows at one point of it**: where
  its middle is, and how wide and tall it is, in the page's units. What
  lies in it is the page's own - the drawing, the molecules in 3D, words,
  pictures, PDFs; the slide says only what is shown. 16:9 when made; 4:3
  from its menu.
- **The slides' order is the talk's.** Each has its number at its upper
  left corner, and a dashed line runs from each to the next, an arrowhead
  half way along it, from the edge of the one to the edge of the other -
  or, one within the other (a detail zoomed into), from number to number.
  All in Meno's own colour, faint, and as large on the page at every
  zoom, growing and shrinking with it like everything on the page. A
  number's disc is never more than a sixth of its slide's height: on a
  smaller slide the number is smaller, and the line and its arrowhead with
  the smaller of the two it joins (presenting/slides `markScale`).
  Gone while a talk is given, and never in a picture of the page. A number
  being dragged onto another slide is at its own size.
- **Made** round what is selected (the selection's menu, *Slide around
  these*: as wide as it needs, a little room about it, the orbitals on it
  held whole as in an export's picture; a set of a workflow,
  a table's too, by its frame, a step by its card - `utils/roomSelected.ts`,
  for a print frame and a box round them as well), or from Quick Add
  (*Scheme*, *Slide*: a slide of what is seen, a little in from its edges - or, its middle
  being in a conversation's frame, the same slide outside it); last in
  the talk.
- **Only its edge and its number are the slide's.** A press inside it is
  on the page. A press on its edge is as on empty space - a drag moves the
  view - and held still it takes hold of the slide, selected, and moves
  it; a click selects it; Ctrl (Cmd on a Mac) and a click adds it to the
  selection. It is selected, moved, copied, cut, pasted and deleted with
  the rest of a selection, and a box or a lasso takes it by its middle.
  Selected, a handle at each corner makes it larger or smaller, its
  proportions kept.
- **Its number dragged onto another slide's number** puts it there in the
  talk, the others moving up or down one; that slide is lit while it would.
  Let go anywhere else, on a slide or off one, it goes back and the order is
  as it was. Its menu has *Earlier in the talk* and
  *Later in the talk*.
- **Its menu**: *Present from here*, earlier, later, *Show the page around
  it* (ticked when it does), *Cut*, *Copy*, Delete; *Shape*, one row saying
  16:9 or 4:3 that eases open to both, *Select what is on it*, *Steps*
  (*Steps*, below), *Export…*.
  *Export…* writes what lies on the slide - the slide itself is a frame, and
  draws nothing; a structure with an atom on it whole, and none beside it - or, where the slide is among other things selected, all of
  the selection; it is not there for a slide with nothing on it that Export
  draws (`presenting/printPage.ts` `slideExport`).
- **Select what is on it** selects the slide with what lies on it, each
  taken as a box drawn round the slide takes it: structures by their atoms;
  molecules in 3D, words, pictures, PDFs, writing by hand, shapes,
  workflows' parts and conversations by their middles; a reaction's arrow
  or a catalytic cycle standing wholly on it, one that reaches past its
  edge left where it is; and the slides wholly within it. An
  electron-pushing arrow is not selected for itself: it goes with the atoms
  it is drawn between (`store/slices/slidesSlice.ts`, `selectOnSlide`).
- **Saved** in the workspace's file, in the talk's order (`slides` in
  `workspace.json`; docs/FILE-IO.md), and carried by Meno's own record on
  the clipboard. Fit (Ctrl/Cmd+1) takes them in.

## A talk

- **Begun** from the menu on empty space (*Present*, from the first) or a
  slide's (*Present from here*, and the play sign on its row in the list of
  *Steps*), or by the keys slides software has: Ctrl/Cmd+Shift+Enter or F5
  from the first, Ctrl/Cmd+Enter or Shift+F5 from the slide that is most
  nearly what is seen.
- **The window is given over to it**, as slides software plays a talk
  (the maintainer, 2026-10-13: as PowerPoint does). On a Mac the page goes
  to a window of the talk's own over the whole of the screen the window is
  on - borderless, its corners square, over the band beside the notch too,
  the menu bar and Dock hidden - in place, not in a space of its own; the
  window it came from stays behind it, as it was, and other programs'
  windows behind that. Elsewhere the window fills the screen (where it did
  not already). Meno's title bar slides up out of the way, the column of
  texts shuts, the selection and anything under way on the page are let
  go, and menus close. The pointer hides after two seconds still.
- **From one slide to the next, the view zooms and moves at once**, along
  the way that asks least of the eye: out a little, across and in again,
  the farther apart the two the farther out, so that both stay in sight
  (J. J. van Wijk and W. A. A. Nuij, *Smooth and efficient zooming and
  panning*, IEEE InfoVis 2003). From 0.6 s for a slide beside the last to
  1.4 s at most, gentle at both ends.
- **Come to a slide**, it fills the screen as far as it fits - below the
  notch, in the middle of what is left, as slides software lays a slide -
  and everything about it goes black (the maintainer, 2026-10-13: as
  PowerPoint does): the margins where the screen's proportions and the
  slide's differ, and the band beside the notch - unless the slide shows
  the page around it. On the way from one slide to the next the page is
  seen whole within the slide's frame on the screen, so that the way
  between them reads, and the black about that frame stays black all the
  way (the maintainer, 2026-10-19: it went white as the view moved, and
  black again as it came) - the frame going from the slide left's to the
  next one's where their proportions differ; it goes only where both show
  the page around them. Its number (*3 / 5*) shows a moment in a
  corner.
- **In a slide**: a drag on a molecule in 3D turns it and lets it coast, as
  on the page, and two clicks show it in its other look - for the talk
  alone, the workspace's look as it was; a right-press on it - the talk
  shows no menu - turns it once round and back as it was, as *Turn once*
  does on the page (docs/WORKSPACE.md), a press stopping it gently, and
  where it was turned once when the talk began it comes back to as the
  talk ends; a film plays from
  its start as its slide comes, or as its step brings it, and a click on it
  pauses it or plays it on. A click elsewhere goes on. A drag elsewhere, the
  wheel and a pinch move and zoom the view freely - for a question; the veil
  goes meanwhile, and the next key goes on from there. What works a
  molecule - its frames - is not shown; what it says - a measurement's
  value - is. Meno's own marks for the chemist are not either: the sign
  beside a thing (docs/WORKSPACE.md, *A thing's notice*) and the rings of
  what was read unsurely, can be read either way, is left open or has too
  many bonds. They come back as the talk ends. What is chemistry - a
  charge, a lone pair, a wavy bond, R and S asked for - stays.
- **On and back go by a slide's steps** (*Steps*): on brings the slide's next
  step and, with the last of them done, the next slide; back takes the last
  step back and, with none done, goes to the slide before, all of its steps
  done. A click or a key that goes on while a step is under way ends it at
  once, and goes no further.
- **The keys** are slides software's, and those a clicker sends: on with
  Right, Down, Space, Page Down, N or Enter; back with Left, Up, Page Up,
  Backspace or P; Home and End; a number and Enter goes to that slide - as
  it is at its start, the slide shown too, as Home and End do; B or
  a full stop makes the screen black, W or a comma white, and back; X swaps
  the audience's screen and the presenter's, where there are two. Escape
  ends the talk. No other key does anything while a talk is given: nothing
  on the page can be changed by one.
- **Ended**, the page goes back to its window, at once ready for the
  pointer and the keys - what is under the pointer lit, a key taken,
  without a click - and the view eases to the last slide shown, in the
  editing view, as slides software ends a talk: in the middle of the
  canvas, as much of it as a slide made of the view (the view as the talk
  found it, where that slide is gone). The molecules turned in the talk
  turn back as they were, and shown in their other look are shown as they
  were, the window is as it was and the column opens again on what it
  showed. A talk changes nothing in the workspace: nothing to undo,
  nothing unsaved.
- **Nothing comes up over it.** The network's cards, notices, a question
  about the network and an update ready to go in wait until the talk ends,
  and are shown then, each for its while; a question waited for holds
  what asked it. Every connection is still recorded as it is made.
- **What the presenter sees**: with two screens, a view of their own on
  theirs (*The presenter's view*); with one, what the audience sees, and
  the notes while S is held (*With one screen*).

## Steps

What a slide shows one after another. A slide with no steps is shown whole,
as ever; a slide with steps says which things on it come or go at which
click, and how.

- **A step** names one or more things on the page, what they do, when they
  start, and how long they take. It belongs to the slide it happens on.
- **Only two motions exist, a fade and a morph**, whatever a step is on: a
  thing fades in, or fades out, or goes over into another. No thing flies,
  spins or bounces: what moves in a talk is what the chemistry says moves.
  *Fade in* and *Fade out* are of a thing alone; a morph is made by pairing
  two things on the page (*One thing becoming another*).
- **Things a step can name**: a structure, a molecule in 3D, a picture or a
  film, a PDF, a text's sheet, an arrow, a "+", words, a shape, writing by
  hand, a catalytic cycle, an arrow between atoms, an orbital - so that a
  mechanism is shown an arrow at a time. A structure is named by an atom of
  it and is the whole of it, however it is drawn on; the rest are named by
  themselves. Workflows and conversations are not named.
- **When it starts**: *On click*, *With the one before* - as that one
  starts - or *After the one before* - once all that its click brought
  before it is over. A slide's first step has none before it: it starts *On
  click*, or *After the slide comes* - by itself, once the view has come to
  the slide, and what goes with or after it follows. A click before then
  brings them at once. Moved from the first place, such a step starts after
  the one before it.
- **How long it takes**: half a second when made; 0.1 to 60 seconds, typed.
- **What is there at a click**: a thing whose first step brings it is not
  there until that step; every other is there from the slide's beginning.
  A thing that steps on several slides name is as the slide shown says; where
  that one does not name it, it is there if it lies on that slide, and
  elsewhere as the nearest slide before left it.
- **Not there, a thing is not there at all** in the talk: not drawn, with no
  light on it and no shadow of it, and under no press. A hydrogen bond
  between two structures, an arrow between atoms, and an orbital on one, are
  there only while the structures of their atoms are.
- **A fade changes the thing alone, evenly**, whatever it lies over: at half
  of a fade in, all of it - its lines, its letters, its light and its shadow -
  is seen half. Nothing on the way flashes or jumps. Words beside a structure
  are a thing of their own, and do not fade with it: *Add a step* on both
  brings both.
- **The page is as it was**, once the talk is over: going through its steps
  writes nothing, and is no step to undo.
- **A picture of the page, a print and an export** show all of a slide,
  whatever its steps.
- **How the talk comes to a slide** is the slide's own (`change`), set for
  each by itself in the list: *Move*, the view's move, as *A talk* says -
  where it says nothing -, or *Fade*, as long as it says. It goes with the
  slide as the talk is put in another order.
- **A fade from one slide to the next**: what was seen goes evenly as the
  next slide comes in its place, everything on the two alike, and the view
  does not travel. What is black about each of them goes and comes with it.
  A thing seen at one place on both stays as it is; what is paired goes over
  (*One thing becoming another*). Going back, the slide
  left goes in 0.25 s, as a step taken back does. A click in the middle
  ends it, and goes no further. By its number, from a slide not beside it, a slide
  is come to by the view's move.

**The list.** *Steps* on a slide's menu lists them in the column on the
right, in place of a text or a PDF: one list for the whole talk, its slides
in their order, the steps of each under its name, and between two slides how
the talk comes to the next. The column's own buttons work as ever; × or a
text shown in it closes the list.

- **A step's row** says the click that brings it - a number, where it waits
  for one; a line, where it starts with the one before; a clock, where it
  starts after it, or by itself after the slide comes - what it is on, drawn
  small, how many more things, what they do, and how long. At its end it
  eases open to its choices: *Starts* and *Motion*, one row each, *Length*,
  and *Delete step*.
- **The list and the page show each other**: a row pressed selects what it
  is on and brings it into view; what is selected on the page - all of it,
  or an atom of it - lights its rows, and brings the first into view.
- **Dragged**, a row goes elsewhere among its slide's steps, and a
  slide's name elsewhere in the talk. A line shows where; near the
  list's top or foot the list moves on; Escape lets go; the rows glide
  to their places. Delete or Backspace on a row deletes the step, not
  what it is on.
- **Folded and unfolded**: a slide's steps are shown while it is the slide
  most nearly in view, or what is selected has a step on it; opened or
  folded by hand, they stay so while the list is open.
- **The row between two slides** says *Move* or *Fade*, a fade's length, and
  how many morphs go with the change; its own chevron eases open to *Change
  of slide*, the two, *Length*, and each pair.
- **A step is added** for what is selected, from the row at the list's foot or
  *Add a step* on the right-click menu - the selection's, beside *Slide around
  these*, and one thing's own, last on it: *Fade in*, *Fade out* or, where what
  is selected can, *Morph into...*. It goes last on its slide, on a click, and
  names everything selected there. What is selected on several slides gets a
  step on each, as one step of undo. What lies on no slide gets none: the menu
  does not offer it, and the foot says to select something on a slide.

**On the page**, while the list is shown, each thing a step names carries
beside it the number of the click that brings the step - 0, of one that
comes by itself with the slide: a disc where the thing comes, a ring where it
goes, one beside the other where it does both. They are a twenty-fifth of the
slide's height across, to be read where the slide fills the view, and grow
and shrink with the page as all on it. They stand over the thing from its
left; where something is there, at its right, under it or at its side - so
that no number covers the drawing, another number or the slide's own - and
on the corner of a thing that fills its slide. As the page changes, one that
goes over to another side is eased there. They come and go eased with the
list, and are never in a talk, a picture of the page or a print.

**As the page changes**, the steps go with it, in the same step of undo:

- A thing deleted leaves the steps that name it, and a step left with none
  goes; undone, thing and steps are back. Where a conversation deleted it,
  its answer and its card say how many steps went.
- **A thing put in the place of another has its steps**: the results of a
  workflow's step run again, or of another of its runs shown; a molecule
  in 3D made again - each stereoisomer, where one becomes several; a
  molecule joined to another as conformers; a ring put again; a label drawn
  out, or drawn in. What nothing stands for - fewer results, or
  results no longer on the page - leaves the steps, and one notice says how
  many lost something; undo brings them back.
- **A step is never put on another result than its own.** A result is told
  by what it is, never by its place among the others, whichever exit of the
  step it comes out of now: by where its atoms are, as a step that chooses
  among molecules passes them through; a structure drawn, by the one it came
  from; else by its name with what it is made of and which stereoisomer it
  is - R or S, E or Z, an axis, the arrangement round a metal. A rendered
  picture is told by the molecule it is of. Alike in every respect, results
  are taken in their order while there are as many as before. Where two fit
  equally - two poses of one compound, both worked out anew - or nothing
  does, the step leaves the slide, and the notice says so.
- **A stack is one thing in a step**, whichever of it is shown: molecules in
  3D, or records drawn flat, that stand in one place. Its step brings what
  is seen there, and nothing of the stack is seen before - turned to another
  before the talk or in it. One of them deleted, the step stays with the
  rest. Laid out as a grid, each is itself again.
- A structure cut in two keeps its steps on the piece that holds the atom
  they name it by; two made one are one thing in a step. Cleaned up, turned
  to a chair, or drawn on - by hand or in a conversation - it is the
  same structure, and keeps them.
- A slide copied or cut with what is on it is pasted with its steps, on the
  things pasted. A thing copied without its slide takes none along, and a
  slide copied takes only those of its steps' things that are copied too.
- A slide cut without what is on it, and pasted on the same page, has all
  its steps again: on the things it left there, and on those pasted with it.
  Pasted once more, or once its cut is undone, it is a copy.
- Pasted where what its steps showed is not - in another window, on another
  file opened over the page, or once those things or their slide are
  deleted - a slide goes without those steps, and the same notice says how
  many.

## Notes

What whoever gives the talk wants to read while a slide is shown.

- **A slide's notes are words of its own**, typed under its steps in the
  list (*Steps*, *The list*), where the slide is opened - one with no
  steps, too. The field is as tall as what is in it; a folded slide with
  notes says so beside how many steps it has.
- **They are the workspace's** as every other word is: saved in its file
  (docs/FILE-IO.md), a run of typing one step to undo, copied, cut, pasted
  and duplicated with their slide. A slide without any has no such field.
- **Nobody else sees them in the talk**: they are not on the page, not on
  the slide, and not in a picture, a print or the slides' PDF. They are in
  the workspace's file, for whoever is given it to read.
- **Whoever gives the talk reads them** in the presenter's view and, with
  one screen, over the slide while S is held (below).

## The presenter's view

With a second screen, a talk is on the one the audience sees, and whoever
gives it has a view of their own on the other. Nothing is chosen for it:
it is there as the talk begins, and goes as the talk ends.

- **Which screen is whose**: the presenter's is the computer's own, a
  laptop's; where there is none, or the system does not say - two screens on
  a desk, a laptop with its lid closed - the desktop's first. The audience's is
  the one Meno's window is on, where that is another, else the first that is.
  The window goes there for the
  talk, and back to its place after it. One the system already shows full
  screen (a Mac's green button) is left where it is, and has no presenter's
  view.
- **The other way about**: X, in either window, or *Swap the screens*, the
  button beside *End the talk*, puts each of the two on the other's screen at
  once, and the talk goes on where it is. The next talk with the same screens
  begins as they were left. That is kept on this computer, not in the
  workspace's file: a file opened elsewhere brings nothing of it along.
- **The notes are never on the audience's screen** unless the wrong screen was
  taken for the presenter's, which X puts right. With a second screen, S shows
  nothing on the slide, whether the presenter's view is there yet or not.
  Where that view does not open, the talk goes on without it, and Meno says so
  once the talk is over.
- **What it shows**: *Slide 2 of 9*, *Step 1 of 3*; the slide as the
  audience has it **now**; small beside it, what the **next** click brings
  - the slide with its next step done, or the next slide, or that the talk
  ends there; the slide's notes, in letters to be read from where one
  stands; the time, and how long the talk has gone on, begun again from
  nothing by a click on it. *The screen is black* (or *white*) lies over the
  slide while it is.
- **The keys are the talk's in both windows** (*A talk*, *The keys*),
  whichever of them has been clicked, a clicker's too, and each press is
  done once. Its buttons are *Back*, *Next*, *Swap the screens* and *End the
  talk*; a click on
  the slide goes on, as one on the audience's does. Nothing else in it does
  anything, and nothing in it changes the page.
- **Where the talk leaves the slides** - the view dragged or zoomed for a
  question - *now* shows what the audience sees, as it was when the view
  last rested.
- **Its pictures are drawings of the slides**, a film as a still, a molecule
  as it lies on the page. What such a drawing has no form for - a text's
  sheet, a workflow, a conversation's card, a PDF that may not be printed - is
  shown in *now* as the audience's screen has it, and named under *next*
  ("Not drawn here: ...").
- **The audience's screen never waits for it.** A picture is made ahead of
  time, one at a time, and only once nothing there has moved for 0.3 s; a
  click that comes first is shown first, and the presenter's view follows
  it.

### With one screen

Nothing of the presenter's may be on the only screen there is, but for a
moment asked for: **while S is held**, the notes and what the next click
brings are shown over the lower part of the slide, and go as the key is
let go of, or as the window is left.

- **Why S**: it is the speaker's, no other key of a talk is it, and a
  clicker does not send it.
- **Why held**: what is on only while a key is down cannot be left on in
  front of an audience. With a presenter's view, S does nothing.

## One thing becoming another

A morph: two things that both lie on the page, the one going over into the
other in the talk - a structure atom by atom, anything else from the form,
the size and the place it has to the other's.

- **Within a slide** it is a step: the first is there until then, the second
  is not, and at the click the one goes from where it lies to where the other
  lies, and is the other from then on. It takes a second when made.
- **From a slide to the next** it goes with the change of slide, for as long
  as that takes: under *Move* the pair travels with the view, under *Fade* it
  goes over in place while all that is not paired fades. A slide come to by
  its number from one not beside it is come to with no morph.
- **Paired** by *Morph into...*, beside *Fade in* and *Fade out*. Two things
  selected are paired with each other: of two on one slide, first the one
  that is there by then, else the one more to the left; of two on two slides,
  the earlier in the talk. With one selected, a dashed line from it follows
  the pointer, and the next click on a thing of its slide is what it becomes;
  on one of a slide beside it in the talk, the two are paired, the earlier
  going over into the later. What is lit under the pointer is what the click
  takes; where nothing is, the thing whose box the pointer is in. That is no mode: a click on nothing, Escape, or
  anything else done lets it go.
- **Several that become one**: structures alone, as starting materials become
  their product. One sent into a structure that another becomes already goes
  into it together with that one: on their slide by the one step, from a slide
  to the next each by a pair of its own. They go over at the same time, each to
  its own part. One taken off leaves the others. From a slide to the next, a
  thing goes into one other alone: sent into another, it leaves the first; and
  anything but a structure takes the place of what became that other before.
- **Several at once**, some on a slide and some on the next: each kind with
  its own - words with words, arrows with arrows. Structures that together make
  up one of the next slide go into it first: two or three that have nine tenths
  of its atoms, each at least two fifths of its own there and none of them
  needless. Where one structure alone is chosen on the next slide, all those go
  into it that have a part in it. Then structures by how much they
  share, each with one; the rest first with what is the same - the same
  words, the same picture, the same compound in 3D, an arrow of the same form
  -, then with what lies nearest to it on its slide. What is left over is not
  paired; one alone on each slide are a pair, whatever the two are. On one
  slide, two of a kind are paired, and two of each of several kinds; of three
  structures or more, one that is the others put together, by its atoms, is
  what they go into. All of
  it is one step to undo.
- **A slide put beside its copy**: *Duplicate*, on a slide's menu, puts a copy
  of it, with all on it, beside it and next in the talk, comes to it by a
  fade, and pairs each thing on it with its copy. The copy is then edited: what
  is left as it was stays still, what is changed goes over. It has no steps,
  and holds what the first's steps leave there.
- **Seen before the talk**: the row of such a step, opened, shows the two -
  of two structures, what stays in Meno's colour. *Swap the two* turns it
  round. Of several that become one, the row says how many (*2 into 1*), and
  shows each beside the product, with its own part of it in Meno's colour and
  a button to take it off; these are not turned round. The row of a change of slide lists its pairs, drawn the same way: one
  pressed selects its two and brings them into view, and has a button to
  delete it.
- **On the page**, while the list is shown, a dashed line joins the two of
  each pair, from edge to edge, brighter with either selected. Never in a
  talk, a picture of the page or a print.
- **Kept as a step is** (*As the page changes*). A pair whose two no longer
  lie on the two slides - moved off, or another slide put between - waits: the
  list says it is not on these two slides now, and the talk leaves it out.
- **One of a stack** is paired for the stack, as in a step: what goes over, or
  is come to, is what the stack shows by then.
- **On a slide with steps**: a pair goes over with the change of slide where
  its first is there as the slide before is left, and its second as the next
  one comes. A second that a step of its slide brings waits for that step, and
  fades in at it.
- **Clicked on quickly, back or on**: one on its way goes back, or on again,
  from where it is by then; one whose turn in its click has not come stays as
  it is. Where the first is still fading in as its pair would set out, or the
  second still fading out, the two fade instead: nothing on the page is there
  or gone at once.
- **The page changed while one is on its way** - by a job that comes in, or
  an edit: it goes on as it set out. Where one of its own two is changed, or
  taken away, it fades from where it is by then into the page as it is now,
  in a quarter of a second, and what else is on its way goes on
  (`presenting/talkWays.ts`, `TalkFades.changed`).
- **Only a picture**: what is seen on the way is nothing on the page. It
  cannot be selected, measured, copied or saved.

It begins as the first and ends as the second, to the pixel where nothing
else on the page changes. What lies over the one or under it on the page
does so on its way too.

**Two structures**, or several and the one they become:

- **Which atom is which**: what an atom map between the two says, where there
  is one; else Meno's match over the largest part they share
  (docs/WORKSPACE.md, *Stacks of drawings*), or, where that is too little, all
  of them where the same atoms are joined alike and only their bonds differ (an
  alkyne and its alkene, a benzene and its cyclohexane), or what lies in one place in
  both, of one element and bonded alike, where that is as much and changes no
  more bonds, nothing of it moving. **Of matches as large, the one by which the
  fewest bonds break and form** (`lib/layout/morph` `changesOf`); then the one
  by which the fewest hydrogens move, and its atoms keep the most of what is
  bonded to them (dihydrocoumarin opens beside its C=O, whichever way round
  its benzene ring is drawn; butadiene's new double bond lies between its
  two); then the one that breaks no bond between two carbons, one at a double
  bond last of all. How the two lie decides only after that. An allyl group
  that turns round as it moves, as in a Claisen rearrangement, is seen to only
  where a group on it shows it: allyl phenyl ether's needs an atom map. Beside two atoms that are one, two of one element left over are one
  too: the O of a C=O is that of the C-OH it becomes. An O, S or N between
  two atoms, which the other structure has one of at each, goes as in the
  reaction, opened or closed: where most of what it was bonded to still is;
  else away from an acyl carbon (a lactone's O stays with its alkyl carbon, a
  lactam's N with the amine); else it is the one with nothing new on it (an
  epoxide's, an anhydride's: the other came with the nucleophile). An ester
  that becomes its acid alone keeps its O: the drawing does not say which
  bond broke. An atom map between the two puts a wrong match right.
- **Which atom of several**: the atoms of all are matched to the product's at
  once, no atom of it taken twice (`utils/atomsTogether.ts`): of all the ways
  the most atoms, then the fewest bonds changed over all of them, as above. So
  the four carbons of butadiene and the two of an acrylate close the ring; an
  amide has the acid's C=O and the amine's N, and the acid's OH leaves; an ester
  keeps the alcohol's O; a Suzuki coupling leaves the boron and the halogen
  behind (`utils/becomingTogether.test.ts`). An atom map of the whole reaction
  says it, or one of each of them by itself; those no map speaks of are put
  beside. What is not in the product goes as what only the first has.
- **Large molecules**: a side chain put on paclitaxel, a silyl ether taken off
  erythromycin or halichondrin B, a macrolactone closed, two halves of a
  peptide joined each keep every atom the two have, whichever comes first and
  however the second lies (`utils/becomingLarge.test.ts`). Which atom is which
  is worked out off the thread the drawing runs on (`utils/atomsSharedOff`),
  the nearest pairs first, while the page rests; a pair that waits for its
  answer lets those after it be made ready (`presenting/talkAhead`), and
  nothing of the talk is held by it. The list of steps asks the same way.
- **On its way**: what the two share is there all the way, turned as one the
  shorter way round. What only the first has goes in the first two fifths;
  then the letters that differ change; what only the second has comes in the
  last two fifths. A double bond's second line shrinks as what goes, and
  grows as what comes. So no moment shows an atom with more bonds than one of
  the two has there. It begins as the first drawing and ends as the second,
  line for line. Of several, each goes whole to its own part, turned the
  shorter way round by itself, all at the same time; the bonds between them come
  with what only the second has. One with no atom in the product goes where it
  lies.
  What stands on the first and is none of its drawing - an arrow between
  atoms, an electron-pushing arrow, an orbital, a hydrogen bond - goes along
  with its atoms, and goes as what only the first has; the second's comes so.
  One that is paired itself - *Duplicate* pairs each with its copy - goes over
  into its own other instead, there all the way.
- **What lies the other way over turns over, as a card does**
  (`utils/cardsTurned.ts`), and no atom goes straight through the one it is
  bonded to. A group whose ends change sides, as an ester's =O and its OMe do,
  turns about the bond it hangs by: seen on its edge half way, its two ends on
  one line for that moment. Told by where the atoms lie alone, never by what
  they are: what the two share is cut at its single bonds of no ring into the
  parts that are drawn in one piece, and each lies in the second as it lay in
  the first, moved and turned in the page, or as its mirror image, its
  farthest atom within 0.35 of a bond. Past a bond between two that differ,
  all turns over in one piece: a ring with what is on it, a Boc, a side chain
  about its first bond. Two groups turn each about its own bond; on a group
  that turns, one that lies in the page as it did turns back about its own. A
  structure that lies mirrored as a whole turns about its own long line.
  Nothing turns about a bond of a ring or a double bond, so a ring stays a
  ring, and an oxime's OH that changes sides goes straight there. A group that
  looks the same turned over - a phenyl, an isopropyl, a CF3 - does not turn.
  What stays in the page is the part that lies just as it lay, else the one by
  which the others go the least way about the fewest bonds. A wedge on what
  turns is the first's up to half way and the second's from there on, no wider
  than a line where the one gives way to the other. Letters stay upright.
  Where neither reading fits - a chain that becomes part of a ring -, what is
  left of each atom's way is taken in a straight line, as anywhere.
- **Too different**: where the two share less than 60 % of the smaller's atoms
  other than hydrogens, and are not the same atoms joined alike, the one fades as it goes to the other's place, and the
  other fades in on it. The list says so. Several are counted together. Where
  one of them is not there as they would set out - a step of its own took it
  away -, all fade.

**Two of any other kind** go in a straight line, their size, their weight and
their colour going evenly from the one's to the other's, and what is turned
turns the shorter way:

- **Arrows**: the ends, the corners, the head and the weight. An arrow that
  bends gets its corners from the line of one that does not. Of two forms - a
  reaction arrow and an equilibrium -, both go along the one way, the one
  going as the other comes. Of several heads, each branch goes to the other's
  in its place; not as many, or bent otherwise, and they are two forms.
- **Curved arrows** - electron-pushing arrows, arrows between atoms and
  hydrogen bonds - keep the bend they have to the line between their ends,
  which turns; so one that points the other way in the second turns round and
  is never shrunk to nothing. A fishhook and a full arrow are of two forms.
- **Words**: the place, the size and the colour. A word both have, and each
  letter two formulas share, goes to its own place in the other, there all
  the way - and stands still where that is the same place; of the rest, the
  one's goes as the other's comes. An arrow's words are things of their own,
  and go by themselves.
- **Shapes**: the outline, the line's width, the colours. A box becomes an
  ellipse through all the forms between; a line goes to the nearer way round.
- **Pictures, handwriting, a page of a PDF, sheets of text, cycles, orbitals
  and "+"**:
  each moved and sized to the other, the one going as the other comes. Two of
  the same picture are only moved.
- **Molecules in 3D** of one compound: the molecule turns the shorter way from
  how the one lies to how the other does, and each atom goes from its place in
  the one to its place in the other, the two laid over each other as well as
  they go. Its bonds are the molecule's own; none is made up between. Size,
  look and colours go over with it. One compound is the same atoms, charges,
  isotopes and bonds, in whatever order, a ring's alternating bonds either way
  about, and every stereocentre and double bond the same way. Of another,
  each is moved and sized whole, as it is turned, the one going as the other
  comes. A mirror image is another: no molecule is seen turned inside out.

**Two of different kinds** - words and a picture, a structure and its molecule
in 3D -: the one goes to the other's place, and to its size, as the other
comes there.

## Text boxes

Built on the words already on the page (`Caption`): typed in place, smart
words, a width they break into lines at, and how their lines lie.

- **A size of their own**, in points as the drawing's labels are (a bond is
  14.4 points in ACS 1996's style): 8, 10, 12, 14, 18 or 24 and any number
  typed, in the words' menu under its icons; Ctrl/Cmd+Shift+> and < a step
  up or down. Unset, the drawing's labels' size, as reaction conditions are now.
- **Line spacing and a typeface of their own**, in the same menu:
  1, 1.15, 1.5 or 2 times single spacing, or any typed; and any typeface,
  over the drawing style's. Unset, single and the drawing's labels'
  typeface.
- **Letters marked**: bold, italic, a colour, superscript and subscript
  (kcal mol⁻¹, ΔG‡, r²SCAN) - Ctrl/Cmd+B, Ctrl/Cmd+I, Ctrl/Cmd with + and
  with = (the keys that give + and =, wherever a keyboard has them). The words stay plain text; the marks are kept beside them as
  ranges, so that copying, smart words and searching are as they were.
- **Lists**: a line starting "• " is a list's item, its lines after the
  first hanging under its words; "- " typed at a line's start becomes "• ",
  Shift+Enter starts the next item (Enter keeps the words, as it does),
  Shift+Enter on an empty one ends the list, Tab and Shift+Tab a level down
  or up; "1. " starts a numbered list.
- **A box given a width keeps its top** as it grows, rather than growing up
  and down; words over a reaction's arrow stay as they are.
- **Colours from the palette** (Settings, *General*, *Colours*), chosen in
  the colour card.
- **In pictures** of the page (SVG, EMF, PNG) as on the canvas.

## Shapes

- **A rectangle, an ellipse and a line** (the maintainer, 2026-10-19: a
  shape is a shape). One rectangle, its corners square or rounded as far
  as asked - up to round ends - in place of a square and a rounded one; no
  callout. No words are written in a shape: words go beside it, as words
  on the page anywhere.
- **A rectangle's corners**: selected alone, it has one more handle, in
  the highlight's colour, just inside its top left corner, where their
  curve begins - dragged along its top, it rounds them, from square to
  round ends, as one step; and *Corners…* in its menu opens a card of
  them: *Square*, *Rounded* (a fifth of a bond, as *Box around these*
  rounds them - the maintainer, 2026-10-24: 9 points was far too round),
  *Round ends*, or another radius typed in points. Chosen there, or undone
  and redone, the corners go round or square eased; a new rectangle's are
  square.
- **Their line** - its colour; as wide as the drawing's bonds (the
  maintainer, 2026-10-19: as one is made, *Line as bonds* in its menu,
  following the drawing's style as it changes) or 1 or 2 points of its
  own (kept whatever the style); dashed - **and their fill**, from the
  palette and its light tints.
- **From Quick Add**: *Marks on the page* opens a second row, as *Calculations* does - the shapes, then the pen;
  a shape is drawn from where Quick Add was opened by a drag, or by moving
  the pointer and clicking, as a chain is traced; Shift makes a square or a
  circle, and keeps a line to steps of 15 degrees. The selection's menu has
  *Box around these*, a rectangle round it, its corners rounded.
- **An arrow is the page's one Arrow** (the maintainer, 2026-10-12), not a
  shape: Quick Add's *Arrow* draws it, with its kinds, heads, dashes,
  weight, colour and corners in its menu (docs/EDITOR-2D.md, *Arrows*). A
  plain line with no head stays a shape.
- **Under the drawing, over pictures and PDFs**, unless it, or what it lies
  on, is brought to the front or sent to the back (docs/EDITOR-2D.md, *Front
  and back*). A shape with no fill lets a press inside it through to what is
  under it; its line is its own.
- **A thing is put on a shape, or in it, by the person's own hand**: pasted
  or dropped with the pointer there, typed there, or dragged in. A file
  opened, a paste with the pointer off the drawing, and a structure typed in
  Space's field, which goes to the middle of the view, come to rest clear of
  every shape, as of structures: a box and a circle with their inside, a line
  by its own box, brackets with the word at them (`utils/freePlace`
  `roomByItself`).
- **Saved, copied, undone, and in pictures as vectors.**

### Brackets

Brackets are a shape too: a pair of them, square or round, round whole
structures or round any part of the page, with a word at their upper right.
(Round a part of a chain, across two of its bonds, they are a repeat unit's,
which belong to the drawing: docs/EDITOR-2D.md, *Brackets round a repeat
unit*.)

- **From the menu**: *Brackets around these*, beside *Box around these*, for
  atoms and bonds, whole structures and whatever else is selected.
- **From Quick Add**: *Brackets*, in *Marks on the page*. They come along
  under the pointer and ease onto what is under it - what was selected as
  Quick Add was opened, or a structure - and off it again; held still on one
  a while they come free of it. A click puts them down, a drag on the page
  draws them out by their corners, Escape lets them go, and nothing stays
  on after.
- **They follow what they are round** (`Shape.around`): a third of a bond
  clear of it as it is drawn, wherever it is moved, turned, drawn on or laid
  out anew, and gone with the last of it. Dragged by their line, moved with
  the arrow keys or sized by a corner, they stay as they are put, and follow
  nothing. Deleted, they take nothing with them.
- **They come and go with it.** Put down, deleted, undone or done again in
  one step with all they are round, they grow and shrink with it, as strong
  as it in every frame, about the middle of its atoms, what is written at
  them too (`utils/bracketsOnWay`; docs/LOOK.md, *Motion*). Brackets that
  stay as what is in them goes, or stood there before it came, do not move.
- **The word at the upper right** (*At the corner* in their menu, or a click
  on it): a double dagger, a charge, nothing, or a word typed. A double
  dagger and a word are as large as the drawing's labels, a charge as small
  as an atom's.
- **The charge of what is inside.** Round whole structures that are charged
  together, brackets show the charge of all of them by themselves, and the
  atoms are drawn without theirs, so that it is said once. That is the
  drawing's alone: the atoms keep their charges, and a file, a SMILES and a
  formula have them. With a double dagger there the charges stay at the
  atoms.
- **A charge typed is a word**, and changes no atom's charge. Where it is
  not the charge of what is inside, the atoms are drawn with theirs and the
  brackets have the small mark (docs/WORKSPACE.md, *A thing's notice*), which
  says both charges.
- **Their line**: square or round (*Form*, one row), its width, dashed, and
  its colour as a box has them; no fill.
- **In every picture** of the page, on slides and in copies, as a shape is.
  A MOL or SD file has no place for them, and does not have them. A
  conversation neither reads nor sets them, as it does no shape.

## Guides

- **As things are moved**: the edges and middles of what is moved line up
  with those of what is near - and with a slide's edges and middle lines -
  within 6 pixels, a thin line in Meno's attention colour (#cd4560,
  `COLORS.attention`) showing each that does,
  from end to end of what lines up. Spaces between things in a row or a
  column come to the same as others there, each marked. Made larger or
  smaller, a thing takes another's width or height. Things selected are
  lined up with each other at once by *Line up* on the right-click menu
  (docs/EDITOR-2D.md, *Lining up*).
- **For what is moved whole** - the selection, a structure, words, an arrow, a
  "+", a picture, a shape, a slide, a PDF, a molecule in 3D; a step dragged by
  its card, a Repeat, a set or a conversation by its tab, by itself - and what
  is made larger or smaller. An atom dragged alone keeps its own snapping to the
  drawing's lengths and angles.
- **Steps, sets and conversations take part in every move.** In the
  selection, each counts by its card shut, or its frame, so a mixed selection
  lines up as a whole. Whatever else is moved lines up with the steps' cards
  and the sets' and conversations' frames near it - but not with those that
  move along, a frame it lies inside as the move begins, or a set drawn
  nowhere. The arrow keys move by their step, lined up with nothing.
- **Held off** while Cmd (Mac) or Alt (Windows) is held during the drag;
  Shift, held from the press or pressed during the drag, keeps the move
  across or up and down.
- **Fading in and out** (the maintainer, 2026-10-15: they flickered):
  each guide fades in over 100 ms and out over 150 ms; one that is there
  for less than 80 ms - an alignment passed in a fast drag - is not shown
  at all, the snap itself not affected; one that moves to another line
  glides there, not away and back (`presenting/guideFade`). A guide once
  taken is held to 10 pixels, not 6, so that it does not come and go as
  the pointer passes the edge - in a move, and as a box, words or a shape
  are made larger or smaller alike; and a line goes 12 pixels past what it
  joins, at each end, to read as a line.

## Handwriting

- **A pen writes, always**, wherever it touches; its eraser end, or its
  button, erases. A mouse and fingers do as ever.
- **With a mouse or a trackpad**, *Pen* in Quick Add's *Marks on the page* - or *Write on it* in
  a PDF's menu - begins writing, and a pen's card opens: pen, marker,
  eraser, the palette's colours, three widths, Done. Escape or Done ends
  it; a right drag and the wheel still move and zoom the view. A pen
  writes as wide as the drawing's bonds to begin with (the maintainer,
  2026-10-19), following the drawing's style as it changes; its two
  other widths, 1.5 and 3 points, are kept whatever the style.
- **Smoothed as it is written**, so that nothing jumps when the pen is
  lifted; as thick as the pen is pressed where the system says, else even,
  its ends tapered - a pen without pressure, or one whose pressure reads
  the same throughout, writes as the mouse does.
- **A stroke is kept whole**: it ends where the pen was lifted. The page
  takes no pan or zoom gesture of the system's own from a pen or a touch,
  which would take a stroke back as it is written. A pressure read as 0
  while the pen still touches is taken as the pressure before it. A stroke
  taken back all the same goes on if the pen comes down again within
  250 ms and 24 pixels. A touch while a pen writes - the hand resting on
  the screen - is no press at all.
- **On a PDF's page**: a stroke begun on a page is that page's, kept in its
  points, and goes wherever the page goes - stacked, spread, turned, made
  an icon, read in the column, where it is shown; a page is written on on
  the canvas alone - writing in the column itself is not built yet (see
  *Not yet*).
- **Only on the canvas**: a pen writes on the page and on PDFs' pages,
  not on what lies over the canvas in the page's own layer - texts'
  sheets, cards, menus - nor in the column.
- **Strokes written one after another**, within a second and a half and
  near each other, in the same pen, width and colour, are one piece of
  writing: selected, moved, coloured and
  deleted together. The eraser takes a stroke at a time. A marker is see-
  through, in the first colour of the set in use unless given another, and
  lies under the words.
- **While a talk is given**, a pen writes over the slide, and what it wrote
  goes as the slide does.
- **Saved and undone, a stroke at a time; in pictures as vectors.**

## Print frames

A frame on the page the size of a sheet of paper, so that what lies in it
can be printed - or saved as a PDF from the print dialog - at its true
size: a figure for a paper, a page of a handout, a poster's panel.

- **A print frame is a paper on the page**: A4 or Letter, standing
  (portrait) or on its side (landscape). Its size is its paper's at its
  true size - the page's units are points at the workspace's style, so
  1 pt on the page is 1 pt on paper - and never anything else: it has no
  handles, and nothing in it is made larger or smaller to fit.
- **Made** like a slide: round what is selected (the selection's menu,
  *Print frame around these*, beside *Slide around these*), centred on it,
  on its side where what is selected is wider than tall and standing
  where it is taller; or from Quick Add (*Scheme*, *Print frame*, beside
  *Slide*), A4 standing, its middle where Quick Add was opened. A4 when
  made. One put round what is selected that is not all in view is shown:
  the view eases to it, out as little as needed.
  What is larger than the paper reaches past its edge: the frame
  does not grow, and what is in it is not made smaller.
- **Its paper's name** stands over its upper left corner in place of a
  slide's number - *A4* or *Letter* - and its edge is a slide's. Both are
  only the page's: neither is ever printed.
- **It is in no talk.** It has no number, no line runs to or from it, a
  talk never comes to it, and a slide's number is never dropped on it.
- **It behaves as a slide does** on the page: selected, moved, copied,
  cut, pasted, deleted and undone with the rest of a selection; moved by
  the arrow keys; snapped as it is dragged; taken hold of by a long press;
  taken by a box or a lasso that holds the whole of it, a journal's column
  too (`utils/selection.ts` `slidesIn`): a box round a structure in it takes
  that alone; grown and shrunk with the page
  as the view zooms. Its edge over a PDF is drawn as a slide's is.
- **Its menu**: *Print…*, *Cut*, *Copy*, Delete; *Paper*, one row saying
  the paper it has - *A4 portrait* - that eases open to the four (A4 and
  Letter, portrait and landscape); *Select what is on it*. Another paper
  keeps its middle. *Column*, the row under it, makes it a journal's column
  (below).
- **Print…** opens the system's print dialog over a document of one page,
  the frame's paper, with no margins, the dialog opening on that paper; on
  a Mac the dialog's *PDF* button saves it as a PDF, and on Windows a
  PDF printer offered in the dialog does. What lies in the frame is printed as it
  lies, the paper's edge cutting what reaches past the frame's:
  - the drawing - structures, arrows, "+" signs, words, shapes, writing by
    hand, catalytic cycles - as Export to SVG draws it: lines as lines and
    words as text, carrying the letters of the typefaces Meno ships;
  - molecules in 3D as the canvas draws them, in pixels, at 300 dots an
    inch - never as vectors;
  - pictures as they show (a film as the frame it shows); the pages of
    PDFs as they lie, as their authors allow printing them - one that may
    not be printed is left out of the print, and that is said; so is a
    picture whose image cannot be read, or is damaged - in a notice, *Not in
    the print*, as of an SVG (`printFrame` `leftOutOfPrint`). It stays
    until it is let go, with its workspace: out of sight while another tab
    is in front, back with it, and gone as it is closed.
  Under the drawing: the PDFs' pages, then the pictures - and where things
  were brought to the front or sent to the back, all of them in that order
  (docs/EDITOR-2D.md, *Front and back*). Nothing else of
  the page is printed: no slide's frame or other print frame, text's sheet,
  workflow, conversation or set's table, chart or number. What of these lies
  in the frame is said in the same notice, by kind and count: "A text and 2
  tables on the page." (`presenting/notDrawn`; docs/FILE-IO.md, *What is in
  an SVG, and in a PNG*).
- **One frame is printed at a time.** Several print frames printed as one
  document, a page each, come later.
- **Saved** in the workspace's file among the slides, with its paper
  (`slides[].paper` in `workspace.json`; docs/FILE-IO.md), and carried by
  Meno's own record on the clipboard. A file from before print frames has
  none, and opens as it did. As the drawing's style changes, its paper
  stays as many points as before, under the same middle of its top edge,
  and the scheme on it grows or shrinks (docs/WORKSPACE.md, *Drawing style*).

### A column

A journal's column as a frame on the page: what is drawn in it is seen
against the width it will have in print, and is written at that width.

- **A print frame whose paper is a width**: 84 mm or 178 mm - a journal's
  single and double column, as Export's *Width* has them - or one typed, in
  millimetres or with "in" in inches, from 10 to 2000 mm. It is chosen on
  the frame's menu, *Column*, one row that eases open as *Paper* does; or
  put down from Quick Add (*Scheme*, *Column print frame*), 84 mm and empty.
  The width stands over its corner in place of a paper's name.
- **Its height follows what is in it**: its bottom edge lies 3 mm under the
  lowest thing in it as that is drawn, and an empty one is 20 mm high, the
  least it ever is. Its top edge stays where it was put. The bottom edge
  eases there while things are drawn, moved, typed or taken away; the new
  height is part of the edit that made it, and one undo takes back both.
- **What is in it** is what lies in a print frame: whatever has any part in
  its box - a structure by its atoms - of the kinds a print has a drawing
  of. An empty one's 20 mm are kept open under what is in it: something put
  there is in it too, so that a scheme goes on down row by row. It goes by
  where a thing lies and not by how fast it was dragged there. Something
  that was in it and has not moved stays in it, though what lay between was
  deleted; and moved, it does so as long as it is no farther under the rest
  than the farthest that anything in the column was from what was over it.
  So rows more than 20 mm apart stay in it as they go aside, up or down
  together, as when a step is put into the scheme, and one dragged down
  away from the rest is out of it. Another print frame's top edge under it
  ends that room.
- **What lies across its side edge, or its top one,** reaches past it, as past
  a paper's, and is cut there in what is written: the column grows no wider
  for it nor higher at its top, and nothing is made smaller. Export's card
  says so before a picture of it is written: "Cut at the column's edge: a
  structure and words." (`presenting/columnPicture` `cutSaid`). Where the
  column leaves the card no room beside it, the card stands beside what is
  cut, so that it can be seen (`utils/besideExported`).
- **A paper made a column** keeps its middle from side to side, and its top
  edge goes 3 mm over the topmost thing that lay on it.
- **Exported** (*Export…* on its menu) as SVG, PNG or PDF, it is its own
  page: as wide as the column, as high as the frame, found and drawn as a
  print of it is. *Width* on the card says the column's width, and there is
  none to choose. The kinds that hold structures are written as from a
  slide. *Print…* opens the dialog on a page of that size.
- A copy of the frame is a column as wide. It is a print frame in all else:
  in no talk, moved, copied, deleted, undone and saved as one.

## Slides as a PDF

The talk to send round, hand in, or give from a machine without Meno.

- ***Slides as PDF…*** is on a slide's menu, under *Export…*, and on the
  save icon's menu, between *Save As…* and *Open…*, while the workspace in
  front has slides. It asks where: suggested beside the workspace, under
  its name (`slides.pdf` where it has none yet), and never over a PDF the
  workspace was opened from.
- **A page to a slide**, all of them, in the talk's order, whichever slide
  it was asked for on. A print frame is in no talk and is no page.
- **Every page is as wide**: 960 pt, a wide slide's usual 13 1/3 inches (the
  maintainer's ruling), however large its slide lies on the page, so that
  no page of the talk opens smaller than the one before it. **Its height is
  by the slide's own proportions**, to a hundredth of a point: a 16:9 slide
  is a page 960 by 540, a 4:3 one among them 960 by 720. A slide is never
  squeezed or cut to another's shape.
- **All that lies on the slide, once, whatever its steps** bring, take
  away or make of one another: a structure that becomes another is there,
  and so is the other. A slide built in steps is one page, not one to a
  step.
- **What is drawn, and how, is a print frame's** (above): lines as lines,
  molecules in 3D as the canvas draws them, pictures and the shown frame
  of a film as they show, the pages of PDFs as their authors allow
  printing them, the slide's edge cutting what reaches past it. Three
  things differ, since this is a file and not a print:
  - **Molecules in 3D are drawn for the PDF's page, not the slide's size on
    the page**: 300 dots an inch of it, 4000 pixels across. A slide round
    one molecule may be 47 mm wide on the page, and 300 dots an inch of
    that are 555 pixels, blurred on a screen.
  - **Its words are words**: they can be searched, selected and copied,
    each found as it is written - "H2SO4", "α", a name in Japanese - in
    any reader. The letters are the typeface's own, bold and italic ones
    of its own bold and italic as on the page, only those used kept in the
    file (*As built*). A typeface whose maker does not let it be put in a
    file is drawn as IBM Plex Sans, and that is said; so is a bold or an
    italic of which that is true, by its name (*Arial Bold*).
  - **Nothing of Meno's own**: no slide's edge or number, no step's, and
    not what a molecule in 3D says of its file ("Bond orders unknown"),
    which a picture made by Export writes over it.
- **Left out, and said** once the file is written, each by its slide:
  "Left out of the PDF: a text on slide 2, a table on slide 9." - a text's
  sheet, a workflow, a wire that passes over the slide, a conversation's
  card, and what a set holds in its frame (a table, a chart, an energy
  diagram, a number, molecules that lie nowhere else on the page), which
  have no form on paper yet, as for a print frame; a picture or film whose
  image cannot be had; and a PDF that may not be printed, by its name. A
  set whose members lie on the page is not said: they are drawn. **Nothing
  on a slide is left out in silence**: each kind of thing a page holds is
  drawn or said, and the presenter's view says the same of its pictures.
- **Films do not play, and what a talk moves stands still.** What two
  slides have between them - a fade, a morph - is not in the file.
- **It is written by Meno itself**, not through the system's print dialog:
  a print has one paper for all its pages, and what a print to a PDF
  makes of the words is the system's own affair. It is the same file on
  every system.
- **A PDF of what is selected**, one page as large as it is and no slide
  round it, is *Export…*'s, *PDF* (docs/FILE-IO.md, *Save and Export*).

## Later

- **A morph of the other kinds**: words, arrows, shapes, pictures, and a
  molecule in 3D, whose atoms move only within the same molecule; two
  molecules fade from one to the other.
- **Several print frames printed together**, a page each; more papers
  than A4 and Letter.

## As built

### Slides and talks (first part, 2026-10-11)

- `store/types.ts` `Slide` and `Presenting`; `document.ts` `addSlide`,
  `updateSlide`, `orderSlide`, `removeSlides`, and `MarkPlaces.slides`
  (moved with a selection); `store/slices/slidesSlice.ts`; `selSlides`
  and `hoveredSlide` beside the other kinds' in the selection, the
  clipboard's record, a cut, a paste and the workspace's file.
- `components/Slides2D.tsx`: the frames, numbers and lines; a press, a
  hold, a drag of the number, the corner handles.
- `presenting/zoomPath.ts`: the way between two views (van Wijk and Nuij's
  equations), and how long it takes; `presenting/slides.ts`: a slide round
  a box or of the view, the one in view, the line between two, the view
  that shows one, and what a key does in a talk.
- `presenting/Presenter.tsx`, in the canvas: the view on its way and at a
  slide, the pointer and the keys in a talk, the molecules turned and
  turned back, films begun again. `presenting/PresentLayer.tsx`, over it:
  the surface that takes the pointer, the veil's four bands (about the
  slide where it is drawn, at a slide; on the way, about the screen's frame,
  `frameOnScreen`, going from the slide left's to the next one's), the black or
  white screen, the slide's number. PanZoom2D stands aside while a talk
  drives the view (`viewGoal.ts` `setViewDriven`), and takes it up again
  from where the talk left it.
- `ui/presenting.ts`: the title bar's way made (App), and the window full
  screen by the app's own command `present_window` (`src-tauri/src/present.rs`,
  asked by `lib/platform/app/window.ts`), which needs no window permission. On a Mac it moves the window's content
  view - wry's, the one WKWebView in it - into a borderless window of the
  talk's own (`MenoTalkWindow`, one that can take the keys) over the whole
  screen, and back as the talk ends: the main window's look is never
  touched, so the page follows the pointer from the talk's first moment
  to its last. It tells the talk the
  screen's top inset (the notch's band), which the slide is laid below
  (`slideFit`). Molecules switched to their other look in a talk are the
  view's (`talkLooks`), let go as it ends.
- Chips that work a molecule (`meno-control-chip`: its frames, *Make
  again*) are hidden while a talk is given (`[data-presenting]` on the
  page's HTML layer).
- The window's corners wait for a talk to end (`usePresentingWindow`'s
  `since` and `ended`): NetworkToasts shows nothing meanwhile and then the
  cards of what ran during it, `ui/notices.ts` holds notices given
  meanwhile, ConsentDialog and UpdateNotice wait.

### Steps

- `store/types.ts` `SlideStep`, `Thing`, and `Slide.steps` and `.change`.
  `presenting/slideSteps.ts`, pure: the clicks (`clicksOf`), when each step
  starts and how long a click takes, what is there at a click (`shownAt`),
  and steps added, put elsewhere, changed and settled.
- **Settled on every edit** (`document.ts` `settle`): what is gone from the
  page leaves the steps in the edit that took it, so no tool that deletes
  has to know of steps, and one undo brings both back.
- **One rule for what is replaced** (`slideSteps.ts` `putInPlace`): an edit
  that takes a thing away and puts another in its place says which stands
  for which, or that nothing does; the steps go over, and those that lost
  something are counted for the notice (`stepsLost`, read as the edit is
  made, never at an undo or a file opened). A step's results are matched in
  the settling, whichever tool ran it (`workflow/inPlace.ts`): at one level
  after another, the surest first, each asking that one alone says a thing
  before and one alone now, among all the step gave, on the page and held
  off it. What a molecule says is in `workflow/sameEntry.ts`; which
  stereoisomer it is, from its places, in `lib/chem/configurationIn3d.ts` -
  not said past 400 atoms, nor where the rules leave a centre undecided, so
  that such a molecule is told by its places alone.
- **A rendered picture keeps what tells its entry** (`PictureItem.entry`,
  written by the run). In a file it is written only where slides have steps;
  of pictures without it, one whose step's input has not changed since is
  given, as the file is opened, what costs nothing to tell: where its atoms
  are and which molecule on the page it is of (`renderStep.ts`
  `picturesOfEntries`).
- `presenting/stepsOnStacks.ts`: a step on one of a stack, or a pair of a
  change of slide, as the talk, the numbers and the lines on the page and the
  list take it: what the stack shows.
- **A slide cut** is remembered with its steps by the page it was cut from
  (`store/slices/modelSlice.ts` `slidesCut`); its copy says which taking it
  is of and from which page (`Drawn.apart`), and a paste there gives them
  back (`slideCut`, `thingBack`). The document names the taking that last cut
  slides (`WorkspaceDocument.slidesCut`), so that an undone cut gives nothing
  back. The page's name is this window's, and is another once a file is
  opened in its place.
- **Named by the page's ids in memory, by place in a file** and in a copy:
  a structure by an atom's place, any other by its place in its list
  (`ThingAt`; docs/FILE-IO.md). So a paste names what it pasted.
- `presenting/stepThings.ts`: the selection as things and back, the slide a
  thing lies on - the one its middle is in; of several, the one most nearly
  in view - and the box round a thing as it is drawn.
- `presenting/StepList.tsx`, the list; `presenting/rowDrag.ts`, where a row
  dragged goes; `presenting/stepPicture.ts`, a thing drawn small, as Export
  draws it, each kept by what it shows; the page behind them is read again
  once it has rested 250 ms, so that drawing never waits for the list.
- `presenting/SlideNotes.tsx`, a slide's notes in the list
  (`Slide.notes`, `noteSlide`; *Notes*).
- `components/StepMarks2D.tsx`, the numbers on the page, and which slide is
  most nearly in view (`slideSeen`), told once the view has rested;
  `presenting/stepMarks.ts`, where the numbers stand.
- `presenting/talk.ts`, pure: the talk's place - the slide shown, and how
  many of its clicks are done (`Presenting.done`) - what on, back and to a
  slide make of it, and what is not there then (`thingsAway`).
- `presenting/talkMotion.ts`, pure: how the page goes from what is there to
  what is there next. A step under way is a share of the page with its thing
  and a share of it without; several at once, a share of each of the pages
  they make, all of them adding up to one. `presenting/talkFades.ts` begins
  such a motion as the talk's place changes, ends one a click hurries, and
  stops and restarts the films. From where a pair sets out, at whatever
  moment it is asked to, is `standsAt`.
- `presenting/TalkPage.tsx` and `pageMix.ts` draw it: the page drawn whole in
  each of its states, each kept as a picture while nothing else on it
  changes, and the pictures added up by their shares. So a molecule fades with
  its shadow and its light, and a letter over a line is no darker on its way.
  Without a talk that has steps, or a slide come to by a fade, nothing of
  this runs.
- **A slide come to by a fade** is the same mix, one of its pictures the page
  as it was last seen, kept (`PageMix.keep`) the moment the talk goes on and
  before the view is put on the next slide (`presenting/Presenter.tsx`).
  While it lasts the black about the two slides is drawn with their
  pictures rather than laid over the window, so that it mixes as they do.
  Which of the two has the black is one word of the talk's stage
  (`presenting/stage.ts` `layVeil`, `blackDrawn`), changed in the frame that
  lays the veil or takes it off: the page is drawn with the black until the
  veil is there again.
- `presenting/talkAway.ts` says what is not there; each of the page's layers
  hides its part of it at once, with no render of React's (`AwayGroup.tsx`,
  `components/inkAway.ts`). Structures share their layers: whose each line,
  wedge, cap and letter is, is in `lib/chem/inkOwners.ts`.
- **Limits**: a gap cut in a bond where another structure's bond passes over
  it stays while that structure is away; a value a molecule shows keeps the
  place it was parted to; and of more than eight states at once the least
  seen are left out.
- `stepListShown` is the view's, as the column is: not saved, not undone.

### One thing becoming another

- `utils/becoming.ts`, pure: which atom of the one structure is which of the
  other (`utils/atomsShared`), and the drawing at every moment between the two
  (`becomingOf`, `inkAt`). Both are laid out once, where they stand, and
  their ink carried from there with their atoms. The records of a stack go
  over by the same.
- `utils/cardsTurned.ts`, pure: what of the one lies the other way over in the
  other, the bond each such group turns about, and where its atoms are seen on
  the way (`cardsOf`, `heldAt`, `placeOn`). Worked out once, with the pair;
  what shows a change - a step, a slide's change, either taken back or broken
  off, and a stack's records - has it from `becomingOf`. The presenter's view
  shows the slides standing, and nothing on its way.
- `presenting/drawnBetween.ts`, `wordsBetween.ts`, pure: the arrow, the curved
  arrow, the shape and the words between two of their kind, each as what the
  page's own layers draw; `InBetween.tsx` draws it by them, over and under
  the rest as the two are.
- `utils/laidOver3d.ts`, pure: which atom of a molecule in 3D is which of
  another of the same compound, in whatever order they are, and the turn that
  lays them over each other best; none, for a mirror image or another
  compound. `presenting/moleculesBetween.ts`: where each atom is on the way.
  `components/Molecule3DView.tsx` draws the molecule with its atoms there,
  and its light and shadow with it.
- `presenting/placing.ts`, pure: where a thing of any kind lies (its middle,
  its size, its turn), and the map of the page that takes it to where it is
  on its way. What draws a thing on the page has it in a group of its own
  (`AwayGroup.tsx`), and puts that where `TalkAway` says, frame by frame, with
  nothing of React's.
- `presenting/pairs.ts`, pure: what is paired with what (`pairingOf`), several
  of several kinds at once, a pair turned round or taken away, a slide put
  beside its copy. A pair of one slide is a step with `motion: "morph"` and
  `into`; one of a change is in the later slide's `change.pairs`. Several that
  become one are all the `things` of the one step, or as many pairs with one
  `into`: a file says so in the same words as of two, and one that has only
  pairs of two reads as it did.
- `presenting/morphs.ts`, pure: which pairs the talk comes to next, and what
  an atom map says of them. Several that become one are one pair here
  (`gathered`), named by the keys of them all (`talkMotion` `togetherKey`), and
  drawn by one drawing between, from the one `Part` they are together
  (`utils/atomsShared` `together`), which says whose each atom is. `TalkMorphs.tsx` works them out while the page
  rests, the nearest first, and keeps the next ones drawn ahead, out of
  sight, their letters set. `talkTurns.ts` holds how far each is on its way,
  how it is drawn (`DrawnAs`: by one drawing between the two, by one for each
  of two forms, atom for atom, or each of the two itself moved) and the view
  it is seen in.
- **The one going as the other comes** is the mix of whole pictures of the
  page that steps already use (*Steps*): in some of them the one is there, in
  the rest the other, both as far on their way, and the others' share of the
  whole is how far they are. So whatever lies over them or under them does so
  all the way. Taken back or on by a click in the middle, they go on from the
  share they had, even over a slide still coming by a fade, whose picture kept
  of the slide left has neither (`hasPlace`, `moreOf`); on their way in only
  some of what is seen, they fade on from there. Under *Fade* the slide left is drawn on, seen as it was, for
  what is paired to lie in it too.
- `components/StepPairs2D.tsx`: the lines on the page, and the line of a
  thing that waits for the one it becomes (`morphFrom`, the view's).
- `components/RelationsOnWay.tsx`: the arrows and the orbitals on a structure
  on its way, drawn with it: laid as the page lays them, carried with their
  atoms (`standsAt`), as strong as what the one alone has (`standsStrong`),
  times what the page says of them besides (`presenting/talkMotion.ts`
  `roundAt`): a step of their own, or the structure at their other end coming
  or going. The page's own of them are not there meanwhile
  (`presenting/talkAway.ts` `relationAway`). Marks and rings' circles stay
  where they are, the one's going as the other's come.
- **Limits**:
  - Two structures, one of them of more than 500 atoms other than hydrogens
    (`CORE_MOST_ATOMS_OFF`), go over atom for atom only where what they share
    lies alike in both, as in an edited copy; turned besides, they fade.
    Several that become one are counted together.
    Several structures paired at once by what they share are compared up to
    120 atoms each; larger ones are paired by where they lie, and with the
    one structure they make up by their atoms alone.
  - One structure that becomes two - an ester, its acid and its alcohol - goes
    over into one of them; the other comes by a step of its own.
  - One not ready as it is come to - a talk clicked through faster than it is
    worked out - fades across.
  - Where two slides overlap on the page, and one of a pair lies on both, it
    is there again at once as the change is done.
  - An arrow or a hydrogen bond between two structures that both become others
    at one click goes along with the one it starts on; its other end stays
    where it was as it goes. An orbital that both have at one atom goes and
    comes again, where the two orbitals are not paired themselves.
  - A page of a PDF on its way is drawn from what is held of it: one that
    comes from the next slide is sharp once that slide is there.
  - The shadow of molecules in 3D is worked out for all of them there
    together, so its edge may change a little as a change of slide is done and
    the one left is back on its own slide.
  - What a step cannot name - a conversation, a workflow's sets and cards -
    is not paired.

### The presenter's view

- **Two windows, one talk.** The main window holds the talk; the
  presenter's view is a page of its own (`presenter.html`,
  `src/presenter.tsx`, `ui/presenter/PresenterView.tsx`) that has nothing of
  the workspace: it shows what it is told, and sends back what its keys and
  buttons ask for. `ui/presenter/talk.ts`, pure: what the two say to each
  other. Each thing asked for has a number and names its talk, and is done
  once (`actsHeard`). `ui/presenter/link.ts`, by the platform's `window`:
  the app's own events from one window to the other (`talk:told`,
  `talk:asked`); in a page in a browser, a channel, and a second browser window
  where there is a second screen.
- **A key pressed is one window's**, the one that has the keys: the
  presenter's page takes every key before anything in it does and asks the
  talk for what it means (`presentAct`, the same as in the talk's window).
- **Swapped** (`present_swap`): asked for by the talk's window alone, as every
  act is. Each window is put over the other's screen, and whose the two were
  goes, by the names of all the screens there, into `talk-screens.json` beside
  the window's state (docs/ARCHITECTURE.md): the last 32 such sets. A screen is
  known by its maker, make and number on a Mac, by the monitor's own path on
  Windows, by its connector on Linux; with one that has no name, nothing is
  kept.
- **The windows** (`src-tauri/src/present.rs`): `present_window` says whether
  there is a presenter's view. `src-tauri/src/screens.rs` says which screen is
  whose (`chosen`): the computer's own is told by CoreGraphics on a Mac, by the
  display configuration's output technology on Windows, and by the connector's
  name on Linux (eDP, LVDS, DSI; not under Wayland, where the system gives
  another name). On a Mac the talk's own window is made on the audience's screen;
  elsewhere the main window is moved there before it is made full screen,
  and its place, size and whether it was maximized are put back after. The
  presenter's window is bare, over the whole of its screen, and does not
  take the keys as it opens. It is made apart from the command that asks for
  it, and closed as the talk ends, as the main window goes and as its page is
  loaded anew. Of the system's permissions it has events alone - no file,
  no dialog, no link (`capabilities/presenter.json`) - and of Meno's own
  commands none: `build.rs` makes one permission, `every-command`, of the list
  that `lib.rs` hands to Tauri, and the main window alone has it
  (`capabilities/main.json`). A command added to that list is in it by itself.
- `presenting/talkPictures.ts`, pure but for its drawing: a slide with the
  talk where it is (`sceneAt`), what comes next (`nextOf`), and the drawing of
  it, found and drawn as a print frame's page is, its images at most 1100
  pixels wide and sent once however many drawings they are in
  (`presenting/presenterPictures.ts`).
- `presenting/talkPresenter.ts`: says where the talk is at once, and makes
  the pictures - of now, the next click and the one after it - while the
  audience's screen is still. One is made anew only where what is drawn on the
  page has changed.
- **The canvas pictures of molecules are drawn on is kept as large as the
  largest of them** while there is a presenter's view (`picturesHeldOpen`,
  `utils/pictureRenderer.ts`): made larger and smaller for each, as it is
  otherwise, it held the page up for 25 to 130 ms a time.
- `presenting/HeldNotes.tsx`: the notes while S is held, from the same.
- **Measured** in a browser at 60 frames a second, both windows on one
  thread and every picture made anew: a talk of 40 structures, one of a reaction, a molecule
  in 3D and a film, and one of a small protein lost no frame clicked through
  quickly; clicked through slowly, one frame in 540 came 17 ms late in the
  second.

### Text boxes (second part, 2026-10-11)

As built, in docs/EDITOR-2D.md, *Text*: a size of their own, letters
marked, lists and a box's top. A list's next item is started by
Shift+Enter, since Enter keeps the words, as it did before.

### Shapes (third part, 2026-10-11)

- `lib/chem/shapes.ts`, the same for the canvas, SVG and EMF: the line a
  shape follows (a rounded box's corners at most 9 points round, a callout's
  tail from the side its tip lies beyond), its dashes, the area it fills,
  where a press takes it, how far it reaches, where its words go, and how it is drawn, made
  larger or smaller, moved and turned. Lines are 0.6, 1 or 2 points
  (thin as a bond's, regular, thick); a dash is 3.5 widths and 2 points
  long, a gap 2 widths and 1.5 points.
- `store/types.ts` `Shape` (its kind, two corners or two ends, a callout's
  tail, its weight, dashed, its line's colour - or
  `"none"` - and its fill) and `Caption.shape`, the shape words are in;
  `document.ts` `addShape`, `updateShape`, `restyleShapes`, `orderThings`,
  `removeShapes` (their words with them), `withShapeWords` (words about the
  shape's middle, as wide as it is inside, less a third of a bond either
  side - the rectangle within an ellipse) and `MarkPlaces.shapes`;
  `store/slices/shapesSlice.ts`; `selShapes`, `hoveredShape` and
  `shapeDraft` beside the other kinds'; the clipboard's record, a cut, a
  paste and the workspace's file, words in a shape kept in it as it is
  numbered anew.
- `components/Shapes2D.tsx`, between the pictures (-0.3) and the
  drawing's fills: each shape and one being drawn; a press on its line or,
  filled, inside it - none through what is drawn over it; a hold, a click,
  a second click to write in it; the handles. `components/shapeFrom.ts`:
  drawn from Quick Add, led by a drag or traced with the button up - its
  icon double-clicked too: the second press, as the trace begins and where
  it began, is not the click that ends it (`traceEndedBy`, utils/press;
  before, it ended the shape at once, too small to be kept, and nothing
  was drawn).
- Quick Add's *Marks on the page* opens a row of the shapes and the pen; the shape's menu
  (`PartMenu` kind `shape`): *Edit text*, *Colour…*, *Delete shape*; thin,
  regular or thick line, dashed, *Bring to front*, *Send to back*. The
  selection's menu has *Box around these*: a rounded rectangle a third of
  a bond clear of it. The colour card's rows for
  shapes: *Line* (*None*, no line), *Fill* and *Light fill* (each colour a
  quarter of the way from white).
- Pictures of the page (`Layout.shapes`): SVG paths and EMF polygons and
  pens, under everything else, from the back - but for things brought to the
  front or sent to the back: the page's levels are written one after
  another, each whole (`lib/chem/levelledPicture`). An ellipse, and a rounded
  rectangle's or a callout's corners, go as the curves they are
  (`outlineCurve`: cubic Bezier segments, begun at a smooth point so that a
  line drawn round meets itself with no seam) - SVG curves, EMF+
  DrawBeziers and GDI PolyBezier for a whole line, and the fill's edge
  likewise in SVG and in fine steps in EMF - so that they stay smooth
  however far a picture is enlarged in Word or PowerPoint (before
  0.1.12, an ellipse went as about 74 points, its corners seen enlarged);
  a dashed line goes in its dashes, as before.
- **An arrow is not a shape** (2026-10-12, once arrows were one): `Shape`
  lost its `arrow` kind and its heads, and the shapes' row its arrow.
  Quick Add has one arrow, *Arrow* (the maintainer: one entry, in the
  first row, no longer called *Reaction arrow*), drawn by a drag to its
  point or put down as one is made by a click (`components/arrowFrom.ts`),
  so an arrow pointing at something for the audience can be dashed,
  coloured, given corners or two heads in its menu, as any arrow. The
  arrow's menu is called *Arrow* again, and its delete *Delete arrow*. A
  shape of kind `arrow` in a workspace saved before is not read: it opens
  without it.
- **A shape is a shape** (2026-10-19, the maintainer: no words in one, the
  callout gone, one rectangle with a corner radius, lines as wide as the
  bonds). `lib/chem/shapes.ts`: the kinds `rect`, `ellipse` and `line`;
  `radius`, a rectangle's corners in points (none, square; never past half
  its shorter side, `cornerRadius`); `width`, its line in points (none, as
  the drawing's bonds: `asBonds`, `bondLinePtOf` - the layout's line width
  over its point). `Caption.shape`, the words-in-a-shape layout
  (`withShapeWords`, `wordsRoom`), the callout's tail and the weights
  (`thin`, `regular`, `thick`) go. `Shapes2D`: the corners' handle (a
  rectangle selected alone, `roundHandleAt`: as far in as the curve begins,
  at least 14 pixels) dragged along the top, the corners drawn as it goes
  (`roundedByHand`) and eased otherwise (`RoundEase`, TAU.quick, a part's
  frame work only while they go); `CornersCard.tsx`, as `SizeCard` is. Pens:
  `INK_WIDTHS_PT` a pen's first width `null`, as the bonds' (`inkWidthPt`).
- **Workspaces saved before** (no shims kept, nothing lost): a rounded
  rectangle or a callout opens as a rectangle with the corners it was
  drawn with (`roundedPt`, read at the point of the style it was saved
  in), a callout's tail let go; words written in a shape open as words on
  the page where they were, as wide and as large, the shape no longer
  theirs; a line's weight opens as a width of its own (thin 0.6, thick 2
  points), regular as the bonds'. A pen's thin width (0.75 points) opens
  as the bonds'; its others as they were.

### Guides (fourth part, 2026-10-11)

- `presenting/guides.ts`: where something moved by so much goes as it
  lines up - its left, middle or right with another's, its top, middle or
  bottom likewise, within 6 pixels of the screen, each way on its own and
  the nearest first - or as a space in its row or column comes to the same
  as another: halfway between the nearest either side of it, or as far
  from its neighbour as that is from the one beyond. A box made larger or
  smaller, its proportions kept, takes another's width or height; words
  made wider or narrower take another's width. Lines run from end to end
  of all that line up; a mark, ticked at each end, lies across each space
  or size made the same.
- `utils/guiding.ts` (`guideMove`, `guideScale`, `guideWidth`): what moves
  is the box round what is selected (`utils/extent.ts` `selectedBox`);
  what it lines up with is what is near it, not selected, each in its own
  box (`besidesBoxes`): each structure (its atoms, and half a label round
  those that show one), arrows, "+" signs and words, molecules in 3D as
  seen, pictures, PDFs, texts' sheets, slides and shapes - as far off as
  three of its larger side and 200 pixels more. An arrow dragged by
  itself (`Arrows2D`) moves alone, the selection staying where it is
  (the maintainer, 2026-12-10): what moves is its own box, and what it
  lines up with is all else on the page, selected or not - a structure
  selected, and the words over it, too. A "+" (`Pluses2D`) or a PDF
  (`Pdfs2D`) dragged by itself lines up as the selection would with it
  alone selected (`guideMove`'s `alone`): its own box moves, and all else
  is there to line up with; Shift and the guides held off count from the
  moment they are pressed or let go, as for the selection. A step dragged
  by its card, a Repeat, a set or a conversation by its tab, by itself
  (`Workflow2D`, `ConversationFrames`; `guidedAlone`), lines up the same
  way by its own box (`utils/frameAlone.ts`): the card shut, a Repeat's
  frame with its card, the set's or the conversation's frame. What it lines
  up with is all else on the page, and the other steps' cards, Repeats'
  frames, sets on the page and conversations' frames - but not what moves
  with it (a set's members; a Repeat's steps, the sets they give and what
  those hold), and not a frame it lies inside as it begins to move, which
  settles round it once it is let go. A conversation of the whole page has
  no frame: Shift keeps its move to one way, and nothing lines it up.
  The same frames take part in every other move (`movedAndBesides`). The
  selection's box is `selectedBox` together with the box of each step, set
  and conversation selected, as it would be moved by itself
  (`framesSelected`): a set drawn nowhere has none, nor has a conversation
  of the whole page, which stays; a Repeat selected moves as itself, the
  steps it holds only where they are selected too
  (`utils/dragSelection.ts` `selectionMover`). What the sets selected hold
  moves with them and is not lined up with. And whatever is moved - the
  selection, an arrow, a "+" or a PDF by itself - lines up with the steps'
  cards, Repeats' frames, sets on the page and conversations' frames
  besides (`framesBesides`), all but those that move along and a frame it
  lies inside as it begins to move: the same rules as for one moved by
  itself. `besidesBoxes` and `selectedBox` themselves are unchanged: a
  place found free for what is put down (`utils/freePlace.ts`), *Box
  around* and *Slide around* measure as before, and what is made larger or
  smaller (`guideScale`, `guideWidth`, `guideSides`) takes no width or
  height from a card or a frame yet. The arrow keys
  (`utils/arrowMove.ts`) take no guides: a step a press, whatever is
  selected.
- Where: a drag of the selection (`dragSelection`: a structure, words, a
  picture, a PDF, a text's sheet, a slide, a workflow's steps), molecules
  in 3D moved (`Molecules3D`), words moved alone (`Captions2D`), a slide's
  and a picture's corners, words' edges, and a shape's corners and sides
  (`Shapes2D`: each side moved takes the width or height of something
  near, its proportions free - or kept, with Shift, from the corner
  across). Shapes line up and are sized by the box their line runs round
  (`shapeFrame`), an arrow's heads not counted. An
  atom dragged alone keeps its own snapping to the drawing's lengths and
  angles, and the key that holds the guides off lets it go of that too.
- Alt (⌘ on a Mac) held during the drag holds them off (`holdsGuidesOff`);
  Shift keeps the move across or up and down, the way it has gone most.
- They go as the button comes up, the press is lost or Escape is pressed,
  whatever then takes what was dragged - an arrow, a frame, a set, a
  slide, a table, or nothing - and none is shown after: one rule for every
  drag (`utils/guiding` `guidesOfDrag`). They are the view's alone, in no
  picture, file or print.
- `components/Guides2D.tsx`: the lines and marks in Meno's attention
  colour (#cd4560, `COLORS.attention`), a page pixel wide, scaled with
  the page at every zoom, coming and going in a short ease.

### Handwriting on the page (fifth part, first half, 2026-10-12)

- `lib/chem/ink.ts`, the same for the canvas, SVG and EMF: a stroke's
  outline - as thick as the pen was pressed (from 0.35 to 1.65 of its
  width) where the system said, else even with its ends tapered over two
  and a half widths; a marker's flat - its triangles for the canvas, where
  a press takes it, how far it reaches; the 1€ filter (Casiez, Roussel and
  Vogel, 2012) that smooths what the pointer gives as it comes; and points
  nearer than 0.6 pixels to the one before dropped as it is kept. The pen
  writes 0.75, 1.5 or 3 points wide, the marker 6, 10 or 16, see-through
  (0.38). Given no colour of its own, a pen writes in the drawing's ink and
  a marker in the first colour of the set in use (`markerColour`).
- `store/types.ts` `Ink` (a piece: its pen, width, colour and strokes,
  each its points - x, y and the pressure - and whether the pressure was
  the pen's own) and `InkMode` (the card); `document.ts` `addInkStroke`
  (a stroke on the piece before it, where it is in the same pen),
  `addInk`, `removeInkStrokes`, `colourInks`, `removeInks` and
  `MarkPlaces.inks`; `store/slices/inksSlice.ts`; `selInks`, `hoveredInk`,
  `inkMode` and `inkDraft` beside the other kinds'; the clipboard's
  record, a cut, a paste and the workspace's file (`inks`).
- `components/InkWriting.tsx`: a press on the canvas by a pen - or by the
  mouse's button while the card is open - is the writing's alone; a pen's
  eraser end or its button, or the card's eraser, rubs out the strokes it
  passes over, one step for a rub. A stroke joins the piece before it when
  it comes within 1.5 seconds, in the same pen, width and colour, and its box within six
  widths and an em of that piece's. `components/Inks2D.tsx`: the pieces -
  a pen's at 0.3, over the drawing, a marker's at -0.12, under it - the
  stroke being written, the light round a piece, and a press, a hold and a
  click on one, as on a picture. `utils/strokeTaking.ts`: a stroke's
  points as the pointer gives them, kept whole (*A stroke is kept whole*).
- `PenCard.tsx`: the pen's card, at the top of the canvas - pen, marker,
  eraser, the colours of the set in use and the pen's own (a marker's own
  being the set's first, shown once; a colour for fills alone, Okabe and
  Ito's yellow, the marker's only, struck through for the pen), three widths - a pen's first as
  wide as the drawing's bonds, following its style, then 1.5 and 3
  points (`lib/chem/ink` `INK_WIDTHS_PT`) - Done (or Escape).
  Quick Add's *Pen*, among the marks on the page, opens it; the pointer is a cross while it is open.
  Writing's menu: *Colour…* - whose card, for a marker's writing alone,
  shows the marker's own colour (the set's first) in place of *None*, as
  the pen's card does - and *Delete writing*.
- Pictures (`Layout.inks`): a marker's under the drawing, see-through in
  SVG and EMF+ (and as far toward white as it shows for GDI), a pen's over
  everything.

### Handwriting on PDFs and in a talk (fifth part, second half, 2026-10-12)

- A stroke begun on a PDF's page - the top one of a stack, or one spread,
  not an icon - is that page's (`utils/pdfInk.ts` `pageUnder`): kept with
  the PDF (`PdfItem.inks`, each piece on its page, its points the page's,
  from its top left), and drawn with the page (`pdfPictures` `Page`, at
  0.00245 - over its pictures, under the marks a search or a box puts on it
  and a ring round an atom read from a figure, as agreed for PDFs) -
  so it goes wherever the page goes: stacked, spread, put in a place of its
  own, made an icon and back, and read in the column. A stroke joins a
  piece on the same page only. The eraser rubs out what is written on the
  pages under it too. A PDF's menu has *Write on it*, which opens the pen's
  card. Saved and copied with the PDF.
- While a talk is given, a pen - not the mouse - writes over the slide
  (`talkInk`, the view's, never the document's: no step to undo), its
  eraser end rubbing out; what it wrote goes as the slide does, and when
  the talk ends.

Not yet, and where it comes: writing in the column itself (what is written
on the page shows there).

### Slides as a PDF

- `presenting/slidesPdf.ts`: the pages (`slidesPdf`): each slide of
  `talkOf` through a print frame's own `frameContents` and `printPage`
  (`paperSvg` with the page's size, `pageSize`, for the paper's), so that
  what lies on a slide is found and drawn as what lies in a frame is;
  `pageDpi` (what molecules in 3D are drawn at), `leftOutSaid` (what is
  said), `suggestedPdfPath`, and `slideDrawing`, Export's drawing without
  a molecule's own notes.
- `presenting/partPdf.ts`: Export's PDF of what is selected, by the same
  `printPage` and `pdfOfPages`, its frame just as large as what is in it
  (`partDrawn`).
- `presenting/notDrawn.ts` `ON_A_SLIDE`: for every kind of thing the
  document holds, whether a slide's page draws it, or what it is called
  where it does not (`notDrawnOn`, for the PDF and for the presenter's
  pictures). A kind added to `WorkspaceDocument` without an answer there
  does not compile, and its test, which reads the document's kinds from
  its source, fails. `printPage` gives the pictures it could not have.
  `writeSlides.ts`: the dialog, the typefaces' files and the pictures'
  pixels of the window, and the file written (`lib/io/writeDocument`).
- `lib/pdf/drawnPages.ts` reads the page's SVG and writes it as a page's
  content: the few elements and attributes `createSVG` and `paperSvg`
  write, **and refuses any other** ("cannot be written as a page: …")
  rather than leave it out unseen - a new kind of mark in `createSVG` is
  taught to it too, and its test over every kind of mark says so. A word
  is one text object from its first letter to its last, its letters where
  the SVG puts them, so that a search finds "CH3" whole; a halo is drawn
  but not read twice. Bold and italic are drawn as the canvas draws them:
  in the typeface's own bold, italic or bold italic, a font of its own in
  the file, its letters as wide as the page has them; and, where it has
  none, or for a letter that lacks (a Japanese one in a Latin typeface),
  in the upright letters thickened or leaned as much as the canvas's
  (components/textBatch `BOLD`, `ITALIC_SLANT`), the thickening's corners
  round as the canvas's are. The drawing waits for those files before its
  words are placed (`seenDrawingSvgs`).
- `lib/pdf/drawnFonts.ts`: a typeface's letters in the file: a TrueType
  face cut to the letters used (`lib/chem/fontSubset`), its characters
  kept with a map back to what was written; one of PostScript outlines
  as the outlines used; what its maker allows read from the face itself
  (`mayCarry`: OS/2 `fsType`), of its bold and italic each for itself.
- `lib/pdf/write.ts`: the file - objects, streams packed, the table at its
  end (PDF 1.7, ISO 32000-1) - with no producer, author or date in it.
- `lib/picture/jpegParts.ts`: a JPEG goes in as it is, less what a camera
  wrote beside the picture (where it was taken, a small copy); one that is
  turned, or of colours a page's reader may not show alike, is drawn
  first. Other pictures go in packed, what is see-through kept. A picture
  on several slides is in the file once.
- `PartMenu.tsx` (the slide's row), `layouts/saveMenu.ts` and
  `SaveButton.tsx` (the save icon's), `lib/doc/savers` `setSlidesPdf`: the
  tab's own, asked for as the menu opens.
- Measured in the running page: 40 structures on one slide in about 0.06
  s, 20 KB; nine slides of fifty steps in about 0.09 s, 22 KB. Nine
  slides with a molecule in 3D on each, three 41 mm wide and six 81 mm:
  1.04 MB, where 300 dots an inch throughout made 0.38 MB.

### Print frames

- `store/types.ts` `Slide.paper` (`Paper`: `size`, `a4` or `letter`, and
  `landscape`): a print frame is a slide with a paper, so it is selected,
  moved, copied, pasted, saved and undone by the slides' own paths.
  `presenting/printFrames.ts`: the papers in points (A4 210 by 297 mm,
  595.28 by 841.89 pt; Letter 612 by 792 pt), a frame of a paper at the
  page's point, one round a box, and `talkOf` - the slides without the
  print frames - which the talk, its numbers and lines, its order
  (`document.ts` `orderSlide`, among the slides alone) and *Present* use.
  `document.ts` `updateSlide` keeps a print frame's size its paper's: it
  changes only with the paper.
- `presenting/columnFrame.ts`: a column's height, settled with each edit in
  the document's own `settle` (`columnsSettled`): the page's things and
  their boxes (`thingsOn`, those of what an edit leaves alone kept), what
  is in it (`thingsIn`), and how low that is drawn, laid out for the lowest
  structures alone. `MarkPlaces.slides` carries the height a column had as a
  drag of it began, so that its top edge goes where the drag puts it.
  `presenting/columnPicture.ts`: its SVG, PNG and PDF, `printPage`'s page at
  its own size.
- `components/Slides2D.tsx`: a print frame's paper name in place of a
  number, no handles, no line. `PartMenu.tsx` and `menuChoices.ts`
  `paperChoice`: its menu, and *Print frame around these*; `QuickAdd.tsx`:
  *Print frame* in *Scheme*.
- `presenting/printPage.ts`: what lies in a frame (`frameContents`, taken
  as a copy takes a selection: utils/partTaken) and the page made of it
  (`paperSvg`: an SVG the paper's size in points, its view the frame's, the
  drawing's SVG - fileActions `seenDrawingSvg`, molecules in 3D at 300 dpi
  - put where it lies, the PDFs' pages and pictures under it).
  `presenting/printFrame.ts`: *Print…*. `lib/pdf/print.ts`
  `showPageToPrinter`: the page put in the window's print document, its
  images and typefaces made ready, the dialog asked for on the paper -
  `src-tauri/src/pdf.rs` `pdf_print_window` with a `paper`, which on macOS
  gives the window's print operation a copy of the app's print info on
  that paper with no margins (the app's own left as it was); elsewhere the
  page's CSS `@page` size names it.
