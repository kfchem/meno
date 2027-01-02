# Finishing the 2D editor

What "finished" means for the 2D structure editor, how it is meant to be
worked, and what is left to do, in the order it should be done. Agreed with
the maintainer on 2026-09-25; judge it, like everything else, against
[PURPOSE.md](PURPOSE.md).

## What finished means

Everything up to, and not including, linking a structure to the 3D views
(which is the workspace's first stage: [WORKSPACE.md](WORKSPACE.md)).
Within that, the feature set of a capable general-purpose structure editor,
and in particular:

- **Drawing style as settings**: bond length, line width, double-bond
  spacing, wedge shape, hash spacing, rounding at ends and joins, label font
  and size - adjustable, with ACS 1996 as the preset rather than the only
  option. How a structure is laid out - its sugars as chairs or flat, its
  groups written by name or drawn out - is no setting of the style: it is
  asked of one Clean-up at a time (*Clean up with options*, below). A style
  saved with a *Sugars* item opens without it, all else as it was.
- **SVG export**, drawn exactly as on the canvas.
- **Pasting into Word and PowerPoint** as an object.

## How it is worked

- **Hover, then act.** The atom or bond under the pointer is the subject of
  whatever comes next - a click, a drag, a wheel turn, a key. This is already
  how labels are typed.
  - What is under the pointer is lit from behind: the highlight sits under
    every bond and shape, so it never tints the drawing. A bond's highlight
    follows what the bond draws - it widens with a wedge to its broad end
    and takes in a double bond's second line, the same margin past the
    drawing all along (the drawing reports how far each bond reaches,
    `Layout.reach`).
  - What is lit is what a press takes, by one test: an atom where its ring
    lights it (`atomLitAt`, the hover's own), and a bond everywhere else on
    it, up to its ends' rings - a click, a double-click, a drag and a long
    press alike, with no place along a bond that lights it and takes no
    press (utils/press `bondTakesPress`).
  - The view moving under a pointer held still - a wheel's zoom, a glide,
    a fit - lights what comes under it, found as a move of no distance
    would find it (`lib/input/stillPointer`). Where the pointer is over
    the canvas is worked out from the screen, never from the event's
    offset, so that such a move finds the same place as the system's
    own at any screen scale: Chromium gives a move Meno makes its offset
    divided by the screen's pixel ratio, and at 150 % a wheel's zoom lit
    another bond (2026-11-02; `utils/pageEvents`). What the pointer has
    left goes dark by such a move too, and by a move of the hand, where an
    atom or a bond came or went elsewhere meanwhile, by Undo say; an atom a
    bond key drew on to stays lit.
- **Drawing is dragging bonds out of atoms**, and the editor is made for
  that way of drawing rather than for keys to learn: no keyboard shortcut
  builds a structure (agreed 2026-09-27); the bond keys only set a bond's
  kind (*Bond keys*, below; 2026-11-02).
  - A drag on an atom moves it; it snaps as it goes, never onto another atom
    (a snap stands clear of every atom, so no drag merges where it only
    meant to move; 2026-11-11, after dragging a tert-butyl's centre
    collapsed its carbons). Dropped with the pointer on another atom it
    becomes that atom - a ring closed, a chain joined - and the preview shows
    it there before the button comes up, one undo step. It does not become an
    atom it is bonded to or shares a neighbour with: that would lose a bond
    (or the atom itself), so there the drag only moves it (`utils/dropMerge`, `utils/dropOutcome`).
    Fusing two drawn rings by dragging atom onto atom therefore stops after
    the first pair - the second shares a neighbour with it; a ring fused on
    a bond is typed by its size (*A ring by its size*, below), not dragged.
  - A drag on a bond moves the bond, its two atoms going by the same
    amount, and snaps as an atom does, never onto another atom (*A bond
    dragged*, below).
  - A double-click on an atom draws one bond where there is room; a
    double-click that drags draws one bond where it is led. Near 120
    degrees from a bond already there it snaps to that, and an arc grows
    out of the atom to tell it from the 30-degree grid. (Agreed 2026-09-28,
    after trying it: a plain drag drawing a bond was hard to get used to.)
  - **A bond by one click** (users' wish, relayed by the maintainer on
    2026-11-02): a click on an atom with Option held (Alt on Windows and
    Linux) draws the one bond a double-click would, where there is room
    (`bondOut`, utils/geometry `newBondFrom`). Each click is its own step,
    never the first of a double-click, so clicking along a chain draws it a
    bond at a time; on a Mac a drag with Option held moves a copy of its
    structure (*Selecting*: Option is the copy key there), while on Windows
    and Linux, where Alt is not the copy key, a drag with Alt held still
    moves the atom as without it, the guides held off; a press with it held
    is never a long press: made slowly, it does not select the structure
    instead (the maintainer's ruling).
    While the key is held and the pointer is on an atom, a thin line in the
    highlight's colour, a small disc at each end, shows where the bond would
    go, easing in, and out as the key is let go (`ClickBondPreview2D`): the
    line a bond drawn out of an atom has (docs/LOOK.md, *Highlights*).
  - **A click selects, a click again edits** (the maintainer, 2026-12-16).
    A click on an atom selects it, alone, at once - whatever else was
    selected, a picture or an arrow too, let go: its shade spreads out
    from the atom in 160 ms (`SPREAD_MS`, eased). The second click of a
    double-click, within DOUBLE_CLICK_MS (half a second), takes it back -
    the selection as it was, every kind of it, the shade drawing back into
    the atom in 140 ms (`DRAW_BACK_MS`) - as it draws the bond
    (`clickSelectAtom`, `clickTakeBack`). An atom selected already is not
    spread again. A click on one atom of a larger selection selects it
    alone as the button comes up, and edits nothing. A click again on the
    atom that was the whole selection as it was pressed edits it: its ring
    pulses at once - narrower and brighter and back in 0.16 s, as a bond's
    band does at a click that changes it (`atomPulse`) - and its label
    opens once DOUBLE_CLICK_MS has passed since the press with no second
    press (`labelWaitMs`, utils/clickAgain): quiet, with a caret, a carbon
    drawn as a corner showing no C and its bonds where they are until a
    key is typed, a label's letters selected so the first key replaces
    them (*Labels typed in place*, below). A second press within that time
    lets the wait go and draws the bond, as on an atom not selected, the
    atom staying selected and no field coming at all; so does any other
    press, and any key but one that does nothing alone (Shift, Ctrl, Alt,
    ⌘), which then acts as it always does - 1 over the atom draws a bond
    out of it, a letter begins its label - for keys go to the field only
    once it is open. Held on the atom selected, the long press wins: the
    wait begins only at a release that was no long press. A click again
    on an atom of a Newman pair does nothing, as neither has a label of
    its own; while an arrow is drawn, a chain traced, a question on the
    page answered or ink drawn, those have the press. This reverses
    2026-10-18, when the label a click opened once the double-click time
    had passed was taken away because a click with no answer looked
    broken: now the first click answers at once with its shade, the click
    again at once with its pulse. The end of a drag is not a click, though
    the browser fires one wherever the button comes up: a bond let go on
    the atom it has just drawn does not go on to select that atom
    (utils/press). A label is also written by typing over the atom, or
    from its menu (*Labels typed in place*, below).
  - A pause in a drag (FREE_MS) lets a bond or a moved atom go exactly
    where the pointer is, off the grid. So does ⌘ held during a move (Alt
    on Windows and Linux), as long as it is held (*Guides*).
  - A bond led within reach of an atom closes onto it, and so does one led
    onto an atom however far away - a long bond closes a ring too; the
    preview shows it closed before the button comes up.
  - **A small ring fused on a ring's bond.** A bond led out of an atom of a
    ring toward the next corner of a three- or four-membered ring fused on
    one of its ring bonds, on the side away from that ring, goes to that
    corner exactly while the pointer's way is within 15 degrees of it
    (`CORNER_REACH`), unless 120 degrees to a bond is nearer still: the apex
    of the equilateral triangle on the bond, or the square's corner. From a
    corner so laid, the next bond goes on round the same small ring - the
    square's next corner, or back onto the ring's other atom. So an
    aziridine, an epoxide or a cyclopropane fused on a ring of six, seven or
    eight comes out regular and outside the ring from the plain drags,
    whatever the ring's size and however it is turned - on a bond off the
    30-degree grid as on one along it (utils/ringsByHand
    `smallRingCorners`). A bond two rings share already has no such corner,
    nor is there one inside a ring or crowding an atom beside it. The
    corners are found once for a stroke, never at each move of the pointer.
  - **A bond where there is room, out of an atom of a ring** - a
    double-click, a click with Option held - goes into the widest room the
    atom's rings leave, on its bisector, as Clean-up places a ring atom's
    group: never into a ring while there is room outside them. The H's at a
    ring fusion and the group on a fused three-ring's N each go straight
    out of the rings (utils/ringsByHand `roomOutsideRings`, from
    utils/geometry `newBondFrom`). Out of an atom in no ring, or one whose
    every room is a ring's, the bond goes where it went before.
  - **Straight on from an end atom drawn straight through**: once the new
    bond is there - a triple bond's end, an allene's middle (a double bond
    out of a double bond's end, the 2 key), an azide's N+, gold - it goes on
    along the atom's one bond, as Clean-up draws it, and at 120 degrees from
    any other's: C=C with a single bond, S=O with another double one, whose S
    keeps a lone pair. One rule (utils/ringBySize `throughEnd`), which a
    double-click, a click with Option held, a group typed, a conversation's
    rewrite and a group put on a chosen position (`straightOn`) all go by.
    With an atom standing there already, the bond steers clear of it.
  - **A ligand bound through a ring or chain of its atoms** (eta: Cp,
    benzene, allyl; the maintainer, 2026-10-17) is one bond: a line from
    the metal to the centre of the ring. A bond drawn from a metal that
    ends inside a ring, with no atom under the pointer, binds the ring
    that way - the preview goes to the ring's centre (`chem/eta`
    `etaRingAt`). From any other atom it draws a bond to a new atom there,
    as before (a bridge drawn across a ring). The bond is held as the
    CTfile holds it - to a star at the ring's centre, its endpoints the
    ring's atoms - and the star is no atom to the user: it is not hovered,
    picked or labelled, it stands at its ring's centre wherever the ring
    is moved, a box or lasso takes it with its whole ring and never alone,
    and it goes with its bond: the bond deleted, its metal deleted, an atom
    of its ring deleted or merged onto another (`etaHeld`). The line
    reaches the centre itself, where the CTfile's star stands, as the bond
    is to the system as a whole (IUPAC GR-1.7); it is not stopped short at
    the ring's edge or its circle. A label on a metal - Cp, allyl - stays a
    label, through Clean-up too, and written out it is this bond: on a
    transition metal every name of a ligand bound so, Cp* on any metal, and
    Cp on the metals of groups 1 and 2 too (CpLi, CpNa, Cp2Mg, Cp2Ca), a
    ligand of two C=C (cod, nbd) by one such bond to each. The one rule is
    `ligandByFace` (lib/chem/ligands), asked where a label is read on its
    bond (`readOnBonds`), so that *Expand abbreviation*, Clean-up with its
    labels drawn out, the page's identity, Copy as SMILES, the formula, a
    file and the 3D are one compound. The metal may be in a label itself,
    its first atom: Mn(CO)3, PdCl. An
    allyl on magnesium is the group, bound by one carbon; so is Cp on
    beryllium and on a metal of groups 13 to 15, which binds it either way
    (Cp2Sn by its rings, CpSnMe3 by one carbon): the name alone does not
    say, and the ring drawn bound by its middle does. On an atom that is
    no metal Cp* is the group too, bound by one carbon, the sp3 one, which
    bears its methyl: Cp*-SiMe3, Cp*-CH3 and Cp*-H are each one structure,
    as Cp-SiMe3 is, drawn with a bond or typed whole (Cp*SiMe3, Cp*H), and
    so is Cp* on an R or a star. On a sign for a metal (M, PdL2, Ln) it is
    bound by its ring, one structure with the metal's place a star in its
    SMILES. A formula of Cp* and tin or lead is not read. A page of version 0.1.37, which read them as two pieces,
    opens with such a label marked to be checked.
  - **An η3-allyl** (the maintainer, 2026-10-18; IUPAC 2008 GR-1.7.2 and
    GR-6) is drawn as its three carbons - a bent chain of two single
    bonds, its middle carbon away from the metal - with its delocalisation
    curve (curves show delocalisation, GR-6.3) just inside it on the
    metal's side: parallel to the chain and
    convex the same way, nowhere nearer its bonds than a double bond's
    spacing in the style - measured where it comes nearest, by the apex
    (within GR-6.1's band) - shorter than the chain as a double bond's inner
    line is (0.8 of the way along each bond), solid and as wide as a single
    bond (GR-6.2). The metal's one plain line points at the curve's middle
    and stops short of it, as a bond stops short of a label (the label
    margin); its star stands at the curve's middle (`chem/eta` `starPlace`, `lib/chem/allylArc`
    `allylCurve`). The chain's two bonds are drawn single whatever their
    orders - the curve is the delocalised system, the single bonds its frame
    (GR-6.4); the drawing keeps its bonds as drawn. The curve is the bond's
    own ink: in its colour and width, magnified with its structure, shaded
    with it as it is selected and banded with it as it is under the
    pointer, and drawn the same in SVG, PNG and EMF. Clean-up poses the
    allyl so: its middle carbon away from the metal, the line between its
    end carbons across the metal's, and as far out as gives the metal's line
    0.7 of the allyl's bond seen between the metal's label and the curve,
    measured as the style draws it, however the label is set (Pd's "d"
    reaches further right than its "P" left). A group on an end carbon stays
    on the side it was drawn on, syn or anti (lib/chem/perception/allylEnds,
    `chem/allylEnds` `allylEndsKept`): turned about the end carbon where the
    layout put it on the other, an anti group of more than one atom 30 degrees
    off the end's bond, clear of the metal. A group drawn on the line of that
    bond, or on a wavy bond wherever it is, has no side given, as a double
    bond's has none. Clean-up, a typed SMILES that states none and a file with
    no coordinates draw it at 120 degrees, where a syn one goes, on a wavy bond
    from the end carbon (`allylEndsWavy`; Brecher 2006, ST-4.4) - the one bond
    of an end with one group, its hydrogen drawn or not; both of an end with
    two unlike groups. A wavy bond says as much of the atom at its other end:
    where that is a stereocentre given, or an end of a double bond given, the
    group is drawn straight on instead. A wavy bond the chemist drew stays as
    it is. The notice of a typed SMILES counts the end: *1 allyl end not
    specified* - never as a double bond too, whichever of the allyl's two
    bonds is drawn double. A drawing made from 3D has the side its places
    show. *Copy as SMILES* has no mark for it, and says the end's atom is left
    out. Only the drawing: the file keeps the multi-centre bond
    (ENDPTS, ATTACH=ALL) as it is; a ring - Cp, an arene, a cyclopropenyl -
    keeps its line to its centre; nothing changes in 3D.
  - **An alkene bound through both its carbons** (eta2; 2026-10-17) may be
    drawn either way, and each stays as drawn: two bonds from the metal,
    one to each carbon - as a metallacyclopropane is drawn too, and never
    merged into one by Clean-up - or one line from the metal to the middle
    of the C=C, the same multi-centre bond with the two carbons as its
    endpoints and its star at the bond's middle. A bond drawn from a metal
    that ends on the middle half of a double or triple bond, on no atom,
    binds it so (`etaBondAt`); it is hovered, selected, deleted and undone
    as one bond, and goes when either carbon goes.
  - **Chains** (agreed 2026-10-03): Quick Add's *Chain* from empty space
    draws a chain, and so does *Chain from here* on an atom's right-click
    menu (shown where the atom can take another bond) - led by a drag, or,
    the press on the icon let go where it was (the menu's: at once), traced
    with the button up until a click ends it; Escape lets it go, and so
    does undo (Cmd/Ctrl+Z) while any gesture is under way - a chain, a
    shape, an arrow, a stroke of ink, a drag, a box, a handle's resize, a
    molecule in 3D turned or moved, a measurement's value set - undoing
    nothing more (the maintainer, 2026-10-14; `gestureUnderWay`,
    store/gesture). While a label or words on the page are typed, undo is
    the words' own, as in a text field, and never the document's under
    them (`wordsUnderWay`). A gesture lost - the window left, the pointer
    taken from it - is let go the same way, and its flags with it, so that
    no undo after it is taken for it (`letLostGesturesGo`). A press let go
    where the page never hears it - outside the window - ends as if let go
    where it was last seen held, as soon as its button is found up: the
    pointer back with no button down, or pressed again, its capture lost
    with no release, or the window left (`watchReleases`, store/gesture,
    heard on the window before all but whose a touch is and which button a
    press is: releasesFirst). A box selects what it held then; a drag of the view, or of what is selected,
    stays where it was taken, and the view never moves from where the
    pointer went out - it jumped there as the pointer came back, and
    followed it with no button down (the maintainer, 2026-12-10). The
    window left, a drag is let go by its own Escape first, as above: what
    was dragged goes back; a box or a lasso selects nothing, what was
    selected before kept, as Escape in the middle of it lets it go - the
    button's release after it selecting nothing, letting nothing go and
    moving no view (a box once had no Escape: Escape, then the release,
    still selected what it held, and so did the window left). Whatever is
    dragged by itself is let go the same way, by Escape or an undo made in
    the drag: back where it was - words over their arrow again - and no step
    left (*What a press does*, below). Three
    clicks on an atom are not a chain gesture, nor are they anywhere: a
    third click is a click like the first (the maintainer, 2026-10-16: it
    misfired - double-clicking OH again and again, or a click then a
    double-click, kept starting one). (Two clicks on empty space drew one
    until 2026-10-08, when the maintainer gave the double-click there to
    *Quick Add*, below; three did until 2026-10-10, when the maintainer
    moved the chain from empty space into Quick Add; three on an atom drew
    one until 2026-10-16.)
    - It runs on a honeycomb of the drawing's own lengths and angles laid
      out from its start (`utils/honeycomb`), turned so that a bond the
      atom already has is one of its own; across at 30 degrees from empty
      space. The honeycomb opens out from the start as the chain begins,
      fades with the distance from the chain's end, and folds back into
      the start when it is done (`ChainGuide2D`).
    - Led along it, it lays a bond down a step at a time; led back, it
      takes them back - led back a little beside the way it came too, as a
      hand leads it back, as far as the point it is led back to, with no
      ring for that.
    - Led round, along the honeycomb, to a point it went through - the way
      the pointer went enclosing room, not straight back - it closes the
      ring that way makes: round one hexagon, a six-membered ring; round
      two, a ten-membered one; round three, fourteen (`utils/chain`). Led
      on from there, the ring stays; led back past it, it goes. Led back
      over a bond of a ring it has closed, it goes along that bond again
      and the ring stays, so fused rings - naphthalene, phenanthrene - are
      traced in one stroke, ring after ring, over the bonds they share;
      led straight back round the whole of a ring it has just closed, the
      ring goes. Come round to a point it went through, the chain closes
      the ring there, not taken back to that point, wherever the hand
      winds round the ring's middle - though the way as a whole is not
      round, as when it went round another ring first, or on past the
      point and back. Onto an
      atom already there, it joins it where the ring that closes lies
      along the honeycomb, or where it closes none; elsewhere the point is
      an atom of the chain's own (`utils/stroke`).
    - **A chain draws the honeycomb's rings and no other** (the
      maintainer, 2026-10-07; what that means, 2026-10-08): a loop that
      comes round to no point of the chain draws no ring, and a ring of
      another size - a cyclopentane, say - is drawn by hand, bond by bond.
      Before, a loop back to the chain drew a ring as long as the loop (3
      to 12 members), off the honeycomb. A loop is measured as the hand
      meant it: the way is taken a quarter of a bond at a time, so a
      tremble does not lengthen it, and a way out and back that encloses
      only a sliver - less round than a triangle drawn by hand - goes round
      nothing.

  The whole stroke is one undo step. (PR #57; chains, agent/gestures)
- **The mouse alone should be enough**, and it should travel as little as
  possible: what is done to an atom is done where the atom is, not from a
  toolbar across the window. Keys are shortcuts, never the only way.
- **Labels**: hydrogens go on the side away from the bonds, and on the right
  when the bonds are within 10 degrees of vertical (#24).
- **A label's side, set by hand** (the maintainer, 2026-12-02): the atom's
  menu has *Label side* - *Automatic*, *Left*, *Right*, and, for an
  element's label with hydrogens to place and for an atom written with the
  group it carries, *Above* and *Below*. *Left* writes
  HO, MeO, Ph3P (a group read outward unit by unit, as at a left end);
  *Right* writes OH, OMe, PPh3; *Above* and *Below* put the H on a line of
  their own over or under the symbol, and so the group of NMOM, NBoc or NMe:
  the N on its atom, the MOM over or under it, as the drawing sets one by
  itself where the row would lie on a bond (lib/chem/layout2d `overOrUnder`,
  the one rule of both). Such a label is one that begins with its atom's
  symbol and goes on, on two bonds or more; one on a single bond (OMe, CO2Et,
  the NMe of a C=N), a name of its own (Boc), one written to its atom (Ph3P)
  and a piece of a chain, whose last atom has a bond too (OCH2O), have the
  row alone, by hand as by themselves. *Automatic* is the rules above and in
  *Placements*. A side is offered, and drawn, only where no bond of the atom
  leaves within 45 degrees of its way, so that the H or the group never sits
  on a bond nor a bond comes out of them (lib/chem/layout2d
  `labelSidesFree`, one rule for the menu, the store and the drawing).
  A set side is kept only while it can be drawn: an edit after which it
  cannot - its label retyped to one that cannot take it, its H gone, a bond
  now on that side, Clean-up's new drawing among them - lets it go in that
  edit's own undo step (a drag's at its drop; while it goes on, the drawing
  draws such a side as the bonds give it), and the menu always names the
  side drawn. The side set is saved with the atom (`labelSide`) and kept
  through moves, typing a new label that can take it, Clean-up where its
  drawing leaves the side free (Clean-up places the label's H and name, and
  measures its ink, on that side), a Haworth ring's labels (which read only
  those not set) and copy and paste; it is the chemist's, over the way a
  Haworth ring's label is put to read (`reads`, Meno's own). It is offered
  on one atom, or on each atom picked with it that can take it, never on
  the menu of whole structures; not for a label with nothing to place (Cl,
  a lone letter, an Rgroup, an atom list). One undo step. The side belongs
  to the structure, not to the page: turned (its handle) or turned over
  (left to right, top to bottom), each set side is carried through the same
  turn and stored as the nearest of the sides its label takes that its
  bonds, turned with it, leave free - an OH set *Right* turned over left to
  right is HO (*Left*), turned a quarter clockwise its H is below; a turn
  under 45 degrees leaves it, and where two are as near (exactly 45
  degrees, an OMe a quarter turned) it keeps the side it had. In
  the same undo step as the turn.

### Pointer and keys, in 2D and 3D

Agreed with the maintainer on 2026-09-27. Meno runs on Windows and macOS,
is worked with a mouse first but must be just as usable from a trackpad, and
will show the 2D drawing and the 3D structure in one canvas - so the same
hands do the same things in both, and modifier keys follow each system's
own conventions: where Windows uses Ctrl, macOS uses ⌘ (on a Mac, a
Ctrl-click is a right-click).

**Moving the view.** A left drag, the gesture used most, is the view's own
main movement; everything else moves or zooms the same way in both.

| | Mouse | Trackpad | 2D | 3D |
|---|---|---|---|---|
| Left drag from empty space | left drag | press and drag | move | move (on a molecule in 3D, turns it) |
| Right or middle drag, anywhere | right or middle drag | two-finger press and drag | move (a right drag from an atom, its charge or a bond draws an electron-pushing arrow) | move |
| Scroll | the wheel zooms | two fingers move | as the device | as the device |
| Zoom | the wheel | pinch | zoom | zoom |

A mouse wheel and two fingers arrive as the same event, so they are told
apart by the first event of each run - fingers move sideways, in fractions
and in small first steps (`lib/input/wheel.ts`); a pinch comes as a WebKit
gesture or, in Chromium, with Ctrl held. Measured on the maintainer's Mac,
a trackpad's first step is 1 or 2 px however fast the stroke, and a
smoothly scrolling mouse's notch (an MX Master 3S) is 13 px, so 8 px tells
them apart; a notch zooms at least as far as a plain wheel's 40 px line.
Each notch zooms by the same ratio - 17 % for a 100 px notch - whether the
view was still before it or already moving, at any frame rate: what is left
to zoom is gone over a share a frame (`zoomTaken`), all of it in the end.
The wheel over what is laid on the canvas - a molecule's frames chip, its
note - zooms as over the canvas. The wheel turned upwards zooms in, as maps
do, or out where Settings, *General*, says so (the maintainer,
2026-10-08); a pinch zooms as the fingers go, whichever is chosen.
A pinch let go while still zooming goes on zooming, as a drag let go goes on
moving, and slows to a stop: as fast as it went over its last 64 ms, unless
held still for 80 ms first (`lib/input/glide.ts`). Chromium's pinch, as the
wheel with Ctrl, is taken to end once no step has come for 80 ms.

**Touch and pinch.** On a touch screen one finger does what the left
button does: from empty space it moves the view. A second finger makes a
pinch of it where it comes down within 200 ms of the first, or before the
first has gone a bond's length on the screen, or while the first moves the
view - whatever the first came down on: what the first began is taken
back as if it had never been, no bond, no move, no selection, nothing to
redo (`notePress`, `takeBackPress`). The view then zooms as far as the two
spread or close, about the point between them, and moves as that point
moves, so what is under the fingers stays under them (`lib/input/pinch.ts`);
let go while still zooming, it glides as a trackpad's pinch does. A second
finger later than that, the first drawing or moving, is no press at all. A
pen writes as before.

All this is for a touch begun on the page - on the canvas, or on what is
laid on it (a chip, a step's card) - and the second finger is the page's
wherever it lands. Whose a touch is, is decided once, as its first finger
comes down, and holds until the last is lifted (`pageTouches`). A touch
begun anywhere else - in the column, in Settings, a dialog, a menu, a field
typed into, even on the page - is not the page's: the page hears none of
its fingers, not even one put down on the page while it lasts, so two
fingers on a PDF in the column pinch the column, and never the page beside
it. With one finger in the column and another put down on the page, the
column scrolls under its own and nothing on the page moves. This is
decided by one listener on the window (`ownTouches`), put on before any
other listener there: by `touchesFirst.ts`, the module main.tsx imports
first, which imports only `pageTouches`, which imports nothing - modules
are run in the order they are imported, so no other module's code has run
yet (`touchesFirst.test.ts` keeps that order). A finger of a touch not the
page's that comes down on the page is kept from every listener after it -
its down, its moves and its lift or cancel alike - so nothing on the page
hears one of them without the others. (Its pointerover, pointerleave and
the like are not kept.) What is the page is marked on the canvas's box and
on the layer the page's HTML is laid in (`PAGE_TOUCH`). A first finger (no
other on the screen) always begins a new touch, and so does the next
finger once the window has been left or hidden - a lift may go unheard
then - so a finger whose lift never came decides nothing; a finger let go
of that way is still kept from the page, or still the page's, till its own
lift.

On Windows Alt pressed and let go on its own does nothing. Windows would
take it as the keyboard's way into the window's menu, which Meno's window
does not show, and the next key would go to that menu and the page answer
nothing until Esc; so the window does not pass that command on
(`src-tauri/src/keymenu.rs`; F10 sends the same). Alt+Space still opens the
window's menu, and Alt+F4 still closes it.

On Windows a pinch - two fingers on a precision touchpad, as on a
Surface's, or on its touch screen - is the user's only where WebView2's
`IsPinchZoomEnabled` lets it be, and Meno's webview is made with it off
together with its zoom by Ctrl and the wheel or the keys (Tauri's
`zoomHotkeysEnabled`). A setting takes effect from the next navigation, so
on Windows Meno makes its main window itself (`"create": false` in
tauri.conf.json) at about:blank, hidden, turns the pinch on, and only then
loads the page - once (`src-tauri/src/pinch.rs`). Ctrl with the wheel or
the keys still zooms nothing of the WebView's own. The page takes every pinch for itself: a
touchpad's comes as the wheel with Ctrl held, which the canvas follows as
on a Mac and whose default the page prevents everywhere (`main.tsx`), so
that it zooms the page nowhere; a touch screen's finds no pinch allowed
but the canvas's and the reading column's (`touch-action: none` on the
canvas, and on what is read in the column, which follows the fingers
itself - docs/PDF.md, *In the column*; `pan-x pan-y` on the page,
`App.css`), and a list still scrolls under a finger.
A drawing is laid out again as the view zooms only once the zoom has
moved a hundredth from the one it was laid out at: the last of a wheel's
zoom, in steps too small to see for most of a second, lays nothing out
again (`utils/largeZoom.ts`). A very large drawing - more than 20 000
atoms - is laid out once the view has stayed within a hundredth of one
zoom for 150 ms, not at every step (the maintainer, 2026-10-13, chosen
from a trial of two ways, #295): meanwhile its lines and their round caps
are kept as wide on the screen as a layout at the zoom would have them,
on the graphics card, and its wedges, the mitres where lines meet and its
labels scale with the view.
A step within a thousandth of a pixel of whole counts as whole: with
Windows' display scaling at 175 %, ten notches at once came as
999.99993 px, and read as fingers they moved the view a thousand
pixels, off the drawing.
(PR #55. In the workspace the page never tilts: each molecule in 3D turns by
itself, under a left drag on it - [WORKSPACE.md](WORKSPACE.md).)

A drag that moves the view and is let go while still moving glides on,
as fast as it was going over its last moments and slowing to a stop; one
held still before it is let go stays where it was put. (It used to glide on
by its last move whatever came after - a drag held still went on drifting
when it was let go.)

**A click keeps each view's own meaning**: in 2D a click selects, and a
click again edits (the maintainer, 2026-12-16). A click on an atom selects
it (above); a click on a bond selects it alone - no atoms, whatever else
was selected let go - and changes nothing, and a click again on the bond
that was the whole selection as it was pressed turns its kind as the key 1
does - a double or triple bond made single; a single bond round its wedge,
its hashed wedge and plain with its other end narrow - once no second click
has come (`clickSelectBond`; BondsPick2D `aloneAtPress`). Each click after
that turns it again, one undo step each; the key 1 over a bond is still the
one-step way, selected or not. A click on a bond in a larger selection
selects it alone and turns nothing. Its band pulses at a press that changes
it, and at no other. (The click turned the bond whether it was selected or
not from 2026-11-17, giving back the click of 2026-09-27; from 2026-11-14 to
2026-11-17 a click selected the bond and changed nothing.) A press on a bond
let go off it before a drag has begun - a quick flick, a short lead off it,
the second press of a double-click led off it - is no click, selects and
turns nothing, and holds nothing: the view moves under the next drag at
once, and undo is the document's again (`letGoOfHold`, BondsPick2D; such a
press used to keep the view held, and every undo after it was taken for a
gesture still under way). A
bond is also selected by Cmd or Ctrl and a click, which adds it or takes it
out, by a right-click, which selects what it is on as it opens its menu,
by the box and by the lasso; Shift and a click are as before. A bond
chosen by itself - by a click, by Cmd or Ctrl and a click, or by a right-click - is
selected alone, without its two atoms, and shaded alone - its band as
any bond's, ending round at its atoms (LOOK.md) - (the maintainer,
2026-12-11; until then its atoms were selected with it): atoms and bonds
are both selected only where both were chosen - by the box, the lasso,
Shift and a click, select all, or Cmd or Ctrl and a click on each. What is
done to a bond in space is done to its two atoms: dragged, turned, turned
over, copied, dragged as a copy or cleaned up, a bond selected takes them
with it and a drag from one of them moves the selection; a letter typed
does not go to them (*Labels typed in place*); a bond not selected, dragged, moves
by itself, its two atoms with it (*A bond dragged*). Every H
drawn at a stereocentre goes where the centre goes, selected or not: with
it dragged, turned, turned over, copied - *Copy as* SMILES or a file too -
dragged as a copy, cut or deleted, by a person or by a conversation; and it
is not selected by it (`withTheirHydrogens`, utils/selection). It is so
whatever its bond - a wedge, hashes, a wavy, a bold, a hashed or a plain
one - and on whichever side of the other bonds: the centre is read by all
of them, and without a plain H opposite a wedge it would state the other
configuration. A deuterium, a tritium, an H with a map number and a charged
one are such a centre's too. A stereocentre is an atom that states a
configuration on the page as it stands - its kept one, else as it is read -
one a wavy bond leaves unknown, and one whose marks are drawn but cannot be
read (configuration/centres). At any other atom a plain H on a wedge, on
hashes, on a wavy bond or on a bold or hashed line goes along, so that the
two of a CH2 drawn so are not left loose; an H on a plain bond, a
deuterium, a charged H and one with a map number there are atoms of their
own, and stay as they were picked, as does an H on a metal that is no
stereocentre and an H of H2. An H with two bonds, between two atoms, never
goes along (a hydrogen bond is not counted), and an H picked alone is taken
alone. One atom dragged by itself moves in its structure, its H left where
it is, as its other neighbours are - but at a double bond (below). What the part taken states where a
bond of a centre is cut is read from what is left of it: a centre of four
groups copied without one of them has three, and may state a configuration
of its own with an H in that group's place. Known answers:
hydrogensTaken.test.ts. Every H drawn at an end of a double bond drawn cis
or trans goes along the same way, an imine's N-H among them, and where an
end of the double bond is dragged - alone, as a bond, among what is
selected, by the arrow keys or in a conversation - its H's are laid out
from where the double bond and the end's other group now are
(`withDoubleHydrogens`, configuration/doubleHydrogens): in the wide angle
the two leave, as far across it as the H was, so that a person who gives a
carbon a new place has E stay E, and a carbon led across its other group's
line reads as it would with no H drawn. So is a plain H at an end of an
allene whose axis a wedge says, wherever that end or the atom beside it is
dragged: across from the end's other group. At an end with H's alone the H is
what says it, and it keeps to the side that keeps E or Z. All of it is the
drag's one undo step, and the H is shown there while the drag lasts. An H
dragged itself goes where it is put, and one at a double bond that says
neither (in a small ring, ending in CH2, drawn either) is as at any other
atom. Known answers: doubleHydrogens.test.ts. Delete, the menu's Delete and Cut
take the bond alone - a bare carbon end left with no bond goes with it, as
a carbon on its own is nothing drawn (`deleteParts`); one that says
anything of its own, a charge, a mass number, its H's written out, stays,
but not for a colour, a highlight, a number shown or a map number, which a
whole structure is given at once (deletedCarbons.test.ts) - Cut copying the bond
with its two atoms, as a bond is nothing without them. A colour goes to
the bond alone (`atomsTaken`, utils/selection). A double-click on a bond
makes it double, its second line on the side Meno chooses for it
(docs/LAYOUT-2D.md, *A double bond's second line*), and, on a double bond,
moves its second line one step round - its own side, the middle, the other
side, and its own side again; one Meno draws centred, a C=O, goes the
middle, the left, the right - so three bring it back where it was, each one
undo step (`doubleClickPatch`) - its first click
turning nothing, and, on a bond not selected, the selection its first click
made taken back, the selection as it was (`clickTakeBackBond`); on the bond
selected alone, a slower one, its second click within a double-click's time
of the first but after the first had turned the bond, takes that turn back
and makes the bond double from what it was, as one step. A click is never
lost: one still waiting is turned at once as the next press lands anywhere
but on its bond, or as a drag begins (`turnTakenBack`, `flushesClick`, the
maintainer, 2026-11-17). A bond's kind is otherwise set by
the bond keys (*Bond keys*, below) and by its right-click menu, which
chooses its kind outright (2026-10-14), for every bond selected at once, as
one step. A bond made double from another kind - by a key, a double-click,
the menu, a double bond drawn or Quick Add - is drawn on the side Meno
chooses, never on one picked while it was double before. A side the chemist
picked stays theirs: Clean-up keeps it beside the groups it was beside,
turning it to the bond's other side where the new drawing has turned the
bond over, and so does *Turn over* (`chem/pickedSides.ts`); a side Meno chooses is chosen
again, by the same rule, for the new drawing. In the menu's row of kinds, the icon of the kind the bond already
has is drawn as the bond lies - a wedge narrow at the end it is narrow at,
its left or upper atom at the icon's left; a double bond's second line on
its side, shorter - and pressed again goes one step on in that kind's
round: a wedge or hashed wedge narrow at its other end, a double bond's
second line on its next side (`bondKindStepPatch`, `bondLie`). A single or
a triple pressed again changes nothing. With several bonds selected, each
of that kind steps on about itself, and the others are set to it, one
step. In 3D a
click on an atom or a bond selects it, after those clicked before in that
molecule, for a measurement; a click elsewhere on the molecule leaves the
selection as it is (a long press selects it whole). A right-click, or a press with two fingers,
opens the menu for what is under the pointer; it waits for the button to
come up, so a right drag is a move, not a menu - and so does a Ctrl-click
on a Mac, wherever on the page it lands: it is a right press there (*What a
press does*, below).

**What a press does**, on every kind of thing alike. A Mac's Ctrl-press is
its right-click, on everything on the page and on the page itself: it
chooses what the right button chooses, opens the same menu as the button
comes up, and dragged moves the view, or draws an electron-pushing arrow, as
a right drag does. The web view gives it as a press of the main button with
Ctrl held, and at its end a click, which a right press never has. So it is
told as the right button's before anything on the page hears it, by one
listener on the window (`utils/ctrlPress`, put on by `ctrlPressFirst.ts`,
the module main.tsx imports second): each event of the press says the right
button and no Ctrl, from its going down to its coming up, though Ctrl is let
go of first, and its click is heard by nothing - as a click on nothing it
would let go of what the menu had just chosen. No kind of thing needs a rule
of its own for it. A press in the menu, in a field typed into or in the
column is let be. On Windows and Linux Ctrl and a press is the main
button's, and adds to the selection. A drag is one undo step, however
long the hand rests in it. Escape in it, or an undo, puts the page back as
it was as the button went down, leaves no step, and the pointer moves
nothing more until it is pressed again. And a press that changed nothing - a
click, a drag brought back to where it began - leaves no step. One rule
keeps this for all, whatever a kind does in its drag: it notes the page as a
press comes down on it, and looks again as Escape is pressed and as the
button comes up (`store/pressStep`, whose tests are a table of the kinds); a
step not the drag's - a calculation's result come in meanwhile - it leaves.
An edit of a drag's that puts a thing where it lies already, to the last
digit but the rounding of working its place out anew (an atom snapped back
into its regular ring), is no edit at all (`utils/samePage`): nothing is
unsaved, and what there was to redo is still there.
What turns or is led without a step - a molecule in 3D turned, a slide's
number carried - goes back by its own Escape. In a talk Escape is the
talk's. What a drag is stays each kind's own:

| Pressed on | A drag | Held still first, then dragged |
|---|---|---|
| An atom | draws a bond from it | moves its structure |
| A bond | moves it, its two atoms with it | moves its structure |
| An arrow, a "+", words, a PDF's icon | moves it | moves it |
| An arrow's head or tail, its middle; a corner of a shape or slide; a cycle's handle | gives it that shape or size | the same |
| A picture, a PDF, a text, a slide's edge, a shape, writing, a cycle | moves the view; selected, moves it | moves it |
| A molecule in 3D | turns it; selected, moves it | moves it |
| A set's tab, a step's card, a conversation's head | moves it, a set's members with it | the same |
| A side of a set or a conversation | sizes it | the same |

Of several selected, a drag on one moves them all; with the copy key it moves
a copy, and a press held still with that key down is no long press, so that
it is one drag and not two.

**Menus on the page** (the maintainer). Quick Add, and the menu a right-click
opens - a part's, a step's card's, a frames chip's - stand where they were
asked for: the menu's top left corner 14 px up and to the right of the point,
whatever its size, and kept at that point on the page as the view moves. Where
any of it would lie past the canvas - the column's width counted - the view
eases along by just what it lies past and 16 px more, never zooming: a menu is
a screen's size, not the page's. A panel opened in Quick Add, or a row in a
menu, that makes it larger asks again. A menu taller than the canvas has its
top brought in and scrolls inside, by a thin rail at its right
(`controls/ScrollRail`) that takes no width from its rows. One asked for in
the column - a PDF's, read there - stands over the column by the pointer, whole
in the window, and nothing of the page moves for it (`standsOverColumn`). Once it has shut - by Escape, a click
outside or a row chosen - the view eases back to where it was before it
moved, so what the chemist was working on is where they had put it. A row
that opens a panel, a card or another menu where the menu was holds the view
on, and it goes back once the last of them has shut - where a row has opened a
panel beside the canvas or the column, to where it was as that is in the room
they leave (docs/PDF.md, step 2); a menu opened elsewhere
while one is open asks for its own room, and the view still goes back to
where it was before the first. Where the chemist has moved the view
themselves meanwhile - a pan, a zoom, a fit - or a row has moved it on
purpose, the view is theirs and stays; a press alone - a click outside, a
right-click elsewhere - moves nothing, and the view still goes back. The pan needed is one pure rule
(`panFor`, `menuAt.ts`), and what is given back another (`menuRoom.ts`; the
hook that anchors a menu and asks for it, `useMenuAt.ts`). The menu of
words and labels being written (TextEditor/TextMenuHost) stands on the page
by the same hook; that of a text in the column, which is no part of the page,
stands in the window, as far up and to the left as all of it takes, a row
opened in it too.

**Bond keys** (users' wish, relayed by the maintainer on 2026-11-02; pressed
again they go on round, 2026-11-04). With the pointer on a bond, 1, 2
and 3 set its kind, and a key pressed again goes on round:
- **The style's label weight.** A style sets its labels, and the words on the
  page in no typeface of their own, in a weight by its number, as CSS has
  them (100 to 1000; 400, regular, in every preset but Slides, which has 500,
  Medium). Its settings list the weights the typeface has, by name: of IBM
  Plex Sans four, of a typeface of the computer's its upright faces as wide
  as its regular one (`src-tauri/src/fonts.rs` `font_weights`), and of one
  with a single weight *Regular* and *Bold (thickened)*. A weight the
  typeface has not is drawn in the nearest as CSS Fonts 4 finds it, and the
  number is kept, so that it is there again with a typeface that has it. A
  label set bold is drawn in the bold weight, where there is one and it is
  heavier than the style's, or else in the heaviest there is; where the
  style's own is the heaviest, a label can be set *Regular*. One place says
  all this: `lib/chem/labelFonts.ts` `weightSet`. A program that knows a
  typeface by its family and a bold alone is told of a weight between by that
  face's own family, "IBM Plex Sans Medm".
- **Label weight.** A label can be bold, for emphasis: *Label weight*, one
  row of the menu of an atom with a label, of several, of a ring with a
  label, of a part and of whole structures, eases open to the weight
  the style sets labels in (*Regular*, in Slides *Medium*) and *Bold* -
  *Bold (thickened)* where the typeface has one weight alone and its bold is
  made up, *Mixed* where the labels chosen differ. An atom drawn without a
  label has no such row. One undo step; saved with the atom (`Atom.weight`,
  `"bold"` or `"regular"`; none where it is as the style sets labels,
  `DrawingStyle.labelWeight`),
  and anything else found there is left out as a file is opened or a
  drawing pasted. It is kept through moves, turning, copy and paste, a
  label typed over it, a label drawn out as its group or a group written as
  one, and Clean-up, which draws the structure where it would without it.
  - **Bold whole**: the element or the name, its H's, their count, the
    isotope's number, its charge, and what is typed over it as it is typed.
    The letters stay where they were, and the bonds stop short of them by
    as much more as the bold letters stand out (lib/chem/layout2d
    `BOLD_GROWS`). What is copied and exported is as the page shows it, a
    copied label text still.
  - **A look, never chemistry**: no molfile, SMILES or name has it, and no
    reading of a structure looks at it.

  **Ctrl/Cmd+B** sets the words of what is selected bold: the labels of its
  atoms, and the texts selected with them - an arrow's words, a text, a table
  whole. Where any is not bold all become so; where all are, all become
  regular again. One undo step, the selection kept. What shows no word (a
  bond alone, a corner, a molecule in 3D) is left as it is, and the key is
  then not used, so that a page Meno is an element of keeps its own. While a
  label is typed the key sets that label; in a text being written, the letters
  selected, as before. On a page only looked at and in a slide show it sets
  nothing (`utils/boldKey.ts`). The menu's *Bold* names the key.
- **1** makes a double or triple bond single; on a single bond it goes round
  - wedge, hashed wedge, plain with the other end narrow (`singleRoundPatch`;
  a click again on a bond selected alone goes this round too).
- **2** makes a bond double, on the side Meno chooses; on a double bond it
  moves the second line to the next side as a double-click does - its own
  side, the middle, the other side, and its own again, three presses round,
  each one undo step (`doubleClickPatch`, shared with the double-click).
- **3** makes it triple - a quadruple bond too, as 1 and 2 make it single and
  double. No key makes a bond quadruple: its menu does.

A key changes the one bond under the pointer and no other, selected or not,
whatever is selected (the maintainer, 2026-11-14): the bond keys follow the
pointer, the bond's menu follows the selection and says its scope. One bond,
one step; a key that would change nothing is no step (`bondKey`,
utils/bondKinds `bondKeyPatch`). Each kind's key is shown beside it in a
bond's menu only where the menu acts on that one bond: where it acts on
several selected, the key would change one and the row changes all. The key the
hand pressed is read (`code`, the top row or the keypad), so a keyboard
whose digits take Shift and an input method that is on set it all the same.
None is taken with Ctrl, ⌘ or Alt held (⌘1 fits the view), held down and
coming again, while a button is held (a drag going on), or while a label or
any field is typed in. **Over an atom** (on no bond) a key goes on a chain
(2026-11-11): one bond of that order - single, double, triple - out of the
atom where there is room, to a new carbon, as a click with Option held draws
one (`bondOut`), one undo step; the new atom is the one the next key goes
on from, so that 1 1 1 draws three bonds of a chain with the pointer where
it was (a move of the pointer takes the atom under it again). Digits never
begin a label. A bond's menu says each beside *Single bond*,
*Double bond* and *Triple bond*. They are the only keys that change a structure,
and no more are added (the maintainer: the digit keys are 1, 2 and 3
alone). A ring is no key and no template: its size is typed, as a
number, in Quick Add's field (*A ring by its size*, below), as any other
group is (*A group typed in the field*, below).

**A menu's first row is icons** (the maintainer, 2026-10-10: the menus had
grown busy, and a row of icons for what is done most - as Windows has -
was asked for). What is done most to the thing right-clicked comes first,
each an icon at Quick Add's size, named as the pointer rests on it (with
its key, if it has one), and Delete at the row's right end, always; the
rest is listed under them, a row each as before (`PartMenu`, `menuIcons`).
The selection's icons - *Cut* and *Copy*, and on empty space the rest of
its own - follow the thing's on the same line, a small gap between the
two, Delete at the right end: the menu is made as wide as that one line
needs - never narrower than its least, 240 px - up to the line of the
fullest menu, ten icons (an atom's eight with its arrows in a selection of
several kinds, and cut and copy: 392 px). Only past that do the selection's stand on a line of their own
under the thing's, Delete staying at the right end of the line of the icons
it came with (the maintainer: the icons had stood on two lines where one
would hold them; `menuIconLines`). A menu so widened still opens inside the
canvas: the view eases along for it as for any menu (*Menus on the page*).
An icon's name - of a menu's rows, the menu on empty space and Quick
Add's - is shown in Meno's own look, as the page's tip is: under the icon,
or over it where there is no room under it, once the pointer has rested on
it 0.45 s, so that passing over a row shows none; gone as the pointer
leaves, presses, a key is pressed, the view scrolls or the icon goes
(`IconTips`, by the workspace in front alone; a row's keys are said to a
screen reader too; 2026-11-14: the system's own tooltip had been asked for,
which looks like no other part of Meno and was not shown in every view).

| Right-clicked | Icons | Listed |
|---|---|---|
| An atom | charge one up, one down, clean up the part selected (2 or more atoms of one structure), an electron-pushing arrow from it, a fishhook from it, an arrow between atoms from it, colour; Delete | edit label, label side (one row: automatic, left, right, and above and below where the label has hydrogens, or is an atom on two bonds or more with the group it carries, NMOM; where the label has something to place), label weight - regular or bold (one row; a label), chain from here (where it can take a bond), unpaired electron (or none), expand an abbreviation, as typed (where it was read as something else), R/S shown or hidden (a stereocentre), brackets around this (an atom that is a structure by itself), and last, greyed, how the donors of a centre of five or six stand as drawn (*How the donors of a centre of five or six stand*, below) |
| A bond | its kind - single, double, triple, wedge, hashed wedge - and "more" (a second row, eased in, its icons as large as the first row's: quadruple, wavy, bold, bold dashed, dashed, dative; shown at once where the bond is one of those), colour; Delete | an electron-pushing arrow from it, a fishhook from it, an arrow between atoms from it, crossing - in front, behind or no gap (one row; two bonds crossing), E/Z shown or hidden, a chair fused on it (a chair's bond) |
| Whole structures selected, on one of them or the page beside them (*What a right-click gives*, below) | paste (on the page), clean up, 3D, colour, cut, copy; Delete | clean up with options (where an option can change something), add text (one structure), magnification, label weight (each one row; the weight where there is a label), R/S, show or hide properties, read as Fischer projection, flip chair or draw flat, make one structure, separate, atom maps, the figure it was read from, lay out as a grid or stack again (each where it applies; those about one structure only on one); then copy as SMILES, export, render, line up (one row; two or more things), turn over left to right and top to bottom, slide around this (these), add a step (one row; on a slide), print frame around this (these), box around this (these), brackets around this (these), use as input, save as abbreviation, save as template |
| Atoms and bonds selected, part of a structure, and one of them right-clicked (or inside a ring they hold whole) | charge one up, one down (its atoms), the bonds' kind and "more", clean up this part, colour; Delete | unpaired electron (or none), magnification, brackets around these, label weight (each one row; the weight where there is a label); draw as chair, flip chair, draw flat - on the rings they hold whole |
| An electron-pushing arrow | full head, fishhook (the one it has marked), colour; Delete | from: the charge or a lone pair (one row; from an atom with a negative charge and a lone pair), lone pair (where it leaves a lone pair: only an atom that has one, never an ammonium's N, a borohydride's B or a metal), bend as Meno does (where it was bent by hand) |
| An arrow between atoms | colour; Delete | heads - at both ends, at the first end, at the second end or none; head - open or filled (each one row); dashed; lay as Meno does (where it was bent by hand) |
| An orbital (*Orbital lobes*, below) - with others selected with it, all of them | swap phases (one with two), colour; Delete | orbital - s, p, sp, sp² or sp³; on a bond, σ or π; size - small, regular or large (each one row); lay as Meno does (on an atom, where it was turned by hand) |
| The page beside a selection of one kind (*What a right-click gives*, below) | paste; cut, copy, clean up and 3D (a drawing), colour; Delete selection | clean up with options (a drawing, where an option can change something), make one structure, an atom map, copy as SMILES, export, render, line up (one row; two or more things), turn over left to right and top to bottom, slide around this (these), add a step (one row; on a slide), print frame around this (these), box around this (these), brackets around this (these), combine into one PDF, use as input, save as abbreviation, save as template - each where it applies |
| The selection of several kinds - added to the menu of any thing in it, and of empty space | cut, copy, after the thing's own icons; where the thing's own items do not reach the selection, and on empty space: clean up, 3D, colour; Delete selection | copy as SMILES, export, render, line up (one row; two or more things), turn over left to right and top to bottom, slide around these, add a step (one row; on a slide), print frame around these, box around these, brackets around these, combine into one PDF, use as input, save as abbreviation, save as template - each where it applies |
| Inside a ring, whatever is selected elsewhere | colour | label weight (one row; a ring with a label); draw as chair (a flat six-ring; or why not), flip chair (a chair), draw flat (a ring with depth) - that ring alone |
| Empty space, nothing selected | paste, select all | new text (in a tab's own workspace), present (with slides), fit, the texts, find in PDFs, drawing style, run all (with steps), stop all (while one runs) |
| A molecule in 3D - "This molecule": right-clicked off its atoms and bonds, on its mark, or on it selected whole | the other look, turn once, cut, copy; Delete molecule | in groups, each where it applies: its ribbon and its atoms shown or hidden (a PDB entry with chains; one row each); R/S and atom numbers of it, the kind of number (one row), all its conformers (or frames), its chip shown again (hidden), frames are conformers; reset orientation, turn like its drawing; make it again, draw its formula, bond orders from the CCD (a PDB entry), from SMILES, estimated from distances (where they are unknown), add hydrogens (a PDB entry's, to its chains), complete without hydrogens; join as conformers, lay out as a grid or stack again (one of a stack); its lists, its output; add text (where it has none of its own), render, magnification (one row), export, use as input, add a step (one row; on a slide) |
| The chip under a molecule in 3D | - | copy what it says; copy its energies; then hide it (docs/WORKSPACE.md, *Hidden chips*) |
| An atom or a bond of a molecule in 3D - "This atom", "This bond", "3 atoms": the atoms under the pointer are the selection | cut, copy; Delete - of atoms of a PDB entry (docs/WORKSPACE.md, *Selecting in an entry*); of any other molecule's, none | measure what is selected, set its distance, angle or torsion angle; then R/S and atom numbers of what is selected; then, where they are a PDB entry's, their residue, their ligand, what is near it or their chain selected (one row); where they are of its chains, the atoms of their residues shown or hidden, the atoms and the ribbon of their chain (one row each; docs/WORKSPACE.md, *Ribbons*) and that ribbon's colour; where they are of one ligand of it, that ligand's bond orders and hydrogens, and where they are of its chains, the chains' hydrogens (docs/WORKSPACE.md, *Hydrogens and bond orders*) - nothing of the molecule's: its menu is had off its atoms, or with it selected whole (a long press, or a box drawn round it) |
| Words on the page, and a compound number | edit, bold, italic, bullets, colour, cut, copy; Delete | size, line spacing, typeface, align - left, centre, right or justify (each one row); line up (several; one row), free from its structure (text that belongs to one), as wide as its words, show in the PDF, add a step (one row; on a slide) |
| A PDF | read, previous page, next page (its pages stacked), an icon or full size, cut, copy (selected); Delete | in groups, each where it applies: what is picked on it - copy words (words selected; the key that copies them beside it), copy structures and put structures on the page (structures picked), copy picture and put picture on the page (a box drawn); what is read of it - read as structure (a box), 3D structures, compounds as a set; its pages - spread or gather pages, put pages in rows (spread, some in places of their own), page numbers, pages, write on it; it as a file - save as PDF, print (greyed where its author does not allow printing), add a step (one row; on a slide) |
| A text's sheet | read, an icon or full size, cut, copy; Delete | 3D structures (coordinates in it), put on the page as a table (a table in it), add a step (one row; on a slide) |
| A picture or a film | cut, copy - for Meno, and as itself for other programs; Delete | save picture or save film, read as structure (not a film), show in the PDF (one cut out of a PDF), play or pause (a film), add a step (one row; on a slide) |
| A shape | colour, cut, copy; Delete | line - as bonds, 1 pt or 2 pt (one row), dashed line, corners (a rectangle), form - square or round, and at the corner - the charge inside, a double dagger, nothing or a word written (brackets; each one row), line up (several; one row), bring to front, send to back (below) |
| A repeat unit's brackets - "These brackets" | Delete brackets (the atoms stay) | write count, form - square or round (one row), select what is in them, add a step (one row; on a slide) |
| A structure's chip of properties (docs/WORKSPACE.md, *Properties under a structure*) | none | copy the value of the row under the pointer, then each other value, and *Copy all*; *Hide* |
| Writing by hand | colour, cut, copy; Delete | add a step (one row; on a slide) |
| A slide's edge or number | present from here, earlier, later, show the page around it, cut, copy; Delete | shape - 16:9 or 4:3 (one row), select what is on it, steps (docs/PRESENTING.md, *Steps*), export |
| A print frame's edge or paper name - "This print frame" | print, cut, copy; Delete | paper - A4 or Letter, portrait or landscape (one row) - or a journal's column, 84 mm, 178 mm or a width typed (one row), select what is on it (docs/PRESENTING.md, *Print frames*) |
| A conversation's tab or frame line - "This conversation" | read (in the column, as a double-click on its tab or its card does); Delete (not while it talks) | |
| Conversations selected by their cards, with the rest - "1 conversation" in the selection's count | Delete selection takes them with the rest, but not one whose turn is running, which stays selected; cut, copy, copy-drag and paste never carry a conversation | |
| A step | run and run from here (or stop, while it runs), options; Delete | show log, show files, save as procedure |
| An arrow | colour, cut, copy; Delete | remove this head (one with several, pointed at on the line to one of them); add a head (a reaction arrow with its head at the end); kind - reaction arrow, equilibrium, retrosynthetic, no reaction or dipole; heads - at the end or at both ends (an equilibrium: half or full; a retrosynthetic or a dipole: none, and no row; an arrow with several heads: neither row); lengths, an equilibrium's alone - even, forward longer or backward longer; line - thin, regular or thick (each one row); dashed line; straighten (where it turns); atom map (a reaction drawn on either side of it: made; then show or hide it, other map, export reaction in 3D - or said incomplete); number compounds (a scheme's compounds by it, from the number typed in the field it opens); line up (several; one row); arrow style, add a step (one row; on a slide) |
| A catalytic cycle | colour, cut, copy; Delete | an arrow coming in or going out where it was right-clicked, remove the arrow there (on one), the atom map of the arrow between two structures on it (docs/ATOM-MAPPING.md, *On a catalytic cycle*), number compounds (the structures on it, from the number typed in the field it opens), line up (several; one row), turn clockwise or anticlockwise, arrows - how far they stop short of what is on it: close, a little apart, apart or well apart (one row), reset this arrow's gap (on one set by hand), reset all arrow gaps (where any is), add a step (one row; on a slide) |
| A measurement | Delete | set its distance, angle or torsion angle |
| A "+" | cut, copy; Delete | line up (several; one row), add a step (one row; on a slide) |
| A set, a wire | Delete | of a set: clean up its structures, open as a table (each where it holds any), export (where anything it holds lies on the page), save as procedure |

*Bring to front* and *Send to back* are listed after *Line up*, or where it
would be, for a shape always and for whole structures, arrows of every kind,
"+" signs, words, writing, cycles, pictures, PDFs, texts' sheets, molecules
in 3D and a selection of any of these where they overlap something else
(*Front and back*, below).

Where one of several is chosen - an arrow's kind, heads and line, words'
size, line spacing, typeface and alignment, a shape's line, a cycle's
gap, a crossing, a magnification, a label's side or weight, a number's
kind, a slide's shape, how things are lined up - it is one row: its name, and the one it has now beside it. Pressed, the row
eases open in place, the menu growing under it, to show the others, the
one it has in the accent colour, never ticked; a pick sets it as one step
and the row eases shut, the menu kept open with the row saying the new
one (a menu about the drawing - an atom's, a bond's, a ring's, a
selection's with the drawing in it - closes on any change to the drawing,
as before). One row is open at a time: another pressed, the first eases
shut. Words' size and line spacing take a number typed under their
choices, and their typeface a name searched among those on this computer
(the maintainer: every set of choices as an accordion; never a ticked
list or a row of buttons; `MenuChoice`). The same holds outside these
menus: *Typeface* on the menu of words being written is one such row,
easing open under it to the suggested typefaces and then those on this
computer, each shown in itself (`TypefaceRow`); and a press on a
magnification mark eases its choices in under the mark, 100 % among them,
the one shown in the accent colour (`MagnificationChoices`).
Rows that appear or go as the thing changes - an equilibrium's half or
full heads, its lengths - ease in and out too.

The icon that turns a molecule in 3D to its other look - the second 3D
style, one step from the right-click menu as from a double-click
(decisions of 2026-10-10) - is named after the style it goes to and
drawn as balls or as spheres (docs/WORKSPACE.md, *Styles in 3D*).
*Render…* is there only where a plugin that renders is added
(docs/RENDER.md). An icon that does not apply now - the previous page,
on the first; a slide's *Earlier in the talk*, on the first - is shown,
but cannot be pressed, so that the icons keep their places. A PDF's page
arrows are there only while its pages lie stacked, one on top: spread,
or made an icon, it has none, and the icons after them close up. An
item listed that does not apply is left out: a molecule's bond orders
where they are known, say. With no atom or bond in the selection -
molecules in 3D, words or shapes alone - what only a drawing has is left
out of its menu: clean up, 3D, colour, copy as SMILES, turning over,
save as abbreviation and save as template. With whole structures selected - every atom and bond of each, more than
one atom or bond - an atom or a bond in them gives the structures' menu, which acts on
them as a whole: what sets one atom's or one bond's own (charge, kind and
order, label, an unpaired electron, a chain from it, an electron-pushing
arrow from it, which bond is in front) is not on it, as nobody means to give every
bond of a molecule a double bond; one atom or one bond selected keeps its
menu as above, and part of a structure - atoms and bonds - gives their
menus combined (*What a right-click gives*, below) (`structuresSelected`, utils/menuScope). What Quick Add puts down - an arrow, a "+",
words - is no longer on the menus on empty space; and what concerns the
whole workspace is done by selecting all of it first.

**Selecting** in the drawing (a molecule in 3D has clicks of its own,
under the table):

| | Windows | macOS |
|---|---|---|
| One atom or one bond alone - a bond without its atoms - everything else let go; a click again on what is selected alone edits it: a bond turns as the key 1 does, an atom's label opens once the double-click time has passed (*How it is worked*) | click | the same |
| Add or take out one atom or bond - a bond alone, without its atoms (an atom taken out takes its bonds with it) | Ctrl+click | ⌘+click |
| Everything along the bonds from the last atom chosen to this one, atoms and bonds | Shift+click | Shift+click |
| A copy, dragged: what Copy would take - pressed on what is selected, the selection; on an atom or a bond not selected, its whole structure; on anything else, it alone. The copy follows the pointer and is selected; the original stays; one undo takes the copy away, and Esc during the drag puts nothing down. Pressed during a move, the move turns into a copy, the original gliding back; let go, a move again (below) | Ctrl+drag from the thing, or Ctrl pressed during the drag | Option+drag from the thing, or Option pressed during the drag |
| A move kept across or up and down | Shift+drag (Shift held from the press, or pressed or let go at any moment of the drag) | the same |
| A box: what it holds - Esc during the drag lets it go, nothing selected by it and what was selected before kept | a long press on empty space, then a drag; or Ctrl+drag at once | a long press on empty space, then a drag; or ⌘+drag at once |
| A lasso: what it encloses | the box's gesture with Alt held | the box's gesture with Option held |
| A whole structure | a long press on an atom or a bond (and a drag from there moves it); or a box or a lasso round it | the same |
| A conversation, by its card (one of the whole page has none, and is not selected): a click on the card selects it alone, and a drag from the card moves the selection, it selected alone first where it was not; Ctrl/⌘ and a click on the card or its tab adds it or takes it out; a box or a lasso takes it by its card's middle. Selected, its card's line is in the colour of what is picked, eased in and out; its tab, pressed, drags the selection | a click on its card | the same |
| A catalytic cycle, by its line: a click on its line selects it alone, and holding still on it a moment takes hold of it with what lies on it (*What a long press takes*); selected, a drag from its line moves the selection; Ctrl/⌘ and a click on its line adds it or takes it out; a box or a lasso takes it when its whole circle is inside, its arrows coming in and going out not counted (*Catalytic cycles*) | a click on its line | the same |
| Everything | Ctrl+A | ⌘A |
| Nothing | click empty space, or Esc | the same |
| A workflow's step, a set or a conversation: a click on a step's card, a set's tab, or a conversation's card or tab selects it alone - one of more selected too, as a file browser does - and does no more; a click on it again, where it was the whole selection as it was pressed, opens a step to its options and makes a set the current one, and does no more on a conversation; Enter on a step selected alone opens it. A double-click does as before: a step's opens or shuts it, a chemist's set's renames it, and a conversation's - on its tab or its card - reads it in the column, which shows a conversation only when it is opened there (docs/WORKFLOWS.md, *Selected, then opened*; docs/CONVERSATIONS.md) | a click, then a click again | the same |

In 3D (docs/WORKSPACE.md, *Selecting*) a click on an atom or a bond of a
molecule selects it after those clicked before, in their order, up to four
atoms and three bonds of one molecule - one more, or one in another
molecule, starts afresh - and a click on one selected lets it go;
Ctrl/⌘+click takes the molecule whole into the selection or out of it; a
long press, a box, a lasso and select all take it whole. The page has one
selection (the maintainer, 2026-12-02): atoms or bonds selected in 3D let
go of everything else selected, and anything else selected lets go of
them.

**What is lit is what a press takes** (`utils/inFront`). Where more than one
atom or bond lies under the pointer, one is in front, and the same one is lit,
pressed, dragged and selected.
- Two atoms, or two bonds, at one place - a copy pasted over its original, say,
  within a tenth of a bond length - are told apart by the selection: the one
  selected is in front, and with neither selected the one drawn last. So a copy
  just pasted, dragged by any of its atoms or bonds, goes whole and the original
  stays as it was.
- Of two bonds that cross, the one whose line is nearest the pointer is in
  front, all along both.
- Near an atom the atom is in front of its bonds, and lit so.

**A drag of the selection** begins once the pointer has gone as far as a drag
does (`MOV_PX`), whatever is pressed and however long it was held: a hand that
shakes by a pixel or two moves nothing and leaves no undo step. From there what
is dragged is under the pointer, all of the way from the press made up. A
structure selected by a long press and let go is moved by a plain drag from any
of its atoms or bonds, as anything selected is.

What is selected goes together, whatever its kinds are and whichever of it is
pressed: one move of the selection (`utils/dragSelection`), one undo step, all
of it selected still. So from an atom, a bond, an arrow, a "+", words, a table,
a shape, brackets, a picture, a PDF, a slide, a set, a step, writing, a cycle, a
molecule in 3D, a conversation's card or tab, a mark, an orbital, an
electron-pushing arrow's line and a wire. A handle's drag is its own, selected
or not: a corner, an arrow's end or middle, a table's column edge
(`components/selectionDraggedByEach.test`).

**A grip that lies on its thing takes a drag only.** A click there, a click
with Ctrl or ⌘, a right-click and a long press are the thing's, as anywhere
else on it, and nothing of the thing changes until the pointer has gone as far
as a drag does (`MOV_PX`): every handle of a reaction arrow - so a click on its
very middle chooses it -, an electron-pushing arrow's ends and middle, an
orbital's tip, the edges of words, and the edge of a table's column, whose
second click lets the column fit. The press is the thing's own, handed the
grip's drag (`startMove`'s `grip` in `components/Arrows2D`, `onDown`'s in
`components/Captions2D`, `handle` in `utils/pressSelects`), so the two cannot
come apart (`components/gripPresses.test`). The corners of a shape, a picture
or a slide and a cycle's handles show only where it is selected already.
A handle of a reaction arrow keeps, through its drag, as far beside the pointer
as it was pressed (`gripAt` in `components/Arrows2D`), from where the arrow is,
though it may still be drawn going over there: brought back to where it was
pressed, the arrow is as it was, and there is no step
(`components/arrowHeadsDrag.test`).

**Words being written** do not hold the page: Ctrl+drag (⌘ on a Mac) on empty
space draws a box beside them, as it does with none written; a drag with no key
held moves the view.

**Electron-pushing arrows, marks and wires are selected** as anything on
the page is: an electron-pushing arrow or an arrow between atoms (on its
line, its middle or an end's handle), an orbital (on a lobe), a charge, an R or S, an E or Z (on
its own ink), and a workflow's wire (docs/WORKFLOWS.md, *Wires*).
- A click selects one alone; a click on one of a larger selection selects
  it alone; Ctrl/⌘ and a click adds it or takes it out. Two clicks keep
  what they did before: an arrow bent or laid as Meno does again, a mark
  put back where the drawing puts it (`utils/pressSelects`).
- A long press selects it - the selection kept where it holds it already
  - and takes hold of it, a ring opening where it is pressed as it is
  held; a drag from there moves the selection where it holds anything with
  a place of its own (`selectionMoves`). Not with Ctrl/⌘, Shift or Alt.
- Dragged, not selected or selected alone, an arrow bends and a wire's drag
  moves the view: neither has a place of its own, each following what it
  joins - and so the arrow keys move neither, selected alone; nor an
  orbital on an atom or a bond, nor a repeat unit's brackets. Selected with
  anything that has a place, a drag of one moves the selection as a drag
  from the rest of it does. An orbital by itself on the page is dragged and
  moved by the arrow keys as a shape is (*Orbital lobes*, below). A mark
  selected is moved with the selection, by a drag of it or the arrow keys,
  and kept where it then stands; one whose atom moves with it goes along
  as it is.
- A box or a lasso takes an arrow whose two ends and the top of whose bend
  it holds (`utils/pushesShown`), a wire both of whose ends it takes - the
  step it goes into, and the set it comes out of or the step that made
  that set (workflow/parts `wiresIn`) - and a mark by its middle; Select
  All takes them all.
- Delete takes the arrows and the wires selected away and puts each mark
  selected back where the drawing puts it - nothing of the mark is
  deleted - as one undo step with the rest. Copy takes an arrow selected
  with the atoms it is drawn on; Cut takes the arrow alone, its atoms
  left, and with them their compound's number and any reaction arrow or "+"
  that lies among them.
- Selected, an arrow is shaded as all that is selected is and shows its
  handles; a mark is shaded behind its ink; a wire is in the colour of
  what is picked. A right-click selects the arrow or the wire alone, or
  the mark alone with its atom's menu - its bond's, for an E or Z - unless
  it is in the selection already.
- A selection is never an undo step, and is not saved: no file changes.

**Guides** (docs/PRESENTING.md, *Guides*). Whatever is moved whole - the
selection, a structure, words, an arrow, a "+", a picture, a PDF, a slide, a
molecule in 3D - lines up as it goes with what is near: its edges and middle with theirs,
and a space in a row or a column with another there, within 6 pixels, a
thin line in Meno's attention colour (#cd4560) showing each. A slide, a picture or a shape made
larger takes another's width or height, and words made wider another's width.
Alt (Windows) or ⌘ (macOS) held holds them off; Shift keeps a move across or
up and down, held from the press or pressed during it. A "+" or a PDF dragged
by itself, selected or not, lines up as the selection would with it alone
selected - a "+" between two structures onto their middle, say. A step dragged
by its card, or a Repeat, a set or a conversation by its tab, by itself lines up
by its card or frame with what is near and with the other steps, sets and
conversations - not with what moves with it, such as a set's members. Steps, sets
and conversations take part in every other move too: in the selection, each by its
card or frame, so a structure and a step's card dragged together line up as a whole;
and a structure, a "+", an arrow or a PDF moved lines up with the steps' cards and the
sets' and conversations' frames near it - not with a frame it lies inside as the move
begins, nor with a set drawn nowhere. The arrow keys move by their step, lined up with
nothing (*Moving by the arrow keys*). An atom dragged alone
snaps as before, to the drawing's lengths and angles, Shift held or not; the
key that holds the guides off lets it go of them too, as it does a bond, a mark
or an orbital moved alone: held, it goes where the pointer is, unless that is on
an atom, and is back at its snap as the key is let go, eased each way, the
pointer still or not (`moveDrag.keyFree`). One key for every move, whatever is
moved. What is turned, drawn out or given another shape - an arrow's ends, a
bond drawn, the turn handle - is let go of its steps by a pause (`FREE_MS`).
An atom of a three-, four- or five-membered ring snaps only to the places one
bond from both its neighbours in that ring - for a four- or five-membered ring
the one outside the ring, never the one that dents it - so the ring comes back
regular: a cyclopropane or an epoxide equilateral, a cyclobutane square, a
cyclopentane or a furan a regular pentagon, a substituted, fused or spiro ring
too (an atom of two such rings goes where both are regular), never stretched;
the preview springs to the place it is dropped at, and a pause still frees it
(`utils/moveSnap`, `computeMoveSnap`). Other atoms, those of six-membered and
larger rings among them, snap as before.
An atom with one bond, to a metal, goes round the metal at the length that bond
is drawn - as Clean-up lays a ligand, 1.4 bond lengths off, no farther, and one
bond length at least (`reachAbout`) - never drawn in onto the metal's letters.
The steps it goes round in leave out those inside a chelate's ring, between
its two donors, where it would read as held by the chelate (`snapAngleAbout`):
a Cl of [Co(en)2Cl2]+ goes on to the next place outside. Where rings are all
round the metal, as in a porphyrin, it goes inside as before.

**A bond dragged** (`utils/dragBond`; `bondMoveSnap` in `utils/moveSnap`). A
bond not selected, dragged past a click's wobble (`MOV_PX`), moves by
itself: its two atoms go by the same amount, so the bond keeps its length and
its direction, and the bonds to their other neighbours stretch and turn. It
snaps as an atom with its bonds does (the maintainer asked for a bond's move
with the snaps an atom with several bonds has). Each end asks where it would
snap to, dragged alone with the bond's other end left out of its neighbours -
with one other bond, about that neighbour at one bond length on the drawing's
30-degree steps; with two or more, where an atom with those bonds snaps
(`snapPlaces`, the places `computeMoveSnap` chooses among) - and the bond
takes the place nearest the pointer of all of them; a place where both ends
are so - a ring's bond back in its ring, a cis chain's bond turned over to
the other side - is taken while the pointer is within 0.35 bond lengths of
it (`BOTH_ENDS_REACH`), so that a ring's bond pulled a little stays in the
ring. A bond held from one side only - a ring's bond with nothing else on its
two atoms, a cis chain's: every other bond of both its ends on one side of it
(`heldFromOneSide`) - has places of its own on the other side too, where
neither end could follow round its neighbour: straight out from where it is,
every bond length, as far as the pointer has gone. So a ring's bond pulled
straight out of its ring goes out a whole bond length at a time, once the
pointer is nearer that place than home (the maintainer asked for more snap
places there, the way to free it staying as for any bond). Its neighbours'
bonds are then stretched alike where the ring is regular: a benzene's by one
bond length lie on the drawing's 15-degree half steps, a cyclopropane's
corner closes to 30 degrees, a cyclobutane's sides stay upright. An end
bearing a bond out of the ring - a substituent, a ring fused there - gives
none: going out would fold that bond back over the ring or put the end all
but on its atom. Never with an end on another atom: the places clear of
every atom first, then those not on one, as an atom's (`SNAP_CLEAR`,
`DROP_REACH`). A
bond with no other bond at either end - a structure of two atoms - goes as
the pointer goes, up against an atom in its way. Nothing is moved until it
is let go: the preview springs the bond to its place as the pointer goes
(`MovePreview2D`, `springPoint`; `MOVE_SPRING`, as an atom's), thin lines
going from its atoms' other neighbours to where the pointer holds them, a
small disc at each of their ends, in the one look of whatever is moved or
drawn out (`components/dragLines`; docs/LOOK.md, *Highlights*) - and
the drawing lays its two atoms out there (`moveDrag.bond`, DrawnLayout). Let
go, the two are put there as one undo step, with what the move leaves apart
settled in it (`settleMove`), and the frames are settled as after any drag.
The keys count from the moment they are pressed or let go, the pointer still
or not. Shift keeps it across or up and down, the way it has gone most: to
the drawing's places on that line within a quarter of a bond length
(`AXIS_REACH`), else along it as the pointer goes. ⌘ (Alt on Windows and
Linux), the key that holds the guides off, frees it: it goes as the pointer
goes, unless that puts an end on an atom, and springs back to its snap when
the key is let go; a pause of `FREE_MS` frees it for good, as an atom. Escape
lets it go: nothing moved, no step. The copy key pressed during it does not
turn it into a copy, as for an atom pulled out alone: two atoms copied out of
a ring or a chain are no structure; held as the press begins, a drag moves a
copy of the whole structure, as before. A press with Shift or Ctrl (⌘) held
is a click or a drag of its structure as before (*Selecting*), a long press
selects its structure, and a press let go before the wobble is the bond's
click. A bond selected, dragged, moves the selection, its two atoms with it
(a bond selected alone holds no atoms, but its move takes them); a bond of a
Newman pair, or with an end in one, moves its whole structure, as an atom of
a pair does.

**Moving by the arrow keys** (`utils/arrowMove`). Up, Down, Left and Right
move whatever is selected on the page as a drag of it by that step would:
one mover, `selectionMover` in `utils/dragSelection`, carries the same things
for both - atoms and the atoms of a bond selected alone, arrows, pluses and
words with what they belong to, pictures, text sheets, PDFs, slides, shapes,
ink, orbitals on no atom or bond, molecules in 3D, workflow steps and sets,
catalytic cycles, and conversations by their cards - so a frame and what it holds move as a drag
moves them. A conversation moves as a drag of its tab moves it: its frame
with its card, what lies inside left where it is (docs/CONVERSATIONS.md,
*Selected and moved with the rest*). As the move ends (the last arrow let
go) the frames are settled as on the release of a drag, whatever was moved
(store `settleFrames`, from the page as the move began, in the move's undo
step): a set's frame fitted to what it holds and pushing the sets it grew
over clear, what was moved across a frame's edge eased out of it, and what
was moved onto a conversation's card, or a card moved over, eased off the
card to its left. The settle is made once the last step has been drawn, so
that what it moves goes over to its place as after a drag; another key, a
press of the pointer, leaving the window or a fresh press of an arrow makes
it at once, first. Atoms chosen inside a 3D view
move that view whole on the page, as if it were selected; its 3D coordinates
never change by the keys. A press moves 1 pixel of the
screen, Shift held 10, turned into page units at the zoom of the moment. The
guides and the snap onto a cycle's line are left out, as each would take a
1-pixel step straight back; an atom moved alone by the keys goes freely, as a
drag of it does after a pause. Holding a key repeats at the system's key rate;
one press, or one hold until every arrow key is let go, is one undo step (a
fresh press of a key already down, a key that is not an arrow or Shift, a
press of the pointer or leaving the window ends it). What moves is shown at
once, as under a drag, with no easing (`movedByKeys` beside `buttonHeld`). The
keys stay with their owners: a text field or an editor, an open list or menu,
the presenter, a PDF under the pointer and not selected for Left and Right
(its pages; a PDF selected, or a page of it spread, is moved by them, the
pointer over it or not), a
conversation card's Alt-arrows and Alt+Left for back, any key with Ctrl, ⌘ or
Alt, and a key some other part of the page has already taken. With nothing
selected they do what they did.

**Lining up** (`utils/lineUp`, `utils/lineUpMove`). Two or more things
selected, of any kinds, are lined up with each other from the right-click
menu: *Line up*, one row, eases open to *Left edges*, *Centres*, *Right
edges*, *Top edges*, *Middles* and *Bottom edges* and, for three or more,
*Equal gaps across* and *Equal gaps down*. The row says how they lie now
("Middles, equal gaps"), what holds already in the accent colour. They go
there together by one clock, as long as the drawing takes to go anywhere
(0.22 s), in one undo step, the frames then settled as after a drag, and
nothing is said. A key or a press on the way puts everything in its place
first.

- *What each word means.* An edge: the outermost one, whose owner stays.
  The centres and the middles: the middle of the box round them all. Equal
  gaps: the first and the last stay, the others between them in the order
  they stand in; with no room between, a bond's length each, about the same
  middle. The boxes are those the guides line up while things are dragged
  (`movedBox`), so a drag that follows shows its lines with no pull.
- *What is one thing.* What a drag takes together: a structure of all its
  parts with the words that belong to it, a set with what it holds, a
  catalytic cycle with what lies on it, a Repeat with its steps, a stack of
  molecules in 3D. A structure's edges and middle are its drawing's; its
  words take room in the gaps, so that a scheme's numbers move no
  structure off the line. An arrow takes its words where they are selected
  too, its line alone counted.
- *What lies on another.* What lies wholly on a slide, a print frame, a
  conversation's card, a rectangle or an ellipse, a picture, a PDF or a
  text's sheet selected with it goes with it. Where all the rest lies on
  one such thing, that stays and the rest is lined up in it: a structure to
  the middle of its slide, or of the box round it.
- *Where it is.* On the selection's menu above the turning over, or, with
  nothing drawn selected, above *Slide around these*; for several arrows,
  "+" signs, words, shapes or cycles, on their own menu. Not where part of
  a structure is selected: lining up changes no drawing.

**Front and back** (`utils/pageOrder`, `utils/frontBack`; drawn by
`pageGl/levels`). Everything on the page lies over or under everything
else in one order, whatever kind it is: words on a filled box, a structure
on a highlight, one arrow over another.

- *The order.* Each thing lies on a level, a whole number (`level` in the
  document; none is 0), and on a level by its kind, from the back: PDFs,
  texts' sheets, pictures, shapes, orbitals, a marker's writing, structures,
  electron arrows and arrows between atoms, catalytic cycles, reaction arrows,
  "+" signs, words, a pen's writing, molecules in 3D - and within its kind as
  the document lists them. A page on which nothing was ever moved has
  everything on level 0, and so has every file from before: it looks as it
  did.
- *Bring to front* puts what is chosen over everything else on the page,
  *Send to back* under everything, several in the order they were in among
  themselves; one undo step. The levels are then closed up: two that show
  the same order as one are made one, so that a page keeps as few as it
  needs, and shapes among themselves stay an order of their list.
- *What goes together.* A structure lies on one level, all of it, and takes
  along what is drawn on it: its labels, charges, highlights and fills, R, S,
  E and Z, and its electron arrows and arrows between atoms, unless one of
  those was moved itself. A repeat unit's or a group's brackets and what is
  written at them lie with it too, and structures that one group stands
  round lie as one, as molecules in 3D superposed do. Brackets put down as
  a shape are a thing by themselves, the charge at their corner with them.
  An orbital on an atom or a bond goes with its structure as well, under
  it: brought to the front by itself it lies over it, as the near lobes
  of a ring's orbitals do while the far ones lie under it. One free on the page
  is a thing by itself; put on an atom or a bond it lies as that does. A
  reaction arrow and its words are two things,
  each moved by itself. A cut structure's parts stay where it was; two
  joined are on the higher one's level. A copy pasted keeps the order among
  what was copied.
- *What is put down new* - drawn, typed, pasted, dropped, from Quick Add -
  lies on the highest level of what it is put down on (`utils/newOnTop`), so
  that nothing is put down out of sight.
- *Where it is.* On the right-click menu, after *Line up*: a shape's always;
  another kind's where it overlaps something, or is not where its kind lies
  (`canReorder`), so that no menu has the two for nothing. On a selection's
  menu they act on all that is selected, of every kind. Not on an atom's, a
  bond's or a ring's, parts of one structure (*crossing* says which of two
  bonds is in front); nor on a set's, a step's, a frame's, a slide's or a
  conversation's: those are drawn round or beside the page's things, and
  lie over them always.
- *What is marked is never hidden.* What is selected or lit, handles, carets,
  previews, guides, frames, cards and chips are drawn last, over every
  level; the shade of what is selected looks as pale over what covers it as
  it does under the ink. The light round a molecule in 3D is not yet: it
  lies where the molecule does, its handles over every level.
- *The pointer takes what is seen on top*: of what lies under it, what is on
  the highest level, and there as ever. What that covers takes nothing; a
  shape with no fill covers only where its line is.
- *A structure something covers* says so in its one mark at its top right
  (docs/WORKSPACE.md, *A thing's notice*; `utils/covered`), the grey ring:
  "Part of this structure is covered", or "This structure is covered" where
  nothing of it is left in sight - what is seen of it could be read as
  another molecule. It is asked of what is drawn - lines, wedges, letters -
  and not of the box round it. A filled shape covers what is within its
  edge, a picture its whole frame, a PDF and a text their sheets; a shape
  with no fill, a line, a film on a transparent background, and an orbital,
  which is brought over bonds to be seen before them, cover nothing. The mark
  goes as soon as nothing covers the structure any more. It is on the screen
  only, in no picture and no print, and none is shown in a talk, where a part
  may be kept back on purpose.
- *A talk* draws the page in the same order, a step's coming and going
  included; what turns into another thing goes over on the higher of the two
  levels (docs/PRESENTING.md, *Steps*).
- *Pictures, copies and prints* keep the order (docs/PRESENTING.md, *Shapes*):
  SVG, PNG, PDF and EMF are written a level at a time from the back.
- *How it is drawn.* With everything on one level, in one go, as before
  there were levels. Else a level at a time, the depth cleared between
  (`renderPage`): what is drawn for many structures at once - bonds, joins,
  wedges, labels - is drawn once for each level that has any
  (`components/OnEachLevel`).

A press on a thing with Ctrl or ⌘, Shift, or the copy key held is a click or
a drag as the pointer says: let go before it has gone a click's wobble
(`MOV_PX`), it is the click it always was - Ctrl (⌘) adds or takes out, Shift
on an atom or a bond selects the path, Option (Alt) on an atom draws a bond -
and moved further, a drag: a copy with the copy key, else a move
(`utils/pressKeys`, `utils/dragCopy`). The copy key counts all through the
drag, as Shift does (the maintainer, 2026-12-14; until then it was read at
the press alone). Pressed with the button down and nothing moved yet - at
once, or on a thing held still - it is the press's: the drag is a copy's from
its first move, for an atom, a bond, a "+" and words as for the rest
(`copiesOnDrag`, read at the first move). Pressed during a move that has gone the click's wobble, it
turns it into a copy at once: a copy of what a copy dragged from the press
would take - what Copy takes of the selection the move carries - is put down
under the pointer, selected, at the same offset, and what it is of glides
back where it began, from where it had come to, in the time and the easing
the drawing goes anywhere in (`DURATION.move`, `easeOut`; `PUT_BACK_MS`). Let
go, it glides on from where it has come to until it is under the pointer,
where it covers the copy, and the copy is gone: a move again. Pressed again
before a glide ends, the glide turns from where it is; what follows the
pointer follows it at once, every frame. Each turn takes back what went
before (`dropMoveAtoms`): the drag leaves one undo step - the copy put down,
or the move - and Escape none, the selection as the drag began. Let go of
during a glide, the glide goes the rest of its way as it was going, and then
the drag ends as the key says - the copy put down and what it is of where it
began, or the move where the pointer is. Held at the press and let go during the drag, the
copy turns into a move of what it was a copy of. Shift, and ⌘ (Alt) holding
the guides off, count from the moment they are pressed or let go, the pointer
still or not (`utils/dragSelection`). This holds for every drag that moves
the selection: structures and parts of them, arrows, "+" signs and words
with them, pictures, PDFs, text sheets, slides, shapes, ink, molecules in 3D
selected with a drawing, steps and sets, catalytic cycles. A drag with a way
of its own - an arrow or words alone, a projection's group selected whole -
counts the keys the same: ⌘ (Alt), and Shift where it keeps a way, from the moment they
are pressed or let go, and the copy key hands it over to a selection drag
from as far as it had gone (`utils/dragCopy` `copyTakesOver`) - its own move
taken back, what was pressed selected as a copy from the press would have
it, the copy under the pointer and the original gliding back, and so on as
above. An atom or a bond dragged out of its structure alone is not turned by
the copy key: a copy from the press there takes its whole structure.

**A long press** is a press held still for as long as Settings says
(*General*, *A long press*: shorter 0.22 s, normal 0.26 s, longer 0.4 s;
`LONG_PRESSES`, `longPressMs`; 0.32 s until 2026-10-28, when the maintainer
asked for about a quarter of a second and a choice), on the first press
only: the second of a double-click held still waits to be
dragged - on a bond as on an atom or empty space (until 2026-10-13 a
bond's second press began one: `pressOnBond`). It is counted while the button is held.
As it is held, the selection's shade spreads out from the atom along the
bonds, reaching the whole structure as it is selected; on empty space a
ring opens where the box will begin (`HoldProgress2D`). Nothing shows
for the first 0.18 s (`holdShowsAfterMs`; 0.12 s until 2027-01-02): a
click shows nothing, nor the first tap of two on a touchpad, which is held
longer than a mouse's click; where Settings makes the press shorter it
begins at 0.14 s, so that the light always has 0.08 s to spread in. Let go
early, it goes again. Let go where it was held, the long press has selected and
that is all: the click its release makes selects nothing more, being
held off as it comes (`suppressDoubleClick`). On a bond it is the same
as on an atom (BondsPick2D, Atoms2D): the structure is selected and not
yet dragged - its turn handle and 3D button come at once, and a hand
held all but still, the pointer going less than `MOV_PX`, moves nothing
and leaves no undo step; a drag from there moves the structure, as one
step.
Another button pressed with it, on an atom or a bond, makes it no press
at all - nothing selected, on release or held, no drag - as the
menu opens none for such a chord (`onChord`, utils/press; the command
centre, 2026-10-14: before, the long press went on and selected the
structure the right-click had been meant for). On a
trackpad that taps to click, a long press is a press of
the pad held.

**What a long press takes** (a click selects; a long press takes what is
meant). Held on anything on the page, a long press takes the thing with
what belongs to it
(`utils/smartSelect` `groupOf`, store `holdSelect`): on an atom or a bond,
its structure (the compound numbers, arrows and "+" signs among it are
carried by a move, as ever, not selected); on a reaction arrow, the arrow
and the words over and under it - on the handles it shows under the pointer
too, the handle's own reshaping, bending or corner taken back where it is
held still (`Arrows2D` `heldOnHandle`); on words over an arrow, that arrow and
all its words; on a compound number, or other words of a structure or of a
molecule in 3D, the words with their structure or molecule; on a catalytic cycle, or the words of
its arrows coming in and going out, the cycle with what lies on it
(`carriedByCycle`); on a set, the set with what it holds (`setMembers`);
on a step, it and every step wired to it, however far along, with the wires
between them, as a box takes them (workflow/parts `wiresIn`) - a wire runs
from a set a step made to the step it feeds, and a set the chemist drew
joins no two steps, being a thing of its own that its own hold takes, its
wires into the chain not taken with it; on a
conversation's card, the conversation with what lies inside its frame -
what it sees (conversation/scope `inScope`), an arrow there with its
words; on a 3D molecule, the whole molecule; on a shape, a picture, a
sheet of text, ink or a slide, itself; on an electron-pushing arrow or an
arrow between atoms, or on a wire, itself too - they belong to what they
join, not the other way round (`utils/pressSelects`, its `held`); on a mark
moved by hand, itself, by the same rule. Where all of that is already
selected - with more or not - the selection is kept and taken hold of;
else the selection becomes that group, whatever else was selected let go
(`smartSelection`). A drag from there moves the selection, as one step;
let go where it was held, its release is no click. No selection is a step
of undo. As it is held, the selection's shade spreads from where it is
pressed over all it would take (`pressHold.group`, `HeldGroup2D`) - over
its structures as over an atom's, over each other thing as over a
picture's - reaching all of it as it is taken, and going again, eased, if
it is let go first, moved first, or another button joins it. None with
Ctrl (⌘), Shift, or Alt (Option) held (longPress `holdsWith`): those
presses are a click with the key, or a drag with it - but a molecule in 3D
held with Ctrl (⌘) is added to the selection, as a click with it adds it. The words of an
arrow are in the selection only by this explicit hold, and then selected
themselves: the arrow selected alone afterwards - by a click - and
deleted, cut or dragged, leaves them (*An arrow and the words over it are
two things*). A conversation's tab is not held this way. A PDF is held
by its own press, with nothing belonging to it: held still, it is taken
whole, wherever it is held - or the selection kept, it in it already - and
a page of its spread is selected alone by a click (docs/PDF.md).

A double-click and a drag that starts on an atom draws one bond out of it.

**A name typed or pasted.** What nothing else in Quick Add's field reads, and
is more like a name than anything else (chem/namesTyped `mayBeName`), is read
by Meno itself (docs/NAMES.md) once the keys have rested, in the worker that
looks for patterns: no plugin, nothing sent. Each compound the name can be of
is a row with its drawing and formula, before the look-up, and of several none
is chosen for the chemist: a click or the arrow keys choose; Enter pressed earlier waits for the reading, and draws only where
there is one compound. A name read in part says quietly where it stopped.
Pasted on the page, one name is put down as a SMILES is; names on several
lines, or one name of several compounds, are shown in the list a list of
SMILES is. *Draw as structure* opens the field, so it reads the same. A label,
a formula, a dictionary's name and a SMILES stay what they were.

**Quick Add's field by Space** (the maintainer, 2026-11-29). Space pressed
twice - two key-downs, the key up between, the second within `TWICE_MS`
(400 ms, a chosen value: about a desktop's double-click) of the first, no
modifier held, a held key's repeats no presses, any other key or a press
of the pointer starting over (Workspace/utils/spaceTwice) - opens Quick
Add's own field for a SMILES or a name alone, without the row of icons,
in the middle of the view (of what the column leaves seen), easing in as
Quick Add does, its highlight whole round it as in Quick Add's own; what is
typed is put down there, or into a scheme where the pointer is over one
of its arrows (*A step put in*, below) - a group typed, a ring's size among them, on the
atom or the bond selected or at the pointer (*A group typed in the field*,
below). Only with the page having
the keys: never with the caret in a field, words typed on the page, a
button, a reader or any card or menu focused or open, nor in a talk
(hooks/useSpaceTwice). A structure put down from the field, however it
was opened, never lies over what is on the page. The point asked for is
the chemist's: across, the middle of the box round the compound's atoms is
there; in height, the middle of its ring or rings - of the box round all
their atoms - so that compounds typed one after another at one height,
o-cresol, methyl salicylate and aspirin, have their rings level, whatever
each carries above or below them (utils/copyPaste `levelAt`). One with no
ring has the middle of its box there both ways. So do a compound looked up
by its name, a group typed at a point, a template of compounds alone, and a
SMILES or a name pasted with the pointer on the drawing. What goes in a row,
or has places of its own, goes by the middle of its box: a step put into a
scheme, a drawing with more in it than compounds, a drawing copied, a file,
a set, a table's compounds, what a conversation draws. The point is kept
exactly where the compound's box - atoms with half a bond
round each, and labels - touches nothing (`pageBoxes`, and the
conversations' frames), however near. Only where it touches something
does it go to the nearest free room, a bond's length clear, by the finder
a conversation's frame and a file opened use (utils/freePlace
`freeRoomFor`), and the view goes to it where it is not seen whole
(`requestShow`). In a conversation's frame it goes only where the
chemist's own pointer was in it: where Quick Add was double-clicked open
there, or, from Space's field, where the pointer and the place it goes to
both lie in it, or where the words it is drawn of lie in it (*Draw as
structure*) - what lies inside may be sent to the conversation's model
(CONVERSATIONS.md, *The frame is its scope*, which says what else goes in
so, and where in the frame). Any other time the frame is taken whole, the
point asked inside it or not: never inside one, nor half. So are a set's
frame, steps' cards and renders under way. A slide is not a thing, nor a
shape (a rectangle or an ellipse drawn round things or under them): only
what stands on or in them is taken, and a structure asked for there is put
there. So with a catalytic cycle's circle; near its line it is put on the
line first, as before. What comes by itself keeps clear of the whole circle
(`cycleRooms`), as of anything else: a file opened, a set, a step's results
and its card. Not of one the person put it in, or one that what it is made
of stands on: files dropped there, a molecule in 3D made of a structure on
the line, molecules taken apart there. And a file opened, or a paste with the
pointer off the drawing, keeps clear of every shape, the inside of a box or a
circle too (`roomByItself`): only the person puts a thing on one or in it.
So does what is typed in Space's field and goes to the middle of the view,
where nobody pointed: a structure by its SMILES or its name, wherever the
pointer is; a group, a ring, a template or words, with the pointer off the
page (`utils/fieldAim` `unpointed`). With the pointer on it these go to its
point, over a shape too, and in Quick Add double-clicked open all go where
that was. An arrow that lies in the middle of the view, the pointer not over
it, is kept clear of likewise: no step is put in there.

**A pattern typed in the field.** A SMARTS (FILE-IO.md, *SMARTS*) typed in
Quick Add's field selects what it matches on the page. Its row says how much,
"Select what matches: 3 places in 2 structures", and Enter selects those
atoms and the bonds between them that the pattern has, in the place of what
was selected, as a selection by hand does; the view goes to them where they
are not seen whole. It is no edit: there is nothing to undo, and Esc or a
click on empty page lets go (quickAddPattern.ts, utils/patternTyped).

- A text that is a SMILES too (CCO) is that first: its row stays the first
  and the one chosen, and the pattern's comes after it, only where something
  matches. A name of the dictionary, a template or a part of an entry is that
  and no pattern.
- Nothing matching is said in the row, quietly, where the text is nothing but
  a pattern. One that is plainly meant as a pattern - with a sign, a number or
  a pattern inside that only a SMARTS has in its brackets - and cannot be read
  says why, in the reader's words.
- A structure is looked through as the compound it is: a place in a label
  (OMe, Ph) selects the label. A hydrogen not drawn is counted, not selected.
- Molecules in 3D have a row of their own after the drawings', as the page has
  one selection (WORKSPACE.md, *Selecting*): where one holds the pattern, its
  atoms; where several do, those molecules whole, "Select what holds it in
  3D: 5 molecules". A pattern that asks for a configuration is not looked for
  there, nor is a molecule of more than 3000 atoms looked through: said as not
  searched to the end, as a search stopped at its limit is ("at least").
- It is looked for once the keys have rested 120 ms, in a worker
  (chem/patternWorker), which keeps what it made of the page for the next
  text. Enter pressed before it is found selects as soon as it is.

**A ring by its size** (the maintainer). A group is typed by its
abbreviation; a ring's size has none, so it is typed as a number. In
Quick Add's field, a whole number alone from 3 to 20 (`RING_LEAST`,
`RING_MOST`) draws a ring of that many carbons, single bonds, as one undo
step (utils/ringBySize). It is no key and no template: the field is opened
as ever, and nothing is drawn before Enter. The number is read by the
reader that reads the field's text for the dictionary's molecules
(chem/resolve `ringReading`): a ring's size is an entry of the field's own,
its name, its formula and the number typed for it, offered and chosen as
the dictionary's molecules are. It is not in the dictionary
(lib/chem/abbreviations), which reads the labels on the drawing too: an
atom labelled 8 is no ring.
**The field adds the ring to what is selected:**

- **With a bond selected, Space twice, the number, Enter: the ring is fused
  on that bond** (the maintainer's rule). The bond is kept as it is - its
  order, its wedge - as one of the ring's sides, and the ring is regular,
  every side as long as it. The ring goes on the side of the bond that the other bonds at its
  ends crowd less (`crowding`): on a ring's bond, outside the ring; in a
  bay, on round the rings there. Where they crowd both sides alike - a bond
  of a zigzag chain, a bond alone - the side whose corners come least near
  what is drawn; where that is alike too, the side the pointer is on, else
  the upper one. The middle bond of a bay is crowded alike by the rings
  there on both its sides, one of them the inside of the ring it is in: the
  ring goes outside, into the bay, unless there is clearly more room inside,
  as in a macrocycle. The ring goes on that bond's own structure and on no
  other. A side is free where no corner comes within 0.3 of a bond of an
  atom of that structure, and a free side is taken before one that is not.
  Where neither is free, the ring closes on the atoms that stand at its
  corners, and a bond drawn already is not drawn again: a third ring fused
  in a bay closes on the second (phenalene's thirteen carbons), a ring on
  the bond of phenanthrene's bay brings two atoms (4,5-dihydropyrene), and
  the last of kekulene's twelve rings closes on both its neighbours. The
  side inside a ring the bond is in is never the one gone over to.
- **It never closes on another molecule**, which would make one compound of
  two. Where an atom of another stands at a corner, that side is not taken:
  the ring goes to the other where that would do as well, and where it would
  not, nothing is drawn and the field says *there is no free place for it
  here*. So what the ring makes of a structure does not depend on what
  stands beside it. (An atom led onto another by hand is bonded to it, as
  before: that is asked for.)
- **With an atom selected, Space twice, the number, Enter: the ring is
  joined to that atom** - a cyclo-n-yl - by a new bond, a bond long, where
  a bond out of the atom goes where there is room: out of a
  ring's atom, on the bisector of the widest room its rings leave
  (utils/ringsByHand `roomOutsideRings`, as a double-click draws one); out
  of an end atom, at 120 degrees from its one bond, as a bond drawn on from
  it goes, on the side with room - a chain goes on in its zigzag; where both
  sides are alike, the higher (`endWays`); out of any other, on the bisector
  of the widest gap between its bonds, up at 30 degrees from an atom alone.
  Never straight on from an end atom, nor within 15 degrees of it, however
  crowded the place: the atom between the two bonds would not be seen, and
  PhCH2CH2CF3 would read as PhCH2CF3. Straight on only where the atom is
  drawn straight through: the end of a triple bond (an alkyne, a nitrile's
  N+), and a metal ligands are drawn round (gold, mercury, palladium), as
  Clean-up draws them - an allene's end is no such atom. The
  ring, regular, every side a bond long, hangs from the new bond's end,
  straight on along it. It is joined there and nowhere else: it closes on no
  atom drawn, of another molecule or of the same one bent round to it. Where
  it would come nearer than half a bond to what is drawn, or cross it, the
  new bond is turned, 5 degrees at a time, no further than clears it
  (`waysOut`; an end atom's goes to its other side before it is turned) -
  first in that gap, to within 45 degrees of the bonds beside
  it, then in the atom's others. Where nothing clears it, it goes where it is
  freest; where it would lie on an atom drawn whichever way it went, it is
  not drawn: *there is no free place for it here*.
- **The same number offers a second ring there, with the atom itself in
  it**, under the first, taken with the down arrow or a click (the
  maintainer; Enter alone draws the first, as ever). It is named by what it
  makes: *Spiro ring of 5* where the atom is in a ring already, *Ring of 5
  with this atom* where it is in none, as on a chain (utils/grow
  `inRingAlready`). The atom gets two new bonds and is one of the ring's corners, so a five adds four
  carbons: on cyclohexane, spiro[4.5]decane; on a chain's CH2, a ring that
  carbon is then in. It can be typed too, *spiro 5*, wherever the atom is,
  and is then the one thing offered, under the same name. The ring is
  regular, every side a bond long, its middle on
  the middle of the room a bond out of the atom goes into, so its two bonds
  leave even angles on either side (utils/ringBySize `ringThroughAtom`).
  Where it would come within half a bond of what is drawn, it is turned
  about the atom, by steps of 5 degrees and no further than clears it; then
  it is tried in the atom's other rooms, and else goes where it is freest.
  It never closes on an atom drawn already, as a ring fused does: that
  would be another compound. Where it would lie on what is drawn wherever
  it went, it says *there is no free place for it here*.
- **It needs room for two bonds**, by the hydrogens the atom has: a CH2, a
  CH3, an NH2, an N+ or a P+ of two bonds, an SiH2 have it; a ring's carbon
  with a substituent, a piperidine's N, an ether's O have not. A neutral N
  is not made a cation for it: put the charge on first. Where the atom has
  room for one bond alone, the first ring is offered by itself and drawn
  with Enter as ever, and under it stands why the second is not: *Spiro
  ring of 5 · C has no room for two more bonds* (`fieldReadings`'
  `beside`).
- **An atom with no room for the bond is refused**: a carbon of four
  bonds, an O of two, a label for a group already bonded (`joinRefused`,
  by the hydrogens its bonds leave it - none left, no bond more). The ring
  is then not offered and not drawn: under the field, where its name would
  be, it says why - *cyclohexyl · C has no room for another bond* - Enter
  draws nothing, and the field stays (*A group typed in the field*, below).
  So too a bond whose end has no room: the ring fused on it would give that
  atom one bond more. A metal takes any.
- With nothing selected, the bond or atom under the pointer as the field
  opens is taken as one selected. With nothing under the pointer either, the
  ring is put down on its own at the pointer, **as Clean-up draws that ring
  alone**, by Clean-up's own layout (utils/quickAddSmiles `layRing`), so a
  Clean-up afterwards neither turns it nor moves an atom: a three with a
  corner straight down; a four to an eight regular, every side a bond long -
  a four and an eight with a side flat at the bottom, a five and a seven
  with a corner straight up, a six with two sides upright; a ring of nine
  or more as Clean-up draws a macrocycle, not always a regular polygon. It
  is laid out once for each size, off the drawing's thread: Enter pressed
  before it is closes the field all the same, and the ring is put down as
  soon as it is. It is never put over what is on the page, as nothing from
  the field is, and it is selected, as a SMILES drawn is. Where the pointer
  is not on the page, it goes where the field puts what it draws.
- Before Enter, the field names the ring under it as it names a molecule the
  dictionary has - its name and its formula, on the same chip, in the same
  row (QuickAdd `DrawAs`), an ion's formula with its charge, *chloride · Cl-*:
  *cyclooctane · C8H16* with nothing selected or a
  bond, *cyclooctyl · C8H15* with an atom, the ring then a group joined by a
  bond of its own - IUPAC's names, cyclopropane to cycloicosane (undec- for
  eleven, icos- for twenty). Fused on a bond, it still says the ring's own
  name and formula, not what the drawing becomes; a ring with the atom in it
  is said by its size alone, as that atom is the drawing's. Nothing is shown
  on the page before Enter, as nothing is for a SMILES or a label (the
  maintainer): the ring comes with Enter.
- Any other text is read as before: a number out of range, a SMILES that
  begins with a digit (*8C*), a name. Digits of either width are read alike,
  as an input method may type them. Quick Add opened by a double-click on
  empty space takes a ring's size in its field too, put down where the
  double-click was: named the same, nothing shown before Enter, and drawn
  by the same code (utils/quickAddSmiles `groupTyped`), however Quick Add
  was opened.

**A part of a PDB entry typed in the field.** With a PDB entry on the page
the same field takes a residue, a chain or a ligand of it by its name or its
number - HIS 57, chain B, HEM - and Enter selects it: docs/WORKSPACE.md,
*Selecting in an entry*, which also says when such a name comes before a
structure's.

**A group typed in the field** (the maintainer's rule). What a ring's size
does, any group does: typed in Quick Add's field, it goes on what is
selected by the one path a ring's size takes (utils/quickAddSmiles
`groupTyped`, `putDownGroup`), however Quick Add was opened, named under
the field before Enter and drawn with it as one undo step. On an atom or a
bond, that path is one call that touches nothing - the drawing, the atom or
bond, the text - giving the edit, or why it cannot be made (utils/grow):
the field reads by it as the text is typed and draws by it on Enter, and a
conversation's `grow` makes the same call (CONVERSATIONS.md, *To grow a
group or a ring*), so the two draw the same. A group is:

- a label the dictionary reads as a group, as a label on the drawing is
  read (chem/resolve, `resolve(text, "group")`): Ph, OMe, Boc, CO2Et, NCS,
  those its label grammar puts together, the chemist's own abbreviations;
- a SMILES with one "*", bonded by one single bond to the atom the group is
  attached by: *\*C(=O)C*, *\*c1ccncc1*;
- a ring's size (*A ring by its size*, above);
- with an atom selected, an element's symbol: Cl, Br - a carbon, C, is a
  methyl.

It is drawn out, its atoms and bonds, never left as a label (document
`joinGroup`, laid out as a label drawn out is, `expandAbbreviation`):

- **With an atom selected, the group is joined to that atom** by a new
  single bond from the atom the group is attached by - the "*"'s neighbour,
  a label's first atom - the bond going where a ring's would
  (utils/ringBySize `bondOutOf`: 120 degrees from an end atom's one bond),
  the group laid out on from it. On the end of a chain the group's own chain
  goes on in the zigzag, at the right end as at the left, up or down
  (utils/zigzag `onInZigzag`): an OMe's methyl, a CO2Me's O with its methyl
  rather than its =O, an acetyl's methyl; where it was laid out the other
  way it is turned over about the new bond, its configuration as it was. A
  CF3, an NMe2 or a ring has no one chain and is as it is laid out.
  Where an atom of the group would then lie on one drawn, and so read as
  bonded to it, the bond is turned as a ring's is, the least that lays none
  so.
  It is named by its name and its formula, the attachment not counted as a
  hydrogen: *phenyl · C6H5*, *methoxy · CH3O*, *SMILES · C2H3O*. A text
  that reads as a molecule too - CN, cyano and the SMILES of methylamine;
  C, a methyl and methane - offers the group first and the molecule after
  it, drawn on its own as before.
- **With a bond selected, only a ring is fused**: any other group is
  refused - *phenyl · only a ring is fused on a bond*. A molecule's name or
  a SMILES with no "*" is read there as before.
- **With nothing selected, the group is put down at the pointer** as the
  molecule it makes with a hydrogen where it would be attached: Ph is
  benzene, *Ph · C6H6*; OMe methanol; *\*C(=O)C* acetaldehyde - laid out,
  never over what is on the page, and selected, as a SMILES drawn is. One
  whose short name alone means another compound is that one, by its name:
  TMS is tetramethylsilane, the reference of an NMR spectrum
  (*tetramethylsilane · C4H12Si*); TES, TBS and TIPS are the silanes. A
  text that reads as a molecule too - a SMILES, CN; a name, DMF - is that
  molecule there, and an element's symbol alone is read as a SMILES, as
  before.
- With nothing selected, the atom or the bond under the pointer as the field
  opens is taken as one selected, as for a ring. A double-click opens Quick
  Add only on empty space with nothing selected, so a group typed in the
  field it opens is put down where the double-click was.
- **Where it cannot go, nothing is drawn and the field says why**: in the
  place of the group's name under the field, a quieter chip, dashed and
  nothing to press, says what was read and why it cannot go - an atom with
  no room, *methoxy · C has no room for another bond*; a group that is no
  ring on a bond; a SMILES with a "*" that cannot be read,
  *SMILES · The SMILES cannot be read: ...* - not a complex's formula with
  Cp* in it, which is the compound, or says what of it is not read
  (*Quick Add*). Enter then draws nothing, no
  name is looked up for it, and the field stays to be typed again.
- Nothing is said after it is drawn: the group drawn is what it did.
- A group drawn out by the field is the same atoms and bonds as one drawn
  by hand: a Clean-up afterwards may write a protecting group among them
  (Boc, TBS) by its label, as it does one drawn by hand.

**Symbols of residues** (the maintainer's rule; lib/chem/residueTable, the
one table of them). The symbol of an amino acid, a nucleoside, a nucleotide
or a sugar is read as the compound it names, in the field and on an atom: the
twenty amino acids, Sec, Pyl and those met beside them (Aib, Orn, Hyp, MeAla),
Ado to Urd and dA to dT, AMP to dTTP, Glc to Neu5Ac. The symbols are those of
the recommendations - amino acids and peptides (IUPAC-IUB, 1983; Pure Appl.
Chem. 1984, 56, 595-624), nucleic acids (IUPAC-IUB, 1970; Pure Appl. Chem.
1974, 40, 277-290), carbohydrates (IUPAC-IUBMB, 1996; Pure Appl. Chem. 1996,
68, 1919-2008) -, the structures Meno's own, each held to its formula and to
R or S at every centre.

- *The symbol comes first.* In its very letters, or all in small ones, it is
  read before what its letters put together would be: Cys and cys are
  cysteine, CyS stays SCy; Pro is proline, PrO OPr. The field offers the other
  reading after it. Two in small letters are the group first, typed so as meo
  and eto are: pro is OPr and ado OAd, the residue offered after it, and read
  on an empty place. The chemist's own abbreviation of the same letters comes
  before both, and so does what is no label put together: C is a methyl or
  methane first, cytidine after it; AG is silver.
- *Alone it is the free compound*, neutral. An amino acid is L, a sugar D but
  Fuc, Rha, Ara and IdoA, and D- or L- before it says the other hand; none is
  read before one with no centre (D-Gly). A sugar is drawn in its ring of six,
  as its name says, its anomeric centre not stated.
- *A hyphen is its bond.* -Cys is bonded by its N, Cys- by its C=O; -dA by its
  5'-O, dA- by its 3'-O; Glc- by its C-1. On an atom the field offers both
  sides of a bare symbol, by its N first, each joined there on Enter. A label
  typed on an atom, a list of R groups and a conversation offer nothing to
  choose from, so there Cys is not taken for either: Meno says it may be -Cys
  or Cys- (*Labels typed in place*, rule 3). Typed over an atom, "-" is the
  charge key; with such a symbol typed straight after it on the same atom, it
  was the symbol's hyphen - "-", C, y, s is -Cys, with no charge, and one undo
  takes back both; so too where another hyphen follows the symbol, whether
  the whole is read or stays as words (-Phe-OMe, -Phe-Ala). One bonded one way only is that
  group: Glc, MePro. Two are not: Xyl, also written for xylyl, is the sugar's
  group only as Xyl-; and Rib, Ara and Fru, whose ring where they are bonded
  is not said, are read as compounds alone.
- *An amino acid's other end* may be written after it where it is bonded by its
  N: -Phe-OMe is its methyl ester, -Ala-NH2 its amide, -D-Phe-OBn the other
  hand's benzyl ester; any group Meno reads that is bonded by an O, an N or an
  S, and OH (`residueParts`, `residueEnded`). -Phe-Me and -Phe-NO2 are not
  read. Its figures are set as that group's own are.
- *One of two is not chosen*: Asx is said to be Asp or Asn, Glx Glu or Gln,
  Nal 1-Nal or 2-Nal. Xaa is nothing.
- Drawn as a label it is one word, its figures no counts and its hyphen no
  charge, and it is never turned round.
- A line of them is a peptide, in the field (*A line of residues*, below). On
  an atom's label it is words.

**A line of residues** (the maintainer's rule; lib/chem/peptideLine, read
through chem/resolve as every text typed is). A peptide typed in the field is
put down as its structure: H-Ala-Gly-OH, Boc-Ser(tBu)-D-Phe-OMe,
cyclo(Ala-Gly). It is one of the field's rows, by the line with both its ends
and its formula (a long one as *Peptide of 30 residues*), and on Enter is put
down from its SMILES through the door a SMILES typed goes through: laid out as
Clean-up lays it, so that Clean-up after it moves nothing; one step to undo.

- *From the N end to the C end.* An end not written is H at the N and OH at the
  C=O. At the N end may stand any group Meno reads that is not bonded by an O or
  an amine's N (Boc, Fmoc, Z, Ac), at the C end one bonded by an O, an N or an S
  (OMe, NH2, OPfp). NH2-Ala-OH is refused: the free N is H-.
- *A residue* is a symbol of the table, L but where D- is written, with Me
  before it for a methyl on its N. In brackets after it stands a group on its
  side chain: in place of an H on Ser, Thr, Tyr, Hyp, Hse, Cys, Hcy, Pen, Sec,
  Lys, Orn, Dab, Dap, Asn, Gln, Arg (its NH2), His (its N-tau) and Trp (the
  ring's N), and in place of the OH on Asp and Glu, so written with its O:
  Asp(OtBu). The places are the table's (`Residue.smiles`).
- *A line in the brackets* is bonded by its N on Asp and Glu and by its C=O on
  the others: glutathione is H-Glu(Cys-Gly-OH)-OH.
- *cyclo( )* joins the last C=O to the first N; it has no ends, and two residues
  or more. cyclo(-Ala-Gly-), with the hyphens of that bond, is the same.
- *Never a guess.* A symbol that is not known refuses the whole line and is
  named under the field; so is D- on glycine or Aib, and Asx, Glx and Xaa, which
  say no one compound. Enter then draws nothing. The text may still be looked up
  as a name where a plugin does that: Glu-urea-Lys is one. A word with small
  letters that spell a residue (pro-drug) is no line.
- *In one-letter symbols* (the twenty of the genetic code, two capitals or
  more) a line comes after whatever else the text is - a SMILES, a group, a
  reagent, a nucleotide - and first only where it is nothing else: CCCC is
  butane, then four cysteines; GGGG is tetraglycine; HEM is haem b
  first, FAD, FMN, NAD, PLP and SAM each the cofactor, as ATP is
  (lib/chem/reagents; TPP, which three compounds are called, is none); TIPS is the silyl group
  first. Where a plugin looks names up, that row is the one chosen at first
  beside such a line alone: DTT, GSH and DDT are names to nearly all who type
  them, and the line is a click or an arrow key away (`fieldRows` `first`).
  Beside a SMILES it is offered from four letters on, so that no row
  comes and goes at the CC every SMILES begins with.
- *Copied out of a PDF*, a line's hyphens are often others: the hyphen U+2010,
  the one no line breaks at, the figure dash, the en dash and the minus are
  each read as "-" (`hyphened`), in a line and in a residue's group
  (-Phe-OMe).
- *With its acid* (lib/chem/peptideSalt), before the line or after it with a dot
  between them, or after it with a space - HCl.H-Phe-OMe, H-Phe-OMe·HCl,
  H-Lys-OMe·2HCl, H-Phe-OMe TFA (salt) -, it is their salt: an ammonium, an
  imidazolium or a guanidinium, and the anions beside it. The acids are HCl,
  HBr, TFA, AcOH, TsOH and MsOH. Written with fewer of the acid than it has N
  that take one up (H-Lys-OH·HCl), which N does is not said, and the acid
  stands beside it whole; with more, or with no such N (Boc-Ala-OH·HCl), it is
  refused, and why is said.
- *Pasted alone* a line is words, one in one-letter symbols too (RGD, GGGG)
  where it is nothing else; *Draw as structure* on their menu draws it. One with a
  single letter in it that is no atom's (CCQ) is a SMILES with a slip in it.
- A hyphen after the last residue, while the line is typed, is passed over. A
  line is put down on its own, never joined to the atom the field is aimed at.
  An S-S bond is drawn between the two S after it is put down.

**A template's name typed in the field** (quickAddSmiles `fieldReadings`,
utils/quickAddSmiles `templateTyped`, `putDownTemplate`; what a template is:
*Templates*, below). Offered under the field by its name and formula, and
put down on Enter as it was laid: whole, on its own, at the point aimed at,
or beside what is there, selected, as one undo step.

- Typed as the template was named, it is the first row, with whatever else
  the text is after it: a pincer named PNP, then the SMILES of those three
  letters. The name a chemist gave a drawing is taken to mean that drawing.
- Typed in other capitals, it comes after what else the text is, so that a
  template named "ph" never stands before phenyl: Ph is a group by its
  capitals. Nothing else read, it is offered in any capitals. A letter of
  the other width, from an input method, is the same letter.
- Before a common compound of that name (docs/CTFILE.md, *Common compounds*)
  it comes in any capitals: "cholesterol" is the chemist's Cholesterol, then
  Meno's.
- With an atom or a bond selected, or under the pointer, it is put down on
  its own too, as a molecule's name typed there is, and nothing is refused:
  a template says nowhere which of its atoms would be joined.
- Where a plugin looks names up, that row stays after it.

**Quick Add** (the maintainer, 2026-10-08). A double-click on empty space
opens, up and to the right of it, what can be put down there, each an
icon - named as the pointer rests on it - and none in words. A key typed
with none of them chosen opens the SMILES field with it (2026-11-14: a
first-time chemist types, and nothing happened): its letter is the field's
first, the caret after it; from an input method the field opens for it to
compose in. Under the field, one line says where chemistry stands while it
is not ready, in the words the chip at the workspace's corner says it in
(one phrase for both, `chemistryStep` in Workspace/quickAddSmiles): the
step its set-up is at - "Setting up chemistry: downloading <plugin> (42%)."
as its files come, how far where that is reported, rounded, "Setting up
chemistry: setting up <plugin>'s environment." as that is set up - and
"Starting <plugin>." as it starts. A SMILES typed meanwhile waits for
none of it: Meno reads it itself. Each line under the field -
this one, what the text is drawn as, what went wrong, an offer, the
compounds found - comes and goes in the rows' short ease, the card growing
and shrinking down from the field, which stays where it is; where a plugin
looks names up, what the text is drawn as, once there, stays from key to key
until the field is emptied, so the card keeps its height while typing.
The icons: a bond
(across at 30 degrees, as a chain from empty space begins), a chain, a
SMILES, text and an arrow (*Arrows* below); then three groups, each with a
small mark at its corner, each opening a row of its own below the first,
with no heading (the maintainer, 2026-10-29, layout A): *Scheme* - a "+",
an electron-pushing arrow (from the first atom or bond pressed,
*Electron-pushing arrows* below), an arrow between atoms (from the first
atom pressed, *Arrows between atoms* below), a table (*A table* below), a
catalytic cycle, an orbital
(its icon opens a row of the kinds, *Orbital lobes* below), a slide of what
is seen (docs/PRESENTING.md) and a print frame, A4 standing, or a journal's column (docs/PRESENTING.md, *Print frames*) - *Projections* - the chair (below) - and *Marks on the page* - a rectangle, an
ellipse and a line, each drawn from where the double-click was by a drag
from its icon, or traced with the button up until a click
(docs/PRESENTING.md, *Shapes*), and *Pen*, its card opened, to write by
hand with the mouse or the trackpad (docs/PRESENTING.md, *Handwriting*;
a pen writes anywhere, always). What is in a group's row is put down as
the first row's is. Opening a row closes any other below the first; each
opens and closes in a short ease, and nothing of which was open is kept
for the next time Quick Add opens. A choice puts it down where the
double-click was; Escape, a press elsewhere or a turn of the wheel closes
it - but not while a question is asked over the window (a "List the
plugins online?" or a "Download <plugin>?" asked from its SMILES field): the
press, the wheel and Escape are the question's, and Quick Add stays open,
with what was typed in it, for the answer (`quickAddLeave`). Going, it does nothing more as it fades - nor does the right-click
menu: an icon double-clicked put its choice down once, not a second time
on the first (theme/leaving.ts) - and a press elsewhere as it fades is
the next thing done, not one to close it. It opens as the second click's button comes up: a third click asks
for nothing more (the chain is Quick Add's own since 2026-10-10 - before,
Quick Add waited 0.28 s for a third click that would draw one, and the
maintainer found it slow). *Chain* begins one where the double-click was,
led by a drag from the icon or traced with the button up - the icon
double-clicked too: the second press, as the trace begins and where it
began, is not the click that ends it (`traceEndedBy`, utils/press;
before, it ended the chain at its first bond). *SMILES* opens a
field below the row: Enter draws what is typed there, read by Meno's own
reader and laid out by its engine, centred where the double-click was, its
rings level there (above), and selected, as a paste is - no plugin set up, started or asked for it, the
first time as every time. Text after a space is refused there, naming
it, as a field a person types in refuses it (FILE-IO.md, item 13 of *What
is unclear today*) - but for the block between bars that is part of a
SMILES, `|&1:1|` (FILE-IO.md, *The block between bars after a SMILES*). What went wrong is said under the field, in the
reader's words about the SMILES itself, and the characters at fault are
selected in the field, to be typed over - a
formula written for it (each element once, a count after one; a SMILES
for a halide of one atom then given - "a SMILES for it is
Cl[Sn](Cl)(Cl)Cl" for SnCl4, a salt of groups 1 and 2 as ions,
"[Mg+2].[Cl-].[Cl-]", where as many halogens as its charge), a
ring left open (and which: "1 is opened and not closed"), a ( or [ not
closed, a symbol that is no element, an element written without its
brackets ("Na is written in brackets: [Na]"; Co, Cs, Pb too, read as
an atom and an aromatic one), an H written as an atom ("H is left out of
a SMILES"), an atom with more bonds than it can take (which, with its
charge: "its 1st atom, O-, has 3 bonds, more than it can take"), an
aromatic atom in no ring, an aromatic ring that cannot alternate, a mark
on an atom that keeps no configuration ("an N of three neighbours keeps no
configuration of its own"). A text that is a name with a slip in it more
than a SMILES with one ("benzaldehide", "4-nitrobenzaldehide":
`utils/readsAsName`) is said to be no name Meno has - "Meno has no compound
by the name “benzaldehide”." - and nothing in it is selected. Nor is a
complex's formula a SMILES with a slip in it: its parts are read in any
order - [Cp*RhCl2]2, [RhCp*Cl2]2, [RhCl2Cp*]2 -, the star of Cp* being no
place to join a group at, and of one that is not read the field says which
part is not ("Meno does not read “Xq” in this formula."), or, where each part is, that it has no compound of them together
(`lib/chem/formulaNotRead`). A formula is told by a metal with more than
itself round it, written with counts or in brackets, no bond of a SMILES nor
an atom in brackets of its own in it. Each is said the same when
pasted on the page, after "Paste failed:" (`chem/fromClipboard`), but a name
the dictionary has, which is drawn, or set as words (*Copy, cut and paste*),
and one that is a word of a scheme's conditions - reflux, overnight, then,
workup, work-up -, which is set as words (`lib/chem/conditionWords`, the one
list of them): more than
half of its letters are in words, in which some letter is no atom's, and it
has nothing that only a SMILES is written with, as "=" or an atom in
brackets. CCQ is a SMILES with a slip. Where Meno's engine cannot lay out a SMILES
its reader reads, "It could not be laid out." is said under the field. A
plugin chosen for SMILES in Settings reads and draws it in Meno's place,
and why it did not is said there by its name - but of a name with a slip,
which is no SMILES to either, that Meno has no compound by it. Where a plugin,
or what runs it, fails - one that looks a name up, or one being set up -
the words say what could not be done and what truly can be, by what kind
of failure it was (lib/plugins/failureSaid `failureKind`): no answer in
time, or the plugin stopped - "<plugin> did not answer. Try again."; the
plugin answered that it could not - "<plugin> could not look this name
up.", nothing asked again; its set-up not whole - "<plugin> could not be started: its set-up
is not whole. Remove it and add it again in Settings, Plugins." (removing
it takes its environment away; adding it makes it anew); the network off
or not allowed - "<plugin> needs the network; Meno is offline.", as the
look-up row says it; anything else - that it could not be done, and
"Meno's log, in Settings, General, can be sent with a report." The same
words where a plugin is not added, in Settings, Plugins, and on the first
start's card. Meno's log is told which plugin, where and what kind of
failure ("Meno: Sketchkit: start failed: outside.") - never the words
the failure came with, which may name a file. A compound found by its
name whose service gives its SMILES is read by Meno's reader as a SMILES
typed is, text after a space ignored, and one it refuses is said in the
reader's words. A molecule the dictionary has - a
reagent, a formula read by rule, a ligand bound only by pairs it lends:
DMF, Et3N, PdCl2, THF, typed as written or in small letters (dmf,
et3n), as a label is given its case on the canvas; a formula in capitals
(ET3N) is not, its elements' case being what it says; or a compound by its
name, in any case (`lib/chem/compoundNames`: water, ether, Acetic acid,
tetrahydrofuran, which is THF; the plain alkanes, methane to icosane; and
the common compounds of docs/CTFILE.md, oleic acid, menthol, caffeine); or a small molecule whose formula is a
group, or nothing, on an atom - CO2, SO2, SO3, CO, NO, NO2, N2O, N2, O2,
CS2, N2H4, NH2OH, and NH2NH2, H2NNH2, H2NOH (`lib/chem/labelOnBonds` `moleculeAlone`), in small letters too where a digit
says that it is a formula - is drawn from the
dictionary, as the canvas draws its label out, with no plugin asked; its
name - or, for a formula, its label - and formula are said under the
field as it is typed (a label that is the formula itself, PdCl2, once). Where the text is that and a SMILES too, both are offered there, the compound
first where chemists write it so (`lib/chem/compoundNames`
`writtenForCompound`): CO and NO, the gases, before methanol and
hydroxylamine; NBS, NCS, NIS, PCC, CSI, BPO, BOP, BOP-Cl and CBS, which the dictionary
has; a cyanogen halide and two halogens (BrCN, ICl). NOCl, NOBr and NOF are
the nitrosyl halides alone, the SMILES of their letters not offered
(`lib/chem/labelOnBonds` `formulaAlone`). Any other formula
read by rule comes after the SMILES (ClOI). Enter draws the one chosen, by a
click or the up and down arrows; never one of them without the other
shown. A SMILES alone is drawn as before, nothing said under it. A word -
letters alone, small but for the first - is never read as elements and
groups in a row: nearly every word can be cut so, water into W, At and Er.
It is a formula only where chemists write that one in small letters
(`wordNoFormula`: nacl, naoh, meoh, tbscl; NACL and MEOH too), or it is a name
or a label the dictionary or the chemist has; nor is it a group put down on
its own (no, bath), though on an atom "no" is NO as a label typed there is
(*Labels read as they are meant*, rule 8, says which words are none there).
Letters typed as a formula is written are that formula. Of a text that is
plainly no SMILES - rt, 10%, 80 - typed for an atom or a bond, no fault of
a SMILES is said, but that no compound is named so
(`utils/looksLikeSmiles` `plainlyNoSmiles`); at a point or over an arrow it
is set as words (*Words typed in the field*, below). An
aromatic SMILES that cannot be given single and double bonds as written
is refused wherever it is typed, never read by adding an H nobody wrote:
c1cccc1 (cyclopentadiene's ring written aromatic), c1ccnc1 (pyrrole
without its [nH]), c1cncn1 - "its aromatic ring of 5 atoms (1, 2, 3, 4
and 5) cannot have alternating double bonds: is a charge or an H
missing?" (lib/chem/kekulize `aromaticRefusal`). A ring carbon written as a cation
or an anion with its H, [cH+] or [cH-], has its three bonds and takes no
double bond - never a fourth bond at the C+ - so where the rest of its
ring cannot alternate, it is refused, saying where to look:
c1cc[cH+]cc1 - "its aromatic ring of 6 atoms (1, 2, 3, 4, 5 and 6) cannot
have alternating double bonds as written: atom 4 is written with an H
and a charge, which leave no room for a double bond" (the phenyl cation
is c1cc[c+]cc1; a tropylium's c1cccc[cH+]c1 is read). A bond written with no symbol between
two aromatic atoms is aromatic only in a ring of aromatic bonds: one that
joins two rings - a biaryl written c1ccc(nc1)c1ccccn1, without the "-" -
is single, and each ring is read as its own. A bond written aromatic
outside any ring (":") takes a form of single and double bonds as
one in a ring does, each atom by the room its valence, its H and its
charge leave (lib/chem/perception/kekule): CC(:O):O is acetic acid, one
C=O and one OH, never ethane-1,1-diol; C[N+](:O):[O-] is nitromethane;
OP(:O)(:O)O is phosphoric acid. A sulfone written CS(:O)(:O)C and CO2
written O:C:O, each needing two double bonds at one atom, are refused.
An atom whose H is written in its brackets has its valence fixed by
what is written: CC(:N):[NH2+] is the acetamidinium, its [NH2+] taking
the C=N. Where more than one end may take the one double bond a centre
needs, it goes to O first, then S and Se, then N, then C: CC(:O):N is
acetamide, never the imidic acid; CC(:S):N is thioacetamide; NC(:O):N is
urea. Between two of one element - an amidine's two N - Meno draws one
form, the same however it is written, with no claim of which is the
more stable.

**Words typed in the field** (`utils/wordsTyped`) are set on the page from
it, as text there or as an arrow's, in one step to undo, and selected: the
field, and what it reads a text as, are the same.

- *Over an arrow* - the one selected alone, or, with nothing selected and
  no atom or bond under the pointer, the one the pointer is on, read as the
  field opens (`arrowAimed`, `quickAdd.arrow`), or the one double-clicked,
  where Quick Add opens as it does on empty space (`clickedOn`,
  components/Arrows2D) - any text is that arrow's
  words, offered as *Text over the arrow*: "(5 mol%), 80 C", which nothing
  else is, alone; and before what else a text is, K2CO3, THF, DMF or
  toluene, whose structure is the row under it, taken with the down arrow
  or a click, for over an arrow a reagent's words are words. After it stand
  only the words of a text that is a SMILES and nothing else, which is a
  step put in there (*A step put in*, below), and of a template's, an
  orbital's or a chain's name.
- They go over the arrow, or its longest stretch, beyond the words there,
  on the side up the page, an upright arrow's left (`justOver`,
  `captionPlace`), and are that arrow's from then on as words put down by
  it are: one drag, cut or delete of them alone takes them alone.
- *Of several heads* they go by the line of one (`headAimed`): the head on
  whose own line the pointer is; with the pointer elsewhere, the head
  whose line was clicked last (`clickedHead`); and by the shaft, where that
  was pointed at or clicked, or no line of the arrow has been since its
  heads were added to or one taken away. The lines are those seen, drawn
  out for the words there (*An arrow is drawn as long as its words*). It is
  one rule for all that puts words by an arrow: Space twice, the arrow
  double-clicked, *Add text*, words pasted with the pointer on it
  (`pastedOver`), and words dropped by it, dragged on the page or out of a
  PDF (`placeBy`), which go by the line they are let go nearest, over it or
  under it.
- *At a point* only a text that is plainly no structure is offered so, as
  *Text*: a condition's word (`lib/chem/conditionWords`), an amount - 10%,
  80 C, 5 mol% -, or several of these, and reagents the dictionary has
  among them, set apart by spaces or commas (`plainlyWords`); and a group's
  ion, with its counterion or without - NMe3+, N2+, NMe3+ Cl- (`ionOfGroup`) -,
  whose atom at the bond would have an electron unpaired nobody wrote. Another
  group typed there is drawn whole, an H where its bond was: Ph benzene, TES
  triethylsilane - but TMS tetramethylsilane, which it means alone, there
  and as an atom's own label with no bond (`utils/grow` `groupRead`,
  lib/chem/labelOnBonds `nameAlone`). TIS is triisopropylsilane first and
  the peptide of those letters after it; TiS, a metal's formula as it is
  written, is no name in other letters. A name with a
  slip in it, and a SMILES with one, are said to be so, as ever.
- Written as words typed on the page are (Settings, *Write words on the
  page as they are meant*): 60dc is 60 °C.
- *Add text*, on the arrow's own menu under *Add a head* and *Add a
  reaction step*, opens the caret over it.
- **Typed with the arrow chosen** (the maintainer, 2026-12-27; `begunOver`),
  as a letter typed with an atom chosen is its label: with one reaction
  arrow chosen and nothing else, a letter, a digit or a sign opens the words
  *Add text* opens, what was typed in them already, and they are written on,
  kept and let go as those are. New words, then, beyond any the arrow has on
  that side, never on them nor on in them (`captionPlace`); of several
  heads, by the rule above, the pointer's place read as the key is pressed.
  Begun past the canvas's edge, the view eases to their caret, as for a
  label. The key is heard where a label's is (`LabelTyping2D`), and read as
  a label's is with an input method on, by the key pressed (`wordsKey`): R
  is r, a capital with Shift, and a digit or a sign that has a key of its
  own is that; one typed with Shift is what the input method gives, and
  where it says nothing, nothing. A sign typed with Option on a Mac, or
  with AltGr, begins them as any other: by what the key gives, an input
  method on or not. A label takes its first key by the same rule
  (`mayWrite`), a letter or a "(" alone.
  Keys with a meaning of their own keep it: Space, twice for the field;
  Delete, Enter, Escape and the arrow keys; every key with Ctrl, ⌘ or, but
  on a Mac, Alt;
  with the pointer on an atom, a letter or a "(", which is that atom's label, and
  + and -, its charge; with it on an atom or a bond, 1, 2 and 3 (*Bond
  keys*). A key held down begins words once. Nothing is begun with
  more than the arrow chosen, nor over a dipole arrow, which is drawn by a
  molecule, an electron-pushing arrow or one between atoms; nor with a
  field or Quick Add open, the pen in hand, a gesture under way, or in a
  talk, whose keys are its own. A menu open shuts, as for a label.

**The hydrogens an atom carries that are not drawn** are counted by the
lowest valence its element takes at or above its bonds to non-metals, as
connection tables and SMILES count them: P 3 or 5; S and Se 2, 4 or 6;
a charge shifting each as it moves the electrons (lib/chem/perception/
hydrogens `implicitHydrogens`). So a P(=O) with two groups carries one H
(diphenylphosphine oxide, dimethyl phosphite HP(=O)(OMe)2), and a CH3S(=O)
one; triphenylphosphine oxide, DMSO, a sulfone, PPh3 and a
methyltriphenylphosphonium carry none. A bond to a metal does not lift
the valence: a phosphine on a metal (Pd(PPh3)4's P) is P(III), with no H.
A MOL file Meno writes says so: such a P, S or Se is given the valence
Meno counts (its V2000 valence field, V3000's VAL), so that no reader of
the file - a plugin asked for the structure's SMILES, a program it is
opened in - lifts it by a rule of its own (lib/chem/molWriter
`metalBoundValences`). In 3D, where its hydrogens are all atoms, its
valence is its bonds.
**A ring, a chain or an alkene bound to a metal face-on** has the
hydrogens of the ligand it is, however it is drawn
(lib/chem/perception/faceOn): ferrocene is C10H10Fe drawn with a line
from the iron to each of the ten carbons, solid or dashed, its rings with
their double bonds, with single bonds alone or as the ions, and drawn with
one line to each ring's centre. The metal is bound to the ligand's
electrons, not to each atom: a line to an atom with a double bond, a
charge or an unpaired electron of its own takes nothing of that atom's
valence, and an atom with none - the fifth carbon of a cyclopentadienyl,
an allyl's end - shares one electron with the metal, once, however many
metals the ring is on. A boron has none to share, all three of its
electrons in its bonds: a borole's B-H on an iron keeps its hydrogen. The
N, P, As or Sb of a five-membered ring bound by all five of its atoms - a
pyrrolyl, a phospholyl, an arsolyl, an imidazolyl, the ring of an indolyl
or a carbazolyl - has no hydrogen however the bond is drawn, its third
bond the metal's: azaferrocene is C9H9FeN by lines, dashes, arrows or a
bond to the ring's centre. A pyrrole keeps its N-H where the drawing says
so: its H drawn, NH typed, or bound by its four carbons alone. One with
three bonds already, N-methylpyrrole's, gives its pair and has no bond too
many. In a ring of another size (1H-azepine) the drawing does not say
which: a plain line to the N is its third bond, a bond to the centre or a
lent line leaves it its hydrogen, kept where Clean-up makes one of the
other (chem/eta `valencesKept`), and *Check structures* says that it is
open. The metal is any metal: magnesocene and cyclopentadienylthallium are
read as ferrocene is. Read so:
- three or more atoms joined to one another, each with a single line to
  the same metal. An aryl, an alkyl and a cyclopropyl have one line and a
  metallacycle's two ends are not joined: these keep the hydrogens their
  bonds leave them;
- the two carbons of a C#C, and those of a C=C on a transition metal where
  the drawing says that it is an alkene. By its valences a C=C with two
  plain lines is the complex of an alkyne, a cyclohexyne or a benzyne, and
  stays as it is drawn on every metal: (Ph3P)2Pt(PhCCPh) has no hydrogen
  on the two carbons. It is an alkene where its lines are dative or dashed;
  where a hydrogen drawn, typed (CH) or stated on a carbon of it is one
  more than an alkyne's complex leaves it; where its two groups lie on
  opposite sides of it (trans-stilbene, dimethyl fumarate) or a wedge or a
  hash starts at one of its carbons; where a carbon of it has two groups,
  or neither has any (ethylene, Zeise's anion); or where its ligand is
  bound to that metal face-on elsewhere too, by a second C=C
  (cycloocta-1,5-diene, norbornadiene) or by three atoms or more. Clean-up
  keeps the hydrogens it had, its carbons stating their valence where the
  groups are put on other sides (chem/eta `alkenesKept`). One line to the
  middle of the C=C is the alkene's as well. On two metals, with both
  carbons on both, it is an alkyne across them, each carbon with one bond
  to the two together (Co2(CO)6(HCCH) has its two hydrogens); with one
  carbon on the other metal as well, a vinyl (mu-CH=CH2). *Check structures* says that a
  C=C was read as an alkyne complex where it may have been meant for an
  alkene, and how that is drawn. Two carbons joined by a single bond are a
  metallacyclopropane's, their hydrogens as drawn.
So a ring's carbon with its line to the metal has room for one group more
(a ring joined to it, *Chain from here*), and one with its group is not
ringed for a bond too many. A valence a file or a SMILES states counts the
bonds as they are drawn, such a line one: a [CH] of five bonds keeps its
one hydrogen, and an iron's valence of ten its ten lines; a pair a carbon
lends a metal, by a dative or a dashed line, counts none there.
A MOL file Meno writes says these hydrogens to a reader that knows nothing
of the rule and takes each line for a bond (lib/chem/molWriter
`statedValences`): where that reader's own count would give another
number, the atom states its valence - three on a carbene's carbon with a
plain line to a silver and four on the phosphorus of Me3P-BH3, each read
with a hydrogen otherwise (*A pair lent by a plain line*, below); five on a
ferrocene's carbon with its double bond, its line and its hydrogen, which
reads as a carbon with no hydrogen otherwise (C10H2Fe), and three on the
fifth carbon of a ring bound by one line to its centre, which reads as a CH2
(C10H12Fe). A charge, an unpaired electron and a valence already stated are
written as they are.
A dative bond, drawn as an arrow from the atom that lends its pair,
takes none of the donor's valence, and two of the valence of the atom it
points into - unless that atom has an empty place for the pair: B, Al,
Ga, In, or a metal donors coordinate (lib/chem/perception/hydrogens
`valenceOrder`). So Me3N→O is drawn with an O and no H, an N-oxide's O
as Me3N⁺–O⁻ has none, and Me3P→S with an S; H3N→BH3 keeps all six
hydrogens, and a Pt keeps its ammines' three each. A carbon at either end
- a carbene's, CO's, an ylide's Ph3P→CH2 - takes two, as before.
**A pair lent by a plain line** counts as the arrow would, where the
drawing says that the line is one (lib/chem/perception/plainPair, the one
rule that the hydrogens, the labels, the files and the mark for too many
bonds ask):
- a ring's carbene carbon on a metal: a carbon in a ring between two
  nitrogens, or between a nitrogen and an oxygen or a sulfur, with one
  line to a transition metal and no other bond, has no hydrogen. (IMe)AgCl
  drawn with a plain line from the silver to the ring is C5H8AgClN2. Read
  as drawn, with its hydrogen: such a carbon on lithium, magnesium or any
  other main-group metal, a carbon between two sulfurs
  (2-lithio-1,3-dithiane) and one between a nitrogen and a carbon (an
  alpha-amino alkyl on copper). A 2-metallated thiazole, pyridine or
  imidazole drawn with its C=N has four bonds at that carbon already;
- an adduct of boron, aluminium, gallium or indium: uncharged, with one
  bond more than its three, it holds one of them by its donor's pair, and
  the donor has the hydrogens it has alone. Me3P-BH3 is C3H12BP, Me2S-BH3
  C2H9BS, H3N-BF3 BF3H3N. The donor is the atom whose other bonds are
  already all it takes (the ether's oxygen, the tertiary amine's nitrogen
  among three amides), else a ring's carbene carbon, else the nitrogen or
  phosphorus, and then the oxygen or sulfur, with the fewest other bonds:
  B(OMe)3 on an amine holds the amine's pair. Where two are alike in that,
  as in B(OH)4 drawn with no charge, each keeps the hydrogens its bonds
  leave it. A boron's own hydrogens count among its bonds where they are
  drawn or its valence is stated, as a SMILES's [BH3] states it; a B alone
  at the end of a line is a BH2, and no adduct.
  Written as two labels, PMe3 and BH3 on the two ends of a bond, typed in
  either order, it is the same compound: each label is read on the bond as
  it is drawn, BH3 with its three hydrogens on a plain bond, and the bond
  then lends the donor's pair, so the valence the boron states counts one
  bond fewer (lib/chem/perception/hydrogens `takenByLine`). The page, *Expand
  abbreviation*, a MOL file and the count of atoms *Clean up* keeps by all
  do so. Written with its charges, as in a SMILES, the bond counts at both
  its atoms again (chem/identityOf `lentFormDrawn`).
**How a bond is drawn says nothing of whose its electrons are.** A wedge, a
hashed wedge, bold, bold dashes, a wave, dashes and plain width again are
given to a bond that lends a pair as to any other, by its menu, by the key 1
or a click, to several bonds at once, by a conversation's `set`, and it lends
its pair on: [Co(en)3]3+ with two wedges and two hashed wedges has its six
NH2, and is the compound it was in SMILES, in a MOL file and by its identity
(lib/chem/perception/lentBond `pairKept`, document `updateBond`). Only two
kinds a person chooses say whose the electrons are:
- *Dative bond* makes a bond an arrow. A line that lends already becomes the
  arrow from its donor, whichever end it was drawn from; any other bond, one
  from the atom it was drawn from.
- *Single bond* makes an arrow a bond of its own, and so does the key 1:
  Pt-NH2 of Pt<-NH3. On a line that lends, a wedge among them, it takes the
  look away and nothing more: a chemist who wants the wedge gone has the
  NH3 they had. To make such a line a bond of its own, choose *Dative bond*
  and then *Single bond*.
An arrow made a wedge, or given another of these looks, which no arrow is
drawn with, is the line that lends the same pair. One to an atom with no empty
place for the pair (Me3N→O, Me2S→O) has no such line, its O would have
hydrogens: it is the bond with its charges, Me3N⁺–O⁻, as Meno writes it. A
bond made double or triple lends nothing. On the page a wedge that lends is
told from one that does not as a plain line is, by the hydrogens at its donor
(NH3, NH2), and by nothing else: a bond to one atom is drawn as a plain
single bond whichever it is (IUPAC 2008, GR-1.7.1).
A file written before this rule is read by it as well: its drawing is the
same, and its hydrogens are counted as it is opened. An atom of it that
states its valence keeps the hydrogens that states.
The elements that carry hydrogens they are not drawn with: B, C, Si, Ge,
N, P, As, Sb, O, S, Se, Te and the halogens to I, by their standard
bonding numbers (IUPAC 2013, P-14.1.2) - "As" alone is AsH3, "Te" H2Te,
"Ge" GeH4, As and Sb taking 3 or 5 as P does, Te 2, 4 or 6 as S does.
Sn, Pb, Al, Ga, In, Tl, Bi, Po and At carry none unless one is written:
they are drawn with fewer bonds and no hydrogen (SnCl2, PbCl2, AlCl3,
Bi3+), and a hydrogen written on one (Bu3SnH, an Al-H) is kept and
counted. An As, Sb, Ge or Te drawn bonded only to metals (a bridging
arsenide or telluride) carries the hydrogens its bonds leave, as a
phosphide or a selenide does; say "none" there by its charge.
Where no such form closes them, the SMILES is refused, never read by
adding an H: CN(:O):O - "its bonds marked aromatic outside a ring (atoms
2, 3 and 4) have no form with single and double bonds: is a charge
missing?" (`outsideRingRefusal`). It errs on the side of refusing: a lone
C:O between two atoms that both have room - oxalate written
[O-]C(:O)C(:O)[O-] - and a chain marked aromatic throughout (C:C:C:C)
are refused, though one form would close them; write their double
bonds. Where such a bond is read and not refused - from a file - a lone
one between two atoms that both have room is read as single for now.
**A name looked up** (where plugins fill *A structure found by its name*,
PLUGINS.md *Roles*; the icon is then named *SMILES or name*): where one or
more of them takes the text - each says what names it takes, English or
Japanese, say (PLUGINS.md, *A name is looked up at every plugin that takes
it*) - one more row is offered under the field, last - `Look up "aspirin"
at` the services that take it, by their plugins' names, "PubChem" or
"PubChem and …" - and first only where nothing else reads the text. Every
plugin that takes it is asked, at once, and every answer waited for: none
is chosen over another, and a plugin that takes nothing of it is asked
nothing. A dictionary on this computer (a plugin that fills *A structure
found by its name, in a dictionary on this computer*) is asked before any
service: a compound it has by that name is drawn, or several offered, and
no service is asked - nothing goes out, and no question is put; where it
has none, the services are asked as they are without it. The row says so:
`Look up "aspirin" in` the dictionary, `then at` the services. That it had
none is said only where nothing was found anywhere; a failure of its own
is said, and the services asked all the same - as they are where it is
taken away while the field is open. The
rows stand on one line, always, and the card is made as wide as their words,
eased, as far as the canvas goes (utils/readingsWide): each is read whole. Of
a long text typed, a part alone is kept in the lookup's quotes, with an
ellipsis, the words about it whole; a reading is shortened only where the
canvas ends. (The residues of one number, which may be many, are moved along
in the card's own width.) Nothing
goes out while typing: the name is sent only when that row is chosen, by
Enter or a click, so that a name not yet published stays on the computer,
and the requests come at a person's pace. The first time, the person is
asked whether names may go to the service's hosts ("Each name you choose to
look up goes there. Nothing else does."), for each service in turn,
remembered as any purpose and withdrawn in Settings, *Network*; a no sends
nothing there, and says so. What looks it up is started as the name is
typed, where only a look-up reads the text and the person has allowed it
before, or it is a dictionary on this computer (`readyToLookUp`): nothing is sent by that, and sending the name
then waits for the service alone. While it is looked up the row says
*Looking up…* beside a small turning mark, from two seconds on for how
long, and *Stop* comes beside it after a moment. *Stop*, or another text
typed, lets it go with the field as it is; Escape, Quick Add still open,
lets it go and closes the field. Let go of, it is let go of at its plugin
too - its worker stopped, and started again for the next name - so that a
service that does not answer never holds up the name after; an answer that
comes after is dropped. Anything else that
closes Quick Add meanwhile - a press elsewhere, a turn of the wheel, a
choice, another opened - only closes it: the name sent is still looked up,
and one compound found is put down where Quick Add was opened, at that
place on the page wherever the view has gone since, the view not moved to
it, one step to undo, in the workspace it was asked in (its tab closed
since, it is dropped, nothing said); two sent one after another each come
to their own place. While it goes on, the page says so at its bottom right
from a quarter of a second after, on the card the network has there for the
same look-up, in its place, and on no second one: "Looking up “aspirin” at
PubChem…", under it where it goes, how much has come and how long, and
*Stop*, which takes it back: the card goes, nothing comes of it, nothing is
said. Answered, or failed, the card is the network's own again, and goes as
any other does (`goesOnSaid`, Workspace/lookUpUnderWay; `useAskedOnPage`,
`cornerCards`, ui/network; docs/ARCHITECTURE.md, *The window asks and
shows*). Arriving after Quick Add has closed, it is selected
only where nothing is selected as it comes - what the chemist has chosen
since stays chosen, and it comes unselected. It never comes inside a
gesture or an edit under way - atoms dragged, a bond drawn, a box pulled, a
label or words typed: it waits for that to end, then comes, its own undo
step after the gesture's. What comes instead, Quick Add closed, is said on the
page, in the line that says what was asked for and did not come: "“aspirin”
was not added:" and why - the services that have no compound by this name,
each error in its plugin's words, or why it was not drawn; several found,
by one service or among them, are chosen among only in the field, so it
says how many and to look it up again (`sendLookUp`,
Workspace/quickAddSmiles; `putDownFound`, utils/quickAddSmiles). One
compound found among all the answers is drawn at once, as a typed SMILES
is, one step to undo named by its title and id ("Add aspirin (CID 2244)");
several are offered, none chosen for the chemist, in the plugins' order and
each service's own - under each service's name where more than one found
any - each by its title, formula and id, and in words what is not plain
about it (*Entries differ on the configuration*, where the plugin says that
the name's entries of that compound contradict each other and nothing tells
which is meant - never drawn at once, though it is the only one given; *1 of
3 stereocentres not defined*, *2 parts*, a charge), with
how many more each service has; the arrows go through them all. The
services with none are said together ("PubChem and … have no compound by
this name"), and each error in its plugin's words, after its name where
several were asked and it does not begin with it. A service that gives a compound's structure alone, its
SMILES or MOL block, gives nothing else of it: its formula, charge, parts
and stereo are Meno's own reading of the structure (PLUGINS.md, *The
contract*), worked out where several are offered and their rows say it -
one alone is drawn at once - and where Meno cannot read it, its row says its title and id
alone. Before anything is drawn the structure Meno reads from the SMILES -
or MOL block - given must have the formula and charge given, where the
service gave them, compared as element counts: unlike, it is
not drawn ("Meno reads …'s structure for aspirin as C9H8O3; …'s formula is
C9H8O4. Not drawn."), the service's formula quoted as it wrote it. The
counts tell no isotope apart: D and T count as hydrogen on both sides. A
formula is read as a database writes one, its charge at the end ("Fe+2");
written as some write an ion ("Fe2+"), it reads as two irons and +1, and
unlike the record's charge it is not drawn. Stereocentres or double bonds the service leaves
undefined are drawn open, and said, never given a configuration. Offline,
the row is dimmed and says the services need the network - but with a
dictionary on this computer that takes the text it is offered as ever,
naming the dictionary alone, and a name it does not have is answered by
that and by what each service needs; where those
that take the text are all taken away, it is dimmed and says to add them.
Where no plugin here takes the text as a name and nothing reads it, a
quiet *Look it up as a name…* under what went wrong offers the plugins
online that look names up, a dictionary for this computer among them; once one is added, what was typed is looked up
only on the chemist's Enter. Where a plugin says that some entries under
the name could not be looked up now (PLUGINS.md, *The contract*, `unasked`),
what was found is not the whole list: it is offered in rows, one compound
too, with "1 more could not be looked up now" under them - which ones on
hovering it - and *Look up again* beside it; with Quick Add closed since, it
is not put down, and the page's line says the same. What was found by a
name, or that there is none, is kept while Meno runs - by plugin, its
version and the name, the last 500 (`KeptAnswers`) - so the same name again
is there at once and goes out once, but only where the answer is known to
be whole (`isWhole`): one short of some, one of a plugin that does not say
whether any was left out, and an error are not kept, and are asked again. Nothing
is kept on disk. Text is
read as a structure by one reader wherever it is typed (`chem/resolve`):
here as a whole molecule, in Enumerate's lists and Substituents' groups
as a group (docs/WORKFLOWS-FOUNDATION.md, *Enumerate*); a label typed on
an atom by the same label reader, kept a label. A quadruple bond ("$")
is drawn, whichever two atoms it joins (*A quadruple bond*, below). Drawn once however fast Enter is pressed
again, and not at all should Quick Add be closed while it is read -
Escape, a press elsewhere, another opened (`putDownSmiles`) - but a
compound found by a name looked up, which comes all the same, unless by
Escape (*A name looked up*, above). A double-click on an atom still draws one
bond; on an arrow, a "+" or text, none of this (`Selection2D`, `QuickAdd`,
`chainFrom`). With the column open beside the canvas (PDF.md, *One
canvas*), a double-click on empty space shuts it instead - the work comes
back to the canvas (the maintainer, 2026-10-10) - and the next opens
Quick Add.
**Projections** (the maintainer, 2026-11-13: one Quick Add group, *Projections*, an icon each; Clean-up keeps a projection as drawn, *Draw flat* is in its menu; 3D takes the configuration only). A tool puts down a
solid of lib/chem/perception/projection drawn as the textbook draws it (`drawn`: a chair's bonds on four directions, each the style's bond length,
the axial ones vertical), as ordinary atoms and bonds that carry the depth of its true view (`Atom.z`, nearer larger) and the flag that their
configuration is the drawing's (`stereoCentre`). Every bond is plain: a ring in perspective is drawn with plain bonds (IUPAC 2006 ST-3.3). After
that it is a drawing like any other - nothing remembers that a tool made it - and what Meno does with a structure works on it through its depth
(`volumeInSpace`, lib/layout/drawn). A chair is first drawn in form 1, seen from above and from the right, as ST-3.1 prefers; the icon chosen
again from Quick Add opened on the chair it put down - within two bonds of its ring's middle (`CHAIR_TURN_REACH`) - while that chair is as it
was with nothing done since, turns it to form 0, the view from the other side, as one step, and again back (`putChair`; the icon's tip says so:
"Chosen again on the chair just put down: the view from the other side"). Opened anywhere else, it puts down another chair there. Built so far: the **chair**
(`Workspace/projections/`: `chair`, `extend`, `flip`, `fuse`), and the **Haworth ring** (`haworth`, seen in its view, `drawSolid`; `rings` finds either
on a page), and the **Newman projection** (`newman`).
- **Groups are drawn by extension.** A bond led out of an atom of a chair goes to one of that atom's free positions, as the solid gives them seen as it is
  seen - the nearer the pointer's direction - and nowhere between, held or paused, so that nothing drawn on a chair is unread (on either ring of a fused pair, see *Fusing*); a position a group holds is
  not offered; both held, the stroke goes as any. The pointer's tip says what the place is - "axial" or "equatorial" - not how it is read
  (`chairExtension`, `PositionTip`). The new atom lies where the free position puts it and carries no depth. A label is typed on it as anywhere.
  A **double-click** on a ring atom of a chair or a Haworth ring (or a click with Option or Alt held) adds one group at the atom's first free
  position - a chair's equatorial, then its axial; a Haworth ring's up, then its down - at the length the drawing gives it, a new atom always,
  never joined to one already near; with both positions held it adds nothing (`projectionBond`, the store's `bondOut`).
  A group's first atom **dragged** round its ring atom rests at one of that atom's two positions, eased, and nowhere
  between: the one whose seen direction is nearest the pointer's - unless the drag pauses (`FREE_MS`) or the key that holds the guides off is held: then, as any atom, it goes exactly where
  the pointer is, eased over from its position, stays where let go and changes places with no group (on another atom, it keeps to its positions,
  as a free drop never lands on one); it then stands as drawn by hand. Let go unpaused toward the other position while a group holds it, the two
  groups change places, each carried whole and turned with its bond as *Flip chair* turns it - the one not dragged too -, as one undo step; a group drawn off both positions goes to the nearer free one, and only with both
  held by other groups does the drag go as any (`projectionDrop`, utils/dropOutcome, MovePreview2D). A position is reached however near the
  drawing's own atoms and positions lie to it - a fused pair's short ones, 0.29 to 0.36 bonds from an atom or from the next one's end, an
  eclipsed Newman pair's spokes, 0.21 apart - and only an atom standing on it (within `PLACE_CLEAR`, 0.15 bonds) keeps the group where it was;
  the preview shows the group at the position it goes to - its own, where it stays - never on an atom beside it. A group longer than an atom - an
  ethyl, a phenyl, CH2OH drawn out - goes whole, held or paused, turned with its bond as *Flip chair* turns it, and is drawn so all the while (`carriedWith`,
  `carriedTo`, `moveDrag.carried`); with another chair or Haworth ring in it, it is moved and not turned, since that ring reads as drawn only as it stands. An
  atom between two such rings, or one whose group comes back to its ring, goes as any atom, alone. A longer group of a Newman pair lying off every
  spoke goes whole too, to the nearest free one (one on a spoke is turned with its atom's others: *The Newman projection*). A group **selected whole**, and nothing else with it,
  is dragged as by its first atom, whichever of it is pressed, an atom or a bond: its first atom goes from where it is by as much as the pointer does, and all above holds
  (`wholeGroup`, utils/dragAtom `dragSelectedGroup`); the copy key pressed during it makes it a copy's drag, as of any selection, from the pointer on no position. Selected with anything more, it goes as any
  selection, by as much as the pointer. Known answers (`groupDragged.test.ts`, `groupDrag.test.tsx`, `dragSelectedGroup.test.ts`; and `chairExchange.test.ts`): at every atom
  with two positions of the 4 chairs and the 72 fused pairs the tool draws, both ways, with every other position open or held.
  At a ring-fusion atom of a pair of chairs the tool fused (*Fusing*), which has one position, the place the other ring's bond holds there is
  one to let the group go on too (the maintainer, 2026-12-02: a chemist does this on paper to see the compound with the other junction). Let go
  unpaused on that bond - by it, from its first third out to a little past the atom it leads to - the group and that bond change places - the configuration at that atom turned, at no other - and the pair is drawn again,
  eased, as the pair of chairs the compound now has, as one undo step: trans becomes cis on the face the group stood on, the first ring
  staying where it is; cis becomes trans, the first ring staying where the group stood equatorial in it, and drawn flipped where the group
  stood axial (kept, it would need the second ring on two axial bonds, which no pair of chairs has), its groups then moving as *Flip chair*
  moves them. Every other group keeps its face of its ring, axial or equatorial as the new drawing has it, one longer than an atom turned with
  its place. While dragged, the group springs toward that place as drawn; the rings move at the drop, by the glide of any change of places.
  The configuration it turns is the chemist's own doing: the page says nothing of it (no note *When an edit changes a configuration*), and
  the step keeps its name; so it is where a projection's two groups change places by a drop.
  Refused, in words, nothing moved: a group of a ring that would move standing off its places (drawn by hand); more than lone groups joined
  to one (a ring drawn on it by hand, a bridge, a chain closed back); another atom where the redrawn ring would go; and - a fault of Meno's,
  said as one - a drawing after that would read otherwise than with that one centre turned, as the page reads it and as the step to 3D does
  (both drawings by their marks and depth, what they keep set aside: what is kept is written again from the drawing after, in the same step),
  or that is no pair of the tool's fused the way meant (`junctionChanged`, projections/junction). A ring-fusion atom with no group has
  nothing to drag: the junction of a bare pair is changed by fusing anew. Known answers (`junction.test.ts`): for every pair the tool draws
  (72) and both ring-fusion atoms, a methyl there, with or without a group on each ring on either face and one at the other ring-fusion atom,
  chains of 2 and 4 among them: that centre alone turned, nothing unread, the pair the one the rule names, and the compound the one the tool
  draws fresh that way with the same groups; let go there again, the first compound, and where the first ring never moved the first drawing.
  On the page as a chemist makes it - a cyclohexane drawn as a chair, a chair fused on it trans, a methyl at a ring-fusion atom and an OH on
  each ring, what the page keeps of the configuration on its atoms - the drop on that bond gives cis and again trans, each one undo step, the
  methyl turned a little off its place too; let go anywhere round it but on that bond, near or far, the drop does what it did before.
  A refusal is said in the line over the canvas and goes by itself after a few seconds, or at the next gesture.
  A position held by a bond of a ring drawn by hand - a ring drawn on the chair, its bond at a ring-fusion atom, or a chain closed back onto
  the ring - holds no group to change places with:
  the group let go toward it rests at its own position and nothing else moves, as carrying that ring across would pull it out of shape and
  leave the ring's other atom with no configuration or with the opposite one. Known answers (`chairExchange.test.ts`): at every place of every
  chair and fused pair the tool draws, short places too, the exchanged centre reads the other configuration and every other its own.
  All of it in page units: the same at every zoom.
  Such a bond joins another atom only where the pointer is let go ON that atom, never by the reach that joins other strokes (`JOIN_REACH`): a
  group led up into a Haworth ring's picture toward the atom above it stays a group. The bond after a group - out of its first atom while that
  atom has that one bond and stands at its free position - turns 120 degrees from the group's bond, to the pointer's side, held or paused, and
  never goes on along the group's line (`groupBend`): two bonds in one line hide the atom between them, and a CH2OH drawn straight up would read
  as one bond to an OH. A chain led out of it zigzags from it as from any atom. No saturated atom has two bonds in one line (Brecher 2008,
  GR-4.1.1, GR-2.1.2); an atom with a triple bond or two double bonds has (GR-4.1.1), and the order is set after the stroke: where a group's
  first atom is made linear so - a nitrile, an alkyne on a ring atom - what lies beyond it is turned about it, as drawn, until it is straight
  on (`straightenedGroup`, from the document's `updateBond`). A group pointing into a Haworth ring's picture - the inside places - has room
  for one label at the end of its short bond: the carbohydrate convention writes such a group as one label there (a CH2OH on C-5 pointing
  down, McNaught 1996, 2-Carb-5.5, Chart II), nothing else moved; drawn atom by atom, its further atoms are the chemist's to place.
- **R and S** are shown where the chemist asks, as on any drawing (*R and S*, below: *Show R/S* on the right-click menu), never by the tool:
  the chair, the Haworth ring, the Newman pair, a chair fused on and a ring drawn as a chair carry `stereoCentre`, not `stereoShown`. What
  was asked for stays asked for where its atom stays - through *Flip chair*, *Fuse*, *Draw flat*, *Draw as chair* and Clean-up
  (`rsWhenAsked.test.ts`).
- **Right-click** (an atom or a bond of a structure holding a chair, the structure selected whole): *Flip chair* - every chair of it flipped (*On some rings*, below), and on each every ring atom takes the flipped solid's place and depth and each group
  goes from axial to equatorial or back **on the same face**, what hangs from it carried with it and turned as its bond to the ring turns (a turn,
  never a mirror: a centre off the ring - the CH of a 1-cyclohexylethanol - reads from its wedges as it did, its configuration kept); the compound is the same, and Meno's own guard
  (`sameStereo`) is asserted before anything moves - a failure is a fault of Meno's, said, nothing moved. Offered where the structure holds a chair -
  two or more too, each flipped - and every group stands at one of its atom's free positions (a group drawn by hand is not guessed at; one whose bond lies within 30 degrees of a
  position's direction - short of the next of the page's drawing directions, so that Meno reads back what it draws when the depth is lost - at its length, stands at it - a sugar's group turned clear of a label - and every tool that reads a chair's positions,
  *Fuse ring*, a bond drawn out and a group dragged among them, reads them so: `placeHeld`), and where the chair stands alone (`ringAlone`:
  a ring fused, bridged or spiro on it makes it no one chair of the tool's, and it is not flipped).
  *Draw flat* on the structure lays it out flat by Meno's engine, wedges for the depth, the configuration kept - refused in words as any Clean-up is where it
  would not be. It is offered too on a chair or a Haworth ring drawn by hand that Meno reads as drawn in perspective, or takes for one whose near
  and far are not marked (*Drawn in perspective*; `projections/projection` `isProjection`, by the recognition Clean-up keeps it by): what Clean-up
  keeps as drawn, *Draw flat* lays out flat, and 3D made from it says it takes the configuration only, as from the tool's chair. *Flip chair*
  stays the tool's chair's. A cage or a bridged system drawn by hand in perspective is not asked after for it: fitting one to the engine's
  views takes up to a second, too long for a menu.
- **A ring of a bridged system drawn as a chair** (`lib/chem/perception/projection/chairDrawn`, the one definition the tools ask: its places on
  one of the chair's level pictures after a shift and one even scale, each within a part in ten thousand of a bond, and its near and far in
  the picture's order, the numbers of its depths not compared): a face of a cage that Clean-up draws on a chair's picture - tetrodotoxin's
  carbocycle - is a chair to new bonds. A bond led out of one of its atoms goes to an axial or equatorial place of a chair through it: each
  bond of the atom that is not a bond of that ring holds the place nearest the way it is drawn, so an atom where the cage branches offers the
  one place left and a full atom none; the place is named by the cage's solid and how its rings are drawn (below), and where that has
  nothing to say - a bridge drawn by hand across a chair of the tool's, which has no depth - by the picture, only where every six-ring through
  the atom is drawn as a chair and all give it the same kind. Its menu is as for any cage - no *Draw flat*, no *Flip chair*, nothing fused - since Clean-up draws such a system in perspective
  either way, and 3D made from it says nothing of a conformation on its account.
- **Axial and equatorial at a cage's atoms.** The first bond led out of any atom of a cage or a bridged system in perspective (every ring atom of
  it with its depth) has the pointer's tip too, wherever one of the two words is right; the bond itself goes as it would without one. The words
  belong to a chair (Pure Appl. Chem. 1996, 68, 2193), so two things are asked (`lib/chem/perception/projection/cageWords`). Of the cage's
  solid: every six-membered ring through the atom is a chair in it, and all of them give the place
  one word - axial within 40 degrees of the ring's axis, equatorial within 40 degrees of its middle plane. Of the picture: one of those rings at
  least is drawn as a chair a chemist knows at sight, for a word is said of a ring that is seen to be a chair.
  How a ring of six is drawn is told by its corners alone (`projection/recognise` `sixRingDrawn`, the one definition, which the layout names its
  own forms by, `cageForms`): *flat* where its outline is convex, a hexagon's; a *lying chair* where the outline turns in at two opposite corners
  and its long axis is within 30 degrees of level; an *upright chair*, the same outline stood on its end; any other outline is none of these.
  Only a lying chair is known at sight. Adamantane as Meno draws it has one, below; a ring drawn flat at the back, another on one side, and an
  upright chair on the other. A CH of the lying chair says "equatorial", for it is that to all three of its chairs. The CH at the top is on
  the other three rings only, and nothing is said there: the ring a chemist sees at it is flat. At a CH2 each place is axial to one chair and
  equatorial to the other, and nothing is said. Homoadamantane has two chairs, one lying and one drawn flat behind it: both words at the CH2s of
  the first, none at the three atoms that are on the second alone.
  Nothing is said at a boat's atoms (bicyclo[2.2.2]octane, norbornane; its places are bowsprit
  and flagpole at two of them, and have no name at the other four), a twist-boat's (twistane), or those in no six-membered ring (cubane,
  the two-carbon bridge of a tropane); at an atom of a double bond; or where a wedge at the atom states its configuration. The place meant is
  the one the drawing is read by, the nearest seen to the way the bond is led - beside a group already there, the two of them the way that fits
  both - and about half way between two (12 degrees either side) nothing is said. The solid is the one the drawing shows, the very one the
  drawing is read by (`projection/drawnSolid`; *Drawn in perspective*, below); each structure of a drawing has its own found from it alone,
  so that a cage reads the same whatever is drawn beside it. So it is with a cage drawn without depth, its near edge bold: the views it is
  compared with are found from its own structure alone (`lib/layout/recognised`). The solid is found in a worker (`projections/cageTip`,
  `cageTipWorker`), for reading a cage of twenty atoms can take a fifth of a second: the tip is empty until then, once for each drawing. R and S are not said: they are shown
  when asked for.
- **Fusing** (a ring bond of a chair that stands alone right-clicked; `projections/fuse`): three ways, never two - *Fuse a chair, trans*,
  *Fuse a chair, cis on the upper face*, *Fuse a chair, cis on the lower face* - a second chair fused on the bond (`fused` of the solids), drawn on
  the first ring's four lines, each bond one bond long, as one step. trans takes the two equatorial places of the bond's atoms, which point apart,
  and leaves the ring-fusion hydrogens axial, on opposite faces; cis takes the asked face's place at each, one axial and one equatorial, both
  hydrogens on the other face. On a bare chair the two cis are one compound; on a ring that carries a group they are different compounds
  (cis-syn-cis against cis-anti-cis), so the tool does not choose between them. Refused, in words, where a group stands at a place the new ring
  would take or another atom where one of its own would go. On the four seat bonds, cis on one face folds the new ring back over the first, as
  the solid does seen from this side: its axial bond is drawn in front of the first ring's far bond, which is broken behind it. Known answers
  (`fuse.test.ts`): trans- and cis-decalin read as the flat drawings with wedged hydrogens on every bond in every picture of the chair; R and S
  of 1-methyldecalin worked by hand; a group at any free place of either ring read as the solid has it.
  The new ring's groups are drawn by extension as the first ring's are (`fusedRingsOn`, found by `projectionsIn` where its atoms stand
  where one of the three ways puts them): each atom's two free places on the two of the pair's four lines its ring bonds leave free, a
  double-click the equatorial first, the tip's word the new ring's own. On those four lines some places of the two rings would end on an
  atom of the other ring or on another's place, a twentieth of a bond apart; such a place is drawn two thirds of a bond long along its own
  line (`SHORT_PLACE`; of two places, the new ring's), and one third long where at two thirds it would cross a bond of the pair
  (`SHORTER_PLACE`: no stub of it beyond the break behind a bond, no tick beyond one in front) - Meno's own drawing choice, no text's: what a place states is its line and its
  depth, which stay, so it is read as at full length. A shortened place is held, offered, dragged to and swapped like any. Known answers
  as above for every picture of the chair, the places as drawn (1152 drawings), and R and S of two 2-methyl-cis-decalins worked by hand,
  one with its methyl at a shortened place. Groups led out of the new ring before this (by the plain rule) stay where they are and are read
  as they were.
- **On some rings** (the maintainer: chair or flat by ring and by selection; `projections/onRings`, `projections/flatBeside`). *Draw as chair*,
  *Flip chair* and *Draw flat* act on the rings the menu is on, and every other ring keeps its form - a chair stays a chair as it lies, a flat
  ring stays flat: a ring right-clicked inside, on its own menu, whatever is selected elsewhere; the rings that atoms and bonds selected
  together - part of a structure - hold whole (each of five or six atoms all selected; `ringsAmongAtoms`), on their menu after its other
  rows, one group - right-clicked on an atom or a bond of them, or inside a ring they hold whole; and a structure selected whole, every ring of
  it. *Draw as chair* draws each flat six-ring of them the tool draws, *Flip chair* flips each chair of the tool's, *Draw flat* lays flat each
  ring with depth (a chair, a Haworth ring); offered where one of them is such a ring. The rings are done one after another, each on the
  drawing the last left: a sugar's units from its chain's reducing end outward, link by link - the order Clean-up's own chairs are drawn
  in - and any other ring after them, of two alike the one whose lowest atom ranks lowest in the canonical order. Each is done beside the
  structure's other projections - its other chairs and Haworth rings, a Newman pair, a ring system drawn in perspective (`heldBeside`) -
  which are moved along whole, never turned: the side holding the most of them stays where it is (of two alike, the one whose first atom
  ranks lowest), each other one moved by its bond's end. What they change is one step to undo; the compound is the same after it (each
  ring's own guard, and for a flip `sameStereo` over all of it, before anything moves); no R or S is shown that was not asked for, and
  what was asked for stays. The menu reads only whether each row is offered as it opens (`chairsAsked`, `flipsAsked`: what the tools ask
  before they draw); the chairs and flips are worked out once the row is chosen.
  A flip beside a held side keeps its link (of the flipped chair's two forms, the one whose link angle holds); a plain chain of the
  flipped chair (a CH2OH) that comes nearer than a bond to a side is drawn mirrored across its bond to the ring where that leaves it
  clearer. A link the flips bend out of its range is set again (`linksOpened`), and an axial bond of a link is never turned: it stays
  upright, parallel to its chair's other axial bonds, as every axial bond of a chair is drawn. Any other bond of it may turn by at most 30
  degrees - the turn a bond is still read on its place by - and the side of the link farther from the first chair flipped (from the
  reducing end outward) moves along; that side may also be turned over, the same chairs seen from their other side (mirrored top to
  bottom, every depth negated, as Clean-up turns a sugar over on its link). A side is turned over only where every atom of it drawn with
  depth is of a chair or bound to one, and no bond of it carries a stereo mark (a wedge, hashes, a wavy bond) or is drawn in perspective
  (bold, hashed, dashed or a wedge), so that it reads the same from its other side; where only the nearer side does (a reducing end whose
  C1 is open, on its wavy bond), that side moves instead. Of these ways the one whose link angle comes nearest the range is kept, then the
  one whose moved side comes within half a bond of the rest the fewest times, then the one whose rings come nearer than a bond the fewest
  times, then the least turned, and last, for a link set straight before, the one turned over, else the one not. So two chairs flipped
  side by side that hang their link O on two axial bonds pointing the same way - drawn so, the two rings would lie on one point - are set
  one above the other, both bonds upright and the link straight through its O (180 degrees), the rings two bonds apart; flipped again, the
  side is turned back over and the chairs stand side by side as before. A link the flips leave within its range is left as they draw it,
  every group at it too. After a link is set, a group hanging from a ring atom of either unit at it, no ring in it (a CH2OH), is drawn
  mirrored across its bond to that atom where that leaves fewer labels meeting (lib/layout/chairTurns `chairFaults`) and the compound the
  same. Where a link cannot be set nearer and its two rings would lie nearer than a bond, nothing is flipped and Meno says so: "Flipped,
  these chairs would lie on top of each other at their link, so nothing was moved."
  *Draw flat* on rings of a structure none of whose other projections stays is Clean-up's *Draw flat* on that structure, whole, as
  before - its labels judged and drawn out as there, beside a structure that keeps a chair too. Where one stays, the rings are laid flat in place (`flatBeside`): the structure is laid out flat through the one door, every
  group drawn out (no label written - where one would be, nothing is moved and Meno says so: "These rings could not be laid flat while
  the rest stays as drawn, so nothing was moved."); each piece of it reached from the rings without passing an atom that keeps its depth
  is taken from that drawing, scaled to the page's bond length, and set in place, turned about its one bond to the side held most so that
  side stays where it is, each other side moved along whole by its bond's end. Of the turns tried (the door's own, then 5 degrees at a time
  either way), the one whose links keep their angle - a sugar's link O in the range Clean-up's chairs keep (`linkAngleHeld`), any other
  atom bound across 75 degrees or more - then the one with fewest atoms of the piece within half a bond of the rest and fewest bonds
  crossing, then the one nearest the door's own; read again, the compound the same and every centre outside the piece as it was, or the
  next; none, nothing is moved, said as above. A piece joined to a side by two bonds or more (a ring fused on a chair) is not laid flat
  beside it.
- **Draw as chair** (a flat six-membered ring right-clicked inside, on its own menu, or each of a selection's: *On some rings*, above; `projections/fromFlat`): the ring drawn as a chair of the
  tool's, each group moved onto the free position that states the configuration the flat drawing states (the reader's, asked of the solid's
  own places), what hangs from it carried as drawn, turned as its bond to the ring turns, the ring's wedges gone (its configuration is in the
  depth now), as one step. A wedge narrow at an atom off the ring is that atom's - a centre beside the ring or further out, such as the CH of
  1-cyclohexylethanol, its wedge on the bond to the ring or on one of its own - and stays as drawn, narrow at that centre, which reads as it did
  in the chair, after *Flip chair* and after *Draw flat*. A wavy bond between a ring atom and a centre off the ring is taken off with the
  ring's wedges, and that centre stays open, as it was drawn; *Flip chair*
  gives the other chair, *Draw flat* or Undo the flat drawing again - the chemist's own, as drawn (*Draw flat gives back the flat drawing*,
  below). Which of the two chairs is drawn is this tool's convention, not a rule of
  any text and no statement of the favoured conformer (1-methyl-1-phenylcyclohexane comes out phenyl equatorial; 5 of the 16
  D-aldohexopyranoses, alpha-D-ido and alpha-D-altro among them, come out 1C4, a CH2OH counting as one group like an OH): each group given a kind by the atom bound to the ring, ordered after published conformational energies (A-values) -
  no value of them is in Meno, only their order: 5, a carbon of four single bonds and no H (tert-butyl, CF3); 4, one with one H, an
  aromatic carbon, Si, an S with two S=O (isopropyl, phenyl, SiMe3, SO2Ph); 3, one with two or three H (methyl, ethyl, CH2OTs); 2, a
  carbon with a double bond, an N with single bonds only or a nitro N, an S with one S=O (CO2H, CO2CH3, NH2, NO2) - and any atom not
  named here (P, B, Se, an azide's N, an aromatic N), a default with no measured basis; 1, O and an S with no S=O (OH, OTs, OSiMe3,
  SMe); 0, a halogen, a carbon with a triple bond, an N whose one other neighbour is a carbon bound to it by a double or triple bond, Hg
  (F, Cl, CN, ethynyl, NCO). The chair drawn is the first of: fewer tertiary alkyl groups axial (kind 5 with three carbons beside it -
  tert-butyl, not CF3 or CMe2OH); fewer groups axial; the axial groups' kinds, the smaller axial; their sizes by their non-hydrogen
  atoms; the group whose first atom ranks lowest in the canonical order equatorial. So cis-4-tert-butylcyclohexanol, its tosylate, its
  TBS ether and its benzoate have the tert-butyl equatorial; cis-4-methylcyclohexyl chloride its methyl equatorial; 1-tert-butyl-
  2,5-difluorocyclohexane the tert-butyl equatorial though the two F go axial. A group typed as a label (tBu, iPr, Ph, OMe) is read as
  the atoms it holds, so it goes where the same group drawn out goes. Of the twelve ways round the chair can be seen, it lies the way the
  fewest of its groups' bonds cross a bond of the ring (`ringCrossed`: an axial group on one of the two inner corners runs across the bond
  behind or before it); then with two groups that stand 1,4 at the chair's two ends, not at two corners between (`atTheEnds`; of a ring
  with several such pairs, one of them) - trans-4-ethylcyclohexanol, 1,4-dimethylpiperazine, menthol by its methyl and isopropyl - as
  such chairs are usually drawn; then as near to the flat drawing as it can, a tie to form 1. A structure with a second ring this tool
  draws, or a projection already, lies as near to the flat drawing as it can alone: how the two rings lie at their link, drawn and flipped,
  hangs on it. A chair already drawn is never turned by this. A pyranose's ring - its ring O beside a carbon carrying an O
  outside the ring on a single bond - lies with that O behind and that carbon at the right-hand end, in either chair (McNaught 1996, 2-Carb-7,
  Chart III): so a pyranose in its 1C4 chair is drawn with its up end at the right, not as form 1, as the chart draws it. Where both carbons
  beside the ring O carry one (a 2,6-dialkoxyoxane), the ring lies as any other. A sugar's ring (docs/LAYOUT-2D.md, *Sugars and nucleosides*)
  has its groups placed as Clean-up places them, by the same rule: where a label meets another or a bond not its own, the groups concerned
  turn apart about their ring atoms by the least angle that clears them, a free group only where its label could not stand otherwise:
  two free groups by at most 20 degrees each, one whose partner is a bond that never moves by at most 30 alone; a bond to another sugar unit, or to an aglycone, stands exactly on its place and is
  never turned, what lies beyond it carried with it - so a sugar drawn with this tool and the same sugar cleaned up stand alike. A ring centre the drawing leaves open keeps it open: its group
  equatorial, on a wavy bond. Where the ring has centres and the drawing gives the configuration of none, it is not drawn as a chair (IUPAC
  2006 ST-3.2: a perspective drawing states every centre's configuration): the item is greyed with the reason, "Its configuration is not
  drawn: a chair would state one." The centres counted are those of the whole ring together, so two ring atoms that are centres only to each
  other count: 1,4-dimethylcyclohexane, 4-tert-butylcyclohexanol and scyllo-inositol drawn with no wedge are not drawn as chairs, and
  4-methylcyclohexanol with a wedge on its OH alone - which sets nothing - has its methyl on a wavy bond. A ring carbon whose wedges state
  no centre of the compound - a wedge and a hash on the two methyls of a 2,2-dimethyloxane, or on an oxane's C-4 - has each group on the
  face its wedge says all the same, and a ring carbon drawn plain whose groups make no centre (methylcyclohexane's, a gem-dimethyl) states
  none in the chair: the chair says what the flat drawing said, atom by atom. Guarded: if the chair would read as another compound - a
  configuration changed, or one stated that the drawing leaves open - nothing is changed and Meno says it is its own fault; the item is
  asked the same question before it is offered, so it is greyed with that line rather than offered and then refused. Offered on a single
  ring of single bonds at saturated atoms, nothing fused, spiro or bridged on it, not yet drawn with depth: no cyclohexanone or cyclohexene,
  no fused rings yet. Groups that come to lie over each other are left for the chemist.
  On a structure that holds a projection already - another of its rings drawn as a chair, a chair drawn by hand, a Haworth ring - it is
  offered on each ring still flat, never on one that holds the projection (`ringMenu` `chairOffered`, `projection` `projectedAtoms`), so
  every ring of an oligosaccharide can be drawn as a chair, one after another, in any order. What hangs from the ring and holds a
  projection is never turned with its bond: the side holding the most of it stays where it lies, the new chair set level beside it with the bond to it
  on the chair's place and one bond long; any other such side is moved along whole, its depth kept (`heldSides`). The new chair lies with
  C1 at its right-hand end, as any pyranose's; where a link to a chair already drawn would then run straight through its atom or fold
  back - its angle out of a link's bounds, 75 to 150 degrees (`chairTurns` `LINK_ANGLE`) - it is the same chair seen from its other side,
  its ring O in front, as Clean-up turns a unit over on its link (`linkHeld`). A ring joined at one of its atoms to a chair drawn before
  (a bicyclohexyl) has the bond between them still on that chair's place, turned no more than a group is read on its place by (`chairTurns`
  `GROUP_TURN`), else the second chair would be read as another compound; all that tied, the new chair lies with the fewest of its atoms
  within half a bond of the other side's (`meetsHeld`). So a chain drawn from its reducing end outward has
  Clean-up's chairs, up to a shift: every ring atom, its depth and every link's atom (`chainChairsByHand.test.ts`: cellotetraose, its
  beta(1->4) links at 150 degrees and its units turned over in turn; maltotriose, its alpha(1->4) links at 75 degrees and every unit
  standard). Drawn from the other end, the faces alternate from the first chair drawn instead. The labels of the new chair and of
  every sugar's chair drawn before are cleared together, as Clean-up clears its chairs (docs/LAYOUT-2D.md, *Sugars and nucleosides*):
  the chairs and their links stand as drawn, and their free groups are turned apart, a CH2OH drawn the other way round and a hydroxyl
  read HO where only that clears it, each group counting how far it stands off its place already, so that none is turned further off
  it in all than Clean-up turns one - nor turned so as to put a label onto anything else drawn within four bonds of the new chair's
  middle, which stays where it is. A label the drawing already reads the other way keeps that reading. So a chain drawn as chairs ring
  by ring, from either end, has no two labels meeting, and drawn from its reducing end it has Clean-up's groups too, up to a shift,
  but where a label read so already lets its group turn less (`chairLabelsClear.test.ts`: lactose, cellobiose, cellotetraose, maltose
  to maltotetraose; maltotriose's far unit's C2 hydroxyl, HO in its flat drawing, 9 degrees off its place by hand and 24 by Clean-up;
  measured before: the link's O on the next unit's C3 hydroxyl, 0.61 of a bond between their centres, and a galactose's O4 on its O6,
  0.22). A chair drawn beside a unit still flat clears its labels too, the bond to the flat unit never turned, as a link's: lactose,
  cellobiose and maltose, their reducing end drawn first, have no two labels meeting at once (measured before: the link's O and the
  C3 hydroxyl 0.25 of a bond into each other). Where the flat unit itself lies over the chair's labels, a label may still meet it or
  the link's bond to it, or a galactose's O6 its O4, where clearing it would put a label onto the flat unit (cellotetraose, its
  reducing end or a middle unit drawn first: its C3 hydroxyl on the link's O and the flat unit's bonds beyond, 0.25 of a bond into
  it, measured, as before; lactose, its galactose drawn first: O4 and O6 0.32 of a bond into each other, measured, as before, and
  never brought closer by what clears another label); once that unit is drawn as a chair too, they are clear. A ring that is no
  sugar's has its groups turned clear the same way where two of its labels lie on each other (scyllo-inositol and myo-inositol, a
  hexachlorocyclohexane: measured before, neighbouring OH up to half a letter into each other); where none do, each group stands on its
  place. Groups whose atoms come to lie over each
  other are left for the chemist - as is a ring joined at a ring atom where the first chair's bond leaves the second no clear place
  (4,4'-dimethylbicyclohexyl: the methyl of one 0.06 bond from a ring atom of the other).
- **Draw flat gives back the flat drawing** a ring was drawn as a chair from (`projections/flatAgain`, `utils/flatMemory`). As *Draw as
  chair* turns a flat ring into a chair, each atom it moves keeps where it was in the flat drawing - with its depth, whether it was a centre
  in space and which way its label read there - each bond it changes its wedge, hash or wave and the end it was narrow at, and each atom
  next to them that it does not move where it lies (`Atom.flatKept`, `Bond.flatKept`: one number for each drawing kept, none other in its
  structure the same). *Draw flat* on that ring - right-clicked inside it, or among the rings atoms and bonds chosen hold (*On some rings*,
  above) - gives the drawing back as one step, where the structure is the one the chair was drawn from. That is asked in one place
  (`givenBack`): its identity - atoms, bonds, orders, charges, configuration (lib/chem/identity `identityKey`) - with its labels as written;
  every atom and bond that kept the drawing still there; the ring still a chair, one of the chair's pictures, flipped or not, moved, scaled
  evenly and turned in the plane (`chairFrame`); each atom next to it that must lie still lying as the chair lies, or all of them one shift
  from there (a chair flipped beside a part held where it is) - among them each atom of another chair the step moved along whole, so that a
  chair flipped since is never put back unflipped; and, read again, the drawing given back the compound the chair is, every configuration as
  the chair shows it (`sameStereo`: a ring hanging from it drawn as a chair since would come back flat with no wedge). The chair moved or
  turned whole since, the drawing comes back moved and turned the same way; through *Flip chair*, as often as it was flipped, it comes back
  where it was. What is no part of the structure - a colour, a highlight - stays as it is now. In a structure of several rings each ring's
  drawing is its own: rings asked together are given back the latest drawn as a chair first, each on the drawing the last left, as Undo
  would, and a structure only where every ring of it asked is - one step; else its rings are laid out as before (*On some rings*). A ring
  never drawn flat in Meno - put down by the tool, read from a file - keeps nothing and is laid out as before. Nothing is said: it is the
  chemist's own action. The drawing kept rides on the atoms and bonds themselves, so a copy, a file (docs/FILE-IO.md, *Files saved by
  earlier builds*) and Undo carry it as they carry the drawing: Undo of *Draw flat* gives back the chair with its drawing kept.
  Clean-up gives its own best flat drawing, a drawing kept or not (the maintainer: "If Clean-up is applied, it should give the best flat
  drawing, not the original one"): *Draw flat* on a structure chosen whole - Clean-up's - *Clean up with options* with *Chairs* *Flat*, and
  *Draw flat* on rings where nothing is given back lay it out as before and never ask what is kept. Where such a layout lays a chair flat -
  a ring atom of a drawing kept drawn with depth before it and with none after (document `relayout`) - that drawing is let go on every atom
  and bond of its structure; Clean-up that keeps the chair as drawn keeps its drawing too. Known answers (`flatAgain.test.ts`):
  trans-4-tert-butylcyclohexanol drawn by hand, turned 23 degrees, its OH on a wedge - all 11 atoms and both wedges kept - back exactly,
  every place and wedge, after *Draw as chair*, after one and two *Flip chair*, after a save and an open, after Clean-up keeping the chair,
  on a copy pasted elsewhere (shifted as the copy), through Undo and Redo; moved 4.5 and -3.25 and turned 37 degrees whole in between, back
  moved and turned so (to 1e-9); a methyl taken off in between, laid out as Clean-up lays it and nothing kept after; a charge put on, or a
  methyl taken off and drawn again, laid out as before; Clean-up's *Draw flat* on the chair the same as with nothing kept;
  alpha-D-glucopyranose through chair, flip and flat; cellobiose drawn as two chairs in either order, the second flipped, both back as
  drawn; a 4,4'-bicyclohexanol, either ring alone and both, and the earlier ring alone beside the later chair, laid out as before; three
  cyclohexane rings in a row, the middle drawn as a chair last moving the first along, back with it after all of it is made half as large
  again and turned 20 degrees, and laid out as before once that first chair is flipped, its flip kept. Known limits: a chair flipped where
  it was drawn before another chair of its structure gives the whole drawing back as it was but moved as far as that flip moved the chair
  (cellobiose: 3.4 of the page's units, measured); and *Draw flat* asked of rings of several structures at once, some given back and some
  laid out, is two steps to undo.
- **Clean-up keeps a chair as drawn**, its groups laid out onto it, as it keeps any ring in perspective (*Clean-up keeps a projection*,
  below); *Draw flat* on the structure chosen whole is `cleanUp` asked to lay it out flat, ring and all (`relayoutFrom`'s `flat`: no ring
  kept), a drawing kept or not (*Draw flat gives back the flat drawing*, above). **3D** from a chair takes its
  configuration through the wedges a flat reader is given (`forFlatReaders`) - a 2D block with every z zero, the places of the picture a start for
  nothing - and the drawn conformation is neither a start nor a limit of the conformer search; a notice says so when it is made. A ring atom's
  two groups are given a wedge and hashes only where the two read so (lib/layout/stereo `placeStereo`, by the reader's own rule): the chair's
  two middle atoms - the low point of its upper line, the high point of its lower - draw their axial bond across the ring, so their groups
  stand on either side of the ring bonds, where a wedge and hashes say nothing, and are given one wedge. Known answers
  (tests): every pair of groups on a chair, in either view and either flip, read back from the MOL a flat reader is given as the same identity; trans-
  1,2-dimethylcyclohexane diequatorial and flipped diaxial are one compound, cis another; at every centre the R or S shown and the one the MOL
  says are the same, and none is left open, before and after two groups are exchanged or one is moved (`chairMiddleAtoms.test.ts`).
- **What a chair states.** A projection always states a configuration (Brecher 2008, ST-3.2: every centre without a wavy bond): a group led out
  "wherever it fits" has drawn one, meant or not, and its R and S, shown where asked for (*Show R/S*), are the check. To leave a centre open, make its bond wavy. An atom dragged by
  hand keeps its depth: what is read may change, and only its R and S, where asked for, say so. But a group led, held still, to where it is near
  no one of its atom's places states nothing: its centre is open and has the page's mark, never given the configuration of the place that
  happens to be the nearer. On a ring alone - a chair, a Haworth ring - that is within 12 degrees of half way between the two places, or of straight
  across from there, in the ring, and, with another group at the atom, wherever the two stand as far from the one way round as from
  the other to within 12 degrees each: led onto that group or past it (`volumeInSpace`; read again as soon as it is back). On a cage it is within
  12 degrees of half way, and, at an atom whose places have no word, wherever the drawing would be read otherwise than before the drag: a bond
  drawn there by hand says nothing either (`centresMovedShown`, as the drag ends; `Atom.stereoCentre` false). Led about its own place it says
  what it said. The angles are conventions; no text gives a number. Known answers (`groupLedOff.test.ts`), each group led all the way round in
  steps of 4 degrees: 2-methylcyclohexanol's axial methyl is read as before from -24 to 128 degrees, as the other compound from 156 to -52, and
  not at all between; exo-norborneol, borneol, isoborneol and a bicyclo[2.2.2]octenol are never read as their epimers.
- **The Haworth ring** (Quick Add, *Projections*: one icon - a ring of six, a pyranose's; the icon chosen again from Quick Add opened on the ring it put
  down, while that ring is as it was with nothing done since, makes it a ring of five, a furanose's, in its place as one step, and again back
  (opened anywhere else, another ring is put down there) - `putHaworth`, the icon's tip saying
  so, as the chair's does). Drawn as the figure under IUPAC 2006 ST-1.9 draws one - Meno's choice, as the chair's drawing is; IUPAC's
  carbohydrate text's own figures are drawn otherwise - a true view of the regular ring from above, the eye's height the angle whose sine is
  2/3, so that the nearer edge is drawn lower: its bottommost bond bold and the two ring bonds that run to it wedge-shaped, broad at its ends,
  as ST-1.9 prefers (never the wedge shapes without the bold bond); the ring O behind - at the back right for the six, at the back for the
  five - and C-1 at the right-hand end (McNaught 1996, 2-Carb-5.4); the ring O is an atom like any and can be changed. The ring is drawn
  larger than the style's bond (`HAWORTH_SCALE`, 1.8: the look check's to settle; never under 1.25). The free positions are *up* and *down*
  at each ring atom, straight up and down the page, each group's bond as long as its ring, place and way give (`HAWORTH_GROUP`;
  no text states a length, and the texts ask only that groups be vertical and not overlap): out of the ring's picture as the figures under
  Brecher 2006's ST-1.9 draw them (0.65 to 0.83 of the level bond, measured there); into it - a front atom's up group, a back atom's
  down group - long enough that its stem shows as long as the figures' once trimmed to its label, its bond stopping closer to a label
  there than a bond does (`Bond.close`, 0.3 of the style's label clearance, `LABEL_MARGIN_CLOSE`; put as the label is typed, and taken
  away by Clean-up): up from a front atom of the six-ring 0.464, a stem of 0.29 like the figures', whatever the label (OH, H, CH2OH; a
  CH2OH on the right reads HOH2C, into the ring); down from its back atom, on the vertical of the front atom's up group below it, 0.391, a
  stem of 0.25 like the figures', the two labels apart; where a CH2OH down meets the label below it, the down one gives way as its label
  is typed, to as little as 0.30, so that the two stand visibly apart; in the five-ring a front atom's up group stands at 0.51, a stem of
  0.33 like the figures', clear of the bond to the ring O. Every place stands clear of the ring and of every other place. A label
  inside the ring is read against the whole drawing as the page lays it out - every line but its own
  bond, the bold and wedge-shaped bonds of the near edge, the other labels and the ring O's - a graze of less than a tenth
  of a label's height not counted. As a label is typed, in the same undo step (`projections/haworthLabels`),
  each label of the ring that meets something is first read the other way where that meets less - HO for
  OH, HOH2C for CH2OH, or back - its bond being upright, so that either way reads, whether its bond was
  led out by a double-click or a drag and its label typed over it or given by *Edit label* (the atom keeps
  the way, `reads`, and the page and a picture made of it draw it so: an OH up from the right-hand front atom reads HO, its H off the bond going up from it, and
  keeps its full stem; in a five-ring, whose near edge's bonds rise steeply, a label up from a front atom
  or down from a side atom reads away from its atom's rising bond). Each time a label of a
  Haworth ring is typed, that ring's labels inside its picture are set afresh from the ring's own stems,
  each read as its bonds decide - never from where an earlier label put them - so that the picture depends
  on what is drawn alone (a ManNAc relabelled a glucose is the glucose typed afresh); the other rings of
  the page stand as they are. A stem inside the ring that was lengthened or shortened by hand goes back to
  the ring's own length the next time a label of that ring is typed: the drawing cannot tell a length set
  by hand from one Meno set. This is read first strictly - no touch at all between a label's ink and
  another label, any line (its width counted) or any filled shape, and two labels on one row of text, one
  of them inside the ring, at least a word space apart (the label font's own space, `wordSpace` in lib/chem/captions, as between a caption's words), so that
  they never read as one word - an AcHN beside a lone H closer than that reads "HAcHN"; two labels level on
  the ring's own stems that far apart or more stay level, as a mannopyranose's HO and OH. Where a
  label still touches something so read, a back atom's down label gives way first, toward its atom; then
  one front atom's up label is read either way and, where that is not enough, rises along its vertical
  into the ring's middle, below the ring's back edge, by the least height that sets every label inside
  the ring clear and adds no touch to any other - the others on the ring's own stems, as they gave way or
  with every back atom's down label as short as it may be (an NHAc up from C-2 of a mannopyranose drawn
  without its H atoms reads AcHN, above C-3's OH, which keeps its stem; a CH2OH up from a six-ring's front atom beside a label up from the
  other likewise; an L-galactopyranose's CH2OH and an L-fucopyranose's CH3 down from C-5 give way above
  C-2's HO). Only where nothing
  clears them so is a graze let pass, as follows. Then one that still meets something
  steps along its vertical toward its atom by the least that clears every label:
  a back atom's down label first, to as little as 0.30, then a front atom's up label, to as little as
  0.40, the length before these; where no step clears them, the front atoms' up labels stand at 0.40 and
  every label reads as its bonds decide, so that nothing is drawn worse than it was. A group that is no
  label - a carbon drawn out, with what it carries - is never moved, so a bond drawn on from it has its
  room; a carbon written out that carries nothing, a CH3, is a label. Clean-up and *Draw flat* let
  the way a label reads go, so that its bonds decide again. Every aldohexose, pyranose and furanose, each
  anomer, the 2- and 6-deoxy sugars, glucuronic and L-iduronic acid, the N-acetyl amino sugars, the methyl
  glycosides and alpha-L-galactopyranose, each with and without its H atoms, are drawn so with no label
  touching anything and none closer than a word space on a row (`haworthSugars.test.ts`; a furanose's Fischer
  side chain led down from C-4 drawn half a bond longer than its free place, since a carbon drawn out is
  never moved and a group across it at that place lies on the near edge's bold bond), except what is not
  yet clear: a beta-ManNAc drawn with its H atoms, whose NHAc no height sets both off C-3's OH and a word
  space from C-5's H; and in the five-ring a CH2OH up from a front atom beside a second label up from the other.
  These stand as before the strict reading, a graze let pass. Groups are led out to them as a chair's are, the tip saying "up" or "down". The
  right-click *Draw flat*, Clean-up keeping it as drawn and the 3D notice are the chair's; laid flat, its near edge's bold and wedge-shaped bonds are drawn plain, as the depth they showed is gone (a look given to a flat bond stays). It is not flipped or fused. A Haworth ring is read by
  its depth, as any ring drawn in perspective is. Known answers (`haworth.test.ts`): beta- and alpha-D-glucopyranose drawn by the tool are
  each the compound of their SMILES, and two; beta laid flat by *Draw flat* is the same compound, and so is the 4C1 chair of it built with
  the chair tool, every group equatorial; the MOL written for 3D reads back as the same.
- **The Newman projection** (Quick Add, *Projections*). Two carbons on the line of sight - the front one nearer - drawn at ONE place on the page, with the
  circle round it: the front atom's bonds meet at the circle's centre, the back atom's start at its rim (Moss 1996, *Newman Projection*). The central bond is
  seen end-on: it has no drawn length and no direction, and the page draws none of it (`isEndOn`, `newmanPairs`, lib/chem/layout2d: no line for that bond, the
  back atom's bonds drawn from the rim, the circle one of the drawing's circles, so that SVG, EMF and print have it as the canvas does). Free positions: three
  spokes on each atom, staggered - the front's at 90, 210 and 330 degrees, the back's at 30, 150 and 270 - a bond length from the centre; a group is led
  out to the nearest that no group holds, the tip saying "front" or "back". A double-click on the centre adds a front group, one on the circle's line a
  back group, each at the next spoke of its atom's own set that no group holds - the front's from 90 round to 210 and 330, the back's from 270 round
  to 30 and 150, so the first front and the first back group stand anti - and nothing once three are held, or while a group of the pair stands off
  every spoke (`nextSpoke`). A group lying off every spoke of its atom's set (drawn by hand) dragged and let go rests at the
  nearest free spoke of that set, eased, and the pair is a whole Newman projection again (`projectionDrop`); none free, the drag goes as any. The back atom under the centre is bonded to the front already, so the double-click's second press, let go there,
  joins nothing and the bond is added (`tapConnects`). A spoke dragged round the circle turns all three groups of its atom together,
  with what hangs beyond them, to rest at the nearest of the atom's six places (the two sets the front's and the back's; eclipsed ones offset
  12 degrees so that both show), as one undo step; the other atom's groups stay on their own set's places, offset only while the two sets are
  the same, and where all of them rest hangs on where the group is let go, never on the way the pointer went; the turn changes no configuration - asserted when the button comes up, and a turn that did is taken
  back and said. An atom of the pair dragged is never moved alone: its structure goes (parted, they are no projection). A press at the centre takes the
  front atom, a press on the circle's line the back atom - a choice of handling only, by eye. A label typed on either atom is refused,
  in words that say why: they are drawn at one place and have no room for one; both are carbon. Clean-up leaves it as drawn and says so (a pair
  at one place is no ring a flat layout can keep); *Draw flat* lays it out. Written for 3D,
  a file or the clipboard (chem/drawing `forFlatReaders`), the pair's back atom is put half a bond off
  its front one, so that a reader that knows only wedges sees each centre's four bonds go four ways, and
  each centre's configuration - read from the pair as drawn - is written in wedges. The pair is read by its depth, as a ring in perspective is. Known
  answers (`newman.test.ts`): 1,2-dichloro-1,2-difluoroethane with its groups in one order front and back is the meso form, with the back's
  two swapped one of the chiral pair; a spoke turned round the circle leaves the compound the same.
  Not yet checked in the sweep of what reads a bond's length or direction: label places for a labelled or charged atom of the pair.
- **Limits.** No five-ring or bridged ring from the tools beyond the Haworth furanose; a ring is fused only on a chair that stands
  alone (no three-ring system from the tool yet); no boat or twist from a tool (one can be drawn bond by bond); a flat ring is drawn as
  a chair only where it is a six-ring of single bonds standing alone (*Draw as chair*, above); a fused system is not flipped by the tool,
  nor a structure holding two chairs or more - a sugar chain drawn ring by ring (`flipOf`);
  the icon puts form 0 down only on its second click, not on a chair already edited - *Flip chair* draws the form whose end atoms lie
  nearest where they were (`chair`, `flipChairMoves`), and *Draw as chair* either form, as above.

*SMILES*, *Scheme*, *Projections*, *Marks on the page* and *Calculations* open and shut their panels a click
at a time - a double-click's second click not counted (`togglesOn`,
utils/press; double-clicked, a panel opened and shut again at once).
After a thin rule, one more button - *Calculations* - opens below the
row to the kinds of step a workflow can have (WORKFLOWS.md, *A step: from
Quick Add*); a wire let go on empty space opens Quick Add at those alone.
On a trackpad a
double-tap and drag does the same as a double-click and drag.
A box or a lasso drawn with Ctrl (⌘) held adds what it takes to the
selection; drawn without, it replaces it.

**What is done to a selection** (2D, PR #66). It is shaded in the hover
highlight's colour, under the drawing, and a small handle stands above it
where there is something to turn about its middle: two atoms or more, a
molecule in 3D or a picture. Where it is structures selected whole -
every structure it touches, all of its atoms; one structure or several -
that *3D structure* would make (not a bare atom alone, nor only molecules
in 3D, pictures or other objects), a small round button with the letters
"3D" stands where a level line through the turn handle meets an upright
line through the selection's port (the workflow's, on its right edge:
WORKFLOWS.md, *An input*): level with the handle, over the port - and,
where a structure shown magnified would bring its mark onto the button as
the page is zoomed out, just clear above the mark (`make3dButtonAt`,
`make3dButtonHigh`). A structure read from a figure has its notice's mark
(WORKSPACE.md, *A thing's notice*) at the top right of its ink, hanging
from the top edge's level and scaled with the page as the button is: the
button, three quarters of a bond over the top, stands half a bond clear
of it at every zoom. Where the structure is also shown magnified, the
sign stands in the magnification mark's row, the two side by side, and
the button keeps clear above the row as above the mark alone - above the
sign itself, where close in the sign is the taller (WORKSPACE.md,
*Magnified display*; `utils/cornerMarks`). Whole or not is the port's own test, so that the two
are shown together; a selection that holds a part of any structure - one
atom, a bond, a ring of a larger molecule - has neither, and the menu's
*3D structure* still makes a part in 3D. Where the place the handle or the
button would take lies outside what is seen of the canvas - over its top
edge under the tab bar, or under the column - it stands at the nearest
place inside, still beside the selection, following the view as it moves;
as the last of the selection leaves the view they go back to their own
places with it, and the button keeps clear of the handle (`keptBeside`,
`apartFrom`); brought down so, it comes no lower than just clear above
the marks at a structure's top right, as at its own place
(`clearOfMarks`) - out of the view, where that lies over its edge, as
over the port (`clearOfPort`); the view itself is not moved to make room. Words, arrows, shapes, pictures
or molecules in 3D selected beside whole structures leave the button as
it is; a selection lying in a set already shows the button, though its
port is then the set's. It is white, with no line round it: a shadow in two
layers gives it its edge, soft with no hard line - a close one just under
its rim (0.5 page pixels down, 1.6 blurred, black at 20 %) and a wider one
below (3 down, 6 blurred, black at 18 %). It shows the menu's own "3D",
drawn in lines as Meno's own icons are - the same paths
(`MAKE3D_ICON_PATHS`), its 20-unit square 0.82 page pixels a unit, its
ink some half the button's width. It grows and shrinks with the page as the
handle does (its radius `MAKE3D_BUTTON_PX`, 12 page pixels). It comes into
view fading in (`TAU.base`) and growing on a spring (`SPRING_POP`), a
little past its size once before it settles - eased there with no swell
where the system asks for less motion - and goes fading and shrinking
with no swell: while the selection is dragged or turned, a box or lasso
is drawn, or the question of which stereoisomer to make is open. It
glides as the selection moves. Under the pointer its face eases to the
hover shade of Quick Add's buttons and its wider shadow grows and darkens
a little; pressed, it eases a little smaller, as a button of the
interface does under the press, its wider shadow drawn in to half.

- A press let go on the 3D button makes the selection in 3D exactly as the
  right-click menu's *3D structure* or *3D structures* does: the same
  question where the drawing leaves stereo open, the same progress, one
  undo step (components/Make3dButton2D). The progress chip shows from the
  press, before any work for it, however large the structure. An undo
  while the 3D structure is still being made, none of it on the page yet,
  stops the making and takes nothing of the drawing. The selection stays as it is;
  the press moves nothing, draws no box and moves no view, and one let go
  off the button makes nothing. Over the whole of it nothing of the
  drawing beneath is pointed at or pressed - an atom or a bond of another
  structure there does not light up - and a frame's tab or edge under it
  gives way to it, as to the handle. It is no part of a picture, export
  or print: those draw the drawing, never the canvas.

- Dragging any of its atoms moves the whole of it, off the grid, as one undo
  step - an atom selected alone with a picture, a shape, words or a
  molecule in 3D too (until 2026-10-13 it went off alone:
  `dragsSelection`); an atom that is not selected, or is selected alone,
  moves on its own as before. The one group of a chair, a Haworth ring or a
  Newman pair selected whole goes to one of its places (*Projections*).
- Dragging the handle turns it about its middle, in steps of 15 degrees, or
  freely after a pause - one undo step. The steps are the drawing's own:
  those of the direction of its first bond, so that a drawing laid out on
  the 30 degree grid lands back on it, and one a little off it lands on it
  at the first step (`turnReference`); with no bond to go by, the turn's
  own, from where it began. And it stops too where any of its bonds stands
  upright or level - a five-membered ring's side upright, as one draws an
  indane - within a few degrees of the pointer (`TURN_UPRIGHT_WINDOW`, 5
  degrees; such a stop is taken over a step that near, so that the two
  never stand a few degrees apart): `turnStops`. On the 30 degree grid
  every such stop is a step already. No number is written for the angle: what
  is shown is the drawing itself, turned. It does not jump from step to
  step: it springs to the one it snaps to, as a bond's angle and a moved
  atom's do - one spring for all three (`utils/angleSpring`) - and a pause
  of `FREE_MS` since the last move, the bond's own rule, lets it go of the
  steps, easing from the snapped angle to the pointer's in the same short
  ease-out. Let go of the button, the drawing is put where the spring is
  heading - the step, or the pointer's angle once let go of them - never
  an angle it is passing through. Molecules in 3D it turns by
  themselves, one or several, or each with Shift, turn freely, never in
  steps (the maintainer, 2026-11-11: a molecule in 3D has no grid to keep
  to); with a drawing selected they turn in its steps.
- **While a selection turns, or is dragged, it follows the pointer in every
  frame**, however long the structure: each of its atoms is drawn where the
  pointer has it, never on its way there (the ends of a long peptide go many
  bonds' lengths in one frame of a quick turn, and an eased glide would leave
  them behind the whole way). Each frame works out only what the gesture can
  change. Dragged, a structure keeps its layout, moved with it. Turned, it is
  laid out where it is then - its labels upright, the H of each on the side
  it goes there, the bonds ending at them - and the rest of it, which a turn
  leaves as it is, is turned with it as it was drawn: a bond with no label at
  an end, the count of each atom's H, the notes on its configuration
  (docs/ARCHITECTURE.md, *Rendering*). A label set otherwise from one frame to
  the next - NH become HN - goes over as the one it was fades out by its atom
  and the one it is fades in, together (`DURATION.quick`). Electron-pushing
  arrows on it are carried round. What is read from the drawing - a
  stereocentre drawn by luck, too many bonds - stays as it was read, and all
  of it is laid out and read again once, as it is let go (found on a Surface,
  2026-10-24: a turn was choppy). Let go, nothing jumps: a label set otherwise
  now goes over in the same way; an arrow eases from the curve
  carried to the one laid now (`DURATION.move`), or, not drawn with as
  many dots, the one fades out as the other comes in. A frame that would put the selection where it already is - a
  step of 15 degrees held, a drag held on a guide - puts nothing.
- The keys that act on what is under the pointer act on the selection
  instead, once there is one: Delete or Backspace deletes it,
  Ctrl/⌘+Shift+K cleans up every structure it is in, and + or - steps the
  charge of each of its atoms, as one step (until 2026-10-13 they changed
  the atom under the pointer: `stepCharges`).
- **A right-click opens the menu of the thing under the pointer** (the
  maintainer, 2026-11-14: a right-click on an atom had done one thing
  selected and another not): always that kind's menu, its icons in their
  places, its first line saying what it acts on - and, by the rule under
  *What a right-click gives* (below), holding only what acts on that.
  - A thing not selected is selected by the right-click, alone - whatever
    was selected let go, as a file browser does - as the menu opens; it
    stays selected if the menu is closed with nothing chosen. That is no
    step of the document: Undo does not bring the old selection back. Its
    first line: "This atom", "This bond", "This shape". In 3D the thing
    under the pointer is the atom or the bond, as in 2D (the maintainer,
    2026-12-02): a right-click on an atom or a bond of a molecule selects
    that one alone, unless it is among the atoms and bonds selected in
    the molecule, which then stay selected, in their order, for the menu
    to measure or set them (and to say R/S of them); it never selects the
    molecule by itself. Its first line: "This atom", "4 atoms", "This
    bond". On the molecule selected whole, or off its atoms and bonds,
    the menu is the molecule's, the molecule selected.
  - On a thing selected with things of other kinds, its menu is the same, and its first
    line counts the selection by kind ("3 atoms, 2 arrows"; "3 bonds" for
    bonds selected alone; "2 atoms, 1 bond" for a bond and its two atoms
    chosen, a bond selected alone being "This bond"). Its kind's own
    items reach every selected thing of that kind, one step: an atom's
    charge and unpaired electron (*Charge one up on 3 atoms*), a bond's
    kind, a shape's line and its place among the shapes, an arrow's kind,
    heads, dashes and weight, words' size, line spacing, typeface, bold,
    italic, raising and lowering and list, a catalytic cycle's gap, a
    PDF's pages spread or gathered and its icon, a molecule in 3D's other
    look, its turn reset and its one turn round. What is about the one
    thing stays its own: an arrow from this atom, *Expand abbreviation*,
    a rectangle's corners, a cycle's arrows and
    its turn, a PDF's pages turned, read or printed, a picture's copy and
    save. Clean up, 3D, colour and Delete reach the whole selection
    (*Clean up these structures*, *Delete selection*).
  - The selection's own are added to every such menu: *Cut* and *Copy*
    after the thing's own icons, and under a line its listed items, each where
    it applies: *Copy as SMILES*, *Export…* (what is selected written),
    *Render…*, *Line up*, *Turn over left to right*, *Turn over top to bottom*, *Slide
    around these*, *Box around these*, *Use as input*, *Open as a table*, *Save as
    abbreviation…*.
  - On empty space beside a selection of several kinds, the page's menu, the selection kept: its first line counts it, and the selection's own are
    added - *Cut*, *Copy*, *Clean up these structures*, *3D structures*,
    *Colour…*, *Delete selection* and its listed items.
  - Its keys keep the ruling of 2026-10-13 (above); a key shown beside an
    item is shown only where the item acts on what the key does.
- **What a right-click gives** (the maintainer: the menus had grown to
  hold, beside a thing's own rows, its structure's and the selection's;
  `MenuOf`, utils/menuScope). A menu holds only rows that act on what its
  first line names.
  - An atom, a bond, a ring (right-clicked inside it), a reaction arrow, a
    "+", words and a compound number, a shape and a catalytic cycle, each
    selected alone: its own rows
    only (the table above). Nothing of its structure's - clean up, 3D, add
    text, Fischer, a chair flipped or drawn flat, separate, a stack, an
    atom map - and nothing of the selection's - *Export…*, *Copy as
    SMILES*, *Line up*, turning over, *Slide around*, *Box around*, *Use as input*,
    *Save as abbreviation…*, *Save as template…*. A ring's menu is its own whatever is selected
    elsewhere, *Draw as chair*, *Flip chair* and *Draw flat* on it alone (*Projections*, *On some rings*). An arrow, a "+", words, a shape and
    a cycle, which stand alone on the page, have *Cut* and *Copy*; an atom and a bond,
    parts of a structure, do not, and Ctrl/⌘+X and C still cut and copy
    them.
  - Several of one kind selected - atoms, bonds, arrows, "+" signs, words
    (compound numbers among them), shapes or cycles, and nothing else - and
    one of them right-clicked: that kind's menu, acting on every one of
    them as one step, its first line counting them ("3 atoms", "2 bonds";
    "2 numbers" where all the words are compound numbers), its rows under
    their plain names (*Charge one up*, *Delete*). Arrows, "+" signs,
    words, shapes and cycles have *Line up* there too (*Lining up*), and
    *Box around these* last, a rectangle round them all.
  - Atoms and bonds selected, and nothing else - part of a structure, not
    the whole of it - and one of them right-clicked: one menu combining
    theirs, acting on all of them as one step, its first line counting them
    ("1 atom, 2 bonds"): the atoms' charge one up and one down and their
    unpaired electron (set on all, or taken from all where all have one),
    the bonds' kind (the first selected bond's shown as it), *Clean up this
    part*, colour, *Delete* and magnification. What is about one atom or
    one bond - a label, a chain or an arrow from it, a crossing - is not
    on it (`MenuOf` "parts", utils/menuScope).
  - Whole structures selected - by a long press on an atom or a bond, a
    box, a lasso or Select all; their own words with them - and an atom or
    a bond of them right-clicked, or a ring of them, or the page beside
    them: the structures' menu, its first line "This structure" or "3
    structures" (`structuresSelected`) - counted as Meno takes a structure:
    a metal with the rings bound to it at their middles is one, and so are
    the parts of a salt made one structure. What is about one structure - add
    text, Fischer, a chair, separate, the figure, a stack - is there only
    for one; *Make one structure*, for several.
  - The page right-clicked beside a selection of one kind: that
    selection's menu, *Paste* first - *Slide around this* for one thing,
    *these* for several. The page's own rows (*Select all*, *New text file*,
    fitting, the texts, styles) come after a click on the page, which
    lets the selection go, and by their keys.
  - A picture or a film, a PDF, a slide, a text's sheet and writing by
    hand, each selected alone: its own rows only, *Cut* and *Copy* beside
    its icons as for the other things that stand alone on the page;
    *Export…* is a slide's own, as it is made to be exported, and of the
    rest the selection's (the table above). A PDF's rows are named for
    what they act on - *Copy words*, *Copy structures*, *Put structures on
    the page*, *Copy picture*, *Put picture on the page* - Ctrl/⌘+C shown
    beside *Copy words* alone, which it copies; picked structures are
    copied by their row. *Print…* is greyed where the PDF's author does
    not allow printing, the reason given on the printer button's tip and
    in the manual, not on the menu.
  - A molecule in 3D: right-clicked on an atom or a bond, the atoms and
    bonds chosen in it, its first line "This atom", "This bond" or "3
    atoms", and only what acts on them - measured and set, their R and S
    and numbers shown, and what is seen of the residues and the chain of a
    PDB entry they are of (`parts3d`, utils/menuOn3d, utils/chainRows). Right-clicked off its
    atoms, on its mark, or on it selected whole (a long press, a box drawn
    round it): the molecule's own menu, "This molecule", its rows in
    groups - what is shown on it, how it is turned, what it is made of,
    its conformers, its results, what is made from it. The molecule's rows
    are never on its atoms' menu, nor theirs on its (the maintainer: the
    molecule is selected whole by a long press or a box, so its atoms'
    menu needs no row for it). Several molecules selected
    keep the menu they gave before.
  - A conversation's frame, right-clicked on its tab or its line: its own
    menu, "This conversation" - *Read*, as a click on its tab does, and
    *Delete conversation*, as the key with the pointer on it does, not
    while it talks. Inside the frame is the page, and its menu.
  - A selection of several kinds - an arrow with structures, words with
    atoms - keeps the menu it gave before (above).
  - *Open…* and *Save As…* are not on the page's menu: they are on the
    save icon's, at the top right, with *Save* (*Saving*, docs/WORKSPACE.md).
- Turning over is seeing
  the molecule from its other side, not its mirror image: the drawing is
  mirrored and every wedge on it becomes hashes and every hash a wedge, so
  each stereocentre keeps its configuration. Each stays narrow at the
  centre it states: hashes drawn narrow at their far end, which state the
  centre at their wide end, become a wedge narrow at that centre, and a
  line of hashes that states a centre a wedge narrow at it; a wedge that
  states nothing - narrow at its far end - is left as it is. A double
  bond's second line on a side the chemist picked stays beside the same
  groups. Part of a
  structure turned over keeps every configuration too: a centre turned
  with only some of its neighbours, or one that stays while a neighbour is
  turned, has its wedges and hashes exchanged or kept, all together,
  whichever keeps its configuration - even a wedge none of whose atoms
  moved. Where neither can (the places it is left in state nothing
  readable), and for a double bond or an axis turned in part, the move is
  as it is and the note says what changed. Nothing is turned over where a
  group held under its label could then not say it in any place (*A group
  held under its label*, below), and a notice says so: "Not turned over",
  the labels of that structure's groups, and that *Expand abbreviation*
  draws them out, after which the part turns over as drawn atoms do. A
  conversation is answered "It could not be turned". Turn over with
  one atom, or one bond - alone, or with its two atoms - selected (the
  menu of the page beside it) turns over the whole structure it is in,
  about that structure's middle, the selection kept as it was: an atom
  alone would not move, a bond alone would only swap its two atoms.
- Turned over, a selection is mirrored about the middle of all it moves,
  which so stays where it was. Pictures, texts, PDFs, slides, shapes
  and molecules in 3D selected with it go to their mirrored places, each
  drawn as it was: a picture's image, a PDF's pages and a molecule in 3D
  are not mirrored, though a tilted picture tilts the other way.
- Turned by the handle or turned over, a selection takes along the
  reaction arrows, "+" signs and words among it, as a drag does. An
  arrow is carried round and points as far round, or is mirrored and
  points the mirrored way. Words move to their new places, their letters
  upright - those over an arrow only where they are in the selection
  themselves (below).
- **Arrows and "+" signs are selected for themselves too** (2026-10-12):
  one standing alone - an arrow pointing at something on a slide - as a
  shape is. A click selects one alone, Ctrl/⌘ and a click adds it or takes
  it out, and a box or a lasso takes an arrow wholly in it (each end and
  each corner) and a "+" by its middle - and words on the page by where
  they stand, those over an arrow too (an arrow's words are tied to it
  for their place and its length only); Select All and a slide's
  *Select what is on it* take them as well. Selected, one is lit round, and goes
  with the selection when it is moved, turned, copied, cut, deleted,
  coloured (an arrow) or pasted. An
  arrow or a "+" among the selection's atoms is carried as before, and
  once only, selected for itself or not (`utils/selectionScheme.ts`). A
  press on one carried by a selection with more takes all of it; else a
  drag moves it alone, as before.
- **An arrow and the words over it are two things** (the maintainer,
  2026-12-10). The words go with a selection only where they are in it
  themselves: taken by a box or a lasso by where they stand, added by a
  Ctrl/⌘-click, selected with all, or among its atoms by where they
  stand - never for the arrow they are over. An arrow selected without
  them - by a click, or with other things - leaves them as they are,
  whatever is done to it:
  - deleted, by the key or from a menu, or cut: the words stay where they
    stand, words of their own (`withoutArrowsOf` in `document.ts`);
  - copied: the copy holds the arrow and not the words;
  - whatever is done to the one changes the place of that one and nothing
    else (`utils/wordsStand`): the arrow goes, is copied and pasted as long
    as it was drawn for its words, and the words stand in the lines, over
    and under where it was, that they lay in by it - and as much where they
    are dragged off, moved, or copied without it. They keep that until they
    are put over an arrow anew, given a width, or - over theirs still - it
    is made longer, turned or bent; written on, their lines begin with the
    words they began with. Stood over by it again just as it would lay them,
    they are laid by it as before. A file keeps it (`captions[].stands`);
  - moved, turned or turned over with the selection, or dragged as a copy:
    the words stand where they stood, over it again where it is put within
    their reach, as when it is dragged by itself (below, *Text*) - weighed
    from where the move began, so that an arrow taken away and brought
    back in one drag has them over it again (`MarkPlaces.wordsLeft` in
    `document.ts`);
  - the box round the selection, its handles and the guides it lines up
    with leave the words out of the selection: they are among what is
    beside it.
  An arrow's words stay tied to it for their place only: they are laid in
  the room there is by it (below, *Text*), and go with it as it is drawn out
  by an end or given corners. A catalytic cycle's arrows' words are the
  cycle's, as before.
- What the pointer rests on is let go when an undo or a redo takes it away
  or moves it from under the pointer (2026-10-13: an atom dragged, undone
  back across the page, stayed lit, and Delete or a letter acted on it
  there); it lights again as the pointer next moves.
- Undo and redo (Ctrl/⌘ Z; Ctrl/⌘ Shift Z or Ctrl Y to redo) go a
  thousand steps back per document, held to about 100 MB: a step costs
  the atoms and bonds it copies, so a drawing of a few thousand atoms
  keeps its thousand steps and a stack of 28,000 about 430. A step past
  either drops the oldest; the steps to redo are never dropped, nor the
  last one to undo (the maintainer, 2026-10-13: it was a hundred steps).
- The selection is the view's, not the document's: undo does not change it,
  and what an edit deletes leaves it - an undo too: a paste undone leaves
  nothing selected (before 2026-10-10 its atoms stayed selected, unseen,
  and a right-click on empty space opened the selection's menu).
- A structure selected whole is selected whole still, whatever an edit, an
  undo or a redo draws on it - the person's, a conversation's or one from
  another window: the H's Clean-up draws at its stereocentres, a label
  drawn out, an atom or a bond added, an atom an undo puts back
  (utils/selection `selectionFollowed`; known answers:
  store/wholeStaysWhole.test.ts). Copy, Cut, Delete, a move and a letter
  typed go on meaning all of it: the H's among them carry the only wedge
  of their centres, and a copy without them states no configuration there.
  - What is new goes with it where it is joined to structures selected
    whole and to nothing else. Joined to one that is not selected, the two
    are one structure of which a part is selected, and nothing is added.
  - A part picked stays that part, and one atom that atom, whatever is
    drawn on it - also where the rest of its structure was deleted and an
    undo brings it back.
  - It is a rule on what is on the page, not a selection kept from before:
    a paste done again comes back not selected, and what was selected
    between an undo and a redo counts.

**Copy, cut and paste** (PR #68; pictures, PR #69). Ctrl/⌘ with C, X and
V, as everywhere, and the same from the menus.

- What is copied is the selection - its atoms, the H's that go along with
  them (*Selecting*) and every bond among them -
  or, with nothing at all selected (`anySelected`), the structure under the
  pointer: with a molecule in 3D selected, that molecule alone, wherever
  the pointer is. From a molecule in 3D's own menu, that molecule alone,
  whatever else is selected. A conversation, a wire and a mark are not
  copied by themselves, nor are atoms selected in a molecule in 3D (with
  the pointer over that molecule, it is taken, whole): with nothing else
  selected, a copy or a cut takes nothing and says why
  ("Nothing to cut: a conversation cannot be cut.": clipboardActions
  `nothingTaken`). Words selected in a PDF are copied as words, and cut by
  nothing. With nothing
  to copy there, or anywhere else in the app with no text selected, a copy
  leaves the clipboard as it was (on a Mac the Edit menu's Copy would
  otherwise have the webview write an empty item over it).
- What a cut does not take of what is selected with the rest stays, and is
  said: a conversation, a step that is running, a set that holds its
  molecules itself, a wire or a mark selected with nothing it belongs to.
  Where nothing else is selected, the clipboard stays as it was. What goes
  of a workflow, and what a step takes along: WORKFLOWS.md, *What a cut and
  a Delete take*. Everything a cut takes is in Meno's own record, with or
  without a picture beside it - an arrow or a "+" alone too
  (utils/copyPaste `holdsAnything`). Known answers:
  cutTakesSelected.test.tsx.
- A cut takes off the page what the clipboard was given, in one undo step,
  once it is on the clipboard: the pictures of a large structure take a
  moment to make, and the page can be worked on meanwhile
  (`utils/cutLands`).
  - What it takes is what was selected, or pointed at, when it was asked
    for. What is selected or pointed at meanwhile changes nothing.
  - Each thing goes only where the page still holds it as the clipboard was
    given it: what is not on the clipboard stays, but for a bare carbon left
    with no bond, which goes along as Delete takes it. One changed since
    stays on the page whole; the rest goes, and Meno says how many
    stayed. A thing is what a person counts: a structure with its number and
    the words tied to it, a molecule in 3D with its words, a set with what it
    holds, a catalytic cycle with what lies on it, or a caption, an arrow or
    a picture of its own.
  - A structure changes with its atoms, its bonds, the arrows on its atoms
    and its words - edited, or new - with a bond drawn to it, with the
    colour or the circle of a ring that would go with the cut, whole or
    broken, and with an atom map made of it, shown or not; a molecule in 3D with a conformer its search has found
    since; a set with something put into it. One open to be written in
    stays as well.
  - Only moved, a thing goes, and one undo brings it back where it was moved
    to; one the pointer still holds stays. Nor is it a change what another
    cut took meanwhile, what a search says of itself while it has found
    nothing new, how a molecule in 3D is turned or drawn and which of its
    conformers is shown, or the page a PDF is open at.
  - Words tied to a structure cut in part, whose rest goes with the part -
    the number of a methanol whose O alone is cut - are not on the clipboard:
    they stay where they stand, as words of their own (deleted, they go with
    it). A bond cut alone takes the bare carbons at its ends along, and
    where that is the whole structure - two carbons and their bond - its
    number and its other words; where one of them has changed since, the bond
    stays too.
  - A copy begun after it and written first takes its place on the
    clipboard, and what was cut goes. Where that copy is not written, the
    cut leaves everything on the page. A *Copy as SMILES* that is refused
    writes nothing and takes no copy's place, and a copy written again
    without its pictures writes over no later one.
- A paste goes where the pointer is (where the menu was opened, from the
  menu; the middle of the view, if the pointer is off the drawing - or,
  that being in a conversation's frame, just outside it - and over nothing
  that stands there, a shape among it: whatever is pasted so, a structure,
  words, a table, a picture or a file, goes to the nearest free place, as
  one typed there does: utils/freePlace `roomByItself`), comes
  in selected so it can be dragged straight on, and is one undo step.
  Pasted again where the last one was asked for - the pointer not moved,
  the view as it was - it lands a step down and to the right of the last,
  so that a copy pasted twice is seen (the maintainer, 2026-10-12:
  `pastePlace`); words, a table and a picture pasted again with the pointer
  off the drawing go clear of the last too. What
  is dropped onto the drawing - a structure's file, or a structure dragged
  out of Word or PowerPoint - comes in the same way where it is dropped, as
  does a SMILES added beside what is drawn.
- The clipboard holds Meno's own record of the structure, which loses
  nothing, and a MOL file for other chemistry programs (MDLCT on Windows,
  which they exchange there), and for a reaction - an arrow with its
  molecules - an RXN file too; and no plain text: PowerPoint pastes plain
  text as a text box in preference to anything offered with it. *Copy as
  SMILES*, in the selection's menu, puts the SMILES alone there as text.
- With them go pictures of the structure, drawn in the canvas's style at
  its own size, each carrying Meno's record so that the structure comes
  back: an EMF (vectors, the record in a comment) in Office's own clip
  format, which Word and PowerPoint keep as it is on either system; the
  EMF on its own, for Windows' other programs; and a PNG (the
  record in a text chunk) for everything else. Pasted into Word or
  PowerPoint, the structure is a vector picture; copied there and pasted
  back into Meno, it is the structure again, wedges and charges and all.
  What is made of pixels - the PNG, and molecules in 3D in any of them -
  is made at the resolution Settings › Files, *Copied pictures*, says:
  300, 600 or 1200 dpi, 600 unless changed (the maintainer asked for
  sharper pictures in Office, 2026-10-08; it was 300). A picture so large
  that it would come to more than 48 million pixels is made at a lower
  resolution, its size on the page the same (`pictureDpiFor`), and Settings
  says so under the resolution: "The last copy was too large for 1200 dpi:
  its picture is at 605 dpi." (`lib/settings/copiedPicture`).
- An EMF holds the bitmap of molecules in 3D twice: the PNG, for EMF+, and
  each pixel spelled out, four bytes of it, for GDI. A large protein's EMF
  came to 190 million bytes so. Windows' clipboard has taken one of 35.9
  million and refused larger ones, and the copy then went there with no
  picture. So the GDI bitmap has as many pixels as keep the whole EMF
  within 35 million bytes - every one, for what comes to less, and never
  fewer than a million (`lib/chem/emf` `plainSize`) - and the PNG, which
  EMF+ and Office's clip format show, keeps every pixel. A picture the
  clipboard refuses all the same leaves the others on it (`clipboard.rs`
  `put_each`); a copy left with none says "No picture of what was copied is
  on the clipboard: it can be pasted into Meno, but not as a picture into
  another program." What was copied and is not in the picture made of it - a
  PDF, a text, a picture beside a drawing - is said (docs/FILE-IO.md, *What
  is in an SVG, and in a PNG*).
- PDFs and texts' sheets selected go with the rest (docs/PDF.md, *With the
  rest of the page*): in Meno's record, a PDF by its file's SHA-256, as it
  lies, and a text whole; a text's sheet alone also as its words, for
  other programs.
- Files copied in the Finder or Explorer are pasted as they would be
  dropped where the paste goes: PDFs, pictures, texts and structures' files.
- A paste reads, in order: files copied in the Finder or Explorer (above);
  Meno's own record, or an Office object that holds it; a picture that
  carries one (an Office object as a Mac hands it back, Office's clip
  format as Word and PowerPoint hand it back, a PNG); an RXN file; a MOL
  file; then plain text that is a MOL file or a SMILES (drawn by the
  engine, as a SMILES typed in Quick Add is); text holding coordinates;
  a table (*A table*, below) - in the
  HTML beside the text, or else text with tabs - before a picture, as a
  spreadsheet gives one of its cells too -; a picture with none of these - a
  screenshot -, a picture on the page; and other text, words on the page -
  with the pointer on a reaction arrow, that arrow's, over it, as words
  typed there are (*Words typed in the field*), unless a line of them is
  wider than a page has room for.
  What goes on as a table or as words has its middle where the paste goes, is
  selected, and is one step (utils/textOnPage). Words with a line wider than
  a page has room for go into lines (utils/pastedLines): they are given a
  width, their own as one their edge is dragged to (*Text*), the lines they
  were copied with kept, and their letters stay one text. It is that of the
  slide or the print frame the paste goes in, a slide's margin in from its
  sides (`SLIDE_MARGIN`) - of a journal's column, its whole width -, the
  narrowest of several; elsewhere a journal's single column, 84 mm, or what
  is seen of the page, that margin in, where that is narrower. In a slide or
  a print frame they lie between its sides, and between its top and its
  bottom, or from the top down where they are higher than it. Words whose
  every line fits have no width, and stay where they were put, as do a
  table, words typed, and the coordinates' text kept as words. A list of
  SMILES is asked about first (*A list of SMILES pasted*, below). One line
  that is a SMILES before a name, with a tab or a comma between them, or a
  column headed SMILES with one row under it, goes on as neither a table nor
  words, and the paste says that it holds none it reads; a number after the
  SMILES, and it is a table: `NBS<tab>45`. A text of one word in the letters a
  SMILES is written in is read as a SMILES, and what is wrong with it said -
  but one that Quick Add's field takes for a compound before a SMILES (CO, NO,
  NBS: `chem/resolve` `compoundBeforeSmiles`) is words, as CO2 is, and so are
  lines that are each one. Methanol's SMILES is typed in that field; given as a SMILES
  on the clipboard by the program it comes from, it is drawn.
  One line that is no SMILES and is a molecule of the dictionary's by its name
  in full is drawn from the dictionary, as Quick Add's field draws it, both by
  one reader (`chem/resolve` `wholeByName`): toluene, water, acetic acid. A
  common compound's name that is a template's of the chemist's own is that
  template, put down as it was laid. What
  else is written for a reagent - THF, dmf, K2CO3 -, a number with its unit or
  none, a short word such as rt, and a peptide's line (Boc-Ala-OH; Ac-Phe-OMe
  too, whose letters are a name's) are words on the page.
  One SMILES broken over two lines, as mail or a PDF breaks it, is read as
  one, pasted here or in Quick Add's SMILES field: each line one word,
  neither a SMILES of its own, the two joined one. Two SMILES on two lines
  are a list, and asked about as any list is.
  *Copy as SMILES* of several structures selected together writes each as it is
  written alone, in the order of their first atoms, a dot between them: each is
  worked out by itself, and those alike once (`chem/drawnSmiles` `eachAlone`), so
  that sixteen complexes take about as long as the few unlike among them.
  What *Copy as SMILES* writes is read back whatever it holds, a pair lent to
  a metal (`->`, `<-`) with the rest, methanol's `CO` too: beside one that is a
  reagent's formula as well, Meno's own kind on the clipboard says that it is a
  SMILES (`utils/copyPaste` `markedSmiles`), until anything else is copied, in Meno
  or elsewhere. A word with an arrow or a `<` in it is a
  SMILES where it reads as one, or holds a metal in brackets - a complex
  mistyped, and what is wrong with it said -; else, and where it is names in
  letters with an arrow between them (`I->II`), it is words, as a line of code
  is (utils/looksLikeSmiles).
- **A reaction SMILES** pasted, or typed in the field, is the reaction drawn,
  its middle where one structure's would be (docs/FILE-IO.md, *A reaction
  SMILES*). It is no name, so it is never offered to be looked up; and over
  a reaction arrow it is a scheme of its own, not that arrow's words. Broken
  over two lines by a `>`, it is joined, whatever the lines are alone.
- **A list of SMILES pasted** on the page, one to a line, is shown on a card
  before anything is put down, as coordinates are (docs/FILE-IO.md,
  *Coordinates in a text*; `SmilesListCard`, its parts and the coordinates'
  card's one, `FoundCard`). Each line is a row: its name, which can be
  changed - a line without one says *Name* in its empty field -, its formula,
  its counts low, and its SMILES; one that does not read is there too,
  unticked, with why, and its SMILES is a field: put right there it is read as
  it is typed, and ticked once it reads (`listedAgain`). *Place*, which has the focus, puts those ticked on the
  page; *Paste as text* puts the whole text there as other text goes, words or
  a table; *Cancel*, or Escape, neither. Enter is *Place* on both cards
  wherever in the card the focus is - a name being changed, a tick, which
  Space turns, or the card itself after a press in it -, but on another button,
  whose own it is, and while an input method composes
  (`ui/controls/keys` `enterGoesOn`).
  - *Placed*, they are one set, *Pasted structures*, in the list's order: each
    laid out as one SMILES pasted is, a line of several parts - a salt, a
    hydrate - one structure (as *Make one structure* makes it), with its name
    as the value `name` of its record (docs/WORKFLOWS.md, *A structure drawn's
    record*). The set is laid out as a step's results are, its middle
    where the paste goes or in the free space nearest, never in a
    conversation's frame; it is selected, the view eases to it, and it is one
    step to undo. While they are laid out the page says so, with *Stop*
    ("Laying out 12 structures…"), and an undo meanwhile takes the paste back,
    as it does one structure's. One that cannot be laid out is left out, and
    said; the stereo they leave open is counted together, and said with the
    structures that leave it - each by its name, one without by its place in
    the set, the first three of more: "ibuprofen: 1 stereocentre not
    specified". As many lines are
    taken as there are, as every record of a file is; of a long list, the card
    draws the rows in view.
  - *With a reaction SMILES among them* (docs/FILE-IO.md, *A reaction
    SMILES*), its formula on the card its two sides', what is placed is no
    set, which holds no arrow: each line is a row, one under another two
    bonds apart, their left ends in line, a name as words before its row at
    its arrow's height; all selected, and one step to undo.
  - *What is a list* (`utils/smilesList`, pure): at least two lines read as a
    SMILES, and every line does but a heading before them - at one place on
    each: its first word, its last word, or one column of a table with tabs,
    semicolons or commas. At least one of them is plainly a SMILES, not what
    a word looks like as well: of two atoms or more, no compound or group
    chemists write so (CO, NBS, OCN), and with a double bond, a ring's digit, a
    branch or a bracket in it - or of letters alone, at least half of them
    carbon. So CCO and CCN are a list, and so is CO beside CCO; CO and NO,
    ICON and BOSS, C, N and O, C-C and C-N are words, as are lists of names or
    formulas, and a paragraph.
  - A SMILES with a slip in it may stand among them where more lines read than
    do not, and two are plainly SMILES. A compound's name or formula there, and
    the text is no list. Under a heading that says SMILES, two that read are
    enough, whatever the other lines hold, and so are two lines given as SMILES
    on the clipboard by another program.
  - The name is the rest of a line of words; of a table, the column headed as
    one ("name", "compound", "ID"), else the column after the SMILES, or before
    it, that is not numbers alone. Of several columns of SMILES, the one headed
    so is taken, else the one more of whose cells are plainly SMILES, counted
    to five, else the first. The other columns are left, and the card says so,
    by their headings where they have them; a heading line that says nothing of
    a SMILES it names as left out too.
  - Pasted anywhere else - in Quick Add's SMILES field, words being typed, a
    table's cell, a conversation's box - it goes in as text does there; and a
    file of them opens in the column of texts.
- On empty space with nothing selected, a right-click opens *Paste* and
  *Select all*, with the canvas's own items under them (the table of
  menus above); the selection's menu has *Cut*, *Copy* and *Copy as
  SMILES*, and *Paste* when it was opened on empty space.

Each compound a name can be of has a row of its own over the field's width: its drawing, the name Meno writes for it, whole, and its formula; past eight it is said how many more there are. A paste waits at most 300 ms for a name to be read; then it is words, and nothing is said of a compound missing.

*Copy as name*, under *Copy as SMILES*, copies the names of the structures selected, one a line in the order of the SMILES. Under the item stands, once it is known, that a name is right but may not be the preferred one, or why there is none; where one of several structures has no name, none is copied. It puts no R or S on the drawing. Where one structure alone is selected and has two names, the one of its class and the systematic one, the item opens in place to both, the one given first on top, and the one pressed is copied; *Add name* does the same and puts it on the page. Pressed before the names are known, and of several structures, it takes the first of each. That a name may not be the preferred one is said of a systematic name only.

## Who does what

- **TypeScript** holds the model, the gestures and the drawing - everything
  that has to answer within a frame. No Python in the drawing path.
  Too many bonds is Meno's own rule (lib/chem/perception/overBonded), and
  the hydrogens an atom carries but is not drawn with are Meno's own count
  (lib/chem/perception/hydrogens): each label's H are written from it, and
  the rule judges a bond's share of an atom's valence by the same count.
- **RDKit** decides chemistry: aromaticity, SMILES, stereo perception and
  CIP labels. (2D coordinates -
  clean-up - are Meno's own layout engine's, in TypeScript: 4a below.) It
  runs in the Python
  sidecar, in an environment the bundled `uv` builds on first launch;
  downloading it then, rather than shipping it, keeps Meno itself small, and
  the workflow side will need far more packages than this. Calls are
  asynchronous, and the editor stays usable while the environment is being
  built.
- **MOL V3000** is what passes between the two. The same writer saves files.

## Work, in order

Status: **done** (merged), **PR** (open), or blank.

### 1. What is broken now

| | |
|---|---|
| Atoms that cannot be picked up (stale bounding sphere, audit H2) | PR #23 |
| OH/HO flipping near vertical, at rest and mid-drag | PR #24 |
| Aromatic bonds (MOL order 4) imported as triple bonds | PR #27 |
| Opening a file counts as an edit: the tab is dirty at once, and undo empties the canvas | PR #28 |
| Closing a tab throws edits away without asking; the dirty mark is never shown (audit G2) | PR #29 |
| A double-click draw is two or three undo steps, not one | PR #26 |
| Wavy bonds notched at every joint (audit H3) | PR #31 |
| A carbon with no bonds is not drawn at all (ACS writes CH4) | PR #37 |
| A lone water drawn OH2: an atom with no bonds is written as its formula is, hydrogens first for groups 16 and 17 (H2O, H2S, HCl, H3O+) and after the symbol for the rest (NH3, CH4) | PR |
| An RXN file's structures run into its arrow: spaced by what is drawn, labels included - half a bond clear of the arrow, a bond between two structures on a side - and placed by the middle of what is drawn, not by the atoms' centroid | PR |

### 2. Drawing style as data, and one way of drawing

The move preview is a second implementation of the drawing, and it is where
every recent regression has been. It trims bonds at labels by font size
rather than by the label, picks double-bond sides with a simplified rule,
draws aromatic rings as Kekulé structures, sizes caps and joins on its own
terms, and holds three instances per bond where a hashed wedge needs seven.
Meanwhile the resting layers drop the dragged atom's bonds, which can turn a
neighbouring wedge round mid-drag.

Both go together, because both touch every layer.

**The drawing style**, as the maintainer set it out:

- **What it covers.** Bond length; line width; the width of a wedge's broad
  end and of a bold bond; double- and triple-bond spacing and how far the
  inner line is shortened; hash spacing; wavy amplitude and period; how ends
  and joins are finished; the label's font, size and clearance from its
  bonds; whether implicit hydrogens and terminal carbons are written; rings
  as circles or as Kekulé structures; colour, bold and italic.
- **Hashes at a fixed spacing.** A longer hashed bond gets more hashes, not
  wider gaps (PR #33). A short one - a hashed wedge to a label - gets three,
  closer together but a line width clear, set at even steps from the narrow
  atom (or its label) to the wide end, where three fit, in a style that
  asks for it ("Shortest hashed bond: Three hashes at least"): two read as
  a pair of lines (the maintainer, 2026-10-24). Meno's own style asks for
  it; a journal's keeps its spacing exactly, as its specification has it
  (2026-10-27), and a style saved before the setting is drawn at the
  spacing. Where a style asks for three and not even three fit a line width
  clear - a bond to a label under about half a style bond - three are drawn
  still, the gaps as deep as the hashes and both thinner where they must be
  - a round-ended hash's line as thick as the hash is deep - three marks
  seen apart (IUPAC GR-1.3: at least three).
- **A dashed bond** has three dashes at least, in every style (GR-1.3): a
  short one's gaps close up first, to a line width seen between two past
  their ends, then the dashes shorten - never shorter than they are wide
  where their ends are square, to round dots where they are round - and
  where not even that fits, the line thins, dashes and gaps alike: never
  one solid line, which would read as a single bond, nor two, nor none. **A wavy bond** shows three half-waves at
  least: where the style's period gives fewer - a short bond, or one a label
  cuts - the period shortens to a whole number of half-waves, the amplitude
  with it.
- **A hashed wedge's widest hash** stops a hash's clear gap short of a bare
  atom at its wide end, the bonds on from the atom starting there on their
  own: in Meno's own style (the maintainer, 2026-10-29) and, since
  2026-11-11, in every style - none of the journals' specifications says
  otherwise - and in a style that says nothing of it, as one saved before
  the setting (which then draws it short, not at the atom as before). The
  setting is "Hashed wedge: widest hash" (At the atom, Short of the atom).
  It holds only where bonds go on from the wide end: at a bare end bonded
  to nothing else, the widest hash is the bond's end in every style, or the
  wedge would have no end and look short (the maintainer, 2026-11-05). At a
  label the hashes stop at the label in every style. A picture draws it as
  the canvas does.
- **A bold bond's free end** is square, its corners rounded as a line's end
  is when ends are round - not a half circle (the maintainer, 2026-10-24).
- **A label in the front edge of a ring in perspective** - an
  azaferrocene's N, a Haworth ring's O put there. The thick edge stops at
  the label's room, where a plain bond would, cut straight across, and
  nothing is drawn between the letters' strokes: the corner filled between
  two such edges is a bare atom's alone. A tapered edge whose broad end the
  label takes keeps its breadth where at least four times that breadth is
  seen of it, as in every Haworth ring; it narrows from there down, and
  under three times it is the plain line it stands for, as in a ring bound
  to a metal, where what is left would read as a wedge of its own
  (lib/chem/layout2d `TAPER_LEAST`; by eye). One whose narrow end is at the
  label - the N at the ring's side - keeps its taper, which runs on into the
  thick edge. The page, copies and exports draw it alike.
- **More bond types.** Besides single, double, triple, wedge, hashed wedge and
  wavy: a quadruple bond, a plain bold bond, a bold dashed bond, a thin dashed
  bond, and a dative (coordinate) bond. A wedge, hashes or a wavy line belong to a
  single bond alone: a bond made double or triple loses its, and one is
  not given to a double or triple bond (2026-10-13; a double bond's
  either-configuration is its own).
- **A quadruple bond**, as octachlorodirhenate(III) and the tetraacetates of
  dimolybdenum and dichromium have between their metals. Held as a triple bond
  that is said to be quadruple (`quadruple` on a bond of order 3;
  `lib/chem/perception/graph` `isQuadruple`, `bondingPairs`), so that whatever
  asks whether a bond is multiple has its answer unchanged, and never as order
  4, which is an aromatic bond wherever orders are read from a file.
  - Drawn as four parallel lines, as far apart as a triple bond's three, two on
    either side of the line between the atoms: none lies on it, so none is
    joined to another bond's end (`lib/chem/layout2d` `multipleLines`). It
    takes the pointer as wide as they lie (`components/drawingUnder`
    `pressWidth`).
  - Its menu gives one between two metals of the d block only, groups 3 to 12
    (`utils/bondKinds` `quadrupleNot`, `perception/elements` `dBlockMetal`).
    Between any others its icon is grey, and says "Quadruple bond: only between
    two d-block metals"; so it is where the menu acts on several bonds and one
    of them is no such bond. A conversation's `set` asks the same.
  - A SMILES holds it as `$`, read and written between any two atoms. It counts
    four of an atom's valence: `C$C` has no hydrogens, and a metal takes none, as
    ever. A quadruple and a triple bond are two compounds to Meno's identity,
    and to whatever compares a structure with what it was - a step's record, the
    link to a molecule in 3D, an atom map (`perception/graph` `orderSaid`); a
    search for a structure that holds one of them does not find the other.
  - A MOL, SD or RXN file has no such bond: it is written as a triple bond, with
    a data Sgroup over its two atoms, its field `MENO_BOND` and its data
    `quadruple`, which Meno reads back into the bond it was where both atoms
    are metals (`lib/chem/quadrupleSgroup`); another program keeps a triple bond
    with data on its two atoms. A notice says so as the file is written, and as
    a copy is made, whose MOL file is the same (`chem/quadrupleWritten`).
  - That word is of the bond as the file has it. On a bond that is no triple
    bond, or joins an atom that is no metal, it is data and nothing else; and it
    goes once that bond is given another order or kind, or is deleted, in Meno
    (`chem/bondWord`), so that a bond made triple is written as a triple bond.
  - A molecule in 3D holds it too: made from the drawing, and in its MOL file, a
    step's entry and an atom map, it is said of the bond, and the molecule drawn
    as a formula has it again where it joins two metals (`chem/make3d`). What
    makes the 3D structure is given a triple bond, and in 3D it is drawn as one.
- **Where a wedge is read.** A wedge or hashes narrow at an atom state a
  configuration only where Meno's candidates put a centre (four groups, or
  three and a lone pair it keeps: docs/WORKFLOWS-FOUNDATION.md;
  `perception/stereo/candidates`). A wedge at a metal of the d or f block,
  or at an N+ with an H whose amine's N turns over (it loses its
  configuration through the free amine; one whose amine's N keeps its
  configuration is a centre as its amine's is, docs/CIP.md), states none,
  and the atom's tip says why: "it is a metal, whose
  groups are not surely tetrahedral, so a wedge at it states none".
- **A hashed or bold line read** (2026-11-19, the bold line 2026-12-03;
  IUPAC 2006 ST-0.3). Hashes drawn as a line (the bold dashed bond), and a
  hashed wedge drawn the wrong way round, are read as "below" at a
  stereocentre only where the text grades them acceptable: from the centre
  to an end group - an atom with at most one other group not a hydrogen
  (an H, a halogen, OH, NH2, a methyl, an ethyl, an ethoxy, a CHO) - the
  centre with no wedge of its own and no other such line
  (`perception/stereo/from2d` `linesRead`). Beside the text, the line is
  read so too where its other end is no stereocentre whatever its size,
  as the core's open places have it with nothing read (docs/CIP.md, *Open
  places*): a trigonal carbon (an isopropenyl's, a vinyl's, an aryl ring's,
  a carbonyl's or a carboxyl's), a triply bonded carbon, an amide's or an
  amine's N, and an atom two of whose groups are alike (an isopropyl's CH,
  a tert-butyl's C, a cyclohexyl's C1, norbornane's bridgeheads, a
  sulfone's S) - which end the line belongs to is then not in doubt (the
  maintainer, 2026-12-03: a bold bar or a row of hashes from a ring
  stereocentre to an isopropenyl, a phenyl or an acyl group is among the
  commonest uses of the notation). Which ends are stereocentres is the
  structure's alone, whatever the drawing states: a 4-methylcyclohexyl's
  C1 is one (cis or trans to the methyl), so a line to it states neither
  end; a sulfoxide's S is one by its lone pair, so a line from it to an
  end group is read at it. A bold bond with no wedge (the
  bold bond) is read on the same terms as "above", the solid wedge it
  stands for (the maintainer, 2026-12-03: a notation in very common use).
  This is a departure in what Meno reads: ST-0.3 does not accept the
  unwedged bold bond for drawing a configuration; what Meno draws itself
  is unchanged, a wedge. One bold line and one hashed line at a centre are
  both read (a quaternary centre with one group up and one down). A
  centre with a wedge narrow at it is read from the wedge, the line not
  looked at. Otherwise the line states nothing, and a centre with no
  wedge of its own is open, saying why: "a hashed line between two
  stereocentres states neither" (both ends open), "a hashed line to a
  group of this size does not say which end it belongs to" (to an
  allene's end), or "two hashed lines at one atom" - and for a bold line
  "a bold bond between two stereocentres states neither", "a bold bond to
  a group of this size does not say which end it belongs to", "two bold
  bonds at one atom". On the canvas such a centre is marked with the
  dashed ring, its words the sentence a figure's note gives for the same
  line ("A bold bond between two stereocentres states neither: none is
  read here."; `lineOpenSaid`), whether or not the structure holds a wedge
  or a double bond elsewhere. A hashed line along a ring bond - a ring's far edge in
  perspective - states nothing ("a hashed line along a ring bond states
  neither end"), nor a reversed hashed wedge along one. A bold ring bond is
  a ring's near edge in perspective (ST-3.3), never a wedge: at a centre
  of a ring read in perspective it is read as that edge, and nothing is
  said of it; at a centre of a ring drawn flat it states neither end ("a
  bold bond along a ring bond states neither end"), a centre left open for
  it not marked on the canvas, as it is no line out of the centre. In a
  flat ring of five or six it is only bold, no second line at its atoms:
  a bold line from one of them to a group is read as any other. A ring
  of three is the one ring read (the maintainer, 2026-12-03): where its
  two bonds to one atom - its hetero atom (an epoxide's O, an aziridine's
  N, a thiirane's S), or in a ring of three carbons the carbon the two
  share (a cyclopropane's CH2 or CMe2, as terpenes are drawn) - are both
  hashed lines, or both bold, and its third bond is plain, that atom is
  read as behind (in front of) both other atoms of the ring, each read
  where it is a stereocentre as from the wedge that states so, narrow at
  it. This too is a departure in what Meno reads, from ST-0.3 and ST-3.3;
  what Meno draws itself is unchanged, wedges. A wedge narrow at such an
  atom, or a line to a group read as one, has the say there, and a second
  line of the same kind at it leaves it open ("two hashed lines at one
  atom"); the shared atom itself is read only from a wedge narrow at it.
  One hashed and one bold, or only one of the two drawn so, states
  nothing: the atom is open in its bond's words, and marked on the canvas
  for a bold bond too, as a ring of three has no near edge to be read. An
  allene's end is no end group: a wedge out of it states the allene's
  axis. Exactly one such line is narrower than the text, which allows
  two: the safe side. A solid wedge the wrong way round and a dashed line
  state nothing, as ever. Meno never draws these forms; it reads them
  where a chemist or a figure does. A figure's even hashes - no end
  narrower - are such a line, and its bold bars such a bold bond.
  Turning such a line over (exchanging wedges) makes it the wedge it then
  states, its look let go; Clean-up lays out what it reads, its own
  wedges placed, and a line that states a centre Clean-up puts its wedge
  on is made plain, so that the centre is stated once; a line that states
  nothing stays as drawn. What 3D is made from, and what a file, the
  clipboard and a plugin are handed, carries each line read as the wedge
  it states (`forFlatReaders`): the configuration the page reads and
  labels, so 3D asks nothing of such a centre.
- **A wedge's narrow end is kept by atom** (`Bond.narrow`). A wedge or
  hashes, and a ring's bond in perspective, are narrow at the atom they
  were drawn, read or laid out narrow at, and stay so while bonds are
  added to or taken from either end. Before, the narrow end was the end
  with more bonds unless the bond said otherwise, counted again after
  every edit: two bonds drawn out of a wedge's wide end could move it to
  the other atom, turning one configuration into another with nothing
  said. A wedge read with no narrow end - from a file that holds none -
  is narrow at the end with more bonds as the edit leaves it (its first
  atom on a tie), and from then on keeps it. A wedge or hashed wedge freshly
  given to a bond is narrow where the next paragraph says; one chosen from
  a bond's menu is narrow there too, whatever end the bond was narrow at
  before - a plain bond the click's round left narrow at its other end, a
  wedge turned about (until then it kept that end, so a wedge chosen after
  the round came out the other way round). The key 1 on a single bond, and
  a click, run plain, wedge, hashes, and plain again with the other end
  narrow next time round; the wedge's icon in its menu, pressed again,
  turns its narrow end to the other atom. Only these two turn a wedge
  about.
- **Where a fresh wedge is narrow** (`chem/drawing.ts` `freshNarrowEnd`).
  A wedge says something of the atom at its narrow end only (IUPAC 2006,
  ST-1), so a wedge or hashed wedge given to a plain single bond - by the
  key 1, a click, its menu, or a conversation that names no end - is
  narrow, by the structure the bond is in, whatever the drawing states:
  1. at the end that is a stereocentre, where the other is not - on
     4-tert-butylcyclohexan-1-ol's bond to its tert-butyl, at C4;
  2. else at the end that can be one, where the other cannot - on
     tert-butyl-, isopropyl- and phenylcyclohexane's bond to the ring, at
     C1, never at the tert-butyl's C, the isopropyl's CH or the phenyl's
     carbon. An atom that is not one cannot be one where two of the groups
     that hang from it alone are alike, as a tert-butyl's three methyls are,
     whatever the rest of the structure holds; cyclohexyl C1 can, its two ring
     branches being alike only while the ring is (lib/chem/perception/stereo
     `structureCentre`);
  3. else - both ends, or neither - at the end on the structure's side,
     never at a group's own centre: at a ring's atom, where the other end is
     in none (tert-butyl- and isopropylbenzene's ring carbon, octylbenzene's
     though the chain is longer; (4-methylcyclohexyl)ethanol's ring C1, where
     both ends are stereocentres); else, the bond in no ring, at the end with
     more atoms other than H on its side once the bond is cut
     (2,2-dimethylheptane's C3, not its tert-butyl's C; pentane-2,3-diol's
     C3, where both ends are stereocentres);
  4. else as a wedge read with no narrow end is (above).
  A bond drawn out from an atom to a new one is narrow at the atom it was
  drawn from: the new atom is no stereocentre and has nothing behind it. Where the key 1's round left a plain bond narrow
  at its other end, the next wedge is narrow there: the person's choice
  holds. Nothing already drawn turns about: a wedge drawn, read from a file
  or laid out keeps its narrow end. Before, a fresh wedge was narrow at the
  end with more bonds (its first atom on a tie), and so at a tert-butyl's C
  on its bond to a ring.
- **A Fischer projection** (2026-11-18). A structure drawn as one - each
  stereocentre a cross of four plain bonds on the page's axes, the chain
  upright, its centres one above another - states no configuration of
  itself, and Meno guesses none: plain bonds lie in the page. Its menu (a
  right-click on any of its atoms or bonds) offers *Read as Fischer
  projection* (`utils/fischer.ts`). At each cross that is a stereocentre
  (four bonds, in no ring, each within the reader's 10 degrees of level
  or upright, its four groups unlike - or only its two upright groups
  alike, each holding such a cross, as the middle carbon of ribitol and of
  xylitol: told apart only by the configurations about it, which the CIP
  then reads r or s, or none where it is no centre, as in D-arabinitol),
  the two level bonds become solid
  wedges narrow at it and the two upright bonds stay plain: the horizontal
  groups toward the viewer, as the Fischer projection of the acyclic form
  has them (A. D. McNaught, Nomenclature of carbohydrates (IUPAC
  Recommendations 1996), Pure Appl. Chem. 68 (1996) 1919-2008, 2-Carb-3),
  and a cross with two like wedges opposite is a form the reader reads by
  its ordinary rules (IUPAC 2006 ST-1.1.3, ST-1.8). One step, undone as
  one ("Read as a Fischer projection"). Nothing is stored to say it was a
  Fischer projection: the wedges say it.
  - The centres must stand one above another: the line from the topmost
    to the lowest within the reader's 10 degrees of upright, however many
    there are, each within a quarter of a bond of that line.
  - Not offered where no cross lies on the axes (a chain turned a quarter
    has its crosses side by side, not one above another), at a metal (a
    metal drawn as a plus is read as drawn, square planar where it surely
    is), where a cross's
    bond is already a wedge, hashed, bold or dative, at a ring atom, or
    where a cross's groups are alike otherwise (it is no stereocentre; such
    a cross among others is left plain).
  - A single cross has no chain to tell up from down by: it is read as it
    lies, on the chemist's word. Turned a quarter before the command, it
    gives the enantiomer.
  - A cross of plain bonds, in no ring, read from a PDF's figure says so at its centre
    - "Drawn as a cross of plain bonds: no configuration is read. Read as
    Fischer projection, if it is one." - and nothing is read until the
    chemist asks (`lib/figure/structure.ts`).
- **A bond in front of another.** Where two bonds of one structure cross
  and no depth says which is in front, Clean-up says it where the
  configuration does (docs/LAYOUT-2D.md, *Two bonds that cross outside a
  cage*), and the chemist says it anywhere: a right-click on
  either bond, near the crossing, offers one row, *Crossing*, which eases
  open to *In front*, *Behind* and *No gap*, said of the bond clicked. The bond behind is drawn with a gap where it passes
  the other (IUPAC 2006 ST-3.1: the front-to-back order of crossing bonds
  shown by a small discontinuity in the one behind), the gap easing open
  and closed as the page's changes do. The row says the one that holds,
  said of the bond clicked: on the bond behind, *Behind*; on the
  one in front, *In front*; with no mark, *No gap* (`chem/crossings.ts` `crossingMenu`). *No gap*
  takes the mark away, and the other of the two turns it round. Each is one step, undone and done again ("Bond in front",
  "Bond behind").
  - What the chemist chose wins over Clean-up, whichever of the three it is, and stays after the next one. `Bond.behind` is the one list the
    drawing reads; `Bond.behindLaid` names those of it that Clean-up laid, which the next Clean-up lays anew, and `Bond.noGap` the crossings
    the chemist chose *No gap* for, where Clean-up lays none (`chem/crossings.ts` `gapsLaid`).
  - A gap Clean-up laid goes with the configuration it came from: a step that turns or opens a centre at the crossing, beside it, or where the
    small rings beside it meet takes the gap away in the same step (`gapsLetGo`, from `configuration/watch.ts`); the next Clean-up lays it as
    the configuration then has it. The chemist's own stays. Only a gap that was there before the step goes so: a structure put down with its gaps
    (typed, pasted, placed by a conversation, a copy) keeps them.
  - It is kept on the bond behind, by the other bond's id
    (`Bond.behind`), never both ways round, and nothing silent ever says
    it again where nobody said it. While a move goes on it is kept: the
    bonds dragged apart are drawn whole, and dragged back across, the gap
    is there again. A move that ENDS with the two no longer crossing takes
    it away, in the move's own step (undone, both come back) - a turn made
    together with molecules in 3D as well (`store/moveSettled`) -, and so does
    any other edit that takes them from crossing to not crossing - an atom
    moved by Clean-up or a command, an end given another atom - in its own
    step. Deleting
    either bond takes it away. Copied and pasted, it follows the bonds'
    new ids; a mark whose other bond was not copied is dropped. Turning a
    structure over exchanges front and behind, as a depth would.
  - Where all four atoms of the two bonds carry a depth (a cage as
    Clean-up draws it, a tool's projection), the depth says which bond is
    behind, and the row is not offered. An edit that gives all four a
    depth takes the mark away in its own step, and it does not come back
    if the depth goes. Where only some of the four carry a depth, the
    mark says it, and the row is offered (`chem/crossings.ts`; the
    order in `lib/chem/layout2d.ts` `brokenBehind`: the depth, then the
    mark, else neither broken).
  - It is a look: the drawing says no configuration by it alone.
  - One crossing at a time: its choices act on the bond clicked, not on a
    selection.
- **Rounding is all or nothing.** When ends and joins are round, every end is
  round - double and triple bonds included, which today are not. When they
  are square, every one is square.
  A wedge's wide end or a bold bar's end, where one bond carries straight on through it, is cut
  square across at the atom - past it by the bond's own line's half width,
  never into a triple bond's or a nitrile's lines (a solid wedge into
  efavirenz's alkyne stood 0.2 of a bond into the C≡C, a spike between its
  outer lines) - and its two corners are rounded like any free corner (they
  were left sharp).
  Where a bond goes on from it at an angle - the CH2OH of a glucose drawn on a wedge, an ethyl - the end is cut
  along that bond, and the corner on the other side of the atom from it is free too, and rounded alike: by half
  a line's width, the point alone, the wedge's edges, its length and its width as they were. A corner keeps its
  point only where a line runs on from it (`runsOnFrom`), as at an isopropyl's two bonds; hashes, dots, a wave
  or the gap after a dash are no line to run on, and the corner there is rounded.
- **Two thick bonds at a bare atom** - a wedge's wide end and a bold bond,
  or two bold bonds - are joined to each other alone, one thick line round
  the corner, whatever thin bonds meet the atom too (a group up or down at a
  Haworth ring's front corner, a substituent drawn by hand): a thin bond
  starts at the atom, inside the corner. At a labelled atom the bonds stop
  short of the label, as ever.
- **A bond's end at a label.** A bond ending at a labelled atom stops
  short of the letter it ends at by the label's clearance, measured along
  the bond past the furthest that letter reaches (a bond meeting an N's
  flat side at a slant stops as far out as its corner). Every other letter,
  index and charge of the label is kept as clear of the bond's ink, at
  every angle and letter by letter, as near as it comes - square to the
  line or slantwise past its end - never nearer and never further: a bond
  rising past a Cl's l stops where the l is that clearance from it, and
  the space between two letters' tops stops nothing (IUPAC GR-2.1.5: a
  bond comes close to its label without touching its letters). Where the
  labels at a bond's two ends would leave less than a third of it seen,
  that rule stands over the clearance (`BOND_SEEN_LEAST`, docs/LAYOUT-2D.md),
  save for the lines of a multiple bond between two metals, which always end
  at the letters.
  The page, a copied picture and a saved picture draw the same ends.
- **Units.** Every length can be given in points or as a fraction of the bond
  length, whichever the user prefers.
- **Scope.** An application default; a document's own style over it; and
  per-bond and per-atom overrides over that (a coloured atom, a bold bond).
- **Where it is set.** Settings holds the application's style, and
  *Styles…* (a right-click on empty space) gives a
  document one of its own. Either is
  a preset - ACS 1996, RSC, Wiley, Nature or Slides (ACS 1996 heavier, its
  labels in IBM Plex Sans Medium, for talks) - and what was changed from it;
  every setting has its name, description, unit and range in
  `styleFields.ts`, and the preview is drawn by the same layout as the
  canvas. The application's style is kept in `settings.json` in the app's
  data folder; a document's stays with its tab, as MOL and SD files hold the
  structure only. (PR #46) A part's own colour, a label's side and
  its weight (*Label weight*, above) are set from its menu.
- **Reaction arrows.** The style also sets how a reaction arrow is drawn:
  its line's thickness (a bond's, unless set), its head's length and width,
  and how far the back of the head is drawn in towards its point - none
  draws a triangle, more a barbed head. An arrow can set any of these for
  itself, from *Arrow style…* in the menu a right-click on it opens: a panel
  beside the canvas, where a setting left alone follows the style. The
  canvas and the settings' preview draw the arrow from one outline
  (`lib/chem/reactionArrow.ts`).
- **Defaults.** ACS 1996, exactly, as a preset. The default is Meno's own
  style built on it: ACS 1996's proportions with round ends and joins and
  labels in IBM Plex Sans, which is also the app's own typeface - its
  capital I has serifs and its l a tail, so Cl never reads as CI (PR #47) -
  and drawn in the black of Meno's palette, #141414, a little softer than
  the pure black the journals' styles keep for print (the maintainer,
  2026-10-11).
- **Typefaces.** Any typeface on the computer: a label is placed and
  cleared by that typeface's own letter shapes, read from its file when it
  is first used (the app hands over one face of a collection, with its
  character map made plain). ASCII letters of Arial (Helvetica too) and IBM
  Plex Sans come from tables written ahead of time by
  `scripts/fonts/labelMetrics.ts`, so a label sits the same before a file
  is read and in tests. A character the typeface lacks - Japanese, above
  all - is set in IBM Plex Sans JP, which comes with Meno; a typeface that
  cannot be had or read is set in IBM Plex Sans. The baseline follows the
  typeface, so a capital sits on its atom as ACS 1996 sets Arial's. (PR #48)
  A typeface's name is letters of any script, digits, spaces and
  `- _ . ' & +` (`isTypefaceName`, `lib/chem/styleFields.ts`): a style
  from a file or the settings naming one with anything else - a quote, an
  angle bracket - keeps its preset's typeface, and the computer's own are
  offered only where their names are such.

**One way of drawing:**

- **The preview drawn by the resting code**: the model with the dragged atom
  moved, laid out by `layoutMolecule` and drawn by the same layers. Nothing
  about a drag is drawn any other way. (PR #38)
- `ExtendPreview2D` goes the same way. (PR #38)

### 3. RDKit in the sidecar

- A `uv` binary for macOS alongside `uv.exe`, and each platform's bundle
  carrying only its own (a Mac build currently ships the 57 MB `uv.exe`). (PR #42)
- The managed Python and uv's cache kept under the app's data directory, not
  the user's. (PR #42)
- A `chem` profile: RDKit and its dependencies, locked for every platform with
  hashes and installed with them checked; warmed up once after installing
  (the first import of RDKit takes about 15 s on a Mac, later ones 0.15 s).
  The download asks first and goes on the network's record like any other.
  (PR #52)
- A dedicated worker that answers a fixed set of requests (not the console's
  run-any-code worker) - SMILES in and out, and per atom and bond
  hydrogens, valence errors, aromaticity and CIP labels - kept off the
  network, and a typed, asynchronous client for it on the TS side. (PR #52)
- A MOL V3000 writer in TS. (PR #40)

### 4. Editing a chemist expects

All hover-based, as above.

- Delete an atom or a bond; delete a selection. (PR #54: the atom or bond
  under the pointer, by Delete or Backspace or from the menu a right-click
  opens there, one undo step each; a bare carbon left with no bonds goes too.
  PR #66: the selection, by the same keys or its menu, in one step.)
- Selection: Ctrl/⌘ and a click on an atom or a bond adds it or takes it
  out, Shift and a click everything along the bonds to it, a long press a
  whole structure, a box or a lasso what it holds, a click alone the atom
  or the bond alone, and a click again on it edits it (*How it is worked*);
  move, rotate and flip what is selected.
  (PR #66, as above.)
- Elements without typing; charges, radicals and isotopes, drawn as
  superscripts and carried through the model, the files and the hydrogen
  count. (PR #65: charges, radicals and isotopes read from files and
  SMILES, kept and written back; the H an atom carries follow its charge.
  Drawn as the maintainer has it: a charge of one in its circle (⊕, ⊖),
  larger ones plainly (2+), after the label and above the line or, where a
  bond runs there - one of the atom's own, or another beside it, as the
  near edge of the ring a phosphonium's P hangs from - beside it, where it
  covers no bond's line, of the atom's own or of another (a minus crossed by one
  reads as a plus: octachlorodirhenate), and at a metal bonded to another
  with a charge of the same sign on its own side of the two, so that each
  has its own by its own ligands; a charged carbon a bare vertex with its charge beside it; a radical a dot; a mass number before the symbol.
  Two electrons of an atom's own (Brecher 2008, GR-5.3): a triplet's two
  unpaired electrons on two opposite sides of the symbol, well apart -
  above and below, or left and right where a bond or its H is in the way;
  a singlet's pair - a singlet carbene's, a lone pair in GR-5.2's sense -
  two dots together square on one side, above where it is free, parallel
  to that side. A charge set beside the symbol keeps off their sides.
  Either way the C is shown, whatever the style says of a charged carbon:
  GR-5.3 finds leaving it out acceptable and showing it preferable.
  Circled or plain, and a charged carbon's C, are the style's. Set by
  typing - N+, NH3+, O-, Fe2+, 13C, or a charge alone - by + and - over
  an atom, or from its menu, which also gives or takes an unpaired
  electron. On a complete label on one single bond the two keys give the
  ion a chemist means by it, the charge on the group's own acidic or basic
  atom and its H gone from it or come to it (`lib/chem/chargedLabel`):
  CO2H with a minus is CO2-, SO3H SO3-, PO3H2 PO3H-, CH2OH CH2O-, CONH2
  CONH-; CH2NH2 with a plus CH2NH3+; and the other key gives the label
  back. An acid's OH comes before another OH, and that before an amide's
  NH. Where the group has no such atom, two that differ, or no label that
  says the ion, the charge is at the atom the label is bound by, as on any
  atom. A number before a symbol is a mass number where the element has
  that isotope (`lib/chem/isotopes` `isotopeMass`), else words: 80C, 24h.)
- **One drawing writes a charge one way** (the maintainer, 2026-12-26). A
  charge of one written in a label - BF4-, NMe3+, CO2-, [Cu(MeCN)4]+,
  the two of CH(NH3+)CO2- - is a sign in a circle where the style circles
  an atom's, of the same circle, size and height, and plain where it does
  not (lib/chem/abbreviations `chargeCircled`, asked by lib/chem/layout2d
  `buildTextLabels`): NMe3+ typed is drawn as NMe3 with its charge set at
  it, beside the label where a bond runs through its place, and where a
  hand put it, in a circle or plain. Beside the label it stands as near its
  atom, the way its bonds leave most room, as it is clear of the letters
  there and of the bonds (`outOfLetters`): over the N of NH3+, of NMe3+ and
  of NMe3+ Cl- alike, whatever else the label says. Where the H's stand
  over the symbol - the NH2+ of a chain, of piperidinium with its N at the
  top - their 2 is set low, where the charge after the symbol is written:
  the charge then goes on along its line, at its own height, past the 2
  (`pastItsLetters`), toward the upper right of its atom, as IUPAC's
  recommendations of 2008 prefer (GR-5.1); to the symbol's left where a
  bond or another label is on that side; and beside the label as above
  where neither is clear. One H over its symbol, NH+ or OH+, leaves the
  charge where it is written. Nor does it stand on
  another atom's charge or letters: two atoms near each other may each send
  theirs to one place - the two N+'s of Selectfluor, a cage drawn in space,
  one before the other - and one of the two then goes where it is clear
  (`chargesApart`), the first of them from the left, whatever the atoms are
  numbered; one put by hand stays, and the others go round it. One of more is plain in a label too:
  SO42-, SO4 2-, PO3(2-), [SiF6]2- - and it, as the sign of an ion beside
  the group, is of the label's letters: a bond stops short of it, and it
  is not taken hold of. Of ions side by side - NMe3+ Cl- - each single charge
  has its circle; a sign after another on its line with nothing between
  (NMe3+Cl-) is plain. The runs a label is read in
  (`labelRuns`) hold the sign as a letter; the drawing alone circles it, so
  the page, a thumbnail, a slide and its change into the next, print, SVG,
  PNG, PDF and a copy into Office have the one drawing, and Quick Add's
  rows and the list of abbreviations set a label the same (`FormulaText`,
  `circled`). Words over an arrow, text on the page, tables, names and
  formulas are text: their signs are plain. While a label is typed its sign
  is a letter too, an atom's as a label's, and goes into its circle as the
  label is kept.
- **An ion is typed as it is written** (lib/chem/chargeWritten, the one rule
  for an atom, a label, Quick Add's field and rows, and words on the page):
  its charge straight behind it (Fe3+, SO42-, Cr2O72-), behind a space
  (SO4 2-, Cu(NH3)4 2+), in parentheses (Fe(3+), PO3(2-)), or its sign as
  often as it counts (Fe+++). The figure that is the charge is raised with
  its sign, the counts stay low. Which figure that is, where none of these
  says it: of two digits or more before the sign the last, where it is 2 to
  9 (SO42-, Hg22+, but C60-, a cage); a single one is a metal's or an
  element's charge where the element has that ion (Fe3+, O2-, N3-), else a
  count (NO3-, I3-, H2+). On an atom O2- and S2- are oxide and sulfide, and
  N3- is nitride; typed in the field, N3- is azide (nitride is N 3- there); in
  words they are set as superoxide and disulfide (*Text*, below).
  An ion alone on the page is read (`ionsTyped`): the one the same letters
  in square brackets would be, or one of a short list (`OF_FEW`: Hg22+,
  I3-, Br3-, CN-, N3-, OH-, SH-), or a group on an O or an S with its minus,
  written from that atom or to it: OMe- and MeO-, OPh- and PhO-, OAc- and
  AcO- (`oneIon`); several with a space between, each counted, are
  read together (Na+ Cl-, Ca2+ 2Cl-) - but an O-, an S- or an N- by itself is
  no ion, an electron short nobody wrote. On a bond the first or the last is
  the group there and the others stand beside it, NMe3+ Cl-, CO2- Na+, and
  one salt is one label however it is typed: Cl- Me3N+ and Cl- NMe3+ are read,
  kept and drawn as NMe3+ Cl- (lib/chem/labelOnBonds `ionsFromBond`); at a
  left end the group comes last, at its bond. So is a salt typed with no
  space: CO2-Na+, NH3+Cl- and N2+BF4- are kept as CO2- Na+, NH3+ Cl- and
  N2+ BF4-, where the ions are of both signs and what is behind a hyphen is
  a metal's ion or ammonium; any other hyphen is a bond, CH2-NMe3+
  (lib/chem/chargeWritten `ionsBeside`). Alone on the page such a label
  has an H where the group's bond would be, as a group's label has:
  trimethylammonium chloride. What is no ion Meno knows stays words, set
  the same, with the mark words have. A label of a page of an earlier
  version that was words and is an ion now is marked once as read otherwise
  (chem/labelsSince). Where a label is not read, or is a symbol - Nu-, E+,
  M2+ -, *Copy as SMILES* writes its charge on the star that stands for it,
  [*-], [*+], [*+2] (`chargeInAll`), and none where another sign stands
  within the label, CH(NH3+)X-: what they come to is then not told.
- **A label's counts** are read up to a formula's (lib/chem/countsWritten
  `countPastMost`): a text is read by writing out what it counts, so one
  that counts more than 500 atoms and groups in all - CH2999999, or a
  hydrate of a hundred thousand waters, each count as often as the bracket
  round it says - is found so by its figures alone, before anything is
  written out, and is words: not read, with the mark words have. Quick Add
  names the count it does not read. The largest formulas there are, a
  polyoxotungstate's 240 atoms, are far within it, and no name in the
  dictionary counts so much. Nor is a complex read with more than twelve
  ligands and groups to each metal its formula has, the most one holds
  (lib/chem/ligands `boundPastMost`): Rh13(CO)24 is, Ni(CO)99 is not.
- **A carbon whose bonds run straight through it is written** (`cumulatedShown`):
  between two double bonds - an allene's middle, a ketene's, CO2's (O=C=O
  would read as O=O) - and the C of a carbonyl, a cyanide or an isocyanide
  on a metal, M-C≡O, M-C≡N, M-C≡N-R, whose two bonds lie in one line:
  written, the ligand reads as CO, CN or CNR, its atoms atoms still. So is a
  carbon with a charge at a triple bond's end, its charge with it: carbon
  monoxide's (C- and O+), an isocyanide's, a cyanide ion's. An
  alkyne's carbons, a nitrile's C, an acylium's (R-C≡O+, on no metal) and a
  bridging carbonyl's (three bonds) stay bare vertices.
- **Labels typed in place** (the maintainer, 2026-10-10: no HTML box;
  2026-10-18, as it is now). A label is written where it stands, drawn by
  Meno as words on the page are (*Text*, below; `LabelTyping2D`), but set by
  the label's own rule (utils/writtenLetters): as the drawing sets it once
  it is kept, so that no letter changes at Enter but a charge of one, which
  goes into its circle - an azide's N₃ with its 3
  low, R¹ with its 1 raised, Sn-Bu, butyl on sulfur on an atom, with its n
  in italics, where words on the page name tin's bond. In the drawing's
  typeface at its size, its first letter on the atom - a two-letter symbol's
  middle - with the caret, what is selected and what an input method
  composes drawn over it, and nothing under it: no light. The drawing draws
  no label for the atom meanwhile - the label it had, its charge too, fading
  out in DURATION.quick - and its bonds stop short of what is written as
  they would of a label (lib/chem/layout2d `Writing`). Typed through the
  field words on the page are typed through (`pageField`), laid at the caret
  so that an input method's candidates show there - an input method's
  full-width letters are taken as the ordinary ones once it gives them; Cut,
  Copy, Paste and Select All work on its letters as on words.
  - **A label with an R atom behind it** - R²N, an N with the substituent R²,
    from a reader or a file (docs/CTFILE.md, the table of what is drawn) - is
    typed R2N, and says so when it is opened to be edited, its 2 raised while
    its letters are those. Closed as it was, or typed again, it is kept with
    what is behind it (`labelKeptOver`, utils/labelTyping): nothing is
    written, no step - as is any label Meno does not read that has a group
    behind it. Any other letters are a label of their own, as over any
    label: R2NH is an N with two R's. With no such atom behind it, R2N is
    two R's too.
  - **An R atom's number is typed raised with `^`**, as a charge's figure is
    (SO4^2-): R^2N is R²N, (R^1O)2CH an R¹O twice, and R²N typed on a keyboard
    that has the ² is the same. The label's letters hold it (`rNumbersIn`,
    lib/chem/rNumbers), so it is saved, copied and drawn so with nothing
    behind it. The ^ is not drawn. An R atom alone is R1, or R1,2 for one that
    is 1 or 2, and says all its numbers when it is opened.
  - **A letter typed goes to the atom under the pointer when it is not
    among those selected, and to a whole structure's atom alone; several
    atoms picked take it together** (the maintainer, 2026-12-02; until then
    the selection's atoms took it wherever the pointer was, 2026-11-14, and
    before that only with the pointer on one of them, 2026-11-11). The
    pointer on an atom not selected, that atom alone takes the letter,
    whatever is selected, and the selection stays as it was. Several atoms
    picked - part of a structure - take it together, the pointer on one of
    them or on empty space: the label is typed once and written on every
    one of them as one undo step ("change 3 atoms to OMe"), the letters
    shown on each as they are typed, their bonds drawing back for them, the
    caret on the one nearest the pointer, and the count beside it ("3
    atoms", those out of view counted too). Whole structures selected -
    every atom and bond of each, more than one atom or bond, the menu's own
    test (`wholeStructures`, utils/menuScope) - the atom under the pointer
    alone takes it, and with the pointer on no atom the letter does
    nothing, as nobody relabels a whole molecule. A structure with all of
    it selected but the H's that go along with its atoms (*Selecting*) is
    whole here too (`withTheirHydrogens`, utils/selection); any other H left
    out leaves atoms picked. One
    atom selected and the pointer on no atom, its label opens with the
    letter; with no atom selected the atom under the pointer takes it, as
    before
    (utils/labelTyping `labelBegunOn`). Kept, by Enter or a press
    elsewhere, it is written on exactly the atoms it was begun on - those
    its letters were shown on while it was typed - whatever is selected
    then (`labelEdit.atoms`). Begun on several, the pointer
    moving does nothing to it: Enter keeps it, a press elsewhere keeps it,
    Escape lets it go. *Edit label* on a selected atom's menu writes on
    every atom selected, the field opened on that atom. Atoms alone take
    it - bonds, words or a picture selected with them have none; with a
    reaction arrow chosen alone and the pointer on no atom, what is typed is
    words over the arrow (*Words typed in the field*) - and the
    keys that already mean something - Delete, + and -, the bond keys - mean
    it still. A bond selected alone is not its atoms selected (*Selecting*),
    and a letter typed never goes to a bond's two atoms (the maintainer,
    2026-12-20; until then it did, with `atomsTaken`, utils/selection, which
    moves, copies and turns still use): with atoms selected too, the atoms
    selected take it as for an atom selection; with bonds alone selected
    (words or a picture with them too), the atom under the pointer takes it
    as with nothing selected, and with the pointer on no atom nothing happens -
    no label begins, nothing changes, no undo step.
  - A space typed is seen (2026-10-19: spaces typed were not, and piled
    up unseen): one between letters is set as typed, a run of them as
    wide as it is - a label may be a reagent's name, Grubbs II - and
    those at either end hang off its letters, the caret a space on for
    each, so that the letters stay where they are. Kept, it is kept
    without those at its ends: nothing drawn moves.
  - Begun by a letter typed over an atom - O, then the pointer moved on,
    is O -, or by the "(" of a group in parentheses, (MeO)2CH, by what the
    key gives, wherever a keyboard has it (`labelKey`); or from the atom's menu, *Edit label*, holding what it says,
    the caret at its end; a carbon drawn as a corner opens with a C,
    selected, to be typed over. Or by a click again on the atom selected
    alone, once the double-click time has passed (the maintainer,
    2026-12-16, reversing 2026-10-18, when a click stopped beginning one -
    *How it is worked*, above): it opens quiet (`labelEdit.quiet`) - what
    the label says, all selected, so the first key typed replaces it as a
    letter typed over the atom does, and an arrow key or a click in it
    places the caret; a carbon drawn as a corner opens with a caret and no
    C, its bonds staying where they are until the first key - and kept as
    it was, by Enter, a press elsewhere or the pointer leaving, it writes
    nothing: no undo step, nothing done to a ring drawn as a Haworth
    projection, and no Enter after it armed to draw it out. Kept changed,
    it is one undo step, as any label; Escape lets it go. A field open on
    one atom and a press on another keeps the first, and that same click
    selects the other.
  - Nothing jumps (the maintainer, 2026-10-18). Begun by a letter, the
    letter grows out of the atom, from 0.4 of its size, as it comes into
    view, while the atom's bonds draw back to make room for it - both in
    120 ms (`WRITE_MS`, DURATION.quick), eased in and out as what moves the
    drawing in place is (theme/motion `easeInOut`), and counted by the
    frames drawn (`frameClock`): the canvas is busy for a moment as a label
    begins, and a clock of its own would have had the motion mostly done
    by the first frame. A double bond to the atom has its second line go
    over to where the label leaves it in the same time - drawn both ways,
    as the atom was and as labelled, and taken the share of the way the
    writing has come (lib/chem/layout2d `writingShare`) - and back, let
    go. Each letter after, the
    bonds go on to make room in as long, from where they had come. Let
    go, the letters draw back into the atom as the bonds come back and the
    label it had fades back in (`labelEnd`, Labels2D `arriving`). Kept, it
    is drawn as written until the drawing's own label is drawn in its
    place, then goes in a moment, the label coming through: never a frame
    with no label, nor with the old one - and the bonds go over from what
    was written to the label as drawn, a label drawn the other way round
    (MeO) among them.
  - Enter keeps it, and so does the pointer leaving the atom and its
    letters (utils/labelLeave): out past the atom's own disc - as it is
    picked - and the letters' box by more than 0.15 of a bond for 150 ms
    together, or by more than half a bond at once, or off the canvas. A
    hand's tremor keeps nothing; a drag among its letters, selecting, is
    not leaving them. Only the pointer moving away leaves them: where it is
    on the screen is set against the label as it is drawn now, each frame,
    so a pan or a zoom carrying the label off from under a still pointer
    keeps nothing, one bringing it to the pointer finds it there, and a
    move away after a zoom is seen as one. Opened from the menu,
    it waits for the pointer to come to the atom first. A press elsewhere
    keeps it, Escape lets it go; a click in it puts the caret, a drag
    selects.
  - Begun near the canvas's edge, it can be written to its end: where the
    caret would come within 16 px of the edge, or under the column, the
    view eases along by what it lies past, the zoom as it is
    (`useRoomToWrite`, components/writing; `viewToWriteIn`,
    utils/writingRoom, by the menus' `panFor`) - as letters go in, as the
    arrow keys take the caret, and as an input method composes; not for a
    press among the letters, whose caret is under the pointer. A view
    that has gone so keeps no label: a pointer that has not moved counts
    as at the label for as long as it was at it before the view went. Let
    go of, the view eases back to where it stood, unless the chemist has
    moved it meanwhile; kept, it stays.
    The canvas itself never scrolls to what is typed: the box the page is
    drawn in clips and is no scroller (`PAGE_CANVAS`, coverLayer).
  - Undo while it is written takes back what was typed: the letters typed
    one after the other are one step, however long is thought between two
    (`LabelWords`) - deleting, or typing on from where the caret was put,
    is another. The letter that began the label is of its first step, so
    one undo of a label just typed lets it go, as Escape does: the atom
    as it was, its hydrogens too, and no step on the page. Once kept, the
    page's undo takes the whole label back in one step.
  - Enter again, straight after the Enter that kept it - no other key,
    press or selection between - draws the label out, as *Expand
    abbreviation* does, one step after the label's own; a label with
    nothing to draw out stays as it is. A label kept by Enter as it was -
    typed over an atom that already said it, as a structure read from a
    figure has its groups - is drawn out by the next Enter too (the
    maintainer's report, 2026-10-18: SO2H typed over a read SO2H, then
    Enter, drew nothing out). An Enter over a label not just typed draws
    nothing out. An Enter is one however it comes - as an
    input method on Windows gives every key, "Process" with the key
    pressed in its code, nothing being composed (pageField `enterKey`) -
    and one that confirms what an input method composes is not.
  - **A CH with what it carries, in the middle of a chain.** CHOH, CHPh,
    CHOMe or CHCO2Me - any label whose atom has an H of its own, SiHMe
    too - reads wrong wherever it is parted, so it is never set on two
    lines but by hand (*Label side*). Typed on an atom with bonds on its
    left and on its right, where its row would lie on one of the bonds
    beside it (docs/LAYOUT-2D.md, `offTheBonds`), it is drawn out as a
    branch as it is kept, however it is kept: the atom the plain corner,
    and what it carries on a bond of its own, up at a peak and down in a
    valley - OH, NH2 or Cl as that atom, any other as its label (Ph, OMe,
    CO2Me; document `branchDrawnOut`, laid out by `expandAbbreviation`, as
    *Expand abbreviation* is). It is a step of its own: Undo gives the
    letters back as typed, in one row on the bond, and they stay so;
    another gives the atom as it was. An Enter straight after the one that
    kept it draws the branch's label out in its turn, Ph its ring. Typed
    on several atoms at once, each that stands so is drawn out, in the one
    step. The compound is the same: a label that takes more bonds or fewer
    than its atom has (CHPh2 in a chain), or that is words (CHR), stays as
    typed, one row. So does one at a chain's end, in an upright chain, or
    whose row lies clear. One not typed - in a file, read off a figure,
    pasted, written by a conversation - stays one row as well, until
    Clean-up draws it out.
  - **A metal with its H.** The H typed on an element that is given none
    by the drawing - a metal, or tin - are kept with it, a label as CuMe
    is one: CuH, ZnH, PdH2, SnH3, NaH. On any other they are what the
    drawing counts for itself: NH2 is N, SiH3 Si.
  - **A carbon written out.** C typed over a carbon - alone, or with its
    hydrogens, CH2, CH3, CH, H2C, H3C, in any case - writes that carbon
    out, labelled with its hydrogens (`AtomChem.shown`). The compound
    stays the same. A carbon is left unlabelled by default, and writing
    one out is the chemist's choice (Brecher 2008, GR-2.1.2). The label
    is drawn by GR-2.1.5 to GR-2.1.7: the C on the vertex. At a chain's
    end it reads CH3, or H3C where the bond comes in from the right, on
    one line. Between bonds it is the C, with its H stacked above it at a
    peak or below it in a valley; in a ring, its H outside. A carbon of
    three bonds, one of them upright, has its H on the side away from
    that bond. C typed alone is written CH2, CH3 or CH as its bonds give
    it: a bare C would say it has no hydrogens (GR-2.1.1). The hydrogens
    drawn are always the bonds' own. Where those typed are not -
    CH2 on a carbon of three bonds, CH on a chain's inner carbon - it is
    drawn with the bonds' count, and Meno says so in words ("CH2 was
    typed on a carbon whose bonds leave it one H: it is drawn CH, as its
    bonds have it"); the same for any other element typed with its H (NH2
    or OH in a chain). A label's H count states what the atom has, so a
    label never changes the compound. A carbon written out keeps its
    charge and its mass number, as it keeps an unpaired electron: CH
    typed over the 2-propyl cation's carbon is that cation's CH+, its
    count right; CH3 over a 13C methyl stays 13C. Another is given by
    typing it: CH+, CH2-, 13CH3. Anything else typed over a written
    carbon - N, OMe - makes it that again, and Undo makes it plain. The
    C that *Edit label* opens with on a corner carbon, left as it is
    with nothing typed, leaves the carbon unlabelled.
  - The drawing's labels are drawn each by its atom (`Labels2D` `keyOf`):
    a label added or taken away sets no other label's letters again. A
    label taken away - undone, redone away, deleted with its atom, its
    atom drawn plain again - fades out in DURATION.quick, gently at first,
    kept by its atom's key as it goes (`usePresence`, `fadingOut`); before,
    it went in one frame. One back before it has gone - redone, or a label
    let go - fades in again in as long, from as far as it had faded.
    What is written of a group of atoms - a bracket's n and ht, a group's
    data - is part of its structure as its labels are (TextItem `by`): as
    strong and as large as it in every frame, coming in, leaving and brought
    back, drawn by its group whatever else is on the page.
- **Labels read as they are meant** (the maintainer, 2026-10-10: nh2 is
  NH2, obz OBz, hnfmoc NHFmoc; `lib/chem/smartLabel.ts`). No list of what
  is typed: of the labels Meno reads (docs/CTFILE.md, *Atoms that are not
  elements*), the one the letters typed spell, by these rules.
  1. A letter typed small may be a capital, one typed as a capital stays
     one. Part of a structure - an element, a group - comes before a whole
     molecule - a reagent, a complex - as a label on a structure stands
     for part of one (co2me is CO2Me, not a complex of cobalt; hf is Hf,
     HF typed so); then the fewest letters made capitals (co is Co, ph Ph,
     ipr iPr - not the NHC IPr). But two capitals that are an element's
     symbol are that element (the maintainer, 2026-10-18): SI is Si, not S
     and I; CL Cl, FE Fe, a charge after them kept (FE+ is Fe+). Not where
     the two letters as typed are a name Meno reads whole (CO, carbon
     monoxide, as a ligand), a whole molecule (HF), or are turned round as
     drawn on a bond's left to a heteroatom first (HO is OH, HS SH, SN NS:
     rule 3 - SB and EU are Sb and Eu, not turned round), nor an element
     after uranium (rule 2: CN, NO and NH as they are). PO is P and O; Po,
     so typed, is polonium. So CS is C and S, as CO is C and O, and in CD
     and ND, typed so, the D is deuterium (rule 2): none is caesium,
     cadmium or neodymium. SR and RN are an S and an N with an R (the
     maintainer, 2027-01-01), as OR and NR are, one plus after them or
     none; strontium and radon are typed Sr and Rn. The other symbols that
     hold an R are the elements: BR Br, CR Cr, RB Rb, RH Rh, RU Ru, IR Ir.
     Letters each in a word as they are typed, small
     and capital, stay as they are though they read as nothing: SiMe2,
     CHiPr.
  2. No element after uranium is read from letters typed small: nh is NH,
     cn CN, no NO; ts is tosyl, fm Fm. Nor is deuterium: D is deuterium
     only as typed (CDCl3, CD3), so pdcl2 is PdCl2.
  3. Typed as it is drawn on a bond's left - AcO, aco, meo, bochn, ho2c,
     h2n, or HN before a group, hnfmoc - it is kept as it reads from the
     bond: OAc, OMe, NHBoc, CO2H, NH2, NHFmoc (and drawn the other way
     round again where its bond leaves to the left). So what is kept is
     the same however it was typed - small, as it is written or as it is
     drawn on the left (the maintainer, 2026-10-11): HO, ho and oh are all
     OH; AcO, aco and OAc all OAc; NC and nc CN. What reads as something
     as it is written is that, not turned round: hcl is HCl, as HCl typed
     is; and only what is written in words is turned round: MES stays MES.
     It is turned by its groups, and kept only where it is the same group
     read from the bond as it was typed (`lib/chem/labelTurned.ts`): PhSO2
     and TolSO2 are SO2Ph and SO2Tol, sulfones; PhSO SOPh, a sulfoxide;
     MeSO3 and MeSO2O OSO2Me; O2NO ONO2; MeSS SSMe; TsNH NHTs, CF3SO2
     SO2CF3. A metal typed last, with one bond to come, is kept with the
     metal first, at the bond: ClZn is ZnCl, BrMg MgBr, Et2Al AlEt2. Turned
     letter by letter the first of these would be O2SPh, OSPh, O3SMe - what
     a page saved earlier may hold: O2SPh, O3SMe and O2NO are read as the
     sulfone, the sulfonate and the nitrate they were typed for, and OSPh
     as what it says, S-phenyl with the O on the bond. What
     turns into no such group is kept as words (PhCO, PhCO2, MeOCO, HSO2,
     MeSO2C).
     Where a label is two compounds, each as usual, it is words too, and
     Meno says both ways of writing it - as for a residue's symbol, Cys,
     -Cys or Cys- (*Symbols of residues*, above): Ph2PO is OPPh2 or P(O)Ph2,
     (EtO)2PO OP(OEt)2 or P(O)(OEt)2 (`twoWays`).
     Of letters typed small, a heteroatom with its H or with a group, as
     it is drawn on the left, comes before any other reading of them (the
     maintainer, 2026-10-12): ho is HO, kept OH, not holmium; mes is MeS,
     kept SMe, not mesityl - Mes typed so is mesityl. A charge typed last
     stays last: ho- and HO- are OH-, h3n+ NH3+. HN typed before a group is
     NH and the group even where the letters as written read as a whole
     molecule too: HNiPr and hnipr are NHiPr, not a complex of nickel - a
     label on a structure stands for part of one.
  4. A prefix set in italics - n, s, t, sec, tert, o, m, p - gets its
     hyphen, at a label's start or after an atom, however it was typed:
     tbu is t-Bu, co2tbu CO2t-Bu, kotbu KOt-Bu, hntbu and HNt-Bu NHt-Bu,
     hnsecbu NHsec-Bu, mcpba m-CPBA, p(otol)3 P(o-Tol)3. Not inside an
     element's symbol or a name as it is written: SnBu3, Me4tBuXPhos and
     FmBoc stay. iPr stays upright. A reagent's name sets its prefix in
     italics as a group does: m-CPBA, p-TSA, n-hexane.
  5. What reads as nothing stays exactly as typed - no capital made - and
     is drawn in the order typed at either end of a bond, never turned
     round as a group on a bond's left is (CH2CH2 is CH2CH2 there, not
     H2CH2C), its counts set as subscripts as they were typed - but for one
     that holds a symbol for a kind of group, R2N or OAr (*Labels with an
     R*, below). Typed
     over an atom that was an element or a group, it takes that atom out
     of the structure, and Meno says so: "CH2CH2 is not an element or a
     group Meno reads, so it is kept as words, and this atom is no longer
     a carbon. Undo brings the carbon back." Over an atom that was words
     already, nothing is said. A label that is two compounds (rule 3) is
     said with both: "Ph2PO may be OPPh2 or P(O)Ph2. Type the one you mean;
     until then the label is words."
  6. A reagent's or a ligand's name comes before a metal's formula (the
     maintainer, 2026-10-13), however many letters it makes capitals. No
     metal's symbol is read from letters typed small across the name of a
     group, a reagent or a ligand the same letters spell: tbscl is TBSCl,
     not terbium's; tmscl TMSCl and tmsotf TMSOTf, not thulium's; tipscl
     TIPSCl; lah LAH, not LaH; cdi CDI; tbme TBME. Nor holmium's from ho
     before a group, as rule 3 reads ho: hoac is HOAc, hotf HOTf, homs
     HOMs, hocl HOCl. Nor two elements' symbols of a letter each from a
     group's name of two letters typed small: phi is PhI, phio PhIO,
     phi(oac)2 PhI(OAc)2 - not P and H. Of reagents' names and formulas, a
     name Meno knows comes first: cpme is CPME, not CpMe. Where no name is
     spelt, a metal's formula is read as ever: h2zn is H2Zn, pdcl2
     PdCl2, cocl2 CoCl2, zni2 ZnI2, cp2zrhcl Cp2ZrHCl; and one typed as it
     is written is that - HoCl3, TbMe. A group's name of one letter, Z (Cbz), is read from z
     only as part of a structure - co2z is CO2Z, nhz NHZ - never into a
     metal's formula: nbz stays nbz. And a metal whose symbol the letters of
     a structure spell too - Co, Os, Sc, Cs, Po, U - is read from letters
     typed small only in a formula of its own: alone, or first, or after a
     Cp or an alkali metal, with a halide, an oxide, an acid's anion or
     parentheses after it - cocl2, cp2co, cs2co3; phco is PhCO, phso2nco
     PhSO2NCO.
  8. A word stays the word (`lib/chem/compoundNames` `wordOnAtom`). Letters
     alone, three or more, small but for the first, that read as a label
     only by a row no chemist writes so are kept as typed, by rule 5: an
     element no group holds (water is not W, At and Er; bath not B, At and
     H), a metal inside the row, iodine or an O's H with more behind it
     (snip), a whole molecule that is not among those written in small
     letters (home, name, know; nacl, meoh, hotf, nih are). What is a group
     in small letters is that group, whatever word it spells: come is COMe,
     set SEt, cook COOK, no NO. Typed as it is written - WAtEr, HOMe -, a
     row of elements is that row.

  As it is typed, only its letters' case changes, as they are read so far
  - the same letters in the same places, the caret where it was; rules 3
  and 4 as it is kept. An input method's composition is left alone until
  it is given. Where what is kept is not what was typed, the atom's menu
  has it back, read as nothing else (*As typed: obz*, *As typed: HO*, one
  step); Settings › General, *Read labels as they are meant*, turned off
  keeps every label exactly as typed.
- **A label is read on the bonds it is drawn on** (`lib/chem/labelOnBonds.ts`;
  docs/CTFILE.md, *A label on its bonds*, has the rules). On an atom that
  has bonds a label is never a whole molecule hung on them: MeOH alone on
  the page is methanol, and on a carbon nothing; CHOH is the CH(OH) of an
  alcohol in a chain, and alone on the page words, no formaldehyde.
  What it does not say there it is not made to say. It is kept as words
  and Meno says why (`chem/keptAsWords.ts`), as the label is typed and as
  a bond or a charge is changed under it:
  - "MeOH is a compound, not a group" - MeOH, THF or K2CO3 on a carbon,
    and PO2-, an ion's formula that no second charge makes a group;
  - "CHOH takes two bonds, and this atom has one: it is kept as words
    until the other is drawn" - also CO, OCH2O, and NMe2 with a +;
  - "NMe3+ takes one bond, and this atom has none: it is kept as words
    until that is drawn" - a group's ion on an atom by itself, CO2- and
    PPh3+ too: a compound only with an electron unpaired nobody wrote;
  - "C(O)O does not say which of its ends is on which bond" - both its
    bonds on one side, or upright;
  - "NMe3 takes this bond only as NMe3+: it is kept as words until its +
    is set" - PPh3 and SMe2 too, and BF3 with its -; on one bond alone,
    as NMe3+ is words on two (there: "NMe3 is a compound, not a group");
  - "PPh3+ does not fit its bonds" - a charge set where it leaves no
    group.
  Its charge may be typed in the label as well as set at it: NMe3+, PPh3+,
  SO3- and CO2- are the ions they say, on the bonds that charge leaves
  them (`chargeSet`).
  It is said too where a label becomes words by what is done beside it: a
  metal or a boron made a carbon under its PPh3, NH3 or THF, a CHOH or a
  CMe2 whose neighbour is deleted or cut, and a piece put down with one cut
  from one of its two bonds (`madeWords`, `cutShort`).
  What is said goes from the corner once it is no longer so
  (`utils/noticeWhile` `sayWords`): Me3P typed at a bond's end, and BH3
  then at its other, are read as the compound Me3P-BH3 with no + set, and
  the notice that asked for one is gone, as it is with the + set, the
  label written anew, or the edit undone.
  A group that takes two bonds and has one - NMe, NBoc, CHPh at the end of
  a chain - is read as it was, marked with the ring an atom with too many
  bonds has (`shortOfBonds`), and said once, as it is typed, cut or left
  so: "NMe takes two bonds, and this atom has one: draw the other, or
  write NHMe" - the second only where the label with its H reads there as
  the same group: NHiPr for NiPr, none for POMe, as PHOMe is read as
  HP(=O)Me; and none for POPh, as PHOPh is read by its letters as an O
  between the P and the phenyl. The mark stops no file, no calculation and no conversation.
  A piece of a chain - OCH2O, OCH2CH2O, CH2OCH2, C(O)O, CONH - between two
  atoms is bonded to each by one of its ends (`lib/chem/labelBetween.ts`):
  on two neighbours of a benzene OCH2O is the methylenedioxy. The end
  written first is on the bond at the label's left. *Expand abbreviation*
  draws it on an arc from the one atom to the other. Moved, turned or
  cleaned up it stays the compound it was: with its two neighbours on
  each other's side, C(O)O is written OC(O), and laid upright it holds
  its group (`chem/labelOutward` `linkersKept`).
  A count is of what stands right before it: the 2 of PNCO2Me is the CO2's,
  P-N-CO2Me, and two isocyanates are written with their parentheses,
  P(NCO)2Me (`lib/chem/formula` `countWithin`). As written, the N of
  PNCO2Me has a bond too few, so it is words; PNHCO2Me and PN(Me)CO2Me are
  read. PNCO2, with no CO2 that could end so, stays P(NCO)2.
  A label with too many bonds - OMe, CHO or NHBoc in a chain - keeps its
  H and is marked as an atom with too many is. NH3, OH2, PH3 or BH3 typed
  on an atom that has bonds keeps its letters: on a metal, or on boron
  or a donor, it is the ligand with all its H, elsewhere words. Typed on
  an atom with no bond it is that element, and becomes the ligand's label
  when a single bond is drawn from it to a metal (document `ligandsKept`):
  NH3 stays an ammine, no amide. Only with all its H's typed: HO or H2N is
  the hydroxide or the amide it says, whichever way round it was typed. An
  O put there with nothing typed is the hydroxide or the oxide its bond
  makes it. A label typed for a bond on
  its right that reads only turned round - NaO2C, D3C - is kept as it
  reads from the bond, CO2Na, CD3, and drawn as it was typed
  (`typedOutward`). An acid salt's H, OPO3HNa, and a phosphate or a
  phosphonate with its ONa written out, OP(O)(ONa)2 and P(O)(ONa)2, are the
  salts they say, and so are a dithiocarboxylate and a xanthate, CS2Na and
  OCS2K. Words still, since the letters do not say one structure: CO2Ca (on
  one carboxylate the calcium would be half an ion), MeOS and PhOS on a
  bond's left (a sulfoxide turned round, or an O between the group and the
  S), and CHNOMe on a single bond (an oxime's ether only with its double
  bond written). *Clean up* leaves a salt's label on a bond as it is
  written, unless every label is asked drawn out: its Na+ would stand
  apart, and 3D made of the structure would be without it. A page an
  earlier version saved opens as it was drawn, and its labels are read by
  these rules; one that version read as something else - PPh3 on a carbon,
  CHOH alone, NiPr, NH3 on a metal - is ringed, once, as the page opens
  (*A group held under its label*, `chem/labelsSince`).
- **A label is drawn in the units it is read in.** A label Meno reads as
  an atom with its H and the groups on it is turned round at a left end
  unit by unit as it is read, each group spelled as typed: PtBu3 (read as
  tri-tert-butylphosphine) is drawn tBu3P there, NiPr2 iPr2N, NHtBu tBuHN
  as NHBoc is BocHN - the atom always on the bond, never a Pt or an Ni
  (`readUnits`, `lib/chem/abbreviations`). A longer formula is split by the
  atoms it is read as (`labelUnits`): each unit is the longest name that
  stands there, but in a label read as a group never one whose atoms are
  not the group's - the NHS of NHSO2Me is an N, an H and an S, no
  N-hydroxysuccinimide, so that at a left end it is MeO2SHN, NHSiMe3 is
  Me3SiHN and COsBu sBuOC. A name alone, and a name within what Meno
  does not read, stays whole (NHS). Typed with the atom last, as a
  chemist writes it on a bond's left - Ph3P, tBu3P, Cy3P, (MeO)3P - it is
  drawn as typed at a left end and turned round at a right end, PPh3,
  PtBu3, PCy3, P(OMe)3: the atom on the bond whichever way it was typed,
  and read the same either way. So is a formula attached by its last
  atom: MeCN and CH3CN are drawn as typed at a left end, NCMe and NCCH3
  at a right end, turned unit by unit, an atom with its H and count one
  unit. A prefix stays before its group, never turned: P(o-Tol)3 is
  (o-Tol)3P at a left end (`turnedLabel`). An ion's label is the group it
  is with its charge, written last or set at it: NMe3+ is Me3N+ at a left
  end, BF3- F3B-, the charge last and raised as it was typed
  (`readsFromFirst`): it is the N's, the B's, the atom at the bond. An
  acid's minus is its O's or its S's, and is drawn there, first: CO2- is
  -O2C at a left end, SO3- -O3S, PO3H- -HO3P, PO3(2-) (2-)O3P, CS2- -S2C,
  not beside the bond, where it would be the C's (`minusBeyond`). A charge
  put beside its label by hand stays where it was put. Behind an ion's square brackets the figure
  is the charge's, no count: [Re2Cl8]2-, typed so or with ^2- or -2, has
  its 2 and its minus raised together (`chargedBrackets`). Two ions drawn as written though they
  read as no structure are turned so too, on one bond: BF3K is KF3B at a
  left end, and PF5- F5P-. An onium beyond the atom at the bond keeps its
  charge at its own atom: CH2NMe3+ is Me3N+H2C, typed or set at the label
  (`oniumUnit`). So does a minus on an acid beyond it, as on one at the bond: CH2SO3- is -O3SH2C
  at a left end, OSO3- -O3SO, OCH2CO2- -O2CH2CO, its minus first, at the
  acid. Typed so, with the sign first or after the onium, at a left end -
  -O2C, (2-)O3P, -O2CCH2, Me3N+CH2 -, it is the same label
  (`turnedWithSign`), and so is one read from a figure. A metal with its ligands,
  another formula and words are turned as before; so is a label whose atom is neither its
  first unit nor its last, and one Meno does not read (Me2N, Ph2P, MeO),
  drawn as typed with its last letter on the bond at a left end.
- **Symbols for a kind of group** (the maintainer, 2026-10-13): PG (a
  protecting group), LG (a leaving group), EWG and EDG (an electron-
  withdrawing and an electron-donating group), Nu (a nucleophile), E (an
  electrophile), Hal (a halogen) and Het (a heteroatom) are names, as TBS
  is, that hold no structure (`GENERIC_SYMBOLS`, `lib/chem/abbreviations`).
  So a label with one is never turned round letter by letter where its
  bond comes in from the right - OPG is drawn PGO there, NHPG PGHN, ONu
  NuO, not GPO - and they are read however typed: pg is PG, hal Hal (not
  AlH), opg OPG, and pgo, as drawn on a bond's left, is kept OPG. One is
  read only where its word ends - NHallyl is NH and allyl - and none can
  be a label of the user's own. A word read as no element, group or such
  symbol - Alk, say - is kept whole too: a capital and the small letters
  after it.
- **Labels with an R.** A label that holds a symbol for a kind of group -
  R and R', Ar, Alk, X, and those above - states no structure and is kept as
  it was typed, but it does say which of its atoms has the bond, and that
  atom stands at the bond on either side of it, as in any other label (IUPAC
  GR-2.1.6; `symbolsAsGroups`, `lib/chem/labelVariables`): R2N at a bond's
  right end is NR2, NR2 at its left end R2N, OR RO, CO2R RO2C, OPG PGO. Which
  atom that is, is known by taking each symbol for a group of one bond: with
  a methyl for the R, R2N is Me2N, written toward its bond, and CO2R is
  CO2Me, written from it. Where that group is read from neither end the label
  is drawn as it was typed: RCO and RCO2, as MeCO and MeCO2 are, and R2O, an
  O with two R's and no bond to spare. A 1 or a 2 behind an R is a count
  here; an R atom's number is typed R^2 (*An R atom's number*, above).
- **Ligands not stated**: LnPd, L2Mg, MgX, PdL4, [Pd]L2 - a metal with
  ligands or a halide the drawing does not state (`lib/chem/ligandsNotStated`).
  Such an atom is the metal, in one state, *ligands not stated*. The
  grammar, exactly: a ligand token is L, Ln, Lm or L with a count (L2 to
  L9), or X, Xn or X with a count (X2 to X9); a label is in the state
  where it is one metal - an element of the list coordination is read by
  (`coordinatedByDonors`: the transition metals and the metals of groups
  1, 2 and 13), plain or in brackets - and one or more ligand tokens
  before or after it, and nothing else. An atom labelled with ligand
  tokens alone (L, X, L2) puts the metal it is bonded to in the state. An
  element's symbol is read first: Li, La and Lu stay lithium, lanthanum
  and lutetium, Xe xenon, and LiX is lithium with its halide not stated.
  An X on carbon, or on any atom that is no such metal, stays what it is
  (a point of variability). The label is kept as written, read so
  however it comes in - typed, read by the lens from a figure, or from a
  file's alias - and typing one says nothing: it is not words kept. It is
  drawn with the metal next to its bond, whichever order it was typed in
  (IUPAC GR-2.3.3, a label read outward from its bond): metal first on the
  right of its bond and above or below it (PdLn, MgX), metal last on its
  left (LnPd, XMg); words that name it name it as typed. What
  the state goes through:
  - no formula and no mass: a step on structures drawn sets one aside,
    never sending it, *no formula: its ligands are not stated*, and
    *Check structures* *not checked: its ligands are not stated*;
  - no identity of its own: it is the same as no other structure -
    another such one, drawn alike, included - so Enumerate and
    Substituents compare it with none and say how many they did not
    compare, in the short form a step's line counts by why (*4 not
    compared (4: ligands not stated)*), a record's key holds the drawing itself, and *Copy as
    SMILES* says *its ligands are not stated* and writes nothing;
  - no 3D structure and so no calculation: left out as one atom alone
    is, and said so (*LnPd has no 3D structure: its ligands are not
    stated*; in a step, *no 3D structure: its ligands are not stated*).
  A label of several metals whose formula does not say which ligands hold
  them together, Pd2(dba)3 (`lib/chem/ligands` `untold`), has its formula
  and its mass, and no SMILES (`chem/drawnSmiles` `metalsWhy`): written
  metal by metal it would be two compounds. *Copy as SMILES* says *the
  formula Pd2(dba)3 does not say which ligands hold its metals together*
  and writes nothing, as a table of structures says in its place.
  A MOL or SDF file keeps the label as an atom alias (V2000 `A` line;
  V3000 an abbreviation Sgroup), which is read back as the same label; an
  X or an L on a metal is written as the format's own pseudo-atom symbol.
- **Brackets round a repeat unit** (`lib/chem/brackets`, `lib/chem/repeatCount`,
  `chem/repeatUnits`): with a part of a chain selected that two single bonds
  go out of, *Brackets around these* puts a bracket across each of the two
  at its middle, and a count at the lower right, n until another is typed.
  Quick Add's *Brackets* does the same on such a part, selected before it is
  opened (docs/PRESENTING.md, *Brackets*). Any other selection - more bonds
  out of it, a double one, or none - gets the page's brackets, round all of
  it.
  - **How they stand**: both square to the way the chain runs, from the
    middle of the one bond to the middle of the other; where the chain
    leaves the unit at more than 45 degrees to that, each square to its
    own bond. A unit left by one bond, at a chain's end - from a file, or
    once the chain past it is deleted - has its second bracket past its far
    end, clear of the letters there, so that it is seen closed and its
    count is at the right one whichever way the chain runs. One bond long, square or round - or both as much longer as it
    takes for the count by the end of one to stand clear of the labels and
    the bonds there (`layout2d` `bracketedGroups`): a group written by its
    name at the unit's end has the count below it by the bracket, not under
    its letters.
  - **They belong to the atoms**, and are worked out from their bonds: they
    move, turn, copy and are laid out with them, and are neither dragged
    nor sized. An edit that takes the unit's atoms away takes them away.
    A part of a unit copied has no brackets: two carbons of a unit there
    three times are not three of the two.
  - **Labels**: a group of the unit put under its label, and a label in it
    drawn out, are in the unit all the while, on the page and in a file. A
    group with a unit in it goes under no label, which would say no count,
    nor is it saved as an abbreviation; one a file has under a label is
    drawn out as it is read.
  - **Their menu** (right-clicked on their line or count): *Delete
    brackets*, which leaves the atoms; *Write count…*, as a click on the
    count does; *Form*, square or round; *Select what is in them*. In a
    MOL or SD file they are the format's repeat unit (docs/CTFILE.md); a
    file a plugin reads has them where it states what its brackets are round
    (docs/PLUGINS.md, *What brackets say*).
  - **A count that is a whole number** is how many times the unit is there:
    the formula, the mass, the SMILES, the 3D structure and the identity are
    those of the compound with the unit so many times, one after another,
    head to tail - head to head where a file says so - each copy with the
    configuration of the one drawn. A SMILES is written up to 2000 atoms
    drawn and a 3D structure up to 200, more being refused and said; a
    formula has no such end.
    R or S, E or Z, where asked for, is read of every copy: shown where
    all have the one, else said to differ between the copies.
  - **Any other count** - n, a range - is not a number, and the structure is
    in one state, *repeat count not stated*: no formula, mass, SMILES, 3D
    structure or identity, *how many times its repeat unit comes is not
    stated*, as a metal's is whose ligands are not stated (above). One
    unit's would be another compound's. The same holds for a file's polymer
    groups given by monomers or parts, and for a unit with a count that
    cannot be repeated as it is drawn, which says why: joined by a bond
    that is not single, with ends whose order is not stated, with a wedge
    on both its bonds out, or closing a ring at a stereocentre or a double
    bond.
- Rings fused onto a bond or joined to an atom; chains. (Chains and rings came back on 2026-10-03 as the honeycomb: three
  clicks on an atom, or Quick Add's *Chain* from empty space - two clicks
  there open Quick Add since 2026-10-08 - the honeycomb's ring where a
  loop comes round to the chain - see *Drawing is dragging bonds out of atoms*.
  A ring of any size from 3 to 20 is typed as its size in Quick Add's
  field, fused on the bond selected - *A ring by its size*; benzene is typed
  as a SMILES, or as Ph. Any group is typed there too, by its label or as a
  SMILES with its "*" - *A group typed in the field*. There are no ring
  templates.)
- Every bond type from the pointer: wavy, bold, dashed, and the rest of what
  the cycle cannot reach today.
- Abbreviations (Me, Ph, Boc, OTBS …) that read correctly and can be expanded.
- Clean-up of a structure or a selection. (PR #53: the whole drawing from
  its button, or the structure under the pointer with Ctrl/Cmd+Shift+K, as
  one undo step; the structures a selection is in, PR #66; those of a set
  selected, docs/WORKFLOWS.md, *The structures of a set cleaned up*. Since
  the layout engine, 4a, it is the engine's drawing - turned the way the structure is usually
  drawn, not the way it was - each structure where it was. It is drawn at
  the style's bond length, whatever length it was drawn at, so a structure
  put down too large or too small comes right; one shown magnified stays
  as magnified, at the style's length at its true size. The maintainer,
  2026-10-27. A structure Clean-up cannot lay out - its stereochemistry not
  kept, an atom put on another - is left as drawn and named by its formula
  and why, the others laid out all the same, as one undo step. A centre
  whose wedges say no configuration is laid out with none, ringed, the
  rest as ever (LAYOUT-2D.md, *When the layout cannot draw it right*). An edit
  made while Clean-up is still working leaves it going on - *A Clean-up goes on
  beside an edit*, below. A drawing
  Clean-up lays out just as it is - cleaned up already - is left as it
  is, with no undo step: a structure whose every atom lies within a ten
  thousandth of a bond of where it is laid out - one cleaned up, its places
  then written with four decimals, as a molfile has them - is drawn so
  already, and where one of its atoms lies further off, every one is laid
  out exactly (document `relayout`). The middle of its atoms is put back
  where it was after all else the layout moves - a metal's bond to a double
  bond or an allyl, an end atom set out for its label (Mg-Br, O-D) -
  chem/engineLayout `relayoutFrom`. What it draws anew
  on a structure selected whole - an H to carry a wedge, the atoms of a
  label drawn out - is selected with it, so it is whole still. Of a
  structure whose bonds are not all selected - its atoms Ctrl/Cmd-clicked
  one by one, no bond with them - the new atoms are selected and no new
  bond is: a bond's menu acts on every bond selected, and a wedge chosen
  for one new C-H would be drawn on all of them. Where a part of a
  structure is selected, the same atoms are selected after as before,
  whatever is drawn on them, so that the next key is for those alone:
  chem/cleanUp `selectionAdded`. Known answers: chem/cleanUpAgain.test.ts;
  of what is then copied, cut, dragged or deleted, copyAfterCleanUp.test.tsx.)
  - **A part selected is cleaned alone** (the maintainer, 2026-12-02: with a
    part selected, Clean-up cleans the selected part). With two or more
    atoms or bonds of a structure selected, but not all of it,
    Ctrl/Cmd+Shift+K draws that part afresh - widened to whole ring
    systems, ending at single bonds in no ring - between the rest's atoms,
    and nothing else of the structure is redrawn (docs/LAYOUT-2D.md, *A
    part between fixed neighbours*): every atom outside the part stays
    exactly where it is and every bond outside it keeps its look - its
    wedges, H's and depth - and the structure reads back the same. A
    centre beside the part keeps its wedges on its own bonds; one on its
    bond to the part is turned to hashes and back where only that keeps
    its configuration. The part comes out as the whole structure's Clean-up
    draws it - a tert-butyl or CF3 a fan, a C(CH3)2 or a silyl ether's Si
    in a chain at four right angles - and off the rest wherever a way
    round it is free: a group turned over at its bond, a chain on its other
    side. On a rest drawn by hand at odd angles it follows the rest's own
    directions. Two groups or more of one structure, selected at once, are
    each cleaned, in the one step; a part already clean does not move. The
    right-click menu shows *Clean up this part* as
    an icon next to *Clean up this structure* (to its right), which still
    cleans the whole; the key is shown only on the entry it runs - with
    part of a structure selected, not on the entries that clean whole
    structures. Nothing selected, the whole structure - also where only
    the H's drawn at its stereocentres are not selected - or
    one atom or one bond of it (a bond selected alone, or with its two
    ends, is one): the whole
    structure, as before. Of several structures, one wholly selected is
    cleaned whole and one partly selected by its part, in one undo step.
    Where the part cannot be cleaned alone nothing moves and one line says
    why ("This part cannot be cleaned up alone: it is joined to the rest by
    a double bond"). A projection is still kept as drawn; one undo step; no
    notice for what was done.
  - **Several cleaned up together stay clear of each other.** Each
    structure is laid out about its own middle and stays there. Laid level,
    a long one that stood at a slant may so come to reach across its
    neighbour: where two that did not touch before would (their bonds and
    labels nearer than a third of a bond), the smaller is moved aside by the
    least way that leaves it as far from everything as it stood, up to a
    bond's length, and the rest stay (`chem/keptClear`). It goes onto no
    other structure, arrow or "+" of the page. The ions of a salt go as one,
    and so does what stands inside a ring, bonded to nothing of it, with the
    ring's structure: a metal ion in the middle of a porphyrin, a K+ in a crown
    ether, a guest in a larger ring. It stays where it stood against that ring
    - nearer than half a bond to the middle of its N, O and S, in the middle;
    further off, turned with the ring and as much further out as that is wider
    (`chem/guestsKept`) -, whether it was asked about or not;
    what is tied to a structure's atoms - words, numbers, arrows - goes with
    it; and it is all the one undo step. Two that lay across each other
    before are let be, and so is a structure left as drawn: the other goes.
    Two that only stood nearer than a third of a bond - a letter of the one by
    a line of the other - are not put one over the other for that: they come to
    lie as near as they stood, no nearer.
    Where two come nearer than a bond without touching, and nearer than they
    stood, one goes aside too, the smaller first, until they are a bond apart
    or as far as they stood - but by a bond at the most, and only where that
    leaves it clear of all else by as much: on a page with no such room both
    stay about their middles.
  - **One cleaned up by itself** - by the key, the menu, any choice of
    *Clean up with options* or a conversation - stays clear of its
    neighbours by the same rule, and is itself the one that goes, be it the
    larger: the neighbours, not asked about, stay where they are. It goes
    only for one it did not touch before, by the least way, onto nothing
    else on the page; cleaned up again, it stays. One on a side of a
    reaction arrow, or written over it, keeps its row: it goes along that
    arrow only, on its own side of what stands there and past nothing, and
    stays about its middle where that leaves no room, or where the arrows
    at it go two ways. The arrow gives way to it as ever (*Beside a
    structure Clean up lays out*, below), and no structure is moved for an
    arrow. What stands inside a ring of it, or round it, is let be
    (`chem/keptClear` `besideThem`, `chem/cleanUp` `rowOf`).
    Where some of many are left as drawn, one line over the canvas says how
    many ("Clean-up left 5 of 108 structures as drawn"); clicked, it opens
    in place and says each by its formula, and why (`components/AlertWords`).
  - **Clean up with options**: one screen, one run, nothing kept.
    Right-click whole structures - one, several, or the
    page beside a selection that holds them - and under the Clean-up icon
    the list starts with *Clean up with options*, no key beside it. Pressed,
    it eases open in place under itself, as a row of choices does, to one
    row for each option that can change something for those structures and
    a last row, *Clean up*. Each option's row shows the choice it stands at
    and eases open to its choices, one row open at a time; a choice picked
    shuts the row, which then says it, and moves nothing on the page.
    *Clean up* closes the menu and cleans those structures up once, as
    asked, one undo step; where something cannot be drawn so, nothing of
    that structure moves and Meno says why, as for any Clean-up. Pressed
    again, another row of the menu opened, Escape or a press elsewhere:
    the screen shuts, nothing run and nothing kept. Every time it opens,
    every option is back at its first choice, which is what the key does;
    nothing of it is saved in the file or the style, and the next plain
    Clean-up gives the usual drawing. The options:
    - *Labels*: *Auto* (the key's: groups a chemist would write by name
      written so, where that hides less, and a whole ion alone as its
      formula; a label already on the page is judged the same, whoever
      wrote it, so one the rules would not write is drawn out - a Ph typed
      on a carbon - and one they would is written again as it was, its
      words and its atom kept - an OTBS typed on an alcohol's O, a PF6-
      alone), *Written by name* (every group Meno has a name for written
      so, the largest first, methyl and ethyl too, as long as two atoms
      stay drawn: paclitaxel's NHBz, OBz, two OAc, the side chain's phenyl
      and its four methyls; toluene's methyl, its ring drawn), *Written by
      name, alkyls drawn* (the same, but an alkyl on a carbon - methyl,
      ethyl, isopropyl, tert-butyl - stays drawn, as a terminal bond is
      read as a methyl, and so does the ring a structure is built on:
      paclitaxel's NHBz, OBz, two OAc and the side chain's phenyl, its
      four methyls drawn; toluene drawn; anisole's OMe and
      trifluorotoluene's CF3 written, their ring drawn), *Drawn out*
      (no group written and every label Meno can draw out drawn out, each
      where it stands: the drawing a structure placed from its SMILES gets
      - paclitaxel stays 64 atoms, as placed) or *Kept as written* (every
      label already on the page kept, with its words, no other written,
      the rest laid out round them). A label Meno cannot draw out - R, X,
      words it has no group for, NH4+ - stays as it is in every choice.
      Asked for by name, a group left drawn for an arrow, an orbital, an
      atom map, or a colour, a number or a mark on part of it, and, where
      every one was to be drawn out, a label kept for an atom map or for the
      mark on it, are said in one line: how many, and why.
      Listed for whole structures, and for a label alone on the page that
      Meno can draw out.
    - *Chairs*: *Auto* (the key's: each sugar a chair where it is known
      which, a chair or Haworth ring of the chemist's kept) or *Flat* (every
      sugar ring flat with wedges, and a chair or Haworth ring of the
      chemist's laid flat, as *Draw flat* lays one; a cage drawn in
      perspective stays so in both: *Perspective* says that). Listed only
      where the structures hold a sugar unit.
    - *Way round* (between *Labels* and *Chairs*): *Standard* (the key's:
      the way round Meno's rules lay the structure, however it lay), *As
      it lies* (that drawing turned as a whole, by a step of the lattice -
      30 degrees - to lie nearest to how the structure lay: the turn that
      leaves the least sum of squared moves of its principal part's atoms -
      its largest ring system, else its longest chain (Brecher 2008,
      GR-3.4.1) - about the common middle; on a tie the smaller turn.
      Cholesterol turned a quarter turn by hand comes back turned exactly a
      quarter turn; turned 100 degrees, a quarter turn too; unturned, as
      *Standard*), and, where the menu was opened on a bond of the
      structure or on the page beside one bond selected alone, *This bond
      level* and *This bond upright* (that drawing turned until the bond
      lies level, or upright, exactly: of the two turns that do it, the
      smaller, the one nearer the standard way round - 4-phenyltoluene's
      methyl stays on the side the standard drawing has it; the bond wins
      over the lattice. The bond's two atoms stay drawn, no label written
      over them). A turn is of the whole structure about its middle - of its
      atoms other than H - which stays where it was, so that the same
      Clean-up again leaves the structure where it is: never a mirror,
      never larger or smaller, every bond, wedge and label as after a turn
      by hand, no R or S shown; the structure eases into place as for any
      Clean-up. Listed only where a turn can change something: never for a
      structure that holds a ring system in perspective - a chair, a cage,
      a ring the chemist drew so - which is never turned (a flat drawing with
      a bridge across it, morphine's, is none of these). Where the drawing Clean-up
      makes holds one all the same (a sugar laid out as a chair, *Chairs*
      *Auto*), or the turn would have a ring read as drawn in perspective
      that is not read so where it lies (*Reaction*, below), nothing of
      that structure moves and Meno says why; a bond
      named that is of no structure cleaned up moves nothing either, said.
      *Standard* and *As it lies* are listed for whole structures; with a
      part selected (*A part selected is cleaned alone*) and the menu
      opened on one of its bonds, the screen is the first item under the
      icons, *Clean up this part* among them, and lists *Way round*
      without *As it lies*: the structure - the part and the rest, as one
      rigid thing - turned until the bond lies level or upright, then the
      part drawn afresh between the rest's atoms, and the whole turned
      again where the part moved the bond, so that it lies so exactly;
      every atom outside the part keeps its distance to every other.
    - *Skeleton* (between *Way round* and *Hydrogens*): *Auto* (the key's:
      laid out as the rules have it, with all the rest) or *As it lies*
      (the structure's rings, its longest chain and what joins them stay
      exactly where they are, each bond of them with its look, a chair a
      chair; only the groups on them are laid out again, round them, as
      *Clean up this part* lays a part: cholesterol's side chain, bent by
      hand, stays bent, and its hydroxyl and methyls stand as they should).
      Groups on a ring drawn in space, such as a chair or camphor's cage,
      stay as they are drawn.
      So a skeleton laid as the chemist wants it is kept when one group on
      it is changed. Beside a ring a chain is skeleton where it has as many
      atoms as the largest ring or more; a shorter one, an anisole's
      methoxy or an isobutyl, is a group. A group written as a label, or
      drawn out of one, is a group too, and *Labels* is done as asked. But
      a name written hides nothing of the skeleton from this: what is
      skeleton with every label drawn out stays, so an anilide's C and N
      between its two rings stand where they were, the N now NHPh - unless
      that name would lie on something there, where the group is laid out
      again if it then does not. An
      atom that says how the skeleton lies stays with it: a metal and what
      is bound to it, the two sides of a double bond or of an axis of
      chirality at its edge. *This bond level* and *This bond upright* turn
      the whole as one; *Standard* and *As it lies* of *Way round* turn
      nothing. With *Alike across the arrow* the structure before the arrow
      keeps its skeleton and those after it follow. A *Shape*, *Fewer* or
      no H's, or a ring in perspective drawn flat, asked for as well, is
      not done, and Meno says "The skeleton stays as it lies: its shape,
      its H's and its rings are as they were drawn." Listed for whole
      structures one of which has a group on its skeleton
      (`chem/skeletonKept`).
    - *Hydrogens* (between *Skeleton* and *Chairs*): how many of their
      stereocentres' own H's are drawn. *Auto* (the key's: an H at a ring
      atom whose every bond is in a ring, as a steroid's fusion H's, and
      wherever else it states a centre more surely than a wedge), *Fewer*
      (an H only at a ring atom whose every bond is in a ring; every other
      centre on a wedge out of its rings or on its chain - a proline's on
      its acid - its H drawn only where no such wedge reads surely) or
      *None* (no H: a fusion centre on a wedge on a bond of one ring -
      testosterone's C8, C9 and C14 each on a ring bond, C17 on its OH as
      in every choice). A centre that cannot be stated without its H keeps
      that H alone - sparteine's two bridgeheads - and the structure's one
      mark at its top right says so, "2 H's drawn though none was asked:
      nothing else states their centres", no ring on the H's. Under every
      choice each configuration reads back as given, no R or S is shown,
      and an H an arrow on the page points at stays drawn
      (docs/LAYOUT-2D.md, *Fewer H's, or none*). Listed only where a
      structure holds a stereocentre carrying an H of its own, for whole
      structures.
    - *Perspective* (between *Hydrogens* and *Chairs*): *Auto* (the key's:
      a cage such as camphor's or cocaine's seen in space, a ring system
      drawn in perspective by hand kept as it lies) or *Flat* (every ring
      system of two rings or more laid flat with wedges, Meno's own cages
      and the chemist's alike; a chair or a Haworth ring on its own is
      *Chairs*' to say). Every centre is stated by its marks alone. A
      structure that cannot be drawn so is left as it is, in the words of
      what is wrong: "This structure cannot be drawn flat: bonds of its
      rings would cross." (adamantane, cubane), "... parts of it would lie
      on each other." (tetrodotoxin) or "... a stereocentre or a double
      bond of it would not read as it is." (docs/LAYOUT-2D.md, *Drawn
      flat because asked*). Listed only where a structure holds a bridged ring system,
      for whole structures.
    - *Shape* (between *Chairs* and *Reaction*): *As it comes* (the key's),
      *Square*, *Wide* (twice as wide as high) or *Tall* (twice as high as
      wide): the drawing Clean-up makes, folded toward that outline so that
      a long structure fits the place there is for it on the page, never
      drawn smaller. Chains bend and rings hang the other way at single
      bonds, as few as bring it there, and the whole is turned a quarter
      where that serves: oleic acid *Square* is one U, cholesterol *Tall*
      its usual drawing read from the top down, a peptide *Square* is read
      as lines of text, from its N end at the top left. Every bond keeps its
      length, every ring its shape, every double bond and centre its
      configuration, and nothing lies on anything it did not
      (docs/LAYOUT-2D.md, *A drawing folded toward a shape*). With *As it
      lies*, *This bond level* or *This bond upright* picked besides, the
      drawing is folded in that way round and not turned out of it. With
      *Perspective* *Flat*, the flat drawing is folded. With *Reaction*
      *Alike across the arrow*, each structure is folded and those after the
      arrow then lie as the one before it: where one loses the shape by
      that, Meno says "A structure drawn alike across the arrow does not
      keep the shape asked for." The
      structure stays about its own middle and eases into place, one undo
      step; what is tied to its atoms goes with them. Of a salt, the largest
      ion stays so, and each of the others is set as far from it as it stood,
      on the side it was on, so that no gap is left where a chain was long
      (`chem/ionsBeside`; calcium palmitate *Square*). A drawing that has the
      shape already, or lies that way and comes no nearer (tetracene
      *Wide*), is drawn as *As it comes* draws it - and where that is not
      the shape to look at, more than a fifth off a square or short of wide
      or tall (gramicidin S, a third wider than high, *Square* and *Wide*),
      Meno says "This structure does not fold to that shape."
      (`lib/layout/foldToward` `shapeMissed`). Any other that comes no
      nearer (benzene *Wide*) is left as it is on the page, and Meno says
      the same. The next plain
      Clean-up gives the usual drawing again: no shape is kept. A
      conversation may ask for any width to height, `{"shape": {"w": 3, "h":
      2}}`. Listed for whole structures one of which can be turned or
      folded: not for an atom alone, a structure of one bond, or a ring
      system in perspective with nothing to fold beside it.
    - *Reaction* (last): *Each on its own* (the key's: each structure
      drawn as the other options draw it, whatever stands across an
      arrow from it) or *Alike across the arrow* (every structure of the
      reaction step cleaned up as the other options ask, then each
      structure after the arrow set the way round - a step of the
      lattice, 30 degrees, turned over too where that lies nearer - that
      puts its mapped atoms nearest where their partners lie in the
      structure before the arrow it shares most mapped atoms with: the
      least sum of squared moves about the common middle, on a tie not
      turned over, then the smaller turn. Turned over, every wedge and
      hash on it is exchanged, as *Turn over* exchanges them, so the
      compound is the same, seen from its other side; it is never made
      larger or smaller, and no R or S is shown. Each structure stays
      where it stands, about its own middle, so arrows, "+" signs and
      captions stay with it; all of them ease into place together, one
      undo step. The structure before the arrow is always the one
      followed, whichever was right-clicked: in a scheme of several
      steps each step follows the structure before its own arrow, set
      first, so the whole scheme follows its first starting material -
      methyl benzoate to benzoic acid to benzoyl chloride, the acid
      comes out turned over and a half turn against the ester, and the
      chloride, which lies as the acid, is turned over with it;
      1-methylnaphthalene to its 4-bromo compound, the product comes out
      a half turn round and is turned back; anisole to 4-bromoanisole,
      the product, a lone ring standing upright on its two opposite
      groups on its own, comes out turned over and 60 degrees round, and
      is laid as the anisole lies all the same. Where the part both
      structures share still lies otherwise once turned - a chain bent
      the other way, a group on the other side of it - that part is held
      where it lies in the structure before the arrow, and only what the
      reaction changed is laid out round it: phenylalanine and its
      Boc-protected amine, the acid, the ring and the nitrogen stand at
      the same places on both sides, the new group beyond the nitrogen; a
      centre inverted keeps its carbons where they were, its wedge a hash.
      The product stays as it was laid out and turned where less than half
      of it would then lie as the starting material does, or where holding
      it would be the worse drawing, or bring it onto an arrow, a "+" or
      words it stands clear of without (docs/LAYOUT-2D.md, *Held across an
      arrow*): no bond is stretched to reach a place, a ring made, opened
      or made another size is laid out whole, and every centre and double
      bond keeps its configuration. Which atoms are which is
      the atom map *Atom map* made for the step and kept on its arrow
      (docs/ATOM-MAPPING.md), where it still stands for the drawing - a
      partial map by the atoms it pairs - so the row is listed only
      where a structure right-clicked lies in a step whose map is made;
      a step joined to it through a structure of both is cleaned up
      with it. Where a
      structure after the arrow shares fewer than three mapped atoms not
      in one line with the one before it, it is cleaned up on its own and
      Meno says "These structures share too little to be drawn alike.";
      one that holds a ring system in perspective is never turned, and
      that is said too - whether its atoms have a depth or not: a chair
      or a Haworth ring drawn bond by bond, or read from a file or a
      figure, has none, and is read by which of its atoms lie lower on
      the page, so turned it would be another compound
      (`chem/wayRound` `heldInDepth`). The drawing is asked as it lies
      and as it would lie once turned: a ring with its near edge bold
      that Meno reads as no projection where it lies - seen from too
      high, or slantwise, or laid out flat with that edge bold still - has
      none of its centres read, and is not turned to where it would be
      read as one, a compound nobody drew; to where it would not, it is
      turned. A cage Clean-up lays out flat, with wedges, is turned as any
      other. Listed for whole structures.)
    The options are one table (lib/chem/cleanUpOptions): its rows on this
    screen, the form a conversation is told them in, and the record the
    one door takes (docs/LAYOUT-2D.md, *One door*) all come from it, so a
    choice is drawn by one path whoever asks. A bond is named on the
    screen by the bond the menu was opened on, and by a conversation as
    the record's own form says it, `{"bond": "bond:12", "lies":
    "level"}`; both are read to the one record. A part selected is offered
    the screen only where it can change the part's drawing: with a bond
    named, *Way round*'s two choices of a bond.
  - **A four- or six-bond metal keeps its donors opposite each other as
    drawn** (`oppositesKept`), and so does a main-group atom of six bonds
    (S, Se, Te, P, As, Sb, Bi, Si, Ge, Sn, Pb, Al, Ga, In, Tl, a halogen
    or Xe: lib/chem/perception/elements `arrangedCentre`): which pairs stand opposite is its isomer -
    transplatin and cisplatin are two compounds, as are trans- and
    cis-[CoCl2(NH3)4]+ and trans- and cis-SF4Cl2. A hydrogen bond drawn to
    the metal is none of its donors, as identity reads them: where the
    layout cannot then keep the others as drawn, nothing is moved, and
    that is said. Where the engine set them otherwise, the
    donors' units are moved round the metal into the layout's places:
    each turned about it whole with all it carries, a chelate of two also
    mirrored across the line between its donors, its wedges turned over,
    so its centres keep their configuration - the fewest units moved,
    then the shortest turns (trans-Pt(gly)2). The drawing's pairing is
    the one whose straightest pair is straightest, then its next: a pair
    drawn straight across decides however the others lean; where the
    straightest pairs of two pairings are within 20 degrees of each other
    it says none, and the layout's stands. What is handed back keeps the
    drawing where each pair drawn across (more than a right angle apart)
    stands plainly across in it, within 30 degrees of a line, and - with
    six - no two drawn side by side do. Six donors are laid out as three
    lines through the metal (LAYOUT-2D.md, section 7), so each pairing has
    its own picture: trans- and cis-[Co(en)2Cl2]+, and each of M(gly)2Cl2's
    five arrangements, are kept as drawn. A drawing in the earlier picture -
    its N an X, its Cl side by side - is read for the pairs it says and laid
    out in the three lines; a cis-M(gly)2Cl2 drawn so with N across N or O
    across O, which that picture could not tell apart, is refused. **An
    octahedron drawn with wedges** in one of the text's forms (Brecher 2006,
    ST-2.11: the first, third and fourth) is read for its pairs. In the third
    and fourth it is kept as drawn - every donor on its spoke, straightened
    onto the form's angles, every bond its kind, so its hand is as drawn
    (`wedgeOctahedron`, `octahedraKept`). In the first, the usual one, it is
    laid out as its SMILES is put down, however it was turned on the page;
    one with a chelate, a trigonal bipyramid and a square
    pyramid drawn with wedges are laid out in their usual form too, with the
    arrangement they state (`chem/shapesLaid.ts`; LAYOUT-2D.md, *A metal
    with six bonds*), an octahedron drawn down its threefold axis so again;
    plain bonds are given no wedge. A trigonal prism (ST-2.12) is refused.
    Where no move gives a picture that keeps the
    drawing - a chelate's two donors drawn opposite - Clean-up lays nothing
    out and says so: never another isomer. Donors so put side by side that
    were not have their groups turned about the donor, its bond to the
    metal as it is, up to 60 degrees either way, clear of the other
    donors' atoms; a bond of those groups across another donor's bonds,
    its bond to the metal among them, or through its label as drawn
    counts as no room too, and the turns are weighed for that first.
    Clean-up writes the groups it can name as their labels before it lays
    out (the groups written by name, below), so a donor such as PPh3, PCy3
    or PiPr3 is one label and has no groups left to turn: cis-PdCl2(PPh3)2,
    cis-PtCl2(PCy3)2 and cis-PtCl2(PiPr3)2 are laid out, the two
    phosphines side by side as drawn. Where the groups stay drawn and no
    turn clears their ink - cis-PtCl2(P(1-naphthyl)3)2 - Clean-up moves
    nothing and says so, in the words it uses where it would put one atom
    on another. The same measure serves a structure put down from a SMILES,
    one a workflow step makes, or a 3D structure's drawing only for a
    metal whose arrangement the text gives: those are otherwise laid out
    as new. Two metals joined by two bridges
    (cis- and trans-[Pt2Cl4(NH3)2], the three isomers of a dimer with a Cl
    and a Br bridge) keep, at each metal, which bridge each of its other
    donors stands across: the bridges, which carry the other metal, stay
    where the layout put them, their ring seen a little from above, and each
    metal's other donors change places round it. In a chain of three, the
    middle metal's bridges - laid flat - turn or mirror round it with the
    end metals and all they carry, whose own pairs stay as they were. Two
    square-planar metals joined by one bridge, each drawn as an upright
    cross, are refused, saying so.
- Valence warnings, and R/S shown on request. (PR #53: a ring round
  an atom with too many bonds, saying what is wrong under the pointer; R/S
  and E/Z from a button on the canvas, later shown on what they are asked
  for on; valence warnings in Settings › Chemistry; neither in an exported
  picture.)
  - **Too many bonds is one rule, Meno's** (lib/chem/perception/
    overBonded): an atom is ringed where the valence its bonds and its
    written hydrogens take is more than its element takes at its charge -
    N 3, N⁺ 4, O 2, a P's or an S's higher valences as drawn (to 5 and 6;
    one fewer for each positive charge, a P⁺ 4 and an S⁺ 5, and one more
    for each negative one, PF6⁻'s P 6), a halogen's
    only to O or F (an iodine's to C and the halogens too), a charge of
    more than four either way. The ring comes with the drawing, at once,
    with no plugin set up; *Check structures*, *Enumerate*, a MOL file
    written and a figure read ask the same rule, so a structure is never
    fine in one of them and wrong in another. A SMILES is refused by it
    too, but for a P⁺ of five or six bonds and an S⁺ of six or seven,
    read and then marked (docs/FILE-IO.md). A nitro group drawn with an
    N of five bonds and no charges is ringed (the maintainer, 2026-12-03):
    it is N⁺ and O⁻; written as the label NO2 it is not.
  - **Said by the element.** What the mark says names the atom's element
    ("a valence of 5, where carbon takes at most 4"). On a label that
    stands for a group - MeCN, OMe, a Pr held as propyl - it names the
    element of the group's atom that carries the label's bonds, which is
    the atom checked: "where nitrogen takes at most 3" on MeCN, never the
    label's letters, nor praseodymium for propyl (`ValenceProblem.as`,
    lib/chem/molWriter `writtenElements`).
  - **A halogen bridging metals** (μ-X; the maintainer, 2026-10-18) -
    μ-Cl in [Pd(allyl)Cl]2, Al2Cl6, (MgCl2)2, drawn with a plain bond to
    each metal - is not marked, nor is the metal: a metal donors
    coordinate (the transition metals, and those of groups 1, 2 and 13)
    takes the pair each bond to it lends, and is counted against no
    valence; so too a pyridine's N on Zn, an ether's O on a Grignard
    reagent's Mg. Tin, lead and bismuth are not such metals (the
    maintainer, 2026-11-20): an uncharged N of four bonds, one to Sn, is
    marked. One with two bonds to carbons is marked still.
  - **A ligand's label** (PPh3, PtBu3: a neutral donor) lends its pair
    only to an atom that takes one - a metal a donor's bond to is a
    coordination, or B, Al, Ga, In - and its bond to one is written as a
    coordination bond; to any other atom it is the bond as drawn, Ph3P-CH2
    a single bond and Ph3P=O a double one, as the same atoms drawn out
    are, and drawn out from the label so (lib/chem/perception/elements
    `takesLentPair`).
  - **A dashed bond is a part of one**, as a transition state's are: an atom
    that is over its valence only by its dashed bonds is not marked. The
    carbon of an SN2 transition state, three bonds and two dashed ones, is
    right; a carbon of five whole bonds is marked, whatever else it has.
    This is the page's mark alone: a file has no half bond, so *Check
    structures*, and what a plugin is given, count a dashed bond whole.
  - **An adduct** - BH3 in H3N→BH3 by an arrow, or Me3N-BH3, Et2O-BF3
    drawn with a plain line, its charges not written - is not marked: the
    pair is the donor's, so the bond takes none of the B's valence, nor,
    drawn plain, of the N's or the O's (lib/chem/perception/plainPair, above;
    a ring carbene's on BH3 or BF3 the same). An uncharged B of four with no
    such donor - BF4 or BPh4 with its minus not written - is marked. An
    atom an arrow points into that has no empty place takes the pair as
    two of its valence: Me3N→O is right, Me3N→O-CH3 is marked at its O.
  - **An arrangement not given**: a square-planar centre (Pt(II), Pd(II),
    Au(III), Rh(I), Ir(I)) whose donors can lie round it more than one way,
    laid out by Meno from an input that gives none - a SMILES, a label
    written out, a Clean-up of one Meno laid out so - is drawn as the
    upright cross and marked with the dashed ring, "Which donors are next
    to each other is not given." (`arrangementAs`, docs/LAYOUT-2D.md, *A
    metal with four bonds*). Moving its donors round - setting which lie
    next to which - takes the mark away; one the chemist drew carries none.
    The mark goes with the drawing wherever it goes: turned over, copied
    and pasted, kept as a template, saved, and written to a MOL, SD or RXN
    file and read back (docs/CTFILE.md, *Drawing*).
    A metal of six donors from such an input is marked the same where its
    donors could be set round it with other pairs across (cis or trans, fac
    or mer), and so is a main-group atom of six bonds, SF4Cl2's S, in its
    own words, "Which of its bonded atoms are next to each other is not
    given."; a hydride counted in the metal's label (PtH) is at no place,
    and such a metal is marked wherever the others lie. A label drawn out
    is marked the same where it could be more than one isomer - SF4Cl,
    PtCl2(NH3)2 - since it does not say which; a group folded under a label
    and drawn out again has the arrangement, or the mark, it was folded
    with. So Clean-up writes such a group by its name only where its
    arrangement is not given: trans-PhSF4Cl, typed or drawn, stays drawn
    out, whatever is asked of labels. One whose SMILES marks its arrangement at the centre (@SP1 to
    @SP3, @OH1 to @OH30) is drawn as given, unmarked, where the drawing has
    the pairs the mark states - and marked as above where it has others,
    or where the SMILES's marks cannot be read.
    Two square metals that share two donors side by side, each with its own
    mark - cis- and trans-[Pt2Cl4(PMe3)2] - are both drawn as their marks
    say, and read at both, whichever donor the text begins with.
  - **Stereochemistry drawn by luck** (the maintainer, 2026-10-11): a
    stereocentre whose wedge says its configuration only as its bonds
    happen to fall - two of them in a line, or all of them in one half of
    the page - and a double bond with a group almost in line with it, or
    with both groups of an end on one side of its line, a butatriene's end
    among them, which
    a reader may take either way, are marked as a valence problem is, the
    ring dashed: "This stereocentre can be read either way as drawn", "This
    double bond can be read as cis or trans as drawn". A centre a hashed
    or bold line leaves open (*A hashed or bold line read*) is marked so
    too, in that line's words. Worked out by Meno
    itself, with or without the plugin, whatever made the drawing - a
    Clean-up, a SMILES, a hand - and never in an exported picture
    (`unsureStereo`, `unsureOf`). A structure turned or moved whole keeps
    its marks as they were read, and is read again once it is let go. The
    engine draws none so where it can help it (docs/LAYOUT-2D-TUNING.md, *A
    wedge that reads by luck*).
  - How R, S, E and Z are written (2026-10-05, the maintainer: the
    parentheses looked clumsy, and a drawing's needs no colour; Meno's own
    style without parentheses, the journals' after IUPAC or their own
    rules). In the drawing's typeface and colour, in italics - r and s at
    a pseudo-asymmetric centre; an axis's a upright and set below, Ra and
    Sa (IUPAC 2013, P-91.2.1.1). Bare in Meno's style, and in RSC's,
    Wiley's and Nature's, as IUPAC's recommendations for structure
    diagrams draw them (Brecher 2008, GR-11.1; the journals say nothing of
    them in drawings, and Wiley's point to those recommendations). In
    parentheses, (R), in ACS 1996's, as ACS writes them in names. A
    setting of the drawing style: *R, S, E and Z*.
  - Where: opposite the stereocentre's wedge or hash where it has one,
    in the widest gap between its bonds (GR-11.1); an E or Z beside its
    bond's middle (GR-11.2); and each a little way off the others, so that
    two side by side do not read as one, and off what the drawing says
    beside its atoms - an enhanced stereo group's "and1", a mapping
    number, a charge beside a vertex.
    Placed again as the structure changes, each glides to its new place
    rather than jump (the maintainer's report on 0.1.27: they jumped),
    eased over Meno's time for the drawing going somewhere
    (`DURATION.move`, `EASE`), on from where it had reached when its place
    changes again - with an atom being dragged too; one dragged by hand
    follows the pointer. A descriptor that changes - S to R as a wedge is
    made a hash - fades out as the new one fades in, one cross-fade
    (`utils/markGlide`, `ChemMarks2D`).
  - How far off its atom: a setting of the drawing style, *R and S:
    distance from the atom*, from the atom to the nearest of the letters,
    as a share of the labels' size. IUPAC puts them about half the height
    of a C or an H off, rarely as much as the whole height (GR-11.1): 35%,
    the default in every shipped style, bare or in parentheses, as the
    maintainer ruled - IUPAC's form by default, a difference as a style
    setting. 15% gives the nearer place Meno drew bare ones at before, at
    the maintainer's asking (2026-10-05). On a molecule in 3D, the same
    share beyond its ball.
  - **Meno's own** (docs/CIP.md): each worked out by Meno's reading of the
    CIP rules, off the drawing's thread, only for the atoms and bonds they
    are asked for on - no plugin needed: *Show R/S* sets none up and says
    nothing as they come (utils/stereoShown `runStereoItem`,
    `stereoShownOwn.test.ts`). One asked for that has none says
    why while the pointer is on it - its groups alike, none drawn, a
    structure too large to work it out - and a Z or E that turns in the
    mirror image (seqCis, seqTrans) says so there too. A protonated
    amine's N (R3NH+) has none: it gives its H up and takes one back,
    turning over as it does - but where its amine's N keeps its
    configuration, a small cage's bridgehead (lib/chem/perception/stereo/lonePairs).
    An axis's Ra or Sa - a biaryl's, an allene's, asked for on a bond of
    it - and an odd cumulene's E or Z are Meno's too (docs/CIP.md, *Axes
    and odd cumulenes*). A run of cumulated double bonds is one unit,
    asked once and marked once, on its middle double bond, however many
    of its bonds are asked and whichever way each is drawn.
  - **Shown on what they are asked for on** (the maintainer, 2026-10-15;
    before, one switch showed them all). Hidden unless asked for. The
    right-click menu of an atom that can be a stereocentre says *Show
    R/S*, of a double bond that can be cis or trans *Show E/Z*, of a
    structure's selection or a molecule in 3D *Show R/S and E/Z* - *Hide*
    where all of it is shown already (named for what they show, the
    maintainer, 2026-10-13). An atom or a bond is offered where a
    configuration can be (Meno's candidates, by shape:
    docs/WORKFLOWS-FOUNDATION.md) and sets something (turned over, it is
    another structure by Meno's identity). An amine's N, a metal, an
    aromatic ring's bond, a C=O, a CH2= end, a neopentane's C and PPh3's
    P offer neither; a meso form's centres do. A cage's bridgehead
    (norbornane's, camphor's, quinuclidine's N) is offered where the CIP
    gives it a label as drawn, and not where it gives none. On a
    molecule in 3D (the maintainer's right-click rule, 2026-11-14: the menu's
    thing, reaching the selection when the thing is in it; in 3D that thing
    is the atom or the bond, 2026-12-02): right-clicked on an atom or a
    bond, the atoms and bonds selected in the molecule, their count said
    (*Hide R/S of 2 atoms*); right-clicked elsewhere on it, the molecule,
    all of it, or the selection it is in - and *Hide* where any of it is
    shown, so that one press clears what shows, else *Show*. The words
    name only the kinds it has: *R/S*, *E/Z* or both. Its reach is what is
    selected, as the menu's first line says - the atom under the pointer
    alone only where it alone is selected. The item is worked out once, as the menu opens, so
    what it says is what it does, whatever changes while it is open.
    Kept in the document - each
    atom's and bond's own, `stereoShown`, on a drawing; a molecule in 3D's
    `stereo.shown` - as one undo step, in the workspace's file and in a
    copy; a drawing and the molecule in 3D made from it each keep their
    own. No drawing tool shows them by itself: a chair, a Haworth ring or a
    Newman pair put down, a chair fused on, a flat ring drawn as a chair
    show none until asked (*Projections*). A file saved while a tool still
    set them keeps them as it was saved: such a flag cannot be told from
    one the chemist asked for, so no converter takes it off. A molecule
    in 3D made with the other stereoisomers its drawing
    leaves open shows its open centres until it is asked otherwise, to
    tell them apart (docs/WORKSPACE.md, *Told apart*). Settings no longer
    has a switch for them; one in an old settings file is not read.
  - **Come and go together** (the maintainer, 2026-10-19: they had come
    in bursts). Those shown at once - on a drawing and on a molecule in 3D
    alike - fade in together and fade out together, eased, in the same
    time either way (120 ms, as every mark). On a drawing, those asked for
    are shown from the R and S at hand where those were worked out for
    the structure as it is, and otherwise all wait for those worked out
    after (`shownMarks`); never a few at once and the rest a moment later.
    On a molecule in 3D, none starts before every one of them is there to
    be seen, the molecule still or turning (`fadeStep`).
  - **In pictures, as on the canvas** (the maintainer, 2026-10-21,
    reversing 2026-10-10's rule that kept them out). A picture of a
    drawing - copied, as an object in a document, exported - has the R, S,
    E and Z its canvas shows, where the canvas puts them
    (chem/marks `stereoPictureItems`, the same `stereoPlaces`), written as
    there, at the size the canvas draws them at - the labels' size times
    0.6 - but without the 9-pixel least, which is for the screen zoomed
    out and means nothing at a picture's size in print. A picture takes them
    as they stand: all shown, none fading. A picture of a part of a drawing -
    a selection copied or exported - has its atoms' and bonds' descriptors
    in the molecule as drawn, not worked out again for the part on its own:
    an atom that is R in the molecule is R in the picture, though the part
    alone might make it another or none. A molecule in 3D's: docs/WORKSPACE.md.
  - **At any zoom.** Their letters are as large on the page at every zoom
    (`markFontPx`): they grow and shrink with the drawing and are drawn
    however far out the view is. On a drawing and on a molecule in 3D
    alike; atom numbers on a molecule in 3D too. A picture of a molecule
    in 3D leaves out the atom numbers too small to read in that picture.
- **When an edit changes a configuration** (foundation part 15, phase 2;
  the maintainer's direction of 2026-11-04: the configuration is read
  from the drawing, and a change of it is said). After each edit is done,
  the structures it touched are read again with the one reader (with depth
  and the cage fit) and compared with what they stated before, unit by
  unit (part 14 C's one comparison). Where the edit inverted a stated
  configuration, or lost it, the structure's one mark beside its top
  right corner says so - the warning sign of a thing's notice
  (WORKSPACE.md, *A thing's notice*), eased in - its words in the page's
  tip while the pointer rests on it, one line to each change (the words
  plain to a chemist, after the maintainer's report on 0.1.27; for a
  double bond E and Z in the same patterns):
  - "C2: S, now R" where it inverted (an atom dragged across its centre's
    other bond), its descriptors before and after
    (Meno's own CIP, worked out off the drawing's thread); "C2: inverted"
    where the CIP does not give both;
  - "C2: S, now unspecified" where a plain bond now states nothing; "C2:
    S, now marked unknown" where the drawing now says it is not known (a
    wavy bond, a double bond drawn "either");
    "C2: S, now unclear: " and the reader's reason where its marks are
    there but say nothing readable (two of its bonds dragged into line) -
    each without its "S, " where it had no descriptor; the note is raised
    whether or not the centre's R or S is asked for, as no mark rests at
    such a centre that says its configuration cannot be read (an R or S
    asked for shows nothing there, and pointing at it says only that no
    configuration is drawn);
  - nothing where a group is added at a centre in the place of its undrawn
    hydrogen and the centre is still stated (a methyl led out of a
    ring-fusion atom of a chair pair): the group takes the hydrogen's
    place, and what is kept holds;
  - "C2: now R" where its marks, unclear before, state it again ("C2:
    stated again" without a descriptor);
  - "Every stereocentre inverted: the mirror image" where every unit of a
    structure inverted at once - one note, not one for each;
  - "This ring is now read as drawn in perspective: 3 stereocentres are
    given by it." where a turn - by the handle, *Turn over*, a
    conversation's - has a ring read so that was not ("as a Haworth ring";
    "These rings are" for several rings of the structure, "1 stereocentre
    is"): one line for all its centres (`configuration/ringsTurned`). A ring drawn with no depth is
    read by the way it lies on the page (*A chair recognised where the
    drawing gives no depth*, below), so one drawn or scanned aslant, and
    read as nothing there, gives its centres once it is level. That is
    wanted of a scan put straight and cannot be told from a turn made for
    another reason: so the ring is read, and the turn says it. It is no
    fault of the move's: the line names no move, nothing is logged, and
    the step keeps its own name in Edit's Undo. Undo gives the drawing
    back unread; a turn back does not, as a ring once read has its depth
    stored before the next turn (`chem/depthHeld`), so that no turn
    changes or loses what it says. Were one ever to, the same words say
    it: "This ring is no longer read as drawn in perspective: 3
    stereocentres are no longer given." Only a turn is said so - the
    ring's atoms turned, or turned over, as one, its shape as it was - and
    only where a centre that can carry a configuration came or went: a
    ring read before the turn as after it, one read neither time, and one
    whose groups set nothing (cyclohexanol) have no line. Centres that set
    something only by each other count, though neither does while the ring
    is not read (the two of 4-methylcyclohexanol).
  An atom is named by its element and its number in its own molecule,
  never by its place among all the page's atoms (`configuration/names`,
  worked out off the drawing's thread with the CIP): the number the page
  shows by it where a reaction's atom map shows one (its text where it is
  no plain number, 4a); else IUPAC's numbering of the molecule, as
  *Renumber atoms* numbers it (lib/chem/perception/locants, level 2: the
  parent's locants, the principal characteristic group first, then the
  rest - so C2 of 2-methylbutan-1-ol is C2); else, a molecule over that
  numbering's budget, its place among its own molecule's atoms. The step's
  name in Edit's Undo carries the same words.
  **No note for what the chemist did by hand** (the maintainer, after
  0.1.27): where the edit was the chemist's own change of a stereo bond at
  a unit - a bond at that centre, or a double bond's own bond or one at
  either of its ends, made plain, a wedge, a hashed wedge, wavy or
  "either", or narrow at its other end, by a click, the click's round, the
  bond's menu or a key - that unit has no note: its R, S, E or Z changes
  by itself, and that is all the chemist needs to see. Where the same edit
  also did something else there - moved the unit's atoms or their
  neighbours, changed one of them, made or took away a bond at it - the
  note is said as before; so it is for any other unit whose configuration
  the edit changed, and for every change one of Meno's own moves made
  (`turnedByHand`). Where an edit's every note is left out so, its step in
  Edit's Undo keeps the action's own name. (Until then a wedge made a
  hash said "C2: S, now R" and a wedge made plain "C2: S, now
  unspecified", though the chemist had just done it.)
  Nothing is said where nothing changed, where a unit is simply
  new (a wedge just drawn), gone with its atom or with one of its groups,
  or no longer a unit because two of its groups are now alike, nor of an
  axis at a bond an end of which has two sides alike (acetophenone, a wedge
  on its C-CH3 bond, its C=O then made single: a phenyl's two sides are one,
  so there is no axis there to lose; 2-methylacetophenone's is said), nor at a
  place whose configuration sets nothing before the edit or after it (as
  *R and S* asks it: chem/candidatesDrawn) - a Newman's or a Haworth's
  atom with two like groups, such as a carbon given its third methyl,
  whose drawn depth states no configuration; nor while
  a gesture is still going (a drag says it once, as it ends), nor for undo
  or redo, which give a drawing back with its configuration, nor for a
  file opened, a drawing put in anew. Whether a place sets something is
  asked only where a note would be said of it, and of the structure that
  holds it alone: a page wiped, or a structure put down, asks no
  identity. Another
  centre's R or S may follow an inverted one without its own configuration
  changing (its groups' ranks moved): its mark changes, and no note calls
  it changed. The note asks nothing and stops nothing: the drawing wins,
  and undo gives back what the edit changed. A note that would come after
  the drawing has changed again is dropped.
  **How long it is said** (the maintainer, 2026-12-20: never a pill over
  the drawing; until then each note was a pill by its atom or bond that
  eased out after some 2.6 s). The note is tied to its whole structure as
  the edit left it - its atoms and every bond at them (utils/tiedSaying,
  as a warning about a structure in the line over the canvas is): its
  mark says it while the structure is just so, and eases out once an undo
  takes the edit back or the structure is edited again - an atom of it
  moved, changed, given a bond, the structure moved whole. An undo or a
  redo that brings that very drawing back brings the mark back; an edit
  of another structure, and its undo, leave it be. A structure that has a
  mark already - read from a figure, or left marked by the layout - keeps
  one mark: the changes are said first, then what the layout left marked,
  then what the figure says, and the grey ring of a structure read from a
  figure becomes the warning sign while a change is said. A drawing put
  in anew (a file opened) lets every note go; the latest 100 are kept for
  an undo or a redo to bring back. The notes are not saved with the
  workspace. Meno's own moves - Clean-up,
  Turn over (which exchanges solid and hashed wedges as it turns a drawing,
  Brecher 2008, GR-3, each narrow at the centre it states, and keeps each
  centre it turns in part), Rotate, Expand, Contract, a stack gathered again - keep
  every configuration; where one did not, that is Meno's fault: the same
  note says it, as the move's ("changed by Clean-up: C3: R, now S"), and
  Meno's log records which move. Only the structures a change touched are
  read: what they state is kept at once, in the change's own step - a
  gesture's once it ends, a click's too, whose turn of a bond is made
  while the press holds the view (in 0.1.27 such a step was never kept, so
  R and S stayed as before the click and every later edit said the change
  again) - so that no reader of what is kept takes it from before the
  change; the notes are said in a moment the page is idle after
  the change (where the page has no such moments, after the next frame),
  on a page of 150 atoms or more once what the change set moving has come
  to rest, and worked out in turns that let the page draw between them,
  their descriptors asked of the CIP off the drawing's thread, each step
  said as its own
  (`Workspace/configuration`: `configurationChanges`, `watchConfiguration`;
  `utils/configurationNotes`, `components/FigureNotes2D`).
  **How the donors of a centre of five or six stand.** Wedges narrow at a
  metal of five or six donors, or at a main-group atom of five or six bonds,
  are matched to the forms Brecher 2006 gives
  (`lib/chem/perception/shapeDrawn.ts`, one table): an octahedron with its
  upright line plain, two hashed and two solid bonds beside it, down its
  threefold axis, or with four of its bonds plain in the page (ST-2.11: the
  first, third and fourth); a trigonal bipyramid with its axis upright, or
  down its axis (ST-2.9: the first and third); a square pyramid with its
  apex upright, from its apex, or with two of its base in the page
  (ST-2.10). The form is turned as it fits best, each bond within 30 degrees
  of its place; where a form that says otherwise fits nearly as well (within
  8 degrees), and where wedges are in none of them, nothing is read and the
  wedges are said to be unread, as at a carbon. A square planar metal's two
  wedges and two hashes (ST-2.6), read as how its donors stand, are not
  listed as unread. What is read is the whole
  arrangement (`lib/chem/perception/polyhedral.ts`): which of its two mirror
  images an octahedron is, which donors are on the axis, which is at the
  apex. Plain bonds alone state no mirror image, and five of them no shape.
  It is compared by identity, kept on the centre (`about`, below), saved,
  and copied. Meno says nothing of it on the page; the centre's menu - that of
  the atom right-clicked alone, and of its structure selected whole and
  right-clicked there - has one greyed line of what is stated: "Octahedron", "Octahedron; mirror image not
  stated", "Trigonal bipyramid; N and Cl on the axis", "Square pyramid; O at
  the apex", "No arrangement stated". An edit that turns it into its mirror
  image, arranges it otherwise or leaves it unstated is said as a centre's
  is, where it makes another compound. Clean-up keeps an octahedron so drawn
  and refuses the others, moving nothing.

  **The configuration kept.** What a structure states is kept on its own
  atoms and bonds, by id (`Atom.config`, `Bond.config`;
  configuration/kept): each centre's neighbours and sense, each double
  bond's two refs and whether they are on one side, each axis's two refs -
  at each end the other neighbour its sense is taken against - and that
  sense; how the donors of a centre of five or six stand, by the corners of
  its shape (`about`: the shape and its donors' ids); "open" where the
  drawing says it is not known; unread, with why,
  where its marks say nothing readable. Each ref is read at the end it is
  bonded to, so that E and Z, and the SMILES written, are the same from
  whichever of its two atoms a double bond is listed. Every atom a unit names is kept by
  id, so a renumbering - a paste - takes its meaning along: an axis's sense
  kept alone, against whichever neighbour had the lower id, would name the
  other hand once the ids changed. A unit whose two ends are not bonded to
  each other - an allene's axis, an odd cumulene's cis or trans - is kept
  on the first bond of its run, its ends named. It is kept after each change, in the
  change's own step, so that undo takes it back with the drawing - and a
  drawing just opened keeps it with the first change made to it, no step
  of its own. The note says what an edit changed against what was kept
  before it:
  where keeping went wrong - a copy pasted on new ids, a file read - the
  note shows it. It is saved in the workspace's file and in a copy, read
  back only where it is whole and of the drawing's own atoms, and goes
  with a drawing pasted, on its new ids. **Identity, and R and S with it,
  take what is kept** (part 15, phase 3; chem/identityOf
  `identityInputOf`, configuration/kept `keptAsDrawn`): a structure that
  keeps its configuration is read from it, and one that keeps none - from
  before this, or new - from its marks, **each structure by itself**,
  whatever the others on the page keep (`atomsKeeping`): of two in a file
  just opened, one changed, the other still says what it said, copied
  with it or written with it into one file. The note's own descriptors are
  read from the marks, what is kept set aside (`marksOnly`), for it says
  what the marks turned to against what was kept. The configuration
  corpus (configuration/corpus) checks that the two agree after every one
  of Meno's own moves. **Clean-up takes what is kept too** (chem/engineLayout
  `layoutJob`): the configuration it lays out, and draws the looks again
  from, is the one kept, where the drawing keeps one. **So do 3D, the
  files, the clipboard's MOL and the copied SMILES** (chem/drawing
  `forFlatReaders`): each centre a perspective drawing shows is written as
  a wedge from what is kept, for a reader that knows only wedges.
  **A label's atom keeps none of its group's**: wherever the group is drawn
  out to be read or laid out - its identity, the copied SMILES, Clean-up -
  its atoms keep what their own marks say where the structure they are in
  keeps any (configuration/kept `groupsKept`), so that it is the same
  compound on a structure that keeps some.
- **Nothing is said on a wedge or an atom for what the drawing states**
  (the maintainer's report on 0.1.27: a chip on a wedge nobody
  understood; before, the pointer resting on a wedge, a bond or an atom
  said what its look stated - "C3: set, by this wedge"). A wedge and an R
  or S speak for themselves. What stays is the tip of an R, S, E or Z
  asked for that has none: why, under its atom or bond
  (`configuration/pointedSaid`, *Meno's own* above).
- **Charges, R and S put by hand** (the maintainer, 2026-10-10). A charge
  - with its radical's dots - an R or S, and an E or Z are each taken hold
  of on their own ink, and nowhere else (a press beside one is the atom's),
  lit and with Meno's moving pointer as the pointer is on them; dragged,
  each goes where the pointer takes it and stays there, as one undo step.
  As it goes it snaps back onto the place the drawing puts it, put back
  there, and level or plumb with its atom - its bond's middle - and the
  marks of its atom and its neighbours, within 6 pixels, a guide showing
  each as the selection's guides are shown (*Guides*); Alt (Windows) or ⌘
  (macOS) held, it goes where the pointer takes it (`utils/markPlaces`
  `markSnapped`). A click selects it, and selected, a drag of it moves the
  selection (*Electron-pushing arrows, marks and wires are selected*).
  Two clicks on one put it back where the drawing puts it, and so does
  Delete with it selected. Where it was
  put is kept from its atom - an E or Z from its bond's middle - in ems of
  the labels, so it goes with the atom as the atom moves, is turned and
  turned over with the selection, is saved and copied with the drawing,
  and a charge so put is in an exported picture, as are R and S, E and Z
  (the maintainer, 2026-10-21, reversing 2026-10-10's "R and S never
  are": below). Clean-up puts
  every mark of the structures it cleans back where the drawing puts
  them: they were put for the drawing as it was, and Clean-up draws it
  anew; undo brings them back. A label's charge put by hand leaves the
  label, set beside it where it was put (`Atom.chargeAt`, `stereoAt`;
  `Bond.stereoAt`; `MarkHold2D`).
- **Electron-pushing arrows** (the maintainer, 2026-10-10: arrows for how
  electrons move; their drawing settled 2026-10-11). A curved arrow from a
  lone pair, a bond or an atom to an atom, a bond, or the gap between two
  atoms where a bond forms - its head full, for a pair of electrons, or
  half, a fishhook, for one, the barb on the outside of the curve and the
  line's inner edge running on to the point as one smooth edge.
  - Begun by a right drag from the atom or bond it leaves (the
    maintainer, 2026-12-17: drawing several in a row from the menu each
    time was tiresome; Meno holds no mode for it, each drag one arrow) -
    a trackpad's two-finger press and drag, on a Mac a Ctrl-press and drag
    too, the system's right-click: past the right drag's 4 px the arrow
    leaves the atom or the bond under the press, as the menu would be of it
    (an atom before a bond) - from an atom's charge, its radical's dots
    with it, or from the tail of an electron-pushing arrow leaving an atom
    where its handle takes the pointer (a lone pair's dots there, or the
    charge or the radical's dot it leaves), the atom's, as a mark is its
    atom's (2026-12-17); from an atom or a bond that an arrow between them
    or a bracket lies over, the atom's or the bond's too, whatever took the
    pointer there: an arrow's handles are as large on the screen at every
    zoom, and lie over the short bonds beside them (`utils/labelHits`
    `partUnder`); from the rest of such an arrow, the view moves - and
    follows the pointer, the button
    held; let
    go over an atom, a bond or a gap it is put down there, one step, and on
    nothing it is let go, the view not moved; Escape lets it go too. Its
    head is a fishhook where it leaves an atom with an unpaired electron (a
    radical's doublet or triplet), full from any other atom or from a bond;
    the arrow's menu changes it after, as any arrow's. No menu opens after
    the drag; a right-click without moving opens the menu as before, as the
    button comes up - on a Mac a Ctrl-click too. A right drag begun anywhere
    else - on empty space, a reaction arrow, words, an R or S, an E or Z, a
    PDF, a picture, a card - or on a molecule in 3D moves the view as it
    always has, and a middle drag moves it from anywhere; a
    pen's button rubs out as before, and in a talk nothing changes
    (`utils/rightDrag`).
  - Begun too from the menu of the atom or bond it leaves - *Electron-pushing
    arrow* or *Fishhook arrow*, icons in its row - or from Quick Add,
    where the first atom or bond pressed is where it leaves. It then
    follows the pointer, the button up, and comes to the atom or the bond
    under it, or to the gap between two atoms not bonded whose middle the
    pointer is near; a click there puts it down, one step - and so does
    letting go there, of a press that began on the menu's icon. A click on
    nothing, Escape or a right press lets it go. Being drawn, it is in the
    highlight's colour until it has an end. No key draws one (drawing by
    extension, 2026-09-27).
  - A zoom costs as much with arrows on the page as without (the
    maintainer, 2026-10-16: with them, a zoom stuttered): they are laid
    out again only as what they are laid by changes - the atoms, the
    labels, the bonds' lines - not as the drawing is laid out again the
    same at each frame of a zoom; and what takes the pointer round each,
    unseen until the pointer is on it, is not drawn until it is lit.
  - Laying one out weighs only what lies near the curves it could take -
    the bonds, labels and atoms within reach of them - never the whole
    drawing, and stops weighing a curve once it is worse than one found:
    the same curve, at a cost that grows with what is near it (2026-10-24:
    on a Surface, drawing one, moving a structure with them and zooming
    were choppy on a large drawing).
  - Anchored: it is kept by the atoms and bonds it leaves and reaches, not
    by where it was drawn, so it goes with them as they are moved, turned,
    turned over (bent to its other side, as a mirror shows it) and cleaned
    up - laid again for the new drawing where Clean-up, Draw flat or Draw as
    chair moved an atom or a bond it is on, its bend let go and Meno's rule
    laying it, as marks put by hand are put back; its ends, head, lone pair
    and colour kept, and one with no end moved kept as it was - and goes
    when they go.
  - Laid as a chemist draws one by hand (the maintainer, 2026-10-11, from
    their own handwritten mechanism; "an SN2 should look much more like an
    SN2"):
    - it leaves a lone pair the way the pair points - two dots beside the
      element's symbol, clear of its bonds and of the side its label's H's
      are written on, which its menu can leave off - where the atom has a
      lone pair; or a bond from beside the middle of its line as drawn
      (shortened where a label stands at an end), clear of its lines by a
      little, a double bond's second line too;
    - an atom has a lone pair where its outer electrons, less its charge,
      the electrons its bonds and hydrogens take and any unpaired electron
      of a radical, leave two or more, a pair lent to another atom counted
      as its lender's no longer: an amine's N, water's O, a halide, a
      carbanion's C, triphenylarsine's As and dimethyl telluride's Te have
      one or more, an amide's N one too; an ammonium's N, a borohydride's
      B, a nitro group's N, an amine oxide's N, a metal and a carbon of
      four bonds have none, and an arrow from one of them leaves the atom
      itself, with no dots;
    - a label's lone pairs are those of the atom that carries its bonds:
      the label's group is drawn out as the abbreviations have it and that
      atom asked as any other, its bonds within the label counted with those
      drawn - two at the O of OEt, OTs or OAc and the S of SPh, one at the N
      of NMe2, NHBoc or N3 and the P of PPh2, none at NO2, SO2Ph, CN or Ph.
      One rule, no list of labels (`utils/pushes` `lonePairsOn`,
      `chem/atomsHeld` `labelsAsAtoms`). The dots stand by that atom's
      letter, clear of the rest of the label, EtO and Me2N on a bond's left
      alike. A label of no known group (R, X) and one on a bond that writes no
      letter of the atom there (THF) have none;
    - a reagent's label standing alone, bonded to nothing, gives the pair of
      the atom its name stands for (`givesFrom`): one at the N of NEt3, DMAP
      or pyridine and the P of PPh3, two at the O of THF, Et2O or MeOH. Of
      several, the one a chemist draws the arrow from: an N or a P that
      shares its pair with nothing beside it (DBU's N of the C=N, DMAP's of
      its ring), then such an O or S, then the O of a C=O or an S=O that is
      there alone (DMF, DMSO), then an aniline's N, a phenol's O; of two
      alike, the first of the group (DABCO). None for a salt, a group with a
      charge in it, or one of several C=O alike (NCS). Its dots stand by the
      letter the formula writes for it, the left of NEt3 and the right of
      Et3N, and by the middle of a name that writes none.
      Nothing of it is kept: a label changed so that
      the pair is gone leaves its arrow leaving the atom itself, as an O
      changed to a carbon does;
    - from an atom with a negative charge - O-, N-, a carbanion, a halide,
      HO- - it leaves from the charge's mark, out of its circle and away
      from the label, with no lone pair's dots, wherever the charge is
      written or was put by hand (the maintainer, 2026-10-11, as their
      handwriting does at an oxyanion); where the atom has a lone pair, its
      menu sets it to leave from that instead (*From*: *A lone pair*), its dots
      then shown or left off. A fishhook from an atom with a radical leaves
      from the radical's dot. A neutral atom's arrow leaves a lone pair
      where it has one, as before;
    - it comes onto an atom from the side its new bond forms, short of its
      label - and straight from behind a bond the atom loses as it gains
      one, another arrow taking that bond's electrons: an SN2's attack
      comes in from the back of the carbon. A bond is lost only where it is
      single: a double or triple bond another arrow takes a pair from stays,
      so a nucleophile comes onto a carbonyl's carbon from its own side;
    - a long one rises off its tail and comes down onto its head, an arc
      and never a line or an S, round the structure rather than across its
      bonds and labels - where it must cross a bond, a plain one rather
      than a wedge or a hash - standing off the line between its ends no
      more than a bond's length or so where a short arc reaches, never a
      wide loop round the structure, and clear of the arrows laid before
      it (a leaving group's curl on the far side from the attack);
    - a short one - from a bond to its own atom, a lone pair to the bond
      beside it - is a round curl beside the bond, about as big as a label,
      with no corner in it, standing on the side of the bond it leaves from
      (never back across the bond onto its head's label);
    - its line is a bond's; its head small and barbed, the drawing style's
      (*Electron-pushing arrows*: head length, width and notch), sitting
      on the curve's last stretch: its point at the curve's end, the middle
      of its back on the curve. The line runs on into the head with no gap
      and no corner - it ends on the middle of the head's back going the
      way the head points, bending the one way the curve bends right up to
      it - on the canvas, in a picture and in an Office copy alike. It is in
      the bonds' ink, unless it is given a colour of its own from its menu
      (*Colour…*).

    Where a crowded drawing leaves it no good way, it can be bent by hand.
  - Laid again otherwise than it was - by a Clean-up, an undo or a redo, a
    turn that brings another way round, its bend let go - it eases there
    from where it was, carried with its ends, as an arrow between atoms
    does: in the time a drawing moves in, and only where the new curve is
    more than a fifth of a bond's length off; nearer, it is there at once.
    While a press is held it does not ease: its line or an end dragged
    follows the pointer, a structure dragged or turned carries it along,
    and it eases to where it is laid as that is let go. A zoom only scales
    it.
  - Under the pointer it is lit from behind, is the one a right-click's
    menu is for, and shows a handle at its middle and at each end: its line
    or its middle dragged bends it through the pointer; an end dragged onto
    an atom, a bond or a gap takes it there; each one step. Escape during
    either lets it go: the arrow as it was before the press, no step made,
    the release after it nothing. Two clicks on
    it bend it as Meno does again. Delete or Backspace under the pointer
    deletes it. Where its middle or an end lies near an atom, the two
    share the place, the nearer centre taking the pointer: nearer the
    handle, the arrow lights and a press there bends it at its middle or
    takes hold of the end, lit before or not; nearer the atom, the atom
    does, as anywhere (within a handle, the handle is taken over a bond).
    A handle, the middle's or an end's, is taken so over a bond only while it
    is seen, the arrow lit or selected. Else what is seen under the pointer is what is pressed: the
    atom the end is on is taken wherever it is pressed, and a bond the end
    lies over, its own or another, where the pointer is nearer its line than
    the handle's centre - the head's own tip is the arrow's
    (`utils/pushHandle`).
  - A click on its line, its middle or an end's handle selects it, and a
    long press takes hold of it (*Electron-pushing arrows, marks and wires
    are selected*); selected, it is shaded as the selection is and shows
    its handles, and a drag of it still bends it. Selected with what has a
    place of its own it shows no handles, and a drag of it, by its line, its
    middle or an end, moves the selection. An arrow between atoms
    is selected the same way.
  - Saved with the workspace, carried by a copy that holds both its ends
    (on their new ids where it is pasted), and drawn in an exported SVG and
    in a copy's pictures, as on the canvas - its line there as the curve it
    is (an SVG path, EMF+'s Bezier curves and GDI's PolyBezier), smooth
    however far a picture is enlarged (a Windows check found the line,
    once written as short straight pieces, showing corners at 17 times in
    PowerPoint); a MOL, SD or RXN file has no
    place for it. The page holds it as a relation of the kind `electrons`,
    its two ends references (docs/REFERENCES.md, *Relations*): only its ends
    and what the chemist chose of it are kept, the curve laid by Meno's rule
    each time (`lib/chem/pushArrow`, `lib/chem/relation`, `utils/pushes`,
    `utils/relations`, `PushArrows2D`, `PushDraw2D`; `relations`). What the
    pointer ties an end to is one rule, here and for a curved arrow a file
    draws (`lib/chem/relationEnds`; docs/PLUGINS.md, *Curved arrows*). One
    tied for a file's has the small mark at the top right of its curve - or, where
    a letter, a bond, an arrow or another mark is there, the nearest place out
    and up that is clear (`signClear`, `utils/signClear`) - till
    its head, its dots or what it is on is changed, or it is said to have been
    checked; moved, bent or coloured, it keeps it.
- **Arrows between atoms.** A thin curved arrow tying one atom to another,
  which says nothing by itself: what it shows - two H's near in space, a
  coupling, a correlation of any kind - is the chemist's, in words beside
  it if they want any. It is never mistaken for an electron-pushing arrow,
  in colour or in black and white: its line is thinner (three quarters of
  a bond's, `LINK_WEIGHT`, its heads as much smaller), and its heads are
  open by default - two short strokes in a V, the line running into the
  V's point with no gap and no corner - where an electron-pushing arrow's
  head is filled and barbed. Its menu can fill them instead; a half head
  is never offered.
  - Each end is an atom: a bare vertex, an atom with a label, the H written
    in a label (OH, NH2, CH3) or an H drawn as an atom. An H that is not
    drawn cannot be an end: draw it first. Pressing a carbon makes the end
    that carbon.
  - Begun from Quick Add (*Arrow between atoms*, under *Scheme*), where
    the first atom pressed - or the H of a label pressed - is its first
    end, or from the menu of an atom, a drawn H or a bond (*Arrow between
    atoms*; from a bond, its drawn H, else its atom nearer the click). It
    then follows the pointer, the button up, and comes to the atom under
    it - to the H written in a label where the pointer is nearer the H than
    its symbol; a click there puts it down, one step. A click on nothing,
    Escape or a right press lets it go.
  - Laid by rule each time it is drawn, never kept as a curve
    (`lib/chem/relationArrow`, R1 to R10): each tip stands clear of the
    drawing - 0.25 em past a label's ink, the H's own ink for a written H;
    0.18 of a bond from a bare vertex, a little wider than an
    electron-pushing arrow's, as its tip stops short of what it ties -
    whether it has a head there or not, and never on a bond's middle or at
    a lone pair; its last stretch comes in from outside the atom, never
    across it - to an H from the side away from its bond, to any other atom
    from there or from a wide gap between its bonds (140 degrees or more,
    50 degrees or more off them): a methyl's tip from beside it, the middle
    atom of a chair from the open side below it; it crosses no bond where it can help it, round the structure
    on the side that encloses less of it, and where it must cross - an H
    inside a macrocycle to one outside it - it crosses as few bonds as it
    can, near their middles and steeply; it rises off the line between its
    ends by between a fifth and a half of that line, keeps clear of every
    other line and label, bends evenly, as an arc of a circle does, and
    never crosses an arrow laid before it, two arrows from one atom leaving
    it well apart. Of two sides alike, it goes
    anticlockwise from its first end.
  - Its middle dragged across the line between its ends sets it on that
    side, one step, where an arc can stand there (not below two H's drawn
    up, each reached only from above); Meno keeps the side through moves
    and turns - where the drawing changes so that no arc can stand on it,
    it is laid where one can - and a turn over of both its ends sets it on
    the other side, as a mirror shows it. A Clean-up, Draw flat or Draw as
    chair that moves either end lets the side go, the arrow laid by rule
    for the new drawing, its heads, dashes and colour kept. Two clicks on it, or *Lay as Meno does* in its menu,
    let the side go. As it is laid again otherwise than it was - its ends
    moved past where the other way round is better, its side changed - it
    eases there from where it was; a zoom only scales it.
  - Under the pointer it is lit from behind, its two ends ringed, and a tip
    says what it ties: *H on C1 - C3*, each atom by its element and its
    place in its structure, in the order a MOL file of it numbers them, and
    an H by the atom it is on. A drawn H that is one of two on its atom is
    said as the one it is - *pro-R H on C1 - C3* - where the drawing tells
    the two apart: raised to deuterium, it makes its atom R (pro-R) or S
    (pro-S), or r or s between two centres alike but for their hand (pro-r,
    pro-s), as R and S are read on the page (docs/CIP.md). Two H's both
    drawn flat say nothing of which is which, and the tip says only *H on
    C1*; an H written in a label is never one of the two. The tip waits for
    the answer rather than changing as it comes. Its menu: *Heads* - *At both ends* (as it is
    drawn), *At the first end*, *At the second end* or *None*; *Head* -
    *Open* or *Filled* (each one row); *Dashed*; *Colour…*; *Delete arrow*.
    Its ends are dragged onto another atom as an electron-pushing arrow's
    are; an atom deleted takes the arrows on it in the same step, and undo
    brings both back. So does an H a label no longer writes: the arrow on
    the H of an OH goes as the OH is made O - by a double bond, a bond
    drawn on it, a negative charge - or retyped as Cl or OCH3; an arrow on
    the O itself stays, and so does one on an OH retyped NH2. *Expand
    abbreviation* on CO2H leaves it on the H of the acid's OH.
  - In the bonds' ink, unless the style gives arrows between atoms a colour
    of their own (Settings, the drawing style, *Arrows between atoms*) or
    the arrow is given one from its menu. Drawn the same on the canvas, in
    an SVG, a PDF, a PNG and an Office copy (2D labels there staying text).
    Saved with the workspace and carried by a copy that holds both its
    ends. A MOL or SD file holds each as a data Sgroup over its two atoms,
    its field `MENO_LINK`, its data in words - its place among the page's
    arrows, which atom is its first end, its heads and their shape, its
    line, which end is a written H, its side where it was set and its
    colour - and Meno reads it back into the arrow it was (`lib/chem/linkSgroups`);
    another program keeps it as data on the two atoms. The page holds it as a
    relation of the kind `link` (docs/REFERENCES.md, *Relations*;
    `lib/chem/relationArrow`, `utils/links`, `utils/relations`,
    `PushArrows2D`, `PushDraw2D`).
- **Orbital lobes.** An orbital drawn on an atom or a bond as a chemist
  sketches it: a p orbital's two lobes over a double bond, a carbonyl
  oxygen's lone pairs, the HOMO and the LUMO of a diene. Or by itself
  anywhere on the page, beside the words of an explanation. It is a drawing,
  not a calculated surface, and changes nothing of the molecule: its
  charge, its hydrogens, its SMILES and its formula are as they are
  without it.
  - **Put down from Quick Add** (the maintainer, 2026-12-23). *Orbital*, in
    the *Scheme* row, opens a row of the seven kinds: *s*, *p*, *sp*, *sp2*
    and *sp3* of an atom, *sigma* and *pi* of a bond, each named under the
    pointer. The orbital itself comes along under the pointer, pale and its
    real size, as a shape does (docs/PRESENTING.md, *Shapes*): by a drag
    from the icon, or with the button up until a click (`orbitalFrom`). One
    press puts down one, as one step, selected; Escape lets it go.
  - **It goes anywhere, and to its proper place near a drawing**
    (`utils/orbitalCatch`). Over the page it is put down where it is, by
    itself. Near an atom or a bond it can be on - as near as the end of a
    bond being drawn closes onto an atom, 0.4 of a bond - it goes there,
    turned as Meno lays it, by the spring a dragged bond has
    (`utils/orbitalMotion`), never at a jump; carried on, it lets go and is
    under the pointer again. An atom's orbital goes on the atom, and near a
    bond's middle on the nearer of its two; a bond's goes on the bond, and
    over an atom on the nearest of its bonds. The press that puts it down,
    dragged on, turns it before the button comes up.
  - **By itself, it is a thing of the page** as a shape is, with its own
    place, way and size: selected, dragged and moved by the arrow keys,
    lined up with what is near and by *Line up*, turned, turned over and
    sized, copied, cut, deleted, taken with a selection, a slide and a print
    frame. A pi and a sigma by themselves are as long as a bond of the
    workspace, and turn as the others do.
  - **Dragged to a drawing it is held by it, and dragged off it is free.**
    One by itself, let go where it has caught on an atom or a bond, is on it
    from then on. One on an atom, dragged past the tip of its lobe by more
    than the same reach, comes off and stays where it is let go; one that
    points no way of its own, or is on a bond, comes along from the first.
    ⌘ or Alt, which holds the guides off, holds the catching off too.
  - **The shapes** (`lib/chem/orbitals`). An s is a circle round its atom;
    a p, two lobes alike; a hybrid, a large lobe and a small one behind
    it, the smaller the more s it has - 0.27, 0.42 and 0.50 of the large
    one for sp, sp2 and sp3, the ratio of the two lobes of the hybrid's
    angular part along its axis (`backShare`); a sigma, one lobe along its
    bond; a pi, a lobe along each side of it. How long and wide they are
    beside a bond is Meno's choice, for a drawing that reads well.
  - **The phases.** The first is filled, gray, and the other open; the
    line round both is as the bonds' lines are. *Swap phases* fills the
    other. An s and a sigma have one phase, filled, and swapped are open.
  - **The way each points is laid by Meno** until it is turned by hand.
    The p orbitals of atoms bonded to one another stand side by side,
    alike: across a double bond, and across the line of a chain rather
    than each bond of its zigzag. In a ring, on a branched run, or where
    that would lie along a bond, they stand across the bond that leaves
    them clearest of the others. Hybrids go where the bonds leave room: an
    oxygen's two sp2 lone pairs at 120 degrees to its C=O, a nitrile's sp
    straight on. An H written in the atom's label (OH, NH) takes its room
    as a bond does, so that an alcohol's lone pairs stand clear of its H.
    A lobe begins at the edge of its atom's label, never
    behind its letters.
  - **They go with what they are on**: through a move, a turn, a turn
    over and a Clean-up, turned as their atom's bonds are, or laid again
    where Meno laid them. An atom or a bond deleted takes its orbitals in
    the same step, as an electron-pushing arrow drawn to it goes, and undo
    brings both back. A copy that holds the atom holds its orbitals.
  - **Turned and sized by hand.** A drag of a lobe of one on an atom turns
    it about its atom; the handle at the tip of its first lobe, shown while
    the pointer is on it or it is selected, turns it and draws it larger or
    smaller, 0.3 to 2.5 of the regular size - of one by itself, whose lobes
    carry it, the handle alone. A turn catches at the ways that matter: the
    way Meno lays it, along and across each bond of its atom, the ways the
    orbitals beside it point, level and upright; else it goes in steps of 15
    degrees. A size catches at the regular one and at those of the orbitals
    beside it, else it goes in steps of 5 %. After a pause both go freely,
    as a bond's turn does. Escape lets the drag go. Several selected turn
    and grow together. An s, and a sigma or a pi on its bond, point no way
    of their own and are only sized. A press where a lobe lies over an atom
    or a bond is the atom's or the bond's.
  - **Its menu**: *Swap phases*, *Colour…* and *Delete orbital*; *Orbital*,
    which it is, and *Size* - *Small* (0.65), *Regular* and *Large* (1.35)
    - each one row; and *Lay as Meno does*, where it was turned by hand.
    With several selected, for all of them, as one step. The HOMO of
    butadiene: p orbitals on its four atoms, those of C3 and C4 swapped,
    the middle two small; the LUMO, those of C2 and C3 swapped instead.
  - **By its name too.** Space twice, "p orbital" (or "p lobe"), Enter, puts
    one on what is selected, or on the atom or the bond under the pointer:
    an atom's typed on a bond goes on both of its atoms, and with several
    atoms selected on each of them, as one step. Aimed at nothing it can go
    on, the field says so and puts nothing down.
  - **Its colours** fill its lobes: the card has a row for each phase,
    *Filled* and *Open*, each exactly the colour chosen, with the pale
    ones for a fill offered. The line round a lobe stays the bonds', so a
    pale lobe is still seen whole. Swapped, the colours change places.
  - Drawn under the drawing, till it is brought to the front (*Front and
    back*), the same on the canvas, in an SVG, a PDF, a PNG, an EMF and an
    Office copy, where each lobe is a shape with curves
    for its edge. Saved with the workspace. A MOL or SD file holds none:
    the format has no place for one.
  - The page holds it as a relation of the kind `orbital`, with one end, or
    by itself with none and its place (docs/REFERENCES.md, *Relations*; `lib/chem/orbitals`,
    `utils/orbitals`, `Lobes2D`, `orbitalDrag`).
- **Colour** (the maintainer, 2026-10-11: colour on parts of a structure;
  a highlight's edge sharp, never a glow; rings filled too). *Colour…*, in
  the menu of an atom, a bond, the selection or a ring - a right-click
  inside one with nothing selected - opens a card where the menu was, of
  a row for each thing it can give: *Colour*, the atoms' labels (their
  charges too) and the bonds' lines; *Highlight*, laid behind the drawing,
  a band along each bond and round each atom - round its label, where it
  has one - flat, so that the pieces of one colour run together into one
  shape with a sharp edge; and *Fill ring*, over the inside of each ring
  it holds whole, or of the ring right-clicked. A highlight and a fill are
  in the colour exactly as it is chosen, never lightened (the maintainer,
  2026-10-11): a pale colour for them is in the set. An electron-pushing
  arrow's menu has it too, of the one row *Colour* - the arrow's line,
  head and lone pair - and an orbital's, of a row for each of its phases
  (*Orbital lobes*, above). Each row has none, the colours of the set in use and
  any other, from the system's chooser; the one given now is ringed.
  - **Colour sets** (the maintainer, 2026-10-11), in Settings, General,
    *Colours*, chosen as the drawing style's presets are; the one chosen is
    the one in use (the card offers only it). Meno's - its base colour #317689,
    its attention colour #cd4560, a pale one of each, #b2d9e4 and #ebb3be, for a
    highlight or a fill, a black #141414 and a gray #c0c0c0: a few that
    look right as they are, as colour makes a drawing look cheap easily -
    and Okabe and Ito's, told apart by those who see colours otherwise,
    are built in and kept as they are. Okabe and Ito's yellow, #f0e442,
    stands at 1.32 : 1 against white, too pale to read as a line or a
    letter: it is offered for a highlight and a fill, an orbital's lobes among
    them, and shown struck
    through, not given, in a row that colours lines and letters (*Colour*,
    a shape's *Line*) and for the pen - the set itself kept exactly theirs
    (the maintainer's choice; `ColourSet.fillsOnly`). The plus after the sets begins one
    of the user's own; a set's menu (a right-click) duplicates it, and
    renames or deletes one of the user's own. The user's own set in use
    shows its colours: two clicks on one open the system's chooser beside
    its hex and its red, green and blue (0 to 255), which keep in step; a
    drag moves it along; its menu changes or removes it; the plus adds one.
    The sets are saved in Settings' file, read back only as colours
    (#rrggbb, each once, sixteen to a set), their names on one line,
    twenty sets of the user's own at most (`lib/chem/palette`,
    `ColourSettings`).

  A swatch is given at once, one step each (as long as the chooser is
  open, one step in all), and the card stays open for the next; Escape, a press elsewhere or the
  wheel closes it, and so does an undo, or a delete, of anything it is
  for; a ring is filled only while it is drawn (until 2026-10-13 a ring
  undone away under an open card took a fill, an invisible step, and the
  next ring drawn with its atoms' ids came up filled). A selection's colour goes to its atoms and the bonds
  selected among them - to a bond selected alone, the bond alone, not its
  atoms; a bond keeps its own colour, its atoms theirs.
  R, S, E and Z are never coloured (2026-10-05), nor is anything Meno
  marks on its own. A colour goes with its part as it moves, is turned
  and is cleaned up; it is saved with the workspace, carried by a copy -
  the fills of the rings it holds whole too - and drawn in an exported
  SVG and in a copy's pictures (EMF, PNG), as on the canvas; a MOL, SD or
  RXN file has no place for it. A colour read from a copy or a workspace
  is taken only if it is one (#rrggbb), as it goes into a picture's
  markup (`Atom.color`, `highlight`; `Bond.color`, `highlight`;
  `ringFills`; layout2d `under`; `ColourCard`, `Fills2D`, `utils/rings`).
- **Aromatic circles.** A click in the middle of a ring that can have
  one, the pointer rested there for half a second, draws its circle or
  takes it off, one ring at a time. A press there that goes further than a
  click's wobble is a drag: it moves the view, and the circle stays as it
  was, wherever it is let go. A ring bound to a metal through all its atoms
  has its circle always, and offers none (`utils/rings` `circlesToGive`).
  The drawing keeps its double bonds under it: a MOL, SD or RXN file and a
  SMILES say the same with the circle and without. The circle is saved with
  the workspace and goes with its ring wherever the ring is copied whole -
  copy and paste, a copy dragged, another page, a copy's pictures (EMF,
  PNG) and the structure opened again from a document that holds it; of a
  ring copied in part, or whose neighbour alone has one, none. A ring atom
  dropped on another atom leaves the ring its circle, and its fill. On a
  page that gives every aromatic ring its circle, as a saved workspace can
  say, each ring copied has its own on any page, one pasted there has it as
  the others do, and a click in one ring changes that ring alone
  (`aromaticRings`; `AromaticCircles2D`, `utils/rings` `ringsRenumbered`,
  document `ringToggled`).
- Everything a molfile, SDfile or Rxnfile can hold, read after CTfile Formats
  and drawn after IUPAC's recommendations: docs/CTFILE.md, step by step.
- Abbreviations: Meno's own, those put together by rule (OTBS, 2,6-diMeBz)
  and the user's own, from Settings › Dictionary or a selection's *Save
  as abbreviation…*: docs/CTFILE.md, "Atoms that are not elements". The
  panel *Save as abbreviation* opens is about the group as it was: it
  closes when the group changes under it - an undo taking an atom of it
  away, a bond among them, a charge (until 2026-10-13, Save then showed
  the label on what was left: a "tBu" holding an isopropyl). The SMILES
  typed for one in Settings keeps the centres it marks (@, @@) and its
  double bonds' cis and trans, wherever its "*" stands: the atom the label
  is bonded to is the "*"'s place among a centre's neighbours, an H where
  it is bonded to nothing, and a centre there states nothing on two bonds
  (lib/chem/structureBonds `movedAtom`, abbreviationPlace
  `placedStructure`). Its picture in Settings, and in the panel it is made
  in, shows them too, laid out by the same functions (`drawnSmiles`).
  Up to 0.1.37 such a centre could be drawn
  inverted: a label is read anew by its SMILES, on an old page too, but a
  group drawn out of one by then keeps the wedges it was given and is to
  be looked at. One saved from a selection has no stereo: where the
  group's bonds, or
  its one bond out, show any - a wedge or hash, a wavy bond, a double
  bond drawn crossed, or a double bond's cis or trans as it is drawn
  (read as Meno reads a drawing's stereo: a group off the bond's line at
  each end, outside a ring of up to seven) - or it is drawn in
  perspective (a cage in depth, a chair, a Haworth ring: an atom in
  depth, or a centre such a drawing shows), the panel says so ("Its
  wedges are not kept: an abbreviation has no stereo."; "Its
  perspective drawing, and any configuration it shows, is not kept: …"),
  never passing it over. A cage with no configuration of its own -
  adamantyl - is told so too: on the safe side.
- Templates (the maintainer's ruling: a chemist's own skeletons only, none of
  Meno's, and by name, with no panel of pictures to pick from). *Save as
  template…*, beside *Save as abbreviation…* in a drawing's menu, keeps what
  is selected by a name (`SaveTemplatePanel`, utils/templates); the name
  typed in Quick Add's field puts it down again exactly as it was laid
  (*A template's name typed in the field*, above).
  - What it keeps is what a copy takes of the drawing (`partToCopy`): each
    atom's place, the bonds as they are drawn - wedges, hashes, bold and
    wavy - with the configuration, charges, isotopes, labels, colours,
    highlights, filled rings and aromatic circles, how its structures are
    related, and the arrows, "+" signs and words that stand in it or are
    selected with it.
    Not what belongs to the page it was on: a compound's number, a
    reaction's atom map, the figure it was read from. Of a stack it is the
    drawing on show. Nothing is laid out or wedged again. What else is
    selected - a molecule in 3D, a picture, a step - is not kept, and the
    panel says so.
  - It holds the lengths of the style it was drawn in, and is converted, as
    a paste is, where it is put down in another.
  - Its name may have spaces, up to 80 characters. What means something
    already is refused, and said, as for an abbreviation's label
    (lib/chem/abbreviations `labelTaken`): an element's symbol, a label of
    Meno's, of its grammar or of one's own - but a common compound's name
    may be given, and one's own goes first; and a ring's size, an orbital's
    name ("p orbital"), and another template's name in any capitals. In turn
    no abbreviation takes a template's name. A name that reads as a SMILES
    as well may be given. A name only a database knows is not asked after:
    nothing is sent out to find it.
  - The panel shows the drawing as it is, and keeps it as it is when *Save*
    is pressed; it closes when an atom of it goes or a bond changes, as
    *Save as abbreviation* does.
  - Settings › Dictionary lists the templates under the user's own
    abbreviations, each drawn as it is laid, with *Rename* and *Remove*; its
    search finds them by name. They
    are kept in Settings' file, and go where it goes (docs/FILE-IO.md, *The
    settings file*).
- Reaction arrows, "+" and text: create, move, edit, delete. (An arrow or
  a "+" is added from Quick Add, where it was opened: the arrow pointing right, two and two-thirds of a bond long.
  Either is moved by dragging it - an arrow dragged alone lines up with what is near, as anything moved whole (docs/PRESENTING.md, *Guides*) - and deleted by Delete or Backspace under
  the pointer, or from its menu. The arrow under the pointer shows a handle
  at each end: dragged, that end goes where the pointer goes and the other
  stays, its direction in steps of 15 degrees, as a bond's, or freely after
  a pause - one undo step. Of an arrow that turns, only the arm that ends
  there goes (*Corners*, below). An arrow sets its own line and head, as above.
  They come from an RXN file too, and are saved - as an RXN file - copied
  and in an exported picture: docs/CTFILE.md, "Reaction schemes".)
- **Arrows** (the maintainer, 2026-10-12: one arrow, a reaction's and any
  other - a presentation's shapes draw it too): the reaction arrow, with
  what else it can be (`lib/chem/reactionArrow` `ArrowForm`, `arrowPieces`).
  - **Kinds**, on its menu's *Kind* row: a reaction's; an equilibrium's - two
    lines, a half head on the outer side of each, pointing either way, or
    full heads; a retrosynthetic arrow - two lines and an open head across
    them; a reaction that does not go, crossed out at its middle; and a
    dipole arrow - its tail crossed by a bar as wide as its head, as far
    along as it reaches to either side, so that the tail reads as a plus
    sign, whole where the line is dashed.
  - **An equilibrium's lengths**, on the *Lengths* row its menu has: even;
    forward longer, the line to its point the longer; or backward longer,
    the line back to its tail. The shorter is six tenths of the longer,
    about its middle (along the line, where it turns), its head as large.
    The arrow stays as long as it was, and its handles, words and what is
    read from it stay as they were: an equilibrium of any lengths is read
    as drawn. Given a longer line, the other draws in to its length, and
    out again, rather than jumping there. Another kind given for a while
    leaves the lengths as they were.
  - **A dipole arrow** shows a direction by one molecule and stands between
    no structures. It means no reaction, and what reads a drawn reaction or
    scheme passes it over as if it were not there (`lib/chem/reactionScheme`
    `betweenStructures`): the molecule by it copies as its own SMILES, and a
    reaction with one drawn by a molecule is still one reaction. It says
    nothing of which end is negative: two conventions are in use, pointing
    opposite ways, so that the sense drawn is the chemist's to say.
  - **Beside a structure Clean up lays out** (`utils/arrowsClear`, in the
    same edit). Each structure is laid out about its own middle and may come
    to lie wider than it stood: over the arrow beside it, which then starts
    under an OH or on an electron arrow's lone pair. An end of an arrow that
    comes nearer than a third of a bond to a bond, a label or a lone pair of
    a structure laid out anew, whose middle lies beyond that end, is drawn
    back along its line until it stands as far off as it did, up to a bond's
    length (`LEAST_GAP`) - a bond, where it touched before. It goes there
    eased, its other end still and its words with its middle, and is one
    step to undo with the Clean up; a second one changes nothing. A bond and
    a half of its stretch is left at the least, and an arrow a structure
    comes to lie right across stays as it is: no structure is moved for it.
    What stands over or under an arrow is none at its ends.
  - **Heads**, a reaction's and a crossed-out one's: at its point, or at
    both ends (a resonance arrow). A plain line with no head is a shape
    (docs/PRESENTING.md, *Shapes*).
  - **Several heads** (`lib/chem/arrowBranches`): one compound taken two
    ways or more. *Add a head* in a reaction arrow's menu puts a branch on
    it, growing out of its line: it leaves the shaft a third of the way
    along, square to it, turns once and runs level to a head as far on as
    the arrow's point, four bonds off or as many more as it takes to be
    clear of what is drawn, on the right-hand side going along the arrow
    (below one pointing right), or on the other where that is nearer. A
    structure of no reaction yet may stand past the new head: the head
    then points at it. Up to twelve heads.
    - *What it means:* it is read as one arrow to each head, all from its
      tail. Each head is a reaction of its own, from what is at the tail to
      what is past that head, with the words by that head's own line; words
      by the shaft, before the first branch leaves, are every head's. Two
      products of one reaction are written past one head, with a "+". A
      SMILES or an RXN file holds one reaction: copied or saved whole, the
      scheme is refused, saying why, and one product selected with the
      arrow and what it is made from is written as that reaction. *Number
      compounds* numbers the starting compound and then each head's, in
      reading order. For the atom map see docs/ATOM-MAPPING.md, for a set's
      roles docs/WORKFLOWS.md.
    - *Dragged:* each head by its end, where the branches leave, every
      corner and the middle of every stretch. The other heads stay. A head
      past a corner takes its corner with it, so that the stretch to it
      stays level, and snaps level with the other heads and as far on as
      they are; a branch with no corner turns in steps of 15 degrees. A
      pause frees it, as it does the arrow's end. The tail takes the shaft
      with it. Where a branch leaves slides along the line.
    - *Words* put by it go over or under the line nearest them, the shaft's
      or a head's own, and are laid in the room there is by that line, the
      arrow's other lines among what stands beside them. A head
      dragged takes the words by its own line and no others. Putting on a
      head, or taking one away, moves no words; words by a line that went
      stand on their own.
    - *Taken away:* with the pointer on the line to one head, Delete, or
      *Remove this head* in the menu, takes that branch alone; on the shaft
      Delete takes the arrow, as *Delete arrow* does anywhere on it. The
      arrow's own point taken, its line goes on along the branch that
      leaves it last. With one head left it is an arrow as any other. Each
      is one undo step.
    - *Which arrows:* a reaction arrow with its head at the end, whatever
      its line, dashes, colour, look and corners. An equilibrium, a
      retrosynthetic arrow, a crossed-out one, a dipole arrow and one with
      heads at both ends have no *Add a head*, and an arrow with several
      heads has no *Kind* and no *Heads* row.
  - **Where the line meets a head**, any kind: the line runs on into the
    head as far as the middle of its back - into a half head, halfway along
    it at least - so that nothing shows between them at any zoom or line
    width. A half head and its line share one straight edge, the inner one,
    away from the barb: it runs on to the point, which so stands half the
    line's width off the line's middle, and nothing of the line's own end
    shows. The line's end is square across, but where a corner of it would show
    beside the head (a line nearly as wide as the head, its back drawn in
    deep), that corner stops on the head's edge. A head reaching back past
    the line's last corner takes the line's end at that corner. On the
    canvas, in a picture and in an Office copy alike.
  - **Where a line turns**, any kind, dashed too: it is one width all the
    way, however sharp the corner, and a double arrow's two lines are as
    far apart. The corner is joined as the page's bonds are: round in a
    style with round ends; in one with square ends mitred, and cut off
    where it is sharper than 29 degrees (a mitre's point more than four
    half widths out). Round the outside of a corner that sharp a double
    arrow's outer line goes straight across, as far off as beside the arms.
  - **Dashed**, any kind - a line with a head, whole or half, from a dash
    that runs into the head to a dash at its other end, its gaps spread a
    little for that, so that no gap comes beside the head; **thin, regular or thick** - six tenths and
    twice the regular, as a shape's lines are - its heads growing with a
    thick line; and **a colour**, from the colour card its menu opens, as
    an electron-pushing arrow's.
  - **Corners**, any kind (the maintainer, 2026-10-12: corners anywhere,
    not curves): the arrow under the pointer shows a handle at each corner
    and a smaller one in the middle of each stretch, which takes a drag once
    it is seen (nearly full: `SEEN`) - before, the drag is the arrow's own, and
    a click always is. An
    arrow selected among other things shows none: a press on it anywhere moves
    the selection (`selectedAmong`). One dragged moves its
    corner, or makes one there - snapped to horizontal and vertical on the
    page, an L: its corner level or plumb with the corner or end either
    side of it (each way alone, where the pointer is within 0.3 bond of
    it), until the pointer pauses, and then freely (2026-10-28; a right
    angle means level and plumb, not a quarter turn at whatever slant the
    arrow lies); a corner let go in line
    with what is either side of it is taken away; *Straighten* in its menu takes them
    all away. A corner is kept as a share along the arrow and a distance
    across it, so that it goes with the arrow as it is moved. An end
    dragged takes its own arm alone - the stretch from the corner nearest
    it - as long as it is pulled, and every corner stays where it is: the
    arm keeps the way it ran while the pointer is within 7.5 degrees of
    that, so that a right angle stays one, and else goes in steps of 15
    degrees, or freely after a pause (`lib/chem/arrowBranches`
    `armTaken`). Words put by an arrow go over its longest
    stretch. While an end or a corner is dragged, the arrow is drawn going
    over to each place it snaps to - an end's 15-degree steps (0, 90, 180 and 270 among them), a corner's
    level and plumb - as a bond moved is, never jumping there
    (`utils/arrowGlide`), and a corner that stays is still. Words over the
    middle of an arm go with that arm, as clear of it whichever way it
    turns, and those beyond them as far from them (`utils/arrowArms`
    `carriedByArms`). Words by no arm's middle, or by an arm a corner now
    parts, go with the point of the line they are
    by. They keep the same share of the way along the line, and the
    same distance from that point, measured along and across its
    tail-to-point line. All of it is worked out from the arrow as it was
    taken hold of (`ArrowHeld`): brought back, all is where it was.
  - **Drawn from point to point**: pressed on Quick Add's arrow and dragged,
    from where Quick Add was opened to where the pointer is let go - in
    steps of 15 degrees, as a bond's, or freely after a pause - as one
    step; a click puts one as before.
  - **Saved** with all of it in the .meno and in Meno's own copies; an RXN
    file holds no arrow's kind, and writes a plain reaction whatever it is
    - only for an arrow with a structure drawn near its tail or its point:
    an arrow alone shows no reaction, and one with a product past each of
    several heads shows more than one. Pictures - SVG, EMF, those copied -
    fill each line or dash, head and cross as a shape of its own, in the
    arrow's colour.
- **Catalytic cycles** (the maintainer, 2026-10-15): a circle on the
  page, and what is placed on it, round which a cycle's reaction arrows
  run (`lib/chem/cycle`, `Cycles2D`, `utils/cycles`).
  - **Put down from Quick Add**, its *Catalytic cycle* (under *Scheme*), where Quick Add
    was opened: four and a half bonds from its middle to its line.
  - **On it** is a structure or words whose middle - of the box round
    what is drawn, its labels' letters included, the H of HO and all -
    lies within six tenths of a bond of its line. One
    let go within a bond of the line, dragged or put down from Quick Add's
    SMILES, is put on it, moved straight out from the middle or in. What
    is on a cycle is not kept with it: it is what lies on its line, so
    that it is moved along the circle, or off it, as anything is moved.
  - **Its arrows**: the circle breaks round each thing on it, each side on
    its own where it first comes within half a bond of what is
    drawn - a bond as wide as it is drawn, a label's letters, words - or,
    where it comes no nearer, where it comes nearest; so each stretch
    ends just short of what it points at, however much of the box round
    a structure is empty where the circle passes. Each stretch between two
    neighbours is a curved reaction arrow, clockwise unless turned from
    its menu. With nothing on it, it is a whole circle with no head. The
    stretches follow as a thing is dragged along the line; the circle
    opens round what comes on to it and closes after what goes off it,
    eased. The arrows take the drawing style's reaction arrows' look, and
    the cycle's colour, from its menu.
  - **A file's drawing that takes the page's place** takes away its
    cycles, as its arrows and words, and the slides' steps on them. What becomes of every kind of thing on the page then is one table
    (`document.ts` `AS_REPLACED`).
  - **Arrows coming in and going out**, from the menu a right-click on
    its line opens, where it was right-clicked: one coming in curves in
    from outside and joins the circle along the way it goes; one going out
    leaves it so and curves out, its head at its far end. Each is given
    words at its far end, typed at once, which go with the cycle. They
    stand past its head, or back past its tail, a small gap (0.3 of a
    bond) clear of that end and of the arrow's line, however long they
    grow and wherever the arrow is round the circle. Where the arrow runs
    more across than up or down, they stand beside its end and run on
    away from it; else they stand over or under it (`lib/chem/cycle`
    `wordsBeyond`). Written again, longer or shorter, they grow and
    shrink away from the arrow, their side facing it kept where it was.
    Words are an arrow's own when they are typed at the arrow just put
    there, or typed or dropped where an arrow that has no words sets its
    words. They stay its own however long they are made and however they
    are nudged: they go with the cycle as it is moved, sized, turned,
    copied and pasted, and are kept so in the file. An arrow without
    words never takes its neighbour's, and an arrow coming in and one
    going out at the same place each keep their own. Words become free
    text when they are dragged on their own well away from where their
    arrow sets them (more than 0.8 of a bond), or when their arrow is
    taken away. Words in a drawing saved before this open as free text.
    Words emptied are gone, as any words are. One arrow of each way can
    be put at one place: where one of a way is near (within 12 degrees
    of where the menu was asked for), the menu's row for adding one that
    way is dimmed, "(one is here)", and the other way's row still adds
    one. *Remove
    this arrow* takes the one there away; its words stay where they
    are, as free text. One put there grows - in from
    its far end, or out from the circle - and one taken away goes the
    same way back.
  - **Turned round** from its menu, each stretch's head travels along it
    to its other end, smallest half way, where it turns; the arrows coming
    in and going out swing across to the other side of where they join,
    their words carried with them - one step. Words nudged by hand keep
    their nudge mirrored with their arrow, so they stay as clear of it.
    Turned back before the turn is done, everything goes back from where
    it has got to, the words to exactly where they were.
  - **Selected** by a click on its line, or taken hold of by holding
    still on it a moment; selected, a drag moves it with what is on it and
    the words at its arrows' ends, and its handle at the lower right sizes
    it, what is on it moved out or in with the line and the words at its
    arrows' ends going with their arrows, as clear of them as before -
    each one undo step.
  - **With the rest of a selection** (the maintainer, 2026-12-15), as any
    other thing on the page: Ctrl/⌘ and a click on its line adds it to the
    selection or takes it out, what else is selected kept; a box or a
    lasso takes it when its whole circle is inside - a box round its
    middle alone, or one its line crosses, does not; its arrows coming in
    and going out are not counted - as an arrow is taken only standing
    wholly in one (`cyclesIn`, `utils/selection`). A press on its line is
    its own, never the start of a box; two clicks on it open Quick Add
    there, as on empty space, and what is put down goes onto the line.
    Option+drag (Ctrl+drag on Windows)
    from its line drags a copy, as from anything (*Selecting*): of it, the
    structures and words on it and the words of its arrows, where it is
    not selected; of the selection, where it is. The copy is carried with
    its own copies of what is on it, never the originals under it. Delete
    with the pointer on its line and nothing selected removes it, as Delete
    over any other thing: what lay on it stays where it is, the words of
    its arrows as free text; one undo brings it back with them.
  - **How far its arrows stop short** (the maintainer, 2026-10-16): half
    a bond, or what its menu sets for the cycle - a quarter, half, three
    quarters or a whole bond. Selected, each end of its arrows shows a
    handle: dragged back, that end stops further short; forward, nearer -
    kept for that end of that structure or those words however they are
    moved, and with them when copied. Its menu gives ends back the
    cycle's own: *Reset this arrow's gap*, right-clicked on an arrow (or
    on the break by an end) set by hand, and *Reset all arrow gaps* - a
    double-click on a handle does nothing of the kind, so that a careful
    setting is not lost by chance (the maintainer, 2026-10-16). Each change
    is one step, eased.
    It is selected with all, copied or cut alone or with the rest, and
    carried round or turned over with what is selected: turned over, it
    goes the other way and its arrows in and out join it mirrored.
  - **Atom map**, right-clicked on an arrow between two structures on the
    circle, maps the one before it onto the one after it, as on a reaction
    arrow (docs/ATOM-MAPPING.md, *On a catalytic cycle*).
  - **Number compounds**, where a structure is on it, numbers the
    structures on it as a scheme's are numbered (*Numbering a scheme's
    compounds*, below), from the top one on round the way the cycle goes,
    so that each arrow leads from a number to the next: of two as high at
    the top, to half a bond, the left one is first. A structure beside the
    circle, at an arrow coming in or going out, is not numbered with it,
    nor is a scheme that leads to the cycle or from it.
  - **Saved** in the .meno and in Meno's own copies, pasted and restyled
    as the rest of the drawing; in pictures - SVG, EMF, those copied - its
    arrows are reaction arrows, the curves as corners close along them.
    Nothing arranges what is on it: where it goes is where it is put.
- **Text** (the maintainer, 2026-10-08: reagents' labels): words on the
  page - a reaction's reagents and conditions, or anything else
  (`lib/chem/captions`, `Captions2D`, `CaptionTyping2D`).
  - A structure's own name (`Caption.name`, `utils/nameFollows`): *Add
    name*, under *Add text* in a structure's menu, puts the name Meno writes
    under it, as text that belongs to it, and it follows: a quarter of a
    second after the last change, with no press held and nothing being typed,
    the name is asked off the page's thread and its words go over to it, with
    no step of their own in the history. A structure with no name leaves it
    empty, its place kept; the menu says why. Typed over, or made free, it is
    plain words and follows no more; *Remove name* takes it off. Of
    a structure's two names, one put that is not the first stays of its
    kind as the structure is edited (`Caption.name.kind`), and is the
    first where the structure has none of that kind. R and S
    stand in it because the name was asked for: nothing is put on the
    drawing.
    - Lines: a name's room is the width its structure is drawn in, twelve
      times its letters' size or its longest piece, whichever is most, and a
      quarter more. In that room it is one line; longer, it goes on in as few
      lines as the room lets it have, no wider than so many lines need, so
      that they are of like length and no "acid" stands alone. This is worked
      out as the name is written and not again as the structure is only turned
      or moved. A line ends at a space the
      name has, after a hyphen it has, after a comma between locants, or
      between a closing and an opening bracket, and nowhere else: no hyphen is
      added, and a piece with none of these runs over the width whole
      (`lib/chem/names/italics` `nameLineStarts`). The recommendations give no
      rule for the end of a line; that a name has no space it does not need
      (P-16.2.5) is why one is never put in. An edge dragged gives the name a
      width of its own (`name.wide`), until *As wide as
      its words* takes it back.
    - Italics (P-16.6, `nameItalics`): descriptors of configuration, elements'
      symbols for locants, indicated and added hydrogen, the letters of a
      fusion, and *tert*, *sec*, *cis*, *trans*, *rac* and *rel*. A look given
      to all of the name stays as it changes; one given to some letters, and
      the look of a name that goes empty, do not.
    - What belongs to the structure and stands under its name - a compound's
      number, words of one's own - keeps its distance from the name's lower
      edge. A name is not the structure's text: *Add text* is offered beside
      it, and opens under it.
    - It goes out only as the name of the structure as it is: a picture, a
      copy for another program and a printed page leave out a name that is
      empty, or not yet that of the structure just changed (`namesSaid`).
  - Text that belongs to a structure - a compound's name or number under
    it (`Caption.of`, `utils/tiedCaptions`): a structure's menu (an atom's
    or a bond's, or a molecule in 3D's) has *Add text*, which opens new
    words a line's height under the structure, centred across it, the
    caret in them, as text is written anywhere; kept, they belong to it.
    A number typed so and nothing else - 4, 5a, S3, IV, a capital alone
    (`utils/numberLook`) - is set bold as it is kept, as *Number compounds*
    sets one, unless its letters were set by hand; made plain after, it
    stays plain. One of digits - 4, 5a, 12ab, 7' (`typedAsNumber`) - is its
    compound's number at once (`Caption.number`, `writtenAsNumber`), where
    the structure has none yet: *Number compounds* writes it anew with the
    others. A name - A, S3, IV - and a mass, an ordinal or a yield (5mg,
    2nd, 85%) are words. A number written over as a name stays its
    compound's number, never written anew; written over as anything else,
    it is words, and the next *Number compounds* puts a new one there.
    Where the structure has its text already, the menu offers nothing
    new: the text is edited by a double-click as any. It is words only -
    no mark, chip or tip, at the page's scale. It keeps its place against
    the structure's drawn box (its atoms and their labels; a molecule in
    3D's frames chip, where it has more than one frame, is part of it, so
    words under such a molecule stand under the chip, as far below it as
    under a drawing, and go down or up, eased, as the chip comes or goes;
    words at its other sides stay): the side of
    the box it stands outside of by the most - below, above, left or right;
    below as it is added - as far from that side, and as far along it from
    its middle; or, its middle inside the box, as far from the box's
    middle. Whatever changes the structure - a move, a turn, a turn over,
    an atom or bond drawn or deleted, a label, a clean-up - it is put again
    by that against the new box, at every frame of a turn by the handle,
    and also when only part of the structure is turned, or the text is
    selected and turned with it: after a quarter turn it is still under
    the structure, centred, as far below; a branch drawn downward takes it
    down; never onto the structure. Written anew, longer or shorter, it
    keeps its side and its gap to it as it is typed - the edge nearest the
    structure stays where it was; under or above it, its middle across
    too; inside the box, its middle. Its words stay upright, as all words
    do, and it eases with the structure as an undo or redo takes it back.
    Deleted with it, and brought back with it, it is as strong and as large
    as the structure in every frame, shrunk to its own middle (`utils/appear`
    `captionsLeft`, `broughtWith`) - as are the words over an arrow that
    goes so, from the lines and the place they are drawn in, and the "+" signs (`plusesLeft`) and words that belong to
    nothing that go in one step with structures, each with the nearest.
    What is put down in one step with structures - a reaction's
    arrows, "+" signs and words, pasted or brought back by an undo or a redo
    - comes into view with the nearest of them; put down by itself, it is
    there at once, and words fade in as words do.
    It is copied, cut, pasted and deleted with it - in a selection, on a
    slide, in a set - however far from it; dragged by itself it stays
    where it is put and still belongs to it (a long press takes it with its
    structure: *What a long press takes*), near an arrow or not: the next change of the
    structure reads its side from there. Its menu's *Free from its structure* makes it free text where
    it is, one undo step. The atom it is tied by deleted, it belongs to the
    nearest atom left of its structure; the whole structure deleted, it
    goes with it. Free text is never tied by being near a structure, and
    copies only by where it is (within half a bond) or as selected. Of a
    molecule in 3D it is on the page, not in a still picture made of the
    molecule. Nothing is said as it is added, moved or freed.
  - **A step put in** (`utils/stepPutIn`, `utils/stepGoing`, `lib/chem/schemeRoom`): *Add a
    reaction step* in a reaction arrow's menu puts a copy of its starting
    material past its point - of several, of the first along the arrow - and an
    arrow on from there, and all that lies further along the row goes on
    by just the room they take. The copy, no further from the row's line
    than what it is of, comes out from where that stands, everything going
    together on one clock, and is left selected, to be changed. One step
    to undo.
    - *The row* is a band along the arrow as tall as the taller of the
      drawn boxes of its two sides, its line always in it; *further along*
      is what has its middle in the band past the arrow's point:
      structures with their words and the brackets round them, arrows with
      the words over them, "+" signs, words, shapes, pictures, writing by
      hand, catalytic cycles, orbitals and molecules in 3D. It goes as one
      block, every distance in it kept, by the new compound's width along
      the row, the arrow's length, and the two gaps the arrow has to its
      sides (where one side is empty, the other's gap twice). What the
      arrow lies in - a frame round the scheme, a picture behind it - stays,
      as does what stands on another slide, and a document.
    - *Whatever row it lies in*, what the arrows ask for goes too, so that
      each has on its sides what it had (`goneWith`, the sides read by
      `lib/chem/arrowSides`): the compounds at each arrow that goes, the
      arrows from and to each compound that goes, one after another, and
      the whole of a catalytic cycle one of them is on - what stands past
      the second head of an arrow, a row that goes on down the page and
      back. With them go the structures written over those arrows, and the
      words, "+" signs, marks and frames by them and by nothing nearer
      (within a bond and a half, a "+" two and a half). A row that begins
      anew under another, going on from its last compound, stays: it is
      read as before.
    - What the new step starts from holds its place, and so does what
      stands past another head of the arrow. Where the arrows come round to
      it - two that part before the new step and whose compounds meet
      again past it - not all can go: compounds beside the new step stay,
      those past it go, an arrow goes with what it starts from, and the
      compounds one arrow now has on the row and off it are named once, in
      a notice, with what to do. So is a compound on another slide.
    - Everything else outside the band stays, but for what the row then
      runs into.
    - *What it runs into* (`utils/stepClear`, `lib/chem/schemeClear`):
      another scheme, or a compound, words or marks of no scheme, that the
      row comes to lie on gives way, up or down the page to the side of
      the row's line it is on - of a row that goes down the page, to a side -
      by the least that clears it and a bond. It goes whole: a scheme with
      all its rows, what is by it and a frame round it. What it then runs
      into goes on in turn, the same way. It is part of the step: eased with
      the rest, as a drag opens the row too, and one undo. A table, a
      picture, a PDF, a sheet of text, a card and another row of the same
      scheme stay, and are named once in the step's notice; so is what
      gave way and is past the edge of its slide or sheet.
      - It never comes to lie on what stays: it goes on past that, a bond
        clear of it; a conversation's frame, which nothing goes into by
        itself, is gone past too.
      - In a slide, a print frame or a column it leaves that only where
        nothing in it is free (`waysOut`). Where one would leave it by going
        straight across, what the row runs into goes to the nearest place
        there that is a bond clear of all there is and of the whole scheme,
        and nothing else moves; where that has no such place, it goes
        straight, and only what it would drive out takes one; and where
        there is none clear of the whole scheme, one beside a row of it.
      What the scheme
      lay over already stays, unsaid, as does what holds the arrow, a frame
      round some of the scheme, and what is on another slide. Where an arrow
      would be read otherwise after it, nothing gives way, and what is run
      into is named.
    - The arrow there was keeps its words, its map and its place. The new
      one has its kind, heads, line, look and colour, and no words, no map
      and no corners. Every side stands as far from its arrow as before,
      so the steps are read as they were, with the one more.
    - *Its numbers run on* (the maintainer, 2026-12-26; `utils/stepNumbers`):
      where every compound of the scheme has a number, or a name of its
      own (A, S3), they are numbered again from the scheme's first number,
      the new compound among them, as *Number compounds* does it
      (`numberedAnew`: families, a compound drawn twice, a name kept), and
      numbers in words tied to a compound follow: in the same undo, from
      the first frame on. A copy put in by the menu, to be changed, is a
      compound of its own there. Where one compound has none, or could be
      one arrow's or another's, all numbers stay as they are, the new
      compound with none, until *Number compounds* is asked for.
    - *A full row* (the maintainer, 2026-12-26; `utils/stepRows`,
      `lib/chem/schemeRows`). Where the row then passes the side edge of the
      slide, print frame or column it lies in (of several, the smallest),
      what does not fit goes on to the next row, each step whole and its
      arrow first, starting where the row starts. Every row keeps one arrow
      at least, which the next is read from (`lib/chem/arrowSides`
      `fromAbove`). A row that goes on from this one already takes it in
      before its own first arrow, and passes on in turn what it has no room
      for; else a row is opened under this one, as far from it as the rows
      of the frame are apart, a bond at least and six at the most, two
      where there is no other. Where it would lie so over what stays in its place
      (a table, a picture, a PDF, a sheet of text, a card, a conversation's
      frame), it is opened at the nearest height in the frame that is a bond
      clear of that, past it or nearer the row above; so is a row there that
      goes down or takes a step in. Only where the frame has no such place,
      or an arrow would be read otherwise from there, does it lie over it,
      said as above. The scheme's own rows below go down by as
      much as the rows over them grew; words, a sign or a mark by a compound
      that goes to another row go with that. All else that lies below stays
      where it is, and gives way only to what then runs into it, as above:
      a second scheme lower on the sheet does not move while there is room
      over it. Only where an arrow would be read otherwise for that does all
      below go down as far as the rows grew.
      - Only a row to the right by arrows of one head is broken. One with a
        branched arrow, an arrow out of the row or round, or a cycle runs on
        past the edge as it did, and so does one after which any arrow would
        be read otherwise than before (`readAsBefore`: rows farther apart
        than the first is long). That is said once, "The row now runs past
        the edge of the print frame.". A row that goes on from this one and
        may not be broken itself is not filled: one is opened over it.
      - A slide or a sheet whose height is full takes the row all the same,
        said once; a column is as high as what is in it.
      - Without a frame the row grows, as far as it goes.
    - The compound put in stands no nearer the arrow there than that is
      drawn out for its words (*An arrow is drawn as long as its words*),
      so words on one line stay on it.
    - *A structure carried over an arrow's line* (`utils/arrowDrop`) -
      dragged, or a copy of it dragged - lights the arrow, and the row
      eases open to show the room it takes; let go there, it is put in, on
      the row's line, with an arrow of its own. Over the tail half it comes
      before the arrow's words, and the arrow goes over to the far side of
      the room with them; over the other half, after them. Carried off the
      line - more than a bond to a side of it, or past an end - the row
      eases shut, all where it was. One structure alone does so, with its
      own words; one of the arrow's own compounds is moved as ever. The room
      is worked out once, on the page as it is when the arrow is come upon,
      and what is dragged is not held back for it: it is done a piece at a
      time (`utils/stepRows` `roomWorked`), a few milliseconds of it in a
      frame, the half of the arrow under the pointer first, so that the
      arrow is lit at once and the row begins to open some frames after;
      the other half follows as it opens. What is read of the page whatever
      the arrow is read as the pointer comes near one, and kept along the
      drag. Every frame is an edit of the drag's own step: Escape and one
      undo take back all.
    - A structure pasted with the pointer over an arrow's line is put in
      the same way, on the half it is over; and so is one typed - a SMILES,
      a template's name, or a name's structure, the row under its words
      (*Words typed in the field*) - after Space pressed twice with the
      pointer there (`quickAdd.over`), its field in the middle of the view
      as ever, or in Quick Add opened there. A group, a ring's size or an orbital
      typed is no compound of its own, and is drawn as ever.
    - *Undone and done again* it goes as it went: the arrows, words, "+"
      signs, shapes, writing, pictures and cycles are as far along as the
      structures in every frame, on their curve and by their one clock
      (`utils/thingWays`, `components/ThingWays2D`), and the step's own
      arrow comes out of the one it stands on from. Undone, that arrow goes
      with the copy: shrunk to its middle as the copy is to its own, as
      strong, and gone in the same frame - as every reaction arrow does that
      leaves the page in one step with a structure (`utils/appear`
      `arrowsLeft`, `components/ArrowsLeaving2D`). On that curve goes whatever of
      these an undo, a redo or an edit moves whole with no hand on it;
      dragged, moved by the arrow keys or changed otherwise than moved, it
      is where it is put, at once.
    - Of an arrow with several heads, the row is that of the head whose own
      line was pointed at: what lies past the others stays. The menu has no
      such row on the line they share, at an arrow with a corner (it is in
      no one row), at one that is no step of a scheme (no head, two heads,
      a dipole's), at one with nothing at its tail, or on a catalytic
      cycle.
  - **Numbering a scheme's compounds** (`utils/compoundNumbers`,
    `lib/chem/arrowSides`): a reaction arrow's menu has *Number
    compounds*, where the scheme it is in has compounds by its arrows.
    Pressed, it opens a field under it, eased in as *Magnification*'s row
    is: *Start at*, holding the number the scheme's numbers start at now
    and selected, so that a number typed takes its place. What a row of the
    menu opens is as high as what it holds, a line that comes into it later
    too, and is no box that scrolls, so that the field's taking the keys
    moves nothing (`MenuChoice` `ChoicesEasing`, for every such row; a menu
    taller than the page scrolls to it once it is open). Enter numbers
    the compounds from it; Escape closes the menu and nothing is
    numbered; pressed again, the field folds away. A whole number, 1 or
    more, is given with Enter as a size typed in a text box's menu is;
    anything else - 0, 2.5, 5a - outlines the field and Enter does
    nothing. It numbers the compounds of that scheme - the arrow and
    those joined to it, one after another, by a compound they share, one
    step's product the next one's reactant; with other arrows selected
    with it, the arrows selected - from that number on in reading order
    (1, 2, 3 from 1; 5, 6, 7 from 5): the steps by their arrows' middles,
    in rows top to bottom (a row half a bond high), each row left to
    right; each step's reactants before its products; on a
    side, in reading order. A step's compounds are read from where they
    lie, each time it is asked - nothing is kept on an arrow: on each
    side, what the arrow's atom map has there (`lib/chem/arrowSides`;
    docs/ATOM-MAPPING.md, *On a drawn scheme*), read beside the page's other
    arrows; a salt drawn as its ions is one compound with one number, its ions up
    to five bonds apart with no "+" between them. Reagents over or under an
    arrow are not numbered. A compound that could be one arrow's or
    another's has no number, and is named once the others have theirs.
    A compound drawn twice - the same structure, as *Remove duplicates* finds
    one - has one number under both, where it is first met; a drawing not
    read in full is a compound of its own. A two-headed arrow joining
    resonance forms, and a line with no head, number nothing. Each number
    is text that belongs to its structure, as above: bold, centred a
    line's height under its drawn box - under the structure's own text,
    where that stands below it; where a table is there, at the nearest
    place clear of it and of what else is drawn (of the table its structure
    stands in, clear of its lines and words) - and marked as the compound's number
    (`Caption.number`). Asked again - a step added, a compound drawn or
    moved - the numbers written before are written anew where they stand,
    set as their first letter was; text typed under a structure is left
    as it is. It is one undo step, and nothing where every number is
    right already. Numbers with letters are families
    (`lib/chem/compoundMentions` `familyNumbers`): those that share their
    digits, one at least with a letter or a prime - 5a and 5b; 4, 4a and
    4d - take one place, where the first of them is met, and keep their
    letters, so that a step put in before 5a and 5b makes them 6a and 6b. A
    compound that carries a name of its own - A, B, S3: typed under it, or
    written over its number (`ownNumber`) - keeps it, gets no number and takes
    no place, wherever it stands in the scheme; once the others are numbered a
    notice names them together ("A, B and C keep their own names and have no
    number."), on a cycle too, and a conversation is told the same. A number
    typed under a structure that nothing marked as its number - in an older
    file - is its number from then on.
    The numbers are not kept in step as the scheme
    changes: they are moved, deleted, copied, pasted and saved with their
    structures as any text that belongs to one; an arrow deleted alone
    leaves them; freed from its structure, a number is ordinary text, and
    the next *Number compounds* puts a new one under it. What a scheme
    starts at is read off its numbers each time, as its compounds are,
    and kept nowhere else (`numberedFrom`): the lowest among the
    numbers under its compounds, a letter aside - 5 after 5, 6, 7, and still 5 with a
    compound added before them as yet without one - and 1 where it has
    none; a cycle that has none, beside compounds of the page that have, is
    offered the first number after theirs. So it is kept as the numbers are, saved with them, and a
    scheme numbered from 5 is offered 5 when asked again; asked from 1,
    its numbers are written anew where they stand, 1, 2, 3.
  - **Numbers in words** (`utils/mentions`, `lib/chem/compoundMentions`):
    a compound's number anywhere in words - a title, a footnote, words
    over an arrow, a table's cell - can be tied to that compound. Its
    letters selected while the words are written, their right-click menu
    has *Number of compound 5a*; where several are read, joined by a
    hyphen, a comma, "and" or "to", *Numbers of compounds 4a and 4d*, the d
    of 4a-d tied as a letter alone. Letters that are a number no compound
    on the page has are offered *Compound number*, a row opening in place
    to the page's numbers, the one picked written there. On tied letters
    the row is *Not a compound number*. Nothing selected, it is of all the
    letters, as the menu's other items are. Tied is a property of letters
    (`WordsStyle.of`, the atom that names the compound as `Caption.of`
    does); they look as typed, and no mark says so.
    What belongs together is seen while one of it is chosen
    (`utils/numbersLit`, `NumbersLit2D`). A compound selected whole, or its
    number under it selected or under the pointer, lights its tied numbers
    in all words on the page. A tied number lights its compound: with the
    pointer on it, its own letters lit as well; with the caret in it or
    beside it, or it selected, as its words are written; with its words
    selected, each compound they name. A compound drawn twice - the same
    identity, the same number - is lit in both drawings, and either lights
    its numbers; another structure of the same number, in another scheme,
    is not. The light is a pointed-at structure's shade and text's light
    (docs/LOOK.md, *Highlights*), eased in and out; nothing of it stays, and
    none of it is in a file, a picture or a talk. Only the words it comes to
    or leaves are drawn again.
    A tied number reads as its compound's does, in the step that changes
    it (`mentionsSettled`): numbered again, or typed over, a name too. It
    keeps the look of the letters it replaces, and the letters round it
    are never touched. Words stay about their middle as they grow, a table
    keeps its top left corner. A number written anew is seen to change, the
    same under a structure as in words (`components/wordsAnew`), an
    undo of it too: as any words changed by no hand (docs/LOOK.md, *Motion*),
    a letter both have stays, the others fade out as the new ones fade in, and
    the words about them go to their new places. A number the chemist did not tie is never
    tied nor changed: a yield, an equivalent, a temperature, a locant, a
    solvent's name, an entry's number. The compound's number deleted, the
    letters stay, and follow the next one; the compound deleted, they are
    plain words in that step - said in the scheme's mark, below - unless it is drawn a second time with the
    same number: then they are that drawing's. Undo ties them again. A
    letter written into a tied number, or taken from it, lets it go. Copied
    with their compound, words name the copy. Copied or cut without it and
    pasted on the same page, they are tied to it still, and read as its
    number does now (`Drawn.numbersLeft`, `tiedAgain`: the copy says which
    page it is of, `EditorState.pageKey`); its number gone, or on another
    page or in another workspace, they are plain words, and nothing is
    said. No tie goes from one page to another.
  - **Numbers in words read as compounds'** (`lib/chem/numbersRead`,
    `utils/numbersFound`): numbers in words that could name a compound of a
    scheme are found on the page, offered, and never changed by themselves.
    Under *Start at*, once *Number compounds* is pressed, a line says how
    many there are that are not tied - "6 numbers in words read as these" -
    with *Tie them*, one step, after which they read as their compounds'
    numbers do. While the pointer is on the line they are lit on the page,
    each with its compound; nothing else on the page says that a number only
    reads as one.
    A number is found where it is one in use in that scheme (digits, a letter
    or two or none), or one's digits with a letter no compound has - 4a, 4b
    in a table, where 4 is drawn: the letter stays as typed. In doubt it is
    not, and can be tied by hand. Never found: an amount or a count (3 h, 3
    equiv, 3 steps, 2 or 3 h), what something else is numbered (Table 3,
    entry 3, ref. 3, Tables 1, 2 and 3), a locant, a formula, a range of
    an amount or a ratio (3-bromo, C3, 3-5 h, 3:1, 2,3-), a list's own number (1. ...), a
    number raised or lowered, a letter that is a unit too (3h, 5g) where no
    other of its family is in the same words, a name (A), and the same in
    Japanese, where only a particle or a stop may follow the number. In a
    table a bare number is one only in a column headed as compounds are
    (*Compound*, *Product*, *Substrate*, *Ligand*, *Catalyst*; not
    *Catalyst (mol%)*, whose numbers are amounts). A column that numbers
    rows holds none at all, be it a table's or words of several lines beside
    others (`numbersRows`): one headed *Entry*, *Run*, *No.*, *#*,
    *Example*, *Exp.*, *Trial*, *Case*, *Step* or the like, in any case, with
    or without a point; and, of words, one whose lines are bare numbers from
    1 up, one by one, with no head or with one that is no compound's word. A
    number that two different compounds on the page have names neither.
    Numbers read together are found too (`numberRuns`): 3a-c, 3a-3c, 3a,b,
    3a, b and c, a hyphen, a dash or 〜 between; bare ones, compounds 1-4, only
    after a word for compounds or in a column headed so, since 1-4 alone may
    be anything. Each end is a compound of the scheme, those between need not
    be drawn; one that is not, and nothing of it is read. Both ends are tied,
    in one step, and the words stay together from then on, tied in that way
    or by hand: numbered again, 4a-d is 5a-d. Where the ends would no longer
    say the same - 3c is 7 by now, or comes before 3a, or 1-4 would take in a
    compound put between (`runHolds`), or one of them is deleted - none of it
    is written: it stays as it is, keeps what it read as, and the scheme's mark
    says it whole ("2 numbers in words were left as they were: 3a-c"). It is
    offered again once its ends belong together again. Copied without one of
    its compounds to another page, it is plain words.
    From a PDF: a structure put down from one brings the number the PDF has
    it by as its own (`paperNumbered`; docs/PDF.md, *Structures picked from a
    PDF*), and keeps it whatever it is numbered here (`Caption.paper`). Words
    taken from a PDF (`Caption.from`) are read by that PDF's numbers alone,
    and only for compounds put down from the same PDF: "12a" there is the
    compound the PDF calls 12a, though it is 3a here, and reads 3a once tied.
    Typed words, and words from another PDF, are never read by them.
    A conversation is told of the numbers that read as a scheme's compounds'
    when it numbers one, and may propose to tie them (docs/CONVERSATIONS.md,
    `number`): by the same call as *Tie them*, the chemist's to keep or discard.
    Numbered again with some not tied, those keep what they read as
    (`WordsStyle.maybe`, the atom; saved, copied and renumbered as a tie is),
    since their letters may be another compound's number by now: tied later,
    they read rightly. While they differ from their compound's number, and
    where a tied number's compound was deleted ("lost"), the scheme has one
    small mark at its top right (`SchemeNotes2D`; docs/WORKSPACE.md, *A
    thing's notice*), its words in the tip: "3 numbers in words were left as
    they were: 3, 4, 4a", "1 number in words has lost its compound: 3".
    Right-clicked, it gives the arrow's menu, whose line has *These are
    words* beside *Tie them*: said so, or let go by *Not a compound number*,
    letters are not read again (`"words"`). A lost number is said at the
    scheme nearest its words, until it is written over. A file saved before
    opens with nothing tied and nothing marked. Whatever numbers a scheme
    goes through one function (`numberedAnew`).
  - Written in place, from Quick Add; written anew once selected, as any
    thing on the page is changed (the maintainer, 2026-12-16;
    `utils/wordsPress`): a click on them selects them alone, at once, with
    the selection's shade, and changes nothing; a click on them selected
    alone - the whole selection as the button went down - writes them anew,
    the caret where it was pressed; so does a double-click, its first click
    having selected them; Enter with them selected alone writes them anew
    too, the caret at their end, as their menu's *Edit text* does. A click
    on them selected with more selects them alone and writes nothing, so
    that they are written only after they alone were selected. (From
    2026-10-10 until then a first click wrote them, and a drag on them
    selected letters.) As they are written, a click among them puts the
    caret, two select a word, three a line, a drag selects letters from
    where it pressed - the click that opened them counted among those.
    Typed over whole, or deleted whole and typed anew, they are set as all
    their letters were - a bold number stays bold - and plain where the
    letters differed (`utils/wordsEditor` `setAs`).
    Enter keeps them, Shift+Enter starts another line, Escape lets them go,
    a press elsewhere keeps them; written away, they are gone. As they are
    written, undo is their own; kept, one undo step; opened and kept
    unchanged, none. Written past the canvas's edge, the view eases along
    with the caret, and back when they are let go of, as for a label
    (*Labels typed in place*, above). Over words selected alone - where a click writes them
    - the pointer is the system's text pointer; over the others, the page's.
  - New words by an arrow stand where they will be kept - over it or under
    it, clear of its line, beyond the words it has - from the first: the
    caret, before any is typed; and while an input method composes them.
    Nothing moves at Enter. The same by an arrow that slants, stands
    upright or turns, by one with several heads, and for words written
    anew. (Until 2026-12-27 new ones stood on the line itself, where they
    were asked for, until they were kept or went into two lines.) As they
    go into other lines there - a line started, words too long for the
    arrow, below - each word goes over from where it is drawn, eased, and
    the caret and the light round them with them
    (`components/wordsOnWay`); written on within their lines, they are
    there at once. No word goes through the arrow's line: one that comes to
    stand on its other side fades where it was as it comes there.
  - Written where they stand, drawn by Meno as they will be kept - set as
    below, broken into lines as wide as they are made - lit round while
    they are written, with the caret, what is selected and what an input
    method composes drawn over them (docs/PDF.md, step 5). A click among
    them puts the caret, two select a word, three a line, a drag selects
    on; an editor's keys move and select as in the column of texts.
  - **Written as they are meant** as they are typed (the maintainer,
    2026-10-11: conditions; `lib/text/smartWords.ts`), as journals print
    them. Only what is typed: what is pasted is left as it is.
    1. **°C.** "dc", in either case, straight after a number or a range -
       with a space or without - once what follows it is no letter or
       digit: 60dc and 60 dc are 60 °C, -78dc is −78 °C. Always one space
       between the number and °C. DCC, DCM, DCE and dCTP have no number
       before them and stay.
    2. **Minus.** A hyphen at a word's start - the words' start, after a
       space, an opening bracket or a comma - is a minus sign (U+2212) as
       soon as a digit is typed after it: -78 is −78, (-20 °C) (−20 °C),
       LDA,-78 LDA,−78 (and its comma then spaced, 5). Hyphens within
       words stay: 2-propanol, N-methyl, t-BuOK, 18-crown-6, 3-pentanone;
       so does a range's, between two numbers (3).
    3. **Ranges.** A number, one hyphen and a number, a word of its own,
       have an en dash (U+2013) once the word has ended - a space or a
       bracket after it, or the words kept; a stop or a comma only once
       what follows shows it was no decimal point (1-2.5 may yet come), by
       design: 1-2 h is
       1–2 h, 0-25dc 0–25 °C, compounds 3-5 3–5. Not before, as 7647-0 may
       yet be a CAS number. Numbers joined by more hyphens are no range -
       a CAS number (7647-01-0), a date (2026-10-10) - and stay; so does a
       hyphen with a letter beside it (4-Å MS, Pd-118, 1,2-dichloroethane).
    4. **Bullets.** A hyphen or a star alone at a line's start - after
       the tabs that take it a level in - is a bullet (•) as soon as a
       space is typed after it: "- " is "• ", a list's item (below).
    5. **Commas.** A comma typed straight before a word gets one space
       after it once that word has ended (the maintainer, 2026-10-17):
       Pd(OAc)2,PPh3 is Pd(OAc)2, PPh3, rt,12 h rt, 12 h, and a
       temperature after it is written as ever (DMF,80dc is DMF, 80 °C) -
       a negative one too (LDA,-78dc is LDA, −78 °C).
       Not where the comma is part of a name, joining two locants - digits
       maybe with a letter, or a capital letter alone, either maybe
       primed: 1,2-DCE, 2,6-lutidine, 2,2,6,6-tetramethyl-, 1',2', 4a,8a,
       N,N-DMF, N,O-bis(...), (R,R)-, (E,Z), (1R,2S)- - nor between two
       numbers, 1,000, which stays as typed. A space already there is
       never doubled.

    Each is a step of its own: one undo gives back the words as typed, and
    that part is then left as typed until it is written again. Settings ›
    General, *Write words on the page as they are meant*, turned off keeps
    every word exactly as typed. Atoms' labels have rules of their own
    (above), and the column's texts are never changed.
  - Drawn whole: a text's letters are drawn a frame or two after they
    are given, and the old ones showed meanwhile - a letter deleted
    stayed on the page for a moment, the caret already before it (the
    maintainer, 2026-10-10). Each change is now set out of sight and shown
    once every letter of it is drawn, the caret and what is selected with
    it; the words being written take the place of their own only once they
    are drawn, and give it back, kept or let go, only once those are
    (`Labels2D` `WholeTexts2D`). Changes coming faster than they are set -
    a long text made wider by its edge, broken into lines again at each
    move - the one being set is shown as soon as it is, then the latest:
    the words keep up with the box, a few frames behind, where each change
    given up for the next one left them standing still until the pointer
    did (`textSets`). And none is shown before it is drawn whole: a batch
    of letters was packed only as it was first shown, after that
    frame, and words shown in place of others were a blank for two or
    three frames (`textBatch`, the maintainer's rule against jumps). And
    the first letter a page's typeface has not, a degree sign or a Japanese
    one, has IBM Plex Sans JP read for it and the page laid out anew: what is
    on the page is set again each in its place, drawn as it was until then,
    never let go of first (`Labels2D`).
  - Set as a label is set, word by word: a formula's counts low (K₂CO₃,
    Pd₂(dba)₃, Pd(PPh₃)₄), each of them, those within a group's name that
    is a formula itself with them (C₆H₅, C₆F₅, C₅Me₅: `apartAtCounts` in
    lib/chem/abbreviations, a label's and a word's one rule) or that a
    ligand's name holds (Me₄tBuXPhos, SPhos-SO₃Na, dF(CF₃)ppy; T3P, a name
    that is no formula, as typed), a prefix's t- in italics at a word's start
    (*t*-BuOK, not the o of co-solvent), a sign at a formula's end its
    charge (NH₄⁺); what has no letter in it - 60 °C, 12 h, (1:1), + - as
    typed.
  - A prefix's letter can be read as an element's: Os-Bu, Ni-Pr₂, Pt-Bu₃.
    Such a word is set as Meno reads it (`captionUnits`): O, N, P and B
    with *s*-Bu, *i*-Pr, *p*-Tol, *t*-Bu, in Pd(Pt-Bu₃)₂ and KOs-Bu too.
    Tin and silicon stand for themselves, Sn-Bu₃ and Si-Pr₃ upright:
    S-*n*-Bu and S-*i*-Pr have a hyphen of their own. A platinum or a
    nickel meant so is written Pt–Bu, with an en dash, or PtBu₂. A word
    Meno does not read whole ([HPt-Bu₃]BF₄) is set by its letters, upright.
  - A word is a formula only where it reads as one (`lib/chem/captions`
    `formulaUnits`):
    - each of its parts that has a count after it, or begins with a
      capital, is an element's symbol (D too), R or X, or a group, ligand
      or reagent Meno knows - the chemist's own abbreviations with them;
      what a bracket holds is read the same way; nothing stands between
      them but brackets, a dot (CuSO₄·5H₂O), a hyphen, a bond or a prime;
      and a deuterated solvent's d and count after a hyphen is a count
      (DMSO-d₆, its d upright). A group's name that is a formula itself -
      C₆H₅, C₆F₅, C₅Me₅ - is set as one, alone or in a word (C₆H₅OH).
    - L, M and Ln are a ligand, a metal and a lanthanide (L₂Pd, ML₂,
      M(CO)₆, Ln(OTf)₃) where one of them is counted or holds a bracket,
      beside a metal or with no other capital in the word; else they are
      letters of a name (B3LYP, PM6, IL6).
    - A name keeps its digits as typed: AB1_CD002, TS1, Fig2, Run12, XPhos
      Pd G3. So does an element's symbol and a number alone - P450, H1,
      C18, S1, B12, C2 - but for an element's own molecules (H₂, D₂, N₂,
      O₂, O₃, F₂, Cl₂, Br₂, I₂, S₈, P₄, C₆₀, C₇₀, X₂); and a short list of
      names of mechanisms written as formulae are (`AS_TYPED_WORDS`: SN1,
      SN2, SN2', SNi, SRN1, E1, E2, E1cB), within brackets, before a
      stop or a comma and before a hyphen too - (SN2), SN2., SN2-type, the
      words after the hyphen set as any; and pH with a number (pH7,
      pH7.4).
    - A sign at a word's end is a charge only on a formula or an element's
      symbol (H⁺, Cl⁻, NH₄⁺, M⁺), and the electron (e⁻, 2e⁻); else it is
      a hyphen as typed (ortho-, tert-, TS1-). Its number goes up with it:
      a metal's one digit, M's and Ln's too (Fe³⁺, Cu²⁺, M²⁺, Ln³⁺), a
      closing square bracket's ([Fe(CN)₆]⁴⁻; without a sign, [Rh(cod)Cl]₂
      keeps its count), and the last of two digits or more where it is 2
      to 9, a charge never being written 0 or 1 (SO₄²⁻, Cr₂O₇²⁻, Hg₂²⁺;
      C₆₀⁻); one digit on a formula of several parts or a nonmetal stays
      its count (PF₆⁻, MnO₄⁻, N₃⁻). A charge behind a space, in
      parentheses, or of several signs is raised so too, but only behind
      what has that charge - an element's own ion, M or Ln, a square
      bracket, a formula read as that ion, a metal with ligands not stated
      (SO₄ ²⁻, Fe(³⁺), PdL₂ ²⁺) - and stays on its formula's line; C++ and
      a step's 2+ are words.
    - A SMILES is no formula: a word that reads as one by Meno's own reader,
      two atoms or more, is set as it is typed, its numbers a ring's and no
      counts (`lib/chem/smilesWords`, the one place that tells it, for words,
      a table's cells, a compound's words and their copy; its slashes are
      its own, and part no words) - CN1C=NC2=C1C(=O)N(C(=O)N2C)C, C1CC1,
      [NH4+].[Cl-]. The reader itself refuses what reads like a formula
      (C6H12O6, C6F6, CF2=CF2, C6F5C6F5). A word that is both is the formula
      where chemists write it so: every number in it, from 2 up, on an
      oxygen (O₂NNO₂, O₂CCO₂), or in brackets that hold neither a charge nor
      a hand ([13CH₃]I); and [NH₄+] alone, one atom. A count of one is never
      written, so that a ring's 1 is always a SMILES's: a word of five atoms
      or more that does not read - a ring or a branch left open, a bond too
      many - is one yet where it is written with a SMILES's atoms and marks
      alone, such a 1 among them, and most of its atoms bear no number
      (C1CCCCC; not C1-C2-C3-C4-C5, nor C10F21I). An atom's own label
      is a group's, and read by its rules (above).
    - The rule cannot tell some: a locant written as a formula is (C7-H,
      C2-C3, N1-H, 6-H2), set as a formula; a cluster's charge after its
      count (Au25-, set Au₂⁵⁻); names of cells and proteins written as
      formulae are (CD4, PC3), set so; O2- and S2-, set as superoxide and
      disulfide (O₂⁻, S₂⁻) - an oxide's or a sulfide's charge is set by
      selecting the 2, as the words are written, and *Superscript*. *Superscript* and
      *Subscript* raise and lower letters, but nothing yet sets a count
      back on the line.

    Line under line, each centred, in the labels' typeface and size.
  - Put down near an arrow - within its length as it is seen, drawn out for
    the words it has (below), and two and a half ems of
    it - they go over it or under it, on the side they were put, centred on
    its middle and half an em clear of it, beyond any words already there;
    and go where the arrow goes as it is drawn out, until they are dragged
    off it. Put down elsewhere, they stay where they are put.
  - An arrow and its words move apart, each on its own (the maintainer,
    2026-11-09): the arrow dragged by itself goes alone, its words staying
    as they stand. They are let go of it as it moves, in the
    lines they lie in, and are over it again where it is put within their
    reach - along it, within its length, and across it, within two and a
    half ems - else they are words of their own. Words dragged go alone, as
    before. Both go when both are selected and either is dragged
    (`Arrows2D`, `components/drawnArrows` `wordsKeptBy`). As it goes alone
    it lines up with all else on the page, selected or not - a structure
    selected, and its own words, too (docs/PRESENTING.md, *Guides*).
  - An arrow and its words are two things (the maintainer, 2026-12-10):
    a selection that holds the arrow and not them - a click on it, or it
    with other things - moves, turns, copies, cuts and deletes the arrow
    alone, the words standing where they stood: over it again where it is
    put within their reach, as above, and words of their own where it is
    deleted or cut. They go with it only where they are selected
    themselves (*Arrows and "+" signs are selected for themselves too*,
    above).
  - An arrow is drawn as long as its words (the maintainer, 2026-12-26):
    the longest line over it or under it and three quarters of an em more at
    either end (`lib/chem/captions` `ARROW_PAST_WORDS`) - an em here, and
    below, is the size the words are set at, their own or the labels', so
    that the arrow of words made smaller or larger, as a change of the
    drawing style makes them, is as long for them as before -, about its middle,
    and nothing beside it moves. It goes as far as its ends keep a bond's
    length from what stands beside it - the least gap *Line up* leaves
    (`lib/chem/schemeRoom` `LEAST_GAP`) - and no nearer to anything it was
    already nearer to as it was made; so it never runs across a compound.
    With nothing beside it, up to twelve ems (`utils/arrowWords`
    `ARROW_MOST`): conditions of the usual length on one line, "DMP (1.2
    equiv), NaHCO3,", half a printed column. An arrow made longer is as long
    as it was made.
    - *Drawn, not written.* What is kept is the length it was made; the
      other is worked out from the page each time, in one place
      (`utils/arrowWords` `pageAsLaid`), for the canvas, its ends, its
      press, its box, the guides, a step's box, a picture, a copy, a
      conversation (CONVERSATIONS.md, `read`) and the figure script
      (`scripts/figure/draw`). It eases as words are written or taken
      off, or a neighbour is moved. Dragged away from its words, or they
      from it, it stays as long as it is drawn, and that is then the length
      it is made (*An arrow and the words over it are two things*).
      What stands at its ends - a reaction's sides, its file, its atom map -
      is the same by either length, as it goes across nothing; and so is
      where a step put in goes, as it goes out evenly. An end dragged starts
      from where it is seen, and goes no nearer the other than the words
      draw it out to.
    - *Which arrow.* An equilibrium as any; one with several heads, along
      its shaft (*Several heads*); an upright one, by how high the words
      beside it are. Of two that would meet, the one made first goes first.
      One that turns is drawn as it was made, whatever its words: a stretch
      of it drawn out would take its corners from where they were put.
  - Words too long for their arrow even so go into lines (the maintainer,
    2026-12-24), no wider than the arrow is drawn, half an em clear of what
    stands at their own height, even about their middle, and never held to
    less than the arrow's length as it was made (`utils/arrowWords`
    `wordsAsLaid`).
    - *Over it and under it.* The words nearest over an arrow with none
      under it have the later half of their lines under it, as far from it
      as the first half over it; of an odd number the one more is over it.
      Where the arrow has other words under it - a yield - each stays on its
      own side, and so do words put under it. They stay over it, too, where
      they would lie on something under it, or right against its own branch,
      and over it would not. The words beyond them on their side stand as
      much further out as they reach.
    - *Going into other lines*, or back into one, as something comes to
      stand beside them or goes: each word goes over from where it is
      drawn, eased, and none through the arrow's line, as it was drawn or
      as it is now. One that comes to stand on its other side fades where
      it was as it comes where it is to be, all there in every frame
      (`components/wordsOnWay` `wayFrom`), as while they are written.
    - *Steps.* Words that name them - "1) ...; 2) ...", "a) b)", "i) ii)",
      "(1) (2)", "a. b." - go on before a step first: "1) KMnO4, NaOH, H2O,
      reflux;" and under it "2) aq. HCl". Only a step wider than the room by
      itself is broken within, at a comma, and then has its lines to
      itself. A sign and what follows it stay together. A step is one whose
      sign goes on from the one before it (1, 2; a, b; i, ii), or begins
      the line or follows a comma or a semicolon.
    - *Where a line ends* (`lib/chem/arrowWordLines`): after a comma, or at
      a space; as few lines as there can be, then as few ended at a space
      with no comma as there can be, each as full as it can be from the
      first. The last word of a step, or of the words, is not left alone on
      its line where the word before it can come over to it and the wider of
      the two lines is the narrower for it: "1) KMnO4, NaOH," and "H2O,
      reflux;", not "reflux;" alone - the arrow then no longer than those.
      By itself under the arrow, one word may stand. Never within a formula or a name (1,4-dioxane), between a
      number and what it counts (0 °C, 1.2 equiv, 10 mol %, 2 h), in a range
      (0 to 25 °C) or between a step's number and its step, and within a
      bracket only where the bracket is wider than the room. A word wider
      than the room has a line of its own and stands out evenly on both
      sides. A line the person typed stays a line.
    - *What stands beside them:* structures, as large as they are shown,
      with their labels; "+" signs, other arrows and their words, words of
      their own, shapes, pictures, PDFs, sheets of text and catalytic
      cycles; a molecule in 3D as far as it reaches however it is turned.
    - *Laid, not written.* The words are one text, and keep what was typed:
      copied, saved, read as a reaction's conditions or by a conversation,
      they have no line but the typed ones. The arrow made longer, a
      neighbour gone or come nearer, they set themselves again, each word
      going over from where it is, with no undo step of its own. They are
      written as they lie, the caret going on from the lines over the arrow
      to those under it; a press on either part is theirs, and one on the
      arrow's line between them the arrow's. Selected, each half is shaded
      by itself, short of the arrow. The arrow's other words make
      room as they are written. A copy's pictures, an exported file and a
      picture of a part of the page have the lines the page has.
    - *Whose.* Words by an arrow nearer level than upright; by an upright
      one they are as they were typed. An equilibrium's
      go by its middle. Words made a width by hand keep it, all on the side
      they were put; a catalytic cycle sets its own.
    - *By an arrow with corners* (`utils/arrowArms` `laidByArms`): the
      arrow is drawn as it was made, never drawn out for them, and its line
      never runs through them. They stand beside the arm - the straight
      stretch - whose middle they are over, whichever way it runs, all of
      them on the side they were put, half an em clear of it: on one line,
      as long as the arm or past its ends where nothing stands, up to
      twelve ems - beside an arm nearer upright than level, as they were
      typed -, and else in as few lines as there is room for between its
      other arms and what stands near, moved along the arm within its
      middle third where that takes fewer. Pulled in shorter than their
      narrowest lines, the arm keeps them over it in those lines, going on
      past the arrow's own point or tail. Where they have no room there,
      they go by the next longest arm that has it, on the same side of the
      line before the other. An arm bent once more leaves them where they
      are while the line is clear of them by a quarter of an em; then they
      go by the longer of the two arms. They go over to another arm, or
      into other lines, eased, and with their arm by the frame; let go,
      they stand as they stood in the hand. Words a selection moved off the
      middle of every arm stay there while the line is clear of them.
    - While they stand on its middle part (the maintainer, 2026-12-02), the
      middle third of its length: words whose middle stands within a sixth
      of that either way of the arrow's middle (`lib/chem/captions`
      `MIDDLE_SHARE`, `onArrowMiddle`). Moved along it - with a selection
      that does not hold the arrow, or by the arrow moved alone along under
      them - they stay its words, in the lines they lay in; brought back
      where they were, they are laid by it again.
    - A page saved while words drew their arrow out opens with the arrow as
      long as it lay (docs/FILE-IO.md, *Files saved by earlier builds*).
  - Lit from behind under the pointer. Dragged, they move at once (the
    maintainer, 2026-12-16): not selected, or the whole selection, they go
    alone, the selection left as it is, lined up with all else on the page
    - what is selected too - as an arrow or a "+" dragged by itself
    (docs/PRESENTING.md, *Guides*), and put down near an arrow go over it
    or under it, as above; selected with more - or among a structure
    selected, as its number is - the whole selection goes; each one undo
    step. Held still a moment (a long press,
    as on a structure), they are taken hold of - lit from the pointer out -
    and selected, as one thing, with the selection's shade; a drag on from
    there moves them, or the whole selection where they are selected with
    more, as one undo step. Ctrl (⌘) and a click adds them to the selection
    or takes them out; Select all takes them. Selected, they are deleted,
    cut and copied with the rest of the selection, pasted selected; words
    alone go on the clipboard as Meno's own record. Deleted by Delete or
    Backspace under the pointer or from their menu, too. The long press
    takes free words alone; words over an arrow it takes with that arrow
    and all its words, a compound number with its structure (*What a long
    press takes*).
  - Made wider or narrower by their edges, shown as they are lit (the
    maintainer, 2026-10-09): dragged sideways, with Meno's own pointer for
    it - kept through the drag, over the words too - the other edge staying where it is, their words are broken at
    their spaces into lines no wider than they are made - as many words on
    each as fit, each line still centred, a number or a range never parted
    from the unit after it (60 °C, 12 h, 2 equiv, 0–25 °C) but where the two
    are wider than the words are made; a word wider than that broken at
    their edge - after a hyphen, a comma or a closing bracket, or before an
    opening one, where one fits, as a chemical name is broken (the
    maintainer, 2026-10-13). No line begins with a comma, a stop, a colon or
    a closing bracket, in a caption, in a table's cell or at an arrow: it
    stays with the letter before it, as in "(5 mol%),". A formula is broken only where nothing else
    fits, a comma or a slash beside it first: at a bracket or between its
    groups, the outermost first (Pd | (OAc)2, K2 | CO3, BF3· | OEt2), in a
    group only where that alone does not fit. Each part is set as it is in
    the word whole, its counts low; a count, or a charge, is never parted
    from what it counts, and goes past the edge with it where the two are
    wider than that. A drag is one undo step. Written anew, they are
    written at that width. *As wide as its words*, in their menu, is a line
    for each line typed again. The width is saved, copied and drawn with them.
  - Their spaces are set as typed (2026-10-19): a run of them between
    words as wide as it is, not run into one; and in lines that lie to the
    left, or are spread, those before a line's first letter, which begins as
    far in as it was typed - "    CHI3" under "e. CrCl2" - and goes on at the
    edge where it is broken. The rest at a line's ends - after its last
    letter, where a line is broken, and before the first letter of a line
    that is centred or lies to the right -
    hang off its words, the caret a space on for each, so that the words
    stay where they are, centred on their letters. Kept, they are kept
    without those that hang, nor blank lines before or after (`keptWords`):
    what is kept is what was drawn, and nothing moves.
  - Their lines lie as their menu's *Align* row says (the maintainer, 2026-10-09): *Left*,
    *Centre* (as they come), *Right*, or *Justify* -
    spread to both edges, but for the last line of each line typed, which
    lies to the left - the one chosen said on the row. In the width they were made,
    or the widest line's. Saved, copied and drawn so.
  - **Text boxes** (the maintainer, 2026-10-11: words for a research talk,
    in place of a slide program's): words on the page with a size of
    their own, letters marked, and lists.
    - *A size of their own*, in points as the drawing's labels are, in
      their menu itself, under its icons, with their line spacing and
      typeface (the maintainer's ruling: no card to open first): one row,
      *Size*, saying the size they have, which eases open to *8*,
      *10*, *12*, *14*, *18* and *24* pt - points alone, no names by purpose -
      the size they are set at in the accent colour, and any other typed in
      the *Other* field under them, 4 to 288 points, given with Enter; the
      row shuts on a size picked and the menu stays open while sizes are
      tried (`WordsFont`). While they are
      written, Ctrl/Cmd+Shift+> and < take them a size up or down (6, 7,
      8 ... 28, 32, 36, 44 ... 96). One undo step; saved, copied and drawn
      so in pictures (SVG, EMF and PNG). Without one, they are the labels'
      size, as the drawing style says. The page's drawing style changed,
      words go by the ratio of the bonds, a size of their own or none, so
      that they are as long for their arrow as before (docs/WORKSPACE.md,
      *Drawing style*); such a size may be under 4 points.
    - *Line spacing of their own* (the maintainer, 2026-10-27), in the same
      menu, on its row, *Line spacing*: *1* (single, as words have had: 1.25 ems baseline to
      baseline), *1.15*, *1.5* and *2*, the one they have in the accent
      colour, or any other typed under them, 0.5 to 4 times single, given with Enter. Their lines
      move apart or together eased, and so on an undo; a box given a
      width keeps its top. One undo step; saved, copied and drawn so in
      pictures.
    - *A typeface of their own* (the maintainer, 2026-10-27), in the same
      menu, on its row, *Typeface*: the drawing's first, then those that
      come with Meno and stand for a journal's, each shown in itself, and a
      field, *Find a typeface*, listing those on this computer whose names
      hold what is typed (forty at most; Enter takes the first). One that
      cannot be had on this computer is said under the row. It is theirs over the drawing
      style's: the style changed, they keep it. The drawing's typeface,
      first in the list, picked again, they follow the style once more.
      Given once its letters are read, so that they are not drawn in
      another first; the words in the typeface they had fade out as those
      in the new one fade in. One undo step; saved, copied, and written so
      in pictures (SVG by its name - and, for IBM Plex Sans, with the
      letters it uses; PNG by its name; EMF with its own font records), laid out by the typeface's own widths. One that cannot be
      had on a computer is drawn there in IBM Plex Sans, as a style's is.
      Picked here, every letter of them is in it, those given one of their
      own (below) too.
    - *Some of their letters in a typeface of their own* (the maintainer,
      2026-12-11): while they are written, the right-click menu's
      *Typeface*, under *Subscript* (*Letters marked*, below), is one row
      saying the one what is selected is in (*Mixed* where it is in more
      than one) and, pressed, eases open under it to the typefaces to pick
      from - the drawing's, the words' own, those that come with Meno or
      that most computers have, then every one on this computer in a list
      that scrolls (only those in view of it laid out, however many there
      are: `SystemTypefaces`), each shown in itself, the one they are in in
      the accent colour. Picked, what is selected is set in it, the row
      easing shut saying it and the menu staying open; nothing selected,
      all their letters are; none yet, what is typed first. Given once its letters are read, as above. One undo
      step, and a letter typed after one is set as it is. A letter in the
      words' own typeface has none of its own. Kept with all their letters
      in one typeface of their own, that one is the words' own, as if
      picked for them all. The typeface is kept as a mark of the letters,
      as bold is (below): saved, copied, and written so in pictures - SVG
      naming it on those letters alone, EMF in a font record of its own -
      laid out by its own widths. One that cannot be had on a computer is
      drawn there in IBM Plex Sans.
    - *Letters marked*: bold, italic, a colour, raised or lowered (kcal
      mol⁻¹, ΔG‡, r²SCAN). While they are written, Ctrl/Cmd+B and +I set
      what is selected bold or in italics, Ctrl/Cmd with + raises it and
      Ctrl/Cmd with = lowers it - the keys that give + and =, wherever a
      keyboard has them: Shift and = for + on most, Shift and ; for + and
      Shift and - for = on a Japanese keyboard; the menu names them Ctrl++
      and Ctrl+= (⌘+ and ⌘=) - or, nothing selected, what is typed next
      - and set it back where all of it is already so; a letter typed is
      set as the one before it. A right-click among them while they are
      written gives *Bold*, *Italic*, *Superscript* and *Subscript* under
      Cut, Copy, Paste and Select All, with their keys, each ticked where
      all the letters it sets are so: they set the letters selected alone,
      as the keys do - or, nothing selected, all the letters, as the menu
      of words not being written does (with no letters yet, what is typed
      next); each is a step of the words' own undo, and what is selected
      stays selected. From their menu, *Bold* and *Italic*
      (ticked where all their letters are), *Superscript* and *Subscript*
      do so to all their letters, as does the colour card's *Colour* row,
      from the palette (Settings, *General*), where they are right-clicked
      or among a selection. The words stay plain text: the marks are kept
      beside them as ranges of their letters, so that copying, smart words
      and finding words are as they were. A formula's counts are low and
      its prefixes in italics where nothing is marked; letters marked
      *Superscript* or *Subscript* are raised or lowered as marked, a
      count too. Bold and italic letters are the typeface's own, on the
      canvas as in pictures (docs/ARCHITECTURE.md, *Bold and italic*);
      where it has none, the canvas thickens its upright letters by an
      outline of their own colour, or leans them.
    - *Lists*: a line that starts - after a tab for each level it is in,
      up to four - with a bullet (•, ◦, ▪ or –) or a number (1. or 1)) and
      a space is a list's item: its lines after the first hang under its
      words, a level one and a half ems in from the one above it. "- "
      typed at a line's start is "• " (above). While they are written,
      Shift+Enter in an item starts the next one, as deep, its number one
      on - typed as well, "2) " after the "2) " that is there, it is taken as
      that one (lib/text/smartWords `numberTwice`; an undo gives back what was
      typed) - and on an item with nothing after its bullet ends the list, the
      bullet taken away; Tab and Shift+Tab take the items the selection
      touches a level in or out (anywhere else, Tab does nothing: the words
      keep the keys, where it once took them away and kept the words). Their
      menu's *Bullets* makes every line an item, or, all of them items,
      plain lines again.
    - *A box keeps its top*: words given a width, and over no arrow, keep
      the top of their first line where it is as their lines grow or
      shrink - written, sized, made a list - rather than growing up and
      down about their middle.
  - While they are written, their box is the system's own text box, which
    breaks lines as the system does; kept, they break as above. Words
    written in place drawn by Meno itself,
    as it will draw a text's typing (docs/PDF.md, step 5), will break as
    they will be kept.
  - With a selection when among it by where they stand, or selected
    themselves - never for an arrow they are over: copied, cut, deleted
    and moved with it (not turned). Saved in the workspace,
    kept by a copy's record, drawn in an exported SVG and in the pictures a
    copy puts on the clipboard; taken into a fit. An RXN or MOL file has no
    place for them, and does not keep them.
  - **Made an atom label** (`chem/wordsAsLabel`): words that name one
    atom's label - PF6- written as words beside a cation, a counter-ion
    or a group a scheme was given as text - are made that label by
    *Make atom label* on their menu, last of their own group (after
    *Free from its structure*, *As wide as its words* and *Show in the
    PDF*, where those are offered; a rule above it where it is the first).
    The words are read as a label typed on an atom is read
    (`utils/labelTyping`, *Labels*): full-width letters as the ordinary
    ones, a minus sign as the hyphen a keyboard types - the label Meno
    writes of an ion itself, so a Clean-up after finds it as it would
    write it - and spaces at either end dropped. Read so - an element
    with its charge or mass number (Na+, 13C), a group (OMe, Ac), an ion
    written whole (PF6-, BF4-), a formula, a reagent, an Rgroup (R1), or
    a label of any other letters - the words are replaced, where they
    stand, by one atom carrying it: a structure of its own, bonded to
    nothing, the same atom the same label typed on a lone atom makes,
    counted in formulas and SMILES, selected and made 3D as any. The
    middle of the label's ink stands at the words' middle; their marks
    (a raised minus, a lowered 6), colour and size are not kept - the
    label is drawn as labels are. Only the words right-clicked are made a
    label, whatever else is selected, and nothing is selected after. One
    step: one undo brings the words back as they were, where they were.
    Words that read as no label leave the row grey, why in its tip - the
    words quoted, up to 24 letters on one line, "These words" otherwise:
    words read as nothing - "cat.", "rt", a sentence, two lines - are
    *not an element, a group or a formula Meno reads*; a charge alone
    ("+", "2-") is *a charge alone, with no atom to carry it*; a formula
    Meno does not read as written (`labelRefused`) is *not read as
    written: draw it to give it its structure*. A grey row of a list is
    named from round it, as a grey icon is: a disabled button is not
    sent the pointer in every engine. Nothing is said as it is done.
  - **Drawn as a structure** (`utils/drawWords`): a name or a SMILES that
    stands as text on the page is drawn by *Draw as structure*, under
    *Make atom label* on its menu. The field Space pressed twice opens is
    opened beside the words, with them typed in it on one line - a SMILES
    broken over two lines joined, as one pasted there is - and entered
    once: there is one reading of what is typed, that field's (*Space
    twice*), and no other. A SMILES, a name or a group Meno has is drawn
    at once, with nothing asked of the network, and the field is not seen:
    it comes only where it has something to say or to choose from, or where
    drawing takes more than a moment, and then stands just right of the
    words, over none of them. Words
    that read more than one way (NBS) stay in the field with their
    readings, for a choice and Enter; a name only a look-up reads stays
    there with that row chosen, and goes out on the chemist's Enter alone;
    what cannot be read is said under the field in its own words, the words
    in it to be put right. Drawn just right of the words, or in the free
    room nearest there, over nothing; of words that lie in a conversation's
    frame, in that frame, and outside it only where it has no room. The
    words stay as they are, and one undo takes the drawing back.
- Copy and paste, within Meno and between tabs. (PR #68, as above; and
  between Meno and other programs, through the system clipboard.)
  A copy or a cut with nothing selected and no structure under the
  pointer says so ("Nothing to copy"), and leaves the clipboard as it was;
  so does one with only a conversation, a wire or a mark selected.
- **A table** is words with a grid (lib/chem/tableWords): their text has a
  tab between two cells and a line end between two rows, a line break inside
  a cell being U+2028, and `grid` says the rest - columns' widths, where they
  are given one, how cells lie in them, how many rows are its head (one,
  unless said) and its lines. Each cell is set as any words are, so that
  formulas, letters' styles, the size, the typeface, moving, copying, slides,
  undo and pictures are the words'. A column is as wide as its widest cell, a
  row as tall as its tallest, their first lines level; cells are centred, or
  lie as the words are aligned.
  - *Put down from Quick add* (*Table*, in *Scheme*; components/tableFrom): three
    rows of three cells come along under the pointer, lined up with what is
    near, by a drag from the icon or with the button up until a click. Put down,
    it is one step, and is written in at once, the caret in its first cell;
    Escape lets it go, before it is put down and after, as long as there is no
    letter in it: nothing on the page, and no step. Left another way - a click
    elsewhere, or a save - a table with no letter in it stays as it was put down,
    on the page and in a file, and Escape in it later leaves it there; written
    in, it keeps the rows it had.
  - *Rows and columns*: *Table* in its menu, a row that opens in place (*Row
    above*, *Row below*, *Column left*, *Column right*, *Delete row*, *Delete
    column*; utils/tableMenu), about the cell right-clicked. Each is one step,
    and the top left corner stays where it is. Letters keep their styles, a
    number its compound, a column its width; the head's line stays under what
    it was under. The only row, or column, is not deleted. *First row as
    heading* there puts the head's line under the first row, and *No heading*
    takes it back (`tableHeading`), one step each; offered where that line is
    drawn (*Lines*, *Three*) and there is a row beneath.
  - *A column's width* (components/TableEdges2D, utils/tableEdge): the edge at
    its right, seen only while the pointer is on it, is dragged. Its words
    break in the width it is given, the columns after it go along, and the
    table's left edge and its top stay. No narrower than a letter's size; as
    wide as another column of the table, or something near, where it comes
    near that width (docs/PRESENTING.md, *Guides*), the mark of it over that
    column where it is now - but never one narrower than its own longest word,
    which would break in itself: a first column *Entry* beside one of *Yield*
    keeps the width it is dragged to. One step a drag.
    A click on it selects the table. Double-clicked, the column is as wide as its cells again. So too while the table is typed
    in, the caret staying where it is: the drag is a step of its own, undone
    once the typing has ended. The width is in
    the page's units, and goes with the letters as the style changes.
  - *Its lines*: over it, under its head and at its foot; round every cell;
    or none - *Lines* in its menu, one row that opens in place (*Three*,
    *All*, *None*). The first row of a table pasted is
    its head, unless a cell of it is data of the same kind as those beneath
    it in that column - a SMILES over SMILES, a number, with its unit or
    percent too, over numbers, a formula over formulas - with no word over
    numbers beside it (*Entry* over 1, 2, 3), and the row is not alone set
    bold (utils/headRow). The default stands in one place (`DEFAULT_TABLE_LINES`).
    They are as wide as the bonds', in the labels' colour, drawn in WebGL
    beside the letters (components/TableRules2D), and lines in a picture.
  - *Typed in* (utils/tableEditor): Tab and Shift+Tab, the next cell and the
    one before, its words selected; from the last cell, a row put in under
    it. Enter, the cell below; in the last row the table is kept, as words
    are. Select all takes what is in the cell the caret is in, by the key, the
    words' own menu and a Mac's Edit menu alike, so that what is typed next is
    written over that cell alone. Escape ends the typing too, and lets go only what was typed in the
    cell the caret is in, which is as it was when the caret came into it (or
    as the workspace was saved since): the cells written before it are kept,
    one step to undo and redo, like the rest. Cells emptied by what was typed
    over them from that cell are back with it. Shift+Enter breaks the line in
    the cell. Up and down stay in the column. What is deleted or typed across cells empties them and leaves
    them; Backspace or Delete in an empty row takes the row away. What is
    pasted in a cell stays in it. Its top left corner stays where it is.
    Empty rows at its foot go as it is kept; emptied whole, it goes.
  - *To and from other programs* (utils/tableOnClipboard): beside its text a
    spreadsheet or a document puts HTML on the clipboard, and a paste takes
    the table in it - its cells, and which letters are bold, in italics,
    raised or lowered, whether an element, a style or a stylesheet's rule
    says so. Nothing else of it is taken; a merged cell fills the first of
    its places. A count that Meno sets low by itself is not marked. The HTML
    is data (lib/htmlTable): read letter by letter, once through, with no
    document made of it, so that nothing in it is run, fetched or followed.
    It is read only where that table is all it holds, of two cells or more,
    in no more than 4,000,000 letters; else the text is read, as it is where
    there is no HTML. *Copy as text*, last under *Table* in its menu, puts
    out tabbed text - a cell in quotes where a line is broken in it or it
    begins with one - and an HTML table with letters as they are seen, its
    head's rows said to be that (`thead`), its cells no other than the rest;
    pasted back it is an equal table, but for its lines, widths, colours,
    typefaces and what its numbers are tied to. The head an HTML table says is
    the head it has here; where it says none, or the text comes alone - tabbed
    text has no word for one -, the head is told anew (above). *Copy* puts out what it does of words.
  - *Eased*: cells go over to new places and lines come, go and move (TAU.quick)
    as an undo or a choice changes them; more than 400 texts to move are where
    they are to be at once (`MOST_EASED`). Its letters are set about one place
    on the page as it grows about its corner, not about its middle, so that
    those seen until the new ones are drawn stay where they are. With an edge in the hand, what is
    across goes with the pointer at once; a word that goes to another line,
    and the rows under it, go there eased. The letters of a row or a column
    taken out fade where they stood, and come so where they are to be as an
    undo brings them back; turned round on the way, from as strong as they are.
  - It is over no arrow.
  - *In a picture for Office* (EMF, by itself and in Office's own form): each
    cell's words are text of their own, a broken cell's lines one each, and its
    lines are lines - not a table of Office's.
  - A paste of more than 2,000 cells, or 20,000 letters of words, puts nothing
    down and says so. Measured here, the layout alone, of 200 rows by 8
    columns with words of their own in every row: 46 ms as it is first set,
    0.6 ms for a letter typed, under 0.1 ms for a step of a move, 0.6 ms for a
    step of a column's edge - 22 to 31 ms at the one where all two hundred
    cells of the column break anew, each kept for the next time. 20,000 letters
    of words, as they were first measured: 57 ms.
- **One structure of several parts** (the maintainer, 2026-10-30; built
  2026-11-05). Structures not bonded to one another can be one structure:
  a salt, a complex, the reactants on one side of an atom map. With two or
  more selected, the menu offers *Make one structure*. On one of them, it
  offers *Separate*. Each is one undo step, and nothing moves.
  - **How it is kept.** A number on its atoms (`Atom.joined`;
    `utils/joinedParts`). The bonds stay as drawn: nothing reads a bond
    that is not there.
  - **What takes it as one:**
    - a long press on it, which selects it whole;
    - copy and paste: a pasted one is given a number of its own, so it
      joins nothing on the page;
    - *3D structure*: one molecule in 3D, its parts embedded together and
      set side by side, as a salt's are (`chem/partsApart`);
    - a set's entries: one entry, as Combine makes one, its identity and
      its charge and spin those of all its parts (a salt's ions near one
      another are one entry without it: WORKFLOWS.md, *A salt is one
      structure*);
    - an atom map's side.
  - **What takes it in pieces:** Clean-up lays out each piece as it is, and
    the parts keep where they stand - but where one, laid out, comes to lie
    on another, and under *Shape*: there each is set as far from the largest
    as it stood (`chem/ionsBeside`). So are the ions of a salt nobody made
    one structure: charged pieces of both signs, their charges together
    none, each within three bonds of another, no plus sign between them.
  - **How the number is kept true.** It is saved with the workspace. A
    number left on one piece only, after a delete or as read from a file, is
    dropped.
    A label drawn out gives it to all its atoms, and a group written by
    name to its label: a salt's PF6-, drawn out, stays a part of the salt.

### 4a. A layout engine of Meno's own

Agreed 2026-09-27: Meno gets a layout engine of its own, written from
scratch, used for clean-up and for structures that arrive without
coordinates (SMILES).

What it has to do, in the maintainer's words: rings drawn clean and regular,
ring bonds kept plain with stereo shown on the bonds out of them - adding an
H where a ring-fusion centre has no other - substituents that would clash
turned to where they fit, and stretched only if they still clash, and the
molecule turned the way it is usually drawn (taxol with its bridgehead
double bond level). Macrocycles, macrolides above all, must come out well
as a matter of course. Sugars, amino acids and peptides, nucleosides and
lipids each have their own way of being drawn, which it should know.

1. **A benchmark to judge it by**: some seventy molecules, each beside the
   structure its Wikipedia article shows, with numbers for what looks
   untidy and for how the drawing sits - square to the lattice, its chains
   level, read left to right (`scripts/layout`, `src/lib/layout/metrics.ts`).
   The numbers are general rules, not a record of particular molecules.
   (PR #58)
2. The engine itself (`src/lib/layout/engine.ts`, by the rules in
   `docs/LAYOUT-2D.md`): ring systems, chains, macrocycles, stereo display,
   clash removal and orientation, measured on the benchmark at each step.
   A first pass is in, measured on the benchmark.
3. Clean-up and SMILES import moved onto it: `chem/cleanUp.ts` and
   `chem/engineLayout.ts`, the engine in a worker of its own
   (`chem/layoutWorker.ts`), as a large structure takes it up to a second,
   and a long chain far more (*Laid out while you draw*, below).
   - What the engine is given is read out of the drawing itself
     (`lib/layout/drawn.ts`): each centre's configuration from its wedges,
     each read at its narrow end, its centre's: the atom at the wide end
     of a solid wedge in front of the page, of a hashed wedge behind it,
     a hashed line from a centre read as the hashed wedge it states, and a
     bold bond with no wedge as the solid wedge it stands for
     (`perception/stereo/from2d.ts`) - and each double bond's from its
     sides. So Clean-up needs no plugin, and works before any is set up.
   - An H drawn on a stereocentre is taken as the centre's own: kept if
     the engine draws one there, taken away if not, and one added where the
     engine draws an H the drawing had not. An H that is more than an H -
     a 2H or a 3H, an H with a charge - is not: folded into its centre's
     count it would be lost, so it is laid out as an atom of its own, and
     a centre whose groups differ only by isotope (ethanol-1-d, glycine-2-d,
     cyclohexane-1,2-d2) is laid out keeping its configuration, as it is a
     centre to its identity.
   - A cage comes out in perspective, as the engine draws one: its atoms
     keep a depth (`Atom.z`), and a bond passing behind another is drawn
     broken there. Its stereocentres (`Atom.stereoCentre`) show their
     configuration by the drawing itself, with no wedges: it is read from
     where their bonds point, so a substituent drawn round to the other
     side turns its centre (agreed 2026-09-28) - but those on a ring that
     looks flat, which carry a wedge or hashes (*A cage's centre on a ring
     that looks flat*, below). A file, the SMILES, R/S
     and its structure in 3D are given the wedges that say it
     (`chem/drawing.ts#forFlatReaders`; until 2026-11-04 the structure in
     3D was not: its centres reached RDKit as left open, and tetrodotoxin's
     nine were too many to be made in 3D in time).
     The workspace file and the clipboard's own record keep the drawing as
     it is - each atom's depth, its centres, a ring's near edge - so a cage
     or a chair opened again, or pasted, is drawn and read as it was, its
     bonds broken where they were; only files for other programs are given
     wedges in its place.
   - **Drawn in perspective**: any centre of a drawing with
     depth is read in space, not only a cage's - a chair, a Haworth ring, a
     Newman projection - by one reader (`lib/layout/drawn`, `volumeInSpace`).
     The model is said once: an atom's depth (`Atom.z`, nearer is larger);
     `Atom.stereoCentre`, that its configuration is the drawing's own
     (every atom of a projection that has depth; whether it is a stereo
     unit is asked afterwards, by identity); a ring bond's near-edge look
     (`display`). Nothing records what kind of projection a ring is.
     A drawing in perspective states the absolute configuration of every
     stereocentre that has no wavy bond at it (Brecher 2006, ST-3.2).
     - **A cage's centre on a ring that looks flat** carries a wedge or
       hashes on its bond out of the cage, as on any flat ring. A plain bond
       out of a cage says which way it goes only where the picture shows the
       ring's axis: at a bridgehead, whose three bonds in the cage leave one
       place, and on a ring drawn as a lying chair. On the flat hexagon at
       the back of adamantane nothing says whether the OH stands before the
       ring or behind it. The rule is one, of the drawing as it lies on the
       page (`lib/chem/perception/projection/cageMarks`, by how each ring of
       six is drawn, `sixRingDrawn`): an atom of a cage or a bridged system
       with two bonds in it, one ring of six through it drawn flat and none
       as a lying chair, is marked; an upright chair beside the flat ring
       does not excuse it. An atom whose rings are neither flat nor chairs
       keeps its plain bond, told by the drawing in depth: the boats of
       quinine's and ibogaine's cages seen from the side, and a ring drawn
       aslant, fused on the cage - tetrodotoxin's C4, at the front of the
       ring with the C=N, where a wedge on the OH would say that the H goes
       back, and it comes forward too (docs/LAYOUT-2D.md). So tetrodotoxin
       has one mark, a wedge on the OH of C9, and 2-methyl-4-adamantanol
       one, on its OH.
       Such an atom is no centre "shown by the drawing itself": it has no
       `stereoCentre`, it is read from its mark, flat, and with the mark
       taken off it states nothing. The same goes for the centres marked in a
       cage drawn by its forms (aconitine, paeoniflorin; docs/LAYOUT-2D.md).
       What Clean-up found is kept with the drawing and not asked again:
       turned by a quarter, a ring that lay as a chair stands on its end, and
       the drawing states what it did; turned over, a wedge becomes hashes.
       A cage drawn by hand with its near edge bold is read by the same rule,
       and the depth it is given as it is turned (`depthHeld`) says no marked
       atom is shown by the drawing.
     - A ring atom with depth, its two ring neighbours with depth, one or
       two groups without: each group takes the free direction it is drawn
       nearer to (a chair's axial or equatorial, a Haworth ring's up or
       down). Only a bridged system (two rings sharing three atoms or more) or
       a cage is read against a solid, and it is the one the drawing itself
       shows (`projection/drawnSolid`): the places of the cage's own atoms,
       depth among them, with the drawing's distortion undone - the one
       measure of length in which its bonds are all one long and its angles
       a carbon's. What form each ring has, and where an atom's two free
       places are, is so what is drawn, and a group added to the cage
       changes nothing of how the rest of it is read. (The solid worked out
       from the structure was asked before, and with a methyl more could be
       a boat where a chair was drawn.) A group on the very middle of its
       two places, or straight across from it, 2 degrees either side, is not
       read, so that one led round goes from one configuration to the other
       through none; nor one led anywhere where the two places are seen less
       than 12 degrees apart (a methyl on ibogaine's CH2 beside its N: 5),
       nor any where the drawing shows no solid. Such a centre, one on a ring that looks flat,
       and many a one with three or four bonds in the cage, says nothing by
       its place alone: it is read by its wedge or hashes, and left open where
       these are taken off. A known limit, by compound, each marked by
       Clean-up: in aconitine the C-OH with three cage bonds, and the
       carbons of the benzoate, of the methoxy group next to it and of the
       OH beside that, on a ring that looks flat; in nargenicin A1 and in
       nodusmicin the CH of the methyl, the CH-O and the CH-OCH3 of the
       lactone, the carbon of the ether bridge and the ring fusion beside
       it; in paeoniflorin the carbons of the methyl, of the OH, of the
       sugar's O and of the benzoate's CH2; gelsemine's spiro carbon;
       ibogaine's CH beside the indole. None of cocaine, scopolamine or
       quinine.
       A bridgehead with three bonds in the cage goes as they are drawn,
       where the drawing would still say the same with it and its three
       neighbours each moved by a twentieth of a bond, any way (by
       convention: no text gives a number; of the sizes tried, on drawings
       with their atoms moved at random, the one that read the fewest the
       other way). Drawn flatter than that, all but in one plane, it is read
       two ways only. The bridgehead of a bicycle whose three bridges have
       six atoms between them at most, as norbornane's five and
       bicyclo[2.2.2]octane's six, points away from the other bridgehead:
       neither can point in. Any other is read where the drawing and that
       worked-out solid, fitted to it, say the same. Else it is not read.
       The solid alone never says it: it goes by the whole structure, so
       that a group changed far off could turn the centre over with nothing
       said.
       Every other ring system with depth - a chair, chairs fused (a decalin, a
       steroid's rings), a Haworth ring - is read from its own ring bonds as
       drawn, which asks nothing of which solid was drawn (the engine's solid
       for a decalin is not two chairs, so it read about one group in four
       the other way). A system both bridged and carrying fused chairs is
       read as a bridged one: no tool makes one.
     - A ring closed by hand over such a drawing - two groups bonded, an O
       bonded to two neighbours for an epoxide - has atoms with no depth. The
       cage is read without them (`projection/cageFit` `cagesDrawn`), as it
       was before the ring, so that closing it turns no centre that was
       there. The two ends of the new ring are each read by their own place,
       and can so come out as no molecule is. A ring of three is cis on the
       ring it is closed on, but for a ring of eight atoms or more, which
       holds a trans one; and a ring of four or five cannot join two bonds
       that stand more than a quarter turn apart about the bond between them,
       two axial ones, or two trans ones on norbornane's C2 and C3 (a ring of
       four with its bonds alike never turns so far about one of them; one of
       five would need angles well under a carbon's). Two equatorial ones,
       trans, it can: trans-hydrindane. Where the two ends read so, neither
       is read, and each is marked - but one with a wedge, which says its own
       (`stereo/from2d` `endsNoRingJoins`).
     - A Newman projection's atom: the atom behind it, or before it, in the
       same place on the page, with less (or more) depth; its groups
       leave it away from that atom, each at the angle it is drawn at. The
       front atom's bonds meet at the circle's middle, the back atom's start
       at its rim (the circle stands for the nearer atom; Moss 1996). Two
       groups of one atom drawn within twice `BETWEEN` of each other say
       nothing, and the atom is unread. The reader goes by the places
       alone: the bond seen end-on is the look's (the projection tools'), not the reader's.
     - A group drawn within `BETWEEN` (12 degrees, by convention after the
       turn a wedge's bond may be moved by: no text gives a number) of half
       way between its two nearest free positions as seen - or between two
       free positions seen less than twice that apart - is unread at that
       centre, never given the nearer by a hair; the unread centre says why
       (`unreadWhy`: its bond is drawn between its two free positions).
       Applies to a ring alone; a cage's near-hair test is the engine's.
       On a ring alone a group within `BETWEEN` of straight across from half
       way is unread too, and so are two groups that stand, together, within
       twice `BETWEEN` as far from the places one way round as the other.
     - A stereocentre shown by its place alone, no wedge and no wavy bond at
       it, and not read has the page's mark for what is drawn unsure, with
       why: "No R or S:" and "its bond is drawn between its two free
       positions", "its two free positions are seen in one direction, so a
       plain bond says neither", "its bonds in the cage are drawn all but in
       one plane", "its rings are not drawn as a solid seen from one side",
       "the small ring at it is drawn joined to opposite sides",
       "a plain bond at it does not show which of its two free positions it
       takes" or
       "its bonds as drawn say neither way round" (`unsureStereo`). An atom
       that is no stereocentre, methylcyclohexane's C1, has none; nor has a
       carbon of a ring bound to a metal through all its atoms, whatever
       valence its file states: it has three groups, and what two unlike
       groups on a ferrocene's ring give a hand is the ring's face
       (`perception/faceHands`), not the carbon. Meno's own
       drawings have none: where a place would not say it, there is a wedge.
     - A bond drawn by hand on such a drawing says of each stereocentre it
       makes that its place shows it (`projections/shownByPlace`), as
       Clean-up says of the centres it is given: a methyl put on a CH2 of
       tropane, or of a chair laid out from its flat structure, is axial or
       equatorial by where it is drawn, and the bridgeheads that matter once
       it is there are shown as they stand. A centre that was open before,
       its two ways two compounds, stays open: the cage was put down without
       it.
     - On a cage or a bridged system, at an atom with two bonds in it, a bond
       by hand says so only where it stands at a place with a word, the
       "axial" or "equatorial" the pointer had as it was drawn
       (`cageWords` `groupPlaces`; above, *Axial and equatorial at a cage's
       atoms*). Anywhere else - on a boat or a ring of five, norbornane's
       and bicyclo[2.2.2]octane's, on a ring that looks flat, or within 12
       degrees of half way between the two words - the centre it makes is
       said to be shown by nothing (`Atom.stereoCentre` false): it is open and
       has the page's mark, "a plain bond at it does not show which of its
       two free positions it takes". For Clean-up draws the compound with
       such a group by a wedge at some of these atoms, or its cage a little
       otherwise, and a plain bond drawn by hand just where Clean-up has the
       group was read as the other epimer at 19 places, 9 of 64 in eleven
       natural products and their mirror images and 10 of 130 in 39 small
       cages and theirs, none of them at a place with a word; no wider stretch
       without a reading caught them, for both epimers can have the group in
       one direction. The price is 119 more, 37 and 82, that were read as
       meant and are open too.
       A wedge or hashes at such a centre say it, read flat, as Clean-up's
       there are. Its group dragged to a place with a word is read there
       (`centresMovedShown`, as the drag ends). Asked of what a bond by
       hand makes; a centre Clean-up shows by its place keeps saying so, its
       group dragged about that place too, and is open once it is led
       between the two or to where it would be read otherwise with no word
       for it (*What a chair states*, above). Open, it stays open and marked till one of these
       says it: Clean-up, *Draw flat* and the drawing back in depth, a flat
       drawing given back beside it, a label written out, and another group
       or element on it or beside it all keep the mark (`stereoCentre` false).
       The mark is all that is added: no wedge, hash or H on the solid.
     - A group typed with such an atom selected goes out where there is room,
       not to one of the two places, and a C=O made C-OH by its bond's order
       has its O where the double bond held it, between the two. Neither
       says a configuration, near a word or not: the centre is open and has
       the same mark, until the group is dragged to a place, or a wedge says
       it. So is a centre made by changing an element or a label on such a
       drawing (`centresChangedShown`): one of bornane's two methyls at C7
       made an OH, or tropane's N made a C. Neither place was drawn for the
       group that is there now.
     - A wedge or hashes out of such a centre are read as before (out,
       behind), and where they contradict the direction drawn, the centre is
       unread (ST-3.3). A wavy bond out of such a centre leaves it open
       (ST-3.2): its other centres are read.
     - A bond passing behind another is drawn with a gap (Brecher 2006,
       ST-3.1), and a group out of such a ring takes part though it has no
       depth of its own: the free direction its centre is read to send it -
       the very choice that read the centre - says how far before or behind
       its ring atom it lies (that direction's depth for a bond one long,
       times the bond as drawn), and its further atoms lie at its first
       atom's depth (`groupDepths`). A chair as the textbook draws it, a
       group on each free position, has exactly two crossings: a near atom's
       axial bond before the far seat line, a far atom's behind the near one.
       A group on an unread centre, or bonded to two atoms with depth, has
       none, and no gap. Nothing is kept: a group dragged round is read
       again, and its gap follows.
     - A flat reader is told what the perspective shows
       (`wedgesForFlat`), for a chair, a Haworth ring and a Newman
       projection as for a cage; a structure made in 3D from such a drawing
       reaches the plugin by wedges, as a file does. Meno's own moves keep
       depth: turned in the page and scaled (the compound is the same),
       turned over (the page mirrored and the depth turned: the compound is
       kept), mirrored in the page with the depth as it was (the mirror
       image); an atom dragged keeps its depth.
     - **A chair recognised where the drawing gives no depth**: a six-ring
       on its own, drawn as a chair (opposite bonds parallel, its outline
       not convex) with no wedge at its atoms, is a ring in perspective; its depth is worked out by fitting the chair's
       solid (`lib/chem/perception/projection`) to the drawn places, and its
       centres are read in space as a tool's drawing is. Near and far, in
       this order: a bold or near-edge ring bond marks which edge is the
       nearer (Brecher 2006, ST-3.1, ST-3.3: the drawn order takes
       precedence); else the convention - the lower atoms of a
       mostly-horizontal ring are the nearer, the ring's long axis within
       30 degrees of level (that angle is a convention, no text gives one);
       else unread, and the words say what to draw: its near and far are
       not marked: draw its near bonds bold. A fit that is not clearly one
       shape is unread too, and a flat drawing - a regular hexagon - is read
       as ever. The numbers of the fit were set on a corpus of every chair
       view of the solid and every flat ring the engine draws, so that each
       chair is read as the solid it was or not at all, and no flat ring is
       read. A chair is fitted to the chair as a textbook
       draws it (its bonds along four directions, the axis vertical), by a
       turn, a scale and a shift in the page, beside the chair seen from
       above. A ring of five or six is read as a Haworth ring by what the
       texts' own figures share, not by its fit to a regular ring (McNaught
       1996 draws a furanose 2.5 level bonds wide and a pyranose taller than
       Brecher 2006 does): its lowest ring bond level (the front edge, and so
       the nearer: ST-3.1, 2-Carb-5.4), every other ring atom above it, and
       every group drawn straight up or down at any length, and the ring no
       taller than 0.87 of the regular ring of its level bond standing on
       that edge (1.5 level bonds for a six-ring, 1.34 for a five-ring): a
       regular ring is a flat drawing that happens to lie so, and nothing is
       guessed - or a near edge marked bold, at any height (a mark, ST-3.3).
       A Haworth ring's groups stand up and down by plain lines: a ring of
       five or six with a wedge, hashes, or a hashed or bold line out of it,
       at one of its own atoms is an ordinary flat drawing (the maintainer's
       ruling), and a bold bond in it - a bond made in a step is often drawn
       so - is only bold and states no centre. A wedge narrow at an atom
       beside the ring, a sugar's C-6 with a configuration of its own, is
       that atom's: the ring is a Haworth ring still.
       Never the shape alone (Brecher 2006, ST-1.9: such a drawing is
       ambiguous). No ring O at the back is needed: each of the
       twelve representations 2-Carb-5.4 names, the ring turned and turned
       over, reads as the same compound.
       Chairs fused on bonds (a decalin, a perhydrophenanthrene, a
       steroid's three chairs) are recognised as one solid: the whole
       system is fitted at once to every way the chairs fuse on its bonds -
       each fusion trans, or cis on either face - as the textbook draws
       them, so a trans or a cis fusion is read from the drawing, never
       assumed. A cis-fused ring may be drawn nearly edge on, its outline
       convex: it is taken where it is fused to a ring drawn as a chair,
       and the fit of the whole reads or refuses it. Near and far go by the
       same order, for the whole system. First a mark: a bold bond is the
       near edge of its own ring (ST-3.1, ST-3.3), so it is judged against
       that ring's middle - a bond two rings share says something only
       where it says the same in both - and every mark that says must say
       the same. Else the convention: the lower atoms nearer in each ring
       that lies mostly level and is drawn as a chair (a cis-fused ring
       rising up the page says nothing), all of them agreeing - and only
       while the whole system stands within 30 degrees of the textbook
       form it was fitted to: stood on its side, it is unread. Else
       unread. Rings that share one atom only,
       or more than a bond, and a system with a ring drawn flat, are
       unread. A bridged system or a cage (norbornane, camphor) drawn with
       no depth is fitted to the ways Meno itself draws it in perspective -
       its textbook views, each also mirrored in the page - by a turn, a
       scale and a shift; not to a view of its solid, since Meno draws a
       cage the way textbooks do, and for the larger cages that is further
       from any true view than some flat drawings are. Its near and far go
       by a mark only: a bold ring bond is the nearer edge, and in a
       figure a bond drawn broken where another crosses it is the farther
       of the two there (docs/PDF.md, *A cage drawn in perspective*);
       marks that say otherwise than one another say nothing. With no mark it
       is unread, and the words ask for the near bonds drawn bold: the
       texts' convention is for ring systems in general, but Meno does not
       apply it to a bridged system yet, since which of its rings is the
       mostly-horizontal one is not always clear. A bridged system drawn
       another way, or flat, is read as ever. Of its atoms on a ring that
       looks flat, only one with a wedge or hashes is a centre (*A cage's
       centre on a ring that looks flat*, above).
       Where a centre's R or S is shown, its tip says how it was read:
       "Read from the ring as drawn in perspective.", or "Read as a Haworth
       ring."; a centre of a ring the reading took for one in perspective
       but could not read has no R or S, and its tip says why and what to
       draw: "No R or S: the ring is drawn in perspective, but its near and
       far are not marked: draw its near bonds bold." (or "... but not
       clearly as one shape."). A chair read whose group at a ring atom is
       drawn half way between axial and equatorial, which the reading
       cannot place, has no R or S there, and says so: "No R or S: a group
       drawn between axial and equatorial: not read."; *Draw flat* leaves
       that centre open, no wedge guessed, and marks it "No configuration
       given:" with the same words, until it is changed (2026-11-20). An
       atom that carries no configuration at all - an ammonium's N with
       its H - is said nothing of, wherever its group is drawn.
       Which atoms are centres is the CIP's, so an
       atom that is no centre is told nothing. (A limit: a bridged system
       read by a mark makes every atom of it a centre, as a tool's
       projection does; quinuclidin-3-ol's N and other bridgehead, whose
       alike arms run between the same two atoms, then carry a sense that
       says nothing, and its identity is not yet the typed one's - which
       sense says nothing is identity's to tell. Tropine and pseudotropine,
       whose C3 is pseudo-asymmetric, are two compounds, as they are.) And
       such a ring, not read, is never silent: each of its atoms that
       carries a group has the unread mark a crossed wedge has, unasked,
       its words the same.
     - **The recognition's bounds** (`lib/chem/perception/projection/recognise`).
       No text gives a number for any of them. All were set on the corpus
       of the tests - every chair view of the solid, turned and jittered,
       and every flat ring the engine draws - so that each chair is read
       as the solid it was or not at all, and no flat ring is read. The
       three that guard against another reading - `PARALLEL`, `MARGIN` and
       `LEVEL_ANGLE` - are each asked just inside and just outside by a
       test (`recogniseBounds.test.ts`):
       - `PARALLEL`, 12 degrees: how far from parallel two opposite bonds of
         a ring drawn as a chair may be.
       - `MOST_MISS` (0.02 of a bond length, squared, on average),
         `MOST_UNEQUAL` (0.25) and `MOST_SKEW` (20 degrees): how far the
         fit may miss the drawn places, and how far its two directions may
         differ in scale and stand off a right angle - generous, as a
         textbook chair is drawn the way textbooks do, not exactly as seen.
       - `MARGIN`, 3: the guard against the mirror image. Another reading
         that takes the ring as another shape must fit at least three
         times worse than the best, or the ring is unread.
       - `LEVEL_ANGLE`, 30 degrees: how near level a ring's long axis, and
         the whole system's turn from its textbook form, must lie for the
         lower atoms to be the nearer. ST-3.1 speaks of a mostly-horizontal
         ring and gives no angle: a convention, so that a chair stood
         further on its side is unread rather than read as its mirror
         image. A mark reads the ring at any angle.
     - **Meno's moves keep the compound:** a ring read this way follows
       the page - its lower atoms the nearer - so before Meno turns it on
       the page, or turns it over, the depth the reading worked out is
       stored on its atoms, in the same step, and the move carries it as
       it carries any depth drawn: turned half round, or turned over left
       for right, it is the same compound, not its mirror image. Undone,
       the drawing is as it was. A drawing that arrives turned (pasted,
       opened) has only the convention to go by.
     - **Clean-up keeps a projection** (the maintainer, 2026-11-13): a ring
       system the drawing shows with a depth that the engine would lay flat -
       a chair, a Haworth ring - is left where it is, its atoms' places,
       depth and being stereocentres unchanged, and what is flat on it is
       laid out onto it: each group's first atom the way the drawing has it
       from the ring, a bond long, the rest as the engine lays the group
       out. No wedge is drawn and no H added for the ring's centres: the
       perspective says them, and a wedge or an H already drawn there stays.
       A piece joined to projections by more than one bond is kept as
       drawn. The new drawing is read back as always: the same compound
       (`chem/projectionKept`). A ring in perspective drawn with no depth
       and recognised as one is kept so too, by the depth the reading
       works out for it; no depth is stored for it, so the document is as
       the chemist drew it. One taken for a ring in perspective but not
       read is kept where it is as well, not laid flat: its words ask the
       chemist to mark it. 3D and a file are told its configuration by
       wedges, as for a projection drawn with depth: the configuration
       read, never the shape drawn.
       A sugar unit's ring with a depth stored is kept so only while it
       still reads as a projection the chemist chose - a chair or a
       Haworth ring of the tool's, as `projections/rings` `projectionsIn`
       finds them, that is not Meno's own chair of the unit. An atom of
       it moved off its place, by a tenth of a bond as much as by half,
       the ring reads as none. Where every sugar unit's ring in depth is
       Meno's own chair or reads as none, the compound the drawing
       states is drawn as the layout draws it (docs/LAYOUT-2D.md, *Sugars
       and nucleosides*): where a ring reads as none, no sugar ring is
       kept, every unit alike - all chairs, or all flat (and *Clean up with
       options* with *Chairs* *Flat* lays every ring flat, as *Draw flat*
       does); otherwise an own chair is kept as it lies
       where the layout draws the structure flat for a reason of its own
       (a mannose chair put by *Draw as chair*) - the stored depth read for its
       configuration only (`projections/projection` `sugarDepthLost`,
       asked once for both the choice of a chair and what is kept). A
       pull that changes the configuration the drawing states, as the
       page says at the centres, so gives the compound now stated. Where
       a projection the chemist chose is among the units, it is kept and
       the structure's sugars are laid out flat, as any structure holding
       a kept ring's are. A ring in perspective that is no sugar unit's -
       a cyclohexane's chair, a cage - is kept as it lies, moved atom and
       all.
   - The new drawing is read back before anything moves: if it would not
     say the stereochemistry the old one said, Clean-up refuses. A wedge
     that states no configuration - wedge and hashes drawn opposite each
     other, two of a centre's bonds in line, an atom of three bonds that
     keeps no configuration of its own (an amine's N, a plain N-alkyl
     aziridine's, a B), more groups round an atom than a tetrahedral
     centre's four (a phosphorane's P), or a wavy bond at it - has nothing
     to keep: the structure is laid out with the rest, that centre with no
     wedge and ringed, which of these it was on the ring (`drawn.ts`
     `unreadWhy`; LAYOUT-2D.md, *When the layout cannot draw it right*;
     the maintainer, A5-Q2). A structure placed is still refused so, in
     those words. What Clean-up says, in the line over the canvas,
     is about the structures it left as drawn, as they were then: the
     words are shown while those structures are just so, and go out of
     sight, with nothing said, once they are not - taken away by an undo,
     deleted, or changed (an atom of them moved or changed, a bond at them
     added or taken away). An undo or a redo that brings them back as
     they were brings the words back with them; its X lets them go for
     good (`utils/tiedSaying.ts`). They go, too, as the Clean-up they are
     said of is undone, though what it left as drawn is as it was all along,
     and come back with its redo (`stepWatched`). So too what is said of a formula drawn
     from 3D (chem/make3d `formulaSaid`), as that O=O does not say oxygen's
     two unpaired electrons: gone with the drawing as it is undone. A
     formula refused is said of the molecule in 3D it was asked of, and
     goes with it, and comes back with it, whatever is done to it
     meanwhile. So too *Save as abbreviation*'s words
     on a selection it cannot save, what a 3D structure or an atom map
     could not be made for, and a Clean-up that failed. Words about nothing
     on the page, as those of *Save as abbreviation* with nothing selected,
     go with the next thing pasted, dropped, opened or typed
     (ARCHITECTURE.md, *What takes a notice away*). A centre whose fourth group is a lone pair
     that keeps its configuration (*Centres by a lone pair*) - a sulfoxide's
     or a sulfonium's S, a phosphine's P, an oxaziridine's N - is read from
     its wedge and laid out like any other, on one wedge. A wedge
     that says nothing (on a CH2) goes, and a double bond in a ring of
     seven atoms or fewer says nothing either: its ring has it cis, however
     the ring is drawn. Nor does a double bond with an end whose two other
     groups are alike, however it is drawn: turned over, it is the same
     molecule (2-methylbut-2-ene's, a prenyl's, a cyclohexylidene's, whose
     ring's two arms are alike), so no cis or trans is read there, and none
     is kept or laid out as one. "Alike" counts the rest of what the
     drawing shows: (4-methylcyclohexylidene)acetic acid's ring arms are
     alike while its C4 has no wedge, and its C=C is then read as none;
     with C4 wedged they are not, and the two together state one
     enantiomer. A mass number tells two groups apart (a (13C)methyl from
     a methyl). One test, the symmetry's (`perception/symmetry.ts`
     `settingCisTrans`), for the reader and every canonical reading
     alike. Nor does a double bond with an end that is no trigonal-planar
     centre - one whose neighbours, hydrogens and lone pairs are more than
     three, by VSEPR - however it is drawn: a sulfonium ylide's S (three
     neighbours and a lone pair), a sulfoxonium ylide's or a sulfoximine's
     S (four neighbours), a phosphorus ylide's P, a metal carbene's metal.
     Such a "double bond" is ylidic or dative, with no planar pi bond to
     hold a cis or trans. A sulfine's C=S=O keeps its E and Z (its S has
     two neighbours and a lone pair), as do a silene's and a disilene's.
     The lone pairs are counted as the CIP counts them; the same test, in
     `settingCisTrans`. Nor does a double bond cumulated with another - an
     azide's N=N, an allene's C=C - whose shared atom is straight through:
     it has no cis or trans, however a drawing bends it (phenyl azide from
     a SMILES was refused, 2026-10-13). A chain of three cumulated double
     bonds (hexa-2,3,4-triene) does have a cis or trans across it, end to
     end; that is not read, before or after Clean-up.
   - **A configuration the drawing does not state is not drawn in** (the
     maintainer, 2026-10-27). Read by IUPAC's recommendations (Brecher,
     Pure Appl. Chem. 78, 1897, 2006), with "linear" within 10 degrees of
     a straight line (ST-0.1; a corner of 170 degrees itself, as a large
     ring is often laid out with, is read, whichever side of it a file's
     four decimals put it), a drawing states no configuration at a
     centre with three bonds and its H left out whose two plain bonds are
     in line, the wedge between them - a T (ST-1.2.12) - or whose two bonds
     are on top of each other, nor at a double bond
     with a group straight on from it (ST-4.4, the linear drawing of a
     double bond whose configuration is not given) or drawn back along the
     bond itself. Nor at one with both
     groups of an end on one side of the bond's line and off it: such an end
     states neither, whichever group was drawn first, and the bond is ringed.
     Only where one of the two is about on the line - within 20 degrees of it,
     straight on or back along the bond - and the other further from it, by
     10 degrees or more, is the other read. So a group led round an end while
     the other stays off the line comes back to the isomer it left, with
     neither said between: near the line again, on the other's side, it is
     the other that is read. The other isomer is drawn by leading the
     second group across too, and no bond goes straight from one to the
     other.
     The text says that an end outside a ring is not to be drawn so, and not
     how one is read (ST-4.1); the rule is Meno's own (`from2d.ts`
     `groupRead`). An end in a ring - one of eight atoms or more, or a cage
     seen in perspective, whose bonds stand as the ring has them - is read by
     the further of the two, by 10 degrees or more, and states neither where
     neither is further. At such a centre
     Clean-up would draw one or the other configuration, so it draws
     neither, a wedge on it as a wedge that states none
     (`lib/layout/drawn.ts#IN_LINE`): taken off, the centre ringed.
     Two bonds in line with the wedge on one of them do state it: ST-1.2.4
     draws that form, its H in the widest gap opposite the wedge, and
     ST-1.2.3 has the configuration the same wherever the wedged bond
     stands (drawings made from a SMILES often put a bridgehead so:
     cocaine's, camphor's, morphine's, sparteine's).
     With two or three wedges at such a centre, it is read as the text's
     figures read it, and only there: two alike and one plain (ST-1.2.5);
     a wedge, hashes and a plain bond with the plain bond half a turn or
     more from one of them (ST-1.2.2); three alike with every gap under
     half a turn (ST-1.2.6); two alike half a turn or more apart, the other
     between them (ST-1.2.7). The forms the text says state nothing - the
     plain bond between the wedge and the hashes (ST-1.2.10), three alike
     leaving half a turn open (ST-1.2.9), wedges spread all round
     (ST-1.2.11), a wedge and hashes half a turn apart with the third
     between them (ST-1.2.8) - are read as open, and the centre says what
     to redraw. A deciding gap within 10 degrees of half a turn says
     nothing either: which side of the rule it is on cannot be told.
     A centre with four bonds drawn is read as open, likewise, in the forms
     the text calls ambiguous or the picture of another shape (ST-1.1.9 to
     1.1.20): all four bonds within half the page, whatever they are drawn
     as (a tetrahedron's four bonds never all point one way; ST-1.1.12's
     drawings are all so); four wedges alike, three alike with
     the fourth in their wide space, two plain bonds with a wedge and hashes
     where the plain ones are not side by side or are half a turn or more
     apart, two like wedges beside two plain bonds, three plain with the
     wedge outside their wide space, two wedges and two hashes like by like.
     ST-1.1.4's cross with one wedge and the upright cross with two like
     wedges across from each other stay read.
     A double bond so drawn it lays out keeping the straight end straight -
     its one group straight on from it, as ST-4.4 draws a double bond of
     unspecified configuration - and the rest around it, so the new drawing
     leaves it unsaid as the old one did (the maintainer's ruling;
     `straightEnds`, `LayoutAtom.linear`). An end with two
     groups is not one of these: its other group states the bond - or, both
     off the line on one side of it, the bond states neither, and a layout,
     which would state one, is refused, saying so, and nothing is moved. A
     structure that arrives with no drawing of its own - a SMILES, a name
     looked up, a file with no places - is drawn so as well (ST-4.4,
     ST-6.2): a double bond that could have a cis or trans and is given
     none has each end straight on where each end has one group, and a
     wavy bond on a group where an end has two, or where the bond is in a
     ring (of eight atoms or more: a ring's atom cannot be kept straight
     on, and the wavy bond goes on a ring bond beside it). The wavy bond
     goes on the group of an end that has one; never toward a
     stereocentre, the other group of that end taking it instead. Never
     bent as if it were stated. Which double bonds could have one is,
     until Meno's stereo units are in, the reader's own test: a group on
     each end, not in a ring of seven atoms or fewer, not cumulated, not a
     C=N whose E/Z is none of its own (an amidine's) unless its N bears an
     H drawn as an atom, which would show a side, and not an end with
     two groups alike (`layout/drawn` `openDoubleBonds`). A double bond
     the text gives E or Z is drawn as given. A double bond drawn straight
     on carries no other mark of being open - not a plugin's either
     configuration for it - so Clean-up keeps it straight, as it keeps any
     double bond drawn so. An odd cumulene (a butatriene's run of three
     double bonds, or five) has its cis or trans across the run's two
     ends, and is drawn open the same way when the text gives it none:
     each end's one group straight on from the run, or a wavy bond on a
     group of an end, an end of one group first. Clean-up keeps such a
     run's ends straight too. An end of one group and no H (an N's) has
     none to state, as the reader takes a run, and is left as it is. A run
     in a ring of seven or fewer is held cis; in a ring of eight or more it
     is drawn open, though the smallest ring a run can be trans in is
     larger than a double bond's: there Meno may leave open what only cis
     can be, never state the other isomer. A structure drawn from a
     plugin's MOL block - a SMILES's the plugin drew, a step's, the formula of a molecule
     in 3D - shows no run's cis or trans but one Meno's own reading of its
     text gives (of a molecule in 3D, of its places: each allene's axis and
     odd cumulene's cis or trans as it stands, an H at a run's end standing
     for the end's other group, which the formula draws): a MOL block
     cannot say one, so what the plugin's picture
     shows of a run is chance. Laid out, any other run is drawn open, as
     above, and stays so through Clean-up; kept as it came, not laid out, a
     run it shows otherwise is marked with a wavy bond. Where Meno's own
     reader does not take the text, no run is given, and every odd run is
     so drawn open. An allene's run (two double
     bonds, or four) has an axis instead, which nothing draws open: a
     bond of it marked either is drawn as a double bond of no run, so no
     wavy bond goes on an end's groups for it. An odd run's bond marked
     either - any of its bonds - goes to the run's two far ends.
   - **Centres by a lone pair** (the maintainer, 2026-11-04 and 11-05).
     An atom of three neighbours and a lone pair is a pyramid that its
     lone pair can turn into its mirror image, through the plane of the
     three. It keeps a configuration of its own only where that is slow at
     room temperature, on the barriers Rauk, Allen and Mislow review
     (Angew. Chem. Int. Ed. Engl. 9, 400, 1970):
     - P, As and S, measured there: a phosphine's P (Table 2), an arsine's
       As (Sec. 4.4.2), a sulfoxide's, a sulfinamide's, a sulfonium's S
       (Sec. 4.4.2). Not a P or an As whose planar form would close an
       aromatic ring with its lone pair (a phosphole's, an arsole's): a
       phosphole's is about 16 kcal/mol, lower than a plain N-alkyl
       aziridine's (Sec. 4.2);
     - Sb, Bi, Se and Te, by the review's trend - barriers rise down a group
       (Sec. 4) - none of them measured there;
     - an N in a three-membered ring with a halogen, an O or an N on it or
       next to it in the ring (an N-chloro or N-alkoxy aziridine, an
       oxaziridine, a diaziridine), bonded to no pi system: the ring and
       the heteroatom together hold it (Sec. 4.1, 4.4.1). A plain N-alkyl
       aziridine's N is lower, 17.7-20.5 kcal/mol (Sec. 4.3), an N-aryl's
       or N-acyl's lower still: its invertomers are the conformer search's
       to find;
     - an oxaziridine's N with an aryl on it (the maintainer, 2026-11-18):
       the aryl lowers its barrier, but the ring's O keeps it as high as an
       N-chloro aziridine's - a free energy of activation of 23.4 kcal/mol,
       measured for 3-methyl-2,3-diphenyloxaziridine by its two invertomers
       going over to each other at room temperature (H. Ono, J. S. Splitter
       and M. Calvin, Tetrahedron Lett. 14, 4107-4110, 1973). The aryl is
       a C of an aromatic ring of carbons only, fused ones too (a phenyl, a
       naphthyl), whatever is on it. A heteroaryl (a pyridyl, a thienyl) is
       not taken as an aryl here, because no barrier has been measured for
       one (the maintainer, 2026-11-25).
       An N-acyl, N-sulfonyl, N-alkoxycarbonyl or N-vinyl oxaziridine's N
       keeps none, nor does an N-aryl diaziridine's, no barrier having been
       measured for it, nor an N-aryl aziridine's;
     - an N at a bridgehead of a small bridged ring system, every bridge of
       three atoms or fewer (Tröger's base, a quinuclidine, bicyclo[3.3.3]
       at most): it cannot turn over without breaking a bond. A larger cage
       can turn it in and out, and is left free.
     With an H among its three - carried, or an atom of its own, as every
     H is in 3D - a P, As, Sb or Bi keeps its configuration as it does
     without one (a secondary phosphine's P); an N, or an S, Se or Te, never
     does, its ring, cage or charge notwithstanding (an oxaziridine's N-H, a
     sulfonium's S+-H) (the maintainer, 2026-11-06). A drawing states a
     P-H's configuration with its H drawn as an atom: drawn with its H
     carried and two bonds, the two corners left are each other's mirror
     image and which holds the H is not drawn, so its wedge states none,
     and Clean-up takes it off and rings the P, saying why. A SMILES's [P@H] is
     still refused: where its H and its lone pair each go in the text's
     order is not yet measured against the reading libraries.
     An amine's N keeps none. One rule (`lib/chem/perception/stereo/lonePairs.ts`)
     says which such atoms a drawing's wedge is read at, which a SMILES's @
     is read at, which centres a structure leaves open, and which a
     molecule in 3D has read from its geometry (docs/PLUGINS.md,
     *Configurations*). A wedge at a
     pyramid of three that keeps none - an O+ - is read as no axis's end
     either: Clean-up takes it off and rings the atom, saying why. Its bonds are
     counted by a Kekule structure's orders, an aromatic bond not as one
     and a half: a 1-arylphosphole's P, two ring bonds and its aryl, keeps
     its lone pair and is such a pyramid, its bond to the aryl no axis. An N's wedge may
     still be an axis's, where its lone pair lies in a ring or a carbonyl
     beside it (an N-aryl pyrrole, an anilide's N-aryl bond). The bond
     between an N and a carbonyl C - an amide's, a carbamate's, a urea's,
     an imide's - is read as an axis only where a wedge and hashes are
     both drawn at its two ends, the two saying the same turn: a chemist
     who means that axis draws both. One wedge there alone is most often
     about the ring or cage the N is in (an N-Cbz azacage wedged from its
     N into the cage), and states no axis; nor do wedges alone, hashes
     alone, or a wedge and hashes that say opposite turns.

     **An axis beside a ring on a metal.** The wedges and hashes on the own
     bonds of a ring bound to a metal face-on (a ferrocene's, an
     arene-Cr(CO)3's) are of that ring's edge, in front or behind: they say
     which face its metal is on (docs/LAYOUT-2D.md, section 7), and no axis
     is read from an edge that says it. An edge at the ring's end shows no
     face, and is read as an axis only where the groups beside the bond out
     of the ring hold it from turning (`from2d.ts` `heldByGroups`): both its
     ends in rings, and either a large group beside it on each ring - its
     first atom no flat one, with two atoms or more on it other than H:
     PPh2, SiMe3, tert-butyl; not methyl, an ester, phenyl -, or, between
     two rings of six, groups of any size but F in three of the four places
     beside it. Round a ring of five a group leans away from the other ring:
     all in the page, two groups one bond long pass 2.2 A from each other,
     where two rings of six have them pass at 1.4 (worked out from regular
     rings), so there small ones pass, however many. So 1,1''-biferrocene
     and its 2,2''-dimethyl compound have no axis, nor has the bond to an
     acyl's C=O, and
     2,2''-bis(diphenylphosphino)-1,1''-biferrocene keeps the one its
     drawing states. A group written by its label is taken for a large one,
     what the drawing states standing; drawn out, as identity, a SMILES and
     the files have it, it is what it is. *Turn over* leaves the edge that
     states such an axis saying the same turn. A bond between two rings on
     no metal is not asked this: BINAP's, BINOL's and any biaryl's axis is
     there where a wedge states it (ST-1.7: how far a bond is hindered is a
     matter of degree).

     A wedge out of an
     allene's end - narrow there, on either of its groups - states the
     allene's axis (IUPAC 2006 ST-1.6) and nothing else, so it is read as
     no axis's end about the end's bond to an aryl or a carbonyl: that
     bond's axis is read from wedges at its other end, as a hindered
     biaryl's is (ST-1.7's form, by analogy). An aryl allene drawn with its
     wedge on either group of an end is then one structure, as its SMILES
     is. An allene with an end whose two other groups are alike has no
     axis, however it is wedged: its mirror image is the molecule itself
     (2-methylpenta-2,3-diene's two methyls, a cyclohexylidene's two ring
     arms), so none is read there, by the same test as a double bond's
     (`settingCisTrans`, above), and a wedge at either end of it, its CH's
     as its CMe2's, carries the unread mark and is said to state nothing -
     *an end of these double bonds carries two alike groups* - as a wedge
     at a terminal allene's end is; Clean-up keeps it rather than drop it
     unsaid. Drawn from a SMILES or from a
     molecule in 3D, such an axis gets no wedge. "Alike" counts
     the rest of what the drawing shows, as for a double bond:
     (4-methylcyclohexylidene)allene's axis is none while its C4 is plain,
     and with C4 wedged the two together state one enantiomer. The end of
     a butatriene, or an alkene's carbon, is read as before: its double
     bonds lie in the page.
   - A SMILES is read by Meno's own reader (`lib/chem/smiles.ts`), whose
     atoms, bonds, orders, H and marks the engine is given as they are read
     (`utils/smilesDrawn.ts`), its atom classes as map numbers and an atom
     written short of its H's a radical; where the engine cannot lay it
     out, or the drawing kept would leave out what the text gives, it is
     refused (FILE-IO.md, item 13 of *What is unclear today*).
   - A bond from a label to a label at a terminal atom - Mg-Br, O-3H - is
     drawn just long enough for the two, in the drawing's style, where at a
     bond's length they would take more of it than their room
     (`labelShareMax`; the maintainer, 2026-10-13). Only Clean-up and a
     SMILES do it: a bond drawn by hand keeps its length.
   - Clean-up writes by name the groups a chemist would write so
     (`lib/chem/contract.ts`, agreed 2026-10-02), and judges a label
     already on the drawing the same way, whoever wrote it: the labels
     are drawn out first, each where it stands, and the rules then write
     what they write - a label written again as it was keeps its atom and
     its words, so nothing moves; one they would not write stays drawn out
     (`chem/cleanUp.ts`, `labelsOut`). Of two groups alike in size, the one
     already written is written. A label Meno cannot draw out (R, X, words
     it has no group for) stays a label, and a label alone on the page is
     judged as a structure is. Drawing a label out
     (*Expand abbreviation*) puts the group in free space: away from all
     the atom's bonds, in the widest opening between them as a drawn
     substituent is (GR-4.1.2; an NMe in a chain, its methyl 120 degrees
     from each carbon, as a file is written), out of a ring from a ring's
     atom, and clear of the
     drawing's atoms, bonds and labels as far as their letters are set -
     turned, or seen in a mirror where it has no stereo of its own, only
     where it is not clear as laid out; nothing else moves
     (`utils/expandPlace.ts`). On the end of a chain, right or left, the
     group's own chain goes on in the zigzag, as one typed there does
     (`utils/zigzag` `onInZigzag`): an OMe's methyl, a CO2Me's O with its
     methyl; a group held as it was drawn lies as it was drawn. It still
     draws all of it; what is shown by name
     is Clean-up's to decide, by what the group does and how much of the
     molecule it is:
     - a protecting, activating or leaving group (`role` in
       `abbreviations.ts`: TBS, Boc, Ts, Tf, MOM, Bpin...) is written by
       name wherever it does that work - on a heteroatom or a metal, TBS
       even on ethanol, or on a carbon by an atom not carbon (TMS, Bpin,
       Ts) - unless the rest of the molecule is one atom or none: TsCl,
       Boc2O, B2pin2 and TBSOH are the group's own reagents, and are drawn.
       On a carbon by a carbon it is something else - "Boc" so is a
       tert-butyl ester, "MOM" a methoxymethyl - and goes by the next rule;
     - any other named group of three atoms or more, hanging by one bond
       from a heteroatom or a metal, is written by name where it is under
       15% of the molecule's atoms: taxol's OAc and OBz, Pd(PPh3)4's
       phenyls, but not aspirin's acetyl, a quarter of it. Methyl and ethyl
       are always drawn;
     - a group written as its formula wherever it hangs - an atom and the
       halogens on it, two or more (CF3, CCl3, CHF2, SF5), and a nitro
       group, NO2 - is written so (agreed 2026-10-02), unless the rest of
       the molecule is one atom or none (CF3I; the Ruppert-Prakash
       reagent's CF3, beside its TMS). Acids, amides, nitriles and
       sulfonyl groups - CO2H, CONH2, CN, SO2Cl, SO2NH2, SO3H, PO3H2 -
       are drawn;
     - where the drawing still hides something - atoms on each other, or
       on a bond - the largest groups left, alike ones together, are
       written by name too, for as long as each time hides less;
     - a heteroatom hanging by one bond, everything else on it written by
       name, goes into the label with them: OTBS, NHBoc, PPh3, PPh2,
       PiPr3. Where the atom's symbol run together with the group's name
       would read as another element or another group - P and t-Bu as
       Pt, N and iPr as Ni, O and s-Bu as Os, Se and s-Bu as the Ses
       group - the group is set in parentheses with its count outside:
       P(t-Bu)3, N(iPr)2, O(s-Bu), drawn at a left end as (t-Bu)3P
       (IUPAC, Brecher 2008, GR-2.2, GR-2.3.5, GR-2.3.7). Which it is, is
       decided by Meno's own label reader: the label must split into the
       atom, its H and the groups, and be read back as exactly the atoms
       it stands for, the H on each of them counted, or it is not
       written. The H's a label takes away are the H's it says, whatever
       the element: an H drawn on aluminium, gallium, indium or
       thallium, which no valence gives them, is written as a silicon's
       is - SiHEt2, AlHiBu for one side of (iBu)2AlH - or its atom
       stays drawn;
     - a whole ion alone - one centre with four atoms or more of one other
       element on it and nothing else, of charge one - is written as its
       formula with its charge where Meno reads that formula back as the
       same ion: PF6-, BF4-, ClO4-, SbF6-, AlCl4-. Acetate, a charge of
       two, or a centre with anything else on it is drawn. Its charge is
       set as any label's is: the minus sign raised after the formula, its
       count a subscript (PF with the 6 below the line and the minus above
       it), on the page and in every export: in its circle where the style
       circles charges, else text with a raised baseline;
     - what the last edit drew out of a label stays drawn out for the
       Clean-up straight after it, and for that one only, so that nothing
       is left drawn out for good;
     - a group holding a wedge's stereocentre, or an atom with more to it
       than its element and charge (an isotope, a radical, an atom map), is
       drawn: its label would not say it. A valence a file sets to the
       element's own at the atom's charge (VAL=4 on Si, as a typed
       SMILES's structure has on every Si) says nothing more, and leaves
       TMS and OTBS written by name; any other set valence keeps it drawn.
       So is what holds a bond that is a query or a reacting centre;
     - a group whose atoms something on the page is tied to or put on - an
       arrow, an orbital, an atom map that stands, a colour, a number or a
       mark on part of it - is drawn, that group alone
       ([LAYOUT-2D.md](LAYOUT-2D.md), *What a group is left drawn for*);
     - an H drawn as an atom that has something of its own goes into no
       label, its atom's neither: a deuterium or a tritium (Boc on N-D is
       Boc, N and D), an H with a map number, one an arrow points to, one
       with a colour, a highlight or a number its atom has not. Of a
       structure all in one colour, an H is as any other;
     - what says a configuration goes into no label: both atoms of a
       double bond with an E and a Z, stated or open, the ends of an axis,
       a centre. So an N-Boc imine is Boc on a drawn N, and azobenzene
       and an N-aryl amidine keep their N's
       ([LAYOUT-2D.md](LAYOUT-2D.md), *What no label takes in*);
     - and whatever was written, the drawing is held to the structure's
       own atoms: as many of each element and of each isotope as before,
       H's drawn or not, a label counted as the group it draws out as
       (`chem/atomsHeld.ts`). One that is not is not made: the structure
       stays as it was, and Clean-up says so, as where its
       stereochemistry would not be kept.

     *Clean up with options* asks the rules otherwise, one run at a
     time (`labelTrials`): *Written by name* writes every named group and
     formula, the largest first, wherever it hangs, methyl and ethyl too,
     as long as two atoms stay drawn - a heteroatom whose groups are all
     written goes into their label (OTBS), or stays drawn beside them
     where the label would leave one atom drawn (tert-butyl methyl ether:
     t-Bu, O and its methyl); *Written by name, alkyls drawn* writes the
     same, but draws a chain of carbons alone, in no ring, on a carbon:
     methyl, ethyl, isopropyl, tert-butyl, a butyl, and a vinyl and an
     allyl too - as a terminal bond is read as a methyl (IUPAC, Brecher
     2008, GR-1.4) - and writes one on another atom with it (OMe, NMe2,
     OEt); and it draws the ring a structure is built on: a group holding
     a ring - a phenyl, a cyclohexyl alike - is written only where the
     structure is built on another ring, one in no group that has a name
     - anisole's phenyl drawn, its OMe written; cyclohexylbenzene drawn
     whole, each ring a group of the other's; 4-cyclohexylpiperidine's
     cyclohexyl written - but for a protecting group doing its work,
     written whatever it holds (OTs on ethanol, NHCbz on glycine);
     *Drawn out* writes nothing; *Kept as written* writes nothing and
     keeps every label already there.

     **What a label says of its first atom.** A label is read outward from
     its bond, and the atom at the bond's end has the H the label writes
     there: the CH of CHPh, CHCO2Me or CHCN has one, on a double bond, on
     a single one and between two (`lib/chem/abbreviationPlace.ts`,
     `drawnAsSaid`, which is handed the orders of the label's bonds). An
     atom whose bonds and H's do not fill its valence stays one bond
     short, as it is drawn: CHPh at the end of a single bond. Its
     H's are never taken away to make room for a bond: CHPh2 on a double
     bond has one too many, and is marked. A label Clean-up would set on
     the side where it reads as nothing - MeO left of its bond turned to
     its right - is written the way round it is read there
     (`chem/labelOutward.ts`). Left of its bond the group is written the other way
     round - PhHC, BocN, MeO2C - and is the same group (`labelRead`);
     right of its bond PhHC is no label Meno knows, and stays the words
     it is. Every place that reads a label takes it from here: *Copy as
     SMILES*, the identity, the formula, *Expand abbreviation*, a file and
     what is made in 3D.

     **What a label does not say.** NBoc written on a C=N by hand, or read
     from a file, shows no side of that double bond, so nobody has stated
     its E or Z. Its atoms have to lie somewhere where the group is read
     or drawn out, and lie on one side only for that. So *Copy as SMILES*
     and the structure's identity write no side there, and no E or Z is
     shown (`chem/identityOf.ts`, `labelsDrawnOut`); and where the label
     is drawn out - *Expand abbreviation*, or a Clean-up that draws it out
     - the bond is marked open, as every double bond whose E or Z is not
     stated is (`src/lib/chem/openAtLabel.ts`). A label with a second bond
     drawn - the NMe of an iminium - does show the side, by that bond, and
     it is kept. A group that was drawn and
     then contracted, or that a file gives with its atoms' places, is held
     by its label as it was drawn, and its bond is not marked - but where
     the bond to it goes straight on from the double bond, within 10
     degrees, or back along it, or both groups of an end come to one side
     of it, and no other atom of the group at that end tells the side:
     *Copy as SMILES* reads neither E nor Z there, and *Expand
     abbreviation* and a written file mark that double bond open
     (`openInLine`, there too), since its places alone, read by another
     program, would name one. A stereocentre with a bond into the group
     whose wedges say neither hand, two of its bonds in line, has its
     wedge written as a wavy bond likewise.

     It is one undo step with the layout. The dictionary's pictures of
     reagents, complexes and counter-anions (BArF's CF3) follow the same
     rules; a group's or a ligand's own picture is drawn out.

     **A group held under its label.** *Save as abbreviation…* with *Show
     these atoms as the label here*, and a file that gives a group
     contracted, put drawn atoms under a label; the label holds them -
     places, wedges, depth - as they lay (`AbbreviationStructure`), and
     what the label stands for is the structure it was before. The page
     shows nothing of where they lie, so nothing on it tells when they
     are read wrongly. One function says how they lie now (`heldAsItLies`,
     `src/lib/chem/abbreviationPlace.ts`): turned with the first bond out,
     as far as that bond has turned since the group was held. Which way
     that bond goes is read from the page as it stands, every label on it
     (`standingBeside`, there too): of two labels bonded to each other,
     the one drawn out first is left by another of its atoms, which may
     lie elsewhere than the label stood. *Copy as
     SMILES*, the structure's identity - its number among compounds, its
     name, the results kept of it - *Expand abbreviation*, a written file
     and what is made in 3D all read the group through it, and give one
     answer.

     - Each bond out leaves by its own atom. A group with two ways out or
       more - a residue's N and its C=O, an ester's CO2, a CHMe in a
       chain - lists the atoms its bonds leave by in the order of the
       label's bonds; the order is kept as bonds are taken away, drawn
       anew or left out of a copied part (`chem/heldGroup.ts`,
       `heldWaysKept`).
     - Turned over with the drawing, the group is turned over as every
       other atom is, its wedges exchanged (`heldTurnedOver`). A label
       turned over by itself changes nothing: nothing it shows does.
     - Where a layout, a chair or a flip puts what is round the label
       anew, the group is held to what it said
       (`heldSaying`): turned over about its bond out, where the far end
       of a double bond lies the other way round now; its wedges
       exchanged, or one put on a bond within it, where the wedge that
       stated its centre was laid elsewhere. A group with two ways out or
       more, or one whose label stands at another of its atoms than the
       bond leaves by, is fixed by all the atoms beside its label: turned
       with another of its bonds, or as long as they are apart now - less
       than four times its size and more than an eighth of it, two of them
       that nearly coincide being no measure of it - and where two of its
       ends ask for two things, a part of it turned over about one of its
       bonds. A way that says it but is read poorly - at
       an end of a double bond another bond in line with it, or two to one
       side of it; an atom of the group on one beside the label - is taken
       only where the next few give no better. A label bonded to such a
       one is asked with it: its bond goes on to an atom of that group,
       which may lie elsewhere from there. The label is no atom: a centre,
       an E or Z or an axis read from the label's own bonds, as one
       atom's, is not asked to stay (`atLabelOfSeveral`), and a wedge a
       layout puts on a bond whose atom in the group is no centre - a
       C=O's carbon - is taken off. What none of these gives
       back is refused as any layout that changes a configuration is
       (`heldSaysOther`; `chem/engineLayout.ts`, `sameStereo`): Clean-up
       leaves the structure as it lies, and says so.
       Only the structures drawn anew are read for it, each by itself,
       and all the labels of one are tried in one reading, but of two
       bonded to each other the second once the first is settled: the
       readings grow neither with the page nor with the labels of a
       structure (`chem/heldGroupWork.test.ts` counts them).
     - An atom moved by hand across the double bond a label is on makes
       the other isomer, as it does where the group is drawn. What the
       page does not show changes nothing (`heldMoved`): dragging or
       turning a label with two ways out turns its group with the first,
       and the other end of it is brought after it, so that each double
       bond and each centre says what it said. Where the label stands at
       another atom of the group than the bond leaves by, the page does
       not show on which side of that bond a thing lies, and what was said
       holds. That is so while the page shows the bonds at its other end clear
       of its line: one in line with it as the page draws it, or both to one
       side of it, leave it neither E nor Z and marked, as at any other
       label (below), until it is off the line again.
     - A move is read from the page before it and the page after it, and
       from nothing else (`sightOf`): what a label says does not hang on
       what was done in between, on the page being saved and opened again,
       or on whether a hand or a conversation moves it. How what is said
       goes with the sides the page shows is the same after each step as
       before it, and the group is laid at each step so that this can be
       read off it: whatever way an atom was taken, put back where it was
       it says what it said. A part of a drawing turned over is such a move
       (`heldTurnedSaying`): a double bond says what the page shows of it,
       a centre and an axis what they said, and turned over once more all
       is as it was. Turned over, a group that says it in none of the ways a
       drag tries is tried in the turns between them too, by 15 degrees:
       refused, the part is not turned over at all. A drag's or a turn's
       frame that a group could say in no place is not drawn: the drawing
       stays as the frame before left it, and let go there, a notice says so
       once, in the turn over's words - "Not moved there", "Not turned so
       far" (`store/keptBack`, the store's `settleMove`; `settleTurn3d` for
       a drawing turned together with molecules in 3D, which stay as they
       were with it, and which is settled as it ends by the one rule for
       both, `store/moveSettled`); an atom dragged alone stays where it was and says the
       same. A conversation is told in its
       answer.
     - Where a move leaves the page showing no side of a double bond at
       a label's group - a bond in line with it, within 10 degrees, or
       both groups of an end on one side of it - every reader has it as
       neither E nor Z, by whatever way it came there, and the page marks
       it, also exactly in line. The side the group last told clearly is
       carried on for the next move alone: a drag that only passes the
       line loses nothing, and off the line the bond is E or Z by the
       side it has left to. A page that a file itself has in line keeps
       the file's word until the first move of what is at that bond.
       A line has no side: turned over whole, a structure with a bond
       left in line has its group laid again for what is carried on.
       Under all of it, where the page shows both ends clear of the line,
       what it shows is what is said after a move of anything there: a
       group that says other than that, or neither, is laid as the page
       shows, and where it cannot be, the bond is marked and says neither.
       The mark (`Bond.unsure`, `utils/layoutMarks.ts` `inLineMark`) goes
       with a copy and with Meno's own files, and into no other: there
       the bond is written as cis or trans, not known. It goes when the
       bond leaves the line, is made another kind of bond or loses its
       label, and it keeps within it a mark the bond had from a figure
       (`inLineSettled`). A centre two of whose bonds come in line says
       neither R nor S, and goes on from there in the same way. An odd
       run of cumulated double bonds (a butatriene's) with an end under a
       label says what it said until an atom at it is moved, or a part of
       it turned over, and neither from then on, wherever its bonds are,
       marked on the double bond of one end (`lib/chem/openAtLabel.ts`
       `doublesAcross`). An allene's R or S goes by the side the page has
       the bond of the label's end on. Marked is every double bond a
       drawing can be read to say E or Z of: that of an imine with its H
       drawn too, whose E and Z are no two compounds.
     - A label with two ways out, or an atom beside it, carried 100
       degrees or more round the other is read as the page then shows it,
       which can be the other isomer than the same move gives with the
       group drawn out: the page does not show where the atoms of the
       group lie.
     - Where the group can say it in no place - an atom beside the label
       put within about half a bond of another, both groups of an end to
       one side of the double bond however the group lies, or a group of a
       size it is never made - none of the atoms move, and nothing is
       turned over. That is so too with an atom put on the label it is
       bonded to, where the bond between them shows no side and the group
       could say it only away from its label. Of two labels at one
       double bond or centre, each is laid for what it answers for
       itself, one after the other, and what both say is read once both
       lie. A conversation that
       moves a step or a set in the same call is told what moved and what
       did not.
     - *Expand abbreviation* looks for room by turning the group about its
       bond, and takes a place only where the group still says what it
       said. The groups of the labels beside it stay as they lie
       (`heldBesideKept`).
     - A label with no group under it that version 0.1.37 or an earlier one
       read as something else than Meno does now (`chem/labelsSince`: by its
       name alone, not on its bonds) is ringed as its page, or a copy of
       it, opens: "Check what this label stands for: an earlier version read
       it as something else." The mark is kept, goes and is put away as the
       marks below are.
     - A file saved before all this - by version 0.1.37 or an earlier
       one - holds its groups as they lay when they were put under their
       labels, whatever was done to the page since, and the atoms they
       are bonded at in an order of the group's own. Both are found from
       the lengths of the bonds out as the file is opened
       (`lib/fileForms/groupsBoundAsDrawn`): drawn right, each is as long
       as the group's own bonds. A group whose bonds out tell it was
       turned over with the page is turned over
       (`chem/groupsSince.ts`), and one bonded to another label lies as
       that one does. A label with one bond out tells nothing: turned
       over or not, that bond is as long. It is left as the file has it.
       A group all of whose bonds out leave by one atom tells nothing by
       their lengths either. No group is read with a bond of its own
       lying on a bond out, where it may lie another way; and one that may
       lie several ways lies as those of its structure whose bonds tell it.
       The file says which way one bond went, most often the label's first.
       A bond as long as that one is taken for it before any other, and one
       that goes exactly so first of all: that one never turned, though the
       label's first was drawn again since, and the group lies as it was
       put.
     - A label with two or more bonds out, every one as long from the
       label itself, was laid out anew as one atom, by Clean-up with
       labels kept: its lengths tell nothing, even where some reading fits
       them. Which atom each bond is at is asked, and so is an E or Z or an
       R or S its group states at an atom a bond leaves by.
     - Where what the file does not tell is an E or Z, an R or S, or
       which atom each bond is at, the label is ringed as the file is
       opened, and the structure's small mark says so: "Check E or Z
       here: an earlier version may have lost it when this label was
       turned over." (`utils/labelMarks.ts`). Copy, 3D and files give the
       group as the page has it until then. A label is ringed only where
       the two readings are two compounds, by the structure drawn out
       whole. Of a double bond with an end under such a label, that label
       alone is ringed, not one beside the other end, which turns about
       its own bond. One whose bond is neither level nor upright and lies as it
       did when the label was made was not turned over, and is not
       ringed. One made with its bond level or upright cannot be told
       from one turned over, and is. A group that says no way out - a
       whole reagent under its label, a bond drawn to it since - is left
       as it was and ringed, for which atom that bond is at, and so is a
       label whose first bond goes to it. The ring is saved with the drawing
       and stays through a turn, a turn over, a move and Clean-up, which
       may put what is across its double bond on either side; what
       Clean-up says of the label itself is said beside. It goes as the
       label is drawn out, its bonds are changed, or what is across its
       double bond is put on the other side; and by *Label checked*, on
       the label's right-click menu, or *Labels checked* on the
       structure's, one step to undo.

**Laid out while you draw.** Most structures are laid out in far under a
second. A chain of ninety residues takes half a minute or more, one of a
hundred some minutes, so a layout a person asked for has ten
(`LAYOUT_MOST_MS`), and the page stays free meanwhile.

- *It is said.* From a quarter of a second on: for a structure typed, as a
  SMILES or by a name the dictionary has, under Quick Add's field - "Laying
  out the structure…", how long, and *Stop*, one way for both (QuickAdd
  `drawingBegun`); for
  a paste and a compound found by its name once Quick Add has closed, on a
  line at the bottom right of the page, "Laying out 2 structures…", with the
  same two. A Clean-up and *Draw flat*, whose drawing stands on the page
  meanwhile, are said there from a second on: "Cleaning up…", "Drawing
  flat…" (`chem/useCleanUpUnderWay.ts`). As its words change, the line eases
  to their width, as the other lines there do (`ui/CornerStack` `PillWords`). One line a kind, and nothing twice:
  what the field or a look-up's own card says is not said again
  (`layingOut.ts`). A paste has one line however it comes to be read -
  *toluene* is tried as a SMILES, then laid out by its name - and the line
  goes on every way it can end: laid out, not read, undone, stopped, the
  page closed.
- *Stop lets it go, and says nothing more.* It ends the line itself, at
  once. The page is as it was; a
  structure typed stays in the field, to be changed or tried again. Escape
  and a press elsewhere let a typed one go with the field, as before.
- *Another text typed lets it go*, as it does a name being looked up: what
  was asked for is no longer what stands in the field, which stays open with
  what is typed, for the next Enter (`letGoDrawing`).
- *The dictionary's larger compounds come at once*, its complexes among them:
  their finished drawings are made ahead (docs/LAYOUT-2D.md, *A complex put
  down*). Clean up of one of those complexes takes the same drawing, so it
  comes at once too, and one just put down stays where it is.
- *An undo takes the latest thing.* A bond drawn while a paste is being laid
  out goes first, and the paste still comes; the undo after that, or the
  first where nothing was done since, takes the paste - of several, the last
  one. A paste that came counts as something done for those still to come. A
  step chosen further back in the history than where the paste began drops it
  and goes there (`lib/doc/begun.ts`).
- *It comes to whatever page is there.* A drawing deleted or a page wiped
  meanwhile does not keep it from coming: it was asked for in its own right.
  It never comes inside a gesture or a word being typed, and is a step to
  undo of its own. What is selected, a set, a step or a conversation being
  dragged holds it too: it comes where it was asked for, once that is let
  go (`store/gesture.ts` `carrying`, `onceFree`).
- *A Clean-up goes on beside an edit*, and so does *Draw flat*
  (`chem/meanwhile.ts`): each structure asked about is watched on its own. One
  changed meanwhile - an atom or a bond of it, one more on it, one gone, moved -
  is let go of there and then, stays as it was made, and nothing is said of it;
  the others are laid out just as with nothing done, and put on the page as it
  is by then, as one step apart from the edit's own. It comes between two
  steps, never into a drag or a word being typed, and what it draws out of a
  label takes ids the page has not given out meanwhile. Drawn alike across an
  arrow, a product follows the starting material as it lies by then. Every
  structure changed, or an undo that goes back to before it was asked for,
  ends it quietly, with nothing moved; an undo of what was done since does not.
  The structures asked about, those in view and those an edit touched are found
  in one walk through the page (`chem/pieces.ts` `eachOn`), not one for each.
- Layouts are worked out one after another: what is asked for behind a long
  one waits for it, and says so in the same way.

Its code is Meno's own: nothing taken from other depiction code, nothing
traced from reference drawings.

### 5. Files, clipboard and export

- Save and Save As (MOL/SDF), Ctrl+S, and closing asks when there is
  something to lose. (PR #43) Since 2026-10-06 (docs/FILE-IO.md), Save and
  Save As write the workspace (`.meno`) alone; MOL, SDF, RXN and SVG are
  written by Export; and closing offers Save beside Close without saving.
- Open (Ctrl/Cmd+O, or the save icon's menu at the top right) adds a file to the
  workspace in front, as a drop on its canvas does, in free space near
  the middle of the view; only a `.meno` opens a tab of its own (the
  maintainer, 2026-10-13: docs/WORKSPACE.md). Text goes into the column of
  the workspace in front (docs/WORKSPACE.md, *Texts*). Opened onto a
  workspace with nothing on it, the workspace is saved nowhere then: Save
  asks where, suggesting the file's name. A save names the tab for its
  file too. A canvas opened from Word or PowerPoint keeps the document's
  name either way.
- Import that keeps charges, isotopes, radicals, atom lists and S-groups, and
  V3000 reactions.
- SMILES in and out: in from Quick Add's *SMILES* (2026-10-10; a card on
  the canvas before, PR #52), out by *Copy as SMILES* in the selection's
  menu.
- SVG export, drawn exactly as on the canvas - with the drawing style it was
  drawn in - and PNG. The SVG export draws what the canvas draws (PR #36),
  at ACS 1996's own size (PR #43); PNG to come.
- No buttons on the canvas (2026-10-04): New
  text, Fit to content (Ctrl/Cmd+1) and Drawing style are on the
  right-click menu on empty space (R/S and E/Z on the menus of what they
  are shown on); Save is a button in the title bar, by
  Settings, and Ctrl/Cmd+S - held or right-clicked, a small menu of Save,
  Save As… (Ctrl/Cmd+Shift+S) and Open… (Ctrl/Cmd+O), which were on the
  menu on empty space before (the maintainer); Export is on the selection's menu; Clean-up
  and 3D structures of everything are Select all and the selection's menu
  (or Ctrl/Cmd+Shift+K on nothing, with nothing selected); a SMILES is drawn from Quick Add.
  (Meno's menu, from its logo, held them until 2026-10-10.) Open adds a
  file to the workspace in front, never over what is drawn; a file
  dropped on the drawing is added to it, where it is dropped.
- The clipboard, for Word and PowerPoint: a vector picture in each platform's
  own form (EMF on Windows, PDF on macOS), PNG and MOL alongside it.
  Agreed 2026-09-29: the structure is re-edited from Office - on Windows by
  a double-click (an OLE object), and on either system by copying the
  picture back into Meno, so the structure travels inside the picture
  itself. Tried on a Mac with Word and PowerPoint (paste, save, reopen,
  copy the picture again): a PDF comes back byte for byte, and so does a
  PNG, inside Office's own clip format; an EMF that Meno writes, handed
  over in that clip format, is kept as it is, drawn as vectors, and chosen
  over a PDF or a PNG offered with it - and, stored as an EMF, it is what
  Windows draws too. The
  same trial on Windows (Microsoft 365, 2026-09-29) found the same: the
  EMF in Office's clip format is kept byte for byte and drawn as vectors,
  and Meno reads it back from that clip format alone. With
  the clip format there, plain text beside it does not become a text box
  (on either system); Office on Windows draws a PDF from a Mac by the
  bitmap stored with it. (PR #69: every copy carries these pictures;
  the double-click on Windows is still to come.) Word and PowerPoint on
  Windows draw an EMF's EMF+ records smooth, so the EMF draws everything
  twice: in EMF+ records, and in the EMF records as before, for any reader
  that reads the EMF records alone. Both keep it byte
  for byte, as before (Windows, 2026-09-29; on a Mac, 2026-09-30, drawn
  smooth there too). A picture in the copy - a molecule in 3D, or a
  bitmap placed on the page - asks to be smoothed as it is shrunk or
  grown to its place: straight before each picture's EMF+ record, an
  interpolation-mode record asks for high-quality bicubic ([MS-EMFPLUS]
  2.3.6.4, 2.1.1.16); a copy with no picture has no such record and is
  written as before.
- On Windows, a structure copied from Meno goes into Word and PowerPoint as
  an object - a Meno structure, which a double-click opens in Meno - by a
  plain paste. Meno is the object's server (`src-tauri/src/ole.rs`): it
  offers the class to COM as it starts, so a double-click reaches a Meno
  already running; with none running, Windows starts one, unseen, which
  goes again once Office is done with its objects and nothing else is open
  (Office also starts one only to have a picture). The structure opens in a
  tab of its own - its molecules in 3D turned as they were copied, and
  showing the frame they showed, as the document's picture has them, not
  as a file's are first seen; each change goes back into the document as it is drawn -
  Meno's record, and the same EMF (EMF+ and all) as the picture shown - and
  closing the tab, or the document, lets it go (a tab whose own `.meno` lacks
  something stays as the document closes: docs/FILE-IO.md, *Save and Export*). Insert > Object makes a new
  one. The installers register the class (the NSIS hooks run
  `Meno.exe --register-ole` and `--unregister-ole`, for the user; the MSI
  writes the same keys for the machine), and so can a developer by hand.
  What decides a plain paste, found on Windows (Microsoft 365, 2026-09-30):
  Word pastes a PNG, and PowerPoint Office's clip format or any RTF, in
  preference to an object; a copy between Word and PowerPoint carries none
  of these, and pastes as an object in both. So where Meno serves its
  objects, a copy carries the object, through OLE's own clipboard, with an
  EMF and a bitmap (DIB) for Windows' other programs, and neither the clip
  format nor the PNG; elsewhere (a Mac, or Meno not registered) it carries
  the pictures as before. The object keeps Meno's EMF byte for byte in the
  saved document, and copied back into Meno it is the structure again.
  Its size is the drawing's own, through an edit, a save and a copy
  between Word and PowerPoint (to within 1%). That takes care: Office
  measures a picture it asks for (Word as it saves an edited object, and
  as it copies one) by taking the frame's hundredths of a millimetre to
  pixels by the screen's physical size and back by its logical DPI, which
  seldom agree - 0.98 on the 100% desktop screen this was found on, 1.59
  over Remote Desktop at 175% (both tried) - while a picture it is sent as
  the drawing changes it takes as it says. So Meno sends the EMF as it is,
  and hands what Office asks for drawn to that measure: the same picture,
  its frame and all it draws scaled together, so that it looks the same
  in any box and only its stated size changes. (OLE's own cache sizes an
  EMF the same way, and keeps it so in the document; nothing seen reads
  it. A metafile picture with its size stated would keep it exact, but
  Word takes an object's changes only as an EMF.) Meno serves no objects
  on a Mac: there a document's object shows its picture, and a picture
  pasted from a Mac is a picture on Windows too - copied into Meno and
  pasted back, it becomes an object.
- On a Mac (Word and PowerPoint for Mac, 2026-09-30), a document's object
  shows its picture - smooth, at its size - and survives being saved there
  byte for byte, moved or not. A double-click on it there does not open Meno.
  To edit one there, copy it - or drag it - into Meno. Word
  and PowerPoint for Mac hand an object over as its storage (a compound
  file, `com.microsoft.Embedded-Object`), without Office's clip format;
  Meno reads its record out of the storage's `Meno` stream (or its picture,
  `MenoPicture`), `src/lib/binary/cfb.ts`. A drag is read as it comes over
  the drawing, not when it is dropped: by then Office has taken it back
  from the drag pasteboard. A copy on a Mac makes only what the clipboard
  there takes (`clipboard_takes`): no bitmap or object for Windows.
- A picture of molecules in 3D alone - nothing drawn flat beside them - goes
  into Office's clip format as a PNG, not an EMF: the canvas the molecules
  are drawn on, as it is, with what is written over them (R and S, a
  measurement's value, a note on the file) laid on it at the same
  resolution (`picture.ts` `solidsPng`). In an EMF the molecules were a
  bitmap too, at that resolution: only the letters over them were vectors.
  The molecules are drawn once, not drawn and then drawn again from an SVG.
  Where they cannot be drawn, the copy carries no picture at all, and says
  so (docs/WORKSPACE.md, *Measurements*: the maintainer, 2026-12-02).
  On Windows the EMF is still made, for Windows' other programs and for
  the object. A picture with anything drawn flat - a bond,
  a label, an arrow - carries its EMF in the clip format as before, its
  letters and lines sharp at any size. A copy reaches the app as its bytes
  (`clipboard_write`, one body, the kinds listed in a header), and the
  bitmap for Windows is made there from the PNG (`src-tauri/src/dib.rs`).
  Its pictures are made a step at a time, the drawing drawn between the
  steps - molecules in 3D among them, drawn a step at a time too, each
  molecule's balls and sticks worked out once (`render3d.ts`); a copy begun
  meanwhile ends the one before it, which lets go of what it made; a copy still being made after a quarter of a second says
  "Copying…" in the corner, where other work in hand is said, until it is on
  the clipboard. A paste waits for it, as before.
- Drops are routed to the part of the page they land on (`src/lib/drop.ts`):
  a part that takes them - the drawing now; a tab strip, a workflow's node
  or a 3D view in time - registers as a drop zone, which says what it
  takes, may start reading a drag as it comes over, and is handed the
  drop. Files from the Finder or Explorer come through the webview's own
  drag events on both platforms, as does everything on a Mac. On Windows,
  WebView2 takes every drop in a process of its own and hands the page
  its files and text; a drag from another program that is not of files
  is taken from it where a zone takes such drags:
  Meno lays a window of its own over the zone, clear to the eye, which
  Windows hands the drag to from the next move on (`src-tauri/src/drop.rs`).
  It reads what the drag carries - Meno's record in Word's object (which
  Word writes into a storage Meno makes, `GetDataHere`), Office's clip
  format, a PNG, a MOL file - and tells the page where the drag goes and
  where it is dropped; `drag_read` reads what it read. It offers only a
  copy, so the object stays in its document, and goes as the drag leaves
  the zone or ends (or when no button is held and nothing came to it).
  Tried on Windows (2026-09-30): Word's object dragged onto the drawing
  arrives there, selected, and Word's document is unchanged; so does a
  picture Meno put in Word (Office's clip format), which Word hands over
  when a block of memory alone is asked for - so a block of memory and a
  stream are each asked for in turn; both at 100% and over Remote Desktop at
  175%. Files onto the drawing and onto a new tab open as before. What a
  drag carries is read again at the drop if nothing was to be had as it
  came. From PowerPoint for Windows, a shape comes by copy and paste.

### 6. Alongside

- One molecule type instead of four (audit A1), before charges are added to
  any of them.
- Dead code out of `Atoms2D` (the spring and snap block that
  `LIVE_MOVE_PREVIEW = false` switched off, about 300 of its 1000 lines),
  and unused store actions.
- Tests for vertical labels, rings and aromatic circles; a GUI harness
  scenario for every gesture as it lands, zoomed-in drags among them, and a
  pixel diff between a `before/` and an `after/` run.

## Open questions

- **Name to structure, and back**: part of a high-end editor; no plugin
  fills it.
