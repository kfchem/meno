# How Meno looks

Meno is judged by how it looks as much as by what it does: a control not
Meno's own, a colour picked by eye, a highlight that is not the
canvas's own, each says the tool was not made with care (the maintainer,
2026-10-23). This is the standard every screen is held to. Its values are
taken from what Meno already uses; where two things differed, the one used
most is the standard and the other is listed under *Not yet*.

Every pull request that changes what is seen carries before and after
shots, and is checked against this page (*The look check*, below).

## Rules

1. **Meno's own controls only.** No `<select>`, radio or checkbox drawn by
   the browser: the shared controls in `src/ui/controls` (*Controls*,
   below). A new kind of control is added there, not drawn in place.
2. **Colours from the tokens only.** No colour written as a literal in
   the interface (`#…`, `rgb(…)`, a Tailwind default such as `gray-200` or
   `red-700`): the tokens below, in CSS by their Tailwind names, in code
   from `src/ui/theme/colors.ts`. A colour made from data (a swatch, a
   gradient's stop, a value worked out) is written by `colourCss()` from
   the same file, never by hand. A drawing's own colours - elements,
   ink, a ribbon's palette, a colour set - are the drawing's, not the
   interface's, and live with it.
3. **One highlight.** What is pointed at or picked of a structure,
   wherever it is drawn - the canvas, a PDF, a card - is shaded as the
   canvas shades it (*Highlights*).
4. **Nothing changes at a jump** (`src/ui/theme/motion.ts`): a highlight,
   a hover, a menu, a card, a move, each eased in the times and curves
   below.
5. **Room round what is shown.** Ink never touches a frame's line or its
   neighbour's ink (*Room*).
6. **Nothing on the canvas is the page's text.** The canvas and what lies
   over it - notes, chips, cards, a set's words - never show the browser's
   own text selection: they are `select-none`, and a selection that reaches
   there all the same is let go. What is selected there is Meno's own
   selection. Text fields, and the words in the column, stay selectable;
   on the canvas, only what a chemist copies - a step card's failure, its
   program's line, a run's line (`COPYABLE`, with `select-text`).
7. **On the page, WebGL draws; HTML is for what a person handles** (the
   maintainer, 2026-10-27). What sits on the page and moves with it - a
   mark, a label, a note, a frame, R/S - is drawn by WebGL, with the page,
   so it never lags a pan or fades apart from it. HTML over the page is
   kept for controls (a button, a slider, a field, a handle to drag) and
   for words a person may copy (`COPYABLE`). A thing with both draws its
   ink in WebGL and lays only its control over it in HTML, and only while
   it can be used - a measure's field while it is being edited, a tip
   while it is pointed at. The valence and "either way" boxes and R/S, in
   2D and beside a molecule in 3D, are drawn so (`MarkBoxes2D`, `Texts2D`,
   `StereoInk3D`); the rest of the page's HTML moves over in turn.
   Since 2026-11-05 (the maintainer) every object PLACED on the page is
   WebGL first - its chips, notes, frames, ports, wires and cards - and
   HTML only where WebGL truly cannot draw it or would badly harm what a
   person does with it, its pull request saying why; an opened step card
   is the one so kept. Words typed on a placed object are drawn as the
   page's text is, keys going through a field kept out of sight at the
   caret (CaptionTyping2D). What is not placed - a right-click menu, the
   hover tip, the PDF lens card, a dialog - comes and goes over the page
   and may be HTML. The look check flags a new placed object in HTML
   without its reason. What it is drawn with: WORKSPACE.md, *Drawn by
   WebGL*.

## Colours

The source is `src/App.css` (`@theme`); `src/ui/theme/colors.ts` holds
the same values for what is drawn in code (the canvas, WebGL, SVG), and a
test keeps the two the same (`src/ui/theme/colors.test.ts`).

| Token | Value | For |
|---|---|---|
| `gh-black` | rgb(31, 35, 40) | text |
| `gh-gray` | rgb(89, 99, 110) | text that says less: notes, shortcuts, a disabled item |
| `gh-line` | rgb(209, 217, 224) | every line of the interface: borders, separators |
| `gh-base` | rgb(246, 248, 250) | a row or button under the pointer; a chosen chip; a panel's ground |
| `gh-hover` | rgb(229, 231, 235) | a title-bar button under the pointer, or whose list is open (Undo; its neighbours' grey); in Undo's history, the steps a choice would go over |
| `gh-background`, `accel-white` | white | menus, cards, the page |
| `accel-base` | rgb(49, 118, 137) | Meno's own colour: what is chosen (a segment, a radio's dot, a checkbox's tick, a switch on, a slider's thumb), a primary button, a focused control's border |
| `accel-lightbase` | rgb(207, 231, 238) | a chosen card or chip's ground (a look, a format), with an `accel-base` border |
| `accel-accent` | rgb(205, 69, 96) | what asks for attention: an error, a refusal, something left open |
| `accel-lightaccent` | rgb(245, 218, 223) | an error's ground |
| `highlight` | rgb(30, 144, 255) | what is pointed at or picked (*Highlights*), only there |
| `found` | rgb(212, 167, 44) | what a search found in a text |

Not the interface's: element colours (`src/lib/chem`), a drawing's ink
(black, `MENO`'s #141414), colour sets, code colouring.

## Type

IBM Plex Sans throughout (Plex Sans JP for Japanese, Plex Mono for code),
from Meno's own files. Each face but Plex Sans JP is loaded as Meno starts
(`ui/fonts/pageFaces`), not when some text first asks for it: a page shown
before its face came would be laid out again as it came. Plex Sans JP, large
and wanted only for Japanese, is loaded when it is wanted. Sizes:

- `text-sm` (14 px): menus, cards' and dialogs' text, Settings.
- `text-xs` (12 px): controls, chips, a card's rows, toasts.
- `text-[11px]`: a note under a control, a menu's note.
- `text-[10px]`: a chip on the page at its smallest; nothing else.

Bold is the semibold (`font-semibold`), for a card's or dialog's title.
Numbers that change in place are tabular (`tabular-nums`).

## Sizes, room and corners

- **Controls** are `h-7` (28 px): a select, a segmented choice, a button,
  an input. A menu's row is `h-8` (32 px).
- **Padding**: a control `px-2` (a button `px-2.5` or `px-3`); a menu's
  row `px-3`; a card `p-3`; a dialog `p-5`; a menu `py-1`.
- **A card's insets** are the same on both sides: what is in it - a
  list, a field and its unit, the buttons at its foot - ends on one edge
  on the right, inside the card's padding, however narrow the card (a
  step's card is 208 px).
- **Corners**: `rounded-md` (6 px) for controls, menus, chips and toasts;
  `rounded-lg` (8 px) for cards and dialogs; `rounded-full` for a dot, a
  switch, a pill. Not the bare `rounded` (4 px).
- **A box on the page** (a shape the drawing holds, not the interface's):
  its corners, rounded, are a fifth of a bond round (*Box around these*,
  *Corners…* > *Rounded*), so that they scale with the drawing; never
  more than 18% of its shorter side.
- **Lines**: 1 px, `border-gh-line`; a separator `my-1 border-t
  border-gh-line`.
- **Shadows**: `shadow-lg` for what floats over the page (menus, cards,
  dialogs); `shadow-sm` for toasts and chips; what the pointer carries (a
  structure lifted from a PDF, a picture or words in flight)
  `filter: drop-shadow(var(--meno-lift))`; nothing else.
- **Over the page**: a card's ground is `bg-white/95`, so the drawing
  shows faintly beneath. Over other words - Export's, opened by the
  button of a table - it is solid `bg-white`. A card's foot that stays
  while its rows scroll (its buttons) is on solid `bg-white`, parted
  from them by `border-t border-gh-line`, so that nothing shows through
  it.

## Highlights

One look for a structure pointed at or picked, wherever it is drawn
(`src/ui/features/Workspace/components/selectionShade.ts`, the one
source of its measures):

- **Pointed at, an atom**: a filled disc of `highlight` at `ALPHA.highlight`
  (0.6), radius 0.26 of a bond, swelling in (`AtomsHoverRings2D`); **a
  bond**: a band 0.16 of a bond wide (`HoverOverlay2D`).
- **Anything else, pointed at, held or chosen: its light takes the form of
  what it lies over.** What is square - a picture, a PDF, a sheet of text,
  a slide, a table, a row, a box - is lit square. **What has no form of its
  own** - words, a compound's number in them, a charge - is lit with the
  round corners of the frame of the menu a right click opens
  (`rounded-md`: `selectionShade.ts` `CORNER`, 6 page px), at most half the
  shorter side of what is lit; drawn by `components/roundLight.ts`: a mesh
  of `ROUND` as large as what it lights, its material from `roundLight` or
  `<RoundMaterial>`. **Along a line** - an arrow, a shape's line, brackets -
  the light has the line's own corners, and its two ends are half circles
  (`components/lineLight.ts`); a closed line has none.
- **Anything else** - words, a table, a picture, a PDF, a sheet of text, a
  slide, a charge, the box a drag draws - pointed at, held or chosen: **its
  corners round by one rule** (`selectionShade.ts` `lightCorner`), the
  radius that of the frame of the menu a right click opens (`rounded-md`, 6
  page px) and at most half the shorter side of what is lit, so that a thin
  bar's - a column's edge, a bond held - ends in half circles. **Round a thing with square
  corners** - a picture, a PDF, a sheet, a slide - the light is as wide at
  a corner as along the sides: square where the thing is, its outer corner
  round about the thing's own by as much as the light is wide; the line on
  the edge itself stays as square as the thing. **Along a line** - an
  arrow, a shape's line, brackets, an orbital's edge
  (`components/lineLight.ts`) - it ends in a half circle and is round
  outside each corner, its pieces edge to edge, so that it is one shade
  all along; the line's own ends and corners, and what leaves the page,
  are as they were. Rows chosen one under another in a table of the
  column are one area, round at its outer corners (`rounded-md`).
  Running text lit - selected, found, shown - stays in lines, a little
  round (a fifth of the line) where it starts and where it ends. All of it
  is drawn one way, `components/roundLight.ts`: a mesh of `ROUND`,
  `ROUND_BAND` or `ROUND_LINE` as large as what it lights, its material
  from `roundLight` or `<RoundMaterial>`; never a plain square. To a press
  it is the square it was.
- **Moved or drawn out** - an atom or a bond dragged, a bond drawn out of
  an atom or the one a click with Option would draw: thin
  lines as wide as the drawing's own, and a small disc (radius 0.09 of a
  bond) at their ends, of the same `highlight` at the same 0.6, however many
  lines there are. Lines and discs come in and go out together, in 0.12 s
  each way, as the pointed-at atom's disc does (`components/dragLines`,
  the one place they are drawn; `components/ringTiming`). The arc of a bond
  at 120 degrees and an electron-pushing arrow that has no end yet are of
  that blue too. The trail the pointer leaves as a chain is traced holds
  nothing, and is fainter: a line one pixel of the screen wide, of
  `highlight` at 0.35, with no discs, gone with the chain
  (`components/ChainGuide2D`).
- **Where these meet** - a line over a disc, two lines at an atom - the blue
  is no darker, and while one goes out as another comes in the stronger is
  seen whole: one material for all of them, blended into each pixel once
  (`components/blueMark`, the one source of its colour, strength and depth).
- **The text caret**, wherever Meno draws one (a label being typed, words on the page, a page field, the ask field, the column): `highlight`, 2 page px wide (`CARET`, `src/ui/theme/colors.ts`, the one definition). A field the system draws (a panel's text box) takes the colour (`caret-color`); its width is the system's.
- **Selected**: a disc under each atom (radius 0.26 of a bond) and a band
  along each bond (1.1 times the disc's radius), in `SELECTION_SHADE`
  (the highlight at 0.45 of its strength, opaque, so that where discs
  and bands meet it is no darker), under the drawing. A bond selected
  without its atoms, no disc at its ends, has round ends instead: a disc
  as wide as its band at each of its atoms, so that it ends in a half
  circle and two such bonds meet round (the maintainer, 2026-12-11).
- **A whole structure pointed at** (a PDF's, or one a conversation asks
  the person about, `AskCard2D`; a compound whose number in words is
  pointed at or chosen, `NumbersLit2D`): the selection's discs and bands at
  half its strength; picked and pointed at, 1.3 times.
- **What a step's question is about** (`askedLit`, in the drawing on its card,
  `QuestionCard2D`): the atoms' ground in `SELECTION_SHADE`, as a selected
  atom's, so that the letters over it are read: the drawing's ink stands out
  from it 15.5 to 1, and letters of a colour of their own that would not by
  4.5 to 1 (WCAG 2, 1.4.3) are in ink there.
- **Text**: `highlight` at 0.3 behind the letters - a compound's numbers in
  words, while the compound is chosen, too; found, `found` at 0.3 (0.6 for
  the one shown).
- **3D**: an outline blended from white towards `highlight`
  (`Molecule3DView`).
- **What a conversation changed in place**, its changes waiting to be kept:
  the selection's discs and bands, under the selection's own
  (`ConversationLit2D`), till *Keep* or *Discard*; words it wrote, the
  selection's shade behind them; a reaction arrow it changed, the light of
  a selected one; an arrow between atoms or an electron arrow, the light
  round its line it has under the pointer, without its handles; a
  molecule in 3D it put or changed, the selected one's broad outline
  under it, the molecule itself at full strength - each eased in and out.
  Only what it deleted is drawn faint (`ConversationGone2D`).

Never a rectangle, a ring or a colour of its own round a structure.

## Motion

From `src/ui/theme/motion.ts` (`--ease-meno`, `--ease-meno-leave` in CSS):

- **Times**: `DURATION.quick` 120 ms (a colour, a highlight, a hover),
  `base` 160 ms (something coming into view or going: a menu, a card, a
  mark), `move` 220 ms (the drawing or the view going somewhere).
- **A frame counts by one rule** (`frameStep`): one that came in time, up
  to 1/20 s after the last, as long as it was, so that an ease lasts as
  long on a slow machine; one after a longer wait the less, down to a
  single frame's worth, so that the first frame after the page stood still
  shows an ease at its start. No place cuts a frame's time by itself but
  those `src/ui/theme/frameStep.test.ts` names, each with its reason.
- **What is put on the page comes into view**: a structure in 2D put down
  grows from its middle over `move` on an eased-out curve
  (`utils/appear`), as a molecule in 3D grows from its centre; every way
  of putting one down does the same (docs/WORKSPACE.md, *Putting things
  down*), and so does what a workflow's step makes, a set opened on the
  page and a PDF's compounds. A whole structure taken off the page leaves
  the same way in reverse: it shrinks to its own middle over `move`,
  eased in, bonds, letters and the selection's shade together, at one size
  and one strength
  (`utils/appear` `leaveLevel`, `strengthAt`: the square root of its size,
  coming in and going out alike). Both are counted by the
  frames drawn of them, from the first: that frame shows it where it
  starts, each frame after a step on, and every layer of it at one size
  and one strength: its rings' circles and colours, what lights it, and
  what stands by it, its turn handle, its 3D button and its port, with
  its bonds and letters; the brackets round it, with the charge or the
  word at their corner; and the number under one that a step numbered
  is as strong as it. Nothing of a structure, or by it, has a time of
  its own.
- **A mark comes, goes and changes by itself by one rule**
  (`utils/markPresence`, `components/markPresence`): a reaction arrow, a
  "+", a shape, an electron-pushing arrow, an arrow between atoms and an
  orbital put down come from nothing to their strength over `base`, at
  their size and in their place, eased out (`easeOut`); taken off, they go
  evenly in as long, the same share in every frame, as words do, their
  light and shade with them: the way they came backwards, the last frame
  took more than a quarter of them. One changed where it lies - an arrow's
  kind, its dashes, its weight, its place where no hand is on it - goes
  over there: what it was goes as what it is comes, the two together never
  fainter than either. One given another colour alone - an arrow, a shape's
  line, a cycle, an orbital, writing - is the one mark all the while, its
  colour going over evenly in `quick` as a bond's does; a fill or a line it
  is given, or that is taken from it, comes or goes in its own colour in as
  long (`utils/markPresence`, `Paint`). Words
  given another typeface do so once their new letters are drawn.
  Undo and redo do the same, and a change in the middle of another goes on
  from what is drawn. One on a structure stays on its atoms, wherever they
  go meanwhile. The document is changed at once, and nothing of what is
  going takes the pointer. What comes or goes with a structure is as
  strong as that instead; what a hand holds is as the hand has it, and one
  drawn out is put down as strong as it was seen. There at once are the
  marks of a file opened, of a page or a tab first shown, of a talk, and of
  every drawing of the page made for a picture, a print or a slide.
- **Slides, catalytic cycles and writing by hand** put down, taken off,
  undone and done again go by that rule too: a slide's outline, its number
  and the lines to it as strong as each other in every frame, a stroke by
  itself, the others of its piece staying as they are. A slide whose place
  in the talk changes has its new number come as the old one goes. A stroke
  written by hand is there as it is written, and what is rubbed out is gone
  as it is rubbed.
- **An arrow, a shape or a slide given another size, place or direction** by
  a menu, an undo or a redo goes there whole over `move`, by the same rule
  (`MarkPlace`) and the drawing's clock: an arrow's line, head and corners,
  a shape's line, fill and handles, a slide's outline, number and lines to
  the next. Another in the middle of it goes on from what is drawn; a press
  takes each where it lies. With a hand on it, it is as the hand has it.
- **A picture, a PDF, a cycle and words in a box** go by the same rule. A
  picture and a PDF put down or taken off come and go, all of one as strong
  as the rest of it; a picture decoded while it comes comes over the grey it
  began as. A picture given another size, place or turn by no hand, and a
  cycle another size, go there over `move`, a picture with its frame, drawn
  larger or smaller and never decoded again; selected, its frame and the
  handle it is turned by stand by it as it is drawn, moved whole too, and
  are pressed where they are to be. A table put down comes from the frame
  its letters are drawn in, its lines as strong as they are, and goes so. Words given another width
  by no hand, and by its undo, break into their new lines as words over an
  arrow do: each word goes from where it was drawn to its place, its light
  and shade with them (`TAU.quick`); with a hand on their edge they are
  there at once.
- **The first frame of a way is one step** (1/60 s), whatever time went by
  with nothing drawn before it: the frame's own time, of a page that stood
  still, took words and a table's lines over half their way in one frame.
  So is that of a page drawing on whose next frame came late for the change
  itself (`frameStep`'s `begins`): every light and shade of a selection,
  each by its own way, in or out.
- **The lights and shades of a selection have one way**
  (`components/ringTiming` `levelStep`): what lies behind a structure's
  atoms and bonds, words, an arrow, a shape, a picture, strokes, a cycle, an
  orbital, the light round a molecule in 3D, and the handles of each. A level
  at rest that has another place to go to begins its way in the frame that is
  drawn next, one step on; one going already keeps its pace, on a slow
  machine too, and is never held back while what it goes to moves on. It
  comes quick (`TAU.quick`) and goes evenly over `quick`, as the pointer's
  own blue does, so that no part of a selection is further than another. No
  part of the page follows such a strength by itself
  (`components/lightsSetOut.test.tsx`).
- **A label made bold, or regular again**, by the menu, Undo or Redo, grows
  into it where it stands, over `move`: its strokes by as much in every
  frame, each letter as wide and as tall on the way as between the two, and
  none fainter (`components/textBatch` `weigh`, `weighedAt`: the regular
  letters made thicker, the bold ones thinner, one of them whole all the
  while). A charge's sign is the one sign, its strokes growing with it, and
  the bonds' ends go back from it meanwhile. Turned round on the way, it goes
  back from where it is.
- **Words changed by no hand go over letter by letter** (`components/wordsAnew`,
  by the rule words of a talk do, `presenting/wordsBetween`): by an undo, a
  redo, a conversation, a menu, a compound numbered again or a structure's
  name following it - there a word that begins or ends as it did keeps those
  letters however few they are, as both name one structure; over an arrow,
  under a structure, in a table's cell or anywhere on the page. The letters
  both have, of a word written otherwise too, stand where they stand or go to
  their new place; those that go fade out as those that come fade in, each in
  its line beside the letters that stay; and another size, colour, way of
  lying or place is gone over to as that, no letter fainter for it. All of it
  in one time, `base`, by the same share in every frame, the light and shade
  behind them along with them, from the frame the new letters are set in: till
  then the words stand as they were. None goes through the line of the arrow
  it stands by: it fades there and comes where it is to be. Changed again on
  the way, they are there at once, whole, and nothing is left of the letters
  before; so for as long as such changes come one on another, so that each
  step can be read while an undo is held down. Words taken off on the way go
  as strong as they are. Words written by hand are there as they are typed;
  more than 150 words, in a table in all its cells, and those a hand sizes,
  at once: they are counted before anything of the way is worked out.
- **A chip under a stack or a molecule** (`pageGl/PagePlaced`), its box, its
  words and its icons together, comes evenly over `base` and goes so, by a
  menu, Undo and Redo, still drawn where it was as it goes; there at once
  with a file opened, however long its molecules take to be drawn, or a tab
  chosen; and one on its way goes with its page. As a stack goes over to its next the
  chip is the same one, and what only counts on it, *3 / 60*, is written at
  once.
- **What does not change is not drawn again.** Where a page may hold
  hundreds of a kind (pictures, PDFs, cycles), each hears of its own way by
  itself (`components/markPresence` `useMarksApart`, `useMarkWay`): one that
  goes asks nothing of the others.
- **Springs**: `SPRING_POP` for a button on the page coming into view: it
  swells a little past its size once and settles (the selection's 3D
  button); going, it shrinks eased, with no swell.
- **Curves**: `EASE` for what comes in or moves; `EASE_LEAVE` for what
  goes out of view; `EASE_SLIDE` for a panel sliding beside the canvas.
- **A label that changes is never blank**: its letters are those of the
  drawing in every frame. Letters set once - in any label, at any size - are
  at hand from then on (`components/setLetters`), so a label that becomes
  another is drawn so in the frame its bonds are, and what stays the same in
  it, the N of an NH become N, neither goes nor fades. The letters of the
  usual labels are set ahead, a few at a time while the page is idle
  (`components/lettersAhead`). **The drawing never waits for letters**: where
  one was never set before, which takes a frame or two, the bonds are the new
  ones at once, and what was drawn of the label stays as it was, where it
  was, till its new letters are set (`components/textBatch`). So too for
  words on the page, another typeface and another size.
- **A conversation's words come and go on its card** (`pageGl/cardWords`):
  what is said comes in over `base` - a bubble with its words, a reply's
  lines, a step's row, the changes' chips - and a card cleared fades where it
  stood, over `base` with `EASE_LEAVE`; one deleted goes whole, with its
  frame. A bubble never stands empty: where its letters were never set, both
  wait for them, a frame or two, and what they take the place of stands till
  then. **Of a reply that comes in pieces, what is there stays still**: a line
  that grows keeps its letters as they are drawn, the new ones coming after
  them, and in a full card, which goes up as it grows, what stands at its foot
  does not move. What has to make room goes there with the card's own scroll:
  the same share in every frame by what is said or taken back, on `EASE` by a
  hand - the wheel, a key, the frame sized.
  All of it goes by the frames drawn, one change in the middle of another on
  from what is drawn. There at once is what a file opened or a tab chosen
  shows.
- **A step's card that says something else** (`pageGl/cardWay`), as it is
  wired, set, run, failed or undone: its new words come as the last ones go,
  its state's icon, its log's line and its bar with them, and its height and
  what stands under a longer setting go along, all evenly over `base`, also
  of what a step asks under its card. A line that stays the same stays as it
  is. What only counts on, a run's seconds or how many of its jobs have
  ended, is written at once, as on the opened card.
- **A drawing style chosen** goes over in `move` as one movement: the
  bonds, the labels and the words, and with them every gap and arrow, by
  one ratio about the middle of the view (`styleEase`; docs/WORKSPACE.md,
  *Drawing style*).
- **A structure drawn otherwise where it stands** goes over from what is
  drawn to what the document has, in `move`, from the frame of the input, by
  place and shape: ink is ink in every frame, never a grey
  (`utils/bondShapes`). What is solid - a line, a wedge, a bold bond - parts
  into the strokes of a hashed or a dashed bond at the gaps, which open from
  nothing, while each stroke draws in, or grows across, to what it is at
  rest. A wave grows out of the straight line, from no height, and a dative
  bond's head out of the line's end. Two kinds with nothing in common, a wave
  and hashes, a wedge and the same turned round, go by the plain line, half
  way and without a stop. A double bond stays two lines: changing sides, or
  between its middle and one side, both go beside one another by the same
  step. Moving to the next bond, its second line slides over there, turning;
  all of a ring's at once, the same way round. A line more comes from the
  nearest of its bond, a line less closes onto it. A ring's circle grows from
  its middle as the double bonds close. All of it back again the same way.
  A repeat unit's brackets come and go where they stand, all their lines as
  strong as each other, evenly over `quick`, as the count at them does.
  Only a ring's fill and a highlight come and go by their strength too - they
  are light on the paper, with no line of their own to grow from - and, of
  what atoms come with or go with (below), letters and a bond that no other
  stands beside; a colour goes over from the old to the new (`quick`, as a
  control's colours do). It begins one frame's step on, drawn so by the
  change itself: the frame that shows it draws nothing of it again, so that
  no drawing comes later for it. A second
  change on the way goes on from what is drawn then; Undo and Redo go as
  the change did. The document is changed at once, and it is the document's
  drawing that a click finds (`endOf`). A label that is another goes over
  letter by letter, its symbol staying, and is the new one at once where its
  symbol is another. What is written at a bracket - a repeat unit's count, ht -
  has no symbol on an atom: 12 is 15 by its last letter alone, the 1 staying,
  and one written by hand is there as it was written (`utils/labelRuns`,
  `lettersApart`). The bonds keep the room for the new letters from the
  first frame on: no line ever runs through letters. Nor through letters that
  go, faint as they are: where a bond is to run through them - a mass number
  undone, a bond put on NH2 - they go first, by the same share in every
  frame and sooner than others (`YIELDS`), the bond as far as they reach
  not drawn till then, and then it closes up to its atom, before the way of
  the rest is over. While an atom is dragged, the
  second line of a double bond that changes sides goes across in `quick`, on
  the bond as the drag has it: the atom under the pointer is never late
  (`utils/sideOver`). A file opened, a tab chosen, a page not yet
  seen and what the pointer leads are simply there (`utils/layoutOnWay`).
- **Atoms that come to a structure, or go from it**, do so the same way: a
  new bond grows out of the atom it is on, from no length, with all that
  hangs on it - a group, or a ring on one atom, out of that atom - and the
  letters of a new atom come with it, faint first; what is deleted draws
  back into what is left, each bond into the atom of it that stays - gone
  as it gets there, where that has letters: no dot is left beside them -,
  and a part cut off stays where it is. The highlight on a bond deleted
  under the pointer goes with it, and the shade under atoms deleted together
  goes with each of them, as far and as fast. A ring fused on a bond opens evenly out of
  that bond: it is the same ring in every frame, only flatter, its circle
  growing with it and its fill coming. A bridge, or the rest of a ring, whose two ends no
  bond is between, opens so out of the line between them, and as that shows
  no bond, in strength too. What stood does not move. The bond that
  closes a ring between two atoms that stay, and a bond between two that
  stay, come and go in strength. The symbol of the atom it is on stays
  as it is, whole in every frame, and what goes or comes of its other
  letters - the 2 of NH2, the H of OH, one that goes from beside the N to
  under it - fades where it stands in `quick` (`utils/labelRuns`), and so
  does a sign by them or by a bare corner, a charge's or a radical's dots;
  the mark of a wrong valence comes and goes in `quick` too, evenly; a bond
  is drawn no nearer than beside the letters there are at the end. Undone,
  deleted or grown on in the middle, it goes on from what is drawn. The
  first bond on an empty page comes into view as a structure put down does.
  A bond led out by the pointer grows as a chain's do when it is begun, and
  its end is never behind the pointer (`utils/chainGrow` `ledShare`); let
  go, it goes on from where it is drawn.
- **What is chosen goes over evenly, everywhere**, and what is pointed at or
  pressed answers quick: a segment, a radio's dot, a switch, a box ticked, a
  row of a list, a colour's ring on `EASE_LEAVE`, by one rule of `App.css` for
  whatever says to a reader that it is chosen (`aria-checked`, `aria-pressed`,
  `aria-selected`; `data-chosen` where nothing is said of it).
- **A larger card chosen of several, and the page's tab chosen**, go over
  evenly and whole in the time of a control's colours, on `EASE_LEAVE`: a
  card's border, its ring and its ground (`controls/cardLook`), a tab's
  ground, border, words and corners. What is under the pointer, not chosen,
  takes its ground quick. The names that say which style in 3D is set go
  over with its card, each over the last one (`controls/PageOver`).
- In CSS: `duration-150 ease-meno` for a control's colours (the base
  layer does this for every button), `meno-fade-in` and `meno-fade-out`
  for what comes and goes. What fades in - `meno-fade-in`, `FADE`, and
  `RISE` and `DROP` by their strength - comes evenly over `base`, as marks on
  the page do (`evenly`); its rise, or a card's drop from above at the top of
  the canvas, and any height, keeps Meno's curve. A fade takes its time and
  its curve from there, and writes neither itself. A card answered goes the
  same way as another, no click, key or focus its own meanwhile
  (`theme/leaving`). The label of
  an atom that stood bare, its element or mass number set, undone or done
  again, comes so too. Of one just written, what was typed stands as it was
  written, neither moving nor paler for a frame, and what nobody typed of
  it - the hydrogens Meno adds, a charge the atom had - comes evenly over
  `base` (`utils/labelRuns` `lettersAdded`): N typed and kept is N in every
  frame, its H2 coming beside it; NH2 typed is there whole. An
  electron-pushing arrow taken off has its light and handles go with it.
- **A molecule in 3D holds still as it is changed** (`utils/heldStill`): it
  is drawn and turned about the middle of its atoms, and an atom more or
  fewer moves that middle. In the frame of the change everything drawn of it
  is told about the new middle, so that no atom that stays moves by a pixel,
  in any frame, and its labels, numbers, measured distances, shade and chip
  go with it - in a superposition, every structure's
  (`utils/superposedGlide`). An atom that comes grows out of the atom it
  hangs on over `base`, one that goes shrinks back into it, a group whole;
  where it hangs on none, or on two as near, it does so where it is. A bond
  that comes or goes thickens or thins with them, and the sticks of a bond of
  another order part or close as the other look is gone over to. Undo and
  Redo do the same, and a change in the middle of one goes on from what is
  drawn. A molecule fewer than half of whose atoms were there before - a file
  opened, a page shown - is simply there.
- **A style in 3D chosen is gone over to, one drawn along a slider follows
  the hand** (`utils/styleWay`, `Molecule3DView`): chosen on a card or in a
  menu, typed, or undone, its balls, its sticks, their finish, colours and
  lines go there together from what is drawn, in the time the other look
  takes, every molecule of the page at once and each by itself; none is made
  anew on the way. While a button of the pointer is held they are in every
  frame what the hand has set. The page's light goes over beside them
  (`style3d` `useEasedStyle3D`). In a very large drawing both are there at once.
- **A surface on a molecule changes its shape into the next one**
  (`utils/surfaceShape`, `utils/surfaceWay`): it does not fade. Over `move`,
  as evenly out of the start as into the end (`EASE_LEAVE`), each frame is
  itself a surface: for another value, the grid's own at a value between; for
  another grid, the one where the two grids' values, mixed, come to it, so
  that lobes grow, shrink, join and part, and one that turns into its
  negative goes through nothing. One first shown grows from a small one round
  the places of greatest value, and one hidden draws back into them, from the
  next frame on. Colours, and how far it is seen through, go over on the
  shape. The one drawn stays till the first step of the way is worked out;
  another asked for on the way sets off from what is seen, on the move as it
  is (`easeOut`), so that a key held down on the slider is followed. Under a
  hand that drags the slider the surface follows the hand, with no ease behind it. No
  frame waits for its shader: that is made ready as the page starts
  (`WarmShaders3D`), and a surface that comes before it is there waits
  undrawn. In a talk, a picture and a print it is there whole; and so it is
  where the system is asked for less motion.
- **A tab chosen** fades in over the one left, which stays under it till
  then (`ui/views/Deck`) - Settings, closed, too.
- **A tab of the column**, chosen, or come to as the shown one is closed
  (`components/columnOver`): what it shows is there from the first frame, to
  be read, scrolled and clicked, and what was shown lies over it and goes in
  `quick`, by the same share in every frame, taking no click and no key. It
  is one rule whatever draws the two, the canvas a text or a PDF, the page's
  HTML a table, a conversation or the slides' steps: each has a share of what
  is seen, and all are stepped by the frames the canvas draws. Of what the
  canvas drew one picture is kept meanwhile, never more. Another tab pressed
  on the way: on from what is seen to that one, none between waited for. The
  first the column opens with is simply there, and the last one closed goes
  with the column. The page put away on the way, it is over.
- **Fit asked for by hand** (its key, the menu) is always gone to, eased
  over `move`, the first of a page too; what is opened is simply there,
  shown whole (`components/FitToContent2D`).
- **A list of results opened under a molecule** asks the view for the room it
  needs, and the view makes way as it does for a panel beside the canvas:
  over `move` on `EASE_SLIDE` (`components/viewGoal` `evenly`).
- **A panel's page chosen** - a section of Settings, Drawing or 3D in
  Styles - goes over the one left in `quick`, both evenly
  (`EASE_LEAVE`), the one left under it till it is there and the panel's
  height with them (`controls/PageOver`). A 3D style's picture drawn
  after its card is there fades in the same way.
- **What goes, goes as it came**: Quick Add's groups open and shut in
  `base`, evenly both ways, so that it stays as high as it is as one
  takes another's place; an icon's name fades out where it stood; a
  tab of the column gives its room up as it fades. A list of a
  molecule's results closed, or another opened in its place, fades where it
  hung; and a tab of the page closed gives up all of its room, those after
  it closing up at one pace. Going, none of them
  takes a click or a key, nor is read out.
- **A row, a form or a button that comes or goes** makes its room eased,
  what lies by it going along: a row or a form of a card or a panel
  opens and shuts as a menu's choices do (`MenuChoice` `RowEasing`), an
  Export kind's own rows go over the last kind's, *Reset all* takes its
  room from the field beside it. A drawing style's preview goes over to a
  style chosen or gone back to, and follows a slider as it goes.
- **A table sorted by a column** has its new order at once, and its rows
  slide there from where they stood, over `move` with `EASE_SLIDE`: those in
  view and those coming into it, none further than the view is high, however
  long the table (`workflow/rowsGo`). Sorted again on the way, they go on
  from where they stand; a press takes the row under the pointer. Where the
  system asks for less motion they are there at once.
- A highlight's strength is eased, not switched: on in `quick` with
  `EASE`, off in `quick` with `EASE_LEAVE`.
- **The pointer's own blue goes out evenly from where it is**
  (`components/ringTiming` `lightStep`): the ring behind an atom, the band
  behind a bond, the lines and dots of a drag, an arrow being drawn and a
  stroke's start come quick, for they answer the hand, and go out over
  `quick` by the same share of the strength they have in each frame, however
  little of it had come. Evenly, not on `EASE_LEAVE`: of all the light of a
  ring or a band no frame then takes more than about a fifth, where the curve
  takes up to a third. A pointer drawn across a structure leaves no
  flicker; back on a light still going, it comes up again from where it is.
- **What comes by a fade of its own comes evenly** (`evenly`), over `base`:
  an atom's number, R and S, E and Z, a word by a bond or a bracket, a card
  or a frame drawn on the page - the same share in each frame, seen in the
  first, no half of it there at once. **Handles, grips and bars come and go
  with the light they belong to**, as strong as it (`utils/gripSets`:
  selected more, only the new ones come), and going take no press. A mark
  that changes in its place lies over what it was till that has gone, or its
  first faint frame would take that one's ink; an arrow bent by an undo goes
  from the shape it had to the new one (`utils/arrowGlide`).
- **What waits for its letters fades in from the frame they are there**, and
  none of its fade is spent before: E and Z, R and S, an atom's number, what
  is said by a bond, a bracket or a structure, shown the first time or put
  back. Each is known by what it is said of, not by its place in the list
  (`utils/textNames`): one that stays, moves or becomes another number has no
  new fade, and with a structure coming into view they are as strong as it.
  **The light and the shade behind words are as strong as the words**, coming
  and going (`Captions2D` `LitAndShaded`), while their typeface is still
  being read too. **The light round words being written** goes out evenly
  over `quick` as they are kept or let go, as the pointer's lights do
  (`CaptionTyping2D` `WordsLight`): it stays till it is out where the words
  written are gone, their caption's own drawn in their place in one frame.
  Written on or opened again meanwhile, they have it from where it is.
- **What moves for as long as it lasts** (a running step's turning icon,
  its wire's moving dashes) moves only while the page is seen, and goes
  on where it stood when seen again; where the system asks for less
  motion it stands still, in a mark that still says what it is
  (`pageGl/runningTick`).

## Room

- **A structure shown in a frame** (a workflow's set, a card): its ink -
  its bonds and its labels' letters, not only its atoms' centres - keeps
  at least half a bond (24 px at 48 px a bond) from the frame's line, and
  at least half a bond from the next structure's ink. A frame's name row
  is 36 px. A mark beside the ink - the sign of a structure read from a
  figure - keeps a quarter of a bond from the line, clear of a port on it.
- **Text in a control** keeps its padding; a label never touches a
  control's edge.
- Agreed with the workspace's placement (#595): the values live in
  `workflow/look.ts`, and a structure's box includes its labels.

## Controls

`src/ui/controls` (Meno's own, matching its menus):

- **Select**: a button `h-7 rounded-md border border-gh-line bg-white
  px-2 text-xs` with a chevron in `gh-gray`, opening a menu as the
  canvas's menus are drawn (`rounded-md border border-gh-line bg-white
  py-1 shadow-lg`, rows `h-8 px-3`, `hover:bg-gh-base`, the chosen one
  ticked), by keyboard as well as pointer. The menu shows nine rows whole
  at most, so a list of nine is never cut by its own padding. A longer
  one shows half the tenth, so that it can be seen to go on (`LIST_ROWS`).
- **Choice in a menu** (one of several, in a right-click menu; the
  maintainer: every such choice is one row easing open in place, never a
  ticked list or a row of buttons): one row `h-8 px-3`, its name at the
  left and the choice it has at the right in `text-xs text-gh-gray`, with
  a chevron that turns over as it opens. Pressed, the choices ease open
  under it in place (height and opacity, 0.18 s, the menus' ease), each
  `h-8 pl-6`, the one it has in `text-accel-base`, no tick; a pick eases
  it shut. One open at a time in a menu (`MenuChoice`).
- **Segmented choice** (few short choices, all shown): `rounded-md border
  border-gh-line`, segments `h-7 px-2.5 text-xs` parted by `border-l
  border-gh-line`, the chosen one `bg-accel-base text-white`, the others
  `bg-white hover:bg-gh-base`.
- **Choice of cards** (a look, a format, each a picture or a word with a
  note): the chosen one `border-accel-base bg-accel-lightbase`.
  A style, a style in 3D or a set of colours, a larger card, has
  a ring round that border as well (`controls/cardLook`).
- **Radio**: a 14 px circle, `gh-line`, the chosen one's dot
  `accel-base`.
- **Checkbox**: a 14 px square, its corners 2.5 px round, `gh-line`,
  ticked on `accel-base`.
- A small round or square mark (a radio's ring and dot, a checkbox's box)
  is drawn as an SVG shape, not a bordered box with rounded corners: a box
  14 px across is 17.5 device pixels at 125%, and its width and height
  round apart, a circle seen as a stadium.
- **Switch** (a setting turned on or off at once): a pill `h-6 w-11
  rounded-full`, `bg-gh-line` off, `accel-base` on, its white knob
  sliding; `accel-accent` on only where being on refuses something
  (working offline).
- **Number field**: a text field `h-7 rounded-md border border-gh-line
  bg-white px-2 text-right tabular-nums`, no browser steppers (up and down
  step it). It holds whatever is typed until Enter or leaving it, so a
  digit can be taken out and another typed; a number it does not take
  goes back to the last good one, fading in, the border a moment
  `accel-accent`. As long as a number's field has that border, here or
  where another is typed (a size, a first number, corners), what it takes
  stands under it in one short line - *A whole number from 1 to 100* - and
  goes with it (`ui/controls/Takes`); no word of why. So too the fields of
  their own (`ui/controls/refused`): a number of a drawing style and a
  colour's hex (*A colour as #1e90ff*), red, green and blue, which the page
  follows as they are typed and which go back to what they were before; the page to go to and a
  measurement's value, which stay open. A style's name says so under its
  field for as long as it cannot be kept: *A style needs a name.*, *Another
  style has this name.*

Each is reachable by keyboard and shows focus with an `accel-base` border.

## Icons

- **Read without their names** (the maintainer, 2026-10-28). Every icon
  says what it does without a word under it. Where none would, a menu item
  is words alone ("Reset orientation"), or the icon is the letters
  themselves, as a chemist writes them ("3D", "R/S"). "3D" is drawn in
  lines, as Meno's own icons are (*Drawn as Quick Add's are*, below), not
  set in type: the menu and the selection's 3D button draw the same paths
  (`make3dIcon`).
- **Each its own.** No two actions share an icon: Energy window and Check
  structures, Populations and Descriptors, As conformers and Enumerate each
  have their own; sparkles are Generate's alone, a funnel is Filter's.
- **Drawn as Quick Add's are**, where the thing itself has no icon in
  Heroicons' outline set: a 20-unit square, lines 1.8 wide (as heavy as a
  Heroicon at 2.1 on its 24), ends and corners round; solid where a solid
  reads better at 20 px (the balls of a ball-and-stick, a space-filling
  model). `menuIcons.tsx`, `workflow/icons.tsx`.
- **What a stock picture already means elsewhere is not borrowed**: no
  sparkles for Clean-up (a broom), no cube for 3D, no refresh arrows for an
  orientation, no Wi-Fi bars for frequencies (a spring), no bolt for an
  energy, no cloud for NCI's surfaces in place of the thing itself.
- **Fine edges wherever the window draws them.** Some windows draw the
  paths of small vector icons with only a few steps of grey along their
  edges, though they draw text finely; Meno tries this once as it starts
  (a zigzag drawn on two canvases kept out of the page) and, where it is
  so, shows each small icon of its own controls through a picture of
  itself drawn finely: the icon keeps its place, its box, its colour and
  everything it does, its ink seen through the picture. An icon is shown
  so only where the picture can be exactly it: no larger than 48 px, on
  whole pixels of the screen, painted in one opaque colour (its own), with
  no text, image, gradient, clip, filter or animation in it, and no line
  thinner than a little more than a pixel of the screen (a hairline drawn
  finely spreads over two pixels and reads lighter); any other is
  left as it is, and a place can keep one as it is with `data-live`. As an
  icon changes its picture comes off at once and the new one goes on when
  made; one seen before goes on at once. Where the window draws paths
  finely, nothing of this runs. The pages' own drawings are not concerned.
  `src/ui/iconPictures.ts`.
- **A file Meno opens** shows Meno's sheet, its folded corner and mark,
  with the format's short name on a dark band (`src-tauri/icons/formats`).

## The look check

Every pull request that changes what is seen carries before and after
shots of what changed (as the GUI harness takes them: the window only).
They are checked against this page by the look owner, who answers *LOOK
OK* or says what to change and why, rule by rule. A lint rule
(`eslint.config.js`, from `src/ui/theme/lookRules.json`) catches what can
be caught by reading the code: a native select, radio or checkbox outside
`src/ui/controls`, and a colour written out - a literal that is only a
colour, one in a CSS place (after `:`, `(`, `,` or `[`), `rgb(…)`,
`hsl(…)`, or Tailwind's default palette - outside `src/ui/theme`; and a
switch drawn in place (`role="switch"`) outside `src/ui/controls`; and a
native number field (`type="number"`) outside it.

## Not yet

Known departures, to be brought in line. `src/ui/theme/lookRules.json`
names each file that has one, with how many places, and
`lookRules.test.ts` holds each to its count as a ceiling: a new place in
a listed file fails as surely as one in a new file. A file with fewer
places than its count passes, and the test says to lower the count, so
that it comes down on purpose (a file at none leaves the list). When the look
rules were set (2026-10-23):

- **Native controls**: none since the shared controls replaced the 16
  there were; the list stays, empty, so that one cannot come back.
- **Colours written out**: 155, in 69 files. Many are a drawing's own
  ink (black and white on the 2D canvas), a ribbon's or code's palette, or
  a colour set's swatches, to be moved beside the drawing's colours; the
  rest repeat a token (gh-line, gh-base, gh-gray, accel-base written out)
  or are Tailwind's default greys and reds (`hover:bg-gray-100`,
  `text-red-700`) in place of `gh-base` and `accel-accent`.
- CSS transitions at 150 ms where `DURATION.quick` is 120 ms.
- The bare `rounded` where `rounded-md` is meant.
