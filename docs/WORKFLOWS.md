# Workflows on the page

A specification of stage 6 (WORKSPACE.md, *Stages*): calculations built as
workflows and run, on the page itself. Written on 2026-10-08 at the
maintainer's request - *a detailed UI specification before anything is
built* - and revised the same day with their answers. All seven steps of
*In order* are built, with what review changed since (*As built*,
below). Judge it against [PURPOSE.md](PURPOSE.md): a procedure that
combines several methods, expressed in a form the chemist can read,
rearrange and run again, with its results beside the molecule it is about.

A rebuild of its foundation is agreed in
[WORKFLOWS-FOUNDATION.md](WORKFLOWS-FOUNDATION.md) (2026-10-17), for the whole
range from computational chemistry to cheminformatics: values and their
types, entries with properties, collections at any size, and simple nodes of
one role each - Meno's own and the program plugins' -
wired into anything from a conformer ensemble's NMR to a ConfoTS-like search
for transition states. It is built in the PRs it lists, in order; until
each is merged, this file describes what is built.

## Decided by the maintainer (2026-10-08)

1. **The workspace is the node editor.** There is no editor of its own: a
   molecule drawn on the page, gathered into a set, is a workflow's input, and a
   calculation is a step added from Quick Add. *This is central to Meno's
   design from here on; it is specified in detail before it is built.*
2. **Meno is first a structure editor that is plain to use**; what more
   it does is reached as the chemist goes further. So Quick Add has **one
   button** for calculations, which opens to them; the drawing's four
   stay as they are.
3. **Meno defines the kinds of step; plugins fill them.** Plugins are to
   be fetched over the internet and made by anyone, and Meno cannot know
   all a plugin does. Only **plugins added** are shown: a step no plugin
   added fills is not offered.
4. **A set of conformers goes through a workflow as any set does**: a
   set of entries, each a structure, worked through step after step.
   (ACCeL, the maintainer's own library, was named only as an example
   that conformer sets can flow so; Meno takes nothing else from it - see
   15.) **A set is a conformer set only where the flow shows that it is
   one**; made by the chemist, it is a compound set (*Compound sets and
   conformer sets*, below).
5. **A set holds its members, in order**: what lies inside its frame as
   it is made; a structure moved into it joins it, one moved out leaves
   it; the frame is never smaller than its members' room.
6. **xTB first.** Programs installed separately - ORCA, Gaussian and
   others - are to be run later, through the same kinds of step.
7. **This computer only**, for now. A cluster or a remote machine comes
   later, in a stage of its own; nothing here shuts it out.
8. **A calculation running when Meno closes goes on.** Opened again, the
   workspace picks it up.
9. **The proposals are kept** for: making an input from the selection's
   port; results in a set to the right of their step; menus, not keys, to run;
   2D made 3D by a step of its own; jobs' files in Meno's data folder.
10. **The Workflow Builder tab goes, and ReactFlow with it.** The
    workspace's editor is built anew: neither the tab nor ReactFlow's
    code is looked at (*Licences*).
11. **A step on many entries runs a job for each**, by default; a plugin
    may say that its program takes them all in one job (*Several at
    once*).
12. **Meno does the simple steps itself, and no plugin does them** (the
    plugin boundary, 2026-10-31): which are the same, which kept, how
    many and how weighted are Meno's own judgements, and a plugin runs
    its program and converts what it wrote (*Who does a step*).
13. **A conformer set is converted to only on purpose**: what the chemist
    gathers into a set is a compound set; a step of its own, *As
    conformers*, makes it a conformer set, on the page for the flow to
    show.
14. **Meno's own words, and its own design** (the maintainer, 2026-10-08):
    what holds a workflow's entries is called a **set**, and the
    implementation and the interface are Meno's own.
15. **The figures here are conceptual** (the maintainer, 2026-10-08): they
    show what is where, not how it looks. The look follows Meno's own
    design (*How it looks*); the figures' colours, transparency, line
    widths and icons are not to be taken from them.
16. **A step is a plugin's, and the kind of calculation is in it** (the
    maintainer, 2026-10-08): at the top is the plugin - xTB - and under it
    the kinds of calculation that software does. Quick Add's
    *Calculations* lists the plugins added, each with its kinds; a step's
    card is titled with its plugin, its calculation chosen in it among
    those the plugin does. Meno stands among them, for the steps it does
    itself. This replaces choosing who does a kind in Settings.
17. **Settings holds the defaults; a step customises them** (the
    maintainer, 2026-10-08): Settings, *Calculations*, sets each kind's
    default options, by plugin; a step starts with them, and its options
    changed are its own - never written back as the defaults. A step that
    holds no value of its own for an option - one put down otherwise than
    on the canvas, a template's, a file's - takes Settings' for its kind
    as it stands, else the option's own default: on its card, when it is
    judged ready, and when it runs (`stepOptions`, workflow/doers). A
    change in Settings changes what such a step would run with, so its
    card then says it has changed since its run.
18. **No single 3D structure is made in a workflow** (the maintainer,
    2026-10-10): one geometry made of a drawing is one of its
    conformations taken at random, which a calculation on it cannot
    answer for. A workflow makes 3D structures by a conformer search -
    *Conformers*, from the drawing - and a step of its own, *Choose one*,
    takes one of each compound on purpose: its lowest in energy, or one by
    its number, saying what the energies it ranked by are. The *3D
    structure* step is gone.
19. **The look, after review** (the maintainer, 2026-10-10): a set's name
    and count inside its frame, along its top; a step's card without its
    rule, what it does said whole, on two lines where it needs them; a set
    as large as what is drawn in it - labels and molecules as they reach;
    no list of entries in a set - a molecule's frames chip says each
    conformer's energy and population; chips on the page grow and shrink
    with it, as cards and sets do, their words too, at every zoom
    (*How it looks*). The ports stay where they were: a step's level with
    its first lines, a set's half-way down its edge.

No question is left open. All seven steps of *In order* are built (*As
built*).

## Words

- **Workflow** - what is wired together on one page: sets and the steps
  between them.
- **Set** - a frame on the page, and its members, in order. An *input* set
  is made by the chemist round what is there; a *result* set is made by
  a step, round what it gave.
- **Entry** - one structure in a set: a drawing, or a molecule in 3D,
  with what has been found of it (its energy, its population...).
- **Compound set** - a set whose entries are each a compound of its own:
  what a set the chemist makes holds.
- **Conformer set** - a set whose entries are conformers, grouped by the
  compound each is of (*a*, *b*...): what the flow makes, and only it.
- **Step** - one kind of calculation done to a set's entries, of a kind
  Meno defines (*Kinds of step*), filled by a plugin or by Meno.
- **Input** - where a step takes a set: a port on its card's left edge,
  one for each input its kind declares, named where there is more than
  one (*start*, *end*).
- **Exit** - what a step gives: a result set of its own, made with the
  step and standing to the right of its card, empty and *Not run yet*
  until the step runs. Every step has its first exit; a step that can set
  entries aside has a second, under it (*Outside it*, *Alike*, *The
  rest*). Each exit has a port of its own on the card's right edge, in
  its kind's order, the line to its set leaving from it: the port is that
  set's (*Exit ports*, below). An exit wired on to another step holds
  its set off the page, its frame drawn nowhere (*Held results*,
  below); so is a second exit's, wired on to none, while it holds
  nothing: its port alone (*Exits that set aside*, below).
- **Port** - where a wire starts or ends: a set gives from its right
  edge, and a step's exit from its port on the card's right edge; a
  step's input takes on its card's left edge.
- **Wire** - a line from a set to a step's input.
- **Run** - one time a step was carried out, and what it gave; a step
  keeps its runs.
- **Job** - a program running for a run, on this computer, in a folder
  of its own, its log written as it goes.
- **Procedure** - a whole workflow's steps without their data, saved to
  be put down again.

## What is on the page

![A workflow on the page](workflows/3-on-the-page.svg)

A workflow lives among everything else on the page - drawings, molecules
in 3D, arrows, text - and is made of three things:

- **Sets.** A thin rounded frame, its name along its top, inside it -
  *Input*, or what a step made (*Conformers*, *Optimised*, *Within 3
  kcal/mol*) - and how many it holds (*1 structure*, *2 compounds*, *81
  conformers of 1 compound*). It
  gives from a port on its right edge, half-way down; a result set takes
  on its left edge too.
- **Steps.** A small card: who does it (*xTB*), with the icon of what it
  does; below it, what it does and how (*Optimise · GFN2-xTB*), whole, on
  as many lines as it needs - broken between its parts, and inside a part
  only between the items of a list it names (*too many bonds, no
  electrons*), never inside one. Past four lines the shut card cuts it, its last
  line ending in an ellipsis: a setting of long numbers (five digits in
  each of *Compare bonding*'s) or a long text typed into an option can
  take more. Opened, the card says it whole, the further lines easing in,
  and its options show each value. A number it says is one the run will
  use: one not given yet - a window the chemist has still to give - is
  left out of the line, its unit with it, and the card's state asks for
  it; one the run would refuse (a Rank keeping no whole number, a reach
  out of its range) is said as the run would say it, never as a number
  that is none. And what it is doing (*Ready*, *Running
  0:42*), with its state's icon under the first. It takes on its left
  edge and gives on its right.
- **Wires.** Curves from port to port, leaving and arriving level; while
  a step runs, the wire into it moves (a slow dash),
  and goes still when it is done. Pointed at or selected, it goes on moving,
  in the highlight, as any wire takes it; it comes to be dashed, and solid
  again, softly. A card's edge takes the accent and gives it back as softly
  as the card is selected or let go, and so does a selected text sheet's.
- **Running, unseen.** A running step's icon turns and its wire's dashes
  move only while the page can be seen. With Meno's window minimised or
  hidden (as the window itself says), the page's document hidden, or the
  page's tab not the one shown, they ask for no frames, and seen again
  they go on where they stood. A window merely not in front still moves -
  a run is watched beside other work. A window covered by others, or on
  another desktop, rests only where the system itself tells the page so.
  Where the system asks for less motion, they stand still: the running
  icon and the dashed wire still say that it runs.

They are page items, as an arrow or a molecule in 3D is: they lie on the
page, at the page's scale, zoom and pan with it, and are saved with it.
Fit (Ctrl/Cmd+1) takes them in: each set's frame and each step's card,
closed; each wire as far as it bends out past them - one going back to a
step on the left loops out either side; and what hangs by a molecule -
its frames chip, which says its name and may be wider than its set, a
stack's, and its notes over it (2026-10-24; components/FitToContent2D,
utils/fitExtent, pageGl/PagePlaced `usePlacedBoxes`). A chip and the notes
are as large as the page draws them at any zoom, so where they lie now is
where they lie after; a molecule just put down, its chip not drawn yet,
has the room of one kept under it (workflow/selectionSet `chipsUnder`).

### How it looks

As Meno's own things look (decided: 15), not as the figures here do:

- **Colours** from Meno's palette only: its greys for frames, lines and
  words; Meno's base colour (#317689, `COLORS.base`, `accel-base` in the
  styles) for what is done or chosen; the attention colour (#cd4560,
  `COLORS.attention`, `accel-accent` in the styles) for what failed; the
  canvas's own hover blue for what is under the pointer on the canvas,
  as an atom or an arrow is lit.
- **Lines** as fine as Meno's cards' and chips' borders - a hair on the
  screen, at any zoom - and wires no heavier than they.
- **Cards** as Meno's chips and cards are: white, rounded, a hairline
  border, a soft shadow; words in the sizes Meno's chips use.
- **No tints or fading** to say what state a thing is in: its words and
  its icon say it. A part fades in and out only as it comes and goes.
- **Icons** in the style of the icons Meno already uses (Heroicons'
  outline), from that set where one fits.
- **Chips on the page** - a molecule's frames chip, a measurement's
  value - grow and shrink with the
  page, as its cards and sets do (decided: 19), from where they hang, so
  that a chip under a molecule in a set stays within the room the set
  keeps for it. Their words, a set's name and count and a card's words are
  scaled with them and never fade out by the zoom; what opens for a moment - a card on pointing, a menu, Quick Add -
  stays the screen's size. The R and S beside atoms are the drawing's, not
  chips. A frames chip opened by a click (2026-10-24) goes down, eased,
  to half a bond below the foot of the set its molecule is in - over none
  of the set's other molecules and their chips - or, with too little of the
  page in view below there, only as far as keeps it whole in view
  (docs/WORKSPACE.md, *Frames*) - and back up as it shuts;
  opened, and until it is back, it lies over all else on the page, the
  workflow's ports too, and nothing shows through it (shut, the page
  shows through a little). Its bars are named over them (*Energy above
  the lowest, each conformer*), laid on whole device pixels, each as wide
  as the next; in its line a number is never parted from its unit.
  *How it was made* (the method, seed and what was kept, as what made it
  says them) stays shut under its name until its chevron opens it,
  eased: the card keeps to what the molecule is, and leaves it in view.
  Opening and shutting, its width and its height go together - one time
  and one curve (theme/motion), each the same part of the way at every
  frame - its width known from the start, never measured as it grows.

Everything comes and goes as Meno's things do (theme/motion): a set, a
step and a wire fade in where they are put; a state changes its words
and colour in a short ease; nothing jumps. Moved, they move as the
pointer does; put back by an undo, they glide back.

## Making a workflow

### An input: a set from the selection

![Making an input from the selection](workflows/1-input.svg)

1. **Select the molecules** with the gesture that selects today: a long
   press on empty space and a drag (or Ctrl/⌘ and a drag).
2. **A port shows on the selection's right edge** while it holds whole
   structures or molecules in 3D (a few atoms of a structure make no
   input). It fades in once the selection is made; nothing else of the
   selection changes, and a chemist who never pulls it never meets a
   workflow. Where any of the selection lies in a set already, it shows
   none (`selectionInSet`): a port there is the set's own, not one of
   what is chosen inside it. It is the page's, drawn with no workflow on
   it (`components/SelectionPort2D`); a wire is drawn out of it as out of
   a set's own port (`components/wireDrawn`).
3. **Pull a wire out of the port.** The selection's frame stays, as an
   *Input* set; a wire follows the pointer.
   - Let go on empty space: Quick Add opens there, at the kinds of step
     that take what the set gives. A step chosen is put down there, wired.
     What lies under the drop is found there and then, not taken from what
     was under the pointer before the press.
   - Let go on one of a step's inputs: wired to it.
   - Let go where nothing takes it, or Escape: the wire goes, and the set
     stays.
4. **Or from the menu**: right-click the selection, *Use as input*.

   Either way the set is one step to undo: its frame, fitted to what it
   holds as the press is let go, is part of that step.

**A set holds its members, in order** (decided; WORKFLOWS-FOUNDATION.md,
*Members are explicit*):

- made, a set holds what lies inside its frame - a structure, a molecule
  in 3D or a picture whose middle is inside it - in the order it lies
  (top to bottom, left to right);
- the ions of one salt are one member of it, wherever a set is made (*A salt
  is one structure*, below);
- dragged into a set the chemist made, a structure or a molecule joins it,
  at its place in that order among the members; dragged wholly out of any
  set - a structure with none of its atoms left inside, a molecule or a
  picture with its middle outside - it leaves; moved within the frame, or
  half out of it, it keeps its place, and the frame grows round it;
- while something is held, the set's own frame shows what letting go
  would do, eased in and out as a highlight is: a set that would take it
  in has its edge in Meno's colour and a wash of it over its room; a set
  a member would leave has its edge dashed grey. The same test that
  settles membership decides it, so the frame never shows what letting go
  would not do; a step's result set, which takes nothing in, shows
  nothing; and nothing is shown after letting go - the set's count and its
  frame growing round what came say it (`workflow/setSigns`);
- a set's frame line, and a Repeat's, is darker while it is pointed
  at and in Meno's colour while it is chosen, each look eased on its own in
  `quick` - coming with `EASE`, going with `EASE_LEAVE` - as a highlight is
  (docs/LOOK.md), so that it never jumps, letting go of a chosen frame goes
  straight to rest (or to pointed at, if the pointer is on it), and it
  arrives softly either way - not even where the tab yields the pointer to
  a member's atom under it (`pageGl/frameParts` `frameLine`).
  **Pointed at = the pointer anywhere inside the frame's outline** - its
  tab, its inside, its edges, over a structure's atoms and bonds, and as far
  past it as its own ports reach (a Repeat's frame also while the pointer
  is on its card or its card's ports) - so the look changes once as the
  pointer comes in and once as it goes out, never as it moves about
  inside. Where outlines overlap, the frame whose tab holds the pointer is
  lit, else the smallest. It is the look only: what takes a press, a move
  or a cursor is as before (`pageGl/framePointed`). A wire is lit
  only while the pointer is on it, its colour eased as a frame's is, and is
  not lit once the pointer has gone on to a tab, a card or a port; a port's
  ring eases as a frame's look does; a tip of the page shows once the
  pointer has rested on its thing (400 ms), not as it crosses;
- deleted from the page, a member is gone from its set, with nothing
  asked; drawn on, a structure stays one member, and joined to another
  the two are one;
- a step's result set holds what its step made, in its order, and takes
  nothing in: dragged into it, a structure stays outside the set;
- **the frame is never smaller than its members' room, and a size
  dragged larger is kept** (the maintainer, 2026-11-27; until then, from
  2026-11-11, the frame was its members' room and never sized by hand).
  The room is each member's box as it is drawn - a structure's labels,
  its record's number below it (Enumerate's #n), a molecule's frames chip
  below it and a stack's included, a molecule in 3D of a step's result set turned
  as the set was laid out for it (*Results*), one of a set made by hand as it was
  seen when the set was put round it or it was brought in - and half a bond about
  them, with room for the name above and never narrower than a name needs
  (`workflow/fitFrames`). A frame's sides and corners are dragged to size
  it, as a conversation's frame is - the pointer over an edge says so, and
  nothing else is drawn: a side dragged out is held where it is let go,
  one dragged in stops at the room as it is dragged, and one dragged back
  to the room is the room's again. One drag is one step to undo. The frame
  grows and shrinks as the members change - a structure drawn on, a bigger
  look, a member deleted - its edges eased, in the same step as the edit,
  but never in past a side held: a member that comes to need more grows
  it round it, and needing less again, it goes back to the side where it
  was put. A held side goes with the set wherever it is moved, and is
  saved with it: a workspace opens with each frame its members' room or
  the size it was given, whichever is larger. A frame sized out over a
  thing no set holds takes nothing in: it is eased out of it as the
  pointer is let go, and another set's frame pushed away, as by any frame
  that grows; what is drawn in its empty room is a chemist's set's
  member, as what is drawn in any of its frames is. A step's result set is sized the same way, its
  step's other exits kept under it; a set holding a table, a number, a
  chart, or what was not read is not sized by hand. Its tab drags it, with all it holds, lined up as
  it goes by its frame with what is near (docs/PRESENTING.md, *Guides*) - except where
  something of a member lies on the tab or the frame's edge (an atom, a
  bond, the selection's turn handle): a press there is the member's, so a
  member's handle on the frame's top edge turns it, an atom on a side is
  the atom's, not the side's, and a double-click on
  an atom under the tab's words draws on it (`pageGl/PageHits`). Selected,
  it is dragged with the selection, its frame part of the selection's box;
  and whatever is moved near a frame on the page lines up with it, but not
  what lies inside it as the move begins;
- **nothing lies half over a frame.** While a member is dragged its frame
  stays where it is, so that it can be dragged out. Let go, a member with
  any of it still in the frame is its member, and the frame grows round it
  whole; a thing no set holds, with its middle outside, is eased out to
  just outside, on the nearest side, half a bond from the frame. A frame
  that grows into a thing no set holds eases it out the same way, once:
  where that leaves it over another frame, it stays. A step's result set
  takes nothing in, so anything over it is eased out - the shortest way
  that leaves it over no frame, never into the next one. A frame that
  grows over another set's frame pushes that set away from it, its frame
  and all it holds: a set below it as it was, down to just under it; one
  above, up to just over it - never across it. A set so pushed pushes the
  next in turn, each set once, each to the first place free of the sets
  already pushed, so that no two come to one place (a step's later exits
  keep their own order under its first). All of it is part
  of the gesture's step: one undo takes back the drag, the frame and what
  was eased;
- *Delete set* (right-click its tab) takes the frame away and leaves what
  it held; a set left empty stays, empty, until it is deleted. A step's
  result set left empty - its step run on nothing, or its last member
  taken - goes back to its "Not run yet" frame, its top-left corner where
  it was, never the tall frame of what it last held; a chemist's set keeps
  its frame, so that what is drawn into it again where it was joins it;
- *Don't keep in the file* (right-click a result set's tab): its molecules
  and structures drawn are not written to the workspace's file - only how
  many it held and their collection's hash - and opened again, the set
  says *Not kept* with that count. This covers what the set holds now.
  The step's earlier runs, kept in the step with what each gave, are
  written as they are, whatever the set says.

A set's entries are its members, in their order. A set the chemist makes is a
**compound set**: each entry a compound of its own, however alike two
are (*Compound sets and conformer sets*).

**A salt is one structure.** Choline chloride put down as one SMILES, sodium
acetate, K2CO3 typed as a formula and drawn as its three ions: each is one
entry of a set, not two or three, and so in all that is read of the set - its
count, what goes into a step, a table's rows, a file of several records. The
page keeps no note of what was put down together, so it is read from the
drawing (`lib/chem/salts`, `chem/saltsDrawn`), by the reading a compound's
number goes by (EDITOR-2D.md, *Numbering a scheme's compounds*):

- Ions are one salt where their charges come to nothing together and each
  stands less than five bonds from another of them, with no "+" and no
  reaction arrow between them. A label's charge counts as its atoms' does
  (PF6-).
- A neutral molecule beside a salt is its own structure; so is one ion with
  nothing of the other sign near it, or whose counter-ion lies outside the
  set's frame. A zwitterion is one structure already.
- Two salts side by side are two. Which ion is whose is told by where they
  stand: those of one salt are the ones nearest one another, taken all
  together, along the row they are written in.
- Where that does not tell - Na+, K+, Cl- and Br- one after another in a row,
  so that NaCl and KBr stand no nearer (by a bond) than KCl and NaBr - none is
  guessed: each ion stays a structure by itself, and the set's count line says
  so: "4 ions that could pair in more than one way, each counted alone: move
  each salt's ions together". Moved apart from the rest, or made one (*Make
  one structure*), each salt is one entry.
- What a file gave as one record, drawn on the page (WORKSPACE.md, *Stacks of
  drawings*), is one entry with every part of it, neutral ones too - a hydrate's
  water. Of a hydrate or a cocrystal put down as a SMILES the page knows only
  the drawing, and its neutral parts are entries of their own: *Make one
  structure* joins them.
- An ion held to its counter-ion by a drawn hydrogen bond alone stays an entry
  of its own (CTFILE.md, *Drawing*).
- In a set already made, an ion drawn or moved beside its counter-ion joins it
  as one member, and one dragged five bonds away is a member again. A set of an
  earlier version, whose ions are members each, keeps them so, with what each
  one's record holds, until one of them is moved up to the other from farther
  away.

**A set around a drawn reaction** says each structure's part in it
(`workflow/schemeRoles.ts`). Where the set's frame holds an arrow, each
structure carries two properties, worked out from the drawing each time it
is asked - never stored, so a structure moved across the arrow changes its
role at once:

- `role`: `reactant`, `product` or `reagent`;
- `reaction`: the arrow's number, from 1, in the order the set holds its
  arrows (top to bottom, left to right), counting only arrows that mean a
  reaction.

A *Filter* `role = reactant` (or `product`) splits the set; an *Atom map*
matched on `reaction` takes each reaction's products onto its reactants
(STRUCTURE-STEPS.md, *Atom map*). The set's count line says the roles:
"4 structures · 1 reaction: 2 reactants, 1 product, 1 reagent". A set with no
arrow in its frame has no properties added and nothing said.

- Which structures an arrow has is the page's own reaction rule (ATOM-MAPPING.md,
  *On a drawn scheme*): reactants and products only near its tail and its
  point, chained by a "+" - of the set's structures alone, each arrow read
  beside the page's others, so that two rows close to each other are two
  reactions. A reagent is a structure alongside the arrow's words, as near
  them as a reactant must be to the tail (five bonds, as an RXN file reads a
  reaction), on no arrow's side; between two rows, the arrow's whose words it
  is nearer by more than a bond.
- A structure the drawing gives to no one arrow - as near one as another, no
  "+" saying whose it is - has no role, said: "1 structure that could be one
  arrow's or another's: join it to its own with a plus". A reaction with no
  structure of the page near its arrow's tail is said too: "1 reaction with no
  starting material near its arrow's tail". One between two steps
  that the first may have made and the next uses is the next reaction's
  reactant, said too.
- A plain, dashed or bent arrow gives roles; an equilibrium too, as drawn (its
  tail side the reactants), said once, with their number where there are several. A crossed-out arrow, a retrosynthetic
  one (its tail holds the target), a line with no head and a two-headed arrow
  (resonance forms) give none, and the count line says which. A dipole arrow,
  by one molecule, is passed over as if it were not there.
- An arrow with several heads is a reaction to each head, numbered in reading
  order: what is past a head is that reaction's product, what is by that
  head's own words its reagent. What is at the tail is of every one of them,
  and what is by the shaft's words too: more than one reaction, so no role, said.
- A structure of two arrows has no role, said: a scheme of several steps is
  drawn as one drawing for each reaction. A structure on no arrow, in a set
  with an arrow, has none either, said.
- A salt drawn as its ions is one structure of the set (*A salt is one
  structure*, above): it carries one role, and is counted once. Where a set
  holds its ions as several, each carries the role, and the count line still
  counts one ("1 product (2 ions)").
- A number written before a structure ("2 A") is not a coefficient: draw the
  structure twice. An Atom map refuses the unbalanced side, so nothing passes
  silently. Reagents get a role and nothing uses it yet.

### Kinds of step

Meno defines the kinds of step - what each takes, what it gives, and how
it is shown - so that steps join whoever fills them; plugins fill them,
each with its own options. A plugin cannot bring a kind of its own; a
new kind comes with Meno, as a new role does (PLUGINS.md, *Roles*).

| Kind | Icon (Heroicons' outline, or drawn as Quick Add's are) | Takes | Gives |
| --- | --- | --- | --- |
| Generate | sparkles | nothing: no input, nothing wired in - or, where its plugin makes from seeds (CReM's), *Seeds*: structures drawn | **structures drawn**, each the SMILES the model gave, read as one pasted is - its stereo as written, what it leaves open counted on its record (`stereo_open`), never chosen - with the model's own values on its record, named (REINVENT 4's `nll` and `smiles_state`), and what made them (PLUGINS.md, *Generate*). How many and with what seed its options say. Nothing is made 3D here, nothing enumerated, nothing refused: the general steps after it do that. It is ready as it is put down, run on its options alone, and changed when they change; made from seeds, it waits for them, and each made one keeps its seed's values as the seed's (`made_from.<name>`). Its line counts what the model gave, what was made, what leaves stereo open, and what could not be read |
| Conformers | a stack of layers | *Structures*: structures drawn, or molecules in 3D; *Restraints*, where wanted: restraints tables, held on molecules in 3D where its plugin says its search holds them (*Restraints wired in*) | **a conformer set**: each compound's conformers, every one the program gives - no energy window, as a structure made 3D on the canvas has (WORKSPACE.md, *Conformers kept*); only an *Energy window* step sets any aside. Where the program's search takes a number of tries, how many is Meno's, among the step's options: as many as each molecule needs, or a number (*Conformers sought*: PLUGINS.md, *How many conformers are tried is Meno's to say*) - as many as it needs asked in rounds, where the search takes draws, until a round brings no new conformer within the step's window, which has no default (PLUGINS.md, *As many as the molecule needs, in rounds*), each structure drawn's; molecules in 3D, run as jobs, each asked once, said; which of those made are kept is Meno's too (PLUGINS.md, *Which of what was made are kept is Meno's*) |
| Optimise | a ball at the bottom of an energy well, an arrow down into it (drawn) | *Molecules*: molecules in 3D; *Restraints*, where wanted: restraints tables | each optimised, its path as frames, holding the restraints wired in for it as its plugin holds them (*Restraints wired in*) - the same kind of set |
| Minimise with restraints | Optimise's well, its floor hatched as Restraints' wall (drawn) | *Molecules*: molecules in 3D, or conformer sets; *Restraints*: restraints tables | each minimised in a force field with the restraints wired in for it held (*Restraints wired in*) from where it is, or from where its restraints were first held; one that does not converge out of *Failed* (*Minimise with restraints, by Meno*, below; PLUGINS.md, RDKit) |
| Energy | a level against an energy axis, measured up to (drawn) | molecules in 3D | each with its energy at its own geometry, kept as it came (its key with it, though the program turned it), and what it carried of the calculation it came from - a Frequencies step's correction to G, its vibrations - each with its own level; one whose atoms moved fails - the same kind of set |
| Frequencies | two atoms on a spring (drawn) | molecules in 3D | each with its vibrations and thermal corrections - the same kind of set |
| NCI | a cloud | molecules in 3D | each with its non-covalent interactions as a surface coloured by their strength (NCI.md) - the same kind of set |
| Path search | a way over a barrier between two structures, its top the point refined (drawn) | *Start* and *End*: molecules in 3D, or conformer sets - each conformer one - each start paired with an end - in order, each with each, or matched on a property - the two the same atoms in one numbering, of one charge and spin | **molecules in 3D**: one for each pair, its frames the path its program found, its entry the highest point it refined (*Path search*, below); a pair that cannot be worked out, or whose job failed, out of its second exit, *Failed*, saying why |
| Optimise to a saddle point | a ball at the top of a barrier, an arrow up into it (drawn) | *Guesses*: molecules in 3D; and *Reactant side* and *Product side*, both or neither, each guess paired with one of each - in order, each with each, or matched on a property - the same atoms in one numbering, of one charge and spin; *Restraints*, where wanted: restraints tables (*Restraints wired in*) | **molecules in 3D**: each guess optimised by its program towards a saddle point, holding the restraints wired in for it as its plugin holds them, its way there as frames, its last its entry (*Optimise to a saddle point*, below); one that did not converge, at the last geometry it reached, or whose job failed, out of its second exit, *Failed*, saying why |
| Follow the reaction path | from the top of a barrier, down both ways (drawn) | molecules in 3D: each a point to start from - a saddle point, as the chemist's *Filter* on its frequencies chose | **molecules in 3D**: one for each, its frames the path its program followed down both ways, one end to the other, its entry the point it started from (*Follow the reaction path*, below) - one whose side stopped before its end kept as far as it came, its ends where it stopped, said on the step's line; one whose job failed out of its second exit, *Failed*, saying why |
| Render | a picture | molecules in 3D | a set of pictures: each entry a picture of its own (RENDER.md, *Render as a step*); no step takes pictures |
| Energy window | levels, the lowest few within a bracket (drawn) | a conformer set, with energies; or molecules, in each value of a property | those within the window of their compound's lowest, or of the lowest with their value of a property; the rest out of its second exit, *Outside it*, each saying why |
| Remove duplicates | two squares side by side, the second struck through | molecules in 3D, or structures drawn (*Remove duplicates on structures drawn*, below) | on molecules in 3D: each unlike the others of its compound - or of its value of a property, across compounds - kept - alike, all atoms within 0.01 Å over its symmetries; a mirror image apart, or counted as one; the rest out of its second exit, *Alike* - the same kind of set. Entries of different charge or spin are never alike. On structures drawn: the first of each structure by Meno's identity kept, the rest out of *Alike*, each saying "Same as n" |
| Populations | a pie, one slice drawn out (drawn) | a conformer set, with energies | each with its Boltzmann population within its compound - each by its energy and by how much it counts: its symmetry, its mirror image where that is counted in, or as many times as its search found it alike, where it said (CREST's degeneracy) (*How much a conformer counts*, below) |
| Filter | a funnel | molecules in 3D, or a conformer set | those whose properties meet its conditions - each a property, a comparison and a value with its unit, or another of its properties ("its product"); all of them, or any; the rest out of its second exit, *The rest*, each saying why - one with no value for a property named, that it has none (*Filter*, below) |
| Rank | a numbered list | molecules in 3D, or a conformer set | the first N by a value they carry - lowest or highest first - in each group, in each value of a property (*path*, *species*), or of all together; the rest out of its second exit, *The rest*, each saying its place, or why it was not ranked (*Rank*, below) |
| Take frames | frames taken along a path (drawn) | molecules in 3D with frames - a path a step found, an optimisation's way down, a scan | **molecules in 3D**: the frames asked for, each a molecule of its one geometry - the highest in energy, the first, the last, its entry frame (what a set takes of it otherwise: a path's last), or the highest and as many either side - each with all its frame held (its energy, marks, properties) and the molecule and frame it came from - and, of what its molecule holds (on its entry frame), only what *Keep from its molecule* names, one name to a line, its value as it is: none, unless named, so that a value worked out for the molecule never reaches its frames unasked; a frame that holds one of them itself, of another value, keeps its own, the line saying so once; a name a molecule does not hold, said, with how many ("path not on 2 molecules", "pc not on any molecule") (2026-10-30); the highest of a molecule whose frames do not all have an energy refused, naming it, never the highest of those that do; of frames equally high the first taken, the step's line naming them all - nothing chosen silently (`workflow/takeFrames.ts`) |
| As conformers | a ring, the others behind it, kept together in a bracket (drawn) | a compound set of molecules in 3D | **a conformer set**: entries of the same constitution, as *Group* by constitution takes one - the same atoms, bonded the same way, however numbered (a ring drawn in either of its Kekule structures one), of the same charge and spin - and the same stereoisomer, read from each one's own geometry before it runs (an entry whose stereoisomer is not known - not asked, not perceived, or left unspecified - is asked about and waits, the rest going on, *A step that asks*; where none is known, or inside a Repeat, the step makes no set, saying which: constitution alone would sum diastereomers), as conformers of one compound; only where each compound's entries come from one calculation, with energies from one source and the same stereo labels, else not at all and why (one list of energies at two levels means nothing). An entry whose atoms are listed in another order than its compound's first is put in the first's, everything it keeps by atom with it, and counted (*One compound, one atom order*, below); where which atom is which is not certain, no set is made and why is said. What its entries keep - the drawing each was made from, how - goes with the compound only where all keep it alike |
| Choose one | a pointer choosing | a conformer set | **a compound set**: one conformer of each compound - its lowest in energy, or one by its number, in the order the step before gave them (a conformer search's, as its program made them; a *Rank* step's, as it ranked them); the rest out of its second exit, *The rest* - a conformer set |
| Check structures | a ring, ticked (drawn) | structures drawn | each kept as drawn - never one changed - or set aside out of its second exit, *Set aside*, saying why: more than one part (a salt, an adduct, a mixture), an atom with more bonds than it can have, a part with no electrons (H+), a radical; each looked for unless the step's options keep it. All of it is Meno's own reading of the drawing, with no plugin (*What Check structures counts*, below) |
| Stereoisomers | the letters R/S, as a drawing writes them | structures drawn | each that leaves stereo open as every stereoisomer of it, each a drawing - one its rings cannot take left out, one not known to hold kept, both said on the record - a C=N whose E/Z is none of its own never enumerated, and said so on each one's record (*C=N double bonds whose E/Z is none of their own*); each with AND or OR groups as each of its halves, the half as drawn first, said on each (*Stereoisomers is Meno's*, below); one with nothing open, or nothing that could go more than one way (a bridgehead its rings fix), as drawn; set aside out of its second exit, *Set aside*, saying why: an allene's axis left open, more than *At most* stereoisomers (32 unless changed: whole, never some of them - counted only as far as one past it, saying the most its open stereo could give), one that takes longer than its *Time for one* to look at (30 s unless changed: alone, the rest as they are), or - as the option says - all that leave stereo open. Meno's: what is open, how many there are, their SMILES and their drawings, with no plugin needed - or, where a plugin that finds stereoisomers is chosen in Settings, that plugin's alone (*Stereoisomers is Meno's*, below) |
| Descriptors | a ring and the lines of what is worked out for it (drawn) | structures drawn, molecules in 3D, or a conformer set | **the same kind of set**: each as it came, with numbers worked out of it - on its record where it is a structure drawn (*A structure drawn's record*), among its properties where it is in 3D - each its unit and how: RDKit's average molecular weight (`mw`, g/mol), Wildman-Crippen logP (`logp`), topological polar surface area (`tpsa`, Å²), hydrogen-bond donors and acceptors (`hbd`, `hba`) and strict rotatable bonds (`rotatable`) - a lone atom or ion (Na+, Cl-) without its logP, which is defined for none, saying so (`not_given`: "logp: not defined for a lone ion"); one RDKit cannot make sense of set aside out of *Set aside*, saying why. None of the six reads where the atoms stand, so a molecule in 3D is given what the same molecule drawn is given, conformer for conformer (*Descriptors from a molecule in 3D*, below) |
| Enumerate | one ring, three made from it (drawn) | *Template*: one structure drawn - more than one is refused, saying how many came in | **structures drawn**, made from the template in 2D by rule, as *By* says: by *R groups*, its R atoms numbered (R1, R2) and a list of groups typed for each number ("R1: Me, Et"), every combination made, R1 outermost; by *Substituents*, atoms chosen on the drawing as *Positions* and one list of groups, each position's hydrogen replaced by a group, *One at a time* or *Together*. Each group is read as one typed on the canvas is, and drawn out as an abbreviation is; each product is numbered by its place in the order (its record's `number`). It does not run while a line cannot be read or the template's R atoms or positions cannot take the groups, saying which, nor past 10,000 combinations (`MOST_COMBINATIONS`); a combination that gives a structure made already, by Meno's identity, out of its second exit, *Aside*, saying "Same as n" (`workflow/enumerate`, `workflow/substituents`; WORKFLOWS-FOUNDATION.md, *Enumerate*) |
| Tag | a tag | molecules in 3D, or a conformer set | each the same, with an ID of its own - *start-1*, *start-2* - under the name given, which rides along with every entry made from it, so that two inputs are matched on it later (STRUCTURE-STEPS.md); no name, it does not run; a name the entries carry already is refused |
| Species | a plus and a minus, each in a circle (drawn) | molecules in 3D, or a conformer set | each with the charge and multiplicity given - one left blank as the entry has it - its energy and calculation, of another state, gone; one whose electrons cannot have them out of its second exit, *Failed*, saying why (STRUCTURE-STEPS.md, *Species*) |
| Combine | two lines coming into one (drawn) | molecules in 3D | **one molecule**: the entries, in the set's order, as one complex, each part where it stands; a part's restraints and measures carried, its atoms numbered as in the complex, and none of its other properties, each named (STRUCTURE-STEPS.md, *Combine*) |
| Measure | a distance between two marks (drawn) | molecules in 3D, or a conformer set; and, where wanted, *Atoms*: a table | each the same, with each distance, angle or dihedral asked for as a property - its atoms typed counted from 1, as the card and the 3D view show them, or each row's of the table wired into *Atoms*, its columns saying how they count them (STRUCTURE-STEPS.md, *Measure*) |
| Mode on atoms | two atoms moving, a third still (drawn) | molecules in 3D with vibrations, or a conformer set; and, where wanted, *Atoms*: a table | **the same kind of set**, every entry kept: where its lowest, imaginary vibration ranks the reacting atoms - a table's bonds formed or broken, or atoms typed - written on it (`mode.window`, `mode.ranks`, `mode.outside`) for a Filter to choose on (STRUCTURE-STEPS.md, *Mode on atoms*) |
| Merge | two lists made one (drawn) | *First* and *Second*: molecules in 3D, or conformer sets - both of one kind: a wire of the other kind is refused as it is drawn | **the same kind of set**: First's entries, then Second's - all, or one of each value of a property - a conformer set's compounds kept apart; those set aside out of *The rest*, each naming the one kept (STRUCTURE-STEPS.md, *Merge*) |
| Pass the side with fewer | which of two sets go on (drawn) | *First* and *Second*: molecules in 3D, or conformer sets | **the same kind of set**: First's set out of its first exit and Second's out of *Second's*, each as it came or not at all. Left to choose (*Pass: The side with fewer, or both where alike*), it compares their entries per compound: within a quarter of their sum, both go on; else only the side with fewer - the rule ConfoTS's own code takes to choose which way its reaction paths run (`confots_step1.py`, its `path_flag` left `auto`). *Both*, *First only* and *Second only* pass those whatever the counts. Its line reads like *First 20, Second 3 per compound: only Second passed* (a whole count as an integer, any other with one decimal; *only First passed*, *only Second passed* or *both passed*). A side nothing came into is not counted: the other passes, unless it is set to pass the empty side alone - *Nothing came into Second: only First passed* (ConfoTS's code has no such case: a side of no conformers is nothing it can count per species). Where nothing passes - both sides empty, or the side it is set to pass - it fails, saying so (*An empty set*, below) (`workflow/structureSteps` `fewerSideSet`) |
| Re-bond | atoms, then the same atoms bonded (drawn) | *Geometry* and *Bonding*: molecules in 3D, or conformer sets | each geometry with a bonding entry's bonds and charges - each with each, or matched on a property - grouped by the two; one of other atoms, or with none to pair with, out of *Not re-bonded*, saying why (STRUCTURE-STEPS.md, *Re-bond*) |
| Compare bonding | a chain and its reference, equal (drawn) | *Molecules* and *Reference*: molecules in 3D, or conformer sets | those bonded as their reference out of *Same* - against each reference, the match written on it, or matched on a property - the rest out of *Different*, with their differences, or why they were not compared; bonds read within a reach of the covalent radii, 1.2 times unless set (STRUCTURE-STEPS.md, *Compare bonding*) |
| Join | two tables, a row of each linked (drawn) | *Onto* and *From*: molecules in 3D, or conformer sets | *Onto*'s entries, each with properties of *From*'s put on - matched on a property both carry (an ID a Tag gave), each record as it was, under its own name or one given ("species as first end") - out of *Joined*; those with nothing put on out of *Not joined*, saying why (*Join*, below) |
| 3D results onto structures | two tables, a row of each linked (drawn; its own to come) | *Structures*: structures drawn; *3D results*: molecules in 3D, or conformer sets | the same structures, none set aside, each with what was made of it in 3D - by its lasting id - written on its record: its conformers in the set, its lowest E and G, its share among the structures of its formula, its state in 3D (*3D results onto structures*, below) |
| Barrier | a barrier's height above its start, measured (drawn) | *Saddle points* and *Starts*: molecules in 3D, or conformer sets - each conformer one - each saddle point paired with a start - in order, each with each, or matched on a property | **molecules in 3D**: each saddle point with its `barrier`, in kcal/mol, of its free energy G (by default) or its electronic energy E above its start's, out of *With barriers*; one it cannot give one, out of *Failed*, saying why (*Barrier*, below) |
| Restraints | atoms held to a wall (drawn) | molecules in 3D, or conformer sets | **a table of restraints**, a row for each, made of each entry from itself - coordination bonds at a factor of their van der Waals radii together (Alvarez 2013), pairs kept at their distance, atoms fixed - each row for its entry by an ID a step wrote on it; the entries are not passed on. One it cannot make rows for out of *Failed*, saying why (STRUCTURE-STEPS.md, *Restraints*) |
| Torsion restraints | four atoms anti, held (drawn) | *Molecules*: molecules in 3D, or conformer sets; *Reference*, where wanted | **a table of torsion restraints**: torsions typed, at the angle typed; or, from the reference, each unlike here at 180° where trans or at the reference's own angle - by a strength or exactly, each row for its entry by an ID; one it cannot make rows for out of *Failed* (STRUCTURE-STEPS.md, *Torsion restraints*) |
| Compare torsions | a torsion trans above one cis (drawn) | *Molecules* and *Reference*: molecules in 3D, or conformer sets | the same, each with how many torsions across its reference's double bonds are unlike here - trans there and cis here - and which, for a Filter to split on; one it cannot compare out of *Failed* (STRUCTURE-STEPS.md, *Compare torsions*) |
| Number | a number typed in a field (drawn) | nothing | **a number** with its unit and what worked it out: the standard-state term, 1 atm to 1 mol/L, at its temperature, by its formula - or one typed (*Add and Number*, below) |
| Add | two values summed (drawn) | *Molecules*: molecules in 3D, or conformer sets; *Number*, where wanted: a number | each entry with the sum of the values named - each of its own geometry, at one temperature and pressure - and the number wired in, written under the name given, each part as it was; those it cannot be worked out for out of *Not added*, saying why (*Add and Number*, below) |
| Atom map | an atom, an arrow, the same atom after it, mapped (drawn) | *Molecules* and *Reference*: molecules in 3D with every hydrogen, each input's entries each a side of its own or one side together (matched on a property, one side for each value of it); against the one reference, in order or matched on a property; whether bonds may change (a reaction) or stay the same (conformers of the reference) | **the same kind**: each side in the reference's numbering, atom for atom - by its first map, or by every map - out of *Mapped*; one that does not map one to one, or changes a bond that was to stay the same, out of *Not mapped*, saying why; the bonds each map forms, breaks or changes in order, **a table**, out of *Bond changes* (STRUCTURE-STEPS.md, *Atom map*) |
| Displace | an atom moved along, where it stood dashed (drawn) | molecules in 3D with vibrations, or a conformer set | **the same kind of set**: each geometry moved along its imaginary vibration - or one by number - the atom moving most by the amplitude (Å) given; one with no such vibration out of *Not displaced*, saying why (STRUCTURE-STEPS.md, *Displace*) |
| Ensemble energy | levels made one (drawn) | molecules in 3D, or conformer sets | each group's free energy over its members, -RT ln Σ g exp(-G/RT) at the temperature they state, written on its lowest; the others out of *The rest*, each saying whose ensemble it is in (*Ensemble energy*, below) |

They stand in Meno's order of its kinds (`workflow/kinds`, `KINDS`), the
order Quick Add lists each one's steps in, family by family
(`STEP_FAMILIES`); *Chart*, *Energy diagram* and
*Repeat*, Meno's too, are below (*Repeat*; *As built*). The first eleven
run a program; the next eight work on a set's entries
alone (*Who does a step*); of the three after them, *Check structures* is
Meno's own, *Stereoisomers* is Meno's too, or the plugin's chosen in
Settings to find stereoisomers, and *Descriptors* is a plugin's
(RDKit's), done at once in its worker - on structures drawn (PLUGINS.md,
*steps on structures drawn*) and on molecules in 3D and conformer sets
(PLUGINS.md, *Values worked out of each entry*) - each with its own
options: they change no atom or bond of a structure they keep, and choose
nothing for one.
*Enumerate*, after them, is Meno's own on structures drawn, and makes new
ones (WORKFLOWS-FOUNDATION.md, *Enumerate*); it is not *Generate*, which
a plugin's program or model fills. Those from Tag on
are Meno's own on structures (STRUCTURE-STEPS.md), on a set's entries
alone, and no plugin fills them. A step that keeps a set keeps its kind: a
conformer set optimised is still one. A plugin's step may take less than
its kind (PLUGINS.md, `takes`): CREST's *Conformers* starts from
molecules in 3D only. A lone atom - the ion of a salt drawn as ions -
has no conformers to find and nothing to optimise: the xTB, ORCA and
Gaussian plugins work out its energy where it is instead, and it comes
back where it was. A plugin whose program is given no lone atom says so
in its manifest (PLUGINS.md, `noLoneAtom`: CREST's), and then Meno does
not send it one: through *Conformers* or *Optimise* the atom
passes as it came, with no energy and no calculation, none having been run,
and says so on it and on the step's line - *one atom: its only conformer*;
*one atom: nothing to optimise, no energy*. Its energy is an *Energy*
step's (2026-11-01). More kinds come with Meno as they are needed - a
free energy from an energy and its corrections, a template input written
out - each specified before it is built.

### What *Check structures* counts

Each structure is read as it is drawn, by Meno alone (`workflow/checkStructures`,
`lib/chem/electrons`), and no plugin has to be there. The first thing found that
the step's options do not keep sets it aside:

- **Parts.** As many as the canvas tells apart: a counter-ion is a part of its
  own - choline chloride, one structure of a set, is two parts, and is set aside
  whole, never an ion of it passed as a compound -, a hydrogen bond joins none, and a ring bound to a metal through all its
  atoms is one with it. A label that writes several ions or molecules is as many
  parts as it writes: K2CO3 is three, TsOH and H2O with a dot between them two.
  In a label alone, what stands on each side of a dot is counted apart and added
  up, a charge set on the label being the first molecule's: CuCl and ZnCl2 with
  a dot are two, and an adduct (BF3 and OEt2, BH3 and THF, CuBr and SMe2 with a
  dot) is two as well, set aside unless parts are kept. A formula of several
  metals written as one compound or one ion (Rh2(OAc)4, Al2Me6, Li4Me4, the
  anion Al2Cl7) is one, a main-group metal's too: where it does not say which
  ligands hold the metals together, their electrons are counted together. A salt is
  told from such a compound by its cations, each a part: ions the formula is
  read as (K2CO3, LiAlH4); Na, K, Rb and Cs always, and Li bonded to no carbon
  and no pi ligand; and a metal of group 1 or 2 beside one of a later group
  (K2PtCl4 and Li2CuCl4 are three, BaPtCl4 two). A pi ligand written alone (cod)
  is its own molecule, with nothing where a metal would be. Pieces made one
  structure (*Make one structure*: Na+ and Cl-, two waters) are one part, each
  piece's electrons counted apart. A label that is no structure alone - an R by
  itself - is none, and is set aside: *no structure to check: R alone*.
- **Too many bonds.** The one rule the canvas rings atoms by (EDITOR-2D.md,
  *Too many bonds is one rule*): an atom is named for it only where the canvas
  rings it.
- **Electrons.** A part's electrons are its atoms' atomic numbers and its
  hydrogens', drawn or not, less its charge. None left is H+, He2+. A D or a T
  is a hydrogen, alone or bonded, and named as it is drawn. A carbon of a ring
  or chain bound to a metal through all its atoms gives one of its four bonds to
  the metal's: a cyclopentadienyl drawn with two double bonds and no charge is
  C5H5. A group a file puts on any one of several atoms (a bond with `ENDPTS`
  and `ATTACH=ANY`: a methyl somewhere on a ring) is on one of them, in place of
  a hydrogen.
- **Radicals.** An atom drawn with a doublet's or a triplet's dots; an atom with
  no dots whose valence electrons, less its charge, leave an odd number outside
  its bonds (Me3Sn, the O of an alkoxyl, ClO2); and a part of an odd number of
  electrons with no such atom to name (Na, Me2Al, HgMe): *a radical: an odd
  number of electrons, so at least one unpaired*. O2, whose ground state is a
  triplet: *a radical: O2 has two unpaired electrons, which O=O does not say*.
  So a step whose program is told a multiplicity (Optimise, Energy,
  Frequencies and the like) does not take O2 as a singlet in silence: with
  none given it goes out of *Failed*, saying to give one with a *Species* step.
  Conformers of O2 alone are looked for as they come. Charge-separated and lent
  bonds count as they are drawn, so a nitro group, an N-oxide, a zwitterion, a
  sulfoxide written either way, a hypervalent P, S or halogen, an amine-borane
  and an ion alone are none. A singlet carbene's two electrons are a pair: kept.
  A doublet on a carbon bound to a metal through its pi system, with no double
  bond of its own - the fifth carbon of a typed Cp, an allyl's end - is the
  electron it gives to that bond, and no radical's; one on any other atom of the
  ring, or on a CH2 beside it, is.

Where the drawing does not say, the step says so and does not guess:

- **Two electrons, a pair or not.** An atom drawn with no dots, two or more
  electrons in no bond and an orbital empty beside them - a carbene's C, a
  nitrene's N, a lone C or O atom - is set aside, in words of its own:
  *electrons in no bond on C: paired or not, the drawing does not say* - or
  asked about, where *Electrons in no bond, paired or not* is set to *Ask*
  (*A step that asks*). Drawn
  as a singlet or a triplet, it is one or the other. The pair tin, lead and
  bismuth keep in their lower valence (SnCl2), and a lone ion's or atom's two
  s electrons (Sn2+, Mg), are paired.
- **A metal's own electrons.** A transition metal's d electrons are never called
  a radical's (IUPAC, *Compendium of Chemical Terminology*, *radical*). They are
  taken as paired where the d count says so - d0, an oxo's double bond two
  charges (MnO4-, OsO4), a cyclopentadienyl, an allyl and a hydride one each
  (Cp2TiCl2, Cp2ZrHCl), an alkene, a diene and an arene none, however they are
  bound to the metal in the drawing; d10, and the d8 of a second- or third-row metal with
  four donors, square planar: Pd(II), Pt(II), Rh(I), Ir(I), Au(III) - and
  otherwise the structure is kept and the step's line counts it: *2 not checked
  for radicals (Fe, Co)*. Where all its electrons are an odd number (CuCl2,
  FeCl3, VCl4) one at least is unpaired, and it is kept with that said: *1 kept
  with an odd number of electrons (Cu)*. One with a ring on a metal whose N
  may have its hydrogen or not (EDITOR-2D.md, *A ring, a chain or an alkene
  bound to a metal face-on*) is kept as it is counted, with that said: *1 with
  hydrogens the drawing leaves open (N)*; and so is one with a C=C and two
  plain lines to a metal, which may have been meant for an alkene: *1 with a
  C=C on a metal read as an alkyne complex (an alkene: one line to the middle
  of the C=C, or dashed lines)*; and one with a group on the end of an allyl
  on a metal drawn on neither side, or on a wavy bond: *1 with an allyl's syn or anti not given*
  (`chem/identityOf` `allylEndsNotGiven`). A structure with an R, or with a label
  Meno does not know, is kept and counted as not checked. Zinc, cadmium and mercury are counted as a
  main-group metal is, and an atom bonded to a metal that donors coordinate is
  judged only by the dots drawn on it.
- **A metal whose ligands are not stated** (PdLn) is set aside: *not checked: its
  ligands are not stated*.

A multiplicity follows from the same count, one more than the unpaired
electrons, and is none where the drawing leaves them open (`electronsOf`).

A set of up to 2,000 atoms in all is read in turns that let the page go on, as
*Duplicates* is (`utils/inTurns.ts`). A larger one is read off the
drawing thread (`workflow/checkOff`), by the worker Enumerate's products are
made in, some 2,000 atoms at a time - and in turns on the page where that worker
is busy or cannot be had. Either way the step's card says how many it has been
through, *Stop* gives it up with nothing put in, and its results go in as one
edit. The chemist's own labels (Settings, *Dictionary*) go to the worker with
each message, so that a drawing is read there as on the page. A label is counted
from its formula and never laid out for it (`abbreviationPlace`
`unplacedAbbreviation`).

### Path search

*Path search* (2026-10-27) finds a path between two structures of the same
atoms in one numbering, and refines its highest point. ORCA's plugin fills
it with NEB-TS (the ORCA 6.1 manual, *Nudged Elastic Band Method*,
https://www.faccts.de/docs/orca/6.1/manual/contents/structurereactivity/neb.html),
at GFN2-xTB by default - ORCA's own (NATIVE-XTB2), or through the xTB
plugin's xtb (XTB2; PLUGINS.md, `needs`), the one level either way. It
runs NEB-TS alone (one role to a step, 2026-10-27): the point's frequencies
are a *Frequencies* step's, wired after it.

- **Its options** (ORCA's plugin; the ORCA 6.1 manual, *Nudged Elastic Band
  Method*): the method and basis set; *Path*, a band with its highest point
  refined (NEB-TS), or a band, a finer one about its highest point, that
  refined (ZOOM-NEB-TS, 4.5.12); *Images between the ends*, ORCA's NImages,
  8 unless said (4.5.16); and the steps refining its highest point, the
  `%geom` block's MaxIter (4.5.13), ORCA's own unless said. Each is the
  chemist's to change on the card.
- **Pairs.** Each start is paired with an end as the step's *Pairs* says:
  *In order* (the k-th with the k-th, as they come in - over several wires
  into one input, by where their sets lie on the page, so moving a frame
  past another changes the pairs; other numbers refused), *Each with
  each*, or *Matched on* a property typed, an ID a *Tag* gave. A start with
  no end to match, a pair of other atoms or another order of them, or of
  another charge or spin, goes out of *Failed* with why; only the rest are
  sent. Ends in one numbering come today from a drawn reaction: its arrow's
  *Atom map*, then *Export reaction in 3D…*, which writes the products in
  the reactants' numbering - opened, then optimised. A conformer set into
  either is its conformers, each one start or end (2026-10-30): a
  reactant's conformers, each paired with the product made from it,
  matched on a *Tag*'s ID. *Each with each* makes at most as many pairs as
  *At most* says - 10 unless changed, so that one option does not start a
  job for every pair of two large sets (two of 29 conformers make 841). A
  path search takes long on one core, the longer the further apart its
  ends are, so that a night's pairs are few. Past it, nothing is run,
  and the step says how many it would make; pairs
  matched on a property are as many as the starts, and not limited. Each
  path keeps how its start and end were paired (`path.paired`: "in order,
  by place: start a #2 with end b #2", "each with each", "matched on pc"),
  and where a conformer set was paired in order the step's line says so
  ("paired in order, by place"): pairs by place are never a match of which
  is which. A start that carried a `path.paired` already, an earlier
  path's, has it replaced by this one's, and the line counts them ("the
  path.paired a pair carried replaced"), as *Atom map* says of
  `map.entry`.
- **Its ends minima at its own level.** A barrier from a path's start is
  one only where that start is a minimum at the level the path is worked
  out at (2026-10-28). So each start and end must be a converged
  optimisation, the two at one level (method, basis set, solvation), or
  the pair is refused, naming them - the chemist wires *Optimise* at the
  path's level before it; Meno never optimises them unasked. And the
  path's own level, as its output says it, must be its ends': else that
  pair fails, naming both. A tight-binding method is named as the xtb
  program names it, whichever runs it, so ORCA's NATIVE-XTB2 and XTB2 and
  the xTB plugin's GFN2 are one level.
- **A tight-binding level alone, for now** (2026-10-29). The ends' level is
  told by their method, basis set and solvation, not by their dispersion
  correction: ends optimised with D3BJ and a path without it would pass as
  one level. So ORCA's plugin runs a path search at a tight-binding method
  alone (NATIVE-XTB2, XTB2 and the like), refusing any other in plain words,
  and refuses a dispersion correction or a solvation in its method or *More
  keywords* (D3BJ, D4, CPCM, SMD, ALPB and their kin): the path takes neither
  until the ends' level can say them.
- **One molecule for each pair.** Its frames are the path, in the order its
  program gives them: its images, and the highest point it refined where it
  puts it (ORCA's: its PATH SUMMARY order). Each frame has its energy and
  says what it is: in its plugin's words ("NEB image 3 of 10"), or, the
  point refined, in Meno's ("highest point refined": PLUGINS.md, *Path
  search*). Its entry frame - what a set, and the next step, takes of it -
  is the point refined.
- **One frame of it.** The point refined, taken alone, carries the run's
  calculation, and of what the frames say, its own word alone ("highest
  point refined"). So a molecule made of it after - by *Remove duplicates* onwards,
  or a set's table row put on the page - is one of one frame, its
  calculation that frame's: a step after that one still has it, and it is
  saved and opened again with nothing left out. Another frame of the path
  taken alone (*Take frames*, a table's row) carries its own word and none
  of the point refined's calculation: no imaginary frequency of its.
- **Barriers.** On the point refined, Meno works out from the energies
  printed `path.E-barrier` (its energy less the path's start's, its first
  image, of the same run) and `path.E-reverse-barrier` (less its end's, its
  last image), in kcal/mol - E in their names, as electronic energies'
  differences - each saying so in its `by`: electronic, at which level,
  and from which end. Its frames' chip says a frame's energy so too: "ΔE
  6.75 kcal/mol from its start". Neither is mixed with a free energy: no free-energy barrier
  is given, the symmetry a program takes for each structure's free energy
  being its own (2026-10-28). A path's start is the structure given - a
  complex of the two that react, say - not the reactants apart.
- **How far it went.** Its molecule says how many iterations each part of
  the run took, as ORCA counts them ("NEB 5 · TS optimization 4"). A band
  that did not converge in the iterations ORCA allows is not read: that
  pair goes out of *Failed*, *not converged*, saying so and after how many
  iterations. An image whose SCF did not converge while ORCA carried on with the band is
  a warning on the molecule, in ORCA's words; it moves nothing.
- **Its highest point not refined.** Where the band converged but
  refining its highest point took the most steps ORCA allows (ORCA: "The
  optimization did not converge but reached the maximum number of
  optimization cycles"), nothing of the run is read - no point refined,
  no entry: that pair goes out of *Failed*, *not converged*, saying how
  many iterations the band took and how many steps the refining, and to
  raise *Steps for refining its highest point* or give ends nearer the
  path (2026-10-30). However ORCA's run ends after it, it is said so.
- **Frequencies, after it.** A *Frequencies* step wired after it works out
  the point refined's: its `imaginary`, `imaginary.first` and
  `imaginary.second` are then the chemist's to select on with *Filter*
  ("imaginary = 1").
- **Meno judges nothing.** It calls no structure a saddle point or a
  transition state: the exit is *Refined structures*, each frame what was
  done to it.
- **Take frames** takes a path search's point refined as its *highest*,
  whatever image stands higher, and says so; its ends and the images beside
  them as they are.
- **What it does not catch.** The numbering is checked atom by atom, by
  element alone: ends numbered otherwise but with the same elements in the
  same places (two hydrogens swapped, say) pass, and the path found is
  then between other atoms than meant. An *Atom map* step before it writes
  the products in the reactants' numbering.

### Follow the reaction path

*Follow the reaction path* (2026-10-29) follows the reaction path down
both ways from each point given, as its program does it (the IRC), and
nothing else: the ends' optimisation and what they are - *Take frames*'
*first* and *last*, *Optimise*, *Compare bonding* - are steps of their own
after it. Meno calls none of it a saddle point or a minimum.

- **Its ends keep what the point was named only where asked.** *Take
  frames*' *Keep from its molecule* names what each end takes from the
  path's molecule - the names Tag gave the point (*path*, *species*) - so
  that *Join* can put what the ends are back on the point, matched on
  them. Nothing else of the point - its frequencies, its free energy -
  goes with its ends.

- **One molecule for each point.** Its frames are the path, one end to the
  other, in the order its program gives them, each with its energy and
  saying what it is ("backward, step 3 of 7", "the point it started
  from"). Its entry frame, which a set and the next step take, is the
  point it started from.
- **A side that stopped before its end** - its program's iteration cap
  reached - leaves the path as far as it came, kept with the others, its
  ends where it stopped (the parity with ConfoTS, which does the same):
  the step's line says so ("1 not converged, kept as far as it came"),
  and the molecule keeps its program's words. That end is no minimum: the
  steps after it - *Take frames*, the ends' *Optimise*, *Compare bonding*
  against what the path is to join - decide what each end is, as they do
  for every path.
- **At its start's level.** A saddle point at one level is no stationary
  point at another, so the path's own level, as its output says it, must be
  the one its start was found at (its frequencies', say): else it fails,
  naming both. The step has no level of its own unless set: the chemist
  sets the start's.
- **ORCA's plugin** runs IRC (the ORCA 6.1 manual, 4.4 *Intrinsic Reaction
  Coordinate*), both ways in one job, the manual's default direction, at
  the method and basis set given. *Steps each way* is its `%irc` MaxIter, ORCA's
  own unless said.
  The first Hessian is ORCA's: computed where none comes with the point.

### Optimise to a saddle point

*Optimise to a saddle point* (2026-10-29) optimises each guess towards a
saddle point with its program, and does nothing else (one role to a step):
its frequencies are a *Frequencies* step's, wired after it, and the
chemist's *Filter* on `imaginary` decides what is one. Meno calls none of
them a saddle point.

- **Guesses**, and **sides**, both or neither. Where *Reactant side* and
  *Product side* are wired, each guess is paired with one of each as the
  step's *Pairs* says - in order, each with each, or matched on a property
  (a *Tag*'s *path*, say) - for a program that takes them (a search from
  three structures). A side must be the guess's atoms in one numbering, of
  one charge and spin, or that guess goes out of *Failed* saying why; a
  side need be no optimisation, at no level. One side wired without the
  other runs nothing, saying so.
- **What it gives.** Each guess optimised, its way there as frames, its last
  geometry its entry. One that did not converge goes out of *Failed* at the
  last geometry it reached, for a run again to start from.
- **What it gives** is never passed on as converged where its reader could
  not say whether it converged: that guess goes out of *Failed*, saying so.
- **ORCA's plugin** runs OptTS (the ORCA 6.1 manual, *Transition State
  Searches*), at the method and basis set given: the step has no level of
  its own unless set. Its *First Hessian* is computed
  at the start (`Calc_Hess`), "the most straightforward option" (4.3.2.1),
  or ORCA's model one. At ORCA's own xTB, ORCA computes it numerically, and the step's line says so. ORCA's OptTS
  takes no sides: wired, the step is refused.

### Barrier

*Barrier* (2026-10-30), Meno's own, writes on each saddle point its height
above its start (case F, steps 31, 45 and 46): the free energy G by
default, the electronic energy E where *Of* says so. It is one of a
chain's steps, and does that alone: which start is a saddle point's is
said by what the chain did before it - a reaction path followed down, its
ends optimised, each named by *Compare bonding* - and the two are paired
on it.

- **Two inputs**: *Saddle points* and *Starts*, molecules in 3D or
  conformer sets - each conformer one - paired as *Path search* pairs its
  ends (*Pairs*: in order, each with each, or
  matched on a property, a *Tag*'s ID). Each pair gives the saddle point
  again, with its barrier.
- **A pair is worked out only where both stand as results**, else the
  saddle point goes out of *Failed* saying why:
  - the saddle point a converged one - an optimisation to a saddle point,
    or *Path search*'s point refined (`converged`, the entry record) - with
    one imaginary frequency; the start a converged optimisation, and, for
    G, with none: a free energy leaves out what is imaginary, so a start
    with an imaginary frequency gives no G barrier. An E barrier from it is
    given, and says it ("its start has 1 imaginary frequency");
  - the two the same atoms in one numbering, of one charge and spin;
  - their values at one level, temperature, pressure, solvent and
    treatment of low vibrations, as each says it (lib/nodes `workedOutAs`;
    a method or basis whatever its case, `alikeIn`), the level said;
  - for G, the rotational symmetry number each was worked out with read -
    the program's, in its value's record (`by.symmetryNumber`). One not
    read cannot be told, and is refused. Two that differ are kept, since it
    is so of the two molecules, and both are said, each with its point
    group and sigma as read (an ammonia inversion's saddle point: D3h,
    sigma 6).
- **Rotational symmetry**, for G: *As each program read it* (the default),
  or *Left out (σ = 1 on both sides)* - each side's RT ln sigma taken off
  its G by Meno, at the temperature its G was worked out at, and its
  record says so. Which point group is found depends on the tolerance it
  is looked for with, not on the structure alone, and a sigma of 3 rather
  than 1 moves a barrier by RT ln 3 (0.65 kcal/mol at 298.15 K). Left
  out, the barrier does not depend on which point group each side was
  read in. Neither is chosen for the chemist: the default is each
  program's word.
- **G summed of parts** - *Add*'s: a single point's energy, a thermal
  correction at a lower level, a standard state - is named in *G is* in
  place of `thermo.free-energy`. The two sides must be sums of the same
  parts, in order, each worked out alike, and each thermal part with its
  sigma read: a standard state on one side alone is refused, never
  mixed. A sum none of whose parts is a calculation's thermochemistry has
  no sigma to read, and is refused for G - as read or left out. The
  step's line names each part at its own level: "ΔG‡ 9.41 kcal/mol (G =
  energy at B3LYP/def2-TZVP + thermal correction to G at GFN2-xTB + standard
  state, 298.15 K)".
- **What it gives**: `barrier`, in kcal/mol, the saddle point's value less
  its start's, the hartree at CODATA 2018's value (627.5094740631 kcal/mol,
  lib/units), at the saddle point's geometry, temperature and pressure;
  its record says which it is ("free energy G (thermo.free-energy;
  quasi-RRHO (Grimme), 100 cm⁻¹): the saddle point's less its start a #1's;
  point group and rotational symmetry number: D3h, σ 6 (saddle point), Cs,
  σ 1 (start)"). The step's line: "ΔG‡ 6.16 kcal/mol (G at GFN2-xTB,
  298.15 K)".
- **Solvation, as each side's output said it** (2026-10-31): the two
  sides must say the same - a model with its solvent, or "none", the gas
  phase - and one that says it with one that does not is refused. Two
  that both leave it unsaid are taken, and the barrier's record says
  "solvation not stated", so that no match of two unsaid is silent; a sum's
  record (*Add*) says it of each part that leaves it unsaid.
- **What it is not.** A barrier from separate reactants - a sum of two
  molecules' G, each at its own standard state - is not this step's: its
  start is one molecule, the complex the path began from, as case F's
  example is. Only the forward barrier: the one from a path's other end
  is a second Barrier step, with the ends as its starts.

### Who does a step

A step is the step of what does it - a plugin added, or Meno - and of
one of the kinds of calculation it does (decided: 16):

- **Meno does the simple steps itself** - *Energy window*,
  *Populations*, *As conformers*, *Choose one*, and *Remove duplicates* (by
  the one definition, over the ways the molecule maps onto itself: *The
  same conformer*). Meno's part is there from the start, with nothing to
  add.
- **No plugin does them** (the plugin boundary, 2026-10-31): they are
  Meno's judgements - which are the same, which kept, how many, how
  weighted - and a plugin fills only kinds that run its program. A
  manifest's step of one is left out (PLUGINS.md, the manifest's
  `steps`).
- **The chemist chooses** in Quick Add - a plugin, then one of its
  kinds - and may change a step's calculation in it, to another its
  plugin does. Settings, *Calculations*, lists the plugins added and
  Meno, each with its kinds and their default options. A step whose
  plugin does not do its kind - one put down before the plugin changed -
  says so as it is run, naming the plugin and the kind, before the
  plugin is asked anything; the chemist chooses another.
- **Steps that run a program** are done by plugins only, but for one:
  *Minimise with restraints* is Meno's too (*Minimise with restraints, by
  Meno*), and a plugin's where one that does it is added. A step stays with
  who it was put down as, in a file too.

### A step: from Quick Add

![Quick Add with one button for calculations](workflows/2-quick-add.svg)

- **Quick Add keeps its first row** - bond, chain, SMILES, text, reaction
  arrow, and the two groups *Scheme* and *Marks on the page* (`QuickAdd.tsx`;
  docs/EDITOR-2D.md) - and gains **one button**: *Calculations*, a small
  graph of two joined sets, after a thin rule.
- **Pressed, it opens** a list below the row (`QuickAddCalculations`;
  the maintainer, 2026-11-04): a row for who does steps - Meno's own
  first, then each plugin added, then the procedures saved - its name and
  how many it offers. One is open at a time, the one opened last (Meno's
  the first time; kept in the settings), its steps under it, each its
  icon and its name, named in full on hover; in their families - what
  makes or sorts structures, energies, paths, charts (`family` in
  workflow/kinds) - each apart by a thin rule. A row opens and shuts in a
  short ease, and pressed again shuts. *As conformers* is not among
  Meno's: it is reached from a compound set's port, its wire let go on
  empty space - a conversion taken on purpose.
- **As tall as it needs, never past some 560 px**: the steps of the one
  open scroll within it past that, never fewer than six shown, with a
  thin rail of Meno's own shown all the while they go past it
  (controls/ScrollRail), not the system's bar. It stands as wide as its
  longest name needs, whatever the row above holds; a name longer than
  the most is cut, said whole on hover.
- **Up and Down** go from row to row, the steps of the one open among
  them; Enter does what is on it.
- **Only what is added is there.** With no plugin added, the list shows
  Meno's row alone; nothing is shown of plugins not added.
- **A wire let go on an input that does not take it** is not made, and
  the step's card says why where its state is: "It takes a conformer set,
  not molecules in 3D" (2026-10-22). It says so until a wire is drawn
  again. A conformer set of one conformer is a conformer set all the
  same, and goes where conformer sets go (the maintainer, 2026-10-21).
  A set mixing conformer sets with other molecules in 3D goes into no
  step - a scan's frames are not conformers, nor a conformer set's
  conformers compounds - and the card names those that are no conformer
  set ("It mixes conformer sets with other molecules in 3D: scan.log is
  no conformer set"), at the wire or, where one came into the set after
  it was wired, at its run.
- **A wire let go on empty space** opens Quick Add already at
  *Calculations*, showing only the kinds that take what the wire
  carries - and a plugin only where it does one of them. From a
  Generate's exit, or Conformers' *Failed* - where structures that leave
  their stereo open come out - it offers *Stereoisomers* first: Meno's
  line first, and it first in it, the rest as they are (workflow/offered
  `offeredFirst`, 2026-11-06).

### Wires

- **Drawn** from a set's port to a step's input, or the other way: a
  press on a port and a drag. While it is drawn, the inputs that would
  take it are lit in the base colour; the others stay as they are. A
  step's exit is a set: a wire is drawn on from it before the step has
  run, what it will give being what the step's kind makes of what comes
  in.
- **What may join**: what a set gives to an input that takes it (*Kinds of
  step*). Nothing is converted on the way: a set of structures does not
  go into *Optimise* - *Conformers* and *Choose one* go between, on the
  page;
  a compound set does not go into *Populations* - *As conformers* goes
  between, or a *Conformers* step.
- **One set may feed several steps**, and an input may take several
  wires (*Several wires into one input*). A wire drawn to an input that
  has one stands beside it. The same set wired in again changes nothing.
  To put one wire in another's place, take that one out first.
- **Deleted** by Delete or Backspace with the pointer on it, or its menu;
  dragging its end off a port and letting go on nothing deletes it too.
  Of several into one input, a press on the port picks up the one wired
  in last.
- **Selected** as anything on the page is (docs/EDITOR-2D.md,
  *Electron-pushing arrows, marks and wires are selected*): a click on
  it selects it alone, Ctrl/⌘ and a click adds it or takes it out, a long
  press selects it and takes hold of it, and a right-click selects it
  with its menu. A box or a lasso takes a wire both of whose ends it
  takes - the step it goes into, and the set it comes out of or the step
  that made that set; Select All takes every wire. Selected, it is in the
  colour of what is picked, and Delete takes it away with the rest of the
  selection, one undo step. A drag from a wire moves the view, and the
  arrow keys do not move one selected alone: a wire goes where its ends
  are. Selected with a step, a set or anything else that has a place, a drag
  from it moves the selection.

### A set of drawings and molecules in 3D

A chemist's set may hold both. Such a set is one of structures drawn
(`workflow/entries` `holdsOf`), and a step it is wired into works on the
drawings alone. Every molecule in 3D that came with them is named in the step's
line (`workflow/beside3d`, by `withWiresSaid` and by *Conformers*' own line):
"2 in 3D not taken beside drawings: aspirin, ferrocene" - five by name, the
rest counted. *Check structures* checks them all the same, each by its own
atoms and bonds - no hydrogen is counted that is no atom of it - and says what
it found, those with something found by name, each with what: "2 in 3D checked
and left in the set: ferrocene, not checked: its bond orders are not known;
nothing found in 1" - read on the card itself once the step has ended, whose
state then has up to four lines. Where nothing is found in any, the line is
short enough for two at every count: "2 of 2 kept · 2 in 3D: nothing found".
Those with nothing are named in the line's tip (`clear3dNamed`). It sets none
of them aside and passes none on: its exits hold drawings, and the molecules
stay in the set they are in. A step that takes molecules in 3D alone refuses
such a set as it is wired, and *Remove duplicates* as it runs, each in words.
No entry of a set is ever passed over unsaid: `store/everyEntrySaid.test` walks
every step of Meno's own with drawings, a molecule in 3D, one without its
hydrogens and one with no atoms.

### Several wires into one input

- **What comes in** is every set wired in, one after another. Nothing is
  taken out twice; *Remove duplicates* does that.
- **The order** is where the sets lie on the page: top to bottom, then
  left to right, by each frame's top left corner, as a set's members are
  ordered. A step's exit counts by the set it made. The order the wires
  were drawn in is seen nowhere, so it orders nothing. Each set's entries
  keep their own order. Structures drawn on the page come before those a
  large result set holds off it, as for one set.
- **Where each came from**: every entry carries `came from`, the name of
  the set it came from as its frame says it (a step's exit, as the step
  names what it makes). A *Filter* or a *Join* can use it. One wire alone
  adds no such name.
- **Drawn reactions**: each set around a drawn reaction gives its
  structures their `role` and `reaction` from its own drawing (*A set
  around a drawn reaction*), so two sets' reactions may both be number 1;
  `came from` tells them apart.
- **One kind**: the sets wired into one input hold one kind, as one set's
  entries do. A wire that gives another kind than the one there is
  refused, and a set that has come to hold another kind since is said
  before the step runs. An input that reads what comes in as a table -
  an *Energy diagram*'s *Levels* - takes molecules in 3D and conformer
  sets together, each molecule as it is, as it takes one set that mixes
  them: the minima, conformer sets, and the saddle points, molecules,
  each wired in. An input that takes a number takes one.
- **Tables** wired into one input are read as one: the first's columns,
  then each column a later one adds, by name. A row with no cell in a
  column is empty there.
- **Waiting**: a set wired in whose step has not run makes the step wait,
  as one wire does. An empty set adds nothing, and the step's line says
  so ("2 wires, 1 empty").
- **Pairing inputs** (*Path search*'s Start and End, *In order* or *Each
  with each*; any step of two inputs) count the entries over all their
  wires, in that order.
- **How it looks**: with two or more wires, a small count stands beside
  the port, in the port's colour. Where the card names its inputs, it ends
  the name's line, 8 px off the card, and the name moves out by its room
  (look `countRoom`, 3 px between them) as the second wire comes in, so
  that neither lies on the other at any zoom; the wires come in level
  under both (2026-12-27: a 3 stood on the last letter of *Restraints*).
  An opened card shows the same. Pointed at, the page's tip lists the
  sets in order ("1 Round 1 · 2 Round 2 · 3 Trans already").
- **Merge**'s *Keep: All* does what several wires into one input do; its
  card says so.

### Its options

![A step's options](workflows/4-options.svg)

A step selected alone opens, in place, to its options by a click on it
again, or by Enter - as a molecule's frames chip opens to its slider
(*Selected, then opened*, below):

- what it does: another of the kinds of calculation its plugin does,
  where it does more than one (*Calculation*; *Who does a step*) - the
  options the two share kept as they were;
- the plugin's own options, drawn in Meno's general form (`lib/options`,
  as Export draws a writer's): for xTB, its method (GFN2-xTB, GFN1-xTB,
  GFN-FF), solvent, optimisation level; for *Energy window*, the window,
  which is the chemist's own (*The window is the chemist's*) - or *No
  options*;
- its runs, where it has more than one: each when, and what it said,
  with *Show* to put its results back on the page (*Results*); under it
  how it was set, first what differs from its other runs of the same kind,
  by name and whole ("New conformers within 10 kcal/mol"), then the rest
  on one line (workflow/runRows `howEach`). A kind that Meno says in words
  of its own is said by those, and by what differs too where they begin
  alike.

The charge and the unpaired electrons are not on the card: each entry's
are read as Export reads them (`pluginEntry`), and given with it. *Show
log* and *Show files* are on the step's menu (right-click), once it has
run as jobs. A step worked out without one - by Meno, or in a plugin's
worker, as a conformer search from a drawing is - has no log and no
folder, and its menu has neither.

A double-click on its card closes it, as do its *Close* and Escape; it never closes by itself (the maintainer, 2026-10-28): a single click on it again leaves it open, as does a click that selects it, and a press elsewhere, a zoom, the selection changing, or a run starting or ending do not close it - the page is worked on (panned, zoomed, other cards opened) while its options stay open (2026-10-14). A double-click on a closed card opens it and leaves it open, the caret in the field it asks with (workflow/cardOpen). *Close* closes it at one press whatever is typed in it, and that is kept: the field has the keys until the card goes, and gives them up then. Zoomed out, its options stay open and keep their words, scaled with the page. The
step's options are its own: it starts with the defaults Settings,
*Calculations*, has for its kind done by its plugin, and what is changed
in it changes it alone - the defaults are set in Settings and nowhere
else (decided: 17).

### A step that asks

*Stereoisomers* set to *Stereo left open: Ask* asks the chemist which
stereoisomer is meant, and only of the structures that leave something open.
*Every stereoisomer* stays the default: nothing is asked unless it is chosen.

- **A row that is open waits; the rest goes on.** It is in none of the
  step's exits. The step ends done, its line saying *4 kept · 3 to answer*,
  and the steps after it run on what came out. No job waits: a question is
  data, kept with the run that left it (`StepRan.asked`, workflow/asked), so
  that Undo of a run, an earlier run shown again and a file opened bring back
  that run's questions, with no run.
- **The card** stands under the step's (components/QuestionCard2D): three
  rows at a time, each as it is drawn, what is open in it lit as a selected
  atom is, so that its letters are read (LOOK.md, *Highlights*), and
  said, its number, and one row of choices that opens in place - each
  stereoisomer as a drawing, *Both* or *Every stereoisomer*, *Set aside*.
  Opened past the canvas's edge, they are not cut off there unseen: the view
  eases along by what the row lies past it, the zoom as it is, and stays.
  An answer lies on the question's own drawing (workflow/answerOn): its atoms
  where the row has them and as large as they are there, so that only what is
  asked about differs - which N has the H, which way a wedge points, a charge.
  A double bond's two sides differ by one end's groups turned over, and one
  drawn straight on is bent; a stereoisomer is drawn so by the step's own
  rule (*Each stands as the drawing stands*). One that cannot be laid so - a structure with a
  label written out in the answer, more than five places open, atoms that
  would lie on each other - is drawn as a SMILES is, no larger than the
  question. R and S are not shown. Its drawing pressed, the view goes to the structure
  on the page. Where more than three wait, one row answers them all, saying
  how many structures *Every stereoisomer* would make. What is put on the
  page keeps clear of the card (workflow/place), and wires go round it as
  round the other cards (`wiresPass`; *A wire goes round*, below): it stands
  as they stand, its rows closed.
- **The card is drawn with the page**, by WebGL, as a conversation's card is
  (pageGl/questionCard, by `PageLayer`; WORKSPACE.md, *Drawn by WebGL*), each
  row's structure by the drawing's own layers, no larger than its place holds
  (components/CardDrawing2D): all of it scales with the page. The wheel over it
  zooms; the rows past the three are reached by *Earlier* and *Later*. A row
  pointed at lights its structure on the page. What an open row offers is
  drawn the same way, so that it is as sharp as the rest at every zoom; over
  each answer lies an unseen button, HTML, that the hand, a keyboard and a
  screen reader reach, named by what it is: a stereoisomer, a form, an
  N-H's tautomer - the first of them as drawn -, a map or an entry by its
  name. The rows under them move down, and back, eased, and a
  row answered goes with its answers, both as strong as each other. What is
  open in a structure is said whole, on as many lines as it takes.
- **An answer** is one step of the history, however many rows it answers. It
  is kept with the step (`WorkflowStep.answers`) and is part of what the step
  runs on (flow `inputKey`): the step, and those after it, say *Changed*, and
  *Run* carries it out. The structure made says *chosen by you* on its record
  (`configuration_chosen`), and which of how many it is.
- **An answer can be another**, carried out or not. A run keeps with it the
  questions it met answered, each with what it went on by
  (`StepRan.answered`; a file of before has none, and its card is of what
  waits). Those that have an answer stand folded under one line at the foot
  of the card, *3 answered*, which eases open on them in place, three at a
  time: each with the answer it has beside its structure, drawn or in words,
  and the same row of choices, the one it has lit. An answer longer than that
  row's line - a map's changes of bonds - is whole, on the lines it needs, the
  rows under it lower by them (askedCard `lineOver`). Where none waits the card
  is that line alone. Another choice is one step of the history; the step
  says *Changed*, and is as it was run once more where the first is chosen
  again. *Run* works at what comes of it: a plugin's jobs already done are
  taken up by their keys, so only the molecule answered otherwise is sent;
  Meno's own steps work all of it out again. The same choice again changes
  nothing. One whose structure was drawn as another, or that the step no
  longer asks, is not among them.
- **Answered while the run goes on** (workflow/runOrder `runsInOrder`), a step
  of that run goes again by itself once all of the run's steps have had their
  turn, and after it those of them it leads to, each once: what an answer
  leaves as it was is not run, nor is a step after one that failed. So on,
  until no more of the run is answered; an answer given as the last step ends
  is taken up too, and one that is another than the step ran on. The jobs already done are taken up by their keys, so only
  the new rows are worked at. The two runs of a step count as one among its
  earlier runs; each is its own step of the history. Nothing goes again where
  a step of the run was stopped, or where something else of the step answered
  has changed as well - an option, what comes into it: it says *Changed*, and
  waits for *Run*. Till its turn comes the step's card says *Waiting*, not that it changed (`stateInRuns`):
  nothing is left for the chemist to press. Two runs under way that share the step send it once. An
  answer to a step that was not in the run waits for *Run*, as one does after
  the file is opened again.
- **Handed to a conversation**, by the person and on the card: *Hand to a
  conversation* at its foot opens on those whose frame holds the step, each
  lit on the page as it is pointed at, and *Take back* ends it. That one
  conversation reads the questions and proposes answers
  (docs/CONVERSATIONS.md, *A step's questions*). A proposal stands under its
  row's choices on the light a conversation's changes have - the answer drawn
  or in words, why in a line, *Keep* and *Discard* - and folds away while the
  row is open. A question left open with a reason says *Left open* and the
  reason. Two or more are kept or discarded at the card's foot as well, all at
  once. A proposal is no answer: the row waits as before, the step does not
  say *Changed*, and nothing runs on it until it is kept. Kept or discarded,
  one row or all, is one step of the history; a structure made of one kept
  says *chosen in a conversation, kept by you* on its record.
- **What an answer holds for** is the question's key: the row by its lasting
  id, the atoms and bonds asked about, and the answers there are. A structure
  moved, or an edit elsewhere, changes none of them. A structure drawn as
  another asks nothing until the next run, and is then asked about anew. An
  answer no question matched in two runs that asked, one after the other, is
  dropped; set to do otherwise, the step keeps its answers for when it asks
  again. A structure that comes in twice, from two sets, is asked about once,
  and the answer is both rows'. A procedure saved of the step has none of its
  answers.
- **An OR group** - one of the two, not known which - is asked about where
  nothing else is left open: its halves as drawings, the half as drawn first,
  *Both* and *Set aside*, its centres highlighted, under *Which of the two?*
  (with stereo left open in other rows, *Which stereoisomer?*). An AND group
  is a mixture of both, with nothing to ask: both halves are made, and so is
  every half of a structure that has an AND group beside an OR group, for one
  chosen would leave the mixture out.
- **Not asked**: what is set aside for another reason (an allene's axis, more
  than *At most*, too long to examine). Of a structure with AND or OR groups
  that leaves stereo open too only *Every stereoisomer* and *Set aside* are
  offered, its halves being no answers to what is left open. Inside a Repeat the choice is not offered,
  and a step set to ask before it was put there says that it cannot.
- **Several entries match on a property.** *Re-bond*, *Compare bonding* and
  *Compare torsions*, matching on a property and set to *Where several match:
  Ask*, ask which of the entries that have an entry's value is meant
  (workflow/matchAsked). *Set aside* stays the default, and does as the steps
  did before there was a choice: the entry goes out of the second exit,
  saying how many have its value. The card, *Which entry?*, shows the entry
  as it shows any in 3D, and each that matches so too, with its letter and
  number in its set, then *Set aside*. An entry answered goes on as if that
  one alone had matched, and says which and who chose it (`match_chosen`).
  Two that match and are one geometry are told apart by no answer: the entry
  is set aside, as without the option. A question one of whose entries comes
  in no more asks nothing till the next run. *Atom map*, *Path search*,
  *Barrier* and *Optimise to a saddle point* with its sides have the same
  choice, matching on a property (workflow/pairs `matchesOf`), and
  *Torsion restraints* with its torsions *From the reference*: its rows are
  a table, so its line says for how many a reference was chosen, and one
  refused for another reason - no ID, a strength it cannot take - is not
  asked about. An entry that
  waits is in no exit and no job is started for it; it is not counted among
  those mapped. A guess that several match on both sides is asked about each
  apart, and goes on once both are answered; one with nothing to pair with on
  one side is refused, and not asked about the other. A step that runs a
  program starts the jobs of the rest at once, and asks when they have ended:
  what it asked, and the answers it ran on, are kept with the run under way
  (`StepRunning.asks`), so that an answer given meanwhile loses none of its
  results. The choice left at *Set aside* is no part of what a step ran on, so
  a run made before there was a choice is not said to have changed.
- **A molecule in 3D without its hydrogens.** A step that needs whole
  molecules and works at each by itself - *Optimise*, *Energy*,
  *Frequencies*, *Conformers* - asks how one that has none is protonated,
  for without that its charge and spin are not known
  (workflow/hydrogensAsked). It has no option for it: before, the entry was
  refused. The card, *How is it protonated?*, is of the entry, whatever the
  number of its sites, which it names as groups, several of a kind by how
  many (*no hydrogens: carboxyl, 2 amines*), and highlights: no atom is named
  by its symbol and number, the drawing having none. Its answers are the
  forms the page's own card lists (WORKSPACE.md, *How it is protonated*),
  those of all its sites together, each drawn, then *Set aside*. Forms that
  differ only in which of atoms alike has the hydrogen - an acid's on either
  oxygen - are one answer, the first in the page's order: glycine has four,
  histidine sixteen, morphine four. Where all that wait have the same
  forms, as conformers of one molecule do, the row that answers them all
  draws them. An answered entry goes on with its hydrogens placed as *Add
  hydrogens* places them, on its own geometry, and says which form and who
  chose it (`protonation_chosen`); its energy, and what a calculation said
  of it without them, are left out. One set aside by the answer has not
  failed (*Failed entries*). The molecule that came in is not
  changed. One whose hydrogens can go on in one way only (toluene; the rule is
  in WORKSPACE.md, *Hydrogens that can go on in one way only*) is not asked
  about: it is given them (`hydrogensGiven`), inside a Repeat too and by a step
  that works values out of each entry, and the step's line says what was added,
  *Hydrogens added: C7H8*, each formula once and three at the most. The line is
  kept with the run (`StepRunning.added`): a run opened again takes the entries
  it was started with, and one that added none takes them without. Refused as
  before, with nothing asked: one whose bond orders are not known, that has some
  of its hydrogens, or that has no site to ask about and is not known to have
  one way only (succinimide); one with more than 24 forms, for which the
  hydrogens are added on the page; and, inside a Repeat, all that would be
  asked about. Steps that pair entries (*Path
  search*, *Barrier*, *Optimise to a saddle point*) do not ask it, their
  geometries having to hold the same atoms.
- **Electrons in no bond, paired or not.** *Check structures* with *Electrons
  in no bond, paired or not* set to *Ask* (*Set aside* by default, and shown
  where *Radicals* are set aside) asks about a structure whose drawing does
  not say (workflow/checkStructures `electronsOpen`), one question for a
  structure, its atoms highlighted: *Are its electrons paired?* *Paired*
  keeps it as drawn, with `electrons_chosen` on its record, unless something
  else known of it sets it aside; *A radical* sets it aside as the radicals
  are, saying who chose it; *Set aside* sets it aside in the words it has
  without the question. The three mean the same for every structure that
  waits, so one press answers them all. The structure on the page is not
  changed: no dots are drawn on it. Nothing is asked of what Meno knows: a
  carbene drawn as a singlet or a triplet, an odd electron (TEMPO), O2, and a
  transition metal's own electrons. A run made before there was the choice is
  not said to have changed.
- **An aromatic N-H the file does not place.** A file that gives a ring's
  bonds as aromatic may not say which N carries the H; it is drawn on one of
  them, and marked so. *Check structures* with *An aromatic N-H the file does
  not place* set to *Ask* (*Keep as drawn* by default) asks *Which atom
  carries the H?* (workflow/carriersAsked), one question for a structure,
  each compound it may be as a drawing: 4-methylimidazole two,
  1,2,3-triazole two (its N1 and N3 are alike), histidine two, purine four.
  Nothing is asked where it is one compound whichever atom carries the H
  (imidazole, pyrazole, benzimidazole), by Meno's identity of a structure,
  nor once the atom has been drawn otherwise on the page. Answered, the
  structure goes on drawn so, the rest of its drawing where it was, with the
  answer and who chose it on its record (`carrier_chosen`); drawn otherwise
  than it came in, it is another structure, and what was worked out of that
  one is carried as that one's (`made_from.`). The structure on the page is
  not changed. *Set aside* sets it aside, saying why, as one with more than
  24 answers is, which is to be drawn on the page. One set aside for anything
  else is not asked about. The atoms that could carry the H are kept with the
  mark, and saved (Atom `unsure.or`): a file saved before they were asks
  nothing. A structure a step before has drawn anew, *Stereoisomers* one,
  has no such mark: *Check structures* goes before it.
- **Several maps of one side.** *Atom map* set to *Maps: Ask* asks which of a
  side's maps is taken (workflow/matchAsked `mapsAsked`); *First map* stays
  the default, and what the step does by itself. Maps that make the same
  reaction are one choice, the first of them in the mapper's order: those
  that differ only in which of atoms alike is which, an ethylene's two ends
  or a methyl's hydrogens (lib/chem/reactionMap `reactionText`: the
  structure before with each bond's order before and after, compared whole).
  So the 64 maps of butadiene and ethylene onto cyclohexene ask nothing, and
  the 6 of methyl acetate and water onto acetic acid and methanol leave
  three to choose from. Atoms alike in their bonds but not in space, a CH2's
  two hydrogens beside a stereocentre, count as alike: which of them moves is
  not asked. The card, *Which map?*, shows one pair to a line, each atom with
  its map number, called by the bonds the map changes, each with its atoms'
  map numbers beside it (*C-O (2-12) formed*) - whole, on the lines they
  need, their box as much taller -, then *Every map*, one of each choice, and *Set aside*. A side that waits is in no exit and not
  counted among those mapped; one answered says which map of how many and who
  chose it (`map_chosen`), and keeps the numbers the card showed. A
  conformer goes in one compound with the first of its compound whose map
  makes the same reaction. Matched on a property too, a step can ask which
  entry and, that answered, which map.
- **What a choice is drawn as**: a stereoisomer is laid out from its SMILES;
  an entry, and a map on its pair, are drawn from the entries that come in
  now (workflow/entryRows `choicesDrawn`), by the same layers, so that a file
  opened shows them with no run and keeps no drawing of them.
- **As conformers asks of itself**, with no option: an entry whose
  stereoisomer is not known would else stop the whole step. That entry waits
  and the others are made conformers, the line saying *1 compound · 2 · 1 to
  answer*. The card, *Stereoisomer not known*, shows it in its own geometry
  from its broad side, no wedge on it, its hydrogens on carbon left off, and
  says why it is not known; there is nothing to pick from, so its answers are
  *Leave this one out* - it is in none of the step's exits - and *Set aside*,
  the step's second exit. An entry in 3D is known by its atoms, bonds and
  places (workflow/entryRows `entryRow`), so that its answer holds when the
  step before it runs again and gives the same geometry. Where none of the
  entries is known (each has a centre lying flat, say), and inside a
  Repeat, nothing is asked and the step says why it did nothing. Joining
  molecules by hand (utils/asConformers) asks nothing either.

### Selected, then opened

A step and a set are selected by a click, as everything on the page is,
and changed by a click on them again (docs/EDITOR-2D.md, *Selecting*;
`workflow/clickAgain`):

- **A click selects.** A click on a step's card, or on a set's tab, that
  is not selected selects it alone - what else was selected let go - and
  does no more: a step's options stay shut, a set is not made the current
  one. A click on one of more selected selects it alone too, as a file
  browser does, and does no more.
- **A click again changes.** A click on a step or a set that was the
  whole selection as it was pressed - nothing else selected, of any kind -
  opens a step to its options (*Its options*), and makes a set the
  current one (the store's `chosenSet`: let go by a press anywhere but
  its tab, or Escape). Enter on a step selected alone opens it as well -
  Enter on its own, not while a field, a button or a menu has the keys.
- **A double-click does as before.** On a step: an open one shut, a shut
  one opened and left open - the first click selecting it, the second
  its click again (`workflow/cardOpen`). On a chemist's set's tab: its
  name written anew.
- **No step to undo.** A selection, options opened or shut and a set made
  the current one are the view's, not the document's.
- **Ctrl (⌘ on a Mac) and a click** still takes one into the selection or
  out of it; a selected one dragged still moves the whole selection, and
  one not selected, dragged, moves alone, as before.

### Options from a property

A step's number or text option can take its value entry by entry, from
a property each entry carries, rather than one value for all (the
maintainer's ruling on loops: a general loop that steps a property,
which any option can name; `lib/boundOptions`).

- **Where.** On a step's open card, a small button at the right end of
  the option's field (two links of a chain), named on hover *From a
  property*, and reached by the Tab key as the card's other controls are. It is offered on every number and text option of a
  plugin's step that takes entries in (not on one that makes them from
  nothing, nor Render's), and on those of Meno's own steps that are an
  entry's own to take: *Torsion restraints*' strength. A chemist who
  never presses it never meets it.
- **Taken.** Pressed, the field becomes the property's name, the names
  the entries coming in carry offered as it is typed; the option's own
  value is kept underneath, and pressed again it is back. Each change
  is one undo step, a name typed as one. Pointing at the name says
  whether the entries coming in carry it. Until a name is typed, the
  card says so where *Ready* would be ("Name the property its strength
  is taken from").
- **Said.** The step's line says the option as `= k`, with its unit
  ("1 torsion at 180°, = k kcal/mol/rad²; for each start").
- **Units.** The value is taken in the option's unit, converted within
  its dimension (`lib/units`: a k in kJ/mol/rad² held as kcal/mol/rad²).
  A restraint's strength is k as in E = k x²/2, as Meno's restraint rows
  state it: a k from a program that writes E = k x², without the half, is
  a factor of 2 off, which no unit can catch.
  An entry whose property is not there, was not worked out, is of
  another dimension ("Its k is in kcal/mol; its strength is in
  kcal/mol/rad²"), has no unit where the option has one or one where it
  has none, is out of the option's range, or - a strength - is not
  above 0, goes out of the step's *Failed*, saying why. Never the
  option's own value instead, never a guess. An option whose unit is
  not in Meno's table is not converted: an entry asked for it is
  refused, saying so.
- **Run.** A step Meno runs takes each entry's value as it makes that
  entry's rows. A plugin's step run as jobs, or in its worker at once,
  groups the entries by the values they take and asks its plugin once
  for each group, with that group's values; its line says how many
  ("2 calls, one for each value taken from a property"). A step that
  judges its entries against each other judges each group apart. A
  plugin's step that runs on structures drawn, makes from nothing, or
  renders takes its options as given on its card, and run with one
  taken from a property, says so and runs nothing.
- **Kept.** Which options are taken from which property is the step's
  own, saved with it in the workspace's file (`bound`), and part of
  what says it has changed since its run.

### Repeat

A *Repeat* is a frame round steps that runs them pass by pass (the
maintainer's ruling on loops: a general loop that steps a property, which
any option can name - *Options from a property*).

- **Made** two ways: Quick Add, *Calculations*, Meno's row, *Repeat* - an
  empty frame put down where Quick Add was opened, steps dragged into it;
  or right-click a step - or one of the steps chosen - *Repeat these
  steps*: its frame drawn round them, and every wire that crossed their
  edge routed through it in the same edit (a wire coming in to *In*, and
  *This pass* on to the step it fed; a wire going out from *Done*, and
  *Out* on to where it went). One undo step either way. Where what
  comes into the steps is more than one set, or one *In* does not take -
  structures drawn: a Repeat runs on molecules in 3D - none is made, and a
  notice says why; the wire is never lost.
- **What it is.** A step of its own kind (`workflow/repeat`), whose card
  stands at its frame's top left. *In* is its input from outside. Inside
  its frame, *This pass* is the set its first steps take, and *Again* and
  *Done* are the inputs what its steps give lands on: *Again* to go round
  once more, *Done* when an entry is finished. They stand on the card's
  right side, under *This pass* and *Out* (kinds `StepPort.right`): its
  left side is the frame's edge, and a wire into them from inside would
  have to leave the frame to come in there. Outside, *Out* holds what
  reached *Done* over all its passes.
- **The steps it holds** are those whose cards' middles lie inside its
  frame, in reading order: a step dragged in joins it, one dragged out
  leaves (`repeatsSettled`), as a set's members do. A Repeat holds no
  Repeat, and a step is held by one Repeat alone: where frames overlap,
  the smallest round its card's middle.
- **Its edge is crossed by its ports**, and by a later input's set read
  the same every pass (below). What comes in goes into *In*; its steps
  take their entries from *This pass* and from one another; what leaves
  goes by *Again* or *Done*, then *Out*. A wire that would cross it
  otherwise is not made, and the step's card says why ("This step is
  inside a Repeat: wire it into the Repeat's In, and This pass to this
  step"). A card dragged across the edge keeps its wires as they were;
  where one of them now crosses it, the Repeat does not run, and says so
  ("A wire crosses its frame's edge, a card moved in or out with its
  wires on: ..."), until it is wired through its ports.
- **No loop.** What lands on *Again* or *Done* is read by the Repeat as a
  pass ends, never a way back in the flow (`landing`): the steps before a
  Repeat are those before its *In*, and the steps after one of its steps
  run down through it to what is after it.
- **Its options**:
  - *Repeat*: a number of times (3, a starting value with no basis of its
    own: set the passes the work needs), until none goes again (at most
    10 passes, unless set - ConfoTS's own cap for its rounds), or over
    values;
  - *Variable*: a name, with *From* and *Step*, or the values one to a
    line, and a unit from Meno's table;
  - *Counted*: per entry (each entry's value starts at *From* and steps
    each time it goes round) or per pass;
  - *Each pass starts*: from where restraints were first held (over values,
    from the last pass), from the last pass, or from what came in.
  
  Its line says them: "3 passes; k from 50 by 50 kcal/mol/rad², counted
  per entry".
- **Kept** in the workspace's file with its step: its frame (`frame`) and
  the steps it holds (`holds`), settled again by where the cards stand.
- **Run**, as any step is, from its card or the page's Run: pass by pass
  (store `runRepeat`). Each pass, what comes in - *In*'s entries, then what
  landed on *Again* - goes into *This pass*, each entry carrying its pass
  (`pass`), its count of times round and its variable's value; then the
  steps it holds run, each after those inside it takes from; then what
  landed on *Done* goes to *Out*, and what landed on *Again* starts the
  next pass as *Each pass starts* says. From its first pass to its last
  its card says the pass it is in, *Running · pass 2 of 3*, as its tab
  does ("pass 2 of 3"); a step inside says *Waiting* till its turn in the
  pass comes, whatever the pass before left it as; and the head of *Out*
  says the pass too - with whose results stand in it meanwhile, where a
  run before left any: *pass 2 of 3 · results from 14:02* (`stateInRuns`,
  `earlierRuns.ts` `outGoingRound`).
- **What goes round goes entry by entry.** A set wired to *Again* goes
  round as the entries it holds, as every step takes them: of a conformer
  set, each conformer (*Compound sets and conformer sets*). A step inside
  that makes a job for each entry so makes one for each conformer the pass
  before gave - a conformer search whose own conformers go round makes
  many, which run as many at once as fit (*Several at once*).
- **It ends** with its last pass - as many as it makes, or, until none goes
  again, the first with nothing on *Again*, or its cap. What is still
  going round then leaves by *Out*, marked (`passes ran out`), and its line
  says so: "2 passes · 0 done · 2 still going round, out by Out".
- **Stop** on its tab, in its card's menu, or in that of a step inside
  whose turn in the pass has not come: the steps running finish, no next
  pass starts, and its tab and card say so at once ("Stopping after the
  jobs running"). Between two steps inside, Stop is looked at before the
  next one starts. A pass let finish - every step inside had its turn in
  it, and ran well - counts as any pass does: *Out* holds what the same
  passes run to their end give, those still going round among it, marked,
  and the line says both ("Stopped after 2 passes · 0 done · 12 still going
  round, out by Out"). One cut short between two steps inside gives nothing,
  *Out* holding what the passes before it gave, and the line names it
  ("Stopped in pass 2 · ..."). A Repeat stopped reads as not run well
  either way, so nothing after it runs on from it.
- **A step inside stopped**, as it runs, stops the Repeat with it: the
  Repeat has not failed, and says which pass it was in ("Stopped in pass
  2"). Stopped either way before any pass gave *Out* anything, nothing
  comes in, as of any step stopped: what the run before gave stays in
  *Out*, and the card says whose it is ("Stopped in pass 1 · results from
  14:02").
- **A step inside that fails** ends the passes, and the Repeat fails with
  it, saying which and in which pass ("Filter failed in pass 1: ...").
  Mended, the Repeat runs again: neither its own steps' failure (what they
  give lands on *Again* and *Done*) nor its own last run holds it or them
  back (workflow/run `whyNot`).
- **A step inside takes its entries** from *This pass* or a step inside.
  A later input of it - a *Reference*, *Restraints* - may take a set from
  outside the frame, read the same in every pass; a *Torsion restraints*
  step's *Reference* is never from inside the frame, which would change
  between passes.
- **Restraints held over passes** (the chemistry check's rule): an entry
  holds the rows of every pass up its own lineage - a minimisation inside a
  Repeat carries on the rows it held, in the numbering they were made in -
  and a torsion held in two passes is held at the later pass's row. With
  *Counted per entry*, an entry going round twice holds its first pass's
  rows at *From* and its second's at *From* + *Step*. Rows carried in
  another numbering (an Atom map inside the frame) are refused, never held
  on other atoms; each entry holds its own, never another's of the same ID.
- **A job taken up again** in a later pass is one whose every input - its
  geometry, its rows, its options - is the same as before: what changed
  from pass to pass is run again, and nothing else.

## Compound sets and conformer sets

![A set of conformers through a workflow](workflows/7-conformers.svg)

Conformers go through a workflow as any set does (decided):

- **A set holds entries**, each a structure, with what has been found of
  it: energies, corrections, populations.
- **A set is one of two kinds** (decided):
  - a **compound set** - each entry a compound of its own. What the
    chemist gathers into a set is one, always: two structures in a set
    together are two compounds, however alike; a file of many geometries
    read and gathered into a set
    is a compound set of many, not conformers because there are many;
  - a **conformer set** - entries grouped by the compound each is a
    conformer of (*a*, *b*...). It is made
    by the flow only: by *Conformers*, or by *As conformers* - the
    conversion taken on purpose, a step on the page like any other - and
    kept by the steps after them that keep their set's kind. So whether
    a set is a conformer set can always be read from the flow that led
    to it - with one exception (the maintainer, 2026-10-08): **a
    molecule whose frames a conformer search made** - Meno's own, *3D
    structures*, or a workflow's - is one compound's conformers wherever
    it is, as it says it is; a set the chemist draws round one is a
    conformer set, each molecule in it a compound, its frames its
    conformers. A file's many geometries are still many compounds -
    until the chemist says they are one compound's: *Frames are
    conformers* on a molecule's menu, or *Join as conformers* on the
    records of one compound selected (docs/WORKSPACE.md, *Frames taken
    as conformers*). Such a molecule is then one compound's conformers
    as a search's are; nothing is asked as a file is read.
  - **but an optimisation's or a relaxed scan's steps are no entries**
    (2026-10-22). Of a calculation's output that optimised, only the
    geometries the run converged on are entries: an optimisation's last,
    a relaxed scan's each point - as the program marks them, read by its
    program's own plugin. The steps on the way stay frames, to be
    looked at, never entries: before, a scan of 3 points opened as 21
    compounds, each with an energy, and a conformer set weighted geometries
    that were no minimum of anything. A point the run never converged on
    is an entry marked failed, not converged (*Failed*): an optimisation
    that never converged - one stopped at its first geometry too - gives
    its last geometry so, and says *Not converged* over it; a run stopped
    before its last point converged - an interrupted scan - gives the
    points it did, and that last one so, and says *Last point not
    converged*. It is seen and carried on, and never weighed: *Energy
    window* and *Populations* refuse it, saying why (2026-10-23; from
    2026-10-22 until then, it was no entry). Over each it says how many of its frames are entries: "4
    of 21 frames are entries (converged points)".
    A point worked out once more is one entry, not two: a Gaussian *opt
    freq*'s Freq link gives the converged point again, the same geometry to
    the last digit and the same SCF energy, marked new and done. Where the
    file says just that - that link's route optimising nothing - the
    link's point is the entry, the frequencies its own, and the one before
    it a frame: "1 of 6 frames is an entry (the converged one)"
    (2026-10-30). Anything else is left as marked.
    (A step's own optimisation was already one entry, its path: *Results*.)
  - **What is not known to be found is no entry either: never every
    geometry for want of a mark** (the review desk, 2026-10-22). Which
    are entries fails closed. No entry, and why, said over it as "No frame
    is an entry (...)":
    - a run that **ended with an error**, or **did not come to its end**
      (cut short, still running), where the program marks none - a single
      point too ("the run ended with an error", "the run did not come to
      its end"). A run that marks the points it converged on before it
      stopped keeps those, as above;
    - the points of a **rigid scan** or a **reaction path** ("points of a
      scan or a reaction path");
    - other geometries, more than one, none marked - an optimisation whose
      marks cannot be matched to its geometries, a dynamics run - and
      marks that are not one to each geometry ("convergence not stated in
      this file");
    - an XYZ file a program writes of an **optimisation's steps**, as its
      plugin knows it (`xyzSteps`) - by its name (xtb's `xtbopt.log`,
      ORCA's `*_trj.xyz`) or, renamed, by what each frame's comment line
      says: which converged is said in the program's output, not there
      ("convergence not stated in this file");
    - a workspace whose record of which are entries does not read ("which
      are could not be read").

    A geometry that does not read is left out with its own mark; each
    other keeps its own. A frame of one of these made a molecule of its
    own (a value set on it) keeps its being no entry, and why: it is that
    geometry. Left as before, every frame an entry: XYZ files that are
    ensembles by nature - a conformer search's (`crest_conformers.xyz`), a
    relaxed scan's converged points (ORCA's `.allxyz`) - and any file no
    plugin names as an optimisation's steps.
- **Steps work entry by entry**, or compound by compound where the kind
  says so: *Optimise* each entry; *Energy window* and *Populations*
  within each compound of a conformer set.
- **What a step sets aside goes out of its second exit**, a set of its
  own under the first, in plain view - never dropped, and never hidden:
  its count says how many it holds, and it can be wired on like any set.
  What the two exits hold adds up to what came in. A window made wider
  brings entries back from it on the next run. Its entries are the kind
  of set the exit says: *Choose one*'s rest, the conformers not chosen,
  is a conformer set still.
- **On the page**, a conformer set's compound is shown as one molecule in
  3D with its conformers as frames - the conformer set Meno draws today,
  its chip saying the entry, its energy and population; entries set aside
  are not among its frames - they are in the second exit's set. A compound set's entries are separate
  molecules, each its own.
- **One lowest** (the maintainer's ruling): where a step splits a
  compound's conformers between its exits - *Rank* into *The first* and
  *The rest*, a *Filter*, an *Energy window*, *Remove duplicates*' *Alike*,
  *Choose one*, any step with a second exit - the energies above of each
  part are told from the lowest before the split. So a conformer reads one
  energy above in every set it goes on in: propane-1,3-diol's *The rest*
  begins at 1.07 kcal/mol, and the first outside a window of 5 kcal/mol
  reads more than 5, never 0.00.
  - One function says it (utils/lowest) wherever an energy above is told:
    a chip and its bars, the energies copied, a set's table, what a
    conversation reads of a molecule.
  - The lowest is kept with the set (`zero`: its energy in hartrees, its
    number among its compound's conformers, and what worked it out) where
    the set is a part of its compound's conformers, or where that lowest is
    not one of its own; it goes on through each step after, a part split
    again included, and is saved and copied with the set. Any other set is
    told from its own lowest, of those that finished.
  - It is used only of energies the same program, version and level worked
    out (`energiesFrom`). A step that works out new energies keeps none of
    it, by the same method too: its set is told from its own lowest.
  - Sets put together again are told from the lowest of them: joined as
    conformers on the page, or one compound's from two branches in one
    step (*Merge*, or two wires into one input) - of one structure drawn,
    one stereoisomer, one calculation (entries `toldTogether`).
  - Where the lowest is none of the set's own conformers, what tells the
    energies says which it is: "Above the lowest, #10, not among these" -
    without a number where it was one of another set's.
  - A page saved before keeps what its sets say: an *Energy window*'s the
    lowest it was given, any other its own.
  - It changes only what is told: a later step that reads the lowest of a
    set - a sort, a second window, *Choose one* - works on the energies
    alone. Shares are as before, each set's own: none is shown of a part of
    a compound's conformers (`partOf`), so a compound the window splits
    shows none in either set, and one kept whole shows its shares over all
    of them.
- **A set's count says what it holds**: a compound set of molecules in
  3D, its compounds (*2 compounds*); a conformer set, its compounds and
  its conformers (*81 conformers of 2 compounds*) - so too a Repeat's
  *Out* whose molecules are all a search's conformers; structures drawn, or a
  Render step's pictures, how many (*3 structures*, *9 pictures*); a set
  with nothing in it, *Empty*; a step's exit whose step has not run, *Not
  run yet*. Its name is *Input* where the chemist made it, a second exit's
  its own (*Alike*), else what its step made, as its kind says it - an option's value in
  it where the kind says one (*Within 3 kcal/mol*, *Populations at
  298.15 K*). Structures placed from coordinates in a text make a set named
  for where they came from - the PDF's name and its page or pages
  (*made-up-si.pdf, p. 2*), the text's name, or *Pasted structures*
  (docs/FILE-IO.md, *Coordinates in a text*; 2026-10-15) - as is the set of
  a list of SMILES pasted (docs/EDITOR-2D.md, *A list of SMILES pasted*). Two clicks on a
  chemist's set's name change it, Enter keeping the new one and Escape the
  old; emptied, it is *Input* again. A step's set is named for its step.

## Running

### Starting and stopping

| From | What |
| --- | --- |
| A step's menu (right-click) | *Run* - this step, and first any step before it that has not run, has changed, failed or stopped, however far back, and every step on a way from one of those to this one; a step done on no such way is not run, however near - of a step of two inputs, the side done is left as it is |
| | *Run from here* - this step and every step after it |
| | *Stop* - while it is waiting or running: the whole step stopped, nothing of its run brought in (its jobs done are taken up again by the next run) |
| A step's log of several jobs (the text column) | *Stop this job* - the job shown, while it is waiting or running: it alone stopped, and recorded failed, "stopped by you"; the step goes on and brings in what its other jobs gave, that job's entries on its Failed exit, stopped (2026-11-06) |
| | *Show log*, *Show files*, *Options…*, *Delete step* |
| | *Don't keep raw outputs* - a step a plugin does: its jobs' files kept in the workspace's file are what they were given, what Meno read back and their logs (docs/FILE-IO.md, *A step's jobs*) |
| The menu on empty space | *Run all* - every step on the page that is not done - not run, changed, failed or stopped - and every step after one, in order; no other |
| | *Stop all* - while any runs: each stopped as by its own *Stop*; where jobs of theirs are done, how many, and that they are not brought in but taken up by the next run, is said beside it before it is pressed (`stopAllNote`) |

No key starts a run (decided: menus, at first). Steps run in the order
their wires give; steps that do not depend on one another may run at
once (*Several at once*).

**What a run made, shown.** *Run*, *Run from here* and *Run all* alike:
once every step the run ran has ended - those before it that it ran
first, and those a Repeat among them holds - the sets those steps made
are shown as what is put down is shown (WORKSPACE.md,
*Putting things down*): where they are not seen whole - past the window's
edge in a small window - the view eases along to take them in, or out as
little as needed; seen whole, it stays. Where a step of the run still
asks (*A step that asks*), its card and its questions are kept in sight
with what the run made, if the view takes both in at the scale it has;
if not, the view stays with the questions, which are answered next -
moved along only where they are not seen whole, and never out. It moves
only where the chemist has done nothing on the page since they pressed:
no press anywhere, no key (an edit, a menu, a card opened, a text written each take one), no
command chosen from the app's menu bar, no cut, copy, paste or drop, the
same things selected, the same tab in front, the view where it stood -
and nothing held or being written as the run ends. Anything done, and
the view stays where they have it, and nothing is said: what the run
made is on the page beside its step (workflow/runShown).

**An empty set** (2026-10-30). A step before it that ran well may give
nothing this time: a branch that took none, a last round of restraints
that held none. A step whose input is such a set ends at once, done, and
says what came in empty - its exits empty, nothing an earlier run put in
them left there (its molecules, a chart, a table, pictures), that run
kept among its runs: *Nothing came in*, or, of a
step of several inputs, which - *Nothing came into Molecules*, *Nothing
came into First and Second*. No job is started and no plugin asked, and
every step after it goes on the same way, so a chain of rounds runs to
its end however many rounds had nothing left to do. A step still fails
where its empty input is a set no step gave (one drawn by hand), or
where the step before it failed. A Repeat is asked of what comes into
it alone: its *Again* and *Done* hold what its last run left there, so one
that has run runs again. A port of a set of a PDF's compounds
that gives nothing - *To check* with every row answered, or the set's own
port with every row still to check - is such a branch, and the step ends
at once, *Nothing came in* (*A set that sets aside what is unsure*). A Merge whose other input is not empty
is not ended so: it takes that one's entries, as a Merge does, and the
rounds' rests merged with the last round's empty restraints are the
rests.

An exit so ended holds nothing, of no kind: it is never taken for the
kind it would give, nor for molecules in 3D because it is empty. A Merge sets the kinds of its two inputs against each other only
where both hold something, so a Merge of two branches that gave nothing
ends at once like the steps before it, and the direction a ConfoTS-type
template does not take after *Pass the side with fewer* runs to its end,
each step saying that nothing came in, while the two directions' saddle
points are merged from the one taken. *Pass the side with fewer* is not
ended at once either: where nothing came into one side, the other passes
(unless it is set to pass the empty side alone), its line saying so -
*Nothing came into Second: only First passed*; where nothing passes at
all, it fails - *Nothing came into First or Second: nothing passed* - for
no step after it would have anything to work on.

### States

![A step's states](workflows/5-states.svg)

| State | Icon and colour | What the card says |
| --- | --- | --- |
| Ready | none, grey words | *Ready* |
| Waiting | a clock, grey | *Waiting · 2nd* - its place in the queue. A step whose jobs are being readied and asked for says *Waiting* from the moment it is run, and can be stopped (`stepsReadying`); so does a Repeat, and a step inside one, whose turn has not come (*Repeat*) |
| Running | turning, the base colour | *Running 1:12*, going on by the second, or *Running · 7 of 81 · 62 waiting* - how many jobs have ended, and how many wait their turn still, where any do; of a Repeat, the pass, *Running · pass 2 of 3*; the log's last line under it (a Render step's: how far it is in Meno's own words, *Rendering 40%...*, never a line of its program's); a thin bar where the program says how far it is |
| Done | a tick, the base colour | *2:03 · E −42.108710 Eh* (its electronic energy), or *81 of 81*, or *23 kept* - how long, and the number the step is for |
| Failed | an exclamation mark, the attention colour | *Failed*; the line of the log that says why, where nothing was done, in the warning sign beside the card's top right corner - over the first exit's name where that takes two lines -, its words in the page's tip as it is pointed at (WORKSPACE.md, *A thing's notice*). Where some entries were, the step is done: *78 of 81 · 3 of 81 failed (2: not converged; 1: refused)* |
| Cannot run | an exclamation mark, grey | *Cannot run* where it would say *Ready* - its program found nowhere, or an option still needed - and why in the warning sign beside the card, as a failed step's |
| Stopped | a stop, grey | *Stopped after 0:31*; and, as nothing of a stopped run comes in, whose results stand under it, where any do: *Stopped after 0:31 · results from 14:02* (`earlierRuns.ts` `resultsFrom`). So too *Failed · results from 14:02*, where a run failed with nothing brought in |
| Changed | turning arrows, grey | *Changed · run again* - its options, or what comes into it (its atoms with their charges, radicals, isotopes and atom map numbers, their places, its frames), changed since its run; its results stay as they are. Not a structure that is only drawn another way (*Drawn another way*, below). So too a step an earlier version of Meno ran on a structure it read otherwise: which, and how, in the warning sign beside the card, three named and how many more - *Structure 2 is read as C10H10Fe now, C10H12Fe then* (docs/FILE-IO.md, *Files saved by earlier builds*) |

The time goes on by one timer for the page (`ui/controls/seconds`), which
stands only while something says how long it has gone on; as a second
passes, that line alone is drawn again (`pageGl/RunningClocks`).

The tip of the card's state says what the card has no room for - its line
whole, where the card cuts it or leaves its reasons out - and what the run
named; not again what the card says whole, nor how long it has run, which
would stand still there. None shows while a card is moved.

### A job that writes nothing

A program may go on running without writing anything more, and its step
then never finishes. So a running job's runner says when its program last wrote
anything - a line of its log, or any file or folder of its work folder
(`lastWritten`, src-tauri jobs.rs `last_written`; a work folder of more
than 5000 entries is not walked past them, and then nothing is said, never
a time older than a write it did not reach) - and where that is longer ago than
*Settings, Calculations, Say a job is quiet after* (minutes; 30 unless set,
`QUIET_AFTER_MIN`), the step's running line and its log's job chooser say
so: *Running · 3 of 12 · no output for 47 min* (the quietest of its running
jobs), *Job 4 of 12 · quiet 47 min* (in place of *running*: the chooser's
room is short). It is said only:
Meno never ends a job for it, since how long a program may rightly write
nothing depends on the program and its method. The chemist may end it with
*Stop this job*, beside the chooser. (The default, 30 minutes, is the
maintainer's choice, 2026-11-06.)

### The log

*Show log* opens the job's log in the workspace's column of texts (PR
#172), updating while the job runs - its last lines kept in view unless
the chemist scrolled up. A step's log is one text, *Optimise log*,
however many jobs it ran (the maintainer, 2026-10-28: a tab for each of
many jobs filled the column). Of several, it shows the first, and a
compact chooser in the column's header - *Job 2 of 12 · failed* -
shows another in its place, followed while it runs; the jobs and the one
shown are kept with the workspace (`TextOf.jobs`, `job`). Run again, it
shows the first of its new jobs. Only a job under way is followed: the
log of one ended - or of a workspace opened again, or of a step whose
results were cleared - is shown as it is, and never changes unasked, nor
leaves the workspace unsaved while another step runs; where nothing can
be read of a job's log, what its text shows stays. Looking at a log is
no edit: *Show log* - and another of its jobs chosen in the chooser -
leaves the workspace as saved, or as unsaved, as it was, and makes no
step to undo (Undo takes back the chemist's own last step, the log
staying open); the log is kept with the workspace at the next save made
for any reason. A log is a text of the workspace like
any other,
but with no sheet on the page: its step is its body, and it rises out of
the step's card into the column, and goes back into it as the column
shuts (docs/PDF.md, step 5).

### Results

![A step's results and its log](workflows/6-results.svg)

When a run is done, what it gave comes in as a result set to the right
of the step, wired from it (decided). Its molecules lie in rows, left to
right, each row as wide as the set's molecules need to lie about a
window's shape, 3 : 2 wide to tall - but never narrower than twelve bonds
- so that fitted to the view many read at a glance as a grid, not as a
column one molecule wide (2026-10-22). Two or three lie in one row as
before; from about five of a usual size, the set takes that shape. A set's ports
are reachable whatever lies over them on the page - a molecule's chip
beside its edge - being drawn over all of it.

- **Optimise**: each entry as optimised, its path as frames, the energy
  of each frame - what an optimisation read from a file shows today;
- **Conformers**: a conformer set - each compound's conformers, as its
  entries (*Compound sets and conformer sets*);
- **Energy**, **Frequencies**: the entries, each with its energy, or its
  vibrations and thermal corrections;
- **Energy window**, **Remove duplicates**: the entries kept out of the first
  exit, the rest out of the second;
- **Populations**: the same entries, with their populations;
- where compounds have one conformer each, so that a window or shares
  over them do nothing, *Energy window* and *Populations* say so after
  their line: "2 of 2 kept, on electronic energies · each compound has
  one conformer", or "1 compound has one conformer" where others have
  more (2026-10-22);
- **The window is the chemist's** (2026-11-05): *Energy window* sets
  none. Its field is empty until the chemist gives one, and until then
  the card says *Cannot run*, and its mark what it needs ("Give the
  window, in kcal/mol"), and the step does not run; run without one, its line says the same. Put down
  from Quick Add with none, its card opens at once with that field
  focused, so that the ask is seen as it is put down - as does any step
  that still needs a value of its options; a Conformers step's window for
  new conformers starts from Meno's (PLUGINS.md). Opened later, its card focuses the field
  too. No window
  has a basis that holds for every set of energies, so none stands as a
  default. The field gives a guide, not a default: at 298.15 K a
  conformer ΔE above the lowest weighs exp(-ΔE/RT) as much, 1/100 at
  RT ln 100 = 2.73 kcal/mol (`WINDOW_GUIDE`, workflow/kinds). Which
  energies it is on is below.
  - **A window of the chemist's own** may be kept in Settings,
    *Calculations*, under Meno's *Energy window*, where it is empty
    until given, with the same guide under it. Each new Energy window
    step starts with it, as each step starts with the options set there;
    a step's own window is then its own, and changing Settings later
    changes no step put down before with one. A step that holds none of
    its own - put down while Settings had none, or a template's - takes
    the one Settings keeps when it is next shown or run (decided: 17).
    *Clear*, beside it, empties it
    again: each new step then asks. It is the chemist's value, never
    Meno's.
  - A new step holds no window until one is given: an option with no
    default is never held, nor remembered in Settings, as a number that
    is none (lib/options `givenOnly`).
  - A step put down before this holds the window it started with (3
    kcal/mol) as its own and runs as before. Only one with no window of
    its own - made otherwise than on the canvas - asks for one.
- **Which energy** *Energy window* and *Populations* are on (2026-10-24):
  the free energy G where every entry has one and each compound's were
  worked out alike - the same temperature, pressure, solvent, program,
  method, basis and thermal treatment - and, for *Populations*, at the
  temperature it is asked; else the energy each entry carries. The line
  says which: "3 of 5 kept, on free energies (G, 298.15 K)", "1 compound at
  298.15 K, from free energies (G)"; the energies each carries named as
  their chips name them - "on energies from" the force field's name,
  where what made them names what their energies are from (a conformer
  search by a force field); "on electronic energies", read from a
  calculation that names its program or method; "on energies" alone,
  where nothing says what they are, or where the entries carry energies
  of more than one kind - never one kind said of energies of another.
  Where any entry had a G but it was
  not taken, why not: "from electronic energies (not free energies: a #2
  has none)", "(... a #1's G is at 298.15 K, not 350 K)", "(... compound
  a's differ in method: GFN2-xTB (a #1) and GFN1-xTB (a #3))". A G given
  with nothing of how it was worked out - no temperature, program,
  method - is said so: "on free energies (G), conditions not stated". On free
  energies a window refuses a saddle point, as Populations does: its G is
  no minimum's;
- **Energy window, from the lowest in each value of a property**
  (2026-10-31, for a cap on each product's transition states): *From the
  lowest in: Each value of a property*, and *The property* named -
  "product", "path". Each entry is kept where its energy is within the
  window of the lowest of those with its value; molecules as well as
  conformer sets. Its card says the window and what it is of ("within 10
  kcal/mol of each product's lowest"); its line which energy, chosen as
  above, each group's alike: "3 of 5 entries kept, on electronic
  energies · rest 2", the reasons counted only where any is more than
  being outside it. One without the property, or without an energy, goes
  out of *Outside it* saying so ("it has no product", "it has no
  energy") - never into a group, never left out unsaid; one outside the
  window says how far ("12.00 kcal/mol above the lowest of its
  product"). A saddle point is not refused here - which entries should
  be transition states is the chemist's to say - but a window means
  something only within one kind: a group of minima and saddle points
  together is set aside whole, saying so ("its product b holds minima
  and saddle points together"), as is one where an entry's kind is not
  known (no frequencies) beside those whose is; a group none of whose
  kind is known is windowed, its line saying "whether minima or saddle
  points not known". An entry that is no result (failed, not converged)
  is refused, named, as over compounds. Molecules have no compounds: over
  compounds each is its own group, as *Rank* takes them, so all are kept
  and the line says so ("2 of 2 entries kept: each molecule is its own
  group");
- **A conformer set keeps each conformer's thermochemistry**
  (2026-10-24): *Frequencies* on a conformer set runs a job for each, and
  each conformer keeps what its own job read - its free energy, enthalpy,
  zero-point energy and correction (`thermo.*`), each at its geometry, by
  what, at the temperature and solvation the program said, and its
  vibrations' frequencies - as its frame's properties: the molecule keeps
  one calculation, not each frame's. Its imaginary frequencies are kept
  frame by frame, a frame whose vibrations were worked out and has none
  "none", one never worked out "not computed"; where the output marks
  none imaginary but its table lists a negative frequency, that one is
  said - a table with one never reads as none. A program step on them
  later reads them again, or drops them, and a step that changes the
  structure or its charge or spin drops them (*Species* says so: "their
  thermochemistry was dropped"): never carried onto another geometry or
  species. A workspace saved keeps them all, the vibrations too: opened
  again, "none" is still none. (Until 2026-10-24 a conformer set dropped
  them: a Frequencies step on one gave nothing downstream.) A set of one
  conformer keeps its calculation whole, so that its menu lists its
  vibrations as an output's opened does;
- **And its own motions** (`utils/motions`): each conformer keeps its
  vibrations' displacements with their frequencies (the property `modes`
  beside `vibrations`), and *Vibrations* in the set's menu lists and moves
  those of the conformer in sight. They stay with it through *Rank*,
  *Filter*, *Energy window* and the rest, in rows taken out of a table, in a
  copy, and where outputs are joined as conformers, each atom's with the
  atom where its file lists them in another order. Each vibration is kept
  with three decimals of its largest number: programs write theirs at
  lengths of their own, and only how far atoms go beside one another is
  read. No atom is then more than 0.0006 Å from where every decimal would
  have it, at the 0.3 Å a vibration is shown at. They add 2.7 MB to the file
  of a set of 20 conformers of 50 atoms, growing with the square of the
  atoms; a set whose motions would add more than 20 MB keeps its lowest
  conformer's, every one's frequencies still, and its mark says whose
  ("Motions kept for conformer 3 only"). A set saved before they were kept
  opens as it was: its frequencies listed, nothing moving;
- **As conformers**: the same entries, as a conformer set, all of a
  compound's in one atom order.

**One compound, one atom order.** A conformer set comes out as one
molecule for each compound, its conformers its frames: one list of atoms,
one of bonds, and a list of places for each frame. So the conformers of a
compound have to have their atoms in one order, and records of one molecule
need not: another program, or another drawing, lists them otherwise.
*As conformers* (`workflow/compoundKeys.ts` `asConformers`, `workflow/renumbered.ts`
`asFirst`) matches each entry with its compound's first
(docs/ATOM-MAPPING.md, *One compound, its atoms in another order*) and:

- an entry already in that order is passed on as it came, also where its
  bonds are written another way that is the same structure: a nitro group's
  double bond at its other oxygen, an amidinium's at its other nitrogen. An
  acid's C=O at its other oxygen is not, its O-H hydrogen listed or not: that
  entry is in another order. At a centre whose
  neighbours change places by themselves (five neighbours, seven and more, a
  T-shaped or seesaw main-group atom) the list's own order is kept;
- one that lists a CH2's two hydrogens, or other equivalent atoms no turning
  about a bond exchanges, in each other's place is in another order, and is
  matched anew as a whole: listed so in one geometry, these change places and
  no other atom does; in another conformer other equal atoms may too, where
  the entry lies nearer so;
- another is renumbered: each atom keeps its place in space and takes the
  first's number - of equal atoms, the numbers that lay the entry nearest the
  first, so that one geometry listed in another order is one conformer to
  *Duplicates* -,
  and everything the entry keeps by atom goes along
  (`entryRenumbered`, the one way *Atom map* does it too) - lists by atom, a
  vibration's modes, restraints, measures' names, stereo elements and
  labels, the drawing's atom each is, the atoms its mirror image swaps,
  the atoms a run held, its calculation's results. A result that numbers
  atoms in words of its own, and the files the results were read from,
  are left behind. Its bonds are written as the first's, so that a ring
  drawn in the other Kekule structure is no other molecule; its numbering
  is said as *Atom map* says one, so that restraints made in the old order
  are not held on what are now other atoms. The step's line counts them:
  *1 compound · 2 · atoms of 1 put in the first's order*;
- one whose match is not certain is not guessed: the step makes no set and
  says *Compound a: which atom of entry 2 is which of entry 1 is not certain*,
  and why;
- one with too many ways to match its equal atoms to try them all, as many
  solvent molecules in one record have, is put in the first's order rightly
  by its bonds and its centres, and the line says that it may not be the
  nearest: *1 entry has too many ways to match equal atoms to try them all: a
  nearer one could be missed*. *Atom map* says the same;
- one that would lie nearer with a metal's three ligands, or four twisted
  ones, the other way round keeps them as they stand, and the line says so:
  *1 entry would lie nearer its compound's first with a metal's ligands the
  other way round: kept as it stands*;
- one listed in the first's order with a centre that no order has as the first
  has it is left as listed, and the line says so: *1 entry has a centre or
  double bond the other way round than its compound's first: atoms left as
  listed*. One whose double bonds are where the first has single ones, as the
  two forms of a cyclooctatetraene, however its atoms are matched, is not
  certain, and no set is made.

The page goes on while the step works, inside one large record too, and Stop
is heeded there; and while it still asks which stereoisomer each entry is,
which it is shown to do once that takes a quarter of a second.

A set made before this and saved keeps its places as they were: run the
step again.

They are calculation results as Meno knows them: the frames chip,
pointing at atoms, the lists. Each exit's set feeds the next step.

A step of Meno's own can also give structures drawn, in 2D (*Structures
drawn as results*, below): its exits' sets then hold structures on the
page, each as the step drew it, and feed a step that takes structures
drawn - *Conformers* - as a set the chemist drew does.

**A large result set** (2026-10-21, docs/WORKFLOWS-FOUNDATION.md, *What a
set shows*): up to 50 molecules in 3D are laid out on the page, as above -
counted as the page would draw them, one for each molecule or conformer
set, never by their frames: 3 compounds of 200 conformers each are 3
molecules on the page, each with its frames chip. An exit that gives more
- a search's 118 compounds, or what Remove duplicates set aside - puts none of
them on the page: its set holds them itself, in the step's order, and its
frame shows them one at a time (below). The steps after it
take them from there, a run kept keeps them, and the workspace's file
keeps them, with the outputs they were read from - or, with *Don't keep
in the file*, only their count and hash. Opened from a file, a molecule
of theirs that does not read is left out and counted, and the frame says
how many ("51 compounds · 2 not read") until the step runs again; saved
again, the file says so too. So does a step's earlier run kept with the
file, on its row of the step's card - what all its exits held - and in
each exit's set once it is shown again. Its molecules are on no page,
so deleting the set deletes them: its menu says so, in words, last
("Delete set and the 118 molecules it holds"), before it happens
(2026-10-22, 2026-11-11). Deleted by the Delete key, or in a selection, it is
asked about first, as a step running is; a cut leaves it in place, since a
copy does not carry its molecules, and says so (*What a cut and a Delete
take*, below).

**Its frame shows one at a time** (2026-11-11; it was a summary card
before, docs/WORKFLOWS-FOUNDATION.md, *What a set shows*): the frame holds
the molecule it shows and its chips, and nothing else - no grid of a sample,
no chart, no empty room. Its tab keeps the count ("Optimised - 118
compounds"; "600 conformers of 3 compounds", as its exit's chip says it too), and beside it *Open as a
table*. Any set's name and count stay inside its frame, clear of that button:
where it is too narrow for them the name is cut first, then the count, and the
page's tip over them says both whole (pageGl/frameParts `tabInside`).
- **A stack chip**, as a stack's on the page (docs/WORKSPACE.md, *Stacks*): which of how many
  ("3 / 118"), and the molecule's title - of a conformer set's, its
  compound's letter - clicked, a slider through them. Going over to another
  is the stack's own motion: the one let go of towards the viewer, the next
  up from behind. A conformer set's molecule keeps its own frames chip,
  under the stack chip, with the program line (program, method, phase) when
  it is opened.
- **A view of the set**, not a molecule of the page: it can be turned by a
  drag across it and pointed at, but it is not selected, moved or deleted,
  since it is on no page. Which one is shown is the view's, not a step of
  the history (as a stack's is); a turn goes on to the next as a stack's
  does. The file keeps it, with the set.
- **The frame's size** is that of the largest molecule it holds - of the
  first 500, where it holds more - with its chips, set when the step runs
  and not changed as the stack goes over. A set not run again keeps the
  frame the chemist gave it.
- Structures drawn, held in a set (*Structures drawn as results*), say
  how many in their frame, as they did; they are drawn one at a time by a
  later change.

*Open as a table*, on the set's menu or in the line of its tab - and on the
menu of two compounds or more chosen, all drawn or all in 3D, under *Use as
input*, whose set it makes in the same press (`tableOfFrame`) -, reads them in
the column beside the texts and PDFs, a tab of their own named as the
set is (2026-10-21) - of a small set laid out on the page as of one held
off it. The column opens as wide as the table's columns are, up to three
quarters of the canvas (`utils/texts` `columnWidthFor`, told by
`workflow/columnsNeed` before the table is first painted), and stays so
while it is read; past that they go on to the right, a fade saying so:
- A row for each entry, in the step's order: its place; in a conformer
  set its compound's letter and its number among that compound's
  conformers; its name, where any has one - its own, or the one a list
  pasted or a file gave its compound; its energy in hartrees; in a conformer set its
  energy above its compound's lowest, in kcal/mol, as its chip tells it
  (*One lowest*, above; the line at the top says which where it is none of
  the rows'); how many equal forms it
  has beside the others of its compound (*Alike*; *How much a conformer
  counts*, below), where they differ or a count was given; and *From*,
  what worked its energy out ("not stated" where nothing says). Its *Share* of its compound,
  in per cent, is shown where the molecule's chip shows one, and is the same
  (`sharesOf`): the one the step that made the set gave it (*Populations*), or
  else by its energy at 298.15 K, which the column's head says in its tip. So
  a part of a search has none, nor a set copies of one conformer may be in
  (*No shares while copies are there*, below).
- **A column for each property any entry has** (`foundColumns`), after
  those, its unit in its name; an entry without it has an empty cell, and a
  property none has is no column.
  - *Converged*: the run that ended at the entry's geometry ("optimisation
    with restraints held"). *Held*: what that run held, in words, atoms from
    1 ("distance 1-2 at 1.5 Å; atom 3"). Both are of the geometry the entry
    has now: a geometry changed since, or a run that failed, has neither.
  - *Restraints*: those the entry carries for the next step; "minimised with
    restraints" where a *Minimise with restraints* held some and left none
    with it; "made before Atom map numbered it anew" where they are of
    another numbering of its atoms.
  - *G*, *H*, *ZPE* and *G − E*, in hartrees; how many *Imaginary*
    frequencies, and its two largest, in cm⁻¹. Then every other property of
    its record, under its own name (an RMSD in Å, a score).
  - One worked out in more than one way is a column for each, named for what
    tells them apart ("G · 298.15 K", "G · 350 K"), as *Molecules seen as a
    table* does (lib/table `propertyColumns`).
  - A list or a table within an entry is no column; the line at the top
    counts these, and says which on hover.
- **A row that did not finish says so** in its *Failed* column - the
  failure in words ("not converged", "refused"), or "not known if
  finished" where its file's record of which frames failed did not read -
  and its energy above is blank: the lowest is taken among those that
  finished alone, and the line at the top says so ("ΔE above the lowest of
  8 that finished; 2 not counted"). An SD file written of such a
  frame carries a *Failed* field beside its energy (2026-10-23).
- Pressing a column's name sorts by it, again the other way; rows with no
  value go last. Only the rows in view are drawn, so 1,000 scroll as 10 do.
- *Copy* copies the rows chosen, *Copy all* every row, as sorted: the
  columns' names, then a line for each row, a tab between cells. A number is
  copied in full, not cut to the decimals shown, its minus a hyphen, so that
  a spreadsheet reads it; *ΔE* and *Share* are copied as they are shown.
- Rows are chosen as in a list (a click; ⌘ or Ctrl to add or take one;
  Shift for those between, as sorted). *Put on the page*, where the set is
  held off the page, puts those chosen beside the set as a set of their own,
  "From" the set's name, in the set's order: each one geometry with its
  name, its energy and what worked it out, and of its calculation only what is of
  that frame. A compound's
  conformers chosen stay one conformer set, so that the new set counts
  them as the step's did ("5 conformers of 2 compounds"). Where some of the
  compound's conformers are left out, the set is a part of a search
  (below), its energies above told from the lowest of the set they were
  chosen from. A part a page saved before holds, which does not say that
  lowest, shows none in the table: it may not be among them. All of a compound's conformers chosen are
  the whole set, its shares with it.
- The tab closes as a text's does, and goes when its set is deleted. It
  is the view's, not saved with the workspace.

**A part of a search** (decided 2026-10-21): a conformer set's chip shows
each conformer's share of its compound - as a *Populations* step worked
it out, or else by Boltzmann at room temperature over its frames. Over
only some of a search's conformers, such shares would be worked out again
over those alone, and are not the compound's populations. So a molecule
that is only a part of a search's conformers, or one of them, is marked
so (`partOf`), and its chip shows no shares:
- those chosen from a set's table, some of a compound's left out;
- what an *Energy window* splits from a compound, in either exit (a
  compound all within it is whole);
- what *Choose one* chooses from several conformers, and the rest;
- the copies *Remove duplicates* takes out of a conformer set (*Alike*). What it
  keeps is the compound as it came, its copies merged into those kept -
  whole, unless what came in was a part. Out of a compound set, the
  copies are of a structure there twice, of no search, and not marked;
- a compound split by failures: of a step a program does on a conformer
  set - an optimisation of each conformer - what it did of a compound some
  of whose conformers failed, and those out of its *Failed* exit (a
  compound all done, or all failed, is whole; a search's conformers are
  found anew, whole);
- whatever any step makes of a part: an optimisation of it, a step of
  Meno's on it, *As conformers* grouping it with others.

A conformer search run from one of them finds the compound's conformers
anew, whole. Shares a *Populations* step worked out are always shown: it
says at what temperature, and they are of what it was given - given a
part, it says that too, for they are not the compound's populations ("1
compound at 298.15 K, from electronic energies · shares over the 5
conformers given, part of a search"), and which energy (*Which energy*,
above). (Until
2026-10-21 Meno showed shares worked out again over what these steps
kept.)

**No shares while copies are there** (the maintainer's ruling). One
conformer several times in a set, each copy weighed apart, would have a
share for each time it was found, which says how the search went and not
how much of it there is. So while copies of one conformer are in a set, no
share of it is given; its shares come after *Remove duplicates*. A set with
no copies has nothing to take out, and its shares are shown - a program's
own populations as it gave them.

Whether copies are there is measured, wherever the set comes from. A set of
conformers whose geometries are new to the page is marked to be asked of
(`mayHoldCopies: "ask"`): a search's, an optimisation's or that of any step
that moves atoms, frames taken as conformers, single molecules put together
as conformers, those kept or chosen from a set with copies, and every set
of a file of an older form (docs/FILE-IO.md). The page measures it by
itself, off its drawing thread (workflow/copiesWatch), by the measure of
*Remove duplicates* - all atoms within 0.01 Å RMSD (workflow/sameConformer) -
and ends at the first two alike (workflow/copies `copiesAmong`; 5,000
conformers of 62 atoms with no copies among them, half of them mirror images
of the others: 0.14 s, measured). Copies there: the mark is `true`; none: it
goes. The answer is learnt of the document and not done to it: no step to
undo, the past states with it, the workspace as saved as it was. It holds
for the frames it was measured of and no others: two conformers optimised
into one after *Remove duplicates* have no share until it is run again. What
*Remove duplicates* keeps is not asked of (compared in each value of a
property, only where all of a compound's conformers have one value: else a
conformer may be there once for each). The page's own 3D structure keeps
each conformer once as it is made, and has no mark.

Until the answer is there no share is given and nothing is said of copies;
then the share eases in. A step that weighs a set still to be asked of
measures it first, by the same function, and refuses it only for copies it
finds: a search wired to *Populations* runs through where it made each
conformer once. While copies are there, each place asks the one rule
(workflow/copies) and says the same words, "copies of one conformer are
among these: shares come after Remove duplicates":
- the set's chip says its number and energy alone ("1 / 100 · 0.00
  kcal/mol"), the page's tip over it says why, shut, and its details,
  opened, and its Copy; *Copy energies* has no column of shares;
- a set's table keeps its column of shares, empty, and the column's head
  says why in its tip;
- *Paleness by share* is on the menu, not to be chosen, saying why;
- *Populations* and *Ensemble energy* refuse the set, saying why;
- *3D results onto structures* gives no share among isomers where the
  conformers of one of them are such a set, saying why in its place.

**How much a conformer counts** (the maintainer's ruling). A conformer's
share goes by its energy and by how many forms there are of it, its atoms
told apart. One that can be turned to lie as it lay in s ways - its
rotational symmetry number - has 1/s as many as one of no symmetry, and its
mirror image is as many again: the rotational partition function of a
molecule is that of its atoms told apart, over its symmetry number (D. A.
McQuarrie, *Statistical Mechanics*, University Science Books, 2000, chapter
8). Pentane's tt, tg, g+g+ and g+g- are 1, 4, 2 and 2; cyclohexane's chair 1
and its twist-boat 3; hexane's ten conformers 27 in all, the ways its three
bonds can be turned. At 298.15 K, 0, 0.6, 1.0 and 2.8 kcal/mol, pentane's
four are 35.2, 51.2, 13.0 and 0.6%.

One rule for every share (lib/boltzmann `weightsOf`): each conformer weighs

  count x (sigma held / s) x exp(-E / R T)

- *count* is 1, or 2 where its mirror image is counted in. Both hands kept,
  each an entry, count 1 each: the two together are what they are counted in
  as one.
- *s* is its own symmetry number: in how many ways its geometry lies on
  itself, turned alone, within the 0.01 Å over all atoms that says two
  conformers are one (workflow/sameConformer `ontoItself`). Water 2, ammonia
  3, methane 12, ethane 6, benzene 12, ferrocene 10; one atom, and a linear
  molecule of unlike ends, 1; a linear one of like ends 2. A way that takes a
  mirror is none: g+g-, whose one symmetry is a mirror plane, has 1.
- *sigma held* is the symmetry number its energy has in it already: 1 for an
  electronic energy, a force field's or an enthalpy, which have none; for a
  free energy the one its program used (`by.symmetryNumber`, *Rotational
  symmetry*, above). So a G worked out with each conformer's own number, one
  worked out with 1, and one whose program took another all come to the same
  shares. Where a G does not say which it used, it is taken as holding each
  conformer's own, so that nothing is changed, and where any conformer has a
  symmetry the step's line says so: "G's symmetry number not stated: taken as
  each conformer's own".
- **A count a search gave itself** (CREST's degeneracy) stands as it is, with
  no factor: its rotamers alike were counted as it came upon them. The
  conformer keeps whose count it is (`countsFrom: "search"`).

It is asked in every place that weighs: the chip and its bars, the set's
table, *Paleness by share*, *Populations*, *Ensemble energy* (R T ln of the
same sum), *3D results onto structures* (isomers beside each other by the
same rule). A program's own populations, and those a *Populations* step
worked out, are shown as they were given.

The table's *Alike* gives the counts of a compound's conformers beside each
other, count / s in the smallest whole numbers, or a search's own as it gave
them; it is there where they differ, or where a count was given.

Each number is worked out once for a geometry and goes with it
(`symmetryNumbers`): in the set it is in, in what a step keeps of it, in a
part chosen of its table, in the file. *Remove duplicates* works it out as
it compares conformers; else it is measured with whether copies
are there, by the same function and at the same time, off the page's drawing
thread (workflow/copies `measuredOf`; 200 conformers of 68 atoms 15 ms, 1,000 of
tri-tert-butylphosphine 10 ms, one chain of 19,000 atoms 2.6 s, measured). Until it is there no share is given, never one
that is changed after: the chip keeps the room for it, the table its column.
A geometry a step moved is measured anew, and a molecule edited by hand, or
several joined, start with none. The page's own 3D structure has its numbers
with its conformers, found where each round of its search is made the page's
(chem/pageConformers), so that its shares grow with it as its search goes
on - but where the drawing says more of its atoms than the search's answer
does (an isotope, a coordination bond, a ring held by a metal): those are
measured of the molecule as its search ends.

The turns are found from where the atoms stand, not by listing the ways the
molecule maps onto itself, which three tert-butyls make 1,296 of and a
metal's three PPh3 663,552: a turn is said by where it takes two atoms that
stand on no line with the middle, each to an atom of its kind as far from
the middle, and as far from each other. Each such turn is laid over all the
atoms, and counts where every atom comes onto one of its own kind, every
bond onto one of its order, and all lie within the 0.01 Å
(`Sameness.turnsOf`). So the size of the molecule and the number of its ways
set no limit: tri-tert-butylphosphine's propeller 3, tetrakis(trimethylsilyl)silane
12, buckminsterfullerene 60.

One limit: a geometry not settled to within 0.01 Å of its symmetry counts
as one without it.

Meno's own steps take no time to speak of and are done at once, all but
Remove duplicates (2026-10-14) and As conformers. Thousands of conformers
alike take the first seconds, and hundreds whose atoms are each listed in
another order the second, so each works in turns that let the page go on.
Its card says it is running, and how many of its entries it has been
through, and its results
go in at the end as one edit. Stop, from its menu, gives it up at its
next turn ("Stopped after m:ss"); where what comes in changes meanwhile
(an edit, an undo, its set deleted), the results are of what came in when
it started, and it says so, changed, to be run again. Remove duplicates
lays a conformer only over those kept that could be alike: their radii of
gyration, and each atom's distance from the middle, within the RMSD asked.
Those are bounds the RMSD never falls below, so it keeps what laying each
over every one would.

Run again, a step replaces its result set's entries with the new run's,
gliding to where they now are; earlier runs are kept in the step (*Runs*,
under its options: when, with what options, how long, the number it
gave), and one can be shown again.

A result set is laid out for the 3D look its molecules are drawn in.
When a bigger look is chosen - a molecule switched to its other look, or
another look in Settings - the frame is its molecules' room as they are
drawn (*A set holds its members*). Where they come to lie over one
another they are laid out again, as a run in that look lays them out
(decided, 2026-10-13) - or, where that would reach over what stands
beside the set (the next step's card), in rows as wide as the set was,
the set growing downwards. The frame and the molecules glide there
together, and nothing is left over another. A chemist's own sets are
fitted to their members the same way, without laying them out again. A
molecule switched is one step to undo, with its set; a look
chosen in Settings is not a step of the workspace, and lays out the
states an undo goes back to as well.

### The structures of a set cleaned up

*Clean up its structures*, on the menu of a set that holds structures drawn
on the page, lays out those and no others: a page may hold several sets, and
structures in none. Ctrl/Cmd+Shift+K does the same with the set selected - by
a click on its tab, or with other things - and with the pointer on its tab
and nothing selected (`chem/cleanUpAsked` `askedByKey`).
- What is selected comes before what the pointer is on, as for a structure.
  Several sets selected are all cleaned, and with atoms or bonds selected
  too, those as ever: a structure in no set, partly selected, by its part. A
  set that holds no structure on the page - molecules in 3D, a large
  result - has no such row, and the key on it moves nothing: never the page
  round it. Nor with only a step's card selected, an arrow or words: the key
  then cleans the structure the pointer is on, or nothing. The whole page is
  cleaned with nothing selected at all.
- The key stands beside the row where it does just that; not where something
  else is selected, which it would clean.
- The structures stay the set's, in its order and each with what is known of
  it; the frame is fitted round them as after any other change of them, and
  one undo takes it all back.
- The page is free meanwhile: the structures are laid out off its thread, a
  few at a time. A Clean-up - this or any other - that takes over a second
  says so at the page's corner, *Cleaning up* with its time and *Stop*, which
  ends it there and then with nothing moved. A structure edited meanwhile
  stays as it was made, the others cleaned; what cannot be laid out is left
  as drawn and named, the others cleaned (docs/EDITOR-2D.md).

### Minimise with restraints, by Meno

Meno minimises by itself, with nothing added, in the app and on a page in a
browser alike (`minimised.ts`; the field and the way down, ARCHITECTURE.md,
`chem/forcefield`):

- **The force field** is MMFF94, MMFF94s or UFF, as the step says; MMFF94
  unless another is chosen. A molecule MMFF94 or MMFF94s has nothing for - a
  metal's bond, boron, an unpaired electron - goes by UFF, the whole of it:
  never two fields in one molecule, and one for all its conformers, as the
  field depends on the atoms and bonds alone (ARCHITECTURE.md, `fieldFor`).
  Only what is no structure, an R group or a dummy atom, goes out of *Failed*
  for its atoms, saying so - and a molecule whose bond orders nobody knows
  (*Bond orders unknown*: a metal complex out of an XYZ file), as each would
  stand for a single bond, a shape it does not have. *Bond orders from
  SMILES* or *Estimate bond orders from distances* gives them.
- **Which one did it is said**: on the step's line, how many went by UFF
  though another was chosen ("2 of 2 · 1 by UFF"); in what the molecule says
  of how it was made, why and at which atoms ("UFF: MMFF94 has no atom type
  for boron with a bond (B1)"); and with its energy, as every calculation's
  method is, so that a set's table names it in *From*, and a table made of
  the set has a column of energies for each. Energies of two fields are two
  methods': *Rank*, *Relative*, *Populations* and *Remove duplicates* never
  put them in one order (lib/nodes `workedOutAs`).
- **What UFF is good for** is shapes, not energies: its numbers are made by
  rule from a few of each element's own, for structures. A metal's bond is
  about as long as the two atoms' radii make it, shorter by its order as
  drawn: a metal's to a carbonyl comes out up to 0.1 Å too long where the
  carbonyl is drawn C≡O, and up to 0.2 Å too short where it is drawn M=C=O.
- **A ring, a chain or a double bond a metal holds at its middle** (`centres`)
  is given to the field so: each of its atoms at one distance from the metal.
- **What is held** is what the *Restraints* wired in say: distances and
  torsions by their strengths, atoms fixed, which do not move by a digit. A
  row to be held exactly is refused.
- **Where it ends**: where no part of the gradient is over 1e-4
  kcal/mol/Å, in at most the steps given, 5000 unless set. One not at rest
  by then goes out of *Failed* as far as it came. That the end is a minimum
  and no saddle is not checked.
- **Its energy** is the field's own at the places reached, the restraints'
  not in it; the largest distance and torsion missed stand with the
  molecule, and how many of MMFF94's numbers its own rules made.
- **An entry whose stereochemistry changed** - a centre turned inside out, a
  double bond turned over, an allene's ends drawn into one plane, which no
  force field hinders - goes out of *Failed*, saying which atoms. How the
  bonds of a metal lie round it is not looked at.
- **Off the page's thread** (`lib/calc/minimisers`): one entry to a worker,
  as many workers as the cores Settings, *Calculations*, gives a job where it
  gives a number; where it gives none, one less than all jobs may use - than
  the computer has, unless that is set - so that one is the page's. The
  results come in together, in the order the entries came, however the workers ended.
  *Stop* ends those at work, and nothing is brought in.

### Restraints wired in

A step that may hold restraints - *Conformers*, *Minimise with
restraints*, *Optimise*, *Path search*, *Optimise to a saddle point* - has
a *Restraints* input,
where wanted: wired, it holds the rows of the restraints tables that come
in (*Restraints*, STRUCTURE-STEPS.md), each molecule those made for it; none
wired, it holds none (2026-11-11). This replaced *Hold its restraints*, the
card's choice to hold what an entry carried: a step of a page saved with it
set to atoms fixed is refused, saying so, until a table of them is wired in.
A card of four inputs - *Optimise to a saddle point*'s - is one port's step
taller than the rest, its inputs a plain list down its left edge, each named
(*Exit ports*).

- **Matched on an ID a step wrote** (WORKFLOWS-FOUNDATION.md, question A),
  never by lineage or place: each row names the property it was made for
  (`on`, a Tag's ID, which rides on through the steps after) and its value
  (`for`); a molecule takes the rows whose property it has with that value.
- **Every round's rows**: several tables may come in, and a molecule takes
  its rows from all of them - case F's rounds each start again from where
  the restraints were first held, so round 2 holds round 1's rows too. Two
  rows holding the same atoms as the same kind and unlike: the row of the
  table whose step comes after the other's in the flow is held - the later
  round's - and the line says how many were taken over. Neither step after
  the other, or two of one table: the molecule is refused. Where a table
  lies on the page decides nothing.
- **In the numbering they were made in**: each row says the numbering its
  molecule was in (*its own*, or the maps *Atom map* numbered it anew by),
  with a key in brackets: the key of the last map's references, or of the
  molecule's own atoms and bonds. A molecule numbered anew since is
  refused - "its restraints were made before Atom map numbered it anew" -
  never held on what are now other atoms. One numbered as the molecule the
  rows were made for is in that molecule's numbering, and is held: rows
  made on a reaction's reactant hold on a product *Atom map* wrote in the
  reactant's numbering, as both keys say. A molecule numbered as one
  reference takes the key of the numbering that reference is in: a
  product's conformer numbered as the product, itself in the reactant's
  numbering, is in the reactant's numbering too, and the reactant's rows
  hold on it. Numbered as several references together, the key is of
  their atoms and bonds.
- **Nothing silent**: a molecule no row is for is refused ("no restraints
  made for it"), and so is one a row names an atom it has not; rows for no
  molecule that came in are counted on the line.
- **Nothing to hold**: a molecule whose table's step looked at it and found
  nothing to hold - as a coordination table does for a reaction with no
  coordination bond - goes on holding nothing, and the line says "nothing
  to hold" (the maintainer, 2026-11-13). So it does where the table holds
  rows for another molecule - one species of a reaction with a
  coordination bond, another with none - and the line says how many ("1
  entry with nothing to hold"). The table says which molecules those are,
  a row "nothing to hold" for each (STRUCTURE-STEPS.md, *Restraints*). A
  molecule the step refused - no ID, an ID another shares - or never saw
  is refused as ever, however empty the table: a restraint asked for and
  not made is never passed over. One
  with a double bond its reference has cis, where 180° is asked, is no
  "nothing to hold": something was found that cannot be held so, and it is
  refused.
- **Every table speaks of it**: with several tables wired in, a molecule is
  taken on only where each of them has a row for it or says it has nothing
  to hold. One a table's step refused, or never saw, is refused, and the
  words say which table ("no restraints made for it by Torsion
  restraints"): never taken on holding another table's rows alone. Case
  F's rounds pass, each round's step seeing every molecule its
  minimisation takes.
- **As its plugin holds them**: each plugin says what it holds (PLUGINS.md,
  `steps`, `restraints`) - its program may hold more than the plugin sends:
  distances and torsions by a strength, or exactly; atoms fixed. A row it
  does not hold is refused per molecule before anything is sent, in words
  of the plugin ("The xtb plugin holds no distances: distance 1-2") -
  restrained never held exactly, nor the reverse.
- **Atoms fixed, checked**: each atom held must end within 1e-4 Å of where
  it stood, as its program gave it back - far above what the programs'
  printed coordinates round to, far below any step an optimisation takes.
  One that moved fails the entry ("Atom 3 moved though held"). Its
  calculation's line says them ("atoms 1, 4, 7 held"), and how it
  converged: "optimisation with atoms held".
- **Distances and torsions held exactly, checked**: where a run that said
  it converged ended, each must be at its value, on the same basis as an
  atom held - a distance within 1e-4 Å; a torsion within the angle
  through which moving an end atom 1e-4 Å turns it, 1e-4 Å / (r sin θ)
  in radians, r the end bond and θ the angle at the inner atom, of the
  nearer of its two ends - about 0.0056° for H-C-C-H at 1.09 Å and 110° -
  compared the shorter way round, so that 179.999° and -179.999° are
  0.002° apart. One that is not fails the entry, saying where it ended ("Torsion
  1-2-3-4 ended at 59.980°, held at 60°"); a torsion three of whose atoms
  ended in a line - a bond angle within 1° of 180° or of 0°, the guard a
  torsion is refused by as it is made - has no angle to hold, and fails,
  said so: the same 1° bounds a torsion going in and coming out, as
  within it nearly any angle would pass. How it converged:
  "optimisation with restraints held", with the rows it held and any
  atoms held besides. The step's line says so after its time and
  energy ("with restraints held"), as it says "with atoms held" where
  any converged with atoms held alone - one rule, restraints first, so
  that it is seen without opening the set. A run not converged is said
  so, as ever: it may have stopped short of a value it was making for.
- **No stationary point**: an entry optimised with atoms held, or with a
  distance or torsion held exactly, is refused by what takes one -
  Frequencies, Populations, Energy window, Choose one, Remove duplicates'
  ranking, Barrier - saying what it held, until it is optimised free of
  them. It is stationary only on the surface those constraints leave,
  even where a row happens to sit where the molecule would rest: Meno
  cannot know that without its gradient.
- **Where they were first held** (`start`) stays on what a minimisation
  gives, for the next round to start from; the rows themselves are not
  carried on - the next step holds what is wired into it.

### Solvation as asked

A step's options may ask for a solvation - xTB's and CREST's solvent, say.
What each of its jobs gives back says the solvation it ran in, as the
program's output says it (PLUGINS.md, *What an energy was worked out
in*). Meno holds the two together, whatever program ran the step: an
entry whose output says it ran in another solvation than the one asked -
in the gas phase where a solvent was asked, or in another solvent - goes
out of the step's Failed exit, refused, saying both: *It ran in
ALPB(acetone), not in ALPB(water) as asked*. An output that does not say
its solvation is not held to it; its calculation says the solvation was
not stated, as it does anywhere (2026-11-04; before, each plugin that
read its solvation refused such a run itself, the whole job at once).

Meno knows no program's options. A step's manifest says how they ask for
a solvation, in the words its program says one it ran in (PLUGINS.md,
`solvation`): xTB's and CREST's, `ALPB({solvent})`, none where the
solvent is *None*. The two are the same where they are the same words,
in any case, or where what the output says begins with what was asked and
says more after a comma - xtb's *ALPB(water), reference state gsolv [1 M
gas/solution]* is ALPB(water). A step whose manifest says no solvation
is not held to one.

### Several at once

- **Jobs run as many at once as their cores and memory fit** what this
  computer's jobs may use - all its cores and three quarters of its
  memory, unless Settings, *Calculations*, says less - and the others
  wait, in the order they were started: a job never starts ahead of one
  asked for before it, however small (2026-10-22; until then, a number of
  jobs at once). A job takes the cores Settings gives each - unset, all
  that jobs may use, so one runs at a time - and the memory its plugin
  declares (ORCA's %maxcore for each process, Gaussian's %Mem); one that
  declares none is counted by its cores alone. So a small job waits behind
  a large one that does not fit yet, though it would fit itself: the
  order is kept, and nothing is starved. A job asking for more memory than
  the limits, though no more than the computer has, starts once no job
  that declares memory runs, and none that declares memory starts beside
  it - one that declares none still may, where cores allow - and its step
  says so (*1 job asks for more memory (30.0 GB) than jobs may use (24.0
  GB): nothing else that declares memory runs beside it*); one larger than
  the computer - more cores or memory than it
  has - is refused, saying so, never started to swap or fail inside its
  program.
- **However many are asked for, those waiting cost nothing**: only as
  many jobs as could run at once, and a few whose turn is next, have a
  process of their own; the rest are a line in the jobs' folder, from
  which each is started as one before it ends (ARCHITECTURE.md, *Jobs*).
  *Stop* takes those in line at once, with those running.
- **A step on many entries makes one job for each** (decided), queued as
  above - each with its own log, a failure its own, several at once
  where Settings allows.
- **Unless its plugin says otherwise**: a plugin's manifest may say that
  a kind it fills takes all its entries in one job, as its program
  can - CREST optimising an ensemble in one run
  (`crest --mdopt`), ORCA chaining jobs in one input. Then the step runs
  one job, with one log, and the entries that came out of it are told
  apart in the results; a failure is the whole job's.

### When Meno closes

- **Quitting asks as closing does** (Mac). With work not saved, Cmd+Q, the
  app menu's Quit, the Dock's Quit and the system's own request to quit (a
  log out or restart, which then stops at the question) close the window,
  so they ask what the close button asks - Cancel keeps Meno open. With
  nothing unsaved, and no file being written, they quit at once
  (`src-tauri/src/quitask.rs`; the page says whether there is either,
  `lib/doc/unsavedWork.ts`).
- **Jobs go on** (decided). Closing with jobs waiting or running says how
  many will go on, and asks nothing else; those waiting start in turn,
  without Meno.
- **What Meno itself was working out goes with the page** (`leaveSteps`,
  `stepRuns.ts`). A tab closed, the keys of a *Re-bond*, a mapping, a list
  of stereoisomers still being worked out for its steps are let go of as
  *Stop* lets go of them: nobody is there to be given them. A *Repeat* makes
  no pass after the one under way, and one not begun yet makes none.
- **An update waits for them** (Windows). Installing a newer Meno ends
  every process of Meno's executable, the jobs' runners among them, and
  with each the program it runs. So while any job - of any workspace -
  waits or runs, an update downloaded is installed neither as Meno quits
  nor by *Restart now*: the notice and Settings say it waits, and for how
  many jobs. It goes in at a quit with none, downloaded again after Meno
  next starts. On a Mac a runner goes on from the Meno it was started
  from, and an update goes in as Meno quits; the runners the line starts
  after it are the new Meno's.
- **Opened again**, a workspace looks at its jobs: done - their results
  come in, as if Meno had been open; still running - shown running, with
  the time since they started; gone without finishing (the computer was
  restarted, say) - *Stopped*, with their logs. Where some are gone and
  others done, those done come in and the others go out of the step's
  *Failed* exit: *2 of 3 · 1 of 3 failed (1: stopped before it
  finished)*.
- A workspace never saved keeps its jobs with the unsaved workspace Meno
  reopens; closed without saving, its jobs are stopped - said in the
  dialog that asks about saving, and none that it did not count
  (FILE-IO.md, *Not closed on a file being written*).
- **A render asked for with Render…** is no step's (RENDER.md): nothing
  picks it up again, so its workspace's tab closing stops it, saved or
  not, and asks nothing more. Render as a step's jobs are a step's.

### Undo

- Making a workflow is editing the page: a set, a step, a wire, options -
  each an undo step, as anything drawn.
- A run is not undone. Its results coming in is one step: an undo takes
  them away (the step shows its earlier run, or none), a redo brings them
  back. The job's files stay until finished jobs are cleared (*Settings,
  Calculations, Jobs*).
- Deleting a step that is running asks first; it stops it. So does an
  undo, or a redo, that would take a running step away (the step made, a
  delete undone and the step run again): it asks the same; answered yes,
  the step's jobs are stopped as deleting it stops them, and the undo is
  done; cancelled, the history stays where it was. It goes to the page it
  was asked for: a step that comes to its end while the question stands
  puts its results on the page, the question says no longer that it runs,
  and *Delete step* takes it and its results away. An undo that takes
  away only the wire into a running step is done at once: the step runs
  on, on what came in.
- **Drawn another way, a structure is no change** (flow `stateOf`): its
  other Kekulé structure, a nitro group drawn out or as its label, a
  hydrogen drawn out, an allene or a wedge drawn otherwise, cleaned up, or
  drawn anew. The run keeps which compound each structure drawn was
  (`StepRan.on`), by Meno's identity, beside the key of its drawing; only
  one whose drawing is another has its identity worked out, once, off the
  drawing thread where it is large, and until that is known the card says
  *Changed*. A run asked for meanwhile waits for it, so no step before is
  run again for want of it. A run in a file of an earlier form kept
  none of it: it is taken of what comes in as the file opens, where that is
  what the step ran on (flow `keysOfEarlierForm`).
  In doubt it has changed. Compared by the drawing alone are: a structure
  whose identity is not known for certain, or whose atoms carry map
  numbers; one whose double bonds could shift to another compound, a
  cyclooctatetraene's, or are in a ring of more than seven; one drawn with
  its charges, a sulfoxide's, and then without (`workflow/compoundOf`); what
  came into a run that failed; and what comes into a step that reads the
  drawing itself: *Check structures*, a step that names atoms - by an
  option (Enumerate's positions), by restraints wired in, by what it asked
  or was answered - and *3D results onto structures* and each step before
  it, which find a structure by an id its drawing makes. A molecule in 3D
  and a table are compared as they are, value by value: the molecule's
  atom map numbers too, which its results carry on and a file written for
  a program holds. They are kept beside the run's key, not in it (`StepRan.on`,
  `maps`), so that a job started before its molecule was numbered still
  knows what it started on.
- **A step ends on what came in when it started** (2026-10-16): an undo, a
  molecule moved out of its set, its input set deleted - its results are
  of what it started on, put in all the same, and its card then says
  *Changed · run again*. Meno's own *Remove duplicates*, worked in turns, does the
  same. A workspace closed while a step's jobs run, and opened again, has
  no record of what they started on: the step ends on what comes in then
  where that is still the same, and its entries fail, saying so, where it
  is not.

## Saving and sharing

- **The workspace keeps it all** (`.meno`, FILE-IO.md, *The workspace
  file*): sets, steps, wires, options; each run - when, its kind and
  options, what it said and how it ended, how long it took, its jobs by
  id - and the molecules each of the runs it keeps gave (*Earlier
  runs*); the outputs its
  molecules were read from, as files kept by their SHA-256, each
  molecule's calculation saying its program and version as the output
  does; a job's log, as a text, where it was shown; results as entries
  on the page. A job's own folder stays in Meno's data folder, not in the
  file. (Each run keeping its program, version and log with it is a
  requirement for the rebuild.)
- **Opened again, a workflow is as it was saved**: each step done stays
  *Done*, never *Changed*, however long its chain - what comes into it
  is read back as it was written, each value of its molecules field for
  field and in the order written (lib/entry `propertyIn`), so that what a
  step is keyed on (*Changed*) is what it ran on. A workspace saved
  straight after its run opens with its steps done; one opened in a
  version before this and saved again may hold some values in another
  order than they ran on - an Atom map's numbering, for one - and the
  steps that take them show *Changed* until run again. So does a step that
  an earlier version ran on a structure it read otherwise than this one does,
  its mark saying which (*States*).
- **Shared, a workspace is the procedure with its results**: opened
  elsewhere, everything is there to read, and runs again where the same
  plugins are added.
- **A procedure** - a whole workflow's steps without their data - is
  saved from any step or set of it: right-click, *Save as procedure…*,
  named. Procedures are listed in Quick Add's *Calculations* after the
  kinds, one icon each; put down, the chain comes, wired, ready for an
  input. Shared as a workspace file (decided: step 7).
- **Copying** a workflow's parts is as copying a drawing: a box, a lasso,
  Ctrl or ⌘ and a click, or *Select all* takes sets and steps with the
  rest; they are copied, cut, pasted, deleted and moved with it (decided:
  step 7). A copy of a step carries its runs, with what each gave (step 7).
- **What a cut and a Delete take**. One rule, in one place
  (`workflow/leaves`), for a cut, the Delete key, a card's and a set's own
  menu, a selection of many things, and a conversation's delete. What the
  chemist keeps, what a set alone holds, and what still runs is said before
  it goes, never after:

  | | A cut | A Delete |
  | --- | --- | --- |
  | A step that is running | leaves it, and says so | asks first: its jobs are stopped |
  | A step with a run the chemist keeps (*Earlier runs*) | takes it, its runs with it | asks first: the run goes with it |
  | A step with earlier runs, none kept | takes it, its runs with it | takes it |
  | A set that holds its molecules in 3D itself | leaves it, and says so: a copy does not carry them | asks first: they go with it |
  | A set that holds structures drawn it does not show | takes it, with them | asks first: they go with it |
  | Any other step or set | takes it | takes it |

  - A Delete is one question for all of what is selected (`askDelete`,
    its words `workflow/deleteAsked`), asked before anything goes. It names
    the runs by when they were, what they gave and which are kept (*Its runs
    go with it: 14:02 (120 molecules, kept) and 13:00 (3 molecules)*; past
    five, the rest are counted), and says that everything else selected is
    deleted too. Told no, the page is as it was. Told yes, all of it goes, and
    one undo brings it back.
  - The question is of what was selected when Delete was pressed. What is
    selected while it stands - a paste that lands, a conversation's structure -
    stays on the page, and what has left the page meanwhile is left out; where
    nothing asked about is left, the question goes, and an undo that brings it
    back does not ask again. A step of the selection
    that begins to run while it stands is added to its words, and a yes counts
    for the words shown: as they change, the question takes no click for a
    moment, as when it came.
  - A Repeat going round runs, and so do the steps it holds, between two of
    their runs too (`runningSteps`). Deleted, it makes no pass after the one
    under way.
  - A cut that would take nothing - a running step alone - says why, and
    leaves the clipboard as it was.
  - A conversation is refused what a Delete asks about: that is the person's
    yes to give.

## Programs and plugins

- **xTB**: a plugin whose environment is made by pixi from conda-forge -
  xtb 6.7.1, LGPL-3.0-or-later, for macOS (Apple silicon and Intel),
  Windows and Linux. It fills *Optimise*, *Energy* and *Frequencies*, and
  reads its own outputs back. *Frequencies* of an entry with an isotope is
  refused, naming it (2026-10-13). Geometries and energies do not depend
  on the masses, so *Optimise* and *Energy* take such an entry.
- **CREST**: *Conformers*, by a plugin made the same way - crest 2.12
  with xtb 6.7.1, LGPL-3.0-or-later, on conda-forge for macOS and Linux
  only. On Windows it cannot be added, and *Conformers* is filled by RDKit
  alone there.
- **Programs installed separately** (ORCA, Gaussian; step 6): never fetched by
  Meno - their licences do not allow it. A plugin's manifest says which
  program it needs and how to know it (its name, and the line its version
  is read from); Meno looks for it where the system finds programs, and
  Settings, *Plugins*, shows where - or *Not found - Locate…*: looked for
  as the page is shown, as Meno is come back to, and as a plugin's Add,
  update or Remove has finished, so that a plugin just added says at once
  what it found. A step whose program is not found says so on its card,
  and its *Run* opens that place.

### What changes in the contract

- **The manifest says which kinds of step a plugin fills** (`steps`): the
  kinds (each one of Meno's), their options in the general form, the
  programs they need, and what they take where less than the kind does
  (PLUGINS.md, *The manifest*). Whether a job is for one entry or several
  is the plugin's to say, in `prepare`'s answer. Meno shows a kind only
  where something added fills it.
- **Two new requests** (PLUGINS.md, *The contract*):
  - `prepare {step, entries, options, cores?}` - each job's files, the
    program and arguments that run it, the entries it is for, and the
    files it reads back;
  - `collect {step, entries, options, files, log, ended}` - what a job
    gave, read from its files, in Meno's own forms.
- **Meno runs the jobs, not the plugin**: its own executable in a job
  mode, started apart from Meno so that it outlives it, runs the command
  in the job's folder - in the plugin's environment, or with the program
  found - writes the log, and records how it ended. Every job is
  started, stopped and logged the same way, whoever prepared it; *Stop*
  stops the program and everything it started (a process group on macOS
  and Linux, a job object on Windows).
- **Steps on entries alone** (*Energy window*...), done by a plugin
  rather than by Meno, are a plain request, `run {step, entries,
  options, holds}`, answered at once, no job made.
- **Jobs reach no network**, as the plugins' workers do not.
- **A job's folder** is in Meno's data folder (`jobs/<id>/`; decided):
  its input, its log, its outputs, Meno's record of it. *Show files*
  opens it. Its outputs are kept in the workspace when they come in; the
  folder goes by *Settings, Calculations, Clear finished jobs' files* - not
  with its step, deleted: another step may have taken its job up again,
  and a copy of the workspace saved elsewhere names the same jobs. Two
  take their own folders away: a Render job, once its picture is on the
  page, and a job started for a step deleted before its run began - none
  of them taken up again from another run.
- **Once the workspace is saved, a finished job's folder goes to the
  Trash** - unless *Settings, Calculations, Keep job folders once saved*
  is on. It is off unless changed: the maintainer's choice (2026-11-06),
  the default one constant (`JOB_FOLDERS_KEPT`). A folder goes only where the save holds every
  file of the job from that folder (none left out by *Don't keep raw
  outputs* or for want of room, none that could not be read, none kept again from another file:
  a folder an output was thrown away from stays), and only after the save
  is complete: Meno reads the file saved back, every file of the job's
  record to its size and SHA-256, checks that the job has finished and
  that its folder holds nothing the record does not, and that the file
  saved has not changed meanwhile. It is moved to the system's Trash
  (the Recycle Bin on Windows), never deleted outright; where there is
  no Trash Meno knows, or on Windows its drive has no Recycle Bin (a
  network drive, many a USB one), it stays - and where Windows would
  destroy it rather than recycle it, Windows asks first, and declined, it
  stays. Any that stays though finished is said
  once, with why, beside the save. What a later save keeps of a job
  whose folder went, and what *Show log* and *Show files* show, Meno
  reads from the file saved, as it does from a file opened (FILE-IO.md,
  *A step's jobs*). Where that file is moved or written since, within
  the session, and not opened again, a later save says those files are not to be had - they
  are in the file as it was, and in the Trash; Meno takes them from
  neither on its own. A job whose folder went is run again where it
  would have been taken up (*Job keys*).
- **A saved workspace keeps its jobs' files**, raw outputs included,
  unless the step says *Don't keep raw outputs*; opened elsewhere, *Show
  files* writes them back out (docs/FILE-IO.md, *A step's jobs*). A job
  whose folder was cleared before any save kept its files has none to keep:
  Save says so once, with the step's name.

## Licences

- **The editor is Meno's own.** Sets, steps, wires, ports and their
  drawing on the page are written for Meno, from this specification,
  with no code taken or read from ReactFlow, the Workflow Builder tab, or
  any other node editor (the maintainer, 2026-10-08). ReactFlow
  (`@xyflow/react`) leaves Meno's dependencies with the tab.
- **Programs are run, not linked**: xTB and CREST (LGPL-3.0-or-later) are
  separate programs in their plugins' environments, fetched from
  conda-forge with the chemist's consent; their licences are shown in
  Settings, *Plugins*, as each plugin's is.
- **Programs installed separately** are found, never fetched or shipped.
- **ACCeL** (MIT): Meno's atom mapping is first a port of ACCeL's
  mapper, with the maintainer's permission and its MIT notice kept
  (ATOM-MAPPING.md). Meno's other steps on entries are written for Meno
  from this specification and published methods.
- **Figures and icons** here and in the app are Meno's own.

## Where this leaves what is there

- **The Workflow Builder tab** and ReactFlow go (decided), once sets and
  steps are on the page - or before; nothing here uses them.
- **Export** keeps writing a calculation's input (Gaussian's, through
  its plugin) for a chemist who runs it elsewhere.
- **Opening an output** keeps working as now; an output read is a
  molecule like any other, and can be put in a set.
- **RDKit's conformers** (*3D structures*) stay as they are; in a
  workflow, RDKit fills *Conformers*, from a drawing as from molecules in
  3D.

## In order

1. **Sets, steps and wires on the page**, none run: the document's new
   items, their drawing, inputs made from the selection, wires, Quick Add's
   *Calculations*, menus, undo, saving; Meno's own *As conformers*,
   *Energy window*, *Remove duplicates* and *Populations* - the first steps that
   do something, on entries read from files - and Settings,
   *Calculations*, choosing who does each. The Workflow Builder tab and
   ReactFlow removed.
2. **The job runner**: Meno's job mode, started apart; logs; *Stop*;
   picking jobs up when a workspace is opened; Settings, *Calculations*.
3. **xTB**: its plugin; *Optimise*, *Energy*, *Frequencies*; results
   coming in. The first workflow that runs: input → 3D structure →
   optimise.
4. **Chains**: running in order, *Run from here*, *Run all*, *Changed*,
   runs kept, several at once.
5. **Conformers**: RDKit's in a step; then CREST (macOS and Linux).
6. **Programs installed separately**: ORCA and Gaussian - finding them,
   their steps, reading their outputs.
7. **Procedures**: saved, put down again, shared as a file.

Each is a PR of its own, checked on the Mac; Windows is asked only where
something is Windows' own (the job object; xTB's Windows build).

## As built

### Step 1: sets, steps and wires (2026-10-08)

Built as specified above: sets, steps and wires as the document's items,
undone and saved with it; an input made from the selection's port, or
*Use as input* in its menu; wires drawn from a port that gives or back from one
that takes, picked up off a step and put into another, replaced, and
deleted (Delete or Backspace on one, its menu, or picked up and let go
on nothing); a set dragged by its tab with what it holds, its frame never
smaller than its members' room, chosen by a click on its tab; steps dragged, opened in
place to their options by a click; Quick Add's one button; Meno's *As
conformers*, *Energy window*, *Remove duplicates* and *Populations*, run from a
step's menu - the steps before it first, where they have not run or have
changed - their results in a set to the right; Settings, *Calculations*.

Decided while building it, for the maintainer to confirm:

- **A step with nothing wired into it says *No input*** rather than
  *Ready*. Run, it fails, saying so.
- **A result set lists a conformer set's entries under its tab** -
  lowest energy first, three of each compound, how far above its lowest
  each is and its population, then how many more - with its molecules
  below the list. Entries set aside follow, struck through, two of each
  compound and then how many more. A compound set's result lists only those
  set aside, by their compound's letter: its entries are on the page.
- **Entries keep their numbers** through steps that set some aside: *a ·
  7* stays *a · 7* (a molecule's `numbers`, shown in its frames chip as
  *#7*). A *Populations* step's shares are the molecule's own and are
  what its chip shows, in place of room temperature's.
- **Remove duplicates in a compound set** compares entries of the same atoms,
  bonded alike, in the same order: a structure there twice is the same
  structure. In a conformer set, within each compound, lowest energy
  first. Alike is the one definition of the same conformer (*The same
  conformer*, below).
- **Remove duplicates within each value of a property** (2026-10-31, the same
  transition state found by two paths): *Compared within: Each value of
  a property*, and *The property* named - "product", "path". Entries of
  one value, of the same atoms and the same charge and spin, are compared
  across compounds - each saddle point a path search gives is its own
  compound - with the same one definition of alike, no threshold of its
  own. They need not come numbered or bonded alike: the same saddle point
  found from both directions is numbered and bonded by each side's own
  map. So which atom of one is which of the other is found from where
  they stand - each bonded by distance, as a file of atoms alone is, and
  numbered in its own order by Meno's canonical numbering - never from
  the numbers they came with; a mirror image is still another, unless
  counted in. A bond half made, as at a saddle point, lies near the
  reach: a pair whose distance is within a band of it is taken both as
  made and as not, a numbering for each way, and two entries are
  compared where any of their numberings agree - so whether two are the
  same never turns on which side of the reach a stretched bond falls.
  The band is half of the most two geometries within 0.01 Å RMSD of each
  other can differ in one distance, 0.01 Å x √(2n) for n atoms (all the
  difference in those two atoms): 0.027 Å either side for 15 atoms,
  0.071 Å for 100. At most 4 such pairs are taken both ways (16
  numberings); past that, each is bonded as its distance says, and the
  step's line says so ("1 entry has more than 4 bonds half made:
  duplicates of it could be missed") - a duplicate can be missed so,
  never two different saddle points made one. Each entry's numberings
  are worked out in a turn of its own, the page going on between. The
  lower kept, each
  other one out of *Alike* naming it ("the same as b #1, which was
  kept"). Lower only where their energies were worked out alike - across
  paths they need not be: free energies where each has one, by the same
  method, basis, temperature and the rest, else electronic energies of
  the same program and level, or of none said; else those alike set
  aside, saying how they differ ("alike, but which is lower is not
  known: energies differ in level, ..."), the line counting them as
  "alike, energies at different levels" - two levels' numbers never
  decide; one unlike any other is kept, whatever its level. Where one of
  those alike has no energy, the first as they came is kept, the line
  saying so ("where one of those alike has no energy, the first kept").
  Its card:
  "compared within each product" - only what is not its default; its
  line "3 of 4 entries kept · rest 1", the reasons counted only where
  any is more than being alike. One without the
  property goes out saying so ("it has no product"), never compared. As
  *Energy window* in each value: saddle points are compared with saddle
  points, but minima and saddle points of one value are set aside
  together, saying so, as is one whose kind is not known (no
  frequencies) beside those whose is; a value none of whose kind is
  known is compared, its line saying "whether minima or saddle points
  not known". An entry that is no result is refused, named.
- **Deleting a step keeps the set it made**, with what it holds - a set
  like any the chemist made, so a compound set. A large set it made keeps
  the molecules it holds itself (2026-10-22): they are on no page, and
  the set takes in nothing dropped into its frame. A set kept out of the
  file (*Don't keep in the file*) is kept in it in full from then on, its
  molecules with their outputs: the step that could make them again is
  gone, and a chemist's set is always kept.
- **The look, after review** (2026-10-08): frames, tabs, cards and ports
  in Meno's palette and its cards' hairline borders, a page pixel wide
  (thinner than a device pixel, a device pixel wide and as much fainter);
  wires a page pixel and a quarter; Heroicons' outline icons for
  the kinds and the states; no tint or fading for a state. The canvas's
  hover blue only for a wire under the pointer, as for an atom.
- **A step's card is 208 px wide** at 100 %, its ports 28 px below its
  top: wires join where they always did as the card opens.
- **A port** is round at every zoom - a ring a hair thick, or filled in
  the accent while a wire may join it - and stands exactly at its wire's
  end. It is 9 page px across, so it grows and shrinks with the page, never
  more than a sixth of its set's or card's height, at every zoom - its ring
  a page pixel, or a fifth of it across where it is smaller (look
  `portSize`). A running step's wire's dashes are page lengths too.
- **Laid out in the screen's pixels, lines drawn as shadows** (2026-10-31,
  seen on Windows): the page's layer of HTML is laid out in its own
  pixels and scaled to the zoom after. Chromium, Windows' WebView2, rounds
  a box's edges and size and a border's width each to a whole one of those
  pixels first, and zoomed in the layer magnifies that: ports came out as
  ovals, as dots, of several sizes and off their places, and the cards'
  and sets' hairlines six pixels thick at six times. So a port is laid out
  in the screen's pixels, the layer's scale (`--scale`) undone on it and
  centred by the same transform; and a card's and a set's lines a hair
  thick are inset shadows (`inset-ring`), which are drawn as thin as they
  are, the room a border took kept as padding.
- **One layer of HTML for all sets and steps**: with a layer for each, a
  step's layer covered the ports of sets under it (ARCHITECTURE.md,
  *Workflows*).

Not yet, and where it comes:

- a set growing to keep inside it a structure drawn past its edge, and
  sets, steps and wires fading out as they are deleted (they fade in) -
  a follow-up;
- *Waiting*, *Running* and *Stopped*, the running wire's dash, *Stop*,
  logs and files - the job runner, step 2, and on the cards with the
  first steps that run jobs, step 3;
- plugins filling kinds (the manifest's `steps`): until step 3, only
  Meno's own steps are offered, and Settings, *Calculations*, lists them
  alone;
- *Run from here*, *Run all*, runs kept in a step - step 4;
- copying sets and steps; procedures - step 7.

### Step 2: the job runner (2026-10-08)

Built: Meno's job mode, started apart from Meno (`Meno --job <folder>`);
jobs waiting their turn, in the order they were asked for, as many at once
as Settings allows; each one's log; *Stop*, for its program and
everything it started; how each ended, recorded - and a job whose runner
went without saying, the computer restarted, told apart. Settings,
*Calculations*, *Jobs*: *Jobs at once*, *Cores for each*, and the
finished jobs' files - how many, and how much they hold - cleared. How it
works: ARCHITECTURE.md, *Jobs*.

Decided while building it, for the maintainer to confirm:

- **A job runs only a program its plugin's manifest names** (`steps`,
  each kind with the `programs` it needs, by name - a program installed
  separately is named so too, and declared under `installed`: step 6), from
  that plugin's environment - never a shell, and Python only running a
  script of the plugin's. Meno's page names a plugin and a program, never
  a path.
- **Cores for each, unset, are those jobs may use shared among a step's
  jobs** (the maintainer, 2026-11-06): each takes the cores jobs may use
  divided by its step's jobs - one for each entry it sends, as most steps
  make them - all of them for one job, one each for as many jobs as there
  are cores, at least one (lib/jobs `runningOf`). A step of hundreds of
  small jobs runs them side by side, not one after another each with every
  core. Set, each job takes that many, never more than jobs may use nor
  than the computer has; Settings says so under the Jobs rows while unset.
  A program is told them as `OMP_NUM_THREADS` (and MKL's and OpenBLAS's);
  a plugin's command may say them as well (xTB's `-P`).
- **A program that runs as processes is given one to each physical core,
  each told one thread** (2026-10-30). Its manifest says so
  (`installed[].parallel`: `"processes"` - ORCA, its `%pal`, run under
  MPI). Its job takes as many processes as fit in the cores Settings gives
  each, each counted as the queue counts it (below) - never more than the
  computer's physical cores, and at least one - and each process is told one
  thread (`OMP_NUM_THREADS`, MKL's and OpenBLAS's, all `1`). Before, each
  of its processes was told all the job's cores as its threads: on a
  computer of 16 physical cores running two threads on each, 32 processes
  of 32 threads each. Where the computer runs two threads on each physical
  core, the queue counts each process as two of its cores, so that two
  such jobs never share a physical core - and the processes are as many as
  fit in the job's cores so counted (2026-11-06): 28 cores there are 14
  processes, never 16, which the queue counts as 32, past the 28 Settings
  allows. Settings, *Calculations*, says so under its cores,
  where the computer runs more than one thread on each: they are counted
  in logical cores, and such a program takes that many for each process. Its physical cores are what its
  system says: on macOS `hw.physicalcpu`; on Linux the distinct cores in
  `/sys/devices/system/cpu/cpu*/topology` (each core and the package it
  is on); on Windows the processor cores `GetLogicalProcessorInformationEx`
  gives. Never more than the cores it may use (its threads, as the system
  lets Meno have them), and its cores where its physical cores are not
  known. A
  program of threads (xTB, Gaussian's `%nprocshared`) is told its cores as
  before.
- **Jobs at once counted for jobs asked for after it was changed** (until
  2026-10-22): one already waiting kept the number it was asked with. What
  jobs may use now counts at once, for every job waiting - Settings tells
  the runner as it changes.
- **A job whose runner went without saying how it ended is *gone***, in
  its record; its card will show it *Stopped*, with its log, as above.
- **Stop is at once on Windows** (its job object is ended); on macOS and
  Linux the program is asked to stop, and made to after 3 s.

Not yet, and where it comes:

- steps that make jobs - their cards' *Waiting*, *Running* and *Stopped*,
  the running wire's dash, *Stop* in a step's menu, logs in the column of
  texts, *Show files*, jobs picked up when a workspace is opened, and the
  note on closing with jobs going on - step 3, with xTB: until a plugin
  names programs, nothing asks for a job;
- a program installed separately, found where the system finds programs
  (ORCA, Gaussian) - step 6.

### Step 3: xTB (2026-10-08)

Built: the xTB plugin (xtb 6.7.1 from conda-forge, made by pixi), filling
*Optimise*, *Energy* and *Frequencies*; RDKit filling *3D structure*; the
manifest's `steps` and the requests `prepare` and `collect`; steps that
run jobs - *Waiting · 2nd*, *Running 1:12* with the log's last line under
it, *Stopped after 0:31*, the wire into a running step a slow dash -
*Stop*, *Show log* and *Show files* in a step's menu; results coming in; a
workspace opened again picking its jobs up; and what closing says of jobs
going on. The first workflow that runs: an input of drawn structures, *3D
structure*, *Optimise*. How it works: ARCHITECTURE.md, *Workflows*.

What xtb is asked, and what is read of what it writes, are as xtb's own
documentation has them (xtb-docs.readthedocs.io) - the command line, the
optimisation's trajectory and the files that say whether it converged,
the machine-readable dump (`$write json=true`), the thermochemistry it
prints - and the plugin's tests are written after its examples; no output
of a real run is kept in the repository. (Since 2026-10-31 a job's log is
read as an xTB output opened by hand is, by the plugin's reader, from what
xtb prints - no dump - and adds only an optimisation's path and the
geometry a run began with: docs/PLUGINS.md, the xTB plugin's
`reader.py`.)

Decided while building it, for the maintainer to confirm:

- **The manifest's `steps`**: each kind it fills, with the `programs` it
  runs - none, where it does the step in its worker - and its options in
  the general form. A step's options are its doer's: who does it says
  what it takes.
- **`prepare {step, entries, options, cores}`** gives each job's input
  files, its program and arguments, the entries it is for, and the files
  `collect` will want - and, where its program reads one of its files as
  its standard input, which (`stdin`, as
  Gaussian's input is: step 6, below) - and the programs installed beside its own
  run after it, in turn, where it ended well (`then`; added 2026-10-11,
  for the program ORCA's job runs beside it - its orca_2aim: what they
  print kept apart from the job's log, which is its program's output; one
  that fails leaves the job done);
  **`collect {step, entries, options, files, log,
  ended}`** gives an output for each entry in the readers' output form
  (lib/calc/output) - or, for a job that did not end done, why, in the
  program's words. Meno asks `collect` of a failed job too, so that the
  card says why.
- **An entry goes to a plugin as Export gives a molecule to a writer**,
  with its charge and spin multiplicity as Export reads them. Changing
  them in the step comes later.
- **One job for each entry**; a plugin taking all its entries in one job
  comes with CREST (step 5).
- **3D structure** is RDKit's: one conformer of the first stereoisomer,
  as *3D structure* from the canvas's menu makes it, asked through the
  roles' `conformers` with its options from Settings.
- **Optimise, in a compound set**: each entry as optimised, its path as
  its frames, ending at it and shown there; such a molecule is one entry
  of a set - its last geometry - not one for each frame (`path`). In a
  conformer set: each conformer's optimised geometry and energy, the path
  not kept, the calculation's results not each conformer's.
- **Frequencies**: the vibrations - their wavenumbers, reduced masses and
  IR intensities - and the thermochemistry (Gibbs free energy, zero-point
  energy, the corrections to G and H, T·S). How each mode moves is not
  yet shown.
- **A run under way is kept in the workspace with no step to undo**, the
  workspace unsaved until it is saved; the results coming in are one step
  to undo. Each job's log is kept in the workspace with the molecules it
  gave.
- **Closing**: a workspace with unsaved changes asks as before, and says
  that closing it without saving stops its jobs, saved first they go on;
  one saved says, once its tab is closed, how many go on. Meno quitting
  with nothing unsaved says nothing: there is nowhere left to say it.
- **Deleting a running step asks first** - and so does an undo or a redo
  that would take one away (*Undo*); deleted, a step's jobs are
  stopped, their folders left until finished jobs are cleared. Undone, the
  step comes back stopped; its results keep its logs. Deleted while its
  jobs are still being started (a long conformer set, Run just pressed), it
  starts no more, and those it started - in no workspace yet - are stopped
  and taken away.
- **Failed entries are counted as entries**: a job for several entries
  that failed counts each of them (*2 of 3 failed*), and where its runner
  said why (*xtb could not be started*) that is the reason given.
- **Show log** opens each job's log as a text of the workspace, *Optimise
  log* (*Optimise log 1*, *Optimise log 2*, ... where there are
  several), following the job while it runs; a text that grows at its
  end keeps its last lines in view unless it was scrolled up.
- **A choice of more than five** is a list to pick from, in a step's
  options and in Settings (xTB's solvents, its convergence levels).
- **xTB's options**: the method (GFN2-xTB, GFN1-xTB, GFN-FF), a solvent -
  ALPB, any of the 24 its documentation gives for all three methods - and,
  optimising, how far it converges (crude to extreme, normal by default).
  What it gives back says the solvation as xtb printed it, and a
  frequency job's thermochemistry how it was worked out (PLUGINS.md,
  *The contract*).

Changed after review (the maintainer, 2026-10-08; decided: 16): a step
is its plugin's. Quick Add lists the plugins added, then Meno, each with
its kinds; a step's card is titled with its plugin and says its
calculation under it; opened, it offers the plugin's other kinds;
Settings, *Calculations*, is by plugin, and no longer chooses who does a
kind. Settings sets each kind's defaults, by plugin and kind; a step
starts with them, and what is changed in it is its own (decided: 17).

Not yet, and where it comes:

- *Run from here*, *Run all*, runs kept in a step, several steps at once
  - step 4 (*Run* already runs the steps before it that need it);
- a thin bar where a program says how far it is;
- a workspace never saved keeping its jobs with the unsaved workspace
  Meno reopens: Meno reopens no unsaved workspace yet.

### Step 4: chains (2026-10-08)

Built: *Run from here* in a step's menu - the step and every step after
it, those that take what it gives and those after them; *Run all* and
*Stop all* in Meno's menu, under *Calculations* (on the right-click menu
on empty space since 2026-10-10) - every step that is not done (not
run, changed, failed or stopped), in the order their wires give; steps
that do not wait on one another run at once, their jobs queued as
Settings allows; a step after one that failed is not run. A step keeps
its earlier runs: opened, its card lists them under *Runs* - when, what
it gave, how it was set - and one can be shown again, its results back
in the step's result set.
How it works: ARCHITECTURE.md, *Workflows*.

Decided while building it, for the maintainer to confirm:

- **Earlier runs** (the maintainer's ruling, 2026-10-22, in place of a
  step keeping its last ten). A step keeps, each with what it gave, in the
  workspace:
  - its last run, and the run before it, in full;
  - where runs since brought nothing in - stopped, or every job of one
    failed - the run whose results its sets hold still (`run.ts`
    `standing`), however many were stopped after it. A run that brought
    nothing in says so (`StepRan` `nothing`) and is kept with none of what
    stands: run, stopped and run again, a step keeps the stopped run with no
    results and the first with its own;
  - every run the chemist keeps: *Keep* on its row of the card's *Runs*
    holds it, *Kept* lets it go again. A run kept is never dropped, however
    many there are: what bounds them is the workspace file's own size -
    the warning before a save takes it past a size, and the most a file
    may hold, 1 GB (FILE-IO.md, *A step's jobs*: *A size warning*, *Room
    for them*).

  What a run gave is what every one of its exits' sets held, whatever kind
  of thing that is: molecules in 3D and conformers, structures drawn, a
  table, a number, a chart, an energy diagram, pictures. One place says so
  for all of them - how each is read off the page, counted and named, and
  compared (`workflow/runGave`), put back (`workflow/run` `placeResults`)
  and read from a file (`workflow/saved`) - each a table over every kind of
  thing a set may hold, so that a kind added later is one the type check
  asks for. A picture is kept by its SHA-256, its bytes once in the file
  with the page's (FILE-IO.md). A run a file kept before its charts, tables,
  numbers and pictures were kept with it says what it did, as before.

  Running the step again drops the others from the workspace, and so
  from its file when it is next saved. Meno says which, and what they gave, before
  the run, never after. Under the icons of the step's menu, a note reads
  *Running drops the run from 14:02 (120 molecules) from this workspace.*
  It names a run by its time, with its day where that was not today and
  its seconds where two of the step's runs were in one minute, and
  says what it gave: so many molecules, conformers, structures, pictures, a
  chart, a table, a number, or no results - of a Repeat what left by *Out*,
  not the pass it ended on. The
  note covers every step the click runs: those before it that run first,
  being changed or not run, and, for *Run from here*, those after it
  (*Running from here also drops ...*). *Run all* gets the same note, and
  so does the open card under *Runs* (*Running again drops ...*). Where
  nothing would be dropped, there is no note.

  A step running already drops nothing more for being asked again. A click
  that is refused before its run starts, with nothing coming in say,
  drops nothing: what the step last did is kept with the rest, and the
  refusal itself is not kept. A step after one that fails is not run, so it
  drops nothing, though the note named its runs. A dropped run's job
  folders stay in Meno's data folder. A copied workspace can share job
  ids with the one it was copied from, so they are left for the clean-up
  of jobs to come. A set's *Don't keep in the file* is about what the set
  holds now, not the step's earlier runs.

  A step's runs go where it goes: a copy or a cut of it carries every one
  (step 7, below), and a step with a run kept is deleted only once that is
  said (*What a cut and a Delete take*).
- **Showing a run again** puts its results in the result set and makes
  it what the step last did - one step to undo - and keeps what was shown
  among the runs in its place. The step's options stay as they are: where
  they differ from the run shown, its card says *Changed*. A run whose
  results its file did not have - a chart's, saved before a run kept one -
  puts none there: what stands stays, and the card says whose it is beside
  the run's own words (*4 points · results from 14:05*).
- **What the chemist changed in a result is kept**, whichever way another
  takes its place. What a run is kept with is what its sets hold as the
  next one takes over: a molecule renamed, a structure's atom moved, are in
  it. A step pasted with its result sets has not run, and what it holds is
  what the first of its runs that brought anything in gave; so does a step
  whose last run was refused, or brought nothing in.
  Where something there was changed since, *Show* and *Run* keep it as a run
  of its own, first among the others, its words ending *changed since*, and
  drop none (`workflow/run` `changedSince`). Where nothing was, no run is
  added: a set moved with what lies in it is no change.
- **Each run records the kind and options it ran with**, so that a run
  kept says how it was set even after the step's are changed.
- ***Run all* leaves out a step with nothing coming into it**, which
  could only fail.

### Step 5: conformers (2026-10-08)

Built: *Conformers* by RDKit, as a job, and by CREST, a plugin of its own
for macOS and Linux. A conformer search's
results come in as a conformer set. How it works: ARCHITECTURE.md,
*Workflows*.

What CREST is asked, and what is read of what it writes, are as CREST's
own documentation has them (crest-lab.github.io/crest-docs) - the command
line, and the ensemble file its conformers are written to, each frame's
comment line its energy in hartrees - and the plugin's tests are written
after it; no output of a real run is kept in the repository.

Decided while building it, for the maintainer to confirm:

- **RDKit's conformer search in a step is the one *3D structures* makes
  on the canvas** - embedded by ETKDG v3, and half the tries free of its
  rules for torsions, so that a cis amide or an E ester is tried as any
  other form is (PLUGINS.md, *No rule of the plugin's leaves a conformer
  out*), then
  MMFF94, MMFF94s or UFF - with the same
  options, starting from those chosen in Settings, *Chemistry*, on its *3D* card
  (2026-10-13), run as a job: RDKit's own Python runs a script of the plugin's
  on the molecule written into the job's folder, so that a long search
  goes on when Meno closes, as any job does. The stereo is kept as the
  entry's 3D structure has it.
- **A search on a compound set** runs one job for each entry; **on a
  conformer set**, one for each compound, from its first conformer.
  Either way the results are a conformer set: each geometry a search gave
  a conformer of its entry's compound, numbered in the order the search
  gave them, each with its energy (a *Rank* step orders them); the calculation is kept with the first. The card says
  how many: *0:45 · 17 conformers* (*... of 2 compounds*).
- **CREST's options**: the method (GFN2-xTB, GFN1-xTB, GFN-FF, or
  GFN2-xTB//GFN-FF: searched with GFN-FF, the conformers then optimised
  with GFN2-xTB), a solvent (ALPB, the 24 xTB offers), how thorough the
  search is (full, or CREST's three quicker ones), and the energy window
  (6 kcal/mol by default, CREST's own; any above nought, from 0.1, with no
  upper bound of Meno's - 2026-11-02, before which it stopped at 100). The charge and spin multiplicity are those
  Export reads, as for xTB. Its search samples with the natural masses:
  the plugin gives CREST none, which changes how it explores, not the
  conformers or energies it gives.
- **CREST 2.12.** The plugin's lock holds crest 2.12 with xtb 6.7.1, the
  same on macOS and Linux; another version is a change of the lock alone.
- **A plugin for some systems only** says so in its manifest
  (`systems`); elsewhere Settings, *Plugins*, says *For macOS and Linux
  only* in place of *Add*, and it cannot be added.

Not yet, and where it comes:

- **A plugin taking all its entries in one job** (*Several at once*):
  CREST's conformer search takes one molecule, so it is one job a
  compound; CREST optimising a set of conformers in one run
  (`crest --mdopt`) would be its *Optimise*, not offered yet.
- **Each conformer's population** as CREST works it out, and the
  rotamers it sets aside, are not read: Meno's own *Populations* works
  them out from the energies.

### Step 6: programs installed separately (2026-10-08)

Built: ORCA and Gaussian 16 - each run by a plugin, never fetched or
shipped by Meno - filling *Optimise*, *Energy* and *Frequencies*; Meno
finding their programs where the system finds programs, or where the
chemist locates them in Settings, *Plugins*; and what they write read by
Meno's readers, as an output opened is. How it works: ARCHITECTURE.md,
*Jobs* and *Workflows*.

Decided by the maintainer (2026-10-08), as it was built:

- **What ORCA and Gaussian write is read by their own plugins**
  (2026-10-31): the plugin that ran the job reads its output, as when the
  output is opened - unless another reader of its kind is chosen in
  *Files* - with each chosen to read it as well put together beside it.
  The output is kept with the molecules it gave, by its kind, as an
  opened one is.
- **Gaussian's steps are its input plugin's**: the plugin that writes
  Gaussian's input for *Export* is now the *Gaussian interface*, and runs
  it as well, its input written by the same code. Its id changed with its
  name (`gaussian`): added before, it is added again (no backward
  compatibility before 1.0).
- **A program's output read by its own plugin** (2026-10-31): Gaussian's
  output and its formatted checkpoint are read by the *Gaussian
  interface*, the plugin that runs Gaussian - one reading, its `read`, for
  a job's log and for a file opened by hand - written from Gaussian's own
  reference and its outputs alone (its `reader.py`). Its `collect` judges
  how a run went by the same reading (`run_of`). Each kind it reads says
  in its manifest that its program writes it (`writtenBy`), so that, where
  it is added, it is the reader of Gaussian's outputs unless another is
  chosen in Settings, *Files*.
- **An interface, by name**: a plugin that runs a program installed
  separately is named for what it is - the *ORCA interface*, the
  *Gaussian interface* - in Settings, *Plugins*, so that it is not taken
  for the program, nor its version for the program's. Where its steps are
  - a card, Quick Add, Settings' defaults - they go by the program's name:
  *ORCA*, *Gaussian 16*. *Plugins* stays the name of the whole.

Decided while building it, for the maintainer to confirm:

- **A manifest declares each program installed separately** that its
  steps run (`installed`): its name, what it is called, its file on each
  system, the folders put first where programs are looked for, and the
  variables it is given - each a place inside its installation. Meno's
  backend takes nothing else: no variable that loads code into a program,
  not PATH itself, not what Meno sets.
- **Found where the system finds programs** - PATH, as Meno was given it
  - **or where the chemist located it**: Settings, *Plugins*, under its
  plugin, says where it is, or *Not found*, with *Locate…*; a file
  picked is taken only where it is that program (its file's name, and one
  that can be run). On macOS, a Meno opened from the Dock or the Finder is
  given the system's PATH, not a shell's: ORCA and Gaussian are usually
  located once there.
- **A step whose program is found nowhere** says *Cannot run* where it
  would say *Ready*, and *ORCA not found* in the mark beside its card;
  its *Run* opens Settings, *Plugins*; run with
  others, it fails saying where to locate it.
- **ORCA** is given its input as its manual lays it out: one simple input
  line - the method, basis set, dispersion correction (D3BJ or D4), the run
  (SP, OPT, FREQ) and C-PCM or SMD with one of 22 solvents - `%pal nprocs`
  where a job may use more than one core, `%maxcore` where it is set, and
  the coordinates, each isotope's mass after its atom's ("M =", as its
  manual has it). It is run by its full path, its folder first where
  programs are looked for, as the manual asks; what it prints is its
  output.
- **Gaussian** is given the input *Export* writes - the job of the step's
  kind (Opt, SP, Freq), PCM or SMD with one of 22 solvents as SCRF says,
  %NProcShared from the cores a job may use, no checkpoint file, an
  isotope by its mass number ("(Iso=n)") - and run
  as `g16 <input.gjf`, given `g16root` (the folder above its own) and
  GAUSS_EXEDIR (its own folder), its scratch files where it runs. Given
  no job name, Gaussian reads its input from standard input and writes
  its output to standard output (gaussian.com, *Running Gaussian*,
  *Running under UNIX*): its input is the file the job names as its
  standard input (`stdin`), and its output is the job's log, followed
  while it runs as ORCA's and xTB's are, which `collect` says is the
  output to read. Why a run failed is read from its output; one that
  stops without saying why says what it printed last (*Gaussian stopped
  without saying why, after: ...*).
- **ORCA in parallel** runs through OpenMPI: with the cores left unset,
  all of a computer's go to a job, so ORCA is given `%pal`, which it runs
  through OpenMPI. Settings, *Calculations*, *Cores for each* set to 1
  runs it. Where this computer has no OpenMPI,
  the step's failure says so plainly, with what to do (2026-10-30): *ORCA runs on more than
  one core only with Open MPI, whose mpirun this computer does not have
  (the ORCA manual, 2.5.2.1): set Cores for each job to 1 in Settings, or
  install Open MPI*. Meno never runs it on fewer cores than asked without a word.
  Now (2026-10-31), the ORCA plugin looks for the program ORCA starts its
  processes with before any job is made - Open MPI's `mpirun` on macOS
  and Linux, Microsoft MPI's `mpiexec` on Windows, on the PATH ORCA's
  jobs are given: ORCA's own folder, where it was found, before the PATH
  Meno was started with - never the plugin's own environment's folders,
  which no job is given. Not there, each job runs on one core - no
  `%pal` written, one core asked, so that the queue counts it as one and
  as many run side by side as there are cores - and the step's line says
  so once: *run on one core: no MPI on this computer*. Never refused, whatever *Cores for each* says: it
  applies to every program, and those that need no launcher still take
  it. The failure above stays for a launcher found that ORCA's job then
  cannot run.
  A Hessian ORCA computes numerically at its own xTB - *Frequencies*, and
  a saddle point's first Hessian, *Computed* - takes one core on every
  computer, MPI or not, whatever *Cores for each* says (ORCA plugin
  0.5.9): no `%pal`, one core asked, as many side by side as there are
  cores. Run in parallel, a job one of whose displaced geometries' SCF
  did not converge was seen never to end; run serially, ORCA ends it
  with its own error, and that entry fails with ORCA's words. The
  numbers are the same either way; only the time differs. The line says
  only that it is computed numerically.
- **The options** are the method and basis set as text - as *Export*'s
  are - the dispersion, the solvation and its solvent, more keywords, the
  memory, and whether to keep the wavefunction (on unless turned off); the
  cores come from Settings, *Calculations*, as xTB's do.
- **The wavefunction is kept** (2026-10-11) with each molecule a step
  gives, as the output is - kept in the workspace's file, and given to a
  later step that takes it (a step's `files`: Multiwfn's NCI). ORCA's: its
  job then runs orca_2aim, installed beside ORCA, as its manual has it
  (9.2.9) - `orca_2aim input`, writing `input.wfx`, a WFX file (a kind
  Meno reads itself: FILE-IO.md), at the job's last geometry. What it holds
  to draw: the occupied orbitals alone - no LUMO's surface comes from it,
  though the orbital list, from ORCA's output, has every orbital's energy -
  and, where an atom has an ECP, no core: a density from it lacks the
  ECP's electrons.
  Gaussian's: `Output=WFX` in the route, and the file's name on a line of
  its own after the molecule ("read from the input stream, on a separate
  line", gaussian.com, *Output*): a WFX file, at the last geometry, in
  Gaussian's standard orientation, as the molecule read from its output
  is. A job that wrote none gives its molecules without one.

Not yet, and where it comes:

- **Gaussian on Windows**: its steps are offered on macOS and Linux only,
  until Gaussian's own documentation for running it on Windows is read;
  *Export* writes its input everywhere.
- **ORCA running in parallel** needs OpenMPI where programs are looked
  for; a Meno opened from the Dock is not given a shell's PATH, so a
  located OpenMPI comes later. With one core for each job (Settings,
  *Calculations*), ORCA needs none.
- **The version** of a program installed separately is what its output
  says, as the readers read it; Settings asks the program itself only
  where its plugin says how (`installed[].version`, since 2026-10-11 -
  no plugin Meno carries says so since Blender became Meno's own copy,
  2026-10-12, docs/RENDER.md), and then takes only a copy new enough.

### A job's results laid over what went in

Results that are what came in worked out - *Optimise*, *Minimise with
restraints*, *Optimise to a saddle point*, *Energy*, *Frequencies* - are put
down turned the way that lays each over the
entry it was worked out from (Horn's quaternion, as a structure in 3D is
laid over its drawing), and then as that molecule is turned on the page.
Conformers are laid over it as one, by the one they are first shown at, and
lie to each other as the program gave them; a molecule made in 3D from its
drawing is a set of conformers too, be it of one. Nothing is mirrored to fit.
A program may give its geometries in a frame of its own: Gaussian may
turn a molecule to its standard orientation before it works, and prints
its geometries so (gaussian.com, *Symmetry*, its description). The turn
is the view's, as any molecule's is: its geometry, its vibrations and
anything read from its output stay as the program gave them, and *Reset
orientation* shows it as the output has it. Its room in the result set
is made for it turned. A program that keeps the input's orientation is
laid over it as it is.

Results a step passed through, their atoms where they were - a
*Filter*'s, a *Tag*'s, a *Rank*'s - are put down turned as the molecule
each came from is (run `viewKept`): a water seen face-on in what came in
is seen face-on in the step's set, never edge-on as if its geometry had
changed. Its room in the set is made for it so turned, and copies of
one molecule are each turned as their own source was. The set keeps how
each was turned as it was laid out (`WorkflowSet.turned`, saved with
it), and its frame is fitted to them so turned at every edit after
(workflow/fitFrames `memberBoxes`): no molecule lies on the set's name.
Turned by hand, a molecule moves nothing, then or later, and stays so
turned as its step runs again and gives it with its atoms where they were:
one that what came in says the turn of - passed through, or laid over what
it was worked out from - until that is turned, and then it is turned as
that is (run `followed`); any other - the same conformers, searched for
again - always (run `asItStood`). The set is laid out for it so, and keeps,
beside a turn made by hand, what its source said then
(`WorkflowSet.turnSaid`, saved with it), to know a source turned since. A
run adds no turn of its own to what Undo takes back: undone, what stood
there before stands as it was turned. A larger look or size lays the
set out again for each as it is turned then (run `fitResultSets`). A room for
every turn - the ball about the molecule's middle - would make a set of
one long molecule two to five times as high (a decane's three), so the
turn is kept instead. A set saved before sets kept their turns opens as
it was saved, and stays so until it is laid out again. A molecule a step
moved or made with nothing to lay it over - a conformer search's, one
made from structures drawn - is first seen as a molecule opened from a
file is, by the one rule *Reset turn* gives back (utils/firstTurn): one
tied to a drawing lies as its drawing lies, unturned; any other is seen
along its principal axes (utils/align3d `principalTurn`) - its longest
extent across, its next up, its least towards the viewer - in the frame
it is first shown at, decided in one place (utils/firstTurn
`firstFrame`) for a step's results and a file's molecules alike: the
frame a file gives (a calculation's output shown at its last geometry);
else a conformer set at its lowest in energy (below), its frames sharing
that one turn so that showing another never turns the view; else an
optimisation's path at its end, the geometry it converged on and
the frame on screen as its set lands; else one of a single entry among
its frames at that entry; else its first frame.
**A symmetric molecule is turned so that no atom of it hides another**
(utils/atomsApart). Where the spread is alike two or three ways, within
2%, the axes of the spread do not say which way to look, and along many of
them atoms lie straight behind others. So its axis of symmetry is tipped 14
degrees towards the viewer, and it is turned about that axis to where the
two atoms seen nearest each other are farthest apart. The axis stands
upright where all three spreads are alike - the axis of highest order, the
broader end below: methane on three of its H, adamantane on three of its
CH, SF6 with an S-F bond up, a cube on a face, C60 on a five-ring. One
alike about its longest extent keeps that across the page (ethane,
ferrocene, PF5). One alike across a plane keeps facing the viewer, tipped
(cyclopropane), or, where that still leaves atoms hidden, stands upright
(a chair of cyclohexane, chloroform, triptycene). These last two kinds are
left as they were where no atom is seen within 0.3 A of another: benzene
and every flat molecule face-on, a linear one side-on. Of equal views - one
the other, or its mirror image - the lowest-numbered atoms choose, those on
top and nearest the viewer first. Left as the axes of the spread have
them: a molecule alike by chance, with no axis of order three or more
(allene's, by turning and reflecting, counts); one of more than 120 atoms,
where no turn shows every atom apart; and one of the last two kinds that no
such turn clears. A file saved before keeps the turn it was saved with.
So a bent three-atom molecule is seen bent and a planar one face-on, the
same geometry is seen the same way in every card of a run, and *Reset
turn* on a result just landed changes nothing. Only the view is turned;
its coordinates are as the step gave them. One passed through from a source never turned is seen as
that source is, unturned; so, for now, is one in a set held off the page.

**A conformer set shows its lowest until one is picked**, whatever put it
on the page - a search, *Remove duplicates*, *Rank*, *Filter*, *Energy
window*, an optimisation of each, *Join as conformers*, a file - and
wherever in the set it is: the step's order of the entries is not
changed, so the chip may say 2 of 3 (utils/firstTurn `firstFrame`,
utils/barsAbove `lowestFrame`; a set new on the page, molecules3dSlice
`heldOf`). The lowest is of those that finished; where one that finished
has no energy, or which finished is not known, the first is shown. A
conformer picked - by the chip, the keys, a row of the set's table -
stays, in the set it was picked in: through any edit, undone and redone,
copied, saved and opened (a conformer set's record says its `frame`, 0
too; one of an earlier version that says none was at its first, and
opens so: lib/fileForms `conformersShownAsSaved`). A set that shows its molecules one at a time does the same for each.

- **By the view's turn**, not by turning the coordinates, which would
  part them from the output they were read from (its vibrations, the
  surfaces asked of it later). A run shown again from *Runs* is laid over
  what comes in now; results undone and done again are shown as the
  output has them, the view's turns being no part of an undo.
- **A conformer set worked out by Gaussian** keeps each conformer in its
  standard orientation: the turn is one for the molecule, not each frame.
- **A result's vibrations are chosen and pointed at**, in a result set or
  in an output opened. The page's HTML lies in the layer cut off where
  the column begins (PDF.md), which lets the pointer through to the
  canvas, so what drei's Html lays flat on the screen - the list, the
  frames chip's slider and details - takes the pointer again
  (`PageHtml`), unless it says it does not.

### Step 7: procedures and copying (2026-10-08)

Built: a workflow's sets and steps in the selection, as the drawing's
parts are - copied, cut, pasted, deleted and moved with it; procedures,
saved from a workflow's step or set, put down again from Quick Add, and
kept in Settings, *Calculations*, where they are renamed, taken away or
saved as a workspace file. How it works: ARCHITECTURE.md, *Workflows*.

Decided by the maintainer (2026-10-08), as it was built:

- **A procedure is a whole workflow**: there is no saving a part of
  one. *Save as procedure…* on any step or set saves the workflow it is
  part of.
- **Copying is as with atoms**: the selection takes sets and steps by
  the same gestures, and copy and paste carry them.
- **Procedures are kept in Settings**, listed in *Calculations*, as the
  user's abbreviations are in *Dictionary*.
- **Shared as a workspace (.meno)**: *Save as file…* writes the
  procedure as a workspace holding its sets and steps alone; opened, it
  is a workspace like any other, and *Save as procedure…* keeps it.

Decided while building it, for the maintainer to confirm:

- **A box or a lasso takes a set or a step whose middle is inside it**,
  as it takes a molecule in 3D by its centre. A set taken takes what it
  holds along when it is moved or copied, selected or not.
- **A long press takes a set or a step with what belongs to it**
  (docs/EDITOR-2D.md, *What a long press takes*): held on a set's tab,
  the set with what it holds; held on a step's card, the step with every
  step wired to it, however far along - a wire joining the step that made
  the set it comes from to the step it feeds, a set the chemist drew
  joining none - the wires between those steps, and the result sets of
  those steps drawn nowhere. Where all of that is selected already, the
  selection is kept; a drag from there moves it as one step. Held on a
  wire, the wire alone (*Wires*), by the same rule.
- **A copy of a step carries its runs**: a pasted step is as
  it is set - its kind, who does it, its options - and has not run; its card
  lists the runs of the step it was copied from, what that last did first,
  each kept or not as it was there, and *Show* brings back what any of them
  gave (`workflow/run` `runsCarried`). So a step cut and pasted loses none,
  and a step cut and not pasted has them on the clipboard. That is all they
  gave: a chart, a table, a number and pictures as well as molecules and
  structures (*Earlier runs*). A picture whose bytes this Meno does not have
  is left out, and counted on the run's row.
  - A *Repeat* copied as it goes round carries its last run with what its
    exits held before the passes under way (`repeatPasses` `was`), never
    the pass it is in.
  - What a run gave is tied to the drawing pasted with the step where that
    was copied too, else to none (`utils/drawnLink` `relinked`).
  - Each run names its jobs as before: a job is then named by two steps, and
    its files are found by its id, in this workspace or another. A save of a
    workspace whose jobs' folders are gone says so (FILE-IO.md, *A step's
    jobs*).
  - The clipboard holds as much as the runs do: 120 molecules of 60 atoms
    are about 0.6 MB. A copy that cannot be made says so, and a cut then takes
    nothing.
  - A version that reads no runs in a paste pastes the step without them.
  - The record inside a picture - what Word or PowerPoint keeps of a copy -
    has the steps without their runs, and so has a procedure.
- **A pasted step names the pasted atoms** (`workflow/atomsNamed`).
  Enumerate's *Positions* are atoms of a drawing, kept by their ids, and an id
  is another atom on another page. Pasted with its drawing, the step names the
  pasted atoms. Pasted without, it names the atoms it named only where their
  structure is on the page and says what it said when the step was copied (the
  copy carries that: `WorkflowStep.names`, by `signatureOf`, as a molecule in
  3D knows its drawing). Otherwise - in another workspace, or with only some of
  those atoms copied - it names none, its card says *No positions yet*, and it
  does not run until they are chosen: never fewer atoms than were chosen, nor
  others. A procedure names none.
  - A file opened names them where every one is in its drawing, or in a
    structure one of its sets holds off the page; else none. A procedure
    shared as a file by an earlier version named atoms of the page it was made
    on, and the first structure put on its empty page would have been given
    those ids.
  - A run keeps the options it ran with as they were: they say what was done
    then, and set nothing.
- **A result set copied** with the step that made it is that step's still;
  copied without it, it is a set like any other. Either way it goes without
  the molecules a large set holds itself (2026-10-22): with its step, it is
  empty until the step runs again, or one of its runs is shown; alone, an
  empty frame.
- **A running step is not cut**, and is deleted only once asked about
  (*What a cut and a Delete take*). A cut says that it was left in place.
- **A procedure keeps the sets the chemist drew**, as empty frames for
  an input, **not those its steps made**: a wire from a result set is,
  in the procedure, from the step that made it. Put down, it is the
  selection, to be moved as one.
- **Quick Add offers every procedure saved**: one that needs a plugin
  not added is shown, but cannot be put down, and says what it needs.
  A wire let go on empty space offers none.
- **A conversation puts one down by its name** (CONVERSATIONS.md, *A
  procedure put down*): as Quick Add does, inside its frame, never
  selected; what a step leaves to the person goes down at its default,
  for them to set; one that needs a plugin not added is refused.
- **A plugin not here**: a step it did says who did it and how it was set as
  its card said then, kept with each run (`StepRan` `doer`, workflow/doneBy
  and doerKept; FILE-IO.md) - the line of a run set as the step is now, and
  each of *Runs* by its own. A step it has not run is named by another it
  did. A plugin that is here is asked itself, whatever a run keeps.
- **One no run names is named as Settings, Plugins names it**, never by
  its id: on a step's card, in a procedure's line and what it needs
  ("Screen - needs Tool: add it in Settings, Plugins"), in what a step
  says when run without it ("Tool is not added: add it in Settings,
  Plugins"), and in why a plugin added is stopped - by the list of
  plugins online's name where Meno has none of its own. Where Meno knows
  no name of it, it is "a plugin Meno does not know the name of", and a
  step run without it says "The plugin that does this step is not added,
  and Meno does not know its name: plugins are added in Settings,
  Plugins" (`absentName`, lib/calc/catalog; `absentSaid`, workflow/doers).
- **Which frames finished is not known** where a file's record of which
  frames failed, or are no minimum, did not read (`marksUnread`). One set
  of words says it everywhere (workflow/failures `RECORD_UNREAD`): a
  frame's bar and a file's line, "whether it finished is not known: its
  file's record of which frames failed could not be read"; a table's
  cell and Filter's `state`, "not known if finished"; a step that
  refuses it, "whether it finished, and so whether it is a minimum, is
  not known: ..." (`MARKS_UNREAD`).

### The look, and conformers chosen on purpose (2026-10-10)

Built, as the maintainer chose from pictures (decided: 18, 19):

- **Sets**: the name and count inside the frame, along its top - the top
  drags the set; no list of entries (the frames chip says each
  conformer's energy and population); a set made from the selection is
  made round what is drawn, labels included (an OH reaches past its O); a
  result set is as large as its molecules reach, each in any of its
  frames as it was turned when the set was laid out (*Results*), with
  room for its frames chip below it - as
  wide as all it says, of every frame: why its energy is not given ("no frame
  finished", "which frames finished is not known") and what it says after it - why it
  failed, its imaginary frequencies, its warnings (2026-10-31: a saddle
  point's chip ran into its neighbours', a failed one's past the frame) -
  and no larger than its name needs.
- **Steps' cards**: the icons in a column of their own - what it does,
  and its state's beside its state - and no rule; what it does and how,
  whole, on the lines it needs, four at most on a shut card, broken as its state is
  (pageGl/cardFace `settingLines`): with any one of its options changed it
  is whole still, for every kind of step. So a choice is said by its short
  name and by what it has before a colon (*Shading: Toon*), and *Render* by
  its width and what is chosen, a look without the parts it is made of; the
  opened card has every option. A step Meno does may say its
  options its own way (*Choose one*: *Lowest in energy*, *Number 3*).
- **Chips on the page** (*How it looks*): drawn at the page's scale -
  `--page`, set on the layer the page's HTML is drawn in as the zoom
  changes - from where each hangs, seen at every zoom, as the sets'
  names and the cards' words are (`utils/pageScale`). Each is laid
  out at that scale (CSS `zoom`, `pageSized`), its words set at the size
  they are seen at - not drawn at one size and scaled by a transform
  (2026-10-25; so the
  frames chip, a measurement's value and the notes over a
  figure; a thing's notice is drawn with the page) - once the zoom stands still.
- **Chips scaled while the zoom moves, laid out once it stands**
  (2026-11-05): laying out every chip at every frame of a zoom held a page
  of 283 molecules in 3D - some 14 700 elements in its chips - to a frame
  every 0.6 s. While the zoom moves, `--page` stays as it was last
  written and each chip is scaled from where it hangs by how far the zoom
  has gone from there (`--page-k`, notes alike: `pageTold`); a frame after the
  zoom stops, `--page` is written and each is laid out at it, its words
  crisp, at the size it was shown at.
- **Written as the zoom moves, half a per cent at a time** (2026-10-31):
  `--hair` that the cards' lines are as wide as (and `--scale` that ports
  are laid out by) lay out every card on the page again each time they
  are written - some 80 ms on a page of sixty steps, every frame of a
  zoom. While the zoom moves they are written only once it has gone half
  a per cent from the last written (`zoomWritten`) - half a pixel on a
  card two hundred wide, not seen - and, once it stands still, as it is.
- **Quick Add** opens at its point, up and to the right of it, whatever its
  size - never moved for it: where it would lie past the canvas the view
  eases along (docs/EDITOR-2D.md, *Menus on the page*), so nothing in it moves
  as a panel opens below its row.
- **No *3D structure* step**: *Conformers* takes structures drawn - RDKit's
  search, in its worker, as *3D structures* on the canvas makes them, with the step's
  own options - and *Choose one*, Meno's, takes one conformer of each
  compound. A plugin's step says in its manifest what it takes where it
  takes less than its kind (`takes`: CREST's search starts from 3D).
- **A structure drawn whose stereo is left open is not made** by
  *Conformers* (2026-10-22), where what is open could go more than one
  way: a stereocentre or a double bond that could have a configuration and
  is drawn without one (Meno's candidates: *Stereoisomers is Meno's*,
  below), giving two or more
  stereoisomers, or an allene's axis. The canvas's *3D structure* asks
  which is meant; a step cannot ask, and never chooses. The others are
  made, and the step's line names those not made by their places
  (*structure 3 of 4 leaves stereo open: put Stereoisomers before
  Conformers*, as each one's record says it, 2026-11-06). Each
  structure drawn that is not made - its stereo left open, one atom alone,
  or one that could not be made - goes to the step's *Failed* exit as it
  came, its record with it, failed - no result to stand on, so a table
  says so, a chart refuses it and "state = finished" leaves it - saying
  why ("1 double bond not specified: put Stereoisomers before
  Conformers"; what it was set aside for before kept beside it, "earlier:
  ..."; 2026-10-24): there it can be followed, and wired on, into
  *Stereoisomers* above all. Its open stereo is counted once each: an
  allene's cumulated bonds one axis, a cumulene of three one double bond. Where none is
  made, the step makes none and sets them all aside so. Until 2026-10-22
  the first stereoisomer was made without a word; until 2026-10-24 those
  not made were in no set, said on the line alone.
  - **A bridgehead its rings fix is no choice.** Adamantane's, cubane's or
    norbornane's open centres give one stereoisomer by Meno's count, so it
    is made, nothing said. Unwedged camphor gives two, and is not.
  - **Where a plugin chosen to find stereoisomers finds none that holds in
    3D** (a strained cage's), the structure is made as the embedding places it, and the line says so
    (*structure 3 of 4 made with its stereo free: no stereoisomer of it
    holds in 3D*).
  - Not seen: a metal's centre (square-planar platinum) and an axis of
    hindered rotation (a biaryl's); they are made as the embedding places
    them.
- **A lone atom or ion is not made, and said so** (2026-10-23): one atom
  alone has no 3D structure, as on the canvas (*structure 2 of 3 left
  out: one atom alone has no 3D structure*); where every one is, the
  step fails, saying so. A structure made of its parts makes its first
  molecule, and names what it left out (*structure 3: its Cl− left
  out*, a salt's counter-ion; *its 1 other part left out*). Until then
  each was passed by without a word.

Decided while building it, for the maintainer to confirm:

- **What *Choose one* ranked by** is said in its card: the conformer
  chosen, of how many, and the program and method that worked out the
  energies, as the molecule's calculation says them (*#1 of 9, lowest ·
  RDKit · MMFF94*). Chosen by its number - in the order the step before
  gave them - the energies are not used and not said.
- **A conformer search from a drawing runs in the plugin's worker**, as
  on the canvas, not as a job: it does not go on when Meno closes. A
  search on molecules in 3D is still a job.
- **The conformers it chose from are set aside**, kept with the set as
  any step's are: the set's count says *1 conformer of 1 compound*.

Then, of the leftovers the maintainer chose:

- **A set's frame is its members' room** - an atom added past its edge,
  one moved on its own, one made another element, a member deleted - as
  part of the same edit, one step to undo (`framesFitted`, settled on each
  edit of the workspace's document). A member moved whole leaves it as it
  is until the pointer is let go (`framesSettled`, joined to the
  gesture's step), so that it can be dragged out. A frame's side dragged
  out by hand is kept where it was put, and the frame is never dragged
  smaller than its members' room (the maintainer, 2026-11-27; from
  2026-11-11 until then frames were not sized by hand).
- **Sets, steps and wires fade out as they go**, as they fade in; a
  deleted one is left as it was, taking no pointer, for the fade.
- **A thin bar on a running card** fills as its jobs end, where it runs
  several (*Running · 3 of 9*). A single job's program saying how far it
  is comes where a program's documentation says how it says it.
- **CREST optimises a set of conformers in one run** (*Optimise*, `crest
  --mdopt`, as its documentation's "Ensemble Optimization" has it): the
  entries of each molecule - the same atoms in the same order, the same
  atoms bonded to each other (whatever the bonds' orders: a ring drawn as
  another Kekule structure is one molecule), of the same charge and spin, as one ensemble file holds one
  molecule's ("Coordinate Files"; bonded the same way since 2026-11-02:
  two of another constitution whose atoms came in the same order went into
  one before) - written into one ensemble file, optimised, and
  read back from `crest_ensemble.xyz` in the order they went, each with
  its energy. GFN2-xTB, GFN1-xTB or GFN-FF, and a solvent; one method,
  not the search's two.
- **Each conformer's population, as CREST works it out**: the weight of
  each conformer's set of rotamers in the table CREGEN prints, read by the
  plugin and given back as the output form's `populations`, which a
  conformer set takes as its molecule's shares - what its chip shows -
  in place of Boltzmann's at room temperature from the energies alone.
- **How CREST took conformers as one, as its run printed it**
  (2026-10-24): the thresholds CREGEN prints with its sorting - its RMSD
  threshold (Å), its rotational-constant threshold (a relative
  difference), its population threshold and its energy window (kcal/mol),
  each the last value the run printed - are said on the conformer set's
  frames chip, under *Same conformer (CREGEN)*: never as asked, never a
  default. One it does not print is not said. A search's results are of its run, so the conformer
  set keeps them; a job run on each conformer keeps its own with that
  conformer, never with the set.
- **Each conformer's degeneracy, as CREST finds it** (2026-10-13): the
  number of its rotamers alike, from the same table (`degen`), given back
  as the output form's `degeneracies` and kept with the molecule
  (`degeneracies`), said to be the search's own (`countsFrom`). Meno's own
  Boltzmann weights - a *Populations* step's, and the chip's at room
  temperature where no step found any - count each conformer that many
  times, as CREST's do, and nothing beside it: n-butane by GFN-FF, its
  gauche form found twice alike, is 52% anti and 48% gauche either way,
  not 68% and 32% as counting each once would give.

Not backward compatible: a workspace or procedure saved with a *3D
structure* step opens without that step (no shim before 1.0).

### Ports and exits (2026-10-21)

Foundation PR 5 (WORKFLOWS-FOUNDATION.md, *Steps, ports and exits*):

- **A kind declares its inputs and its exits** (`workflow/kinds.ts`:
  `inputsOf`, `exitsOf`). A kind that takes one set has the one input
  `in`; a kind's first exit is the set its kind names (`made`), and a
  kind that sets entries aside declares a second: *Energy window*,
  *Outside it*; *Remove duplicates*, *Alike*; *Choose one*, *The rest* - a
  conformer set, as the conformers not chosen are.
- **A wire ends at a step's input** (`{ step, port }`) **and starts at a
  set**; a step's card has no port that gives. A wire drawn into a step
  without naming an input goes to the first input that takes it.
- **Every exit is a set, made with its step**, to the right of the card,
  the second under the first and half as high, holding nothing and saying
  *Not run yet* until the step runs - so that a chain is wired up before
  anything has run. A step put down without a set for one of its exits
  (pasted alone, say) is given one. Deleted, a step takes with it the
  exits' sets that never held anything, and the wires out of them; one
  that holds something stays, a set like any the chemist drew.
- **What a step sets aside is molecules in its second exit's set**, in
  plain view, counted; it was a list kept with the first set, shown struck
  through under its tab. What the exits hold adds up to what came in -
  held by a test on each of Meno's steps that sets entries aside, against
  answers worked out by hand.
- **A procedure keeps its steps' exits** as empty frames, the wires
  leading on from them.
- **A later input may be optional - *where wanted*** (`StepPort.optional`,
  2026-10-29): the step runs with nothing wired into it - an Energy
  diagram's *Connects*, Add's *Number*. A kind's first input is always
  needed; every later one not marked optional is too ("Nothing comes into
  Second"). Two optional inputs may go together (`together`): both wired,
  or neither ("Reactant side is wired: wire Product side too, or
  neither"). An optional input looks as any other: the card's line names
  what is needed, and never an optional one (`kinds` `laterPortsNeed`).
  Wired, any input - optional or not - must give what it takes, by what
  its set gives, run or not yet (flow `givesOf`): one wired from a set
  that came to hold a table or a chart says so ("Second takes molecules
  in 3D or conformer sets"), and the step does not run as if it were not
  wired.

Not read from a workspace saved before this: a wire into a step by its
number alone, or out of a step, and a result set that does not say which
exit made it (pre-alpha: no reading of older files - the chemist draws
them again). Not yet: a kind with two or three inputs, and matching them
on a property - none of Meno's kinds takes two yet; the first come with
the structure steps and *Path search*. *Tag*, which writes the property
they match on, comes with Meno's own nodes.

### Exit ports (2026-11-05)

Each of a step's exits has a port of its own on the card - what it kept,
and what it set aside or could not do - as each of its inputs has (the
maintainer, 2026-10-31). A wire still starts at a set (`WireEnd`): the
port is that exit's set's.

- **Where:** down the card's right edge, in the order its kind declares
  its exits (`exitsOf`), each as far down as the input of the same place
  on its left (look `stepGives`, kinds `exitPlace`): the first level with
  the first input. A kind has three exits at most (*Atom map*), and three
  fit on a card shut, as three inputs do. A kind of four inputs -
  *Optimise to a saddle point*, its *Restraints* the fourth - has a card
  one port's step taller (look `cardHigh`, kinds `cardHighOf`; 2026-11-11):
  its inputs a plain list down its left edge, each on the card and named -
  so has a *Repeat*'s, for the four ports on its right side -
  and its card's frame as tall wherever a card is measured - placing,
  wires going round it, fitting the page, choosing by a box.
- **The line to an exit's set** leaves from that exit's port (place
  `exitStart`), and placing a set keeps that line clear, as before: the
  exit is the set's own, read from it where it is made - run again, kept
  under the first, made with its step (place `lineFrom`) - and said, as
  its placing must, for one not made yet (place `placeFor`).
- **A wire drawn out of an exit's port** is drawn out of its set, and
  starts at that port, drawn and made (place `wireStart`): a step's
  result set's frame gives from no port of its own - a set the chemist
  made gives from its frame's right side. A wire drawn back from an
  input is let go on the port.
- **Not named beside it** while its set is on the page beside it: the
  set's frame names it. Its label says which it is ("Failed out of
  Optimise"), as an input's does. Held off the page, it is named beside
  its port (*Exit names*, below).

It is the first part of the direct wiring the maintainer asked for
(2026-10-31): steps wired to steps, a result set's frame shown only
where its exit is not wired on.

### Held results (2026-11-05)

A step's result set whose exit is wired on to another step is held off
the page (workflow/held): what it holds is kept in the set itself - its
molecules in 3D in its collection, its structures drawn in its drawn
collection, as a large set keeps them (WORKFLOWS-FOUNDATION.md, *What a
set shows*) - and its frame is drawn nowhere. The wire runs from its
exit's port on the card straight to the step it goes into, and the step
takes what the set holds from there, as from a large set. The second
part of the direct wiring the maintainer asked for (2026-10-31): a
page of sixty steps shows the steps and the frames of the exits not
wired on, not one frame for every result.

- **Held is never stored**: a set is held where it is a step's result
  (`made`), a wire leaves it, and the chemist has not opened it
  (`WorkflowSet.opened`, saved with it). One rule keeps the page so
  after every edit (`heldSettled`, the workspace's document's settle),
  in the same step of the history as the edit: a wire drawn out of an
  exit holds its set; the last wire out taken away - deleted, picked up
  and let go on nothing, or gone with the step it went into - lays it
  out again, as its step's run lays out what it gives. A file opened is
  settled so too.
- **Moved, not copied**: what leaves the page is in the set alone, and
  a file keeps it once. A molecule in 3D keeps all it held, and the set
  keeps the id it had on the page (`heldIds`, this session's only): laid
  out again, it is that molecule again, and a text shown from it, or a
  chart's point, finds it. A structure drawn keeps its atoms' own ids
  and its record, and is laid out on them again where they are free
  (document `appendModel`): what a step after it worked out from it is
  the same, held or shown, and no step is *Changed* by wiring alone
  (held.test).
- **Only what it alone holds leaves**: a molecule another set holds too -
  one a chemist's frame was drawn over - stays on the page, that set's,
  and is taken up again where it is as the held set is laid out.
- **A run fills a held exit off the page**, whatever it gives - one
  entry or a thousand: its frame stays where it was, drawn nowhere.
- **A set not held lays out what a run would**, derived, never marked:
  the structures a large result set shows deleted, the next it holds
  come on in that edit's own step of the history, and one undo gives back
  all as it was (held.test).
- **It lies nowhere on the page**: what finds sets by their frames -
  where a set or a card goes, a box or a lasso, the selection's own set,
  a molecule pasted beside a set - passes it by. A box that takes a step
  takes its held sets with it, so that a copy keeps the wires out of
  them.
- **Laid out again**: where its frame was, where that is clear, else
  where its step's results go; its molecules turned as they come - a
  turn given on the page is not kept while it is held. Its step's other
  exits' sets are then kept under its first, as a run keeps them (run
  `keepExitsUnder`): one moved onto where its frame was goes down.
- **Folded, never cut** (no abrupt changes): a frame being held shrinks
  and fades into its exit's port, about that port, over Meno's base time
  with its ease (App.css `meno-fold-out`); a frame shown again grows out
  of it the same way (`meno-fold-in`). Its wires start at the port
  either way (`wireStart`), so none of them moves.

- **Opened in place**: a click on its exit's port shows it on the page,
  and another holds it off again; so does *Show on the page* in its
  port's menu (right-click), or *Show its results on the page* in the menu
  of a wire out of it. Each is one edit, undone as one. Choosing a step's
  atoms on the drawing opens what comes into it, held, first: its
  structures are where they are chosen. Opened, it is laid out where its
  frame was, where that is clear, its line from its port.
- **Said by its port**: the pointer on a held exit's port says what its
  set holds, beside the port - its name, then its count in the words a
  large set's tab says it in ("Failed · 3 molecules") - in a chip as
  a molecule's frames chip is drawn, but whole: it stands on the port's
  wire (workflow/exitNames `exitChip`, by WebGL). Nothing where it holds
  nothing. Its step's exit names go while it is said. The port tells the
  store (`exitPortHovered`), as a click on it does (`exitPortClicked`),
  whatever draws the port.

### Exits that set aside (2026-11-05)

An exit for what its step sets aside - the rest of a Filter, the
alike of Remove duplicates, those that failed (kinds `StepExit.of`) - wired on
to none and holding nothing, not run yet or given nothing, is drawn as
its port alone: its set's frame is drawn nowhere (workflow/onPage
`unseenSets`). On a page of many steps, most exits that set aside are
empty, and each was a frame saying *Not run yet* or *0*. The third part
of the direct wiring the maintainer asked for (2026-10-31).

- **Holding nothing**: no member - its members known, as every set a
  step makes has them; a set read from an older file, its members to be
  looked for in its frame, is shown - nothing held in it, no table,
  number or chart, none not read and none not kept. A set that says any
  of these is shown.
- **Only those that set aside**: a step's first exit is shown as it was,
  *Not run yet* until it runs, and so is a later exit that is no one's
  rest - an Atom map's *Bond changes*.
  A set says *Not run yet* while it holds nothing: one holding what a run
  gave - a step copied with its input and its results, whose exit a paste
  carries - says what it holds, as it shows it (`countSaid`).
- **Given anything, laid out** as any result set: where its frame was,
  where that is clear - kept under its step's first exit's while it was
  drawn nowhere, as it is while shown (run `keepExitsUnder`) - else
  where its step's results go. Given nothing again, its port alone,
  folding into it as a held set does (*Folded, never cut*).
- **Wired on, held**, as any exit's set (*Held results*); opened, shown,
  though it holds nothing.
- **It lies nowhere**, as a held set lies nowhere: where a set or a card
  goes passes it by, and a box that takes its step takes it with it.
- **Derived, never stored**: worked out again as the sets, wires or steps
  change, the same answer kept the same while only cards move, so that
  the page does not work out its frames again for a card dragged.

### A step added from an exit (2026-11-05; where it goes: the maintainer, 2026-12-20)

A wire drawn out of a step's exit's port - or out of a set the chemist
made - and let go on empty space opens Quick Add there, as before. The
step chosen is put **where the wire was let go** (model `addStepFrom`,
place `placeNearest`): the input the wire goes into lies at that point, so
that the wire ends where the chemist let go - at a slant, where that is
where it was let go. It was put close by the card it came from before
(2026-11-05); the chemist found a step added one after another did not go
where he put it.

- **Where it would lie over something**: within `BETWEEN` of a set, a
  card, a structure, a molecule in 3D or a wire, counted as tall as its
  words can draw it closed (look `CARD_TALL`), it goes to the nearest
  clear place, looked for outward from the let-go point in steps of
  `BETWEEN`, ring by ring: in each ring straight down first, then to the
  right, then the rest nearest first. Never over one.
- **One rule for both**: a step added from an exit and one added from a
  set the chemist made are placed alike; a kind none of whose inputs takes
  what the wire gives is put where it was let go too, unwired (`placeCard`).
- **Nothing else moves**: steps on a page stay where they were put; only
  the step added is placed (the maintainer, 2026-10-31).
- **The exit's set is no hindrance**: wired on, it is held off the page,
  and the card may stand where its frame was. Where the chemist opened
  it, its frame stays, and the card keeps clear of it.
- **Clear by what is drawn**: the card, and every card it keeps clear
  of, counted as tall as its words can draw it closed (look
  `CARD_TALL`), so that the frame of its first exit, beside it, never
  comes within `BETWEEN` of a card above whose words run long.
- **One edit**: the step and its wire are one step of the history,
  undone together; the step is brought into view with the sets it will
  give, as before.
- **Every path has a let-go point**: Quick Add from a wire is the only way
  a step is added from an exit or set (the conversation's `addStep` adds
  none wired), so there is one rule.

### Exit names (2026-11-07)

Where a step has more than one exit, an exit whose set is on no page
beside it - held off it - is named beside its port (workflow/exitNames),
since no frame names it: outside the card's right side, just above its
own port - its capitals' middle 7.5 px above its wire, so that a p or a g
stands clear of it, and nearer it than the port above, so that a
name never reads as the one beside the other (2026-11-11; it stood half a
port's step up, between two ports) - between the wire that leaves the
port level and the line above it, through neither - in the quiet words an
input's name is in.

- **No wire of its own card runs through one** (look `pastWords`; it ran
  through the name of the exit below its own, and what a step gave read as
  what failed). A wire that would is level to the end of the name and turns
  up or down past it, wherever what it goes into lies: beside the card,
  lower, straight below, to its left. One that meets no name goes as it
  would without them. Where what it goes into stands close beside the
  names, it turns in the room there is, 12 px at least (`WORD_TURN`); a
  step's result is put that much further out where the names under its exit
  are longer than the usual gap leaves room for (`gapPast`).
- **Nor does one run on the line above it** (look `underGiven`). Where the
  set an exit gives stands beside the card, a wire out of an exit under it
  to a card past that set goes under the set, turning down short of the
  names, however tall the set: up, it had only the narrow room between the
  names and the set, where that set's own line turns, and the two read as
  joined. Where the way under would run on that line too - past a name as
  short as a *Repeat*'s *Out*, or out of an exit with a name under it - it
  goes as it would without the set's line.
- Dragged nearer than that, and for any other wire that crosses there, the
  wire passes behind the name: it is not drawn in a piece of the page as
  long and as high as its letters (`nameBacks`, `wireRibbon`), and is whole
  again past it. Nothing is painted there: a drawing under a name is seen
  whole, its bonds uncut. In a talk, where the names are gone, no wire is
  left out.
- **None is cut.** The first is on the lines it needs, each short of where
  its set's frame, or the next step's card, would stand (`GAP` out from the
  card; `nameLines`): broken at its spaces and after a hyphen, and a word
  wider than a line where it goes on ("Stereo-", "isomers"). Its last line
  stands just above its port, the others over it, where no port is. Those
  under it are each on one line.
- **Drawn by WebGL** (pageGl `PageTexts`), placed as the page's other
  words drawn so are (`usePlaced`): gone where the page's words are too
  small to read, and while a talk is given.
- An exit whose set is on the page is named by its frame, as before.

### A set that sets aside what is unsure

A set of a PDF's compounds (docs/PDF.md, *A PDF's compounds as a set*)
gives from two ports, as a step gives from an exit for each way its
entries go: its own, the rows that need no check, and *To check*, the
rows its table marks with the warning sign. Of forty compounds three of
which are unsure, the three come out of *To check* and the thirty-seven
out of its own port: what goes on is what was read with certainty, and
the chemist has three rows to look at, not forty. No step is added for
it: the set is where the PDF's reading gives its rows, and its ports are
that reading's exits (one role per node).

- **Which rows**: the rule the table's sign goes by, one rule for both
  (utils/rowCheck `rowCheck`): a row is to check while one of its sources
  says why - a number set under two structures, a caption shared - or a
  part of its drawing is still marked unsure, on an atom read from a
  figure that is not said to be checked, or on a bond to one.
- **Answers rejoin**: a row answered goes from *To check* to the set's
  own port at once, as its sign goes - and only that row. An edit
  answers what it changes (a part changed loses its mark, and only that
  part): the chemist's own, or a conversation's (*Keep* keeps it; while
  it waits, the drawing is as changed and the row with it, and *Discard*
  puts both back). *Checked against the figure*, in the structure's
  menu, answers the row whole, its number's doubt too: the chemist has
  looked at it against the page. *Undo* puts it back, as it puts back
  an edit. The card beside *To check* asks of each such row beside the
  page's own figure, and which of two structures has a number
  (docs/PDF.md, *Asked beside To check*).
- **In the table**: the rows stay one list, as before; the sign says
  which go out of *To check*.
- **Steps run on demand**: a row answered changes what comes into the
  steps wired from both ports, whose cards say *Changed · run again*.
- **How it looks**: *To check*'s port stands on the set's right side, a
  port's step below its own (look `checkGives`; half way to its foot in a
  set too low for that), named as an exit is (*Exit names*). Pointed
  at, each port's tip says what it gives now: "Compounds of paper.pdf ·
  37 structures", "To check · 3 structures".
- **Wires**: a wire from *To check* is saved as from that set with
  `exit: "check"` (`WireEnd`); a wire with no `exit` is from the set's
  own port, as every wire saved before was - a file saved before opens
  as it was saved, its wires from a PDF's set giving the rows that need
  no check (no converter: nothing is read differently but that). The
  same port wired twice into one input is one wire; both ports into one
  input are two sets, each row named by the port it came from (*Several
  wires into one input*). *To check* of any other set gives nothing.

### The same conformer (2026-10-22)

The maintainer's rulings of 2026-10-21 and 2026-10-22:

- **One definition, app-wide**: two geometries of one molecule are one
  conformer where all its atoms, hydrogens included, lie within 0.01 Å
  RMSD of each other - the maintainer's standard for structures fed to
  quantum calculations, which keeps OH and NH rotamers apart - at its
  least over the ways the molecule maps onto itself, laid over by turning
  and moving, never by reflecting (`workflow/sameConformer`; Meno's own
  page keeps each conformer once by it - WORKSPACE.md, *The page's
  conformers* - and Meno's *Remove duplicates* applies it, while a plugin's
  *Conformers* step gives every one its program made: PLUGINS.md). The
  ways are those of its atoms but the hydrogens hanging on one atom, at
  most 1,000 - searched for atom by atom, each taken only to one of its
  kind and bonded as it is, the search stopping past them, or past
  200,000 steps - each bond taken onto
  one of its order - a ring of single and double bonds in turn, of 4n + 2
  atoms (Hückel's rule), all of one: which of a benzene ring's bonds a
  Kekulé structure makes double is no part of its shape, so a phenyl
  turned half about its bond is the same conformer, while a
  cyclooctatetraene's double bonds stay where they are; those hydrogens
  are matched to the nearest of their kind once the rest are laid over.
  Past 1,000 ways - a centre with seven alike arms has 5,040 - its atoms
  are taken against their own alone: a duplicate can then be missed,
  never two different conformers made one, and *Remove duplicates* says so on
  its line: *1 compound has more than 1,000 symmetric ways: duplicates of
  it could be missed* (the page, on its *The same within* row). (The
  search for the ways is quick: Pd(PPh3)4's, millions, pass 1,000 in some
  40,000 steps a search, 12 ms in all - Apple M4, 2026-11-01.)
  Meno's *Remove duplicates* has no threshold of its own any more (it was 0.125
  Å, its atoms in their own order).
- **A conformer's mirror image**, in an achiral molecule, is kept apart by
  default: an average by atom over both needs both - enantiotopic atoms
  (methoxycyclohexane's C2 and C6) swap values between them. *Remove duplicates*
  can count it in instead (*Mirror images: Counted in*): the one kept
  stands for both, its degeneracy 2, and keeps the atoms the mirror image
  swaps (`mirror`: its atom i is atom `mirror[i]` of the mirror image) -
  carried by every step after it, an optimisation's included. It counts 2
  whether or not the search came upon the mirror image, and however often
  it came upon either - the shares would hang on the sample else - and 1
  where it lies over its own mirror image, by the one definition above
  (all atoms within 0.01 Å): butane's anti form 1 and its gauche form 2,
  cyclohexane's chair 1 and its twist-boat 2. (This is a count of hands;
  what its share counts by takes each one's symmetry in as well: *How much
  a conformer counts*, above.) Where the mirror image did
  not come, the atoms it swaps are worked out from the one geometry
  (`workflow/mirrorImage`): the way the molecule maps onto itself, as few
  of its atoms changing places as may be, by which every hand of the
  geometry reflected is again what it was - at each centre of four
  neighbours, a CH2's two hydrogens so changing places; at a sulfoxide's S
  or a phosphine's P, no amine's N; at a metal's donors; along an allene,
  and along a biaryl's axis where its drawing states it - and each double
  bond's cis and trans. Where no way does, the mirror
  image is another compound, and none is counted in, whether or not the
  key of its configuration tells the two apart. A count above one that a
  conformer came with, its search's own (CREST's `degen`), holds its
  mirror image already and stands; a second *Remove duplicates* does not
  double what the first counted, and counts 1 where a step between has
  brought the two forms to be one. Of a compound with more than 1,000
  symmetric ways a mirror image is counted in only where it was found, and
  the line says so. A geometry not settled to within 0.01 Å of its
  symmetry counts 2 where settled it would count 1. The step
  says *1 mirror image counted in (degeneracy 2)*; *Populations* counts
  both. An average by atom over conformers takes the mirror image's
  values by the permutation, and one that cannot refuses such a set,
  saying why (none is built yet). Counting in asks which stereoisomer
  each entry is first, and refuses where one is not known: a chiral
  molecule's mirror image is its enantiomer, never counted in. Meno tells
  it, or the plugin chosen for it, which the step then names (PLUGINS.md,
  *Configurations*).

### The runner seam (2026-10-22)

Foundation PR 14, its first part (WORKFLOWS-FOUNDATION.md, *Where jobs
run*):

- **A runner says where a job runs** (`lib/runners`): it starts a job,
  says how it stands, gives its log and files, stops it and takes it
  away. This computer's is the one built in step 2, now behind that seam;
  a runner for another machine hangs on it later as a plugin of its own,
  its jobs named by it (`<runner>:<job>`). There is one runner yet, so no
  step offers *Runs on*.
- **This computer's runner knows its resources**: Settings, *Calculations*,
  *Jobs*: *Cores for each job*, *Cores jobs may use* and *Memory jobs may
  use*, the computer's own cores and memory beside them (*of 10*, *GB of
  32*). Meno tells the runner what jobs may use as it starts and as
  Settings changes (`.limits.json` in the jobs folder); the runner reads it
  as it looks for a waiting job's turn.
- **A plugin declares a job's memory** (`prepare`: `memory`, in MiB).

Its second part:

- **Where jobs run** is chosen in Settings, *Calculations*, *Jobs*: Meno's
  own folder, or a working folder the chemist chooses, in which Meno makes
  a `meno-jobs` of its own. It is changed only while no job waits or runs,
  so that one queue never spans two folders; jobs made in the folder before
  are still found and read. Meno keeps the choice in its own data folder,
  and a runner reads it there - it takes a job only from one of those
  folders, never from where it is told.
- **A job's folder is named by what it is**, path-safe: its entry's name
  and its step's, small ASCII letters, digits and hyphens only, and eight
  characters of an id of its own (`water-optimise-3f9a2c1d`) - a name in
  Japanese or with spaces gives what ASCII it has, or *job*. Jobs made
  before, named by a UUID alone, are still read.
- **A folder chosen and not there** - a drive not connected, a network
  folder away - is still the one chosen: no job is made in Meno's own
  instead. A step run then fails, saying so, and Settings says so beside
  the folder, until it is there again or another is chosen.
- **A folder on the computer's own disk** is advised, in Settings: a
  network or synced folder may not keep a file's lock, nor move a file
  whole, as a job's record and its queue need, and a sync may bring back
  or take away a job's files as it runs.
- **Clearing finished jobs takes only folders named as Meno names jobs**:
  whatever else is in the folder chosen is left as it is.
- **A folder others can write in** lets them put a folder there that looks
  like one of Meno's jobs. A runner takes nothing from it that Meno did not
  ask for (a job's program, arguments and environment are checked against
  what Meno would give it), and output Meno cannot account for stops its
  step (*Job keys*); still, choose a folder only you write in.

Not yet: *Show files*, on a step's menu, opens a job's folder, and an
entry's menu does not yet.

### Job keys, and a job taken up again (2026-10-22)

Foundation PR 9a, its first part (WORKFLOWS-FOUNDATION.md, *A job's key*;
question N):

- **A job's key** is the SHA-256 of what it runs - its input files, its
  program and arguments, what it reads as its input, the programs run
  after it - and of its plugin's version and its program's (`lib/jobKeys`):
  the version a program installed separately says, else what the plugin's
  worker says it runs. Its files in any order give the same key; any byte
  changed, another. The cores a job is given are in its input where its
  program is told them there (ORCA's %pal, Gaussian's %NProcShared, xTB's
  `-P`), so a job given other cores is another job.
- **A program installed separately is in the key as it is now**: where it
  is, its size and when it was written (jobs.rs `stamp_of`) - one replaced,
  though it says the same version, or says none, gives another key. Where
  that cannot be told, the job runs, and none is taken up again. The key
  is hashed by the browser's own SHA-256, off Meno's way: a job's input
  may be a wavefunction of many MB.
- **Not in the key**: the environment Meno gives a job - the same for
  every job, but for the threads its program is told (`OMP_NUM_THREADS`
  and the like, from *Cores for each job*), which change no result beyond
  the last digits, the order sums are taken in. A program that takes no
  seed, or one Meno does not give it - a conformer search, an embedding -
  gives another result each run: taken up again, a key gives the result of
  the run it was first run for, not one of the others it might have given.
- **Same key, same result.** A job whose key this workspace has run to the
  end - in any step's last run, or one it keeps - is not run again while
  its runner still has it: what it gave is taken up again, and the step's
  line says so (*Reused*, or *2 reused*). How long the run took counts
  the jobs it ran alone: one taken up again ran then, not now
  (`workflow/runTime`; 2026-11-11, before which a run of a step two days
  on said it took two days). Only within one workspace: no
  cache on the computer decides what runs. Its folder cleared since, it is
  run again.
- **A step deleted takes no job's folder away**: another step's run may
  have taken one up again, and a copy of the workspace saved elsewhere
  names the same jobs. Their folders go when finished jobs are cleared.
  (A Render job takes its own away once its picture is on the page; so
  does a job started for a step deleted before its run began - never one
  taken up again.)
- **What a job gave is kept as one digest**: the SHA-256 of its log and of
  every file in its folder, each by its name, read as its run is brought
  in (jobs.rs `digest_of`), and kept with the run beside its key. The
  files the system writes as a folder is looked at - `.DS_Store` and `._`
  files, `Thumbs.db`, `desktop.ini` - are left out: *Show files* never
  makes a job one Meno cannot account for. Each check reads the outputs
  in full, streamed through the hash - a run's wavefunctions and cube
  files, of hundreds of MB, as it is brought in and as it is taken up
  again: nothing less says they are the same. A job is
  taken up again only where its digest was kept, and what it gives then
  must be the same: its files changed since - written over, added to, or
  taken away - stop the step (*its files have changed since they were
  read*), as other output Meno cannot account for does.
- Kept with the workspace: each run's jobs' keys and digests, one for each
  job.

- **Output Meno cannot account for stops the step**, naming each job and
  why, and nothing comes in: a job whose key is not the one it was asked
  for with (its folder holds another job's), or one the run neither
  started nor took up again - made more than a minute before the run
  began. Each job keeps its key with it (`job.json`).

- **Adopt**, on the step's menu, one item for each such job (*Adopt
  water-optimise-3f9a2c1d*): that job's output taken as the step's result
  on purpose, recorded with when, the run taken up again as it stood - any
  other such job still stops it. The step's line then says so (*2
  adopted*), and its run keeps each job adopted with when; all of it kept
  with the workspace.

  What an adopted job gave says so in its calculation (`adopted`, with
  when), so its line begins *adopted output* wherever it is shown.

- **A job's folder found without its record** - what it was to run, but
  nothing of how it ran - is output Meno cannot account for too, not a job
  gone: it stops the step (*its folder has no record of how it ran*), and,
  adopted, is read as a job that ran to its end.

### Failed entries (2026-10-22)

Foundation PR 8c (WORKFLOWS-FOUNDATION.md, *Failed entries, and running
them again*; the maintainer's rulings of 2026-10-22):

- **A calculation's second exit is *Failed*** (Optimise, Energy,
  Frequencies, NCI; a conformer search's takes the molecules it could not
  search). Its set is made with the step, under the first, and moves
  down with it as the first grows.
- **A step is done where anything was.** What it could not do goes out of
  *Failed*, each entry as it came in - or as far as it came - saying why;
  what follows runs on what was done. It fails only where nothing was,
  saying why in the program's own words. The line counts the failures
  by kind: *1 of 3 failed (1: not converged)*, and gives the reason where
  every one of them was refused for the same one: *2 of 3 failed (2:
  refused: Bond orders unknown)*.
- **An entry the chemist's answer set aside has not failed** (*A step that
  asks*: how one without hydrogens is protonated, which of several is meant):
  it comes out of the same second exit with why on it (`set_aside`), as out of
  every other step's, with no failure, and the line counts it apart: *2 of 3 ·
  1 set aside*. The exit is named by what stands there: *Set aside*, where all
  of it was, *Failed and set aside* beside others that failed. Where nothing
  else came in the step is done, not failed.
- **The kinds of failure are core's**: not started, stopped before it
  finished, the program stopped with an error, refused, another molecule
  came back, no geometry came back, not converged - and *failed* for any
  other. A plugin names one of them; its own words are always kept beside.
  Where the program stopped with an error, its words are said with it on
  the step's line, the chip and its tip: *1 of 1 failed (1: the program
  stopped with an error: <why>)*, on one line however the program broke
  them over lines, a chip's cut at 80 characters with an ellipsis, whole
  in its tip and its record; the line says them once, where every such
  failure gave the same words. A conformer table's cell and Filter's
  states say the kind alone. *Refused*, *not started* and *failed* do not
  say what happened: on the step's line, not on a chip, their words follow
  where all that failed did so for one reason. A reason too long for the
  card's two lines is cut there with an ellipsis, what stands after it
  kept, and is whole in the card's tip. The other kinds say what happened
  already: their words are in the record.
- **An optimisation that did not converge is not done** (until
  2026-10-22 it was passed on as a minimum): its path and the last
  geometry it reached go out of *Failed*, the failure on that geometry,
  so that *Take frames* can take it on.
  An optimisation - a saddle point's too - that took the most cycles its
  program allows is so, however its program ended after: ORCA's is read
  by its marker words ("did not converge but reached the maximum number
  of optimization cycles"), never as a result even where
  ORCA then ended normally, and said *not converged* with how many cycles
  (2026-10-30). A plugin's reason for a whole job is of the kind it
  names, one of core's, else a program's error.
- **A plugin may refuse one entry alone** as it prepares the others'
  jobs (an isotope's frequencies in xTB); that entry goes out of *Failed*,
  refused, with why. Kept with the workspace while the others run.
- **A warning never moves an entry.** A calculation's warnings - a kind
  core knows, by what it says whichever program says it (*frequencies at
  a geometry not fully optimised*, as xtb says with "Hessian on
  incompletely optimized geometry!"), else *other*, with the program's
  words - are kept with the molecule, said on its chip, and counted on
  the step's line: *3 with warnings*.
- **The chip says it.** A molecule that failed says why on its chip, in
  the attention colour, and its warnings how many; opened, each in full.
- **A structure that is no minimum is marked so** with the imaginary
  frequencies its program judged it has - xtb's "significant" ones,
  Gaussian's NImag, the modes ORCA marks; never a threshold of Meno's -
  on its chip: *1 imaginary frequency, 391.3i cm⁻¹*. A conformer set
  keeps each conformer's.
- **Populations refuses a group with one that is no result or no
  minimum** - one that failed, by any kind (not converged, refused, an
  error...), or whose marks did not read, then one marked with an
  imaginary frequency - naming every one: *Not every entry is a result to
  stand on: a #2: ... ; a #4 refused - take them out first*, *a #2 has 1
  imaginary frequency, 391.3i cm⁻¹: it is no minimum - take it out first*
  (`notAllMinima`, on `notResults`; any kind of failure from 2026-10-23,
  not converged alone before). *Energy window* refuses the same: one that
  failed or whose marks did not read, and a saddle point on electronic
  energies as on free ones (2026-10-27; free energies alone from
  2026-10-24). Kept in a window or set aside from it, a transition state
  would stand as a conformer it is not. *Choose one*,
  choosing the lowest, and *Remove duplicates*, ranking by energy which copy it
  keeps, refuse as Populations does; *Choose one* by number chooses any.
- **A conformer set's chip shows no shares** where a frame is no minimum,
  the same two marks, rather than Boltzmann shares of an energy that is
  none (utils/molecule3d `sharesWithheld`); opened, it says why, naming
  the frame: *#2 is not converged: it is no minimum, so no shares are
  given*. Shares a *Populations* step gave before the mark are not shown
  either. Another failure (stopped, refused) is no judgement of a
  minimum, and leaves the shares as they were.
- **The entry record says it too**: `imaginary`, how many imaginary
  frequencies its calculation judged it has - 0 where its vibrations were
  worked out and none is, nothing at all where they were not - and
  `imaginary.first` and `imaginary.second`, the largest and the next, each
  as its size in cm-1 (120.5 for 120.5i), where it has them (2026-10-27).
  Meno judges nothing by them: which structure is a saddle point is the
  chemist's to say, with *Filter* ("imaginary = 1",
  "imaginary.second < 50 cm-1"). One that failed carries its reason as
  its status. And `converged` (2026-10-30), where a run ended converged at
  its geometry, and how: "optimisation", "saddle point optimisation" (an
  optimisation to a saddle point), "highest point refined" (Path search's
  point refined). Only the run that converged sets it, of the geometry it
  ended at, by that geometry's key (workflow/converged); *Frequencies* and
  a single point carry it on while the geometry is that one still - its
  shape as the program gave it back - so a step after Frequencies can
  tell that it stands on a converged geometry; what moves the atoms
  leaves none, nor does a failed run, so one started from its geometry
  stands on none. It is Meno's own: an entry's own property of the name
  never stands (*Filter* on it is refused where one is there, as on any
  name Meno gives). *Barrier* takes a saddle point and a start by it. *Populations* on free
  energies (`lib/nodes/populations`) fails a group with one that is no
  minimum, as Meno's does, each entry saying why.
- **Meno's steps on energies refuse what they cannot use**: an *Energy
  window* below 0 kcal/mol, or no number, as *Populations* refuses a
  temperature of 0 K or below; and an energy that is no number (NaN,
  infinite) is taken as none - by *Energy window*, *Populations*,
  *Choose one* and *Remove duplicates*' order alike.

A workspace saved before this opens as it was: a calculation in it has
no *Failed* set until it next runs, when it is given one.

### Runs again (2026-10-30)

A run that stopped is run again by a drawn chain, as case F's step 38
has it (WORKFLOWS-FOUNDATION.md): *Failed* → a calculation again, its
options holding the remedy, merged with what was done. What Meno does
for it:

- **Where a stopped optimisation got to.** Where the run stopped once
  under way (ORCA's log says *GEOMETRY OPTIMIZATION CYCLE*, Gaussian's
  *Berny optimization*), its plugin says to read what it wrote, and Meno
  does: the entry goes out of *Failed* at the last geometry whose
  energy the run had finished working out - one it had stepped to and
  not yet worked out is left out, as the reader leaves it out of any run
  cut short; the energy itself is not carried (below) - its way there
  as frames beginning with the geometry it came in with -
  so *Take frames*' *first* starts it again from the beginning
  (a fault of the machine: memory, a floating point exception) and its
  *last* from where it stopped (an SCF that did not converge, a step the
  optimiser could not take). What its calculation says of each frame - an
  RMS gradient - stays on the frame it is of: the geometry it came in with,
  put first, has none of it, so that the frames and their values are as
  many, saved and opened again whole. A run that stopped before it was
  under way goes out as it came in.
- **Never a result.** Neither the entry nor its frames carry an energy -
  the run's log keeps them - and the entry stays marked failed, so no step takes anything of
  it for a value, until a step succeeds from it.
- **A step that takes it starts from its geometry alone**, its old
  energy, calculation and mark dropped; its line says so: *started from a
  failed run's geometry*.
- **A step whose stopped runs left where they got to is done**, though
  none finished: a step after it starts there, never running this one
  again first. One that left nothing is failed, as before.
- **Why it failed is something to select on**: `failure`, Meno's own name
  (no property of the chemist's takes it), its program's words - *ORCA
  finished by error termination in SCF* - for a *Filter* to send each
  kind of failure its own way. Where the program said no error, as a run
  brought down under way, it says so, and the last thing the program
  said: *ORCA stopped without saying why, after: ...*.
- **The remedy is the chemist's**: another step's options (another SCF
  algorithm, force constants computed first, more steps), saved as a part
  with the chain and put down again where wanted.

### Where a result set goes, and how many structures it shows (2026-10-23)

A generative chain - *Generate*, *Check structures*, *Stereoisomers*,
*Descriptors*, *Filter* - gives tens to hundreds of structures drawn at
each step. Laid out whole, at the page's scale, each step's set grew over
the next step's card, over the others' sets and over the wires, and the
page could not be read after one run.

- **Clear of everything** (workflow/place): a result set goes to the
  right of its step, level with it, or lower, as far as it must to keep
  `BETWEEN` clear of every other set, every step's card, every structure
  and molecule, and every wire, each wire's curve as it is drawn (look
  `wireCurve`). Its own line from its step, and its wires on to the steps
  it goes into, cross no card or set where there is such a place. Below
  everything is always clear, so a set never lies over another. Under the
  card of a step set to ask it keeps clear of the room its questions may
  take, asked yet or not (place `askedRoom`): they would else come over it.
  Beside its own step's questions it stands where it would without them,
  8 px from their card (askedCard `ASKED_W`), however far down it reaches:
  a run that takes up an answer leaves it beside its step.
  - **In its step's column**: where the next step's card in the same row
    is close, its structures lie in rows no wider than the room before
    it (`columnWidth`), the set growing down, not across the steps after
    it.
  - **Run again**, a set stays where it was, its top left kept, unless it
    grew over something beside it; then it goes where a new one would.
    Where all that is in its way is other steps' frames not run yet,
    empty, they make room instead: each is pushed down just clear of it,
    its wires with it, in the same undo step as the run
    (place `roomMadeFor`). A card, a chemist's set or a set that holds
    results is never moved: with one of them in its way, the grown set
    goes lower, as before.
  - A step's second exit's set keeps under its first, and lower still
    where something else is there (`keepExitsUnder`). A step's empty
    exit frames, made as it is added, go clear in the same way (model
    `withExits`).
  - **A wire goes round** (look `wireRoute`). Going on to the right it
    is a curve, running on across all the way, never back out over what
    is beside its ends - but where it falls or rises more than twice as
    far as it goes across, it is no curve, whose long middle would run
    slanting and bowed: it goes across, straight up or down halfway to
    its input, and across into it, only its two turns rounded, so that
    its long run is straight, and wires out of one port share it (*A lane
    of its own*). Where its input lies less than half a bond to the
    right of where it leaves (`WIRE_TURNS`), or to the left of it, or the
    curve would cross another set or card, or come within half a bond of
    one away from its ends, it goes round them all: out a bond to the
    right of its set, up or down to a level clear of all - a bond above
    them, a bond below, or between them, across from one end to the
    other, where that leaves half a bond either side (`levelsFor`) -
    across, and into its input from a bond to its left. Each way up or
    down is stepped aside past what stands in it, or kept short of it,
    between it and its end, where that leaves half a bond either side or
    the frame lies across the line in or out. The card of a set's rows to
    check, folded, is one of those it goes round: it stands so close under
    the set's ports that a wire out of either to what lies level or lower
    goes level over that card first, and on from its right side. Of these,
    the way over least, then the shortest; where every way is over something, each is
    tried again round that too, and of those the one over least as far
    along it - to within half a bond, ways over alike - then the shortest:
    where every way must pass a gap narrower than a bond beside a frame,
    the way down past all and back is no less over than the way straight
    in, only longer (where one of its ends lies within half a bond of
    another frame, frames laid over each other, by how many of its points
    are over, as before). Where its input lies nearer than a bond to where
    it leaves, too near for the curve - a step put down on the edge of its
    set, or up against it and about level - it goes straight there: there is nothing to go
    round between them. It never goes out past both its ends and
    back again round nothing (look `doublesBack`): where the way chosen
    would - every way passing too near something, as a gap of less than a
    bond between a card and the set beside it - it goes straight across
    at the level of the one end or the other instead, where that runs on
    one way across and passes over no more (measured along it, not by
    its points). Nor does it turn more than it must: where that straight
    way - down where it leaves and in level, or across and down a bond
    before its input - is as clear and no longer by its corners, it takes
    that, two bends, not a jog to a bond before its input, nor down,
    across and down again. Gone straight, it keeps that way while dragged
    as it keeps a side: until it is no longer clear, or the way round is a
    fifth shorter. Inside another set or card it never goes,
    however near its ends. Its turns are a bond wide, on the page, so they
    are arcs at any zoom; two turns closer than that both shrink alike.
    It keeps half a bond from every other frame's line (docs/LOOK.md,
    *Room*), but beside its ends - and but where what it would run behind
    stands nearer than that to what it comes into, as the card of a step's
    questions does to the set the step gives beside it: there it goes down
    between the two, midway, not round them both. Moved past where it turns over from
    going round to the curve, a wire changes shape once, and the drawing
    eases that (`DURATION.move`). Into a card that names its inputs, a
    wire comes in level for as long as the input's name, with the count
    of its wires where several come in, under both - and from short of any
    other input's longer name it would run through (workflow/inputNames).
    Where it leaves less than half a bond short of the names, it turns up
    or down in the room there is, 12 px at least (`WORD_TURN`), as one
    past an exit's name does, not round the card. From nearer still it
    turns in that much beside where it leaves, and passes behind a name
    that stands there: no wire is drawn in a piece of the page as long as
    its letters, under each input's name (`inputBacks`, `wireRibbon`). That
    is so of the wires alone: nothing is painted there, and a drawing, a set
    or words under a name are seen whole. A wire that only grazes the 2 px
    kept clear about the letters is drawn whole.
  - **Inside a Repeat** a wire from *This pass*, or from one of its steps to
    another, keeps inside the frame (place `withinRepeat`): where it would
    turn outside it, it turns between the frame's edge and the names beside
    its input, half a bond in at most, and less where a card or a set lies
    there. Where every such way would go through one, it runs as it would
    without the frame. So too a wire into *Again* or *Done*: it comes in from
    the right, under its port's name, at a level no higher than its port.
  - **Beside a Repeat's card** each of the four ports on its right side has a
    lane of its own (place `besideCard`), whichever way its lines go: the
    lowest port's nearest the card, past the names there, so that no line runs
    on another port's or through a name. They share the room from the names to
    what stands beside the card, half a bond each at most. *This pass* and
    *Out*, first put down, stand far enough from the card for that; put down
    before, they stay where they are, and the lanes are closer.
  - **The lines to a step's own sets** beside it, one under another, each
    turn up or down in a lane of their own (place `exitLane`): of those going
    down, the lower exit's further left, so that none runs on another,
    crosses it, or passes through the port it ends at. They share one room,
    from the card to the nearest of the sets, wherever the others stand: the
    lanes are as far from each other as from its sides, half a bond at most.
    A set level with its exit has its lane too, though its line does not turn:
    the others stay where they are as it is dragged past that level, or move
    once to the next lane, never aside and back. Beside the card of the step's questions, which stands half a bond short
    of the sets (askedCard `ASKED_W`), they share that room.
  - **A lane of its own** (wireLanes `wireLanes`). Wires out of one port are
    one signal: where they run on one another - the way out of the port
    they share - they are one run, a bus, moved together and never put in
    lanes apart, and they part where their ways do, with no step. Wires
    out of different ports going round that
    would run on one another - up or down, or across, within half a bond
    of each other along the same stretch - are moved apart into lanes half
    a bond apart (`WIRE_LANE`, the room from a frame), as near where they ran as that
    lets them be: half a bond clear of every frame still, no further than
    halfway to the corners either side, and never a wire's runs into its
    ends, so its ends are where they were. The lanes are in the order the
    wires turn in and out of them, so that they cross each other no more
    than they must. Where a way between frames has no room for lanes so
    far apart, they are left as they ran; and a lane that would bring a
    wire nearer a frame than its own way went - its turn round a frame's
    corner - takes it only as far in as keeps that room. While a card or a
    set is dragged, the wires not on it keep the lanes they had when it
    began - taken in for a frame only where a frame's room needs it - and
    only those it moves, or sends another way, are put in lanes among
    them; all are put in lanes anew once it is let go, or the press is
    lost (the window left, a gesture taking it over), with no click. A wire moved into a lane, or out of one, is eased
    there by the drawing. So wires run together as little as there is room
    for: where a way has no room for lanes, or the runs are into their
    wires' ends, they still do.
  - **It goes round a set where that is going** (look `goneRound`): a set
    on its way to its place - a result's frame opening - passes over what
    lies between, and a wire that went round it at each place on the way
    swung out below it, then over the top of the set it comes from, and
    back. It goes at once the way it goes in the end, its own ends always
    at the frames as they are drawn.
  - **It keeps its way** while that is still clear: the side it passed
    what it goes round, unless the other side has become a fifth shorter.
    A card dragged past a set makes its wire change way twice at most.
    That is kept only while a card or a set is dragged: let go, every wire
    is worked out anew, and one moved by an undo is worked out as if new.
    A wire coming back, round what it leaves and comes into, is kept as
    the side it passes them too, not as the curve: once taken for the
    curve, it tried the shortest side again the next frame, over the card
    being dragged, and flipped between the two frame by frame (the desk's
    drag sweep: one wire 60 times in 60 one-pixel steps). What a wire has
    to go round is found from the way it would go now, whichever side it
    passed before - else each side, kept, finds others in its way than the
    other does, and wins each other frame. And a way kept, a side or the
    way straight across, stays while it passes within half a bond of a
    frame for less than half a bond along it: a frame's room grazed by a
    point for a pixel of a drag does not send it the other way and back.
    Within a drag, a wire not on the card changes its way only where the
    way it kept is no longer clear, or the other has become a fifth
    shorter, and never back the frame after.
    Placement keeps clear of the same routes, and a change of way on the
    page is eased, never a jump: its ends stay on their ports while it
    eases, only the rest moving (wireLanes `wireToward`), and a wire dragged by
    its card is not eased at all (`shapeMoved`). What is drawn is worked
    out as it is drawn, from where the wire is to be then (look
    `WireEasing`), not set aside for the next frame: an update set aside
    can wait behind a drag's on a slower machine, all the drag long, and
    the wire would be drawn where its ports were. Its ends are on its
    ports at every frame, however slow the frames.
  - **Only what moved is worked out again.** Each wire looks at the sets
    and cards near it (`nearWire`), and is keyed by its ends and those
    (`wireKey`): a drag works out again only the wires whose key changed.
    Of those, a wire whose ends moved is worked out at once; one where
    only what is near it moved waits while the frame's 8 ms for wires is
    spent (`FrameBudget`), and is served the longest waiting first. A
    frame serves at least one, so none waits more frames than there are
    wires waiting before it: dragging a card among 100 sets and 45 long
    wires near it, each waited at most 19 frames (0.3 s), and none was
    left waiting 19 frames after the card was let go. Within a
    wire, the ways round are tried shortest first, and no further than the
    first clear of all - the longest a wire takes is about 7 ms on this
    Mac, among 100 sets and 50 cards.
  - **Smooth** (look `byTurn`, `pointsFor`). A wire is worked out as a
    close path, then drawn through points spread by how far it runs and
    how much it turns: one about every 3 screen pixels and every 2
    degrees, more at its bends. A long run up or down turns in an arc as
    wide as the run allows: the curve's handles are half the run, from 40
    to 240 px, but never more than its run across - so an input near
    where it leaves turns tighter, never swinging out past it. Worked out
    finer where it turns tight, so that it is never a kink.
  - **A card put down** (Quick Add, or a wire let go on empty space)
    goes where it was put, or lower where that is over a set, a card, a
    structure or a wire, as far as it must (place `placeCard`): it is made
    there, so nothing on the page moves. One a wire from a step's exit
    or a set brought goes where the wire was let go, or at the nearest clear
    place (place `placeNearest`, *A step added from an exit*). A card is kept clear of, and put down,
    as tall as its words can draw it closed (look `CARD_TALL`, 167 px:
    what it does on four lines and its state on two, what its program said,
    its bar - the room of these last two its state's, where that names what
    a check found) - not as tall as its ports reach (`CARD_H`), which its words
    can outgrow. A card the chemist drags lands
    where they let it go, lined up as it goes with what is near - other
    cards, sets and all else on the page (docs/PRESENTING.md, *Guides*);
    dragged with the selection, by its card as part of the selection's
    box; and whatever else is moved lines up with the cards near it. Put down
    near the window's edge, or moved lower, it is brought into view with
    the sets it will give, as what is put down is shown.
- **How many it shows** (look `DRAWN_ON_PAGE`, the maintainer,
  2026-10-23): as many of its structures as take no more than 400 square
  bond lengths of the page between them - each its drawing's box and its
  number's room, in the step's order - and 50 at most. That is about a
  dozen drug-sized structures, and many more small ones. The rest are
  **held in the set**, after them, off the page
  (`WorkflowSet.drawnCollection`). Its count line says how many it shows of how
  many: "50 of 120 structures shown" (entriesMade `countSaid`).
- **Holding is the display alone.** All of them stay the set's, in order:
  the step after it is given each, those on the page then those held
  (flow `inputOf`, run `inputEntries`, and a plugin's step alike); the
  step's line, the set's count, a run kept and shown again, and the file
  (saved and read back, the shown ones as members, the rest as the set
  holds them) all have all of them. A set whose step is deleted holds
  them still, and deleting the set asks first, since those held go with
  it.

### Structures drawn as results (2026-10-21)

Enumerate P2 (WORKFLOWS-FOUNDATION.md, *Enumerate*): structures drawn, in
2D, as what passes into Meno's own steps and comes out of them, beside
molecules in 3D. *Enumerate* (P3) is the first step to use it.

- **In.** A set of structures drawn comes into a step of Meno's as its
  entries, each the structure as it is drawn: its atoms and bonds, where
  they lie, its wedges and labels (`workflow/run` `drawnEntries`, an entry
  a `DrawnEntry`). Never made 3D here: a step after it does that, as
  everywhere else.
- **Out.** Such a step's outcome holds structures drawn (`DrawnOutcome`):
  those it kept, and those it set aside. Each exit's set holds its own,
  on the page and in the step's order, each moved whole to its place in
  the set, laid out as a run lays its results by its atoms' box. Each is
  a structure of its own, its atoms, bonds and groups numbered afresh,
  as a paste is, and everything in it that names one of them with it:
  the configuration it keeps, an arrangement said not to be given, the
  bonds one passes behind (utils/renumbered). Its configuration, and
  the values in its record, are thus those it was given. And a step may
  give many in one numbering, as Enumerate gives its products in their
  template's, and they stay apart. Any of them that is a record of a
  stack comes out a structure in its own right. The set says it holds
  structures drawn, and wires on as a set of them does.
- **Run again**, the step takes away what it put in its sets, and
  nothing else, and the new ones take their place, the set's top left
  where it was. Each set keeps which atoms its step put on the page
  (`WorkflowSet.put`), and those atoms, with their bonds, are all that go:
  - a structure of the chemist's joined to one of them by a bond keeps
    its own atoms, even a carbon then left without a bond;
  - a structure dropped into the frame is none of the set's (a result set
    takes in nothing: *Members are explicit*), and stays where it is;
  - a structure of the chemist's drawn elsewhere is untouched.

  A file keeps those atoms by id, as it keeps members, but only those it
  writes: a set kept out of the file keeps none, since their ids could be
  another atom's once the file opens and numbering goes on. A pasted step
  or procedure keeps none either.
- **Kept and shown again.** A run kept keeps its structures as they
  stand when the next run takes their place, an atom moved by hand
  meanwhile with them (`RunResults.drawn`, one type for the store, the run
  and the file). Shown again, they come back in the step's sets.
- **In the file**, a run kept keeps them as the page's drawing is kept,
  and reads them back as it is read (`readDrawn`). A structure that does
  not read is left out, as a molecule is. A result set kept out of the
  file (*Don't keep in the file*) leaves out the structures it holds now,
  as well as its molecules, saying how many it held. The step's earlier
  runs are still written with what each gave, structures and molecules
  alike: the set's choice does not reach them yet.
- **A molecule in 3D made from one of them** (by *3D structure*, or a
  *Conformers* step after it) keeps its link to that drawing by its atoms.
  Where the set was kept out of the file, those atoms are not in it, so
  the molecule opens with its link to the drawing gone, as when the
  drawing is deleted.
- **Through a calculation** (*Optimise*, *Energy*, *Frequencies*, or a
  program's *Conformers*), a molecule keeps that link, and its bonds to
  ring centres, where it is still the same compound: each atom bonded to
  the same others, by the bonds where its atoms stand, before and after,
  and of the charge it went with, where the calculation says one. So conformers optimised and
  given their populations still stand by the structure drawn. It keeps
  neither how it was made nor its stereo labels, which were of the
  geometry it came with; its configurations are perceived anew from its
  own geometry. Where a bond broke or formed, or the charge changed, the
  link is dropped, and *How it was made* says why (2026-10-24; until then
  every calculation dropped it). Two atoms are bonded within 1.2 times
  the sum of their radii, so a bond that changes but stays within that
  reach - a stretch towards a transition state, a symmetric hydrogen
  bond - is read as the same compound and keeps the link: right for
  minima. One that crosses it, as a proton shifted does, drops the link.
  What the result says of it beside its own mark: *Bonds that changed in a
  calculation*, below.

None of Meno's steps takes structures drawn yet, so a wire from a set of
them to one is refused, as before. P3 adds *Enumerate*, the first.

**A large set of structures drawn** is held as a large set of molecules
is (*A large result set*): an exit that gives more than 50 puts none of
them on the page. Its set holds each structure as the step drew it, in
the step's order, with its record, and its frame says how
many ("120 structures"). The steps after it take them from there, and a
run kept keeps them. The workspace's file keeps them too, or, with *Don't
keep in the file*, only their count and hash. Opened from a file, a
structure of theirs that does not read is left out and counted. A
molecule in 3D made from one of them is linked to no drawing, since its
atoms are on no page. Run again with 50 or fewer, the step puts them on
the page as before. Copied with its step, the set holds nothing until the
step runs again or one of its runs is shown, as a large set of molecules
does. Held off the page,
they are kept as the step drew them: a change of the workspace's style
reaches them only once they are on the page.

### Bonds that changed in a calculation

A calculation moves atoms, not the bonds drawn between them. Glycine's
zwitterion optimised without solvent gives an H of its N to its O, and the
result is still drawn with that H on the N, by a long bond. So such a result
says what changed, in its small mark (WORKSPACE.md, *A thing's notice*), in a
chemist's words: *H moved from N to O*, *H moved from one O to another*, *H
split off from C*, *H2 split off*, *C-Cl bond broken*, *2 C-C bonds formed*
(lib/chem/bondsChanged). No atom is numbered: the molecule shows which.

- **Which results**: those of *Optimise*, *Minimise with restraints* and
  *Conformers*, which give back the compound that went in, whatever program
  worked it out: asked once, where a step's results come in (workflow/programs
  `bondsSaidOn`), of the geometry against the bonds the entry came with. What
  stopped or did not converge says it too, out of *Failed*. *Energy* and
  *Frequencies* move no atom and leave what an entry says. *Optimise to a
  saddle point*, *Path search* and *Follow the reaction path* say nothing: what
  they give is between two bondings, or goes from one to the other.
- **The bonds stay those given.** *Re-bond* gives the result others, those of
  a molecule drawn as it now is, and it then says nothing.
- **When a bond is made or gone.** By how far apart its atoms stand, against
  their single-bond covalent radii together (Pyykkö's, lib/chem/elements).
  Meno reads a bond where they are within 1.2 times those (FILE-IO.md, *Bonds
  by distance*). A word here that is wrong is worse than none, so it is said
  only well to either side of that, and between the two nothing is:

  | | times the radii together | for example |
  |---|---|---|
  | made | within 1.1, or 0.15 Å over them for the small ones | O-H 1.10 Å, N-H 1.18, C-C 1.65 |
  | an H gone, one that has made a bond elsewhere | past 1.5 | N-H 1.55 Å, O-H 1.43 |
  | gone, any other | past 1.6 | C-C 2.40 Å, C-Cl 2.78 |

- **What is not said**, so:
  - a bond stretched: N2O3's N-N, 1.870 Å (J. Demaison et al., J. Mol.
    Spectrosc. 2007), is 1.32 times its radii;
  - a bond half made or half broken, C-C at 2.2 Å or C-Cl at 2.4;
  - a hydrogen bond, and an H shared by two atoms: an H has moved only where
    it has left the one and is bonded to the other;
  - a metal's bonds, coordination bonds, and an element with no radius;
  - two atoms bonded to one other, which may stand near and be no bond: the
    silicons of a four-membered Si2O2 ring, the borons of diborane. The
    closing of a three-membered ring goes unsaid with them;
  - a pair of atoms the step held at a distance, or fixed: the chemist's own;
  - two atoms that stood as if bonded when they came in, no bond being given
    and nothing else having changed: a bond the file leaves out;
  - a peroxide's O-O made, 1.475 Å, which is 1.17 times its radii.
- **Where it is kept**: on the entry, as the property `bonds_changed` ("H
  moved from N to O; C-O bond broken"), so that it is saved, stands in the
  set's table and can be filtered on. A step that moves atoms again works it
  out anew. An optimisation's path says that of its end, whichever frame is
  shown; a compound's conformers say whose it is, *Conformer 3: H moved from N
  to O*, six by their numbers at most and the rest counted.

### Stereoisomers is Meno's (2026-11-04)

What a structure leaves open, and what *Stereoisomers* does with it, are
Meno's (lib/chem/stereoOpen, workflow/stereoisomers): what is open, by
Meno's candidates read from the structure itself; how many
stereoisomers it has, by Meno's count (lib/chem/isomers `isomersOf`, and
`isomersOfGroups` where it has AND or OR groups;
docs/WORKFLOWS-FOUNDATION.md); and each one's configuration, its SMILES and
its drawing, on the drawing it was made from (*Each stands as the drawing
stands*, below; chem/isomersDrawn, chem/fromSmiles `madeDrawn`). No plugin is needed (2027-01). The count runs
in a worker (chem/decidingWorker), so the page is never held by it.

- **Each stands as the drawing stands** (chem/isomersOnDrawing): every atom
  where the chemist has it, and only the wedges changed, so that the set is
  compared at a glance. A centre the drawing states keeps its marks on the
  bonds they are on, turned where the isomer has it the other way; one left
  open is marked as the layout marks one, by a wedge or an H drawn to carry it.
  A double bond left open and drawn the other way has its smaller side turned
  over about it; one drawn straight on is bent at each end, there and in
  *Which stereoisomer?* alike. A bridge drawn across flat rings goes behind them where it was
  in front, if the isomer has its bridgeheads so. Laid out anew only where that
  cannot be: a double bond in a ring; a side that would
  lie on something; a centre of a cage or chair seen in space, which its place
  shows and no mark is put on; one that would not read back as that isomer, or
  only by luck. Those laid out anew stand on one new drawing where they can,
  alike among themselves; the others keep the chemist's. A metal keeps which of
  its donors lie across from each other, there too, or is marked as one whose
  arrangement is not given; its SMILES says it where the drawing does. What a plugin gives,
  and a structure in no drawing, is laid out as before.
- **What cannot be is left out, and said.** A ring system leaves some ways
  of turning its centres no room: a bridgehead turned into its cage, a
  small ring joined trans where it cannot close. Each rule and its ground is
  in lib/chem/isomers and lib/chem/ringRoom. What is made says so on its
  record (`stereoisomers_said`: "left out: a bridgehead turned into its
  cage").
- **What no drawing shows is not told apart, and said once.** A P or an As with a
  hydrogen not drawn has two neighbours, and no wedge says which way round it
  is: those that differ there alone are one drawing ("not told apart: the two
  forms at P with a hydrogen, which no drawing shows").
- **Too many is the number of stereoisomers** - and of ways to be written, 1024,
  counted without the places that decide nothing by the structure's symmetry: a
  peptide of ten leucines with one centre open has two.
- **What is not known is kept, and said.** Where no rule tells whether a
  stereoisomer holds - cyclohexene oxide's trans pair, a joining trans in
  triquinacene's bowl of three rings - it is one of those
  made, and the record says which and why ("not known to hold: 2, 3 of 3 (a
  ring of three joined trans to a ring of six)").
- **A structure given in a way its rings cannot take** - norbornane's
  anhydride drawn trans - is set aside, saying so.
- **None is tried in 3D by the step.** Whether a stereoisomer can be made in
  3D is said where one is made: by *Conformers* and *3D structure*.

**A plugin chosen for them does it instead.** Settings may name
a plugin that fills the role `stereoisomers`. Where nobody has chosen, Meno
does it, also with such a plugin added (`filledByMeno`, lib/roles/worker).
Where one is chosen, it is asked first and alone, in the step, on the page's
*3D structure* and in *Conformers*, and Meno counts none beside it: what is
open is Meno's reading still, and which stereoisomers there are, their SMILES
and their drawings are the plugin's (chem/openStereo `isomersByPlugin`;
PLUGINS.md, `stereoisomers`). Where it is taken away, Meno does it, and the
choice holds again once it is back; where it is chosen and not set up, the
step says so and makes nothing. What a step made is signed by who made it.
An answer given to a question before (*Ask*) stays given where the same
stereoisomer's SMILES is written otherwise now (workflow/asked
`answerRespelt`).

Of a plugin, what is asked for is what is given. The blocks sent say nothing else than
the configuration beside them (lib/chem/askedAs): a wavy bond at a centre
given is sent plain, one beside a double bond plain with the double bond
marked as of either, and the first block's name says which of the double
bonds given are cis - E and Z of one drawing are otherwise one block, and
the RDKit plugin up to 0.1.27 kept what it had made by the block alone and
gave Z for E. What comes back is held to what was asked (`isAsAsked`):
where a double bond or a centre came back the other way, or an open one
with none - (4-methylcyclohexylidene)acetic acid's two, whose ring carbon
and double bond decide only together - *Stereoisomers* sets the structure aside, whole, and
says so, never the same drawing twice. The search of a stereoisomer's
conformers is asked by a block marked the same way (chem/make3d
`searchedFor`), whoever counted it.

An axis's or a cumulated run's configuration is never given to the plugin
in a stereoisomer's: the axes the drawing states, as Meno reads them from
its wedges (perception/stereo/from2d) - a biaryl's - go beside the
structure, by the block's atoms (`axes`, chem/menoIsomers `axesSent`), the
same for each stereoisomer asked, and are the only axes the plugin holds as
it embeds. It lets go of any other its toolkit reads from the block's
wedges, so that a wedge Meno reads as stating no axis holds none in 3D;
and from a Meno that sends none, none is held. A mirror image or a
part asked of alone goes with its own (chem/make3d `axesBeside`). An
allene's axis and an odd cumulene's cis or trans the toolkit embeds either
way, and Meno chooses among the embeddings it makes by their sense - those
that turn the axis, or set the run cis or trans, as asked are kept (an
axis held comes back so), the rest set aside and said ("3 of 10
embedded with the other configuration at its axis or run: set aside");
where none comes back so, that stereoisomer cannot be made in 3D, and that
is said. A centre is kept among the embeddings by its sense only where it
is one: turned alone, it makes another stereoisomer (an isopropyl's CH, a
DMSO's S does not, and is left to the toolkit); and a set of bridgeheads a
ring system ties, all or none, only where turning the whole set, all else
kept, makes another - no automorphism of the constitution takes it back:
Tröger's base's two N and camphor's bridgeheads are kept, quinuclidine's,
DABCO's, adamantane's and cubane's are not, nor bicyclo[2.2.2]octan-2-ol's
pair, which its two plain bridges swapped turn back (the chemistry check's
ruling, 2026-11-21). The same rules serve the page's
*3D structure*, *Conformers* on structures drawn, *Enumerate*'s count of
those left open, *Generate*'s, and a SMILES pasted.

- **Left open**: a stereocentre or double bond Meno's candidates take as
  one that could have a configuration, drawn without one or with one
  drawn as not known (a wavy bond, a double bond of either) - but a C=N
  whose E/Z is none of its own (below), an atom of three neighbours
  whose lone pair keeps no configuration (an amine's N: *Centres by a lone
  pair*, docs/EDITOR-2D.md), and an atom Meno holds no candidate for a
  centre by its kind (lib/chem/perception/stereo/candidates): a metal, at
  any count of groups - of the d or f block, or Li, Mg, Al and the like,
  not Sn, Pb or Bi - and an N+ with an H, as Meno's reading of a drawing
  refuses them. So a toolkit's "possible" metal centre, Pd(PPh3)4's Pd, is
  never said to be open. Of the rest, only a place whose choice changes
  the compound is open: in some way of giving the other open places a
  configuration, turning it alone gives another stereoisomer, as Meno's
  identity tells them (lib/chem/isomers `decidingOf`). An isopropyl's CH,
  a tert-butyl's C, methylcyclohexane's C1 and 2-methylbut-2-ene's C=C
  never are; each centre of 1,4-dimethylcyclohexane is (cis or trans), and
  so is pentane-2,3,4-triol's C3. Where the count is not made (a cage it
  does not count, or more ways than it tries), every such place is open.
  An open double bond on an atom
  of two double bonds is an allene's axis, and the bonds of a run are
  one element: an allene's axis, of two or four; cis or trans, of three.
- **At most** (an option, 32 unless changed): the most stereoisomers one
  structure is made into, all at once - 2^5, five open stereocentres or
  double bonds made whole, a set still to be looked over one by one; up
  to 64, the most a step on structures drawn makes of one. One with more
  is set aside whole, never some of them, counted only as far as one
  past it. The page's *3D structure* and a *Conformers* step make the
  first 32 of one, as before.
- **Time for one** (an option, 30 s unless changed): how long one
  structure's stereoisomers may be looked for before it is set aside
  alone. Meno's count is done well within it for all but the largest
  structures; a plugin that tries each in 3D takes longer (a camphor's
  some 10 s, its bridgeheads left open). Up to ten minutes, the most a
  step on structures drawn waits at once.
- Its card's line says what it does with stereo left open and what each
  of its two numbers bounds ("Stereo left open: Every stereoisomer · at
  most 32 stereoisomers of one · 30 s to look at one"; `stereoisomersHow`):
  a bare number at the end of the line says of itself neither how many
  stereoisomers nor how long.
- **AND and OR groups** (foundation part 7, 2026-11-16): centres a
  drawing puts in an AND group (V3000's STERACn: both ways are present, a
  racemate) or an OR group (STERELn: one of the two, not known which) are
  known only relative to each other. Each such group is a structure's two
  halves, as drawn and turned over; with G groups, 2^G. Meno's count
  turns each group as a whole (`isomersOfGroups`); a plugin chosen to find
  stereoisomers turns them as it reads them in the block, and tries each
  half in 3D. Which halves there are, which is drawn, and what is said are
  Meno's either way (Workspace/chem/groupHalves):
  - the half as drawn comes first, by Meno's own reading of the wedges;
  - a group is turned whole or not at all. One whose centre the drawing
    does not read, or that comes back turned in part, is made as drawn,
    said with its atom ("and1 is made as drawn: its configuration does not
    read at atom 2"), and none of its halves is called one;
  - a half that is the same compound as one made (a meso form whose two
    centres are one group) is that one, nothing said; one a plugin cannot
    make in 3D is said ("and1 turned over cannot be made in 3D"), never
    left out unseen;
  - a group that holds a bond is not turned there ("its and1 on a bond is
    made as drawn: a bond's configuration is not turned");
  - an OR group's halves are made as an AND group's, both being what a
    chemist needs to see; only the words differ ("or1 as drawn: one of the
    two, not known which").
  - which structures are the same reads the groups as the stereoisomers
    they stand for: a racemate, an OR group and the drawn absolute are
    three structures, a racemate of either hand one
    (docs/WORKFLOWS-FOUNDATION.md, *Which structures are the same is
    judged by Meno's identity*).
  *Stereoisomers* makes each half as a drawing, each with its whole
  configuration and no group left on it, the half as drawn first, and
  says on each which they are, in order; *Set aside* is for stereo left
  open, not for a group. The page and a *Conformers* step: below and
  WORKSPACE.md, *Stage 2, as built*. How identity, and so *Remove duplicates*,
  takes a structure drawn with a group against the same drawn absolute is
  not changed here (foundation part 13).
- **Words**: one that could not be read is set aside, naming Meno, whose
  reading it is ("Meno could not read it").
- **Made again from a drawing** (the page's *3D structure*, made anew):
  what the drawing leaves open is given the configuration the molecule
  made before has, read from its places by Meno - a centre's by the
  sign of the volume its neighbours span, a double bond's by the side
  its neighbours are on (lib/chem/perception/stereo/from3d `configuredFrom`) - where
  it and every atom bonded to it are placed. Before, a double bond left
  open came back as the first stereoisomer, whatever the molecule made
  before had: of 236 such remakes of a 70-structure set, 185 came back
  as they were - each of the 51 others but one of an inositol's missed
  a double bond's - and now 236 do (2026-11-04).

### C=N double bonds whose E/Z is none of their own (2026-10-23)

A guanidine a Generate made, CN=C(N)NCC(O)c1ccc(OC(F)F)cc1, came out of
*Stereoisomers* as four: two for its stereocentre, times two for its
C=N. Those two are one compound. A hydrogen on either of the carbon's
other nitrogens moves to the imine nitrogen, and the double bond moves
with it, so the two "isomers" interconvert. Its E/Z is no configuration
of its own, and Meno never chooses one for it.

(The same rule holds for the C=O of a carboxylate whose two O are each on a
metal, as in Cu2(OAc)4: which O is written double is a way of writing it. It
is never drawn as open, and nothing is said of it.)

- **Which C=N** (Meno's, lib/chem/perception/stereo/movingCN `movingCN`, on its own
  graph of the structure), as the InChI Technical
  Manual takes them (S. E. Stein, S. R. Heller, D. V. Tchekhovskoi,
  I. V. Pletnev, *InChI version 1, software version 1.04 (2011),
  Technical Manual*):
  - one whose carbon has another neighbour, an N, O or S, that carries
    a hydrogen: an amidine, a guanidine, an N-acyl amidine, an imidic
    acid (the amide's other form). That hydrogen's 1,3-shift is the
    manual's mobile H (IV.b, Step 6, Table 6), and a bond that is double
    with the H in one place and single with it in another it presumes
    rotatable, with no E/Z (Appendix 5b; its example is an N-methyl
    imidic acid);
  - one whose N carries a hydrogen, C=NH, which RDKit's enumeration
    already gives one way only;
  - an amidinium or guanidinium C=N+, its double bond shared with the
    neutral amino N beside it on the carbon.

  An imine whose N bears a carbon (an N-alkyl aldimine turns over by
  inversion at N, some 30 kcal/mol: J. Chem. Soc., Perkin Trans. 2,
  1976, 1501), an oxime and a hydrazone keep theirs: their E/Z is a
  configuration at room temperature, or one Meno cannot rule out. Only a
  C=N in a localised double bond is looked at; one in a ring of seven
  atoms or fewer has none to give anyway.
- **One definition, everywhere stereo is counted or made**: Meno leaves
  such a C=N out of what a structure leaves open (Workspace/chem/
  openStereo), so its count gives none for it; and it names it to a plugin
  chosen to find stereoisomers, whose enumeration holds it one
  way while the rest are tried in 3D (the other way where nothing embeds
  so), then lets it go again (`stereoisomers`, `notEnumerated`). So
  *Stereoisomers* gives the guanidine two, *Generate*'s count of those
  with stereo left open does not count it, *Conformers* does not refuse
  it for it, and *3D structure* does not ask about it. A C=N drawn with
  its E/Z keeps it, as anything drawn does.
- **Said on the record**: each structure *Stereoisomers* keeps or makes
  that has one carries `stereo_not_enumerated`, a text - "E/Z of 1 C=N
  not enumerated: its double bond moves with a hydrogen on an N, O or S
  beside it (an amidine, a guanidine, an imidic acid) - no configuration
  of its own" - so that a table or a Filter can read it.
- **A double bond of either configuration**, as Meno draws one a SMILES
  gives no E/Z for (CFG=2), and a stereocentre on a wavy bond, are left
  open, as one drawn plain is. Before 2026-10-23, the plugin counted them as
  nothing open, though RDKit's enumeration gave each both ways the
  moment anything else was open: an N-methyl imine alone came out as
  drawn, beside a stereocentre as both, and *Conformers* chose one for
  it, unsaid. Now each is counted, made and refused alike.

The C=N's E/Z is left to the 3D structure: a molecule made in 3D from it
has whichever the embedding places, as a single bond has its turn, and its
card says that the side was not given (docs/WORKSPACE.md, *Atom numbers*).
Where the drawing shows a side, the H on the N drawn as an atom, the 3D
structure has that side; drawn as a formula again, it keeps it, its H drawn.

### A structure drawn's record (2026-10-22)

A structure a step gives keeps a record of its own, as an entry does
(WORKFLOWS-FOUNDATION.md, *The entry*). The drawing itself is its
structure and its geometry, in 2D, so the record holds the rest
(`DrawnRecord`, `store/types`):

- `from`: the entries it was made from, by id, where they have one. A
  generated structure names its seed's, and an Enumerate product its
  template's - a template a step gave; one drawn on the page has no id, so
  its products name none. Each also carries the values of the one it was
  made from as that one's (`made_from.nll`), never as its own, so that a
  Filter on a parent's value reaches what was made from it.
- `properties`: by name, each a `Property` as lib/entry has it, with its
  value, its unit from Meno's units table or "none", its status, and what
  worked it out. Enumerate's `number` and `made.how` are kept here, and so
  is a generative model's value for each structure.
- `status`: done, failed, or set aside, with why (`{ aside: "a radical" }`).
- `id`: the structure's lasting id, which what is made of it names it by:
  *Conformers* names it as what each conformer it makes of it was made of
  (*Lineage in 3D*, below).

All of it is optional but `id`. A structure the chemist drew in a set has
its `id` alone. One placed from a list of SMILES has, with it, the
name the list gives it, as its property `name`, of the structure it was given
for (`of`, below): a column of the set's table, an item of its record in an SD
file, and what a Filter's condition may name; edited into another structure,
it has the name no more.

- **Where it is kept.** A set's member keeps it beside the structure's
  atoms (`Member.structure` and `.record`). A step's entries carry it in
  (`DrawnEntry.record`, from `inputOf`'s `records`), and its outcome
  carries it out. A run kept keeps it with each structure
  (`RunResults.drawn`, as `DrawnModel`), and so does a large result set
  held off the page (`WorkflowSet.drawnCollection`).
- **It stays with the structure** as the set's members settle again,
  moved whole or turned.
- **Its lasting id is given as the structure is first put in a set**,
  worked out from where it is put and how it is drawn (`structureIdAt`):
  - a structure a step gives, from the step's exit and its place there
    and its drawing, as the step puts it in its exit's set - so that a
    step run again on what it ran on before gives the same structures the
    same ids, and nothing after it is taken to have changed. Kept from
    then on, moved, saved and opened again, and given on by a step that
    gives on the structure as it came (a Filter's). Put on the page, it is
    checked against what the record was of (`placedRecord`): a step that
    gives another structure with it gives that one an id of its own;
  - one the chemist draws, or drops, into a set, from the set, its first
    atom and its drawing (`memberRecord`), worked out again each time the
    set's members settle: the same while it is drawn the same - moved or
    turned whole - and another once it is drawn as another: an atom, a
    charge, a bond, a wedge or a group's label changed, a double bond's
    side or a wedged centre's neighbours turned round. Its identity, which
    costs far more to work out, is never worked out for it: a page of a
    thousand structures settles as fast as before.
  A structure saved before 2026-11-05 has none until its set's members
  settle again, as the page is next edited.
- **It is of the structure it was given for.** The record keeps which
  (`of`: the structure's identity, as Remove duplicates and identity read one -
  chem/identity - hashed). Each label that stands for atoms is read as
  those atoms (`labelsDrawnOut`): those it holds, as Clean-up writes a
  group by its label, else the dictionary's; a label of one element and
  its H (OH, HO, SH, NH2, H2N) as that element, where its bonds leave it
  that many H; a group's label read outward from a bond on its right
  (MeO, AcO, HO2C) as the group. So the key is the structure's
  elements, charges, masses, unpaired electrons, bonds and each
  configuration the drawing shows - not how it is drawn: not where it
  lies, which bonds are wedged or which way, whether an H is drawn, nor
  whether a group is written by its label. Clean-up, which draws the same
  structure afresh, keeps a record as it is. Where its wedges cannot be
  read (drawn crossed, or at an atom of three bonds that keeps no configuration
  of its own: *Centres by a lone pair*, docs/EDITOR-2D.md), the identity does
  not hold its configuration, so the drawing's own key is in `of` too: any
  change to the drawing is taken for a change of structure. Where its identity
  is not worked out in full, `of` is made of what is the same however its
  atoms are numbered (docs/WORKFLOWS-FOUNDATION.md, *Identity*, `cut`), and
  Clean-up keeps the record there too.
  Edited since - an atom, a charge, a mass or a bond changed, an atom
  taken away or added, the configuration turned to its mirror image (a
  ring's metal put on its other face among them), a
  group's label or what it holds changed, joined to a structure of the
  chemist's - the structure is another, and its properties and status were
  not worked out for it. They are taken away, and the record says so
  (`stale`: "its properties were for the structure before the edit");
  what it came from is kept. Undone, the structure is the one they were
  for again, and the record is as it was. Two such structures joined into
  one keep what each came from, and the properties of neither.
  Edited into another - or two joined into one - a structure a step gave
  loses its lasting id with its properties, and is given one as the
  chemist's are; undone, it has its own again. What was made of it before
  the edit names the one it was.
  The identity is worked out once for each structure as drawn, and again
  only when its drawing's key (`drawnKey`, with what its labels hold)
  changes.
- **It is in what a step after it is keyed by** (`inputKey`): all of the
  record but `of`, which the structure's own key says. The same structure
  with another value from the step before has not been run on, and the
  step's card says it has changed - and so with another lasting id: what
  the step made names the one it had.
- **A copy of its set carries it.** A set copied goes without its members,
  and put down holds what then lies inside it. Each structure that had a
  record, pasted whole, takes it up again (`WorkflowSet.carried`, by its
  atoms' ids as pasted), of the structure as pasted - but not its lasting
  id: a copy is another structure, and is given its own.
- **In the file** it is written with the member, and read back as data
  (`readDrawnRecord`). Each property is read as lib/entry reads one
  (`propertyIn`): one whose value is not a number, a text or true/false,
  whose unit is not in the units table, whose status is not one of
  lib/entry's, or whose `by` or `at` does not read, is left out. So is an
  entry it came from that is no text. Each one left out is counted and
  said as the file opens (FILE-IO.md, *What does not read*). A record left
  with nothing is none.

### Lineage in 3D (2026-11-05)

A step's entry in 3D (`SetEntry`, workflow/entries) has two fields that
look alike and mean different things:

- `from` is the molecule in 3D it is a frame of, by id, with `frame`:
  where the entry is, so that what a step makes of it is laid over it.
  It is not lineage.
- `madeOf` is its lineage: what it was made of, by id. *Conformers*
  names the structure drawn each conformer it makes is made of, by the
  structure's lasting id (`DrawnRecord.id`, as "structure:<id>"): the
  conformers are that structure, in 3D. What the structure was made from
  in turn (`DrawnRecord.from`) is its own lineage, in its record. Until
  2026-11-05 *Conformers* gave each conformer those entries instead; a
  file saved before keeps them.

Its entry record (lib/entry `Entry.from`, `entryOfSet`) takes `madeOf`
where it has one, else names the molecule and frame it is
("molecule:3#2"). Lineage is a record: no step matches entries by it,
and it does not say the entry is still the structure it was made from.

- **Its molecule keeps it** (`Molecule3D.madeOf`), so that the steps
  after see it: a molecule a step makes of one entry, that entry's; a
  compound's conformers, theirs where all have the same, else none. So
  do the frames a set's table takes of a molecule.
- **A step that works an entry out gives it back with it.** A program
  step (*Optimise*, *Energy*) does, at whatever geometry it came to. So
  does a step of Meno's that gives an entry back as it was (*Tag*), or
  makes another of that one entry (another geometry, another charge):
  that one's lineage, at a remove, as an Enumerate product names its
  template's. One made of several entries at once (*Re-bond*, parts
  *Combine*d) has none.
- **In the file** it is written with the molecule, on the page or held
  by a large result set, and read back as data: an id that is no text is
  left out, counted and said as the file opens (FILE-IO.md, *What does
  not read*).


### A structures set as a table (2026-10-23)

A set of structures drawn - *Generate*'s, and *Check structures*',
*Stereoisomers*', *Descriptors*' and *Filter*'s after it, *Enumerate*'s,
or the chemist's own - opens as a table in the column, as a set of
molecules in 3D does: *Open as a table* on its menu (workflow
`structuresTable`, `StructuresTableBody`).

- **Every structure it holds is a row**: those on the page and those it
  holds off it (`drawnCollection`), all of them, in the step's order - the
  page's first, as a step after it takes them (`setStructures`). A set
  that shows 50 of 120 has 120 rows.
- **Its columns**: its place (#); which structure it is, as a number
  (`structure`): the number its record carries where every one carries
  one (an *Enumerate*'s), else its place from 1, never the two mixed - what
  a chart takes across to plot a value for each structure, a value a
  record holds by that name said apart as `structure (record)` (2026-11-06),
  and in the column on the page a column only where any row's is not its
  place; its SMILES as the step that made it
  gave it (`SMILES (record)`, `smiles` on its record, its stereo with it),
  where any did; its SMILES as Meno writes it from the drawing (`SMILES
  (drawing)`: Kekulé; a label that stands for a group written as the
  group's atoms, as the drawing's identity reads it - `OH` on an ethyl as
  `CCO`, `Ph` as `CCC1=CC=CC=C1` - and one that names no group (an R
  group, any other text) as `*`; a lent bond - an arrow, or a
  coordination line - in the one form Meno writes it in
  (lib/chem/perception/lentBond `lentForm`, the maintainer's ruling of
  2026-12-03): between two main-group atoms a single bond with its
  charges, the donor's one more and the taker's one less - Me3N->O as
  `C[N+](C)(C)[O-]`, H3N->BH3 as `[NH3+][BH3-]` - and to a metal `->`
  from its donor, `<-` where the metal comes first, both its atoms in
  brackets with their hydrogens and no charge added: a carbonyl drawn
  Ni<-C#O as `[Ni]<-[C]#O`; a hydrogen bond left out, the molecules
  it joins written apart after a dot; each wedged centre's
  `@` or `@@` and each double bond's `/` and `\` as Meno reads them of
  the drawing - lib/layout `readStereo`, as a structure's identity does -
  and none where the drawing leaves one open, those of an alkene, a diene
  or an allyl on a metal too (`alkenesOnMetals`): (E)-but-2-ene on a
  platinum as `C/[CH]1=[CH](/C)[Pt]1`, each C=C of a metal's cod as cis,
  as its complex holds it, a methyl syn on an allyl by the double bond of
  its end; a ring bound to a metal
  face-on whose groups make its two faces unlike, drawn with its front
  edge (docs/LAYOUT-2D.md, section 7, *Which face the metal is on*), bound
  atom by atom with every ring of its structure bound so, each of its atoms
  marked `@` or `@@` by the face the metal is on. A centre with a lone pair,
  an aziridine's N or a cage's, is written after another atom and its
  rings are closed elsewhere, whichever atom was drawn first: readers
  differ on the rest, docs/FILE-IO.md, *What is unclear today*). How the
  groups at a centre of four, five or six stand is written where it tells
  one compound from another (`standings`), by the one number of its class
  that puts its neighbours so, in the order the text gives them - a
  hydrogen drawn on it an atom among them, `[H]`: `@TB1-20` for a trigonal
  bipyramid and `@OH1-30` for an octahedron, and `@SP1-3` at a metal
  surely square planar (Pt(II), Pd(II), Au(III), Rh(I), Ir(I)) or drawn
  with two wedges and two hashes. An octahedron drawn as three plain lines
  has its mark where its mirror image is the same compound: cis- and
  trans-[CoCl2(NH3)4]+. Fe(CO)5 and PtCl4 2-, one compound however their
  groups stand, have none. An allene's hand is an `@` or `@@` on the
  middle atom of its run, `CC=[C@]=CC`, and the cis or trans of three
  double bonds in a row a `/` or `\` at each end. The text is
  SMILES as OpenSMILES specifies it, whether or not a program goes on to
  read the mark. What that SMILES does not
  write - a biaryl's axis or a square pyramid, which
  SMILES has no mark for, an octahedron in plain lines whose groups across
  tell something and whose mirror image is another compound (Co(gly)3), a
  plain X at a metal not surely square planar, which a tetrahedral one is
  drawn as too (but none where one ring holds its four donors, a haem's or
  a cyclam's: their order round the ring says which lie across), centres
  drawn in an AND
  or OR group (a SMILES would state one configuration of them), wedges
  that do not read, the face of such a ring drawn with a charge or a double
  bond out of it, and a centre or double bond the text cannot state
  without stating another one wrong (lib/chem/smiles `smilesWritten`, which
  reads its own text back), or so that readers take it alike - one N of a
  diaziridine whose two are both given: every bond of its ring is on one
  of them - its row says in *stereo in the drawing*
  ("stereo drawn, not written here"), and *Copy as SMILES*, a compound
  set's table and a conversation's list say the same. So of the side of a
  group on an allyl's end that has no double bond in the text. A C=O whose O a metal is
  bound to - a bridging acetate's - has no cis or trans, however it lies, so
  none is written, and none said to be left out (`oxygenOnMetals`). The two SMILES are
  never mixed in one column, and two enantiomers never read alike
  unsaid.
  Then its state - "finished", "failed: <why>", or "edited
  since: its properties were for the structure before the edit", or "read
  otherwise since: as C10H10Fe now, C10H12Fe then" where an earlier version
  worked a value of it out of another reading of it (`Property.anew`), never
  finished then (`drawnAsEntry`, the record's `stale`). In the column on
  the page a structure no step made or judged has no state to tell - its
  cell is empty, and where that is so of every row there is no such column
  (`structuresTableSeen`), as an SD file's record says no `State` then; a
  chart and a Filter take it as finished. Then why it was set
  aside, where any was; then each value its record holds, under its own
  name, a number's with its unit - those of the structure it was made
  from as named (`made_from.nll`), an *Enumerate*'s `number` and
  `made.how` among them. A value no column can hold, or one with no
  value, is counted in its head, as for molecules (lib/table
  `moleculesAsTable`).
- **A failed structure's values**: one worked out correctly on the
  structure is still true, and is shown as it is, its state carrying the
  failure. One the failed step was to give says so in its cell - "not
  worked out: <why>" (or "not applicable: <why>") - never blank, never a
  number; a column of its own where no row has it worked out. A chart
  takes a failed row as no result.
- **Sorted by any column**, its name pressed, once up and again down; #
  back to the step's order. Those with no value there - none, or not
  worked out - come last either way. As many rows as there are drawn only where
  they are seen.
- **One conversion** (`structuresAsTable`, of the entries a step takes):
  the table Chart is to take structures by too, each row's id and what it
  is (`what`: "structure 3 of 120") kept for its points.
- **A PDF's compounds** (docs/PDF.md, *A PDF's compounds as a set*): a
  chemist's set whose structures carry the places a PDF draws them opens
  as a table of its own - each row's numbers as the PDF prints them, its
  drawing, its SMILES as Meno writes it from the drawing, and its pages -
  and is wired into a step from its own port, the rows that need no
  check, or from *To check*, the rows to check (*A set that sets aside
  what is unsure*).

### Enumerate: R groups (as built, 2026-10-22)

As WORKFLOWS-FOUNDATION.md specifies (*Enumerate*, *R groups*), with what
the build settled:

- **The step.** *Enumerate* is Meno's own, and plugins can't take its kind
  (`MENO_ONLY`, lib/plugins/steps). It takes one set of structures drawn,
  *Template*, and gives *Made* and *Aside*. Its one option, *R groups, one
  to a line*, is a box of lines (`LinesOption`, lib/options). Beside each
  line, as it is typed, the box shows what the line was read as: the
  group's label and formula, the element, or why it does not read.
  Settings shows no box of lines, since a list belongs to one step.
- **The join is `expandAbbreviation`** (Workspace/document). The canvas's
  *Expand abbreviation* calls it, and Enumerate calls it with the group in
  hand. There is one function for both.
- **What stops it before it runs.** Each reason in the specification is
  said in full, naming the line or the atom. A template whose wedges do
  not say a configuration stops it too, since identity could not judge
  its products.
- **Valence.** The template and each option are checked first by Meno's
  rule on too many bonds, and anything flagged stops the step in the
  rule's words. With more than one structure come in, the set says
  *Valence not checked*.
- **Configurations left open.** The products made are each read by Meno
  (its candidates, docs/WORKFLOWS-FOUNDATION.md), a few at a time, the page
  going on between, and the set counts and names by number those with a
  configuration left open. No plugin is asked.
- **The products.** Each is drawn as the join draws it and is not laid
  out again. Each keeps its record (*A structure drawn's record*): its
  number, how it was made, and, if it was set aside, why (*Same as 2*).
  On the page, each one's number is shown under it (*#2*), with how it was
  made on hover. Its result sets carry the series' core
  (`WorkflowSet.core`). More than 50 are held in the set itself, off the
  page (*A large set of structures drawn*).
- **Remove duplicates** are judged by `identity()` (lib/chem/identity), which
  also says when the canonical search ran out of steps. The set then says
  how many products a duplicate may have been missed among. A complex is one
  however its ligands are drawn on the metal: of ferrocene by lines, by arrows,
  by its rings' middles, by its labels or typed whole, one is kept
  (docs/WORKFLOWS-FOUNDATION.md, *a ligand bound to a metal face-on*). So is a
  radical whichever atom of its pi system its unpaired electron and its charge
  are drawn on (*an unpaired electron in a pi system*, there).
- **Known answers against RDKit.** The fixture
  (`workflow/testdata/enumerate.rdkit.json`, made by
  `scripts/identity/rdkit.py`) holds each product of the cases in
  `workflow/testdata/enumerationCases.ts` by the SHA-256 of the molfile
  Meno writes of it. It also holds RDKit's canonical SMILES of that
  molfile, and of the compound written by hand for that combination. The
  test checks that each product is that compound, configurations
  included, and that the products set aside as *Same as n* are exactly
  those whose SMILES are product n's. No case differs by design so far.
- **Not yet.**
  - A set of structures drawn held off the page can't yet be opened as a
    table or shown one at a time, as a large set of
    molecules in 3D is (6b, 6c). Its frame says how many it holds, and that
    they are on no page.
  - Copied without its step, such a set pastes as an empty frame of the
    chemist's: what it holds is on no page to copy along.
  - The series' core is by its atoms' places in each product as made. A
    product edited by hand afterwards can leave them out of step; nothing
    reads the core yet.
  - *Substituent swap* and *Scaffold swap* come after.

### Enumerate: substituents (as built, 2026-10-23)

As WORKFLOWS-FOUNDATION.md specifies (*Enumerate*, *Substituent swap*).
*By* on the step chooses the way: R groups (the default) or Substituents, and
the card shows only that way's options (`Option.when`).
- **`workflow/substituents.ts`** reads the groups (`readGroups`, each line by
  `readOption`, as an R list's) and the positions (`positionsOf`: by the
  template's atom order, each named by its atom, with every reason that stops
  it). `substituted` makes each combination by putting an R atom at each
  position given a group and handing it to R groups' `joined`, so there is one
  join, one numbering and one identity for both ways. At a heavy atom the R
  goes where `calculateNewBondPosition` (the canvas's extend gesture) puts a
  new bond with no pointer to follow, straight on from a triple bond's end; a drawn H is made the R in place.
- **Positions are an `atoms` option**: the chosen atoms' ids, never
  remembered for another step (`rememberable`), and not shown in Settings.
  Copied and pasted, a step names the pasted atoms, and a procedure none
  (*A pasted step names the pasted atoms*, step 7).
- **The valence checks** ask about each group as they ask about each R
  option (`valenceFlagged`, by way).

### Tables (2026-10-22)

A table is a value of its own (docs/WORKFLOWS-FOUNDATION.md, *Values and
their types*; PR 10, first part: `src/lib/table.ts`): rows and typed
columns - numbers with their unit from Meno's units table (or none: a
count, a share), text, true or false, an entry's id. A column of numbers
says what worked them out and where, where that is known.

**Read from a file** (`readTable`): CSV, or TSV where the first line has a
tab, or values separated by semicolons where it has those and no commas
and the second line has them too (as spreadsheets write CSV where a comma
is the decimal mark; one column's name may hold a semicolon) - read as
RFC 4180 has it (quoted fields may hold the delimiter, line breaks and
doubled quotes); a byte-order mark before it is left out.
- The first line names the columns, each with its unit in brackets:
  "energy (kcal/mol)", "T [K]", "count (none)". Whatever else a bracket
  holds - a unit Meno's units table does not have, a share, a compound's
  number - is the column's name, whole: "Time (h)", "yield (%)", "ee [%]",
  "Ligand (2a)"; its cells say whether it is of numbers.
- A column is of numbers where its header gives a unit, or where every
  cell it has reads as one; of true or false where every one says so;
  else of text - and where some of its cells are numbers, why ("read as
  text: 1 of 4 cells are no number", with the first).
- A name given twice: the second is "name (2)", and that is said.
- A number is digits with a point, a sign (the minus sign too) and an
  exponent - nothing else: no thousands' separators, since a comma means
  one thing in one place and another elsewhere.
- **A column's head is its label, where it has one** (`TableColumn.label`,
  2026-10-30): "Product" over the column named "map.entry". Its
  name stays its key - what rows are matched on, what a condition names -
  and hovering on the head says both ("Product · map.entry"). A
  number column's head stands at the right, over its numbers, and its
  numbers are written with one count of decimals, so that their points
  line up ("0.00" over "0.37"): an energy in kcal/mol with two, as a
  molecule's chip writes one under ten, so the same value reads the same
  in both there (at ten and above the chip writes one decimal, the column
  still two, its points kept in line); any other with as many as the one
  shown that needs most. The value kept is as it came.
- **A table's set is as tall as the rows it shows** (`tableSetSize`): its
  heads, up to six rows, and the line saying what it is, with nothing
  under it.
- **What does not read is counted and said**: a cell of a number column
  that is no number, where it is and what it said; a row with more or
  fewer cells than the columns. An empty cell is no value, as written.

**Molecules seen as a table** (`moleculesAsTable`): one row per entry, in
order - its id, its constitution (Meno's identity key of its atoms,
charges and bonds; isotopes are not part of it), its configuration (as
perceived; "not known" where it was not, or an element is left
unspecified) - and each property a column.
- A property worked out in more than one way - another method,
  temperature, solvent, geometry, step, run or plugin - is a column for
  each, named for what tells it apart from the others ("energy · B",
  "G · 310 K", "energy · step 4"), numbered only where that still leaves
  two alike - never one column of values that are not alike. The name is
  made from what differs among the entries there are: a new way arriving
  can change it.
- Where it was worked out is told apart as at the entry's own geometry -
  every row its own, one column ("energy") - or at another geometry than
  its entry's ("energy · at another geometry"): a conformer's energy at its
  own geometry is one column for all the conformers, never a column for
  each geometry.
- The column at another geometry mixes geometries: each row's value may
  be at a different one, none of them its row's. Its name says so always,
  even where it is the property's only column ("energy · at another
  geometry", never "energy").
- An entry whose geometry is frames, a drawing or none has no geometry
  of its own a property could be at: a property of it is read at another
  geometry.
- A property with no value, or not worked out (failed, or still to be),
  is missing in its row, and counted, each said apart.
- A property that is no number, text or true or false - a list, a table,
  a vector - is no column, and that is said.

**What flows along a wire** (PR 10, second part): a kind of set -
structures, molecules, conformer sets - a table, or a number with its
unit (`VALUE_KINDS`); plugins may take and give these, and bring none of
their own. A chart is Meno's alone (*Chart*, *Energy diagram*), and goes
into no step. Nothing stands for anything else, but one thing: molecules
or conformer sets go into an input that takes a table, seen as one (as
above) - FOUNDATION's one view that loses nothing.

**A set holding a table** shows its first rows and columns in its frame,
each number column with its unit, and says what it is: "12 rows · 3
columns · 1 not read", what did not read and what was left on hover. Its
count line says its rows. It is kept in the workspace's file, copied with
its table, and takes in nothing dropped into its frame. *Open as a table* on
its menu reads it whole in the column (`ValueTableBody`), every row and every
column, sorted, chosen and copied as a set of molecules' table is (*Results*,
*Open as a table*). **A set holding a number** shows it with its unit, and
what worked it out.

**A text that reads as a table** - a CSV or a TSV, or another text of two
columns or more, every row - offers *Put on the page as a table* on its
menu: a set holding it, named for the text, beside it. Prose is not
offered.

### Remove duplicates on structures drawn

*Remove duplicates* takes a set of structures drawn as it takes molecules in 3D:
one step, its card, its two exits and its words the same. A generative
model hands on every SMILES it samples, the same one among them more than
once, for Meno's own steps to keep or set aside (PLUGINS.md, *Generate*);
this is the step that sets the repeats aside (workflow/meno
`duplicatesDrawn`). What differs is only what *alike* means for what came
in.

- **Alike is the same structure by Meno's identity**, the one comparison
  that *Enumerate*'s *Same as n* and a record's key go by (chem/identityOf
  `identityOfDrawn`, each label drawn out; WORKFLOWS-FOUNDATION.md, *Which
  structures are the same is judged by Meno's identity*): the same atoms,
  bonds and charges, and each configuration the drawing shows - not where
  it lies, which bonds carry the wedges, whether an H is drawn, or a group
  written by its label. So:
  - two drawings of one compound are one, however each is drawn: its atoms
    in another order, turned, a wedge at one neighbour or a hash at the
    one beside it;
  - its two enantiomers, drawn with their configurations, are two, and so
    are E and Z;
  - one that leaves a centre undrawn is neither of those that give it (a
    place left open stands for two compounds); two that leave the same
    centre open are one;
  - a salt is one whichever ion is written first;
  - tautomers and protonation states are the structures drawn: nothing is
    made alike that is not drawn alike;
  - but a few pairs of compounds Meno cannot yet tell apart are counted as
    one, the second set aside as a copy of the first: the two mirror-image
    forms of an octahedral centre ([Co(en)3]3+), two metals sharing an
    edge with their axial groups on one side or on opposite sides, and the
    isomers of an atom of five bonds (PF3Cl2, a Cl on its axis or not)
    (WORKFLOWS-FOUNDATION.md, *what identity joins*);
  - cis and trans, fac and mer are two, at a metal and at a main-group
    atom of six bonds such as SF4Cl2's; with none given, a third. A
    hydride written in the metal's label (PtH) rather than drawn as its
    own atom does not say where it is, so it is that third one; so is a
    complex or a group written as a label (PtCl2(NH3)2, SF4Cl);
  - a chelate drawn with its double bond at one of its two like ends or at
    the other (Co(acac)3's) is one.
- **The first of each is kept**, in the order they came; the rest go out
  of the second exit, *Alike*, each saying which it is the same as ("Same
  as 3"): by the number their records carry where every one carries one
  (an *Enumerate*'s), else by its place in what came in, from 1; never a
  place beside numbers. Where an earlier step left a why on its record, it
  is said first.
- **Never set aside unsure**: one whose identity cannot be worked out in
  full, or whose wedges do not read, is kept, and counted on the line as
  not compared, with why ("2 not compared (2: wedges that do not read)";
  one whose metal's ligands are not stated, "ligands not stated"; one with
  a repeat unit in brackets whose count is not a number, "repeat count not
  stated", EDITOR-2D.md, *Brackets round a repeat unit*).
  A duplicate may be missed so; nothing that is not one is set aside.
- **Compared within**: *Each compound* compares every structure drawn with
  every other. *Each value of a property* compares those of one value only
  (by seed, say); those without it are compared among themselves, and
  said ("2 without seed, compared among themselves").
- **Mirror images is not shown** while structures drawn come in: identity
  keeps each configuration drawn, so a mirror image drawn is another
  structure and there is nothing to choose. A choice made for molecules in
  3D is kept on the step, unread, for when they come in again.
- **A set of structures drawn and molecules in 3D together** is refused, in
  words ("compare them in separate steps"): one comparison is not the
  other's, and the set is never split unsaid.
- **Its line** is Remove duplicates' own: "45 of 52 entries kept · rest 7", with
  those not compared and those without the property after it. Where the
  whole line does not fit its card, the card shows its counts without the
  whys in parentheses, as every step's line does ("45 of 52 entries kept ·
  rest 7 · 2 not compared"), on two lines at most - a line that names molecules
  a check found something in on up to four, once the step has ended; the tip on
  its state says the whole line.
- **Done in turns**, as on molecules in 3D: the page goes on meanwhile, its
  card says how far it is, and it is stopped as any step is.

How it is used: from a set of structures drawn - a frame round them, or a
step's exit that gives them - the step list offers *Remove duplicates*; once run,
its card says how many were kept and how many set aside. The kept ones are
its first exit, *Unlike*; the repeats its second, *Alike*, each with "Same
as n" on its record. Undo takes the run back as any step's.

### Descriptors from a molecule in 3D

*Descriptors* takes molecules in 3D and conformer sets as well as
structures drawn, and gives back what it took: the same set, every entry as
it came, with the six numbers among its properties, which *Filter* reads by
name as it reads a structure drawn's record.

- **Under the names a chemist writes.** A table's head of one of the six
  is the name a chemist writes - MW, logP, TPSA, H-bond donors, H-bond
  acceptors, rotatable bonds - and not the key the plugin gives it
  (`lib/propertyHeads`). The key is the column's own, and what a file keeps
  and a step reads; *Filter* reads either (*Filter*).
- **The same values either way.** None of the six is read from where the
  atoms stand, so a molecule in 3D is given what the same molecule drawn is
  given, value, unit and method alike; every conformer of a set is given its
  own, and two conformers of one molecule carry the same. The plugin folds
  each molecule's hydrogens into the atoms they stand on before it counts,
  so that what is counted is the molecule and not how its hydrogens are
  written (PLUGINS.md, *Values worked out of each entry*). An isotope goes
  with its atom, so a labelled molecule is weighed as labelled: heavy water
  at 20.027 g/mol, not water's 18.015. A deuterium stays an atom of its own,
  drawn and in 3D alike, and the plugin counts it so: acetic acid with an
  O-D has two acceptors by its count, not one.
- **A molecule that is not known whole is not described.** An entry whose
  bond orders are not known, or were estimated from where its atoms stand,
  or whose hydrogens are not in its file, is set aside by name before
  anything is sent, out of *Set aside*, saying so on itself (`set_aside`);
  its values would be another molecule's. A PDB entry's orders are not known
  until its ligands' and its chains' are: its chains' come from the
  dictionary, or with their hydrogens, so an entry whose ligands' were
  found from their shape still waits for them ("the bond orders of its
  chains are not known"). A
  molecule marked complete without hydrogens is described as it stands
  (WORKSPACE.md, *Hydrogens and bond orders*). The chemist finds the orders
  first - from the molecule's shape, from a SMILES or from the dictionary -
  or adds the hydrogens, and runs it again.
- **One entry never stops the rest.** One that cannot be made ready for the
  plugin is set aside with what went wrong, and the others are given their
  values. Only where that is every entry does the step not run, and it says
  which was the first, why, and how many more.
- **What its line says**: how many were given values of how many came in,
  and how many were set aside by kind, the most first - *6 of 7 with
  values · 1 set aside (1: its bond orders are not known)*.

### Filter (2026-10-22)

*Filter*, Meno's own, keeps the entries whose properties meet its
conditions (lib/nodes `filter`, WORKFLOWS-FOUNDATION.md, *Meno's own
nodes*): the first proof of a generative workflow - structures a model
generates, made 3D, filtered on the model's NLL and 2D properties - needs
it.

- **Its conditions are typed**, one to a line, or each after a semicolon,
  a comma, or *and* - *or* where any is to be met (one inside double
  quotes is a text's): a property, a comparison (< ≤ >
  ≥ = ≠, or <= >= != as typed), and a value - a number with its unit where
  the property has one ("nll < 30", "energy ≤ -76.4 Eh", "gap > 40
  kcal/mol"), true or false, or a text. *Kept where* is all of them met,
  or any; *or* typed where all are, and *and* where any is, is refused,
  saying which to choose. Its card says them as read ("nll < 30 and mw ≤
  500"), or why one does not read - a unit Meno does not know, no
  comparison, one read whole that is none (=<, ≥≥), a quote not closed -
  and it does not run until they do. Its field, empty, shows how they are
  written ("MW < 500 and logP < 5").
- **The sentence its card writes is read again** (`conditionsText`,
  `conditionsIn`). A line is cut into conditions only between two
  comparisons - after a number at the first place it can be, after a text
  at the last - so that a text with a comma or *and* in it stays one
  ("name = salt and pepper"), and a comma between two digits is a
  number's. Where the sentence would not read as itself again - a property
  named "donors and acceptors" after a text - the card writes semicolons.
  A unit is read as it is written ("Å²", "cm⁻¹"), as Meno names it
  ("Å2", "cm-1"), and as a keyboard gives it: a power after a caret or
  bare ("A^2", "A2", "Ang^2", "angstrom^2", "cm^-1"), the ångström as A,
  Ang or angstrom (`unitNamed`).
- **Read by what comes into it** (`settled`, workflow/filterAsks). A
  property's name is read whatever its capitals, and as a chemist writes
  it where its name in the files is a program's key ("logP" for logp, "MW"
  for mw, "H-bond donors" for hbd: lib/propertyHeads), where one name
  alone fits; where two differ by their capitals alone, neither is
  guessed, and it says so. A number typed without a unit is taken in the
  unit that property's numbers come in ("tpsa < 50" as 50 Å²), and the
  card then says that unit; where they come in two units, which is meant
  is not guessed. A condition that names a property no entry coming in has
  says so on the card, before the run, with the names there are, twelve of
  them and how many more - and the step does not run; of a number the
  *Descriptors* step works out (MW, logP), that it gives it. Nothing is said of
  the names while nothing comes in yet. While a step before it is to run
  first, only what is sure is said (workflow/comingIn): a number of
  *Descriptors*' that no entry the chain starts from has and no step before
  the Filter gives - "No entry has "MW": the Descriptors step gives it" -
  so that it is not found out at the end of a long run. Any other name is
  one a program or a model may give, and nothing is said of it; a *Tag*, a
  *Filter*, a *Rank* and an *Energy window* hand their entries on as they
  came, so behind those alone every name is known. A name of Meno's own
  that says something where no entry has one - a second imaginary
  frequency, why one failed - is never refused so.
- **Every step told to read a property by its name says the same**
  (workflow/comingIn `propertyNeeds`), in a Filter's words and with the same
  limit: *Rank*'s and *Ensemble energy*'s value, a property they, an *Energy
  window* or *Duplicates* group by, a *Merge*'s *One of each*, whose rows a
  table of restraints holds, and an option taken from a property. Said where
  no entry of any of its inputs has it, for its run keeps nothing then, or
  refuses every entry.
- **One rule finds a property by the name typed, in every step**
  (lib/nodes/names, workflow/namesRead): the name as it stands first; else
  whatever its capitals or as its head, where one of the entries' names alone
  fits; where two do, the step does not run and asks which, in a Filter's
  words. So a *Rank* by MW behind *Descriptors* ranks by `mw`. It holds for
  what *Rank*, *Ensemble energy*, *Add* and *Barrier* take, what a step groups
  or matches by, a *Merge*'s *One of each*, what a *Join* puts on,
  whose rows a table of restraints holds, the rows of a table
  *Measure* and *Mode on atoms* read, an *Energy diagram*'s *Levels by* and
  *Joined by*, and an option taken from a property. Two inputs matched on a
  property share one name, looked for among the entries of both. What comes
  out names the property as the entries hold it, never a second one beside
  it, and the step's line says which was read: "MW read as mw". A name that is
  there as it is typed gives what it always gave, and nothing is said of it;
  one that no entry has is said to be missing as it was typed, and an entry
  that lacks what others have, by the name they hold. *Take frames* alone
  keeps from its molecule the names as they are typed.
- **A property against another of the same entry** (2026-10-30): "its"
  and a property's name, in place of a value, is that entry's own ("last
  end = its product": a saddle point kept where its path came down at the
  product it was made for). Texts and true or false compare exactly, by =
  and ≠ alone, and only with one of their own kind. Numbers compare in the
  first property's unit, the other converted within its dimension, equal
  within a part in 10¹² of the larger, as a value typed is. An entry
  without either property does not meet it, and says which it has not
  ("it has no product"); one of them failed or not worked out likewise.
  A text that begins with "its " is written in double quotes; a bare word
  is a text, as before.
- **A condition's words are the condition.** What the card says of a
  condition, and what an entry set aside says it did not meet, typed into
  *Conditions* is that condition again (lib/nodes/filter
  `conditionText`): a text that would read as something else bare - one
  holding a semicolon, one that begins with "its ", a number or *true* as a
  text, an empty one - is said in double quotes ("name = "a;b""), any other
  bare ("state = finished"). A text with an odd number of double quotes in
  it, or a semicolon inside double quotes of its own, cannot be typed, and
  is said bare.
- **A number is compared in the condition's unit**, converted within its
  dimension only: 0.5 eV against 40 kcal/mol is 11.530274 kcal/mol. A
  property of another dimension, or of none where the condition has one,
  or a number that is not finite (NaN, an infinity), meets nothing, and
  says so. Kept where any is met, an entry kept with a condition that could
  not be asked of it is counted on the line, with why ("2 of them with a
  condition not asked (1: it has no gap; ...)").
- **What it reads** is each entry as Meno's entry record (`entryOfSet`):
  its properties as its molecule's frame carries them
  (`Molecule3D.properties`, one map for each frame - a model's NLL, a
  descriptor - each with its unit and what worked it out; a structure
  drawn's, from its record, on each conformer *Conformers* makes of it,
  2026-10-23), and Meno's own:
  its energy, in hartrees, its number among its compound's conformers,
  its compound as its group, its name, its thermochemistry. A condition on
  a name that is Meno's own and one an entry carries of its own too is
  refused ("which is meant cannot be told"), never read as either; the
  entry's own goes on with it, unread.
- **An entry's state** is Meno's own too (`state`, entries `entryState`):
  "finished" where it is a result to stand on - converged, not failed,
  its file's record of which frames failed read - else why not, in the
  words a step's line counts failures in ("not converged", "refused",
  "the program stopped with an error"), or "not known if finished",
  where that record did not read: the states a Filter's condition names. "state = finished" keeps the
  finished and sets the rest aside, each saying what it is ("not state =
  finished (not converged)"): the Filter a step's refusal names, where a
  value is read from results (an Energy diagram's levels: meno
  `STATE_FINISHED`). A text or true-or-false condition not met says the
  value, as a number's does. On a condition on any value but its state,
  an entry that is no result is never kept, though its value would pass:
  it goes to *The rest* named, its state said ("a #2 not converged") -
  its value is not to be trusted.
- **Structures drawn** - *Generate*'s, after *Check structures*,
  *Stereoisomers* or *Descriptors* - are read by their record alone (meno
  `filteredDrawn`): the properties a step gave each (`DrawnRecord.properties`:
  a model's NLL, Descriptors' "mw" in g/mol and "tpsa" in Å²), each with
  its unit and what worked it out; the drawing itself is not read, and
  Meno has no names of its own on them. A structure edited since its
  properties were given has none left (its record's `of` no longer its
  structure's: workflow/entries `recordNow`): it goes to *The rest*
  saying so, its conditions not asked, and counted by that on the line
  ("rest 1 (1: its properties were for the structure before the edit)";
  lib/nodes `filter`, its `unread`). Its exits hold structures drawn:
  those kept as they came, but for the status an earlier step gave them -
  kept, none is set aside, whatever it came in saying; and *The rest* each
  with its record saying why it was set aside, after an earlier step's
  why where one gave it ("Same as 2; not mw < 500 g/mol (612.4 g/mol)").
  More than are laid out on the page
  come in held in their set, and go out so (`LARGE_SET`), as any step's
  structures drawn do. A structure's `state` is Meno's here too: "failed:
  <why>" where its record says it failed, else "finished" (one set aside
  before, the same as another, is no failure). On a condition on any value
  but its state one that failed is never kept, but set aside named
  ("structure 2 failed: ..."); on its state alone it is judged by that.
- **Its two exits add up to what came in**: those kept, in the order they
  came, and *The rest*, both counted on its line, with how many of the
  rest were set aside for each reason ("2 of 4 entries kept · rest 2 (1:
  not nll < 30; 1: it has no nll)"). The line counts them by the
  conditions not met, a number's without its value, so that forty
  structures over a limit are one count, not forty ("rest 12 (8: not nll
  < 40; 4: not mw ≤ 500 g/mol)"); each one's own value is on its record
  as it is set aside ("not nll < 40 (45)"), in the set and its table.
  A text or true or false is counted with its value, being a kind rather
  than an entry's own number ("2: not state = finished (not converged)")
  (2026-11-06). An entry with no value for a
  property named does not meet that condition, and is never dropped
  unsaid. What it keeps and sets aside is as it came: its number, its
  energy, its properties.
- **A molecule's properties are kept in the file**, a map for each frame;
  one that does not read - of a unit Meno does not know, or a list - is
  left out, and a list of maps that is not one for each frame is not
  read. A frame edited into a molecule of its own keeps none: they were
  the result's.

A descriptor's unit reads as Meno's units table has it: "mw < 500
g/mol", "tpsa < 90 Å²" (or Å2).

Not yet: conditions picked from what comes in rather than typed.

### Rank (2026-10-29)

*Rank*, Meno's own, orders entries by a value they carry and keeps the
first N (lib/nodes `rank`, WORKFLOWS-FOUNDATION.md, *Meno's own nodes*):
the conformers within a few kcal/mol taken on, at most so many (case F,
steps 9, 30 and 34), the lowest of each species and each path (step 32),
the first in each path (step 48).

- **Its options**: the property it ranks by (*By*, energy unless named),
  lowest or highest first, how many it keeps (*Keep the first*: 1 unless
  set, the lowest of each, as case F takes it at steps 32, 44 and 48 - the
  chemist's to change), and within what: *Each group* - a conformer set's compounds -
  *Each value of a property*, the property named (*path*, *species*, as a
  Tag wrote them), or *All together*. Its card says it in a line ("the
  lowest 64 by energy in each species"), or, in its mark, what it still
  needs.
- **What it gives**: those kept, in their ranked order, on its first exit;
  *The rest* on its second, each as it came, its place written on it
  (`set_aside`: "ranked 3 of 7 in its group by energy, lowest first; the
  first 1 kept"). Ties keep the order they came in, and one ranked out
  with the same value as the last one kept in its group - a degenerate
  conformer - says so, on it ("tied with a #2, which was kept as it came
  first") and on the line ("1 tied"): which is kept is never
  chosen silently.
- **Only values that can be ranked together are**: numbers of one
  dimension, converted to the first one's unit, each worked out the same
  way - its conditions, program, method, basis and thermal treatment
  (lib/nodes `workedOutAs`). A group whose values were not is set aside
  whole, saying how two of them differ, by name ("dg values differ in
  method: M (a #1) and N (a #2)"); never ranked as one.
- **An entry that is no result is never ranked**: failed, not converged,
  its marks unread - set aside saying so ("not ranked: not converged"),
  though its value would rank first. An entry with no value, or none of
  the group property, is set aside saying that.
- **Its line says only what came of it**: how many it kept, and how many
  went to the rest, with those tied and those not ranked counted, as
  *Filter* says its own ("2 of 6 entries kept · rest 4 (1 tied, 2 not
  ranked)"). What it ranked by its card says,
  above; each value's level, program, solvent and temperature stay on its
  record, as they came; each of the rest says its own place or why.
- **Its first exit is named by how many it keeps**: *The first* where it
  keeps one of each, *The first 3* where three.
- **In each group, where each is its own group** - molecules, not
  a conformer set's compounds - it chooses nothing, and its line says so
  ("2 of 2 kept: each molecule is its own group"): *All together*
  ranks them against one another.
- **A number property's values are one group where they are one value**:
  each in the first one's unit, to 12 significant figures - 0.3 and 0.1 +
  0.2 one group, and one in kcal/mol and another in hartrees one group
  where they are the same energy; 1.00001 and 1.00002 two.
- It takes molecules in 3D and conformer sets; structures drawn are not
  ranked yet.
### Join (2026-10-29)

*Join*, Meno's own, puts values of one set's entries onto another's
(lib/nodes `join`, WORKFLOWS-FOUNDATION.md, *Meno's own nodes*): the names
of a reaction path's two ends put back on its saddle point, matched on
*path* (case F, steps 27 and 50), a docking score back onto its ligand.

- **Two inputs**: *Onto*, whose entries come out with what is put on, and
  *From*, whose properties are put on. Each of *Onto*'s entries is matched
  with the one entry of *From* that has the same value of the property
  named in *Matched on* - an ID a Tag gave, which rides along with every
  entry made from it (lib/nodes `matchedOn`, as Re-bond and Compare
  bonding match) - never by an implicit rule.
- **What is put on** is typed in *Put on*, one to a line or each after a
  semicolon: a property's name ("species"), or a name and the one it is
  put on as ("species as first end"). Each keeps its record as it was:
  its value, its unit, where (its geometry, temperature, solvent) and by
  what it was worked out. A value worked out at From's geometry stays one
  of that geometry; nothing put on is read as worked out at Onto's.
- **Nothing is put on silently.** An entry with no match, or more than
  one ("2 entries of From have its path, q"), goes out of *Not joined*
  saying so; so does one whose match is no result - failed, not
  converged, its marks unread ("its match is not finished: not
  converged"): its values are not to be trusted - one whose match lacks a
  property asked for, and one that has its own under the name it would be
  put on as: nothing of its own is overwritten. From's entries that
  matched none are counted on the line.
- **Meno's own names are never put on**: an energy, a state, a thermal
  correction, vibrations - the names an entry's own record gives its own
  values, worked out at its own geometry. A value put on under one would
  read as of the entry's geometry; *Put on* refuses it ("put it on under
  another name"), whether the entry has one or not.
- A property whose name holds " as " cannot be put on: *Put on* reads it
  as a name and the one it goes on as.
- Its card says it in a line ("species as first end, matched on path"), or, in
  its mark, what it still needs. It takes molecules in 3D and conformer sets; a table to
  join from, and joining by identity or by drawn atom (the foundation's
  other two ways), are not built yet.
### 3D results onto structures (2026-11-05)

*3D results onto structures*, Meno's own (workflow/ontoStructures), puts
what was found in 3D back onto the structures drawn it was found for, so
that a set of structures read as a table - or charted, filtered, ranked -
has each one's results in its row. Which 3D set is read is the one wired
in: a step, not a table's guess (the maintainer, 2026-10-29).

- **Two inputs**: *Structures*, structures drawn, which come out as they
  came, none set aside; and *3D results*, molecules in 3D or conformer
  sets - what *Conformers* made of them, and the steps after.
- **Matched by lasting id alone.** Each conformer names the structure it
  was made of by the structure's lasting id (*Lineage in 3D*, above;
  `DrawnRecord.id`); never by what a structure is, its SMILES or identity.
  A structure with no lasting id, or whose id another structure among
  them has too, is given nothing, saying so; conformers made of none of
  them are counted in what the step says.
- **What each is given**, on its record, as any other value - each under
  its name, a number with its unit - first on the record, in this order,
  before what it said already: a table shows them first, and a chart told
  no columns takes the share (2026-11-06):
  - *share among isomers*: below;
  - *conformers in 3D*: how many of its conformers the set holds;
  - *E min* (Eh): the lowest electronic energy of its finished
    conformers, as that conformer's energy is - where they come from one
    calculation; else not worked out, and why;
  - *G min* (Eh): the lowest free energy, where each finished conformer
    has one and all were worked out alike (temperature, pressure,
    solvent, program, method, basis, treatment); else not worked out, and
    why - never a G of one level beside another's;
  - *state in 3D*: finished; or how many of its conformers did not
    finish; or none of them finished, and why; or *no 3D result*;
  - the share, *share among isomers*: its Boltzmann share at *Shares at* (298.15 K,
    the IUPAC standard temperature, as Populations' own) among the
    structures of its formula and charge alone: each of their finished
    conformers weighed as *Populations* weighs one - by G where each has
    one alike, else by E, said which - with each one's degeneracy where
    each has one, and its symmetry (*How much a conformer counts*, above:
    neopentane, of one energy with pentane's straight chain, a sixth as
    much); refused, naming it, where one is no minimum. The
    isomers are weighed against each other only on energies of one
    calculation, and by G only where all of theirs were worked out alike
    - else by E, saying why not G; else no share, saying so. Structures
    of another formula are never weighed against it: their energies are
    of other atoms. Where a structure drawn of the same formula and charge
    (its labels drawn out, its hydrogens counted, the middle of a ring or a
    C=C that a metal is bound to no atom) has no conformer
    finished, the shares are refused, naming it: they would leave it out,
    and one worked out alone would stand at all of it. One alone in its
    formula, none missing, has all of its own (1). A
    value of its conformers together, as an ensemble's: at its lowest
    conformer's geometry and the temperature, by what worked out the
    energies weighed, over its own conformers (`Property.at`, `by`,
    `ensemble`) - so a chart's axis says where it stands.
- **Never a number in place of none.** A value that cannot be worked out
  says why in its cell ("not worked out: its conformer #2 has no free
  energy"), and a structure with no 3D result has no share, not 0 - nor
  an E min or a G min: none, saying why, as does one with no conformer
  finished.
- **None found**: where conformers come in and none names any of these
  structures - a 3D set made of other structures, or of these before
  each had its lasting id - the step's line says to make the set again
  from them.
- Failed and unfinished conformers are never a minimum: they are left out
  of E min, G min and the shares, and counted in its state.
- One optimised with atoms held where they stood, or with a distance or
  torsion held exactly (*Restraints wired in*), is no stationary point
  either: it is left out of E min and G min, and
  how many were is said in the step's line; where every finished
  conformer of a structure was, its E min and G min say so, naming them.
  The shares of its isomers are refused, naming it, as *Populations*
  refuses them.

### Add and Number (2026-10-29)

*Add* and *Number*, Meno's own, make the free energy at a higher level
of theory (lib/nodes `add`, `standardState`; WORKFLOWS-FOUNDATION.md,
case F, steps 31 and 42): a single point's energy, plus a thermal
correction to G worked out at another level, plus the standard-state
term.

- ***Number*** takes nothing and gives a number in a set of its own,
  with its unit and what worked it out:
  - *Standard state, 1 atm to 1 mol/L*: the free energy of taking a mole
    of ideal gas from 1 atm to 1 mol/L at temperature T,
    R T ln(R T c°/p°), with R = 8.314462618 J/(mol K) (CODATA 2018), p° =
    101325 Pa and c° = 1 mol/L - 1.894 kcal/mol at 298.15 K. Its record
    says the formula and constants and the temperature: its source is its
    formula. *At* is 298.15 K unless set, the temperature thermochemistry
    is tabulated at, as Populations' is - the chemist's to change.
  - *Typed*: a value and a unit from Meno's units.

  Its card says what was chosen ("standard state", "standard state at
  310 K", or the number typed); its line and its set, the number as
  Meno writes one - an energy in kcal/mol as the chips write it, "1.89
  kcal/mol". The value keeps all its digits.
- ***Add*** takes *Molecules* and, where wanted, a *Number* (an optional
  input: it runs without one). Its options: the values to *Add*, one to a
  line or each after a semicolon ("energy; thermo.g-correction"), and the
  name the sum is written *As* ("G-DFT") - never a name Meno gives an
  entry's own values (an energy, a free energy). Each entry gets the sum,
  in the first value's unit; the number wired in is summed as it is. Its
  card says the formula ("G-DFT = energy + thermal correction to G + number",
  the number where one is wired in); its line, what it gave ("2 of 2
  entries given G-DFT").
- **An entry that is no result is never summed** - failed, not converged,
  its marks unread: set aside saying so ("not added: not converged"),
  counted on the line.
- **Only values of one geometry are summed**: each named value must be of
  the entry's own geometry (its record's geometry key). One of another
  geometry, or of none, sets the entry aside, saying which ("its
  thermal correction to G was worked out at another geometry than its own").
  A number wired in has no geometry, and is summed. The parts must agree
  on temperature and pressure where they say them - the standard-state
  term's temperature among them - or the entry is set aside, naming both.
- **The sum keeps each part as it was** (`Property.parts`): the property
  it was, its value, unit, and where and by what it was worked out. Its
  own record claims no method or basis: it says where it is (the
  geometry, the thermal part's temperature and pressure, and the solvent
  where the parts that say one agree - none where two differ, a single
  point in one and a correction in the gas phase: each part keeps its
  own), and in words what it is the sum of - "sum: energy
  (wB97X-D/6-311+G(d,p), Gaussian, SMD(chloroform)) + thermo.g-correction
  (wB97X-D/6-31G(d), Gaussian, 298.15 K, 1 atm, quasi-RRHO) + standard
  state (...)" - never one level for the whole. A step that takes a free
  energy (a barrier, a population) reads its parts to check each against
  another's.
- An entry with its own value under the name already, or missing a part,
  is set aside saying so; a number wired in of another dimension refuses
  the step.

### The ConfoTS-type templates (2026-11-13)

`templates/confots-xtb.meno` and `templates/confots-dft.meno` hold the whole workflow of a ConfoTS-type study of a reaction - docs/WORKFLOWS-FOUNDATION.md, case F - with a hand-drawn example reaction (an intramolecular Diels-Alder of a nonatriene to its trans- and cis-fused products, drawn in Meno's own units: one reactant, two products), the set round it, every step and wire, and no runs, results or jobs. The second adds the DFT stage after the xTB-level diagram.

- **Made, never edited.** `scripts/templates/recipe.ts` is the one table of steps: each its stage, kind, plugin, options and where each input comes from. `scripts/templates/build.ts` puts it on a page through the workspace's own actions (`addStep`, `connect`, `addSet`, `addCaption`) and writes the `.meno` as Save does, its entries stamped alike so that the same recipe is the same bytes. `npm run templates` writes the files; the tests (`scripts/templates/build.test.ts`, with the other tests) build both again and fail where a file in `templates/` is not what its recipe makes, where any step's own check of its options is not met, where a required input is unwired, where a plugin step names an option its manifest has not, where cards or sets lie over one another, or where the file read back is not the page built. The words at the left stand a card's gap clear of the wire that reaches furthest left as it is drawn, with the turns the wires into a row's first cards take back round them (`workflow/testdata/wiresDrawn`); `workflow/templateTexts.test.ts` opens each file and fails where a word lies on a card, a set's frame, another word or a wire so drawn.
- **Barriers** - xTB and DFT alike - set each saddle point against the lowest conformer of the reactant it was made from: matched on its `reactant end`, the reactant's name, which a *Join* of the lowest conformers on themselves puts on each as its own species. Paired each with each, a saddle point would be set against every species' lowest, a product's among them - no barrier - and more than ten pairs refused.
- **Stages are rows**, each headed by words on the page: the reaction, 3D for each species, conformers of each species, the pairs and the paths in each direction (both are wired; none is chosen), the xTB diagram, and DFT. Where the recipe differs from the protocol it follows, the words beside the heading say so, and no equivalence of numbers is claimed.
- **Starting values** are the chemist's to change: windows of 10 and 5 kcal/mol, at most 64 conformers, 8 images, three rounds of torsions held again (50, 100, 150: counted per entry), a window of 10 and at most 16 saddle points of each path. Each plugin's options are those its manifest has (ORCA 0.5.7, Gaussian 0.6.1, RDKit 0.1.24, as `PLUGIN_OPTIONS` records).
- **Not in them:** *Runs again* chains (the manual says how to add them), an IRC at the DFT level, and the share of the reaction through each path (*Populations* takes minima, and refuses a saddle point; Meno has no step for it yet). The template takes one reactant structure. The torsion rounds hold each end on an ID of its own (a *Tag* after *Re-bond*): every end of one product shares the product's, and every end of one start the start's.
- **A reaction path that does not converge is kept as far as it came.** A reaction path one of whose sides stops before its end is kept as far as it came, the step's line saying so, and its ends go on to be optimised and their bonding compared as every path's do: whether the path joins what it is to join, those decide.

### Ensemble energy (2026-10-30)

*Ensemble energy*, Meno's own, takes a group's members - a compound's
conformers - together (lib/nodes `ensemble`; WORKFLOWS-FOUNDATION.md,
case F, step 44, beside Rank's lowest):

  G = G_min - R T ln Σ g exp(-(G - G_min) / R T)

with g how much each member counts (*How much a conformer counts*, above):
its degeneracy (1 where it says none; one that says a degeneracy that is
no count - 0, below 0, not a number - sets its group aside, saying so),
times the rotational symmetry number its G has in it, over its own. R = 8.314462618 J/(mol K), and T the temperature its
members' values state.

- **Its options**: the value it takes (*Of*, a free energy: Frequencies'
  or one an Add wrote), the name it is written *As* ("G-ens"), and
  within what - *Each group*, *Each value of a property*, *All
  together*. Its card says it in a line ("G-ens = ensemble of G in each
  group").
- **One entry stands for each group**: its lowest, with the value written
  on it. The value is of the group, not of that geometry
  (`Property.ensemble`, how many it is over); its parts are each member's
  value as it was - an Add's own parts with it. It is worked out by the
  members' own level - their program, method and basis, which they share
  - and its treatment says it is an ensemble, of the members' treatment
  ("ensemble, -R T ln Σ g exp(-G/R T), of quasi-RRHO"). So two ensembles
  at one level, of any sizes, are ranked and summed together; two at
  different levels, or an ensemble and one geometry's G, are not. The
  others go out of *The rest*, each saying whose ensemble it is in.
- **An ensemble's value counts once.** Its members' forms are in it, so
  what stands for an ensemble is one, whatever its conformer's degeneracy
  and symmetry number, wherever its value is weighed again - and so is a
  sum with an ensemble's value in it, each part of a sum saying where it
  is one (`PropertyPart.ensemble`): an ensemble of ensembles is the
  ensemble of all their members (lib/nodes/base `symmetryHeld`).
- **No temperature is assumed**: members whose values state none, or
  differ in it, or were worked out differently in any other way, set
  their group aside whole, saying how. A member that is no result -
  failed, not converged - is never counted, and says so.

### Charts (2026-10-22)

**Chart** (PR 10, third part: `src/lib/chart.ts`) is Meno's own step: it
takes a table - or molecules, conformer sets or structures drawn, seen as
one - and gives a
chart, one column of numbers against another, in a set of its own to the
right of it. Its options name the columns, *Across* and *Up*; none named,
it takes the first two columns of numbers (molecules seen as a table:
each entry's number, then its energy; structures drawn: which structure
each is, `structure`, then the first value their records hold - a value
for each structure).
- **A chart of molecules plots no entry that is no result**: one that
  failed, by any kind, or whose marks did not read refuses it, each named,
  as an *Energy diagram*'s levels do (`notResults`, 2026-10-23).
- **Structures drawn** go into Chart too, seen as a table the way *Open as
  a table* shows them (structuresTable `structuresAsTable`, every structure
  a set holds, on the page and off it). A point stands on a structure's
  record as results. A row whose state is not *finished*, because it
  failed or was edited since its values were given, refuses the chart,
  each named ("structure 2 of 3 failed: no 3D"), with the Filter that
  takes it out ("state = finished") (`notFinishedRows`). A row set aside
  is a result still, with its state finished, and is charted. A cell that
  says a value was not worked out is no number: that row is left out,
  counted and named, as any row without a number is.
- A point for each row with a number in both; **a row without is counted
  and said**, by what it lacks ("4 points · 1 row left (1 with no
  measured)"), and each such row named, pointed at - its entry and what it
  is, or its row ("molecule:2#2 (frame 3 of 3)", "row 3"). A column named that is not there, or is no column of
  numbers, or a table with fewer than two such: the step says why, and
  makes nothing.
- Each axis is labelled with its column's name, unit, and what worked its
  numbers out where that is known, and the conditions they were worked out
  at - temperature, pressure, solvent - where stated ("energy (Eh) · xtb ·
  GFN2-xTB · 298.15 K · 1 atm · water"; lib/chart `howOf`, which a number's
  set says too). The ticks are 1, 2 or 5 times a power of ten, about five of
  them, from below the least value to above the greatest.
- A point pointed at says its row, what it is, and its two values; pressed, where it is
  of a molecule on the page, that molecule is chosen at its frame.
- A chart, an energy diagram, a table and a number are drawn whole at
  every zoom, their words with them, scaled with the page as everything on
  it is.
- Its set's count line says its points. It is kept in the workspace's
  file. A chart goes into no step.
- A point dragged reports where to in the axes' own units (`ChartBody`
  `onPointDrag`) - the place a step that works with it starts from. Nothing
  on the page takes it yet.
- Run again, it charts what comes in now, in the set it made before; it
  says it has changed when the table - its columns and rows - its options
  or what comes into it has. An earlier run's chart is kept with it, and
  shown again as it was (*Earlier runs*).
- Seen as a table, molecules are each read as they are - a conformer
  set's frames as its conformers, another molecule's frames each an entry
  of its own - so a set mixing the two goes into Chart, which a step that
  works on entries refuses (*A wire let go on an input that does not take
  it*; kinds `readsAsTable`).
- Each row says what it is, in a column of its own after its id (*what*,
  lib/table `WHAT_COLUMN`): "conformer 2 of 7", a conformer set's; "frame
  3 of 12", a frame of a molecule of several that is no conformer set - a
  scan's, a path's - each frame an entry, a compound, of its own, number 1;
  "molecule", one of a single geometry. A chart of number against energy
  draws a scan's frames beside the conformers, each saying which it is.

### Energy diagrams (2026-10-22)

**Energy diagram** (PR 10, fourth part: `src/lib/energyDiagram.ts`) is
Meno's own step with two inputs: *Levels*, molecules or conformer sets,
and *Connects*, a table, where wanted (an optional input). It gives a chart in a set
of its own. *Levels* reads what comes in as a table, each molecule as it
is, so it takes a set that mixes a saddle point's conformer set with
molecules of one geometry - which a step that works on entries refuses
(*A wire let go on an input that does not take it*) - and, wired in side
by side, a conformer set and molecules (*Several wires into one input*):
the minima and the saddle points come in so, not made one by a *Merge*,
which takes one kind.
- **A level** is the molecules of one name - a molecule's title, else its
  file's name without its extension ("R.out" is R), else its group - and
  stands at its lowest; a level of
  several (a saddle point's conformers) says, pointed at, of how many it is
  the lowest and which ("lowest of 7: #3"); pressed, that one is shown.
- **A level of several compounds** (2026-10-24) - a reactant and a
  nucleophile apart, products apart - stands at the sum of its compounds,
  each at its lowest conformer. A compound is the level's molecules of one
  constitution, charge and spin; its rows are its conformers. Every level
  must hold the same atoms, element by element, and the same charge, as a
  reaction's do; where they do not, there is no diagram, and what each
  holds is said ("Its levels do not hold the same atoms and charge: R has
  CH3Br; TS, P have CH4BrO−"), with what each level of several sums ("- R
  sums two compounds: C2H4O, C2H4O"; two of one formula told apart by
  their spin where it differs: "CH2 (singlet), CH2 (triplet)"). Its card's
  line says which compounds each level of several sums ("R sums CH3Br +
  HO−").
  - A compound's stereoisomers count as its conformers here - the
    constitution has no stereo - so the lowest of them is taken.
  - Another spin state is another compound, never a conformer: a singlet
    and a triplet of one molecule in one level are two.
  - A level holds a compound once: two of the same - one constitution,
    charge and spin - are taken as its conformers, at the lower, never
    summed (2 A is one A). A dimer is a compound of its own.
  - A level's molecules of one formula, charge and spin that differ in
    bonding are first read as molecules apart. Where the levels cannot then
    hold the same atoms and charge, and reading them as one compound drawn
    in several bondings makes every level hold the same - by one reading
    alone, each level reaching it one way - that reading is taken: the
    lowest of them stands for the compound, and the step's line says so
    ("TS: one compound in two bondings"; in a level that still sums, "R sums
    C2H4 + C4H6 (in two bondings)"). Saddle points found from either end of
    a path are the usual case, since a saddle point's bonds are drawn as one
    end has them. Where nothing balances, the step fails as before.
- **In the order the chemist means** (2026-10-24): its card lists the
  levels that come into *Levels*, one to a line, in the order they come -
  the set's own. The lines put in another order are the order drawn; "R =
  HCN" shows R as HCN. A level no line names comes after the rest, as it
  came, never left out; a line naming no level that comes in, or one
  listed already, is said beside it and counted - the name no level has
  said with its run too ("3 levels · relative to R · 1 left: Foo"); two
  levels shown by one name refuse it.
- **Relative to** the level its card's list picks - each by the name it is
  shown by - none picked the first; in kcal/mol, written to a tenth,
  signed. One naming no level that comes in, by either name, is said where
  its card would say *Ready* ("No level is called "Zed"") and refuses its
  run; while no level has come in - the steps before it not yet run -
  nothing is said, as there is nothing yet it could name. A table into
  *Connects* names levels by either name.
- **Which energy** is a list on its card of those its levels carry, each by
  its symbol and what worked it out and where ("ΔG · Gibbs free energy ·
  ORCA · r2SCAN-3c · 298.15 K"); the thermochemistry's corrections are no
  level's energy, and not in it. A line that says a quantity with a symbol
  says it by it ("TS has no G").
- **Which energy**: an option naming the quantity, as the entries carry it
  - their electronic energy ("energy"), or a free energy
  ("thermo.free-energy", ΔG) or enthalpy ("thermo.enthalpy", ΔH) a
  Frequencies step read - of a conformer set too, each conformer's its
  own (2026-10-24). The levels are seen as a table (*Molecules seen as a table*),
  where a column never holds values worked out differently: **every
  level's energy is that one quantity, by one method, at one set of
  conditions, or there is no diagram**, and the step says which levels
  have which ("Its levels' energy was not worked out one way: "energy ·
  GFN2-xTB" for R, P; "energy · B3LYP" for TS"), or which level has none.
- The axis names the quantity relative to the reference and its unit:
  "ΔG (kcal/mol)". What worked it out and where is said on the line under
  the diagram, after its levels, wrapped where it is long: "3 levels ·
  relative to HCN · ORCA · r2SCAN-3c · 298.15 K · 1 atm" (2026-10-24: kept
  off the axis, where a long one was cut).
- **Only results stand as levels**: where any entry under a level failed
  - not converged, refused, an error, of any kind - or its file's marks
  of that did not read, the step refuses and draws nothing, naming each
  ("Not every entry is a result to stand on: TS #2 not converged - take
  it out first"), as Energy window and Populations refuse one. The lowest
  of the rest is never taken: the one that failed may be the level's
  lowest (meno `notResults`).
- **Imaginary frequencies are said, not judged**: which level should be a
  saddle point the step cannot tell, so each level, pointed at, says those
  of the entry it stands at - "has 1 imaginary frequency, 300.0i cm⁻¹",
  "no imaginary frequency", or "frequencies not computed" (lib/
  energyDiagram `frequenciesSaid`, entries `imaginaryOf`).
- **The lines**: each row of the table into *Connects* - its
  columns *from* and *to*, naming levels - is one; with no table, each
  level is joined to the next, in the order they come. A row naming no
  other level is counted and said. A conformer of a level with no energy,
  where the level has others, is counted and said too.
- **Levels by** (a list of property names, one to a line; blank is the
  rule above): the first of these properties an entry carries names its
  level, else the rule above. A workflow's minima and saddle points are
  named so - *species*, then *path*, where minima carry the one and saddle
  points the other. A name no entry carries refuses the step, saying so.
- **Joined by** (property names, one to a line; blank is *Connects*, else
  each level to the next): each level is joined to the level each property's
  value names - by its name or its shown name - read from the level's lowest
  entry. **The first property names the level before it, the rest the levels
  after it** (*first end*, then *last end*): the card says so. Where a level's
  entries name different levels, the lowest's is taken and the line says so;
  a value naming no level, or its own, is counted and said as a row of
  *Connects* is. *Connects* wired and *Joined by* written together refuse
  the step ("Links from both Connects and Joined by: take one").
- **Columns from the lines**: wherever lines are given - *Connects* or
  *Joined by* - a level's column is its signed distance from the reference
  along them, +1 along a line and -1 against it, all shifted so that the
  leftmost is 0. A reaction keeps its direction: A, TS1, I, TS2, P relative
  to I are columns 0, 1, 2, 3, 4 - distance taken both ways would put A and
  P in one. Levels in one column share it, side by side, in the order they
  are listed. A level reached at two different distances (a cycle) stands at
  the nearest to the reference (at equal distance, the first line listed), and is said; a level no line reaches comes
  after the last column, and is said. With no lines given, one level to a
  column, as before.
- **Conformers**: *The lowest* (as before), or *Every one*: each other entry
  of a level is a thin line at its own value, in the same unit and relative
  to the same reference, under the level's bold bar at its lowest. Pointed at,
  a thin line says its number and value and its own imaginary frequencies
  (a saddle point's other conformers can differ in them); pressed, its entry
  is shown. An entry with no value of the energy is counted and said ("not
  drawn"); a level of several compounds draws its sum alone, said once. The
  thin lines fade in and out with the option.
- Its card says how many levels, relative to which; its set's count line
  says its levels. It is kept in the workspace's file, and has changed when
  either input, a level's name, or its options have. A diagram kept without
  columns, thin lines or a naming property reads as before.

## Questions

None left open in what is built (2026-10-08): the seven steps are built
(*As built*), and what the maintainer changes is folded in here first. The
rebuild's questions are all answered (WORKFLOWS-FOUNDATION.md, *Answered*).
