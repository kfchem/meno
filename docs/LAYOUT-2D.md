# How Meno lays out a structure

The rules Meno's 2D layout engine (`src/lib/layout/`) works by. They are
meant to be general: to give a drawing a chemist finds clean for a structure
nobody has drawn before, not to reproduce stored drawings of known ones.
Where a class of molecule has a way it is always drawn - sugars, peptides,
steroids - the aim is for that way to follow from the rules, and the
sections below say how it does.

The benchmark in `scripts/layout` measures the engine against these rules
(`src/lib/layout/metrics.ts`) and shows every drawing beside the structure
its Wikipedia article uses.

A projection the Projections tool put down (docs/EDITOR-2D.md, *Projections*) is kept as drawn by Clean-up, what is flat on it laid out
onto it, as any ring in perspective is (docs/EDITOR-2D.md, *Clean-up keeps a projection*); its right-click *Draw flat* asks the layout for
all of it, ring and all, wedges for its depth.

Clean-up gives one drawing, the best it finds, and the same drawing
whatever order the atoms come in (the maintainer, 2026-10-14). Every
choice on the way is made by the structure, or by trying each way at that
point and keeping the best; which atom, bond or ring happens to be listed
first never decides it. Laying a molecule out in several orders and
keeping the best is no answer: the result still depends on the orders
tried. `npm run layout-order` lists the molecules still drawn otherwise in
another order. Where the rules below leave a tie, it is settled so:

- **By structure.** Each atom is classed by what it is and what it is
  bonded to, refined through its neighbours, each stereocentre, each
  double bond and each axis - the core's ranks of the structure
  (`src/lib/chem/perception/symmetry.ts`, which `ranks.ts` asks): atoms of
  one class are alike in everything the layout looks at. A branch's slots go by the weight of what hangs,
  then a single bond before a double one, then by class; the ring a
  system is started from, and each ring after it, by the rings' ranks,
  then the one with the most bonds out of the system, then by its atoms'
  classes; the block a macrocycle starts from by the atoms it shares with
  the macrocycle, then how fused it is; a chain's longest path from a
  carbon end; a ring system hung from a bond with its first ring
  neighbour by class on the left of the bond; a macrocycle's chain run
  from the end with more bonds of its own still to place; a cage's solid,
  found from how far apart its bonds put its atoms, and the views of it,
  each worked out atom by atom and bond by bond in the order the
  structure gives - its scatter starts and easing (a view's easing
  pulls every bond at once), a stereocentre's three
  neighbours it is held by, which of two bonds out of an atom takes which
  corner of the tetrahedron.
- **By trying each.** Rings tied in rank are each placed first, or next,
  and the system that reads best flat is kept (up to eight layouts a
  system); ring systems as near the middle of the molecule and as large -
  lactose's two rings, NAD+'s two riboses - are each grown from, every
  frame of each tried; a frame that lies on the lattice no way round
  (fives and sevens) is set with each of its atoms that has bonds out in
  turn straight up, since the bonds out of one atom alone can lie on the
  lattice, and a nucleoside's furanose with its ring O straight up
  (*Sugars and nucleosides*); a macrocycle's chain run with ends alike in that is looked
  for from both; each round of the steps that set a drawing right -
  turning bonds the other way round (`improve`), turning a part about
  its join (`rejoin`), turning or stretching a branch out of the way
  (`untangle`), turning a sugar to its face, making room for an H,
  settling a fan of methyls - tries every move from the drawing as it
  stands and takes the best, moves as good by their kind, their atoms'
  classes, then the canonical rank.
- **By the canonical rank, last.** Only between atoms or rings the
  structure leaves alike - the drawings either way the same, or mirror
  images.

*One drawing however the double bonds are written* (2026-12-27,
`oneForm.ts`). An aromatic ring's double bonds can be written on either
three of its bonds, a naphthalene's in three ways, and texts and files
have now one, now another. Everything above looks at the bonds, so a
catechin written the other way had its catechol turned over. The layout
therefore reads each such ring in one form, whichever it is given; the
double bonds given stay the ones drawn, and only the places do not follow
them.

- *Which rings.* A bond on a ring of single and double bonds in turn, as
  the core has it (`perception/aromatic.ts` `aromaticForm`), in a ring of
  seven atoms or fewer. In a larger one - cyclooctatetraene, an annulene,
  the bridge of a phane - a double bond is cis or trans, or its place makes
  another isomer, and it stays where it is given. A tetrapyrrole's ring is
  read so too (*Rings of rings*).
- *Which are left as given.* A ring that is itself with its double bonds
  the other way, turned over in a line through two of its atoms - a phenyl,
  a para ring, what is either side of the line alike and bonded to nothing
  else: either way of writing it is the same molecule, atoms alike
  exchanged, and nothing need be asked.
- *Which form.* The atoms by their ranks with those bonds alike, the first
  paired with the first it can have. No double bond goes on a bond the ring
  shares with a small ring that is not aromatic, where that can be: a ring
  with a double bond of its own is drawn flat, and one with a benzene ring
  on it takes the shape its solid has, so triptycene's cage is a boat
  however its three benzene rings are written.
- *Atoms alike but for those bonds* - a 3,5-xylyl's two methyls - go
  where the form has its bonds as they are given, and else by the order of
  the structure as given, so which bonds of a drawing are double is the
  same in any order of the atoms.
- *An axis's wedge* goes on a single bond of the bonds given: where the one
  the layout chose is a double one there, on the other ring bond of that
  end, with the mark that says the same axis (`axesOnSingle`).
- *Folding a drawing toward a shape* and *laying out a part* read the same
  form.

Not read as one: a charge written on another atom of the ring (a
tropylium's, an unsymmetrical imidazolium's), two tautomers, and rings that
alternate only through a ring of more than seven.

The benchmark's measure reads a drawing the same way however its atoms
are listed: in a bridged system it reads every ring as small as one of
its smallest set, not the set alone - quinuclidine has three
six-membered cycles, and which two make the set goes by the order of the
atoms. Its rings' shapes too: in such a system drawn flat they are read
as the smallest set that fits the drawing best (shortest first, then the
most regular, each kept where no sum of those kept gives it), not as the
set the atoms' order gives. So too does Clean-up read whether a ring
system is a cage, and which part of it is its cage: from every smallest
set of its rings, not the one it was given. It is a cage only where each
set reads it as one (paeoniflorin's six-membered ring is one of three,
and in one set all its rings are bridged, in the others not), and its
cage is the atoms every set has in it (ibogaine's isoquinuclidine: its
seven-membered ring shares three atoms with one of the cage's three
six-membered cycles, and is fused on a side of the other two). And so it
chooses which set a bridged system is drawn from: laid flat, which rings
come out regular and which arc round a bridge goes by the set it is laid
out from, so it is laid flat from each set in turn and drawn from the
one whose drawing reads best - by a measure that reads every set's
rings, not the one it came from - the canonical rank deciding only
between drawings as good. Ibogaine's isoquinuclidine laid from one pair
of its three six-membered cycles crowds its bonds out (18.98 by
`flatCost`, with their room); from either other pair, 2.45 and 2.50 -
still a bond crossing another by its N, so that its cage in perspective
is drawn instead, as the whole drawing reads better. At most eight sets
are tried, those whose rings are bridged across one another least where
a system has more. A cage is not: it is drawn from its solid, which
reads the same from every set.

## What a good drawing is

A structure drawing is read, not looked at. A chemist should take in its
skeleton and its stereochemistry at once, and read it the way everything
else on the page is read: left to right. Four aims follow, in order of
priority - a later one never buys itself at the cost of an earlier one:

1. **Nothing hidden.** No atom on another - nor, in a complex, inside a
   small ring not its own (a Cl inside a cyclohexyl) - no bond through an
   atom or across another bond, no label crowding a label - an OH's H as much as
   its O, with a space between labels side by side - and no bond between
   two labels covered by their letters (a Pd and an NH a bond apart at a
   slant, the d reaching along it to the N).
2. **Every part in its standard shape.** One bond length; rings as regular
   polygons; chains as zigzags; the bonds round an atom evenly spread.
3. **Square to the page.** Bonds on a lattice, as far as the skeleton
   allows.
4. **Read in order.** The drawing runs left to right along its main axis,
   and the parts one looks for are where one looks for them.

## 1. The lattice

Text runs horizontally, so a chain - the part of a structure that is read
along - runs horizontally too, as a zigzag of bonds at +30 and -30 degrees.
Every bond at an ideal angle to those lies at 30 + 60k degrees, so that is
the lattice: bonds at 30, 90, 150, 210, 270 and 330 degrees. A six-membered
ring on it has two sides upright, and a ring substituent leaves it along
the lattice too. Everything below keeps to this one lattice.

Rings that cannot lie on it - five-membered rings, rings of seven and more
- are set so that they are symmetric about a lattice direction: fused to a
six-membered ring along its shared side, or with their apex along the bond
they hang from.

## 2. Shape

- **Bonds**: one length throughout. A bond is stretched only as the last
  way out of a clash (section 5), and never in a molecule with two large
  rings drawn as one ring and a bridge across it, but for the ring's own
  bonds chosen for room (below).
- **Rings of three to eight**: regular polygons; a four-membered ring a
  square with its sides level and upright (a beta-lactam, an oxetane).
  An eight-membered ring is the one of these that can hold a trans double
  bond, which a regular octagon would draw cis: one end of that bond is
  dented in, across the line between its neighbours, so the ring atoms
  either side of it fall on opposite sides ((E)-cyclooctene). The end
  dented is one in no other ring, with the less hanging from it, and never
  beside another dent.
  Rings fused to each other share a side exactly; a ring fused on two
  sides or more at once (as in pyrene) takes the positions its neighbours
  already fix. Where those cannot make it regular - a five-membered ring
  hemmed in by others, morphine's furan, acenaphthene's - its shape comes
  before its bond lengths: the rest of it goes where the regular polygon
  best fitted to what is fixed puts it, a little larger than the others
  if it must be. A ring system whose rings still come out bent (strychnine)
  is eased toward rings of their own shape, its bonds giving first. Two
  rings fused on neighbouring sides of a third meet at the atom the three
  share, closer than their own angles leave room for - saxitoxin's two
  five-membered rings beside its six: each is drawn whole, on its own side,
  and the gap between them opened by the same easing, never one of them
  squeezed flat against the other's side. So is a gap that leaves what
  hangs from its two sides no room: two atoms each with a bond out of the
  system, beside one atom they share, under 0.8 of a bond apart - three
  five-membered rings round one atom leave 36 degrees, 0.62 of a bond,
  between two of its neighbours (bilobalide's C4 and C9, whose groups
  crossed each other's). Eased, they are 0.85 apart.
- **Macrocycles** (nine and more): a chain closed on itself, drawn as one:
  two zigzags, one above the other, joined at their ends, every angle 120
  or 240 degrees - never round. At every corner a substituent takes the
  wider, 240-degree side, as on any zigzag: outside the ring where the
  corner points out, inside it where the corner points in, which is why a
  macrolide is drawn with groups inside its ring. The atoms carrying the
  larger groups take the corners pointing out, and the shape is chosen,
  among the few that lie well, for the room it leaves inside. How large a
  group is can be weighed two ways - by the group, a methyl as much as a
  short chain and a little more for each atom on, or by the atom, a chain
  by its length - and where the two set the ring's atoms on a shape
  otherwise, each is grown and the drawing that reads best kept:
  tacrolimus's allyl, weighed by the group, went in for its C=O and a
  methyl, and ran across the ring's inside by its methyl's hashes. A ring fused
  on its side sits where the shape turns (both ends of that side corners
  pointing out), a ring it runs through at three atoms stands outside a
  corner pointing in, and every double bond in it keeps its cis or trans:
  a cis one at a corner, a trans one along a zigzag. Where none of the
  shapes offered has corners and zigzags at the places two of them need
  (a cyclohexadecadiene's, a bond apart), the shapes of the size that lie
  less well are looked through, best first and each once, those with a
  dent or two among them (two turns inward together, for rings of up to
  24), and the best few that keep them all are offered instead; for an
  odd ring, the rings one larger, each drawn together where that eases
  best of the places that keep them. Where no shape of the size keeps
  them - double bonds all cis, more of them than a zigzag closed on itself
  has corners for: ethyl 1H-azonine-1-carboxylate's four in nine atoms,
  cyclononatetraene's, all-cis [10]annulene's five - the ring is drawn as
  a regular polygon instead, every bond of which is cis, and laid out as a
  ring of three to eight is: fused on by a side, its groups outside it. A
  side another ring is fused on counts there as one more cis bond (a
  benzene on the side of a cyclononatriene, whose three alone a zigzag of
  nine keeps). A ring with a trans double bond, or with cis ones a zigzag
  keeps - a cyclononene, a macrolide, a cyclic peptide - is a macrocycle,
  and so is one bridged across another ring, all cis or not. A macrolide
  has its ring ester on the left - its carbonyl carbon and its ring O each
  left of the ring's middle - at the upper left or the lower left as the
  rest of the drawing has it (*A macrolide's frame from its ester*,
  section 4). Of the ways of fitting the ring to its shape that put the
  heavy groups outside, the one that sets the lactone at the same place
  on every shape, the ring the same way round from it, is taken
  (`lactoneAway`): a fit only - which way round the drawing lies on the
  page is chosen after, by its frame. An odd macrolide with no other ring on
  two of its atoms (azithromycin's fifteen) is offered, beside those
  shapes, outlines found for its own atoms as a cyclic peptide's odd ring
  is (*A macrocycle by its class*, below): one atom shorter on the
  lattice, closed by bending at four atoms (or five), the rest at 120
  degrees, its groups pointing out wherever they can (Brecher 2008,
  GR-3.3.2, GR-4.2.7) - a group at a corner pointing in costs its heavy
  atoms, up to twelve, a C=O one - lying wide, about half as tall as it
  is wide. None is offered that turns its lactone's C=O into the ring or
  breaks a double bond's cis or trans, each weighed by its turns as it
  closes. The best three, each turned half round or mirrored to fit the
  lactone as the shapes are fitted, are grown with the shapes, and the drawing
  that reads best kept: azithromycin's ring is bent at four atoms where
  its shapes leave thirteen angles off 120. An even macrolide keeps the
  shapes alone (erythromycin's form: *A structure from a plugin*), and so
  does one with a ring fused or bridged on it (brefeldin A's cyclopentane,
  tacrolimus's pyran), where the shapes turn as that ring wants (*A small
  ring on a macrocycle's path*, below). A ring of up to fifteen, seven bonds a
  side at most, is as tall as it is wide whatever its shape, and lies as
  that puts it. One that runs through a block of rings fused to each
  other - rifampicin's ansa chain through its naphthofuranone - starts
  from the block, drawn regular, and is a chain drawn round from it, as an
  ansa bridge is: each of its double bonds cis or trans as given - those
  at its two ends too, read by the block's atoms it is bonded to, and kept
  so when the chain is eased to close - and round the side that shuts in
  the smaller of the groups on the block (its OHs, not its hydrazone and
  piperazine).
- **A small ring on a macrocycle's path**: a macrocycle of twelve or more
  that runs through a ring of eight or fewer - a tetrahydropyran across
  three of its atoms, C-O-C - or has one fused on a side keeps that ring
  regular and convex by the corners it turns there (`ringClasses.ts`
  `cornersHeld`). The middle atom of the three points into the
  macrocycle, so that the ring stands outside it in the room that corner
  leaves, and the two either side point out, the ring's next bonds clear
  of the macrocycle's; both atoms of a side a ring of five or more is
  fused on point out (a ring of three or four fits in the room a corner
  pointing in leaves, and holds none: natamycin's epoxide).
  Turned the other way at the middle atom, the ring is bent in there - its
  O drawn inside its own ring, an angle of 240 degrees - or squeezed
  inside the macrocycle. Where a way of fitting the macrocycle's shapes
  turns such a corner the other way, only the ways that turn them all as
  held are kept (`ringSystem.ts` `macrocycleVariants`); and where each of
  those turns its lactone's C=O into the ring, or none is left, outlines
  found for its own atoms with those corners held join them
  (`heldOutlines`), its groups pointing out where they can as an odd
  macrolide's do: on the lattice where a ring of its size holds them all,
  an odd one closed off it as an odd macrolide's is, and an even one the
  lattice holds so only where its outline touches itself at one place -
  two of its atoms a bond apart, not bonded - opened there by bending it
  at four atoms it does not hold: the sides either side of that place
  turned about their far ends, the run between them carried along
  unturned, so that a ring on that run keeps its place on the lattice,
  until the two atoms are a bond and a half apart, read as a gap and not
  as a bond left out (`outline.ts` `openedAtFour`); one the lattice
  cannot hold at all is found two atoms longer on it and closed at both
  gaps by bending four of its atoms (`outlinesOpenedTwice`).
  An atom whose corner is held never bends, so the small ring keeps its
  polygon and the macrocycle takes the difference at its bare atoms, as
  angles off the lattice there: a ring's shape comes before the
  macrocycle's lattice and its bond lengths. A macrocycle drawn as a chain from a block of
  rings it shares three atoms with holds the same corners as the chain
  is searched, a way that turns one the other way costing as much as a
  double bond's cis or trans broken (`placeChainRun`); a way that leaves
  a stereocentre of four bonds at either end of the run with them all on one side
  of a line through it - a long bond across a cage among them - where no
  wedge on it would read, costs the same. Sirolimus's pyran,
  bryostatin 1's and halichondrin B's tetrahydrofuran were drawn bent in
  so, and the pyran fused on halichondrin B's side crushed; tacrolimus's
  ways already turn its pyran's corners so and are kept as they were.
  Bryostatin 1's three pyrans are held only by an outline that touches
  itself, its C-3 a bond from C-24, and opened there it is drawn as it is
  usually drawn, turned over left to right to keep its ester on the
  left: about as wide as it is tall, the two pyrans joined by their CH2
  side by side along the top, the third along the bottom, the E-alkene
  and the gem-dimethyl carbon down the right, four atoms bent off 120
  degrees where seven were. A pyran held so is part of the macrocycle's
  outline, its O facing into it whichever side the pyran stands on: it is
  not read as a sugar's ring seen from above, which would want its O at
  the top (`layoutMetrics`: `readingOrder`). A
  ring of nine to eleven sharing three atoms with a smaller ring is a
  bridged pair of rings, drawn as one (below), and holds none. A ring of
  five or six left out of shape all the same is counted as a fault
  (*LAYOUT-2D-TUNING.md*, *The measure*).
- **A large ring's C=O out** (`carbonylsOut.ts`; `engine.ts`
  `carbonylsLaidOut`): a ring of nine or more that is no cyclic
  peptide's (fewer than two residues on it) and has a C=O on it is drawn
  as ever first. Then, where most of its C=O point into it, the molecule
  is laid out again in an outline found for the ring with fewer of them
  in: an O inside a ring stands among the ring's own bonds and takes the
  room it is read by. What is asked, in this order:
  - *Is it asked for?* Only where more than half of the ring's own C=O lie
    in it as drawn, or a double bond of the molecule is drawn cis where it
    is trans, or the other way. Tacrolimus, ascomycin and pimecrolimus
    have three of four in, griseoviridin two of the two on its ring of
    twenty, laulimalide its one; bafilomycin A1's is out, but one of its
    double bonds was turned, no outline of its ring on the lattice keeping
    all four. One C=O of several is not worth another outline of a ring
    the eye knows: tylosin (one of two), oligomycin A (one of three) and
    sirolimus (one of five) are drawn as they were, and so is
    erythromycin, which has none in.
  - *Which outlines are there?* (`ringClasses.ts` `carbonylsOutOutlines`.)
    Found for the ring's own atoms as an odd macrolide's are, a C=O
    pointing in costing more than anything but what is held: its double
    bonds' cis and trans, and the corners the small rings on it need (*A
    small ring on a macrocycle's path*, above). A methyl or an OH in costs
    little, a longer group three times that, told by its first atom alone
    and never by its length, so that tacrolimus and ascomycin, an allyl
    for an ethyl, come out alike. An odd ring is closed at every gap in
    turn; an even one stays on the lattice, and is opened off it only to
    set a double bond right.
  - *Which of them can come to anything?* Told by the outline alone,
    before anything is laid out on it (`mayBeBetter`): the conditions
    below, as far as the ring's corners tell them. Most that come to
    nothing are refused here.
  - *Is the finished drawing better?* The molecule is laid out in those
    left, at most six, the best first, and the first is taken whose
    drawing (`betterForCarbonyls`) has a double bond more as given, or as
    many and fewer C=O in the ring, with none of these worse: the O nearer
    than 0.95 of a bond to a ring atom; the ring's room (at least 95 % of
    it); its deepest dent (a tenth of a bond is let go); the labels in the
    ring; a group with a label further out than an OMe's newly in it
    (josamycin's CH2CHO); how even its bonds are; and the faults a reader
    counts (`readerCounts`). If none is, the drawing stays as it was, to
    the coordinate.
  The 95 % rests on one compound: meridamycin's ring of 27 has two of its
  three C=O in, and every outline with one fewer in is narrower, 84 to 93
  % of the room. In the rings that take a new outline the room is the same
  or more. A ring laid out anew has its ester at the lower left where that
  costs little (`lactonesLow`; *A macrolide's frame from its ester*,
  section 4), the ring O above the C=O, as erythromycin's. A C=O left in
  is one the ring's double bonds and small rings leave no place for:
  tacrolimus keeps one of its four in, its pipecolate's amide.
- **A macrocycle gives to its small rings where its drawing has a fault,
  and only there**: a macrocycle on the lattice has 120 degrees at every
  atom, and a small ring on it is fitted to that - a tetrahydrofuran it
  runs through is 12 degrees out of shape there (ivermectin's), up to 19
  on an odd ring of thirteen. A reader takes that
  for a regular ring, and the drawing stands upright, so it is kept. Where
  the finished drawing has a fault a reader cannot miss (`engine.ts`
  `ringFaults`) - a ring of five or six that has lost its shape, more than
  30 degrees out (`RING_ANGLE_LOST`), an atom on another, a centre or a
  double bond not as given, two bonds crossing that are not both of one
  cage (`cagesOf`: small rings bridged to one another, whose bonds cross
  whatever the macrocycle does) - it is
  laid out once more with the macrocycle giving to its small rings
  (`LayoutInput.largeRingGives`), and that drawing is kept only where it
  takes such a fault away and is no worse on any other (`givenWay`).
  Two pyrans two atoms apart on a ring of fifteen are one of them bent in
  by 58 degrees on the lattice, and both regular so. How it gives:
  - *Its ways* (`ringSystem.ts` `smallRegular`): the macrocycle takes the
    angle a small ring sets (`ringClasses.ts` `anglesOwn`) - at the middle
    atom of three it runs through, the ring's own, 108 degrees in a
    tetrahydrofuran; at an atom between two small rings fused on
    neighbouring sides, what the two leave, 132 outside a five and a six;
    at an atom that two small rings share and nothing else - a
    spiroketal's, the macrocycle running through both - half of what the
    two leave, 60 degrees beside two pyrans, the gap between the two on
    the far side as wide. On the lattice the macrocycle has 120 there, and
    one of the two pyrans is bent in: aplysiatoxin's, goniodomin A's, both
    pairs of spongistatin 1's; and where the two are fused on neighbouring
    sides instead, one is drawn over the other: a spirolide's six and its
    imine's seven.
    A way that has each within five degrees is kept; any other is closed
    again with every corner turned as it was and those angles given
    (`closedRound.ts` `closedAgain`), or left out where it does not close
    so: every bond of one length, and as few
    of the other atoms as close it bent off 120 degrees, each within 108
    to 135 where it can be. An atom between a corner held pointing out and
    an atom that bears a ring or a group keeps at least 120 degrees, and
    its two neighbours at most 120, so that what the two bear does not
    lean together. Where no way holds the corners with every double bond
    as given, the whole ring is closed from nothing but those
    (`closedHolding`, `closedWhole`), and joins the ways tried. Several
    corners off the lattice leave a walk on it far from where it began:
    where too few ways close, those that end as far off as five bonds are
    closed too (`GAP_WHOLE`).
  - *Its run from a block of rings* it shares three atoms with, as
    halichondrin B's from its caged ketal (`placeHeldRun`,
    `closedBetween`): walked on the lattice from one end of the block to
    the other, set off straight or turned 25 degrees either way, and
    closed exactly on both. It costs what any outline costs, with each
    atom of the block it would go round. The most rings carried on a six
    fused on a side of the run stand point up, as the block's own six
    does - and where there is no such row, a six the run goes through,
    eribulin's tetrahydropyran - unless the run would be bent much further
    for it (`ASKEW`). A
    way that leaves a stereocentre of four bonds at either end with them
    all on one side of a line through it, where no wedge on it would read,
    is never taken. Where no chain closes so, the run is searched as it is
    without.
- **A cage in a macrocycle is drawn as the cage is alone, where the
  drawing has a fault otherwise** (`cageInRing.ts`; `engine.ts`
  `cageAsAlone`): halichondrin B's ketal of four rings with the pyran
  fused on it, a trichothecene's rings in verrucarin A. Drawn as one
  system with its macrocycle, such a cage had to follow the macrocycle's
  outline: a bond of it 2.9 long across the drawing, atoms of it on top
  of others' labels. Alone it has a drawing of its own - laid flat with
  its bridges inside its outline, or from its solid (both below) - and a
  reader knows it by that one. So where the
  finished drawing has a fault (`faultsSeen`: what `ringFaults` counts,
  and a label on a label or on a bond), the molecule is laid out once more
  this way, and that drawing kept only where it is no worse on any count
  and better on one (`clearlyBetter`). Sorangicin A's and pectenotoxin 2's
  cages, flat with no fault, stay so. How it goes:
  - *The block* (`cageBlock`): the system's one macrocycle is cut open at
    a single bond as far from its small rings as there is, between two
    atoms neither of which is a stereocentre or in a small ring; the cage
    and the small rings joined to it are then a system of their own. A
    system of two macrocycles, or one with no such bond, is drawn as
    before.
  - *Its drawing* is what `layoutSystem` gives that system, by the rules
    every cage is drawn by, its marks and its depth with it; and the
    macrocycle is closed round it as a run from a block of rings is
    (above). The whole system is then turned and turned over as a flat one
    is, by what hangs from it: halichondrin B's cage lies on the left, its
    long chain running to the right. One with its cage laid flat is not
    turned over, that cage having a side to be seen from, and stands as
    the cage's fused rings do, on the lattice.
  - *Its side*, where it is drawn as its solid (`clearerSides`): where two
    bonds of the cage or more pass
    behind others as it is drawn alone, the other sides of its solid
    (`cage.ts` `cageSides`) with every centre as given are looked at, and
    those with the fewest such bonds offered, the measure of the whole
    drawing choosing. So two such cages that differ by a group, each seen
    from another side for it alone, are seen from the same.
  - *Its forms* (cageForms) are not looked for where one of its rings has
    seven or eight atoms: such a ring takes none, and the search took
    longer than all the rest.
- **Two small rings and a macrocycle at one atom**: where an atom is in
  a macrocycle and in two small rings that share a side - a
  cytochalasan's isoindolone, its six on a side of the ring of eleven,
  its lactam meeting that ring at one atom - the small rings are drawn
  first, regular, on opposite sides of the side they share, as they are
  drawn alone; the macrocycle is then closed round from the side it has,
  and any other ring placed after (`ringSystem.ts` `roundFromSmall`,
  `closedRound.ts`). A ring of six and one of five leave 132 degrees
  outside them there, two sixes 120, and the macrocycle's own angle
  takes half to two thirds of that - 60 to 90 degrees, which no ring
  closes with on the lattice. So the rest of it is walked on the lattice
  from that side to an end near its start, each atom turned as its
  double bonds, its groups and any other ring on it want (as an outline
  held for its rings is, above), and the walk closed exactly, each bond
  the length of the others: bent the least that closes it and keeps
  atoms three bonds apart or more 1.2 of a bond from each other where it
  can, then at fewer and fewer atoms, a bend between 108 and 135 degrees
  costing little and past them by the degree (GR-3.3.2), a trigonal atom
  kept near 120. The best four ways are grown with what hangs from them
  and the drawing that reads best is kept, one with a group pointing
  into the ring only where every other has a fault. The two groups
  either side of the gap - the lactam's C=O and the group on the
  macrocycle's next atom - would lie on each other on their own lines,
  and are turned apart alike, by up to 39 degrees each, until their
  first atoms are 0.95 of a bond apart. Started from the macrocycle's
  shape instead, its corner of 120 degrees there left the lactam no
  room, and it lay flat on the bond it shares. A system with two small
  rings each on a side of the macrocycle (an avermectin's
  hexahydrobenzofuran), where the corner they share is the macrocycle's
  own, is drawn from the macrocycle's shape, and so is a system with two
  macrocycles; in any system with a macrocycle a small ring fused on one
  bond is never squeezed flat on it (`placeRun`: an arc whose bonds come
  under three quarters of their length loses to the ring's regular one,
  which then overlaps what it must).
- **A macrocycle by its class**: a macrocycle is read as a cyclic peptide
  or depsipeptide (three residues or more with their alpha and carbonyl
  carbons on it: gramicidin S, valinomycin, enniatin B), a crown, a
  macrolide, or none of those (`ringClasses.ts`). A cyclic peptide's ring
  is drawn from outlines found for it on the lattice (`outline.ts`): every
  closed walk of its size whose corners are 120 or 240 degrees is weighed
  by what its atoms want, and the cheapest found exactly. Its side chains,
  and every other group on it, stand outside (Brecher 2008, GR-3.3.2: as
  many substituents outside as can be): a group at a corner pointing in
  costs its heavy atoms, up to twelve, and a side chain more again, so it
  is always out. Its C=O follow the shape, pointing out only as a slight
  tie-break, and of shapes alike the more symmetric comes first (enniatin
  B three-fold, its six C=O all in); of even rings, those that bring the
  fewest C=O's O near a ring atom are kept first. An amide lies along a
  zigzag where it can. A ring fused on a side (a proline's) keeps both ends
  of that side pointing out, and a double bond keeps its cis or trans. An
  odd ring is drawn one atom shorter on the lattice and closed by bending
  at four atoms, a proline's N or alpha carbon first, then a bare atom,
  then a C=O's carbon, the rest at 120 degrees. The four go wherever they
  leave the fewest of the ring's bonds off the grid, each run between two
  of them set back on it as far as it can be: often a short stretch eased
  together, not four bends spread round the ring that turn most of it
  off. Four bends can never all lie within 108 to 135 degrees on an odd
  ring - they share the 60 degrees the one atom left out owes, and only
  four at 135 add up, which do not close - so one or two lie a few degrees
  outside, never more than eight where a closure can keep them so near.
  Where the outlines offered include one that four bends close only
  pressed to that limit, a bend of 100 degrees, each lattice ring offered
  is closed at five atoms instead wherever five keep every angle within
  108 to 135 - five can share what the atom left out owes, each turning
  45 to 72 degrees - and the pressed one is left out where another keeps
  the ring's groups and C=O pointing out as well (microcystin-LR: five
  bends, from 127 to 135 degrees). Rings that four bends close short of
  that keep their four, and so does one whose five bends would turn a
  group into the ring (teixobactin: two of its C=O). One of fifteen atoms
  or more is first asked for with no dent (*An odd ring's pair out*,
  below), and closed so only where it has none such.
  An atom a tail leaves from is kept off the bends, its ring bonds on the
  lattice, and outlines that send the tail out sideways, not up or down,
  are offered first. The three best outlines are each grown and the
  drawing that reads best kept. Two rings of nine or more sharing a path
  are drawn as one ring and a bridge (*Two large rings sharing a path*,
  below); any other ring sharing three atoms or more with another of nine
  or more keeps the shapes it has and the steps every ring has, as do
  macrolides and the rest but those below.
- **An odd ring's pair out**: an odd ring cannot turn out and in by turns
  all the way round; somewhere two corners side by side point the same
  way. Pointing in, they dent it, and push what they carry at the far
  side. A cyclic peptide's odd ring of fifteen atoms or more has those two
  point out (`oddOutlines`, `pairOut`), and is chosen in a plain order,
  each thing only among the rings alike in all before it: a ring fused on
  a side and a double bond's cis or trans kept; every group but a C=O out;
  no two corners side by side pointing in; the atom a tail leaves from on
  the lattice; each bend within 100 to 143 degrees; the fewest C=O whose O
  would stand nearer than 0.95 of a bond to an atom of the ring
  (`O_NEAR`); the fewest C=O pointing in; and last its bends, the bonds
  they leave off the grid, its amides' zigzag and its area, weighed as for
  any odd ring. It is read as closed, since closing it can turn over an
  atom beside the one left out, and that atom is tried at every place in
  the ring, for it decides where the two can stand. Four atoms bend, and
  five only where no four keep within 100 to 143 (polymyxin B1, bacitracin
  A). So destruxin A has four of its six C=O in where it had five, isariin
  none, polymyxin B1 one, its chain running straight on into the ring.
  - Where the groups leave no such ring it is closed as any odd ring:
    ciclosporin's eleven residues, each with a side chain and seven with
    an N-methyl, and microcystin-LR's. One of thirteen atoms always is: in
    so small a ring the N-H's then pointing in all face each other.
  - Virginiamycin S1's has one bend of 156 degrees: no four or five keep
    its groups out and the two corners out within less.
  - An O written into an N-H across the ring is a fault whatever the count
    of C=O in: a ring of fifteen atoms with two N-methyls has one or two
    more of them in, each O clear. It is read on the outline, each O a bond
    out on its carbon's bisector; clearing labels afterwards can still
    bring one nearer.
- **A crown, and a bare ring of twelve or fourteen**: a crown (three O, N
  or S or more on its ring, each bare and three bonds or more from the
  next) is drawn from one outline, its units read by those atoms alone:
  every O, N and S points into the ring, and the ring is the same at each
  unit. Where a unit is a sixth, a third or a half of the ring it lies on
  the lattice (18-crown-6, its six O at the six inner corners); where no
  lattice walk repeats so - 12-crown-4's four units, 15-crown-5's five,
  21-crown-7's seven, 24-crown-8's eight - each unit keeps its corners
  and every angle is eased off 120 degrees by the same few degrees, so
  that each unit turns alike and the ring closes on itself (never past
  108 or 135 degrees). A ring fused on a unit's C-C counts as part of the
  plain crown (benzo-15-crown-5 as 15-crown-5). The crown is then stood
  on a mirror line: a ring fused on its side at the left
  (benzo-15-crown-5's benzene; dibenzo-18-crown-6's, left and right),
  else the rarer of its O, N and S at the bottom (an aza crown's N), else
  an O at the top. A cryptand is drawn as one ring with a bridge across
  it (*Two large rings sharing a path*, below). A bare ring of twelve or
  fourteen carbons - single bonds, nothing on it but H, on no other
  ring - takes the preferred outline for its size, stood upright with one
  atom alone at the top: twelve in three lobes, fourteen a cross of two
  halves alike. Bare rings of other sizes keep the shapes they have.
- **Symmetry made plain**: a molecule symmetric in its structure is drawn
  so that its symmetry shows, by one general rule and no templates
  (`engine.ts` `symmetryShown`, `symmetryCopied`). Two parts alike - the
  far sides of two single bonds outside any ring, eight heavy atoms or
  more each, the same atoms, bonds and configurations, each no more than
  half the molecule: actinomycin D's two lactones, the two aryls on
  an NHC - are drawn as each other's mirror image in the line halfway
  between the bonds they hang by, where the rest is drawn symmetric about
  that line; or as each other's copy turned half round that point, where
  the rest is drawn so. Each part in turn is drawn again as the other's
  image, a bond on its way to its first ring turned over or drawn longer
  as untangling may, and the one that clears the rest best kept; the
  drawing is then turned with that line upright, the parts above, unless
  turning puts a label on something. **A long chain's lie comes first**
  (`longChains`: eight carbons or more in no ring, one after another;
  where there are none, eight heavy atoms, as in a polyether). A molecule
  with one whose two parts are drawn as each other's image already, by
  mirror or half turn, is left as it is: a level zigzag of an even number
  of carbons is its own copy turned half round, never its own mirror image,
  which would fold it at its middle - hexadecane, its 1,16-diol, squalane,
  a dialkyl disulfide - and two chains level side by side (a
  1,2-dialkylbenzene) are not stood on end. Which O of an acid is its =O is
  not asked there: a diacid keeps both its C=O up. Where the parts are not
  drawn so yet and either image can be had, the half turn is taken if each
  long chain lies level in it (1,20-diphenylicosane, the ends of a long
  diol's two silyl ethers), else the mirror image (squalene, whose chain
  bends). A large ring (twelve or more) the
  same all round - gramicidin S's two halves, valinomycin's, enniatin B's
  and beauvericin's three repeats - whose ring is already drawn the same
  at each turn or mirror the molecule allows has the groups hung on it
  drawn the same at each repeat, copied from the one drawn best. None of
  this is taken where it would cross more bonds, bring more atoms near
  each other, open an atom's bonds to more than 150 degrees or fold them,
  add a fault, crowd a label, or turn a double bond's cis or trans; the
  wedges are chosen afresh from each centre's configuration, so a
  mirrored part's are its mirror image's. A ring of sugars (a
  cyclodextrin) keeps the sugar rule, and a part drawn by a rule of its
  own - a cage, a chair, a pi system on a metal - stands as that rule puts
  it.
- **Rings of rings**: a macrocycle that is rings strung together and
  nothing else - a porphyrin's pyrroles, a cyclodextrin's glucoses, each
  linked to the next by an atom or two - is set round a circle, each ring
  it runs through regular and outside it, the macrocycle running along the
  side of each that carries fewer groups where two are as long (the
  groups on that side face into the circle: a cyclodextrin's CH2OHs
  inside, its secondary OHs out). A tetrapyrrole - porphine, a
  porphyrin, a chlorin such as chlorophyll's: four pyrroles, each with
  its N on the ring of sixteen, each linked to the next by one atom - is
  a square instead, by the maintainer's ruling: a pyrrole at each corner,
  its N on the square's diagonal pointing in, as the N of a ring that
  holds a metal are drawn (Brecher 2008, GR-4.2.7), and each link at the
  middle of a side, one bond from the two carbons it joins: 131.6 degrees
  at each link, and outside its pyrrole each carbon beside an N 123.2 on
  the N's side and 128.8 on the other. A ring fused on at a link
  (chlorophyll's ring E) is set
  at the bottom, by the lower right corner; with none, the square stands
  with its acids at the bottom (heme's two propionic acids hang down): an
  acid's carbon, or an ester's or an amide's, that a chain of carbon
  holds to the ring, whatever heavier group the ring has besides (heme c's
  two cysteines, each on by an S; heme a's long chain). Of the ways as low
  in that, with the weight of all the groups off its rings at the bottom;
  and of the ways as low, seen from either
  face, as its groups read clockwise from the left place of the upper left
  pyrrole: at the first place where two ways differ, the one with the
  lighter group there. So haem b, a coproporphyrin and a uroporphyrin have
  pyrroles A, B, C and D in turn clockwise, as they are numbered, A's own
  position 2 at the left. A metal given as an ion of its own
  (chlorophyll's Mg2+, heme's Fe2+) is set at the middle of the four N,
  and no bond is added to it. A side of six atoms or more off its rings,
  with no ring of its own (chlorophyll's phytyl ester), is laid along its
  longest path as a regular zigzag, every angle 120 degrees, on from its
  first bond and its groups on its atoms' bisectors: of the two ways it
  can start, those that bring nothing nearer the rest, cross nothing more
  and keep each double bond along it cis or trans as it was, the one that
  hangs furthest down. A metal bound to the N - a zinc porphyrin's, a
  haem's, a chlorophyll's, a phthalocyanine's (its links N) - changes
  nothing of it, however its bonds are drawn, plain, lent (`->`) or some
  each way, and with two of the four N bound or more: the same square, the
  metal at its middle, each bond along its diagonal, 1.51 bonds long
  (`metalInSquare.ts`; a silicon or a phosphorus bound to all four, the
  same).

  *One drawing of one compound* (2026-12-27, `tetrapyrroleForm.ts`). The
  double bonds of such a ring can be written in several ways - a haem's in
  twelve, on any two of its four N. The layout reads one of them whichever
  it is given, as it does an aromatic ring's (above, *One drawing however
  the double bonds are written*): the drawing is the same, its bonds stay as
  they were given, and where the ring is alike all round (porphine) they are
  in one place in it whatever order the atoms came in. Whether a label
  inside the ring has room is asked with the ring's bonds single, for the
  same reason.

  *What hangs from the square* (`tetrapyrroleGroups.ts`) - a haem's acids and
  vinyls, a uroporphyrin's eight acids; a group of six atoms in a row or more
  is a long chain (above) - can lie two ways, turned over in the bond that
  holds it, and which is chosen for all of them together, each acid's C=O
  the upper of its two: first nothing
  within 1.5 bonds of anything else, the H of a label counted; then two alike
  either side of a link each other's mirror image; then as far apart as they
  go. So haem b's two acids turn away from each other, over the methyls beside
  them. Every acid's or amide's C=O at a group's end is the upper of its
  two, as an acid's is elsewhere - all eight in uroporphyrin I and III - and
  goes below only where its OH or NH2 would lie plainly nearer something than
  above (`CLEARER`): one of the eight where all are acetic acids.

  What else the metal holds is drawn so (2026-12-27):
  - *Inside the square* where it has room there: straight up from the
    metal, and a second across from it, straight down, on a metal's bond
    of 1.4. What has the room is what the page's reading of the labels finds
    clear there: a Cl, an oxide's O, an OH, a methyl's bare line; an H2O or
    an H3N has not, its letters lying at a pyrrole's N.
  - *Outside it* else, so that nothing lies over the ring unseen: out by
    the upper side, on one long bond that crosses the ring once, over the
    bond between a link and the carbon beside it, 11 or 16 degrees off
    upright, as long as brings the whole ligand a bond's length clear of
    all there is. It passes no atom nearer than 0.3 of a bond; a phenyl on
    that link, which it would, is turned aside by two degrees (a mesityl's
    methyl there is crossed: turning it clear would tilt the ring). What is
    straight on from the bond (a CO, a cyanide) goes straight on; anything
    else lies as though its bond left square to the side, a pyridine
    upright; the second of two irons joined by an oxide has its square
    upright too.
  - *Two* are across the metal from each other, one with the room inside
    above one without, else the lighter above: Ru(CO)(pyridine) has its CO
    above and its pyridine below, on one line.
  - Which lies in front is not known, and no gap is drawn at the crossing;
    where wedges or a stated arrangement say it, the ring's four bonds stay
    plain and the others are a solid wedge and a hashed one across from it,
    or a solid one alone - the whole drawing seen from behind where that
    is the face it lies on (`chem/shapesLaid.ts` `onSquare`).

  A corrole and a corrin (vitamin B12's), two of whose four pyrroles are
  joined directly, a ring of fifteen, are the same square as nearly as its
  short side lets it, free or bound to a metal (2026-12-27): the four N round
  the middle, each pointing to it, the metal there, the directly joined
  pair's bond one bond long and the other three links as in the square. It is
  its own mirror image across the line through the middle of the short side.
  Each N is 1.37 bonds from the middle: that is where the three links come to
  131.7 degrees, as the square's do. The two N by the short side stand
  36.1 degrees off the line through its middle, the other two 48.0 off its
  far end, where the square has 45. Outside its pyrrole a carbon beside a link
  has 120.2 degrees on the N's side and 131.8 on the other; one of the two
  joined directly 107.9 and 144.1, the angle furthest off in it: with every N
  pointing to the middle no choice of the links' angle brings that below
  143.7, and an N turned 3.5 degrees off the middle still leaves 142.3.
  - *Which side the short one is on.* A corrin's, its two joined carbons
    saturated, at the left, as vitamin B12 is usually drawn: of the two the
    one with more groups above (B12's C1 with its methyl), else what hangs
    from the ring below. A corrole's by the square's rule: the side that
    leaves the weight of its groups, a phenyl's whole, lowest, and the left
    where nothing tells: a bare corrole's and an octaethylcorrole's at the
    left, a 5,10,15-triarylcorrole's on top, its 10-aryl straight down.
  - *What else its metal holds* goes as the square's: inside, straight up and
    straight down; outside, on a long bond, over the middle of the short side
    where that is the upper or the lower one, else 8, 11 or 16 degrees off
    the link there. With the short side at the left the upper and the lower
    link are 168 degrees apart, so two long bonds stand 4 degrees off one
    line at the least. A long bond leaves to the left or the right only where
    there is no room above or below.
  - *A mark beside a pyrrole's C=N* in a SMILES says nothing of that bond,
    which its ring holds cis: a corrin's text as databases write it has one
    for the C=C of the link next to it, and it may read as the other way
    round at the C=N. Neither it nor any other in a ring of seven atoms or
    fewer is asked of the drawing (`smilesInput.ts`); one at an allyl or an
    alkene with both atoms on a metal is, as before.

  A methyl on an N (an N-methylporphyrin's zinc chloride) moves nothing: the
  square, its metal and the metal's other ligand are laid out as without it,
  and it stands inside the square, a bond from its N along the side of the
  square where it has most room, whether that N holds the metal or not
  (`metalInSquare.ts` `methylsInside`). Which corner its N has follows from the
  structure alone. With no metal such a ring is laid as before, and so is one
  whose N bears something larger, and two rings on one metal (a cerium's two).

  **A donor the ring's own chain carries round to its metal** - vitamin B12's
  benzimidazole on its nucleotide, an imidazole on a haem's propionic acid -
  is brought to where the metal's bond reaches it (`tailToMetal.ts`,
  2026-12-27). The ring and all on it are laid without the metal, so the
  chain hangs as in the free compound; then it is folded as a chemist folds a
  chain on paper: turned half round about its single bonds, two groups of a
  phosphate's P changing places, every length and angle as it was, and only
  where that does not serve each angle along it opened or closed alike, by 2,
  4 or 6 degrees. Of the ways it can lie, those serve in which the metal's
  bond crosses the ring once, between a link and the carbon beside it, passes
  no atom nearer than 0.3 of a bond, leaves the donor within 40 degrees of the
  way its ring leaves free, and lies on nothing else; the shortest is taken,
  below the ring before beside it. Another side chain in its way is turned
  about its own bonds, the fewest times that clear it: in vitamin B12 the
  propionamide beside the bond has its O there instead of its NH2. A centre
  turned over has its wedges exchanged, so that it says the hand it said. What
  else the metal holds goes across from that bond, vitamin B12's CN above.
  Where no way serves - the chain on a phenyl of a link, one too short - it
  stays as it hangs, its bond to the metal drawn to it.

  A ligand whose long bond, or itself, would lie over a label, a side chain's
  NH2, takes the next best way that lies over none, where that is at most 1.5
  bonds longer (adenosylcobalamin's adenosyl); else the first.

  A macrocycle with chains between its rings (vancomycin's peptide) is a
  chain like any other macrocycle: where several run through the same ring, that ring is drawn first and
  each macrocycle is a zigzag from ring to ring, turning as a hexagon
  does where it runs through one, so that the ring comes out regular,
  and kept clear of where the rest of that ring will fall, and of the
  two atoms it runs between. The search sets a run's first bond where it
  likes and closes onto its far end where it must, the angles giving
  there; so it starts from the end whose atom has more bonds of its own
  still to place, which need the room the closing would take
  (rifampicin's ansa chain from its ketal carbon, which carries a methyl,
  closing onto the naphthalene carbon of its amide). Ends alike in that
  are each searched from, the better kept. Any macrocycle passing a ring by two ways round as long runs
  along the outer side, whose atoms are in fewer of the system's other
  rings: rifampicin's ansa chain along its naphthalene's free edge, not
  across the junction into the next ring.
- **Bridged systems**: where a ring is fused on a side as well - morphine,
  artemisinin, taxol - the system is drawn flat: the smaller ring of a
  bridged pair regular, the larger arcing round it with the bridge inside
  (taxol's A ring, its B ring round the gem-dimethyl bridge). Where that
  crowds the bridge or stretches its bonds, the fused rings are drawn flat
  and regular as though the bridge were not there, and the bridge is a
  path of bonds across the face of a ring, in front of it or behind it as
  the molecule has it, the bond behind broken where they cross -
  artemisinin's peroxide inside its seven-membered ring. The rings drawn
  flat are looked for among every simple cycle of the system as long as
  its longest ring, not the smallest set's alone, which holds one of
  rings as long by the order of the atoms. Which side is the
  one that shows its stereocentres as given, where the bridge's bonds into
  the flat rings show them: a solid found from how far apart the bonds put
  the atoms can have a ring fusion the wrong way, and morphine's 5-epimer
  had its bridge behind the ring while the wedge it starts with stood in
  front. A double bond on the bridge is drawn cis, its neighbours along
  the bridge on one side of it, as the ring it closes has it (huperzine
  A's C=C, drawn as a zigzag, read trans). The centres on the bridge
  itself show theirs by their wedges: in
  front or behind is a layer, not a place in space. A bridge as long
  as the path it spans is that path set off by a bond, the ring the two
  make the chair or boat it is (a morphinan's piperidine under its B
  ring). A bridge is never closed round an atom of the flat rings with a
  group of its own: huperzine A's three-atom bridge laid round its
  ethylidene carbon left the ethylidene on the bridge; laid across the
  face of the ring, it leaves it room.
- **A one-atom bridge inside its ring**: where one atom bridges a ring of five or six, and the system has a ring more fused onto that bicycle (solanoeclepin A's [2.2.1] bicycle and its oxa-[3.2.1] bicycle, benzonorbornene, tricyclo[5.2.1.0(1,6)]decane), the ring round the bridge, the cycle of the bicycle that leaves the bridge out, is drawn as a regular polygon, the base the rest of the system is fused onto, and the bridge sits inside it, 0.3 of a bond off the line between its bridgeheads, toward the ring's middle (for a ring whose bridgeheads stand across from each other, a 1,4 bridge of a hexagon, toward the side with more room). Of two one-atom bridges across one ring, the barer, the one with fewer bonds of its own, goes inside; the other is on the ring. A bicycle on its own and a cage are drawn as before (norbornane, camphor, adamantane). The bridge is a layer in front of the ring or behind it, as its stereocentres have it, its bridgeheads wedged on their bonds into it, no H drawn at them (but where *Flat* is asked, below: scopolamine has one at each); a bond behind is drawn broken where a bond in front crosses it. A bridge with one group, a ketone's O, sends it straight away from the bridgeheads across the middle of the ring's far bond, on the bridge's side of the ring (in front of that bond with a bridge in front, behind it with a bridge behind), its bond 1.3 long, so that the group stands 0.6 of a bond or more clear of that bond: 0.65 past a pentagon's, 0.73 past a hexagon's. A drawing with a bridge inside that has more faults, or reads fewer stereocentres, than the drawing without one is not kept: the drawing without it is.
- **A macrocycle bridged across a small ring** - a tetrahydropyran bridged
  2,5 by a long chain, a paracyclophane: the small ring regular, the
  macrocycle round it taking the strain (GR-3.3.4). Where its shape, placed
  as it is, crowds or stretches it, it is laid out again from each of its
  rings in turn, each eased, and the one that reads best kept, so long as
  it keeps the macrocycle's double bonds as given. Placed as it was, a
  2,5-bridged tetrahydropyran's chain lay on the ring's O, its bond over
  C2-O, and the wedge went onto that hidden bond (2026-10-29).
- **Two large rings sharing a path** - alpha-amanitin's and phalloidin's
  two rings sharing the Trp-Cys link, romidepsin's depsipeptide and its
  S-S chain, cryptand [2.2.2]'s three chains from N to N: of the three
  paths between the two atoms where the rings part, any two close a cycle
  and the third bridges it. The cycle drawn as the ring is the one its
  class reads best - a cyclic peptide's with the most residues on it, else
  a crown's, the bridge's atoms counted as the ring's own (the cryptand's
  N are then bare) - and the bridge is drawn across its inside, as such
  molecules are drawn (`ringClasses.ts` `acrossOf`). The ring's outline is
  found as its class finds one (*A macrocycle by its class*), with two
  costs more: the bridge's two ends point into the ring - an outline with
  an end pointing out is not kept - and stand about as far apart as the
  bridge reaches laid as a zigzag (`acrossOutlines`). The ring stays on
  the lattice as found: every angle 120 degrees but an odd ring's own
  bends. The bridge is laid inside it on the lattice too, a chain grown
  from both ends, each bond a sixth of a turn from the last, its double
  bonds as given; where the two rings the bridge parts the ring into are
  odd, its halves cannot meet on the lattice, and the atom where they meet
  and its two neighbours bend, about 20 degrees each
  (`ringAcross.ts` `acrossStretched`). Where the ring's inside is too
  small - for the bridge, a ring fused on it (alpha-amanitin's indole) or
  a group pointing in - room is made by drawing the fewest of the ring's
  bonds longer, each straight on along its own direction, never by bending
  the ring: the bonds either side of the bridge's far end, one pointing
  the way it must move or two that sum to it, close the ring onto it; and
  two bonds on one side of the bridge, pointing opposite ways and drawn
  longer alike, move the run of the ring between them clear - each by the
  least that does it, bonds with no group on them first, and none a
  smaller ring is fused on (a proline's). A group of the ring pointing in
  is kept clear of the ring's other atoms and of other such groups as
  well where any outline has room for that, else of the bridge alone. Of
  the ring's outlines, those that draw the fewest bonds longer, then by
  the least in all, crowd least and point fewest C=O in, are tried, three
  ways of laying the bridge across each, and the drawing that reads best
  is kept. Nothing eases the system after: what is fused on the bridge is
  drawn on it as any fused ring is, and every angle and direction of the
  ring and the bridge stays as laid. Every other bond of the molecule is
  one bond long, side chains and C=O included: a group in the way after is
  only turned, never cleared by a bond drawn longer or shorter (`untangle`,
  `roomForHydrogens`, by `ringSystem.ts` `drawnAcross`), a pair of atoms
  nearer than 0.75 of a bond weighing the more in which turn is taken the
  nearer it lies, and no branch point turned open past 150 degrees.
  Measured: alpha-amanitin and phalloidin draw four of the ring's bonds
  longer, romidepsin three, the cryptand two, and no other bond off one
  bond by more than 2%.
  Two large rings sharing one atom or two (spiro, or fused on a bond), and
  a pair one of which a smaller ring runs through (vancomycin's, strung
  through its benzenes), are not read so.
- **Cages**: a system whose rings are all bridged, each sharing three atoms
  or more with another (norbornane, camphor, tropane, quinuclidine,
  adamantane), or a polyhedron (cubane: drawn from its own faces, below),
  is drawn in perspective, as the solid it is. Whether two rings are
  bridged (`sharesThreeAtoms` in `src/lib/chem/perception/rings.ts`),
  whether rings are bridged as a set,
  whether a system is a cage, and which part of one is its cage core
  (`bridgedRings`, `isCage`, `cageCore` in
  `src/lib/chem/perception/cages.ts`, read from every smallest set of the
  rings, `smallestSets`) is said once, in the foundation; the layout, the
  stereo count, the CIP and the UI ask it, and no reader keeps a test of
  its own. The sizes are named there once: a cage has at most sixteen
  atoms (`CAGE_MOST_ATOMS`) and no ring of more than eight
  (`CAGE_MOST_RING`); a system that will not lie flat is drawn as one
  whole solid up to twenty (`WHOLE_SOLID_MOST_ATOMS`, below), and a closed
  surface of more is seen through a face. A cage is drawn upright and
  seen from above - the higher on the page, the
  further back; a drawing that needs it the other way round has the cage
  seen from its other side, never turned over or mirrored (only two cages
  joined by one bond that would lie over each other are turned, about that
  bond: below). The solid is
  found from the bonds (the core's `projection/embed.ts`): each atom's bonds at the angle its
  bonding gives - tetrahedral, 120 degrees with a double bond or beside
  one with a lone pair to share, straight through a triple bond, a small
  ring's own - a double bond's atoms and those bonded to them in one
  plane, the atoms either side of a bond between tetrahedral atoms
  staggered, every stereocentre held the way round it is given, eased
  from several placements and the one that keeps its distances best
  taken. Its conformation is read from it (the core's `projection/ringShape.ts`): each ring
  flat (a double bond in it), a chair, a boat or puckered. It is built on
  one of its six-membered rings the solid has as a chair or a boat - never
  one with a double bond in it -
  drawn as a chair or a boat always is: two zigzags of three atoms, their
  bonds 15 degrees off level, the back one above the front one and joined
  to it by two bonds 60 degrees steep - a chair's zigzags pointing opposite
  ways, a boat's the same way. Every bond is one length and opposite bonds
  are parallel. The ring's axial bonds (a boat's flagpoles) are upright, always, a
  bridge between two of them hanging from them however it must;
  an atom bridging two of its atoms (norbornane's C7) stands straight
  above the front one, a bond's length from the back one; the rest is
  eased into place - its bonds toward one length, each atom held near
  where the solid seen from that side puts it, every bond pulled at once
  and each atom moved by the mean of its pulls, so that no bond is eased
  before another (bond by bond, the order decided the drawing:
  paeoniflorin's boat came out costing 7.68 in one order and 8.04 in
  another, over the 8 a textbook view may cost, and was then drawn from
  below by projection) - and eased again with
  atoms not bonded to each other kept 0.7 of a bond apart. That is taken
  only where it leaves fewer pairs of atoms nearer than 0.6 of a bond and
  reads better by the measure a flat drawing and a solid are weighed by
  (`viewCost` at its defaults, with no depth): where the solid seen so
  puts one atom on another (scopolamine's epoxide by its N), not where a
  near pair is the drawing's own (adamantane's back CH2 by a front
  bridgehead; bicyclo[2.2.2]octane's back bridge by its back bridgehead,
  which eased apart only comes a little less near, its bonds uneven). A
  stereocentre the easing turns - a bridgehead whose three bonds lie
  nearly in the page can tip through - goes back where it was put (one
  stood upright on the ring, upright still), and the others are looked at
  again. A view that eases a double bond in a ring of seven
  atoms or fewer trans, its neighbours round the ring either side of it,
  counts that as heavily as a bridge drawn so: tetrodotoxin's guanidine
  ring, seen nearly edge on, came out with its C=N a zigzag. Adamantane is then a chair with its three axial bonds
  rising to the fourth bridgehead; bicyclo[2.2.2]octane a boat with its
  third bridge rising from both bridgeheads. A bond passing behind another
  is drawn broken there: the gap is a band along the bond in front, with the
  same clear space either side of it at every angle - two line widths from
  the edge of what is drawn there, square to the bond in front, to the cut
  end of the bond behind, which runs parallel to the bond in front, flat
  and with no cap (a
  plain line its width, a bold bond or a wedge the width it has where they
  cross, a double or triple bond the whole of it in one break, a hashed
  bond the stroke nearest; Brecher 2006, ST-3.1: the front-to-back order of
  crossing bonds is shown by a small discontinuity in the backmost bond, at
  least twice a single bond's width). Every line, hash and shape of the
  bond behind is cut by the same band, the pieces left have nothing
  between them in the page, the SVG and the EMF alike, and a piece left
  shorter than the clear space is not drawn - nor anything of it: of a
  piece not drawn nothing is drawn, its round end, the meet of its line
  with another, a join at its atom that only it reached, none of them; the
  round ends belong to the pieces kept (norbornene's second line, past the
  breaks the CH2's bonds make in it, leaves no dot). A piece between two breaks -
  a short bond passing behind two others - is drawn only where it is at
  least as long as a break (twice the clear space and a line width):
  shorter, it would float between the gaps as a dot or a dash, and the two
  breaks are drawn as one; a piece at an end of the bond keeps the bond's
  end, a methyl's as a ring atom's, down to the clear space. Where the one
  break so made would leave less than half of the bond - camphor laid flat,
  a ring bond behind both methyls of its bridge, was two short ends far
  apart - the two are narrowed instead, as below, until the piece between
  them is as long as a break is then, and drawn: the bond is seen whole
  behind both, a gap at each. A break is
  the bond in front's, and never costs the bond behind its being seen:
  what is left must read as that bond. A bond of strokes (hashed, a hashed
  wedge, dashed, dotted) keeps two strokes, or as many as it has; any
  other keeps, of each of its own lines and shapes (each line of a double
  or triple bond, a wedge, a bold bar, a dative bond's line), a piece seen
  for the clear space at least beyond the clear space from each atom; a
  wavy bond as much of its wave. Where the breaks would leave less, they
  are narrowed, all alike, a tenth of their width at a time, while each
  still leaves a gap seen - a line width each side of the bond in front
  (`CROSSING_LEAST_GAP`) - until it reads: a short bond crossed near both
  its ends keeps its middle. A break is seen or absent: where even the
  narrowest such breaks leave too little, the bond behind is drawn whole,
  and which of the two is in front is then not shown; a bond of strokes
  drawn so leaves out a stroke the front's line lies on, where two others
  are left. In heavy lines - a style whose usual bond is under 17 widths
  of its line long (`CROSSING_ROOM`), too short ever to keep that much
  behind two others - shorter pieces do: the narrowest breaks are made
  where they leave the clear space or more at each end, a width and a half
  or more between two breaks (`CROSSING_SHORTEST_PIECE`) and half of the
  bond in all, so that camphor laid flat shows a gap at each methyl there
  too. A wedge's piece keeps the wedge's own edges, so it narrows
  toward the narrow end; how plainly depends on its length - a piece as
  long as the clear space on a bond of the usual length differs in width
  across it by about a twelfth of the broad end's. In a picture of pixels laid
  out with a least line width the clear space is never under three pixels
  (the page's drawing has none: its gap scales with the page, as its lines
  do), and bonds crossing at under ten
  degrees are not cut - a group's bond too: the first atom of a group off
  the solid is as near as the atom of the solid it leaves (the mean of
  theirs, where it leaves more than one), so a bond out of the front of
  the cage that crosses one at its back is drawn whole, the one behind
  broken (aconitine's N-ethyl). Bonds out of the ring follow it - an equatorial
  bond parallel to the ring bonds but one, an axial one upright - and what
  hangs from the cage hangs from its front where it can. A
  bicyclo[3.3.1] cage - two six-membered rings sharing three atoms, 9-BBN,
  bispidine - is drawn as 9-BBN always is, its two chairs stood on end
  back to back: the one-atom bridge on top, what it carries straight up
  from it (9-BBN's B-H, a ketone's O); the bridgeheads under it, the front
  one the lower; each three-atom bridge a chair's lower half to one side,
  its middle atom the foot. Seen from above it would have that bridge
  between the rings, hemmed in. Only where the solid has both rings as
  chairs: a ring with a double bond in it is flat, and its atom would
  otherwise carry an axial bond (huperzine A). A cage the same from
  several sides (quinine's quinuclidine) is tried from its best few
  textbook views with what hangs from it, the best kept - another view
  only where it reads clearly better (by 3), so that camphor stays as it
  is always drawn. A template view also costs for how far its drawing
  lies off level - a twentieth for each degree its long axis is tilted,
  scaled by how much longer than broad it is, up to 4.5, so more than that
  margin can turn on it - and a long system lies left to right
  (tetrodotoxin, its guanidine ring beside the cage, not under it). A six-membered ring the solid has as a chair or a
  boat, with no double bond in it, fused on a bond to a ring drawn by the
  template - or to the rest of the cage, its other four atoms in no other
  ring - is drawn by the template too, as decalin's second chair beside
  its first: the template laid on the bond they share, turned, mirrored
  and started where its other atoms fall nearest where the solid puts
  them, so that the fusion comes out trans or cis as it is. The same goes
  for such a ring fused onto a cage drawn alone in perspective, the rest
  of the system flat onto it - taken unless it reads clearly worse than
  the ring laid flat, and only from a view the flat ring reads as given
  from too. A bond axial to any chair or boat of the solid is drawn along
  that ring's upright as laid - straight up or down where the ring stands
  as the template does - up or down as the solid has it.
- **Two cages joined by one bond** (`joinedCages.ts`), or a cage and
  another system drawn in perspective: each is set down as its view draws
  it, upright and only moved, and the one hung from the other comes in
  along the bond out that the other's view points. Its own bond out, as
  its own view draws it, may point anywhere: [2]staffane's two
  bicyclo[1.1.1]pentanes, alike and seen alike, point theirs the same way,
  and the second lay over the first, the far bridgehead of one a fifth of
  a bond from the near bridgehead of the other (the app would not draw
  it). So where no pair of the two systems' views (a cage's ranks 0 to 2,
  as it keeps them), each set down as drawn and hung on the other's bond
  out whichever comes first, keeps every atom of each out of the other's
  outline - the convex hull of its atoms as drawn - each view is tried
  turned about the bond: in the page about its own atom of the bond until
  its bond out lies along the bond, pointing at the other, the lighter
  side first; and then, a whole solid only, turned half round about the
  bond's line too - mirrored across it in the page and each atom as far in
  front of the bond as it was behind, so that it is the same molecule
  after a half turn and never its mirror image (a cage with rings laid
  flat onto it, or one drawn by its forms, carries wedges, and is only
  turned in the page). The first pair that keeps each out of the other's
  outline is taken, views of the first rank before the next; the two are
  drawn so in every frame, a mirrored one too, and not chosen among again.
  No new view is made: each is one the cage already has. Bond by bond, a
  system turned for one bond held as it is for the next ([3]staffane's
  middle cage, its neighbours turned to it). [2]staffane is then two
  cages end to end, the second turned half round in the page; so is its
  3,3'-dicarboxylic acid, and 1,1'-bi(bicyclo[2.2.2]octane) is two
  cages one above the other, the bond between them steep. Where some
  pair of views keeps them apart as drawn, the choice among them is the
  one by what hangs from them, as before:
  1,1'-biadamantane, its cages one on the other, is drawn as it was. A
  group on a cage, a ring spiro to one, and a cage hung on a ring drawn
  flat - which is itself turned to the bond, as any flat ring is - are
  not concerned. As with the choices made where finished drawings are
  compared, the drawing is kept only where it is no worse than without
  on anything a reader cannot miss, and better on one.
- **A polyhedron**: a cage whose rings close on themselves, every bond in
  two faces (schlegel.ts `closedFaces`) - cubane, prismane,
  tetrahedrane, pentaprismane, dodecahedrane - is drawn from its own
  faces (`cage.ts`: `idealPolyhedron`, `faceViews`), not on a
  six-membered cycle traced through it, which is no face of it: cubane
  came out a squashed chair of such a cycle, and dodecahedrane, too large
  for a cage and too small for a closed surface, had no drawing. Its ideal
  solid is found first: every face a regular polygon with sides one bond
  long - each two corners of a face as far apart as in that polygon,
  eased there from the solid its bonds give - and kept only where it
  comes out convex, each face flat and every other atom inside it; it is
  taken the way round its stereocentres say. It is seen straight through,
  not in perspective, so that edges parallel in the solid are parallel in
  the drawing and one length (to a millionth): nearly face-on to one of
  its smallest faces, set on one of that face's edges, turned 30 degrees
  across, seen from the right, and 22 degrees up, seen from above. Cubane
  seen so has its front square nearly square on, the back square up and
  to the right behind it, every edge at 168, 33 or 90 degrees in the
  page. A
  view is clear where no atom is within 0.6 of a bond of another (0.45
  where one is well behind the other), none within 0.3 of a bond on a
  bond, no bond under 0.55 long, and no two bonds cross with neither
  behind. Where no smallest face is clear seen so, a larger face is
  tried (hexaprismane, from a hexagon); then each face straight on from
  22 degrees up, smallest first (prismane and pentaprismane: standing, a
  square in front, neither end clear seen either way); then straight on
  from 0 to 45 degrees up, the clearest kept
  (dodecahedrane: face-on to a pentagon, 12.5 degrees up). Where even
  the clearest leaves an atom within 0.3 of a bond of another
  (octaprismane, an edge always along another seen straight on) it is
  drawn as any other cage. Of the faces and edges seen the way chosen,
  those whose bonds out come out clearest of it are drawn, and each bond
  out goes the way the solid points it, straight out from its corner
  (methylcubane's methyl; the 1,4-diacid's carboxyls, at the two ends of
  a body diagonal). A polyhedron is always seen from the right: it has no
  other side for a drawing set down mirrored. Its edges are plain, none
  bold, and a bond passing behind another is broken there as any cage's.
  Up to twenty atoms (`WHOLE_SOLID_MOST_ATOMS`), no face of more than
  eight (`CAGE_MOST_RING`), no metal in it. A molecule near a regular
  polyhedron is one IUPAC finds suited to a drawing in perspective
  (Brecher 2008, GR-3.3.4).
- **A closed surface**: a ring system of more than twenty atoms that
  closes on itself as a polyhedron does - C60, C70, a larger fullerene -
  is drawn as its Schlegel diagram (`schlegel.ts`): seen through one face,
  that face round the outside and every other inside it, no bond crossing
  another. Its faces are its smallest rings and the one they leave out: on
  a closed surface every bond lies in two faces, so the bonds in only one
  ring go round that last face, no bond in three; and every atom has three
  bonds or more in it, a polyhedron's corner - so no flat system, whose
  edge round its rings has atoms of two, is one. (Euler's count, a
  sphere's, then follows: a system's smallest rings are one fewer than its
  faces.) The largest face is set as a
  regular polygon and every other atom at the mean of its neighbours
  (W. T. Tutte, *How to draw a graph*, Proc. London Math. Soc. 13, 743
  (1963)), which for a polyhedron's graph crosses no bond; then, Tutte's
  drawing crowding the faces deep inside into its middle, each atom's
  distance from the middle r is taken to r^p, its order round the middle
  and out from it kept, for the evenest bonds of those powers that cross
  none and put no atom on a bond. Such a system is not laid flat with each
  of its smallest sets of rings to choose among (`ringSets.ts`): seen
  through a face, they are alike. Before, C60 came out tangled - fifteen
  bonds crossing - after seconds. One of twenty atoms or fewer
  (`WHOLE_SOLID_MOST_ATOMS`: cubane, dodecahedrane) is a polyhedron,
  above, where it is seen some way clear; otherwise laid out as before, a
  cage or flat.
- **A system that will not lie flat** (2026-10-11, from natural products
  outside the benchmark): where every flat drawing of it has a fault - an
  atom on another or on a bond, a bond crossing one not behind it, or an
  atom with a bond out of the system left no room for it, its way out of
  its rings landing on another atom or bond (huperzine A's one-atom
  bridge, laid across a ring's face, its ethylidene on that ring) - it is
  drawn as the solid it is, as a cage is, if it has twenty atoms or fewer
  (`WHOLE_SOLID_MOST_ATOMS`), no ring of more than eight and no metal:
  its atoms set in space by how far apart its bonds put them, and seen
  from the side that reads best (paeoniflorin's cage, rings fused round a
  middle they close off). Where it has a cage in it with rings fused to the
  cage on a side - ibogaine's isoquinuclidine, joined to its indole by a
  seven-membered ring; gelsemine's, its oxindole spiro to it; tetrodotoxin's,
  its guanidine ring fused to it - the cage is drawn so and the rings
  fused to it flat onto it, the cage's atoms bonded to them showing their
  configuration by a wedge; the cage seen from each of its best few sides,
  the one that leaves the rest room taken (ibogaine). Where several of its
  sides are as good by the system alone - adamantane is alike from all of
  them, seen from either hand - each of those is tried with what hangs from
  it too, none favoured: which came first went by the order of the atoms,
  and a gem-dimethyl on a ring fused to adamantane had room from some of
  them only. And each other side within 3 of the best by the system alone
  is tried with what hangs from it as well, taken only where that reads
  better by the 3, as a cage's next textbook views are: the system alone
  sees none of the H's and labels round it, and ibogaine's isoquinuclidine
  from its best side by itself put the H at its junction against the
  indole's NH, where another side leaves both clear. Of these and the flat
  drawing, the one with the fewest faults, where that is clearly fewer
  than flat; the cage alone before the whole, unless the whole reads far
  better. Then the whole drawing decides, measured as it will be drawn -
  its substituents and labels, its wedges and the H's they stand on
  counted: a solid is kept only where the drawing reads at least as well
  as with the system flat (ginkgolide B's OHs crowded in its solid), and a
  flat drawing with a fault a reader cannot miss - an atom on another,
  bonds crossing - is drawn as the solid too, and that kept where it reads
  better (aconitine). A clean flat drawing is not given up for a solid the
  measure merely prefers. Where the cage alone was drawn in perspective
  with the rest flat onto it, or the system flat, the whole drawn as one
  solid is tried too, and kept where the whole drawing reads better - not
  where a ring fused onto the cage is drawn as the chair the solid has it
  as: scopolamine's epoxide flat onto its tropane crowded the ester hung
  from it, its whole solid did not. So too where the system was drawn
  flat because its cage in perspective, the rest flat onto it, did not
  read as given: the whole solid is another drawing, read back on its own
  (aconitine's second cage laid flat onto its first turned a junction;
  its whole solid did not). The rings laid flat onto a
  cage take their depth from the cage's atoms they are fused to, each
  round of atoms one bond further out from the round before, so that the
  order of the atoms never decides it. A ring with a double bond in it
  is drawn flat: where the cage alone can be drawn in perspective with
  such rings flat onto it, the whole is not drawn as a solid (gelsemine's
  oxindole, its benzene ring otherwise foreshortened). A solid is taken
  only with every stereocentre in it as given: a ring fusion is cis or
  trans with the same bonds between the same atoms, so a solid found from
  how far apart the bonds put its atoms may have one the wrong way. Such a
  centre is turned - put through the plane of three of its neighbours, its
  bonds keeping their lengths - and the solid eased again with every
  centre held the way it is given (tetrodotoxin's C4a, where its guanidine
  ring joins its cage). That goes for a cage with rings fused flat onto
  it too, read as it is drawn, those rings with it: laid beside the bond
  it shares with the cage, a ring stands on one face of the cage there or
  the other, and only one is the molecule. Scopolamine's epoxide, laid
  towards its three-carbon bridge and not its N, drew another isomer - the
  wedges right for a reader that reads them flat, the perspective showing
  the epoxide on the other face. The cage seen from its other side, for a
  mirrored frame, is kept only so too.
- **A cage laid flat, its bridges inside its outline** (`cageFlat.ts`; `engine.ts` `cageLaidFlat`): halichondrin B's ketal of four rings, eribulin's. Seen as its solid, such a cage shows its stereocentres by depth alone, none with a mark, and a reader has to turn it in the mind to tell one isomer from another. So where a cage would be drawn as its solid, and can be laid flat this way, it is.
  - *Its form*. One ring of five or six of the cage is the base: regular, on the lattice, and every ring fused beside it regular with it. The rest of the cage is one larger ring laid against one or two bonds of the base, the outline; and every atom left over is a one-atom bridge between two atoms of that outline, inside it. Of the rings that can be the base, and the outlines round it, the one that comes nearest to what a reader needs is taken.
  - *Its measure* (`costOf`). The base stays where it is; the outline's own atoms and the bridges stand where the sum of these is least: bonds near one length, the outline's corners even, two bonds at one atom 42 degrees apart or more, atoms and letters clear of each other and of the bonds not theirs, a corner of the base that points into the outline sending its bridge straight on, and bonds crossing square to each other and clear of the atoms, the letters most.
  - *Its marks*. A centre at an end of a bridge has its wedge or hashes on its bond into the bridge, where no other centre is; one with no H - the ketal's carbon - on the two bonds beside each other, one each way; a centre where the outline leaves the base, on the outline's bond if that goes to no centre; any other an H drawn, as a flat ring's has. So every centre given has a mark, and each reads as given from the marks alone.
  - *Its side*. Where two bonds cross, the one in front is broken nowhere, the other where it passes behind (each atom's depth is its height over the base's plane in the solid). Its places go by its shape alone, never by the order of its atoms (`oneWayRound`): the cage is the same alone, in a large ring, and in every molecule that has it. The cage is seen from the side where the bond in front carries a wedge: from the other side both are hashed and the one behind is lost among the strokes. This settles which side of the whole molecule is seen (`TURNED_AWAY`).
  - *Which cages*. A system with one cage in it that has a centre given, no metal, where one or two bridges are left inside, each written as its letter with nothing on it - an O, an S: the H of an NH runs into the bonds beside it, and a bare carbon there reads as a bend in one bond; where one bond at the most passes over another, and nothing else is at fault. Cubane, adamantane, norbornane, a tropane or tetrodotoxin's cage cannot be laid so and are drawn as before; so is a cage whose flat drawing has no fault, and one of a structure that gives no configuration.
  - *Its solid instead*. Where the whole drawing has a fault with the cage flat - a label on a bond, a centre that does not read as given - it is drawn as its solid, and that kept where it has fewer.
- **A cage opened round its epoxide** (`cageFlat.ts` `cageRoundRing`; `engine.ts` `ringLaidClear`): the trichothecenes - verrucarin A, T-2 toxin, deoxynivalenol. Such a cage is a ring of six and one of five with a one-atom bridge, and the epoxide stands on the bridge. Laid flat by its rings alone, the epoxide falls inside the angle of the two ring bonds of the atom it stands on: that atom's four bonds are then all on one side of it (`onOneSide`), and no wedge on any of them can say which way the epoxide goes.
  - *Its form*. The larger of the cage's two rings is regular, on the lattice, and the rings fused beside it regular with it. The epoxide is turned out of it, straight away from its middle, a little smaller than a ring alone (0.8 of a bond a side), and the cage's other ring is opened to go round it: its own bonds as short as leave the epoxide clear, its corners even. The atom's four bonds then point all round it, one of the epoxide's carries a wedge and the other hashes, and the epoxide's letter stands on the side away from the ring's own.
  - *Which cages*. One cage in the system, where the flat drawing has an atom with its four ring bonds on one side of it, that atom the one-atom bridge, and on it a three-membered ring with nothing but H on its two other atoms - an epoxide, an aziridine, a thiirane, a cyclopropane. It is the same with no configuration given. In a large ring it is the cage's drawing as alone (`cageAsAlone`), taken where the drawing before had a fault, a centre given that it does not show among them.
  - *Where it finds no room*. A group on the epoxide has no place in the ring opened round it. A centre given that has its four ring bonds on one side of it counts among the faults of a flat drawing (`CENTRE_NOT_SHOWN`), so such a cage is drawn as its solid where that shows it.
- **A system read flat, laid flat** (`engine.ts` `solidsOpened`): bielschowskysin, aphidicolin, berkeleydione, anisatin. A solid is read in space by the shapes a reader knows - a ring of five an envelope, one of six a chair or a boat, one of seven a chair, and the cages made of them. Two kinds of system are not read so (`readFlat`), and one drawn in space shows its centres by depth alone, with nothing to tell the reader which bond comes forward. Such a system, with a centre given in it, is drawn flat instead, each of its centres marked as a flat ring's are, where the flat drawing is a good one.
  - *With a ring of eight or more*. Such a ring has several shapes and none that is its own: bielschowskysin.
  - *With a ring fused by a side beside its cage* (`cageSeen` `ringsFusedOn`). A cage alone is one shape, known as a whole, whatever hangs from it: camphor, cocaine, quinine's quinuclidine, adamantane, santalol. So is a cage whose rings all share more than a side with the rest: aconitine, paeoniflorin. With rings fused on beside it, it is part of a skeleton whose other rings are read flat, and drawn in space each of those is seen from a side: aphidicolin's two rings of six beside its bicyclooctane, berkeleydione's lactone and ring of seven. A spiro ring is not fused by a side.
  - *Where it is kept*. The finished drawing is asked, with everything that hangs from the rings: no bond crossing another there, nothing lying on anything else (`formFaults`: a label on a bond or on a label, an atom on an atom or on a bond, a group's bond across another), every centre and double bond reading as given, and no more overlaps or crossings in the whole drawing than before. Otherwise the drawing stays as it was, and most do: gelsemine, ibogaine, nodusmicin and nargenicin A1 have no flat drawing whose rings alone are clear; in tetrodotoxin's and hederacine B's, finished, a bond crosses another; in brachialactone's two OH stand too near each other, where its solid has nothing at fault; in glaucarubinone's an OH lies on another, and it keeps its drawing with a bridge passing behind.
  - *Labels near each other* are the one fault weighed beside the solid's: no more of them than the solid has faults. Clean-up writes bielschowskysin's acetate as AcO, and that label stands near the lactone's O, apart from it; in its solid an O lies on a bond. Drawn from its SMILES, the acetate written out, the flat drawing has nothing at fault. It is laid flat both ways.
  - *Why the finished drawing*. A system's own measure counts the room that the bonds out of it have (`flatCost`), before what hangs from them is laid out. Bielschowskysin's rings lie flat with nothing at fault and no bond crossing; only the methyl on its dihydrofuran, inside the ring of eight, seems to have no place, and in the finished drawing it has one. So the flat drawing taken is the first whose rings alone have no fault and no bond crossing (`clearFlat`), of those a structure typed with no configuration is offered (next), and the finished drawing says whether it is kept.
  - *What it leaves*. A lone cage, a polyhedron and a sugar drawn as a chair are never asked; nor is a cage drawn as it is alone in a large ring (`cageAsAlone`).
- **A structure typed with no configuration** (`openSolid.ts`): a system with a stereocentre in it, of a structure that gives no configuration anywhere - no centre marked, no axis - is drawn flat, its centres plain: never projected whole, never a cage in perspective with rings fused onto it, never chairs or its forms. Each of those shows every centre in it by depth, so the centres the text leaves open would read as one stereoisomer (aconitine, gelsemine, tetrodotoxin, paeoniflorin typed without their centres; before, each was drawn as the solid of one of its isomers). It is the same on every path into the page: placed from a SMILES, the Clean-up key, a conversation. A lone cage, or one with an epoxide on it, is laid flat too, the way *Perspective*, *Flat* lays it, where any centre in it is open, whether others are given or not (camphor, cocaine, tropine, a pinene, scopolamine): a given centre is marked, an open one plain. It keeps its solid where every centre in it is given, or none can be - adamantane, cubane, norbornane, and tropinone, whose bridgeheads can stand in one way only - and where no flat drawing of it reads (epibatidine's NH lies on the bonds of the ring round it). Any other system of a structure with any configuration given keeps its solid as before, a centre it leaves unmarked read from the solid as the rest are; another piece typed beside it, a salt's ion or a second molecule, is a structure of its own. Its flat drawing is chosen with what hangs from it: where the system is bridged, each flat drawing the flat layout weighs - eased, laid from each of its rings in turn, its bridge across the face of a ring - is offered (each once: one turned or mirrored is the same), and the whole drawing with each is judged by the faults the drawings by forms are judged by (`formFaults`): first the fewest faults - a label on a bond, an atom on a bond, labels on each other - then the fewest bonds crossing. A crossing is no fault here but is counted, and stays plain: a flat drawing carries no depth, so no bond is broken behind another, and the bridge across a ring's face is drawn flat too. Aconitine typed without its centres has no label on a bond and no atom on a bond, three bonds crossing; gelsemine two, paeoniflorin three, huperzine A and picrotoxinin one each. Tetrodotoxin's system has no flat drawing among these without an atom on a bond: it keeps the first, with four bonds crossing.
- **What a solid shows by its shape.** A stereocentre of a solid drawn in
  perspective shows its configuration by the drawing, and carries no
  wedge, wherever the drawing read with its depth, as Meno reads one
  (`drawn.ts`), says it as given: each bond out of it going the way it
  goes, up or down for a reader to see - in a six-membered ring drawn as a
  chair or a boat, in a ring bridged across another (ibogaine's
  isoquinuclidine, gelsemine's cage), or anywhere else the solid's depth
  says it. Only where it reads so for sure - each of its bonds out of the
  solid turned 10 degrees either way, it still reads as given; one drawn
  between the two corners the solid leaves free says nothing. (Ten: of
  the 1585 centres read by their places in 504 drawings of cages, none has
  between 7.5 and 12.25 degrees left before its reading turns.
  Epibatidine's pyridyl, with 12.75, is read by its place; a methyl on
  twistane, with 1, is marked.) A wedge at such a centre, read flat, can
  say otherwise than the drawing:
  tetrodotoxin's C4, in the ring with the C=N, is the drawing's nearest
  atom, its OH and its H both toward the viewer, and a wedge on the OH
  said the H went back (the maintainer, 2026-10-17, as R/S is read from
  the perspective; before, from 2026-10-12, every centre neither in a
  chair or boat nor bridged carried a wedge). Of these centres, only those
  on a ring drawn as a flat hexagon carry a wedge or hashes all the same
  (*A cage's centre on a ring that looks flat*, next). Any other centre of
  a solid carries a wedge or hashes on a bond out of it, or an H drawn
  upright, as a flat ring's centre does. A file holds no depth: a MOL or SD
  file, or anything else that reads only wedges, is given a wedge for each
  centre the drawing shows by its depth, the drawing left as it is
  (`wedgesForFlat`; tetrodotoxin's C4 written with a wedge on its OH).
- **A cage's centre on a ring that looks flat** (`engine.ts` `cagesMarked`;
  the rule, `lib/chem/perception/projection/cageMarks`). The depth says such
  a centre's configuration and the picture does not: the ring at the back of
  adamantane is a flat hexagon, and a plain bond out of it stands before it
  or behind it alike. An atom with two bonds in the cage, one ring of six
  through it drawn flat and none as a chair lying along the page, carries a
  wedge or hashes on its bond out of the cage, put there as a flat ring's are
  (`placeStereo`), and is no longer `solid` but `marked`. It is the last step,
  on the drawing chosen: no atom moves, and which drawing is chosen is
  measured without it, an H drawn for a mark not counted against the solid. A
  mark never points against the side the depth has the group on
  (`marksAgainstSolid`), so that the wedge and the gap in a bond behind it say
  one thing: there the H is drawn and marked instead, beside the group, whose
  bond stays plain - the group cannot go to its other side, which is between
  its two ring bonds, inside the ring. Where no mark reads so, the centre
  stays shown by its depth. A system drawn by its forms (below) marks its
  centres itself, and those are `marked` too.
- **A group at the front of a slanted ring fused on a cage takes no mark**
  (settled; not to be added again). A ring of six fused on a side of a cage
  and drawn aslant, neither flat nor as a chair, shows its depth in the
  picture, and a group on it is told by the drawing in depth, as on the
  cage's own rings seen from the side (quinine's and ibogaine's boats). At
  its front both the group and the H come toward the viewer, so that a wedge
  on the group would say, wrongly, that the H goes back: tetrodotoxin's C4
  has its OH on a plain bond, and its C9, on the ring that looks flat, a
  wedge. Only the rule of every solid gives such a centre a mark: where the
  drawing in depth does not say it, or says it by a hair (*What a solid
  shows by its shape*, above).
- **A bridged system drawn ring by ring in its forms** (`cageForms.ts`).
  A bridged system that would be drawn as a solid, with a six-membered
  ring in it that can be a chair, is first drawn as a chemist draws
  aconitine: one chair lying as the root, and every other ring set on it
  in a form a reader knows - a chair lying or upright, a six-membered ring
  laid flat, a five-membered envelope seen from the side or from the
  front - each bond on one of the chair's own directions (15, 60, 90, 120
  or 165 degrees, or level for a side of a five-membered ring). The forms
  are taken from the system's solid found from the system alone: its atoms
  ordered by the system's own structure, and eased from 21 placements, the
  one that keeps its distances best taken - so that the same system finds
  the same solid whatever hangs from it, a group written out or as its
  label (Clean-up writes aconitine's esters as OAc and OBz). Ring by
  ring from the root, each next ring's form and place are those that keep
  the drawing open: no atom on another or on a bond. Its depth is the forms' own, a
  bond passing behind another drawn broken where it passes. Each
  stereocentre of the system is shown one of four ways:
  - on a chair, its groups plain, axial and equatorial, read by the
    chair's depth - where the two free places at it stand at least 24
    degrees apart, so that a reader sees which is which;
  - on an envelope seen from the side, every ring of its own drawn so, its
    group's first bond plain, read by the drawing's depth as a chair's
    groups are - leaving the centre the clearest way, where a mark would
    otherwise go, and the centre at its own depth in the solid, where that
    depth reads as given (aconitine's C6, its OMe plain toward the lower
    left: a chemist reads that ring in perspective, as the chair);
  - where a chair is fused on at it, by the depth of the two rings;
  - anywhere else - on a ring laid flat or an envelope seen from the
    front - by a wedge or hashes on its group's first bond, chosen
    so that the centre reads as given both ways it is read: flat, its
    depth dropped, as a reader of a page or of a file reads a wedge; and
    with the depth the drawing keeps, as Meno reads the page (aconitine's
    C14 ester O hashed straight down below ring C, C13's OH and C16's OMe
    hashed to the right, C15's OH up on a wedge). Where the centre's own depth in
    the solid would read otherwise with its mark, a centre with two ring
    bonds is set at the middle of its two ring neighbours' depths, the two
    bonds then rising and falling alike and saying no more than the mark
    (aconitine's C14, its ring C seen from the front).

  The system's bonds are all plain; no H is drawn at its centres. The rest
  of each group - its atoms after the first - is laid out as on any
  drawing, then eased: a group turned over, the first bond of a group on
  a wedge, on hashes or plain on an envelope seen from the side made
  longer or shorter (from 0.85 to 1.5 bonds, its direction kept, the
  length nearest 1 that reads), and an atom beyond a group's first turned
  about the atom before it, 30, 60 or 90 degrees either way; it keeps the
  depth of the group's first atom.
  This drawing is taken only where every ring got a form and the whole
  drawing, its groups and labels with it, has no fault, and every centre
  reads back as given both ways: as Meno reads the drawing, its depth
  with it; and flat, as the drawing written for a reader of wedges alone
  reads with its depth dropped (a wedge, or an H wedged, at each centre
  its depth shows; each mark read flat). A centre read otherwise either
  way is a fault, and the system is drawn as it was before, a solid or
  flat. A fault is: a ring of five or six with no
  form; a stereocentre of the system shown by none of the four ways; a
  label on a bond or another label, or two labels whose letters stand
  nearer than a quarter of a bond (two OH side by side read as one word;
  aconitine's nearest two stand about a third of a bond apart); a bond
  crossing one it does not pass behind; and a group bond that does not
  read as drawn on the page in the default style: a hashed bond with fewer
  than three marks next to its label, or a stretch of it between breaks
  with marks in it but fewer than two (a mark is a stroke at least as long
  as the line is wide); a wedge showing less than 0.4 of a bond whole; a
  piece of a plain group bond either side of a break shorter than 0.2 of
  a bond. A label's box is as wide as it is written, its H and the H's
  count with it: NH2 is wider than NH. Where no view of the system gives every ring a form and every
  centre a way to be shown, the system is drawn as before at once.
  In the app, where the drawing by the forms has a fault, the drawing as
  before is made both ways at once - by the rules on the drawing's
  worker, by today's choices on a worker beside it, begun as soon as the
  fault is found (`chem/layOut.ts` `layOut`; `layout2DFirst`,
  `laidOutWithoutForms`, `layout2DAfterForms`): the same drawing as one
  worker makes, without the wait for the second.

  How far it reaches: the bridged systems of aconitine's skeleton -
  aconitine, mesaconitine, hypaconitine and jesaconitine are drawn so, the
  same whatever the order of their atoms; methyllycaconitine, lycaconitine,
  bulleyaconitine A, yunaconitine, talatisamine, neoline, chasmanine and
  browniine by the wider reading of the forms (below, *Room for a cage's
  groups and labels*). A smaller bridged system with a
  chair in it is drawn so too where its drawing has no fault (a
  cyclohexane fused to adamantane, its centre given); a molecule the rule does not take is
  drawn exactly as before. What keeps other cages out, in a chemist's words: no
  view of the system lets every ring take one of the forms (ginkgolide B,
  picrotoxinin); a five-membered ring drawn in no envelope (paeoniflorin);
  or a label or group that would lie on something, or a mark that would
  not read (tetrodotoxin). Aconitine with an acetate for its benzoate is
  drawn by its forms, as aconitine is.
  **As its solid is seen** (`cageSeen.ts`). A bridged system whose first
  drawing is from its solid - its whole solid, or its cage in perspective
  with the rest flat onto it: no flat drawing was kept - and has bonds of
  the system crossing is also drawn in the forms' directions with no chair
  to start from: its solid seen from a side, every bond of the system set
  on the chair's direction nearest to where that bond is seen (a
  three-ring's bonds also on a regular triangle's: level, 30 or 150
  degrees), and the bonds' lengths eased as little as closes every ring
  exactly, each kept between 0.7 and 1.25 of a bond. A three-ring with
  an atom of its own is set last, a
  regular triangle on its bond, on the side the solid has it. The side is
  searched (200 sides of half the solid, the page turned by 15 degrees up
  to half round about each: the other half gives the same drawings
  mirrored or turned over): a side is out where an atom lies within 0.45
  of an atom it is not bonded to or within 0.2 of a bond, a crossing has
  a bond that is not single (no break would show which is behind), or a
  centre with three bonds in the system reads otherwise. Only drawings
  with fewer crossings than the drawing to be replaced are looked for, and
  of those the ones with the fewest. The best twelve at most, those that
  turn their bonds least and ease their lengths least, are set with their
  groups' first bonds and marks as the forms' are and judged bare
  (`bareFaults`), before anything is laid out from them: one is out where
  a group's first bond crosses a bond with no break to be seen or another
  group's, or a group's first atom lies on an atom, on a bond or inside a
  ring of the system as drawn. The first four
  left are chosen among by what hangs from them; a centre with three bonds
  or more in the system and no group to mark is shown by where its atoms
  are and which is behind. As every drawing by forms, it is taken only
  where the finished drawing has no fault and reads back as given both
  ways; otherwise the system is drawn exactly as before. Not a system
  drawn as a cage (a lone cage, a closed surface), nor one of more than
  20 atoms, nor one with a ring fused onto its cage (`ringsFusedOn`: a
  ring that shares one bond and no other atom with the rest, a benzene
  ring on a bicyclo[2.2.2]octane; such a ring keeps its regular polygon
  and is never drawn as seen from a side, so triptycene stays as it
  was). Drawn so: tricyclene (no crossing for one), paeoniflorin's cage
  (one for two). Where a flat drawing is kept nothing is looked for, and
  the drawing costs what it did: morphine, ibogaine, gibberellic acid,
  huperzine A and picrotoxinin stay as they were (see
  the limits).
  Its limits:
  - a system whose drawing by forms has a fault keeps its old drawing
    (tetrodotoxin: a label falls on a bond; lappaconitine, whose C9 OH
    finds no clear place on that atom's open side);
  - a cage with no ring that can be a chair, or with a ring that must lie
    flat - an aromatic ring or a double bond in it - is drawn only as its
    solid is seen, and only in place of a drawing from its solid, with
    fewer crossings and no fault (gelsemine keeps its cage in
    perspective); a lone cage (a tropane, camphor) is not drawn by forms;
  - a flat drawing with a bridge across it is never redrawn as its solid
    is seen. Huperzine A keeps its flat drawing with one crossing, drawn
    with a break, as morphine and ibogaine keep theirs; picrotoxinin
    keeps its flat drawing with one crossing too - of its solid's seen
    drawings none is left when judged bare;
  - a centre's three bonds may all lie on one side of a line through it,
    its H unshown, where its rings leave no room on the other side:
    aconitine's C6, its two ring bonds and its plain OMe within half a
    turn. It reads as given, but such a centre is less clear than one
    with a bond on each side;
  - aconitine's C6 OMe is a short bond, 0.85 of a bond, and its methyl,
    behind the bond C4-C19, is drawn in two pieces either side of the
    break;
  - written to a file for a reader of wedges only, a centre shown by the
    depth of a chair or of an envelope seen from the side gets a wedge as
    any perspective drawing does (aconitine's C6: hashes on its OMe), and
    where a wedge on its bonds would say nothing, an H drawn and wedged: in
    aconitine those H's, at C7 and C10, stand nearer the atoms round them
    than a bond's length, there being no wider gap.
- **Room for a cage's groups and labels** (`engine.ts` `groupsTurnedOff`,
  `byWiderReading`). A cage's bonds are set by its solid or its forms, not
  by what is written at them, and a label is wider than it is high. A
  label in the way is met by moving the label, a fault of the cage itself
  by another drawing of the cage.
  - *A group whose label lies on a bond is turned off it.* In a cage
    drawn in space, a group whose label touches a bond not its own, or
    another label, is turned about the atom of the cage it hangs from, by
    the least angle, up to 30 degrees either way, that leaves the room the
    page keeps round a label on every side of it - its bond as long as it
    was, or 0.95 of that where it needs less of a turn so. Where there is
    no such place, it goes to where it has the most room; where there is
    none that touches nothing, it stays. The groups behind go first, each
    whole with what it carries. The cage stays as it is, to the last
    digit, no mark is added, and every centre must read as before.
    Tetrodotoxin's OH in the middle of the cage, on the ring bond in front
    of it, is turned 21 degrees so, away from that bond. A cage drawn by
    its forms is left out: its groups were set as it was laid out. An H
    on a ring's own N is no group to turn: 4,9-anhydrotetrodotoxin's HN
    still touches a ring bond.
  - *The forms are read more widely, where the cage is drawn with a
    fault.* A cage's drawing is finished as it always was. Only where a
    centre or a double bond of that drawing is not shown as given, or the
    cage itself is at fault - bonds of it crossing with neither behind, a
    group's bond lost behind the ring, an atom on a bond - is the molecule
    laid out once more with its forms read more widely, in four ways. A
    label alone never asks for it: tetrodotoxin keeps its cage.
    - a bridgehead with no group and no chair fused on, which none of the
      ways above shows, counts as shown where the bridgehead across the
      bridges from it is: in a small bicycle (at most eight atoms round
      its two larger bridges) the rings can be joined in one way only, so
      the one says the other;
    - two labels one above the other are apart once they do not touch:
      they are two lines, not one word. Side by side they still need a
      quarter of a bond between them;
    - a group on an atom where a chair is fused on, which has one place
      free, may be turned about that atom, 15 degrees at a time, where it
      is in the way there - methyllycaconitine's OH on C7, by the ethyl
      on its N, and its OH on C8. It goes where it has the most room, 0.75
      of a bond or more from every atom that it is not joined to, on the
      side of the atom that its other three bonds leave open, so that the
      centre still reads by its place;
    - a system in its forms that has a fault left is drawn 1.05 to 1.4
      times as wide sideways, in steps of 0.05, its upright bonds as long
      as they were, each group moved whole with the atom it hangs from: as
      wide as leaves the fewest faults, no wider. A system holding a
      planar ring is not widened: that ring stays regular.

    The new drawing is kept only where it has fewer faults than the old,
    and no centre and no double bond is less well shown; with as many, the
    old one stays, exactly as it was. For this the faults are counted as
    the page writes the drawing (`faultsWritten`): those of `formFaults`
    that are not a label's; for a cage drawn flat with a fault, those and
    each two of its bonds that cross with neither behind; and each label
    with a bond, a bond's end or another label nearer to one of its
    letters than the room the page keeps round a label. A double bond
    given cis or trans is shown as given only where the drawing reads so
    (`readBack.ts` `turnedDoubleBonds`): with both groups of an end on one
    side of its line it says neither, though the group the configuration
    is given by is on its own side. So hederacine A
    keeps its drawing: by its forms the OH would stand tight by the methyl
    on its N, one fault for one.
- **When a flat drawing gives way.** A flat drawing whose only faults are
  bonds a little uneven and a bond or two passing behind another where a
  bridge crosses a ring is no drawing with a fault: morphine and
  strychnine stay flat with their bridges across, as they are drawn
  everywhere. And a solid is seen from where a bond out of it, ending at a
  label, keeps a label's breadth from another label of the solid
  (tetrodotoxin's OH on C9 by its bridging O).
- **Chains**: zigzag, each turn the other way from the last. A trans double
  bond carries the zigzag on; a cis one is a step in it - the chain read as
  the straight chain it would be without it, taking up again, two bonds
  past it, the line it ran along before (a fatty acid with one or two,
  oleic acid; a lipid's acyl chains, lying level and side by side; one
  with three or more in a row stays folded, below, *A chain folded back on
  itself*). A lipid's acyl chain - the core's straight chain of four
  carbons or more on an ester's or an amide's carbonyl carbon (`Acyl`
  `chain`, `perception/acyls.ts`) - is measured from that carbon on its
  own, the O it hangs from and the glycerol beyond it no part of its line;
  and beside another chain it is read by the pieces either side of each
  step, their axes summed, not from end to end, so that a chain beside a
  stepped one lies straight to its end: POPC's palmitoyl, whose last bonds
  hooked down to lie as the oleoyl's ends do. A step is no tilt: where the
  chain is the whole drawing - a fatty acid of one or two cis double bonds,
  its anion, amide or methyl ester (`metrics.ts` `acidAlone`) - its long axis is
  read with each step taken out, what lies past it set back onto the line
  before it (`withoutSteps`), and each part's own level without the bond
  next to the double bond, which may be the one that makes the step. Read
  with the step in it, the axis lay some eight degrees off level, and oleic
  acid came down past its double bond and up again two bonds on, back onto
  the old line: three bends where there is one. So it is one step and no
  other bend, wherever the double bond is (`fattyAcidStep.test.ts`); two
  with one carbon between step out and back (linoleic acid). **A chain with
  something on it is one chain** (`mainChain.ts`): the longest chain of an
  open carbon skeleton lies level, in its zigzag, and a methyl, an OH, a
  C=O, an ethyl stands on it, wherever it is - phytanic acid,
  12-hydroxystearic acid, sorbitol; an acid at its right end, its C=O
  straight up, as on the same chain with nothing on it. It runs on through a
  branch point where what branches off is no more, in atoms, than the chain
  has on its shorter side of there. Read as two chains that end at the
  branch, its halves were laid side by side, as a lipid's two chains are,
  the whole an upside-down V with its acid pointing down. A cis double bond
  on it is a step as above, what hangs past the step moved with it
  (ricinoleic acid), and a cyclopropane on it stands on the chain, a corner
  up or down, the chain level either side (lactobacillic acid); one on a
  chain with double bonds too is left as it was. Nor is it one chain where
  a ceramide's or a glyceride's two lie side by side, or where a chain
  hangs on a ring by its end, as a prostaglandin's. Three chains as long as
  each other on one carbon (trioctylmethanol) have no main one. **Any long
  chain that is the whole drawing** - eight carbons or more, nothing on it
  of more than four heavy atoms, no cross in it (`metrics.ts`
  `loneChainOf`) - is read with its steps taken out as an acid's is: an
  alkene, oleyl alcohol, its nitrile or its acetate is one step and no
  other bend, and one whose double bond is in its middle or whose ends are
  alike - (Z)-9-octadecene, (Z)-9-tricosene - is drawn as any other, never
  folded there to be its own mirror image or bent a second time to answer
  the step (`engine.ts` `liesInSteps`). **A triple bond in it** is one long
  bond of the zigzag, 30 degrees off the level, the chain level again past
  it (`assemble.ts` `zigzagsPast`): 9-octadecyne, a diyne, an allene's
  middle too. Laid level itself it made a V of the chain. With fewer than
  three carbons on a side, a four-bonded atom beside it (a silylated
  alkyne, an alkynediol), or a branch on the end of a row of double bonds
  (3,6-dimethyl-3,4,5-octatriene), it stays level. **A carbon with two ends on it**
  carries a chain of eight carbons or more on in its zigzag, its two ends
  60 degrees apart on the wider side (`mainChain.ts` `endsOnChain`), as the
  same carbon is drawn where its configuration is given. An N or a Si with
  two methyls carries it on alike (`chainCarries`): didodecyldimethylammonium,
  dimethyldioctylsilane. So does a carbon with one end and one small group,
  of three atoms at most and in no ring - a CH2OH, a cyano, a carboxyl -
  the two of them on the wider side. **Three long chains and one atom more**
  on a carbon - trioctylmethanol, 7-hexyl-7-methyltridecane - are drawn as
  trihexylmethane is, the atom added (`threeChains.ts`): the two longest
  level in one line through the carbon, the third straight up from it and
  then level, the OH beside the third, every bond on the lattice. The
  chains are plain ones, of four atoms or more, the line of nine or more,
  and nothing else is in the structure; triethylmethanol, a chain with a
  double bond in it, a group of more than one atom (a carboxyl) and a
  nitrogen with three chains are drawn as before. A part laid out
  alone, whose chain goes on past it, is told by the whole structure
  whether it is such a carbon (`LayoutAtom.longChain`), so that a part
  cleaned up with the rest held is drawn as the whole is. A chain of
  two halves alike lies level too, its own copy turned half round about its
  middle bond (*Symmetry made plain*, above): squalane, hexadecane, a long
  diacid. A triple bond runs straight, and so
  do two double bonds on an atom bonded to nothing else that they leave with
  no lone pair - its valence electrons, less its charge, less the four the
  two double bonds take, none: two places about it and no lone pair, linear
  (VSEPR, AX2E0). That is a neutral atom of group 14 (an allene's middle, a
  ketene's, CO2's, O=Si=O's Si), one of group 15 with a charge of +1 (an
  azide's or diazomethane's N+, nitronium's, PO2+'s P+) and one of group 13
  with a charge of -1 (metaborate's B-, O=B-=O): the atom a run of
  cumulated double bonds goes on through, as the core has it
  (`linearMiddle`, `perception/stereo/runs.ts`). An atom the two double
  bonds leave with a lone pair is bent at 120 degrees, as a chain is: SO2's
  sulfur, SeO2's selenium, the S of a sulfur diimide R-N=S=N-R, whose E or
  Z the bent drawing shows, and a sulfine's C=S=O; so is an N with no
  charge between two double bonds (an azide drawn without its charges).
- **At an atom in no ring**: its bonds evenly spread - three at 120 degrees,
  four at 90, but for a carbon with two ends on it that a long chain runs
  through (*Chains*, above): 120 between the chain's two, 60 between the
  ends, 90 beside (GR-4.1.3). A tert-butyl is drawn as it always is: its three methyls
  fanned 60 degrees apart about the line of the bond into it, 120 from
  that bond - and so is any such trident, a carbon, silicon or nitrogen
  with three like ends and a fourth bond to an atom that goes on - a
  group on a skeleton: a trimethylsilyl, a trimethylammonium (choline's),
  a CF3, a CCl3. Neopentane's middle
  carbon, four methyls, stays a cross, as CF4 does - and any atom of four
  like groups (each the same element with as many bonds, in no ring) that
  is no stereocentre and no metal is an upright cross, its bonds level and
  upright, never an X turned 45 degrees to the page (GR-4.1.3):
  tetramethylammonium, tetramethylsilane, CCl4, BF4-, tetraethylammonium;
  and so are four ends not alike (CF2Cl2) - three alike and one other
  among them, a molecule of four ends being no group on a skeleton
  (tert-butanol, CFCl3, chlorotrimethylsilane, tert-butyl chloride,
  tert-butylamine, trimethylamine oxide: GR-4.1.3's first case, none of
  the four bonded to anything else) - and four groups that go on alike
  through rings (tetraphenylborate, tetraphenylmethane). A trident keeps
  its fan where its fourth bond goes on, as the maintainer has it. A group
  drawn out from its label (*Expand abbreviation*, a group typed in the
  Space-twice field, an R group Enumerate joins) is laid out alone with a
  carbon for its bond out (`LayoutAtom.onward`): one that goes on, never
  counted among the group's ends - the trident here - or, where the atom
  it is on is bonded to nothing else, an end - the cross of four ends; a
  label bonded to nothing has none. Each is the shape this section gives
  the whole molecule.
- **A metal with four bonds** (in no chelate's ring, bound to no pi
  system's centre and to no other metal) is the X only where it is surely
  square planar: Pt(II), Pd(II), Au(III), Rh(I) or Ir(I), its oxidation
  state counted plainly from the drawing - a donor whose valence is full
  without its bond to the metal counts nought, one the bond completes one,
  the metal's own charge added (an NH3 counts nought; an N drawn with two
  H's is an amido and counts one; a carbonyl's or an isocyanide's C -
  triple-bonded to an O, or to an N that goes on - lends its pair and
  counts nought, as drawn its bonds would have it count one; a cyanide's,
  its N bare, counts one; a carbene's C, on a plain line with two single
  bonds of its own and no H, an N-heterocyclic one's between its N's, lends
  its pair and counts nought). Every other such metal, an ambiguous
  one too (Ni(II), a state not counted plainly), is the upright cross: the
  text's form for four groups, which states no geometry, where the X
  states square planar (TiCl4, ZnCl4 2-, FeCl4-, NiCl4 2-, Ni(CO)4,
  Pd(PPh3)4; Cu(II) and Co(II) are ambiguous as Ni(II) is). A main-group
  centre with four single bonds and two lone pairs - its valence electrons
  by its group, less its charge, less the four bonds, leaving four - is
  square planar too, and the X: XeF4 (GR-4.1.3's own figure), ICl4-,
  BrF4-; SF4, one lone pair, is upright. The X is held where the four
  donors are ends and can lie round the centre one way only (PtCl4 2-,
  PdCl4 2-, AuCl4-, and three alike and one other: PtCl3(NH3)-,
  AuCl3Br-), grown so and never turned off it to bring its bonds onto the
  page's lattice (`squareXAt`). Where they can lie more ways - two and two, two and
  one and one, four different, told apart as ligands (`donorKinds`) - and the
  input gives none (cisplatin from a SMILES, PdCl2(PPh3)2), drawing either
  would say cis or trans, an isomer nobody gave: the centre is the upright
  cross, and the editor marks it as it marks what it is unsure of - the
  dashed ring, "Which donors are next to each other is not given." -
  while its donors lie round it as they were laid out (`arrangementAs`):
  moved round by the chemist, the arrangement is theirs and the mark goes;
  a Clean-up that keeps the cross keeps the mark. Whether a metal is such a
  one is read with every label drawn out: OMs, OAc or PPh3 written by name
  has the bonds of the group it stands for, so the mark is the same
  whichever way the groups are written (`donorsRead`). A chemist's own X or
  cross carries none. (A SMILES's square-planar mark at the metal, @SP1 to
  @SP3, gives its arrangement where Meno's reader reads it: below.) Where they go on - a
  phosphine's phenyls, set on the lattice their own way - the centre is
  left as it grows (PdCl2(PPh3)2 upright, RhCl(PPh3)3 as before), held to
  the X there its angles would bend between the two. Clean-up keeps a
  four-bond metal in the form it was drawn in, the cross or the X,
  whichever its bonds lie nearer to, for every metal (`LayoutAtom.fourForm`):
  drawn upright, it is held upright; drawn as an X, it is never turned
  upright, held to the X only where it would be anyway and otherwise left
  as drawn. One bound to a pi system's centre or to another metal is
  laid out with its cross on any step of the lattice, and so is read by
  those steps, 30 degrees apart: Zeise's anion and (butadiene)Fe(CO)3
  cleaned up twice are the drawing the first Clean-up made. A drawing
  nobody made - a step's structure, a molecule in 3D drawn as a formula,
  a SMILES's - is laid out as new: its metal by the rule above, not in
  whichever form its coordinates happen to have, nor with its donors
  opposite each other as they happen to lie there (`laidOut`'s
  `asNew`) - but at a metal whose arrangement the SMILES
  gives, a mark at the metal's own atom (@SP1 to @SP3 on four neighbours,
  @OH1 to @OH30 on six, a bare @ or @@ on six read as @OH1 or @OH2; any
  other mark states no pairs, and the metal is not given - a bare @ at
  four, a tetrahedral mark, among them, the rest of the SMILES read all
  the same), the pairs across are read from the mark itself by Meno's one
  SMILES reader (`readSmiles`, its `arrangements`: the OpenSMILES shapes
  and table, by the neighbours' written order - ring closures, two-digit
  ones too, as their digits come; an atom class says nothing of where),
  and the metal is drawn with them: before the one layout, its donors
  are set round it two by two across as the mark pairs them (fromSmiles
  `marksSet`) - a metal of four on the X, which states it square planar
  (ST-2.6), whatever its oxidation state, the upright cross stating no
  geometry at one not surely square planar; a metal of six on six spokes
  - and the door keeps the pairs and the form so set (`laidOut`'s
  `arranged`): the isomer typed, no mark. At a metal surely square planar
  the layout may turn that X into a cross, upright or at any angle, where
  large ligands or a chelate leave no other room: the cross states the
  pairs there too (cis-AuMe2Cl(PPh3)). Where a SMILES's large groups drawn
  out leave no layout with the pairs - two PPh3 side by side - it is laid
  out once more with its groups written by name, as Clean-up writes them,
  and stands so where that has the pairs: the isomer typed goes before
  every group drawn out. Where the door cannot keep them so either
  (a chelate of a metal of four across it, or one whose ring is too wide
  for the X's corner), the structure is laid out once more with no pairs
  set, as one nobody gave the arrangement of. A marked metal - chelated or not - is taken as
  given only where the finished drawing has those pairs; where it has
  others (fac-Co(gly)3, which the engine cannot yet draw fac), it is
  marked as not given (`marksKept`), never an isomer the input did not
  write. A mark Meno cannot read (an H written in the
  metal's bracket, a mark that would put across two ends of one chelate
  whose ring, the metal counted, has seven atoms or fewer -
  `CHELATE_RING`) refuses the SMILES, in words that say where. A SMILES typed in Quick Add and
  one pasted as text are read and put down alike, and a metal's mark goes
  onto the page with it, whatever numbers its atoms take there; a metal
  not given is marked
  where its donors could lie more ways than one, as above - two metals
  held by bridges among them, as in [Pt2Cl4(NH3)2], whose cis and trans
  dimers differ only together, each marked alike (a bridge's charge
  shared between its metals, each Pt(II)). And where it cannot be laid
  out and is kept as it came, its square-planar centres whose arrangement
  is not given are marked all the same (`arrangementsMarked`). A metal of
  six donors in such a drawing is marked so too where its donors could be
  set round it with other pairs across - [CoCl2(NH3)4]+ cis or trans,
  CoCl3(NH3)3 fac or mer, [Co(en)2Cl2]+, Co(gly)3, the two of a chelate
  never across - and not where every way sets the same pairs across (MA6,
  MA5B, M(en)3: its hands are no pairs across) (`octahedralOpen`). Only
  the two donors of a two-donor chelate are held not across: a ligand whose
  own rigid shape fixes its donors round the metal - a porphyrin's ring of
  four with two axial donors, two terpyridines - is marked all the same,
  though only one arrangement can be; the mark makes no structure wrong.
  A main-group atom of six bonds in a drawing nobody made - SF4Cl2,
  [PF4Cl2]-, SF3Cl3 - is marked so too, in its own words, "Which of its
  bonded atoms are next to each other is not given." (a metal's keep
  "donors"); given by an octahedral mark in the SMILES (@OH1 to @OH30), it
  is drawn on six spokes as the mark pairs them, unmarked, as a metal of
  six is. Not marked
  where every way is one (SF6, SF5Cl: its atoms alike by the whole
  structure's symmetry, six or five of them). Drawn by the chemist, it is
  kept as drawn, unmarked, as a metal is.
  A hydrogen on such a centre is a donor like any other where it is drawn
  as an atom or written as one, `[H]`: it has its place in the X, the
  cross or the six spokes, and counts one toward the oxidation state.
  Counted on the metal instead - "PtH", `[PtH]` - it is at no place: the
  arrangement is not given wherever the other donors lie, and the drawing
  Meno makes of it, by Clean-up too, is marked so where there could be
  two.
  How its spokes are laid out is section 7's. Donors are told apart, here and for
  four, as ligands - all each carries, not only the atom on the metal:
  [Pt(NH2Me)2(NH2Et)2]2+ is two and two, [Co(NH2Me)4(NH2Et)2]3+ four and
  two (`donorKinds`). A four-bond metal drawn in one form - the X or the
  upright cross, by the chemist, or by the plugin for an arrangement its
  input gave - that the layout would set in the other is refused, saying
  so, its donors left as drawn: the other form would say another thing of
  its arrangement. A chemist's X whose donors go on - a phosphine's, a
  pyridine's - is laid out as the X: the piece is turned so that the
  metal's four bonds lie on the diagonals, its ligands set off them as
  they come, a ring of theirs off the page's lattice where it must be.
  Beside a large carbene (IPr, IMes) two of the donors stand 30 degrees
  nearer to each other than a right angle, and no turn lays all four on a
  form: three are laid on it exactly, the fourth 30 degrees off, for the X
  and, by steps of the lattice, for the upright cross
  (`lib/layout/engine` `offForm`). A mean of the four would leave them
  halfway between the two forms, where which of them it is hangs on the
  last digit. A drawing halfway is read as the X, one the layout leaves
  halfway too (`FORM_TIE`); and of four donors, two laid out those
  30 degrees off a line through the metal, and no more, are across from
  each other (`oppositesKept`). So a complex is laid out whichever way it
  is turned on the page and however the double bonds of its ligands are
  written. A chelate's metal (two of its donors, any two of them, joined other
  than through it, whatever the order of its bonds) goes by its own rules.
  A palladium precatalyst's metal - Pd(II) bound through a benzene ring's
  carbon and an amine's nitrogen of one ligand, a phosphine of three
  carbons, and a halide or a sulfonate: XPhos, SPhos and RuPhos Pd G1 to
  G4 - whose arrangement nobody gave is drawn as its crystal structures
  have it, the phosphorus across from the nitrogen, beside the aryl
  carbon, and the halide or sulfonate across from the carbon
  (`lib/layout/arylAmine`). It stays marked as not given, and Copy as
  SMILES states none. Where its SMILES states one, or a drawing on the
  page shows one, that one is kept, whichever it is (`chelatePairs`). The
  two ligands out of the chelate take the places across from their
  partners as they are set down, and no later step takes one further than
  30 degrees off the line through its partner (`acrossKept`); where the
  phosphine's groups are large and drawn out in full, the bond to the
  halide may then pass over one of them. Any other chelate's metal - an
  acetate's, a platinum's, an imine's - is as it was.

  A complex put in by the name of one known compound has its arrangement
  from the dictionary (`lib/chem/reagents`, `across`: pairs of donors by
  their places in the entry's formula), and no mark: by its closed label,
  drawn out, cleaned up, copied as SMILES and in 3D it is one compound.
  One the layout does not draw so (`lib/chem/abbreviationPlace`,
  `arrangedAsSaid`) keeps the mark. Stated are:
  - XPhos Pd G2, SPhos Pd G3 and the like, every phosphine and generation:
    the phosphorus across from the nitrogen. Bruno, Tudge, Buchwald, Chem.
    Sci. 2013, 4, 916-920 (G2 and G3; the text seen in extracts only);
    Bruno, Niljianskul, Buchwald, J. Org. Chem. 2014, 79, 4161-4166 (G4,
    the phosphine beside the Pd-C bond, the mesylate on the metal); Sotnik
    et al., Molecules 2021, 26, 3507, Tables 2 and 4 (XPhos and RuPhos Pd
    G3). In crystals of some G3s of bulky phosphines, XPhos Pd G3's second
    form among them, the mesylate is off the metal and a carbon of the
    phosphine's lower ring has its place; the phosphorus is where it was.
    They are drawn with the mesylate on the metal, as the name's formula
    has it.
  - PEPPSI-IPr: the two chlorides across from each other, the carbene from
    the pyridine. O'Brien et al., Chem. Eur. J. 2006, 12, 4743-4748 (only
    its abstract was read, which does not say it; an encyclopedia does).

  A formula that cis and trans share says nothing, and the mark stays:
  PdCl2(PPh3)2, PdCl2(PCy3)2, PdCl2(P(o-tol)3)2, Pd(OAc)2(PPh3)2 and
  IrCl(CO)(PPh3)2, though crystals of the first are all trans. Grubbs III
  keeps it too: no source of its own was read, and with its chlorides
  across from each other its drawing would lie on itself. A complex
  drawn by hand or typed as SMILES with no arrangement is not given one
  either, and one with another arrangement is another compound.

  The fan is compact,
  and once the rest of the drawing is set it is turned about its bond,
  five degrees at a time, to where the drawing reads best, its bonds kept
  clear of the whole letter of an H beside it (ginkgolide B's OH).
- **A phosphate, a sulfonyl**: a phosphorus or sulfur with four bonds is a
  cross square to the page, the chain straight through it and a
  double-bonded O above it, as IUPAC puts double-bonded substituents on a
  chain. The O between two crosses runs straight on, so that ATP's
  triphosphate is one line; the bond joining a cross to a zigzag gives way,
  to 150 degrees. One that is a stereocentre is drawn as one (below), not
  as a cross.
- **A stereocentre with four bonds, in no ring** (CH3-CFClBr's carbon, a
  quaternary carbon in a chain, a phosphine oxide's P, a sulfoximine's S):
  two of its bonds in the page a third of a
  turn apart, and opposite them the two that carry a solid and a hashed
  wedge, a sixth of a turn apart, a quarter turn between each and the
  bond beside it (IUPAC 2006 ST-1.1.1; IUPAC 2008 GR-4.1.3) - never a
  cross, which with one wedge is the form ST-1.1.4 rules out for four
  acyclic groups. A double bond is never wedged: a P=O, an S=O and an S=N
  are among the two in the page (ST-1.5). The wedged two are the smaller
  groups: an end before a
  group that goes on, a heteroatom end before a carbon one, then the one
  written smaller; the chain runs on through the two in the page, and the
  bond to another centre is one of them. Of the two ways round, the one
  that keeps all four bonds off the page's axes, where the drawing could
  be taken for a Fischer projection (`assemble.ts` `isFourCentre`,
  `centreRoles`; scored so in `metrics.ts`, and its bonds not turned to
  make room for labels).
- **A bond between two metals ends at their symbols.** Lying along the
  line at a bond's own length, the symbols of (AcO)2Mo and Mo(OAc)2 leave
  nothing of the bond between them, and its lines ran over the o of one
  (a bond is seen for a third of itself whatever its labels). Clean-up and
  a SMILES's first drawing set the smaller side out whole along such a
  bond, where no ring holds it, till that third is seen clear of both
  symbols (Workspace/chem/engineLayout `roomForLabels`), as they do for a
  label at a chain's end. A bond as drawn by hand is not touched.
- **Straight through, beryllium of two bonds**: BeCl2, in no ring, is one
  line, as ZnCl2 is: its two bonds leave it no lone pair (`straightThrough`).
- **Straight through, as asked**: an atom given `linear` (`perceive.ts`;
  Clean-up gives it to the end of a double bond drawn straight, its
  configuration not given - IUPAC 2006 ST-4.4) is drawn straight through,
  as an allene's middle is, its two bonds in one line, and scored so
  (`straightThrough`; `Geometry.straight` in `metrics.ts`).
- **At a ring atom**: one bond out goes straight out, along the bisector;
  two (a gem-dimethyl) go close together, 60 degrees apart about it; more
  split the room evenly. A substituent never takes the 120-degree side of
  a zigzag's corner; only a small ring's own angles excuse it. How far a
  drawing misses the bisector, and how far it bends a trigonal atom in no
  small ring from 120 degrees, is read of it too, and not scored
  (`bisectorMisses`, `trigonalBends` in `metrics.ts`); where the steps
  that set a drawing right leave either bent, the last step sets it
  straight again wherever nothing comes into the way for it (section 5,
  *The angles, last*). A proline's N and alpha carbon with a peptide's
  main chain running through them are the one exception: their bonds out
  lie 24 degrees off by rule, and are not read (a peptide's main chain,
  below). Beside a narrow gap between rings - three five-membered rings
  round one atom leave 36 degrees between two of its neighbours - each of
  the two leans its bonds out of the gap, up to 40 degrees and keeping 35
  from its own ring bonds, rather than pointing them across it at the other's
  (bilobalide's C4 and C9, even with the gap eased: pointed at each other,
  C4's OH was turned into its ring, and its four bonds left in half the
  page). Not in a bridged system laid flat, whose narrow gaps are where a
  bridge was pressed into the page.
- **A three-membered ring fused on another**: each ring a regular
  polygon, the two abutting on the bond they share, the triangle outside
  the larger ring, its tip in no ring and on no bond (IUPAC 2008
  GR-3.3.1, GR-3.3.3). At each shared atom the two rings' angles then
  add: 60 + 120 = 180 on a six-membered ring, 60 + 128.6 on a seven (171.4
  the shorter way round), 60 + 108 = 168 on a five. A squatter triangle
  brings that under 150 only where it no longer reads as a ring, so the
  angle stays. A fourth bond at a shared atom goes on the bisector of the
  sector the two rings leave free (GR-4.2.2; phorbol's C3 OH); an H there
  is a fusion's H, drawn upright where it has room (section 6). One group
  on the tip goes straight out (GR-4.2.1). A pair there goes 90 degrees
  apart about straight out, 45 each side (`TIP_PAIR_HALF` in
  `geometry.ts`), not 60: at 60 each group carries on one of the
  triangle's sides, and with the larger ring's bond through the shared
  atom in line as well, one straight line runs through ring bond, side
  and group, the other group crossing it, and the triangle is hard to see
  (phorbol's and ingenol's gem-dimethyl). GR-4.2.3 gives 90 for a
  four-membered ring; for a three-membered ring's tip it is the
  maintainer's ruling. A pair on a three-membered ring fused on nothing,
  or on any larger ring, stays 60 apart. The pair's two bonds are
  measured 15 degrees off the lattice where straight out is on it - by the
  score, and where the drawing is set square (section 3) - so that they
  neither cost the drawing nor turn it (`metrics.ts`, `squareUp` in
  `engine.ts`).
- **Not opened past 150 degrees**: a ring atom with one group out - in a
  ring system with no ring of nine or more and none bound to a metal (a
  ligand's ring is set about its metal, section 7), its bonds single, two
  in its ring and one out of the ring system - keeps its group near its
  bisector through every step after it is placed: none turns it so far
  that two of its bonds stand more than 150 degrees apart, or all three to
  one side (IUPAC 2008 GR-4.2.1, GR-4.2.2; on a five-membered ring the
  group is then at most 24 degrees off its bisector, on a six-membered
  one 30). The steps were taking it there: a sugar turned round its
  anomeric carbon to face the way a sugar is drawn (doxorubicin's
  daunosamine, its glycosidic O left straight on from a ring bond); a
  chain turned about its ring atom to clear the rest (okadaic acid's C29);
  an OH turned to clear a label (ouabain's C10, the steroid's C-1: room
  is now made for it within 150 degrees by moving the 19-CH2OH beside it,
  *Room made within* in section 5).
  Rejoining and untangling hold such an atom only where it would end
  opened: they may open one on the way where a later step sets it back
  (kainic acid's C7; a sugar's anomeric carbon, its root then set on its
  bisector), so the drawing is made without the hold there, and made again
  with it where an atom they opened is still opened at the end - each
  piece from the same finalist as before, so that the drawing faces the
  way it did (held, okadaic acid's other finalist read best, turned over) -
  and that drawing kept where it reads as given with no more faults. An
  atom already so before a step is left as it is - as placed, a group
  leaned out of a narrow gap may stand so (ginkgolide B's C16 and C22) -
  and a move that opens one is still taken where it takes away a crossing
  of bonds, which hides more than a wide angle does (bilobalide's C9, its
  OH turned off the groups of the tert-butyl's carbon across the gap). A
  sugar hung on a macrolide is not held: its own steps turn it to its face
  and set its roots (*Sugars and nucleosides*). A chain's branch points
  are held the same way by untangling in a cyclic peptide (`openedFlat`).
- **An OH out of room**: a ring atom's OH stands past 150 degrees, or with
  its atom's three bonds to one side, only where it has no room within -
  every place within puts its O on another atom (half a bond) or on a bond,
  an atom on its bond, its bond across another, or its label within 0.8 of
  a bond of another label, as the measure has them - and none is made by
  moving the group in the way (*Room made within*, section 5); and then
  clear where it stands, at least 30 degrees from each other bond of its
  atom, no two of them more than 165 apart the shorter way round
  (`testdata/roomOut.ts`). Ouabain's C10 (the steroid's C-1) stood so,
  every place within running its OH into the 19-CH2OH's O or crowding
  that O's label: room is now made for it. On the benchmark and held-out
  molecules an OH stands out of room only on an atom drawn in a solid
  view, whose bonds the solid sets and which no step after moves:
  tetrodotoxin's C4 and cellobiose's C12, in its chair.
- **Opened, and listed**: every atom the engine draws with two bonds more
  than 151 degrees apart on the benchmark and held-out molecules (with
  four bonds, only where the other two lie on one side of that pair) is
  listed by molecule with why (`testdata/splay.ts`, a test on each list).
  Accepted, by the maintainer's ruling: an atom of a sugar drawn as a
  chair, and of a cage drawn in perspective, whose bonds the solid sets.
  The rest are known faults - a group off its ring atom's bisector;
  junctions where a large ring or many rings meet; atoms of rings of nine
  or more - and leave the list as they are put right. A drawing that opens
  an atom not listed, or one wider than listed, fails. Nor listed, an OH
  out of room (above). Not counted at all, by the drawing and its rings
  alone (`countedApart`): a pair of ring bonds whose angle is the sum of
  two rings' angles at the atom, within 3 degrees, the rings abutting on
  its bond to a third ring neighbour - two regular rings of eight or fewer
  sharing that one bond (a three-membered ring fused on another, above; a
  beta-lactam's four-membered ring on its five-membered one, 90 + 108, 162
  the shorter way round), or two six-membered rings sharing two bonds
  drawn flat, the bridge between them at the middle of one, 120 + 60
  (sparteine; GR-3.3.4). No drawing of those rings as they must be opens
  the pair less.
- **Parts joined**: where two parts each with rings of their own meet at a
  single bond - a sugar on its glycosidic oxygen, taxol's side chain on
  its ester - each is drawn well on its own and then joined, the angle at
  the join giving way to them. So too a long chain hung from a branch (a
  lipid's acyl chains on its glycerol): drawn straight, then joined. A
  sugar's ring may also be turned right round on its own atom at the join,
  or seen from its other face, to face the way a sugar is drawn; any other
  ring keeps its bond in along its own line but for that give.

## 3. Square to the page

The ring system the molecule is built round - the one nearest all the
rest of it, the largest of those - is the frame, and it is set square on
the lattice. A ring hung off it that cannot be square as well is left askew
rather than the frame tilted to meet it halfway. A frame whose own rings
cannot all be square together (fluorene's two benzene rings either side of
a five-membered one) is set with its long axis level.

Among the ways of setting the frame square - six turns, and their mirror
images; twelve for a frame of squares and no hexagons, whose sides can
lie level either way round, and for a frame of five- and seven-membered
rings, which lies on the lattice no way round and is set on it only by
its bonds out (proline's carboxyl level, its ring symmetric about it) -
the drawing takes the one that reads best (section 4).

A molecule with no ring that can lie square is then turned the little way
that brings its bonds out nearest the lattice - a pair on the tip of a
three-membered ring fused on another (section 2) taken as on it where
straight out is, each of the two 15 degrees off: taken as they lie, the
pair alone turned ingenol 19 degrees from where its other bonds set it.
One drawn as its own mirror
image is square by that mirror instead: N-bromosuccinimide is set with its
N-Br upright and its two C=O alike either side. It is never tilted to bring
one C=O onto the lattice at the other's cost.

A cyclic peptide with a tail (section 4) is turned so as well, by its
bonds, even with a six-membered ring on it that could lie square: such a
ring holds it only where it already lies on the lattice, each of its bonds
within half a degree of it. One whose ring is drawn by its class
(section 2, *A macrocycle by its class*) is turned by its tail's bonds
alone - its main chain's longest stretch on no ring - since an odd ring is
closed off the lattice along some of its runs and the tail leaves it from
one that is on. One with no tail is turned a multiple of 30 degrees
to lay its ring's long axis level (`engine.ts` `ringLevelled`), its bonds
staying on the lattice. The tail is laid on from the ring along the
line the ring sends it, so a ring off the lattice would hold the tail off
level: teixobactin's phenyl, on the phenylalanine at its tail's N end, lay
nearly 3 degrees off and held the whole tail as far off level, and
polymyxin B1's tail lay off level the same way. Such a piece is
turned before room is made for its labels' H's (section 5), so that each
H is given room where it will be written: an H's place beside or above its
symbol goes by the way its bonds leave it, and a turn of a few degrees
made after could put an H that was clear into something (`squareUp` in
`engine.ts`).

## 4. Reading order

- **The long axis level.** A drawing is wider than it is tall, and its
  chains run level.
- **Fused rings as IUPAC orients them for numbering**: as many rings as
  possible in a horizontal row, then as many as possible above and to the
  right of it. Phenanthrene's third ring goes up and to the right; a
  steroid's A and B rings form the row, with C and D above and to the right
  - the way steroids are always drawn.
- **A steroid's frame from its skeleton.** Where the core finds a steroid
  skeleton - seventeen carbons bonded as cyclopenta[a]phenanthrene, each
  at its locant (`chem/perception/steroids.ts`, read from the table of
  `locantParents.ts`) - only the ways of drawing the piece that lay it as
  the steroid rules orient it go on (3S-1.4): ring A to the left of B on
  a level row, C 60 degrees up from B, D to the right of C, so C-3 is the
  far lower left and C-17 the upper right (`steroidFrame.ts`). This comes
  before anything hanging from the skeleton is weighed: a sugar on its O
  at C-3 takes its place from the steroid, its anomeric carbon toward it,
  never the steroid from the sugar - ouabain was drawn end for end, its
  ring D at the lower left, because its rhamnose read better so; a group
  that crowds another is set right within the frame, never by turning the
  skeleton round - withaferin A fell to the right for its ring order.
  Where no way of drawing the piece lays every one of its steroids so,
  all are weighed as before. A ring fused on (a spiroketal at
  C-16 and C-17, a 5,6-epoxide), a double bond or an aromatic ring A
  leaves the skeleton what it is; an N in a ring, a ring made larger or
  smaller, or a bond across makes it no steroid here.
- **C-18 and C-19 straight up, the neighbour moved.** The angular carbons
  stay where the skeleton sets them, straight up from C-13 and C-10:
  rejoining, untangling and every step after hold them, so none turns a
  side of the drawing with one in it, nor draws its bond longer to clear
  something (spironolactone's C-18 was drawn 1.6 bonds long by
  untangling). Where the drawing as the page will show it still has a
  fault round one - an atom on an atom or a bond, a crossing, a label's H
  in the way, the H's on centres counted - room is made by moving the
  neighbour: the group C-18 or C-19 carries (a 19-CH2OH's O) turned up to
  75 degrees off straight on and drawn up to 0.4 of a bond longer, the
  bond to C-18 or C-19 drawn up to 0.3 longer, still upright, and the two
  groups off the skeleton nearest it (a 1-OH, an 11-OH) each turned whole
  about its ring atom up to 30 degrees either way, never opening a ring
  atom past 150 degrees (section 3, *Not opened past 150 degrees*). The
  ways are measured in order of their faults before the H's on centres
  are drawn, then their score, and none where even the first has as many
  faults as the drawing now; the first that leaves no fault and states
  every centre stated now is kept. Where none does, the way with the
  fewest faults is kept where it has fewer than the drawing as it stood
  and states no fewer centres; among as many faults, the one with fewer
  centres unstated, then fewer labels crowded, then the better score
  (`roomAtAngular` in `steroidFrame.ts`). Ouabain's 19-CH2OH stands
  between its 1-OH and 11-OH, and room is then made for its 1-OH within
  150 degrees by the step that does so for any ring atom (*Room made
  within*, section 5): its C-19 drawn 0.3 longer, its O turned 50
  degrees and drawn 0.4 longer, the 11-OH 30 degrees off its bisector,
  the 1-OH 30 off its own. Cortisol's 17-OH
  crowds C-18 once C-18 stands straight up (it leaned 14 degrees, beside
  the 11-OH): the 17-OH and the side chain beside it are each turned 10
  degrees, and C-17's two bonds out then lie 10 degrees off its bisector,
  where they lay on it before.
- **A bridged or compact polycycle lies as its parent skeleton.** No general rule gives the way round of a bridged or compact polycycle; the way its class is drawn is a fact of its parent skeleton, held in the core one line per skeleton as the steroid's is (`chem/perception/skeletonParents.ts`): ingenane, saxitoxin, artemisinin and gibberellane. A structure has one where a set of its atoms is bonded as the parent's skeleton, each of the element its locant has, with no bond between two of them that the skeleton has not - found by the graph alone, never by a name, so a derivative (ingenol 3-angelate, decarbamoylsaxitoxin, dihydroartemisinin, gibberellin A1) has its parent's line; a set of atoms that has the skeleton in more than one way is not given. Each line says how the skeleton lies: one part of it at the left, another to its right, the line between their middles rising by so many degrees, and a third part below that line - which says which face is toward the viewer. Of the ways a piece is grown, only those that lay each of its skeletons so - the rise within 30 degrees, half the lattice's turn, and the third part below - go on to be set right, before anything that hangs from it is weighed, as a steroid's frame is (`skeletonFrame.ts` `skeletonsLaid`); where none does, all are weighed as before. A way of growing a piece is a turn and a mirror of one drawing, so the fact chooses only which way round the skeleton lies and which face is shown: never the shape of a ring, nor a cage's perspective. So ingenol lies with its five-ring at the left and its cyclopropane at the upper right, where it lay end for end; saxitoxin with the carbamate arm on C-6 up, the five-ring's guanidine at the right and the pyrrolidine below, where it was seen from its other face; artemisinin with its peroxide at the left, its cyclohexane to the right and its lactone below; gibberellic acid with ring B's C-5 and C-10 at the left, ring A beyond them, rings C and D at the upper right and the 6-carboxyl down - read from ring B, since ring A is drawn in perspective.
- **A row of fused rings rising to the right, and the principal of two ring systems at the lower left.** A ring system of three rings or more, each of eight atoms or fewer, fused and not bridged, with no metal in it - a phenanthrene's, a terpenoid's, a steroid's - is a row: it lies more or less level, its extra rings toward the right and the top (GR-3.4.2), so the long axis of its ring centres rises to the right or lies level, within 15 degrees of it (half the lattice's turn), and never falls. A system whose centres have no long axis - three rings round one atom, coronene's seven - is no row; one standing within 15 degrees of upright does not fall. Where a piece's only ring systems are two, joined by one bond, the principal one (GR-3.4.1: the one with more rings, then larger rings, then more multiple bonds, then more heteroatoms, asked of the core: `chem/perception/ringPairs.ts`; none where the two are alike in all four, as biphenyl's) lies at the lower left of the other (GR-3.4.3): its middle a quarter of a bond or more to the left of the other's, and not above it - nicotine's pyridine at the lower left of its pyrrolidine. Only where the principal one is a lone ring and neither ring is drawn as a sugar's: a fused system is laid by its own rules first, what hangs from it after (diazepam's phenyl, a flavonoid's B ring), and a sugar's ring by its own. Neither is judged in a piece with a ring of nine or more: such a piece lies as its macrocycle's drawing sets it (actinomycin D's phenoxazinone row is left as that drawing lays it, its two halves each other's mirror image). Of the ways of drawing a piece alike in what the rules above judge - nothing misstated, no more faults - those that breach these least are taken before the score orders the rest, today's choice too (`ringRows.ts` `rowsLaid`); and where only the best few ways from each start go on to be finished, the best of those that breach least goes on with them (`firstAndLaid`). So abietic acid lies with its acid ring at the lower left and its isopropyl ring at the upper right: it was drawn the other way round, its row falling, because the score weighed its acid's place on the right and its long axis level more than the order of its rings. The measure reads both, weighing nothing (`layoutMetrics`: `rowRise`, the rows that fall; `systemsOrder`, the pairs out of order). A row falling by less than 15 degrees is level here: brevetoxin B's and lysergic acid's lie as they did.
- **A macrolide's frame from its ester.** Where a ring of twelve or more holds an ester - its carbonyl carbon and the O bonded to it both ring atoms (`chem/perception/macrolactones.ts`) - and is read as a macrolide (*A macrocycle by its class*, above), only the ways of drawing the piece that lay that ester on the left go on, the frame chosen before the score orders the rest (`lactoneFrame.ts`): the carbonyl carbon C-1 and the ring O each a quarter of a bond or more to the left of the ring's middle. Which way up, the ester at the upper left or the lower left, is the score's: a glycoside's aglycone at the upper left and its sugars at the lower right (*Rings hung on a macrocycle*, below), so amphotericin B and nystatin lie with their polyol along the top and their ester at the upper left, erythromycin with its sugars at the right and its ester at the lower left. Where the score leaves a drawing and the same turned over top to bottom alike - one the other's mirror image - the one whose ring, numbered from C-1 away from the ring O and round to it last, runs counterclockwise is taken first: that is all the way the ring runs decides, never weighed against the score (`lactonesCounterclockwise`; `bestFirst` in `engine.ts`). It decides sirolimus, its ester and its pipecolate at the upper left and its pyran at the lower left; zearalenone, its ester at the upper left above its benzene; and brefeldin A, its ester at the lower left. Tacrolimus is not yet drawn as it is usually drawn, its ester and its pipecolate at the upper left: its ring, laid out anew for its C=O (*A large ring's C=O out*, section 2), has its ester at the lower left, as a ring laid out anew has where that costs little (at most 1.5 of the score: `LOW_MARGIN`). Where a ring holds several esters, the ester is the one the core's locants number the ring from (its ring O 1, its carbonyl carbon 2: `lactoneNamedFrom`); where they number none so, the first of them by the canonical ranks - so a macrodiolide is laid from the same ester whatever order its atoms come in. A ring whose atoms are a cyclic peptide's or depsipeptide's (valinomycin, actinomycin D) is laid by its residues, not by an ester in it. A ring that carries rings joined to one another, fused or spiro - ivermectin's and avermectin B1a's spiroketal and hexahydrobenzofuran - lies as those rings set it: ivermectin with its spiroketal at the upper right and its ester at the lower right. Where no way of drawing the piece sets the ester so, those that breach it least go on, and the score chooses among them. The measure reads the side the ester is on as well, a carbonyl carbon not left of the ring's middle by half a bond weighing a little (`layoutMetrics`: `readingOrder`); of a cyclic peptide's ring with an ester in it, a depsipeptide's, laid by its residues and not as a macrolide, it reads more: the ester at the lower left, the ring running counterclockwise from its carbonyl carbon, each weighing a little (daptomycin, teixobactin) - no frame sets those.
- **A lone six-ring standing on its axis.** Where a piece is one ring of six atoms with what hangs from it, and that ring is the piece's parent - it carries the principal characteristic group (the senior class of the piece's groups, P-41), at least as many of them as hang elsewhere, or the piece has none - and of its three pairs of opposite atoms exactly one has a group on both atoms (an atom out of the ring, H not counted; a ring C=O's O is one), the ring stands on that axis: upright, within 15 degrees (half the lattice's turn). The end on top is the one that is or carries an acyl carbon, where only one does, so that its C=O stands up; else the end with fewer heavy atoms hanging from it, the larger group hanging below; else either. The ring atom off the axis that carries the principal group, where one alone does, is to the right of the axis by a quarter of a bond (GR-3.1.2). All of this is asked of the core (`chem/perception/ringAxis.ts` `ringAxesOf`): menthol stands with its methyl on top, its isopropyl below and its OH to the right; shikimic acid with its carboxyl on top and its three OH below; limonene and carvone with their methyl on top, carvone's ring C=O to the right. Where the chain is the parent (ibuprofen, paracetamol, capsaicin), where no pair or more than one pair carries groups (salicylic acid, cyclohexanecarboxylic acid, durene), or where the ring is drawn as a sugar's, the ring lies as any ring does. The choice is the way round's (`ringRows.ts`): of the ways alike in what the rules above judge, those that stand least far from this are taken - off upright outweighing the top end below, which outweighs the principal group on the left (`axisBreaches`, 4, 2 and 1) - today's choice too. The score's axisTilt and aspect rise by it, as an upright ring is taller than wide; the ruling outweighs them.
- **A fusion H upright.** A stereocentre where rings of five to eight are
  fused (not bridged, not on a macrocycle) gets its H drawn last (section
  6), but the way the molecule is turned is chosen counting it where it
  will go: a turn that leaves it no room to stand upright is the worse for
  it. So lovastatin's hexahydronaphthalene lies in a row with its 8a-H
  straight up, as it is always drawn, rather than aslant with the H
  squeezed beside its ester.
- **A biaryl hung anti**: a ring system hung from a ring's atom by a
  bond, where both have something beside the bond, is hung the way round
  that puts the heavier of each on opposite sides - BINOL's two OH, BINAP's
  two PPh2: grown the other way, BINAP's phenyls fell on its other
  naphthalene. No step that sets the drawing right afterwards turns them
  syn. Where two things beside the bond on one ring are as heavy, neither
  side is the heavier, and the rule does not apply.
- **A benzene ring at the left of its ring system**, where reading
  begins: indole, quinoline and coumarin with their benzene rings on the
  left, estradiol's aromatic A ring, griseofulvin's, reserpine's indole at
  the upper left of the rings that follow it. The heteroatoms of a ring
  fused to it go below: quinoline's N, indole's NH, coumarin's O at the
  bottom, and so morphine's ether O and strychnine's indoline N, as IUPAC
  draws morphinan and strychnidine. Which way up a ring system is comes
  before how the rest of its rings lie. It is counted by the ring, not by
  its atoms: a methylenedioxy's two O are one ring the wrong way up, and
  berberine's N, in two rings fused to benzene rings, goes to the bottom
  before them (the maintainer, 2026-10-11). A benzene ring is six carbons
  each with a double bond in the rings, however its Kekule structure is
  written. A flavonoid is the exception (the
  maintainer, 2026-10-11): the ring O of a chromane or chromene with an
  aryl ring on the atom next to it, or the one after - a flavone's, a
  flavanone's, a catechin's, an isoflavone's - stands at the top, its B
  ring to the right, as they are always drawn.
- **Seen from the face its angular groups are on.** A ring system has two
  faces, and a drawing from one is the mirror image of a drawing from the
  other, every wedge a hash. It is drawn from the face its angular groups
  are on - the one bond out of the rings at an atom with three ring bonds:
  a steroid's methyls, a terpenoid's, taxol's - so that
  they stand in front of the page on wedges, as a steroid's do: the way
  IUPAC orients a steroid makes its beta face the one in front, and
  natural steroids and terpenoids have their angular methyls beta. (A cage
  shows the face its own drawing gives it, section 2; a macrocycle lies as
  its own conventions have it; a polycycle whose parent skeleton has a
  line in the core shows the face that line gives it, *A bridged or
  compact polycycle lies as its parent skeleton* above. Artemisinin's
  peroxide is then behind the page and its C-3 methyl on a hashed wedge:
  read flat, as a wedge is read, the peroxide's O lies between C-3's two
  other ring bonds, and only a hash on the methyl reads 3R, as it is; a
  solid wedge alone would say 3S, which the cage cannot have. Drawn with
  a solid methyl, the peroxide's bond must be hashed too, and Meno's
  reader, rounding the four bonds to the quarter angles, takes that pair
  as saying nothing.)
- **A ring system to the left of the chains that leave it.** The ring
  system is what the molecule is; its chains are read after it.
- **The first carbon of a chain on the right.** The carbon a chain is
  numbered from - the carboxyl of an acid or an ester, a sugar's anomeric
  carbon - is at the right-hand end. Most conventions follow from this one:
  - acids, and fatty acids, with the COOH on the right, and an acyl chain in
    a lipid with its carbonyl on the right and its tail to the left - a
    phospholipid's two side by side, and a triglyceride's first two; its
    third leaves the glycerol to the right, its carbonyl at its left, as
    triolein is drawn - each chain's C=O up; an
    acid's C=O points up - at the end of a chain or on an aromatic ring,
    in its plane; one on a saturated ring goes where the ring's stereo
    puts it (penicillin's points down); and so does a chain's own C=O -
    a ketone's, an ester's, an amide's, the chain running on through its
    carbon - straight up wherever the zigzag lets it (GR-3.2.2, where
    below is acceptable): butanone's, methyl butanoate's. Where two cannot
    both be up (hexane-2,5-dione) one is down, the chain still a zigzag -
    one laid level by bending the chain counts as no more up - and which
    is the canonical order's; where an acid's and a ketone's cannot both
    be (levulinic acid, 2-oxoglutaric acid), the acid's is up and the
    ketone's down, the acid's never laid level for it. So too the acid's on
    a chain of eight carbons or more with anything on it and no ring beside
    it. An acid with nothing on its chain - a fatty acid, folded or not - is
    drawn as before. (A peptide's C end is the one exception: below.) Only a C=O is
    counted so: a C=N, a C=C or an S=O branch goes where the rest puts it;
  - peptides from N-terminus to C-terminus, left to right, as their
    sequences are written - the N end left of the C end, however the ends
    hang - the backbone carrying straight on through each alpha carbon and
    the side chains branching off, whichever side the drawing reaches an
    alpha carbon from: its N, its carbonyl carbon or its side chain; an
    amino acid then comes out with its side chain on the left, the COOH on
    the right (C=O up) and the NH2 below. An amino acid alone - an NH2 or a
    ring NH, a free acid, joined to nothing (the core's `alone`) - grown from
    a ring on its side chain keeps that backbone: its side chain's first
    bond, the bond on to the carboxyl carbon and the C=O on the same angles
    as phenylalanine's, the C=O straight up and the NH2 straight down, the
    ring turned to fit the backbone, not the backbone to the ring's bond out
    (tryptophan's indole, a little off the lattice so; `assemble.ts`
    `loneBackboneOf`). One whose N and alpha carbon lie on a ring of its own
    smaller than a macrocycle, with nothing on it but what hangs from that
    ring (proline, hydroxyproline, pipecolic acid; not kainic acid, with its
    second acid) is set by its backbone too: the bond from the alpha carbon
    to the carboxyl carbon 30 degrees up to the right, the C=O straight up,
    the ring on the left with its N below the alpha carbon (`ringAminoAcidOf`).
    A peptide
    of two residues or more with no ring, or whose rings are small ones on
    its side chains and its prolines' own, is
    grown from the middle of its main chain, not from a ring and not from
    the middle of its longest line, so that the
    main chain lies level and the rest hangs from it: aspartame, its NH2 the
    main chain's left end and its aspartate's acid's C=O up; angiotensin II
    and bradykinin, one straight line through their prolines; five arginines
    round a lysine with a palmitoyl, whose longest line runs out through the
    palmitoyl and leaves half the main chain a branch of it. A proline's
    ring is a pentagon that holds a residue's N and alpha carbon side by
    side, the only ring of each - proline's, hydroxyproline's (`assemble.ts`
    `onProlineRing`) - and a chain whose middle atom is on one, or is an
    alpha carbon with four bonds to heavy atoms (alpha-aminoisobutyric
    acid's), is grown from the nearest atom to it that is neither. A peptide with a ring of another
    size on its main chain (pipecolic acid's, azetidine-2-carboxylic acid's)
    is grown from a ring, as any compound with rings is: such a ring turns
    the chain off its line. A peptide's main
    chain - the N, alpha carbon and C(=O) of each residue of a run of two or
    more, from the N end's N to the C end's carbonyl carbon through every
    alpha carbon, and on through a side chain that binds the next residue's N
    by its own C(=O) (glutathione's glutamate by its gamma carboxyl: the
    core's `backbone`), the whole molecule or part of a larger one with no
    macrocycle (`assemble.ts` `levelChainOf`) - is laid as a regular zigzag,
    level, its N end on the left; a side chain off it is a branch, however
    long (a long one laid level beside it: below), and the chain is grown
    along it from the first: every bond along it
    30 degrees above or below level in turn, 120 degrees at every atom,
    each C=O straight up or down on its carbon's bisector, each side
    chain's first bond on its alpha carbon's, the N-H on the N's. It is
    held so: no later step turns or moves a group that carries one of its
    atoms or an atom bonded to one, and the piece is not squared up after,
    the chain setting it square. Its ends are held as the rest: the N end's
    N is the chain's left end, the first alpha carbon's side chain hanging
    from it (aspartame's CH2COOH below, Ala-Phe-Gly's methyl, Leu-enkephalin's
    tyrosine's CH2), and the C end's carbonyl carbon its right. A first
    residue's N written with its acyl group as one label - AcHN, BocHN, as
    Clean-up writes them - is that residue's N as any other
    (`labelledResidues.ts`), the label at the chain's left end; as a peptide
    is placed, the group is drawn out from there, clear of the chain. Read as
    no N, the label left its residue off the chain, hung from the next
    one's N, and an acetyl drawn out of it laid its O on that N's H. At the C end, where the chain runs on
    into its last C(=O) - not hung off the alpha carbon, the branch beside
    it carrying the zigzag on (a last proline's too, the chain running
    through its ring: Ala-Ala-Pro's) - what is bonded on to that carbon carries the
    zigzag on to the side, an acid's OH, an ester's OMe (aspartame's), an
    amide's NH2, and the C=O stands on the carbon's bisector, up or down as
    the zigzag's phase puts it: down where the carbon is a trough of the
    zigzag (Ala-Pro-Gly's, Gly-Ala-Pro-Ala-Gly's), up where it is a peak
    (Ala-Ala-Ala's). The acid's C=O is not held up there as it is
    everywhere else: turned up, it carried the zigzag on itself and the OH
    hung below, the chain's line broken at its last atom, where an ester's
    and an amide's ran on through it. A lone amino acid's COOH, and any
    other acid's, keeps its C=O up. The measure reads it so
    (`layoutMetrics`, its reading order): at the last C(=O) of a run of
    residues on no macrocycle, the bond to it from its alpha carbon rising
    or falling by 0.2 to 0.7 of a bond - laid on the zigzag - a C=O on the
    alpha carbon's side counts as an acid's C=O laid down does elsewhere.
    Of the two ways a zigzag can lie level,
    the one that hangs a free NH2 off the chain straight down from its alpha
    carbon, as a lone amino acid's (one of a second run of the piece); then
    the one that holds up the most acids' C=O hanging off the chain, above
    their carbon as an acid's C=O is wherever it can be (glutathione's
    glutamate's COOH stands up from its alpha carbon, the chain's N end
    below it to the left, and the glycine's acid at the C end lies on the
    zigzag with its C=O down, as the C end's is laid above); then the one
    with the chain's first alpha carbon low, the bond to it from the N end's
    N falling and the next one rising, the phase an amino acid alone is
    drawn in: what leaves that alpha carbon off the chain points down, and
    the C=O after it up. No zigzag with
    120 degrees at every atom passes level through a proline: its regular
    pentagon, the chain's bonds on its bisectors, would turn the chain the
    same way at its N and alpha carbon, by 54 degrees each, 108 in all,
    where two level stretches of a zigzag differ in way by none, 60, 120
    or 180 degrees. So the ring's bond between its N and alpha carbon is
    laid along the zigzag's line, 150 degrees at both, the chain's bonds on
    either side at 30 degrees above or below level as everywhere else: the
    chain turns by 30 degrees at each, the same way, and runs on level on
    both sides in the same phase, the pentagon on the side away from the
    two C=O's beside it (`engine.ts` `prolineLaid`, from the longest
    stretch of the chain on no ring, as grown; from the two bonds of the
    carbonyl carbon nearest the chain's middle where every residue is a
    proline). The residue before a proline hangs its side chain on the
    ring's side, and what stands at the end of it - a histidine's ring, a
    serine's OH - drawn on toward the proline comes about half a bond from
    the proline's ring, which no fault counts (a label is on a bond within
    0.4 of a bond of it). So on a chain laid level each atom of another ring
    and each label, its H where one is written, nearer than 0.8 of a bond to
    a bond of a proline's ring - as near as two labels crowd - weighs what
    an atom on a bond does, and the side chain is turned the other way or
    away (`prolineRoom.ts` `crowdingProlines`). A ring hung by one CH2 -
    phenylalanine's, tyrosine's, histidine's - drawn on toward the C end
    stands a bond straight above the next residue's N, that N's H between
    the two, and as far from the next C=O; toward the N end it stands so
    over the C=O before it. The residue at the N end has none before it, so
    its ring is turned there, over the bond it hangs by, where that gives
    it at least 0.4 of a bond more room and adds no fault
    (`ringsClearOfChain.ts`; Leu-enkephalin's tyrosine 1.00 to 1.73). A
    residue inside the chain has no freer side and stands as it did, a bond
    from the N. Sent toward the N end by another ring, the angle at its CH2
    opened, such a ring comes nearer to the C=O before it than a bond, 0.60
    in dermorphin's third residue: it goes over to the next N-H with that
    angle as it was, where it has a quarter of a bond more room there, the
    H counted (0.93 from it), and stays where a proline's ring stands on
    that side. The two bonds the chain
    leaves the pentagon by lie 24 degrees off its bisectors so, by rule,
    and the bisector instrument does not read a proline's N and alpha
    carbon where the main chain runs through them, the chain's bond the
    one bond out of each (`bisectorMisses`); it leaves out nothing else.
    A chain that ends on a proline's N is laid level up to it, the bond
    out of its alpha carbon on the pentagon's bisector, and a ring other
    than a pentagon on two atoms of the chain is left as grown. Through an
    alpha carbon of four bonds to heavy atoms (alpha-aminoisobutyric acid's)
    the chain runs straight on and its line steps up or down by a bond's
    rise, on to the N end's NH2 too where that residue is the first, though
    the NH2 is as light a branch as a methyl; the chain is level by the
    longest part of it that is one zigzag
    (`engine.ts` `setLevel`).
    A long side chain of a peptide - a lipidated lysine's, a farnesylated
    cysteine's - is laid level beside its main chain (`longSideChain.ts`).
    Long is ten atoms or more in a line on no ring from its first atom: an
    arginine's has six, an acetylated lysine's seven, an octanoylated
    serine's ten. It leaves its alpha carbon straight up or down as any
    side chain does and goes on as a slanted zigzag, a bond straight away
    from the main chain and one 60 degrees off that in turn, by as few
    bonds straight away as leave it clear; from there it runs 30 degrees
    above and below level in turn to its last atom, what hangs from it (a
    C=O, a gamma-glutamyl's acid) on the zigzag's own corners, pointing
    away from it, an acid at its end with its C=O up. Clear is no bond of
    it across another, no atom of it within 1.25 bonds of another, and no
    letters within 0.5 of a bond of other letters or of a bond, a label's
    H and its charge with it: the letters set how far off it runs, two
    bonds straight away beside alanines, four past a phenylalanine or an
    arginine. And it goes on further where its own atoms would else lie on
    each other: turned level a bond sooner, a gamma-glutamyl's acid would
    reach for the place of the C=O before it, still on the slant
    (liraglutide's, five bonds straight away). The turn from the slant to
    level is not put on a double bond, or on an amide's or an ester's C-N
    or C-O, which are trans as drawn. A side chain beside it that was
    drawn on into its way is turned over on its first bond where the long
    one is clear only so. It runs toward the C end, as the sequence reads;
    toward the N end where it is clear only so, or where it would pass the
    C end by ten bond lengths more than it would pass the N end
    (semaglutide's passes the C end by five and runs toward it). Several
    on one side of the main chain all run the same way, the one nearest
    the end they run toward nearest the main chain, so that none lies
    across another's way out. Each so runs further from the main chain
    than the one before, and the last of several may have too few bonds
    left to run level (the third of three palmitoyl lysines, an arginine
    between each two and two at either end): where no one end takes them
    all, as few as will do of those nearest the N end run toward it and
    the rest toward the C end. Of the frames a peptide is grown in with its
    main chain level, the ones that lay the most of its long side chains
    are kept, and from there a laid one is held as the main chain is. It
    is left as grown where fewer than four of its bonds would run level,
    where a double bond given cis along it turns it off its line (an
    oleoyl's), where the line meets a ring before its tenth atom (a
    dye's), where a branch of ten atoms or more hangs from it, where an
    atom of it is held, and where the main chain does not lie level: a
    cyclic peptide's, or one with a ring other than a proline's on it. A cyclic
    peptide, a peptide on a macrocycle, is drawn as any macrocycle, its
    ring where its own drawing sets it, its main chain not laid level; a
    tail that leaves the ring by a bond on no ring (oxytocin's
    Pro-Leu-Gly-NH2, a lipopeptide's acylated end) is laid after as a
    regular zigzag on from that bond, along the line the ring sends it, a
    proline in it laid as above; the piece is set square by its bonds
    first (section 3), so that a tail the ring sends along the lattice, as
    teixobactin's, lies level. It is laid so where that
    brings no fault, crowds no label, states no centre's marks less,
    bends no atom more by either angle instrument and lays the tail's
    backbone, each alpha carbon to the next, no further from level on
    average than it lay; elsewhere it stays as drawn (`engine.ts`
    `tailLaid`). A tail the ring set level already but for its far end
    is tried laid on from its own first bond too (teixobactin's
    N-methyl end, hung on its alpha carbon's bisector). On a ring drawn by
    its class, an aromatic side chain - Phe's, Tyr's, Trp's, His's - is
    laid square on its CH2: on the alpha carbon's bisector, 120 degrees at
    the CH2, the ring's axis on from its bond, or the whole side chain
    turned 30 degrees off the bisector where that crosses and crowds less
    (`sideRingsSquare`); two side chains that meet (tyrocidine A's Val
    methyl on its Tyr's CH2) are each turned whole 30 degrees off their
    alpha carbon's bisector where that leaves fewer atoms near
    (`sideChainsApart`); and no move that clears an overlap opens a branch
    point to more than 150 degrees between two of its bonds, nor folds
    one, all its bonds to one side (`untangle`, `openedFlat`). An amino
    acid alone is drawn as ruled. The carbonyl carbon of a residue is an
    acid's or what an acid makes with an O or an N - an amide's, a
    lactam's, an ester's, a lactone's - in a ring or not; a residue is an
    alpha carbon with its N and its carbonyl carbon, its side chain the
    rest of its bonds, joined to the next by a peptide
    bond, an ester's O (a depsipeptide's) no join. Which carbon is one,
    which neighbour of an alpha carbon carries the backbone on, and
    which residues make one run, is said once, in the foundation
    (`src/lib/chem/perception/acyls.ts`, `residues.ts`), and the
    layout - its growth and its measure - asks it;
  - sugars (below).
- **Rings hung on a macrocycle** - the sugars of a macrolide - to its right
  and below it: the aglycone at the upper left, read first.
- **A chain folded back on itself** - a fatty acid drawn as a hairpin, a
  prostaglandin's two chains from its ring, both running off to the right
  - has its carboxyl end above its tail: read from the carboxyl first, as
  arachidonic acid is drawn and as IUPAC sets prostane, the ring on the
  left, the chain with the acid above the other; an ester's so too, as
  its acid is (methyl arachidonate). A fatty acid with three or more cis
  double bonds in a row keeps that folded form (arachidonic acid's four);
  one with one or two lies level, stepping at each.

### Sugars and nucleosides

A flat drawing of a sugar is the Haworth projection seen from above: the
ring oxygen at the back becomes the top, the anomeric carbon (C1) is on the
right, and a group above the ring is a wedge, one below it a hash. Set on
the lattice, a pyranose has its ring oxygen at the top vertex, C1 upper
right and C5, with C6, upper left; a furanose has its oxygen at the apex.
The anomeric carbon is always on the right, and the ring's carbons are
numbered on from it clockwise: a ring is drawn from the face that has them
so. Glycosidic bonds then run from left to right, from C1
of one ring to the next (a sugar hung on a macrolide faces its aglycone
instead, its anomeric carbon toward it, whichever side that is - still
seen from the face its carbons number clockwise from, its ring oxygen
where that puts it: turned over on its link, and swung clear, once the
aglycone is set, which it leaves as it is. Then each root of its link -
the macrolide's ring atom, the sugar's anomeric carbon - whose bond to the
glycosidic O is more than 30 degrees off its ring bonds' outward bisector
is set on that bisector, so that its three bonds stand about 120 degrees
apart and a wedge on the C-O bond says its configuration with no H drawn
(Brecher 2006, ST-1.2.1): at the ring atom the O and the sugar turned
about it, at the anomeric carbon the sugar's ring, each also tried turned
over its link - so a sugar can end seen from its other face, its carbons
numbered counterclockwise, as IUPAC 2-Carb-5.5 allows for showing a
linkage (erythromycin's desosamine, its ring O at the upper left). Last, a sugar a step before left tilted off the lattice is
set square again, both roots on their bisectors and 120 degrees at the O,
the O's other bond either way and the ring on the face it was turned to,
where the drawing then reads no worse. Each is taken only where it
crosses no more bonds and brings no more atoms near each other than
before, the one that crowds least where both ways do, and else the
drawing stays as it was). A flat sugar hung by its O on a ring of a
small-ring system - no sugar's, no macrolide's: an anthracycline's
daunosamine, a cardiac glycoside's rhamnose - has its anomeric carbon's
bond to the O set on that carbon's bisector where it lies more than 5
degrees off (IUPAC 2008 GR-4.2.1), the sugar's ring turned about the
carbon and not turned over, where that crosses no more bonds and brings no
more atoms near each other; its three bonds then stand 120 degrees apart
and a wedge on the C-O bond says its configuration with no H drawn
(IUPAC 2006 ST-1.2.1). Where two anomeric carbons are linked (sucrose),
the aldose keeps its C1 on the right and the ketose gives way. In a nucleoside the base, on C1', is on the right, and the chain from
C5' - the phosphates of ATP - runs off to the left.

A nucleoside is laid from its furanose. Which rings are a nucleoside's is the foundation's (`nucleosidesOf` in
`src/lib/chem/perception/sugars.ts`): a ring drawn as a sugar's, of five, whose acetal carbon C1' carries an N in a ring that shares no
atom with it - the base's; a C-glycoside (pseudouridine) and a pyranose are not. Each piece with one is grown as well from the
furanose's ring system with its ring O straight up from the system's middle, both ways round, and turned 18 degrees clockwise, the O
toward C1', so that a pyrimidine's bond from C1' lies level with its ring square on it (`apexFrames` in
`src/lib/layout/nucleosideFrame.ts`). Of the ways a piece is grown, only those that lay the most of its nucleosides as the convention
draws them go on to be set right (`nucleosidesLaid`): the ring O above every other ring atom, C1' right of the ring's
middle and the base's N right of C1', C5' above and left of C4', each by a quarter of a bond. So adenosine, guanosine, uridine,
thymidine, deoxycytidine, cyclic AMP and ATP are drawn with the ring O at the apex and the base on the right - a purine's furanose
with its O straight up, a pyrimidine's turned so that its bond from C1' is level - and a nucleoside within a larger molecule as on its
own. A piece with a ring of nine or more lies as its macrocycle's drawing sets it (cyanocobalamin's nucleotide, bound back to its Co: *Rings of rings*).
A strand's 3' to 5' link (a dinucleotide such as CpG) lays one of its two nucleosides so, not both.

Two nucleosides whose phosphates on C5' share one atom between their two P - a dinucleotide, NAD+ - are drawn with both nucleosides
as each is drawn alone, one straight above the other, and the diphosphate upright on the left (`stackedDinucleotides`): from each
C5' its O down to the left and its P level to the left of that, each P a cross with its =O to the left and its other O away from the
other P, the atom between the two P straight between them. The two halves are set as near as they may be with no atom of one within a
bond and a half of an atom of the other - the two bonds to the atom between the P are drawn longer to span that - and a half and a
whole bond further apart, each way up; the score chooses among them, and a drawing that lays the dinucleotide so counts for one more
than one that lays only its two nucleosides.

The convention is how chemists draw a saturated oxygen ring oxygenated on its carbons, a sugar's or not, and the layout keeps it for
each such ring: every sugar unit (below), its C1 the carbon on the right, and every other ring of five or six with one O and the rest
carbons, every bond at its atoms single, two or more of its carbons carrying an O outside it - a spiroketal's ring, a polyether's -
its ring O at the top and each ring carbon beside that O carrying an O or an N outside the ring on the right, numbered clockwise from
it. Which rings these are is said once, in the foundation (`ringsDrawnAsSugars` in `src/lib/chem/perception/sugars.ts`), as the
convention's scope, not as a statement that such a ring is a sugar; the layout asks it.

What a sugar is, is the foundation's (`src/lib/chem/perception/sugars.ts`): a sugar unit is a ring of five or six with one O, every bond
at its atoms single, standing alone, with an anomeric carbon that can be named and two carbons carrying an O or an N; units joined
from a C1 through an O, N or S make a chain, whose reducing end is the unit whose C1 is joined to none of it, and which is free where
that C1 is bound to nothing holding a ring. A pyranose chain whose chairs are known is drawn as chairs, not flat (the
maintainer, 2026-12-02: sugars are in principle chairs; where it is not known which chair, flat). Each unit is a level chair: C1 at
the right-hand end, the ring O at the back right, C2 and C3 in front, C4 at the left-hand end, the ring numbered clockwise as seen
from above; its configuration in the depth, its bonds plain, its groups on the chair's axial and equatorial places, axial bonds
upright. Which chair is the one rule *Draw as chair* uses - fewer axial tertiary alkyl groups, then fewer axial groups, then the
axial groups' kinds and sizes (`src/lib/chem/perception/chairChoice.ts`) - and it is known where every centre of the ring is stated
(C1 alone may be open, its group then equatorial on a wavy bond), the two chairs differ by that rule, and C5's carbon is equatorial
in the one chosen. Every bond from a chair's ring atom stands on its axial or equatorial place (the maintainer, 2026-12-03: on a chair
the axial and equatorial positions are drawn properly, so that the position can be told from the drawing alone): an axial bond
upright, an equatorial one parallel to the two ring bonds once removed from its atom. The units of a chain lie in a row from the
reducing end, which is at the right; each chair is held level and only moved, so that the linking atom sits one bond from each of its
two ring atoms along their two places, and the angle at it is the one those places give: a link's bond is never turned. That angle
must lie between 75 and 150 degrees. A unit whose link, the unit drawn as above, would run straight through the linking atom or fold
back is drawn turned over - the same chair seen from its other side: the picture mirrored top to bottom about the ring's middle with
its depth reversed, a half turn, so that the configuration is the same; C1 still at the right-hand end and C4 at the left, its ring O
now at the front right. Each unit is decided so in order outward from the reducing end, by the places alone. So a beta(1->4) link,
180 degrees with both units alike, is drawn with the unit further out turned over, 150 degrees at its O, and a chain of beta(1->4)
units alternates; an alpha(1->4) link is 75 degrees with both alike. A link through an atom off a ring (1->6, through C6) is no such
link. Where a label on a chair meets another label, or a bond not its own, the free groups concerned turn about their ring atoms,
apart, by the least angle that clears them by the style's label clearance: a free group is turned only where its label could not
stand otherwise, by the least angle, and never to bend or open a link. Two free groups open the angle between their bonds by at most
40 degrees, half each; a free group whose partner is a link's bond, or another bond that leads on from the chair to a ring not drawn
as a chair (an aglycone's, a unit still flat beside a chair drawn by hand), which never moves, takes the whole opening alone, at most 30
degrees - no bond of a chair is drawn as far off its place as the next of the page's drawing directions, 30 degrees on. Ring atoms
never move and no bond changes its length (Rule 1 above: nothing hidden). So D-glucose's C3 and C4 hydroxyls stand a little apart, an
alpha anomer's axial group on C1 and the OH on C2 turn away from each other, and in lactose and cellobiose the reducing unit's C3
hydroxyl turns alone from the link's O. A group so turned still stands on its place for every tool that reads a chair. The turns are chosen first by what stands on the
chairs - the ring, each group's first atom, the links - so that a chair is turned alike however what hangs further out is drawn.
Then every label of the chairs is looked at whole, as the page draws it - a hydroxyl's H beside its O, a CH2OH's O one bond further
out, the labels of the units beside - and where two still meet, the first of these that clears them by the label clearance, makes
no meeting that was not there and brings no two labels that still meet closer, is taken: a CH2 group with one atom on it and no other bond (a CH2OH) drawn the other way
round, its O on the other side of its first bond, nothing turned; else the least turn of the free groups concerned, either way, each
within its limit (how far its bond already stands off its place counted in); else the two together; else a hydroxyl's label read
the other way round, HO, its H on the side away from the other label, with the least turn that then clears it. So a galactose's O4
and its O6 stand apart, as do a link's O and the next unit's C3 hydroxyl however the chairs were made (measured before: their labels
0.22 and 0.61 of a bond apart between centres, the boxes into each other), and the C2 hydroxyl beside an alpha link's O, upright at
C1, reads HO and turns from it, 24 degrees: maltose, maltotriose and maltotetraose are drawn as chairs. A label read so is kept by
the next Clean-up and by *Draw as chair*, and is read again by both. The least gap between two labels on these chairs is the label
clearance itself, 0.111 of a bond (measured: lactose, cellobiose, cellotetraose, maltose to maltotetraose).
A chain on an aglycone - a glycoside: phenyl beta-D-glucopyranoside, a steroid's 3-O-glucoside, digitoxin - is drawn as chairs on it
too. The aglycone is drawn as it is with its sugars flat, by its own rules; the chain is laid out as it would be free, the aglycone's
atom and the atoms bound to it standing for the aglycone, and set onto that drawing held level, its reducing end's C1 at the
right-hand end as ever, one bond from the aglycone's atom exactly along the place the chair gives that bond. Where the aglycone's
atom has one other bond (a glycosidic O), it may be turned about the atom at that bond's other end by up to 30 degrees from where the
flat drawing has it, keeping at least 90 degrees there between that bond and each other bond, so that the angle at it lies between 75
and 150 degrees; nothing else of the aglycone moves (a steroid's 3-O drawn 30 degrees below the level turned 15 degrees further, 150
degrees at the O). Where it has more (a C-glycoside's aryl carbon), it is not turned, and the chair's bond must stand at least 75
degrees from each other bond there. The least turn is taken, else the next by five degrees, where nothing then lies on anything - no
label on a label or a bond, no atom on an atom, no bonds crossing - and the compound reads back as given; where no turn does, or a
chain cannot be set so at all (the aglycone's bond leaves the glycosidic O toward where the chair would stand), the whole structure is
drawn flat as before. A sugar on a cyclitol - where the aglycone's atom is, or is bound to, a carbon of a saturated six-ring of
carbons three of which carry an O or an N, as in kanamycin - stays flat: chairs beside a cyclitol drawn flat would be two kinds of
one thing.
One kind per structure: the flat drawing above stays the drawing of a furanose, a nucleoside, a mixed chain, a sugar on a cyclitol
and every unit whose chair is not known, and where one unit of a structure is drawn flat, all are; so too where a label
on the chairs still meets a label or a bond, where a link's angle is out of those bounds either way round, where the chairs would have a fault
the flat drawing has not, or where they do not read back as the compound. A ring the chemist has drawn in perspective is kept as it is drawn
- a chair flipped, a Haworth ring - while it still reads as that projection (`projections/rings` `projectionsIn`). A sugar unit's ring
in depth that reads as no projection any more, an atom of it moved off its place by a tenth of a bond or by half a bond, states no
projection the chemist chose, and nor does Meno's own chair of a unit: where every sugar unit's ring in depth is one of these two,
Clean-up of the whole structure asks for the compound the drawing states as this section draws it, its depth read for the
configuration only (`projections/projection` `sugarDepthLost`). Where a ring was moved off its places, it is so drawn, every unit
alike - all chairs, or all flat. Otherwise a unit's own chair stays as it lies where the layout draws the
structure flat for a reason of its own (beta-D-mannose, a label it cannot clear): only *Draw as chair* puts such a chair there. Where an atom was pulled so far that the drawing states another configuration at the centres beside it (the page
says so as it happens), that is the compound drawn. Any other ring in perspective is kept as it lies. One Clean-up can be asked to draw
every sugar flat (*Clean up with options*, *Chairs*: *Flat*; docs/EDITOR-2D.md), and *Draw flat* draws them flat the same way; nothing of
that is kept for the next Clean-up, and the drawing style has no say in it.

This departs from the recommendations, said as one: for carbohydrates they prefer the Haworth projection (GR-3.3.1) and keep
perspective mostly for bridged ring systems (ST-3.1), while both accept the chair (GR-3.3.1, ST-3.3); the ground for the chair is
the maintainer's word and the practice of the field. Clean-up never makes a Haworth projection (ST-1.9 warns against one where a
computer must read the drawing).

## 5. Room

When parts clash, in this order:

1. **Choose among equal placements**: which side of a chain a branch goes,
   which way a zigzag turns, which way round a ring system is hung, which
   of a ring atom's two groups goes which way - each is free, and the one
   without the clash is taken (erythromycin's tertiary OH up, out of its
   sugar's way, its methyl across). A branch turned over
   is tried with what hangs on it turned back as well.
2. **Turn** a substituent off its ideal angle, as little as will do.
3. **Stretch** a bond, only if the clash is still there, and by at most
   0.6 of a bond in all.

None of these ends with bonds crossing that did not cross before, however
much else a crossing would clear.

And last, room for the H of every label: the drawing writes it beside the
symbol on the side the bonds leave free (OH, or HO where they leave to the
right; under or over the symbol only between bonds on both sides, as in a
chain's NH, and only where that line is clearer of the bonds than the row
beside the symbol, by more than a band of 10 degrees - two bonds nearly
in a line, steep, leave the row open and the line above or below on a
bond, as tetrodotoxin's guanidine NH; nearer even, it stays stacked. On
the row so, it goes on the row's clearer side - a borate's BH- with a
bond straight right is written HB- - and, the two sides alike, after the
symbol: NH. lib/layout/names `rowClearer`, `clearRowSide`, which the
drawing and the engine share). Written before its symbol with a count -
H2N - the count comes between the two, and the H stands a count's width
further out (`hydrogenWritten`): taken as beside the N, cephalosporin C's
H2N ran into the O of the C=O a bond to its left unseen. Beside another
label's symbol, on its row, an H wants a word's space: 0.8 of a bond
between the H and that symbol's middle, or OH N reads as one word
(tacrolimus's hemiketal OH, 0.69 short of its piperidine's N). Two labels'
H's want the same of each other, each with its count after it
(`hydrogensMeet`): a peptide's NH and a histidine's imidazole HN, 0.65 of
a bond apart side by side, read as NHHN. Before,
two H's met only nearer than 0.6 across, and room was made for an H only
from other labels' symbols, atoms and bonds, never from another H. Where
an H - or its count, NH2's 2 after it and set lower - would run into
another label, an atom or a bond, the bond to the atom is turned a little
or drawn a little longer or shorter - an OH, an SH - or the same is done
to what it runs into, a C=O's O or a small branch (taxol's benzoate,
clear of its C1 OH). A small ring or group hung on one bond, with the
label's atom or the atom it runs into among its atoms, may also be moved
whole about the bond's outer atom: turned, or turned over about the bond,
its atoms the other way round it. An imidazole beside a peptide's ring is
turned over so where its NH runs into one there; an acid's COOH, its
carbon on no ring, is turned over to put its OH where its C=O was. A cyclic
peptide's N and an imidazole's are both ring atoms, so before this no move
was offered for them. Such a ring or group keeps the bond it hangs from as
it is, and is moved only where that adds no fault. It is the smaller side of that bond,
never the rest of the piece turned about the atom beyond: Co(dien)Cl3's
chelate rings and Co, turned so about a Cl, would be the whole drawing
turned, off the three lines through the metal.

The moves made for two H's that meet are kept only where the drawing they
leave, read as the page will draw it, has no label ink where the drawing
made without them has none (`labelsLanding`, lib/layout/labelsRead): each
label set by the drawing code itself in the default style, read the way it
is put to read, its symbol, its H and the H's count each as the font
shapes it, with the H's drawn on the stereocentres and the wedges drawn.
Where a glyph of any label then lies on a bond - within 0.02 of a bond
past the line's half width, a bond of its own atom apart - or on another
label's glyph, and does not without those moves, the drawing without them
is kept. They are judged on the drawing they leave, not one by one: an
imidazole turned over can put its NH by the ring next to it, which the
next move then clears. Gramicidin S's
ornithine H2N, cleared of the H of the H2N beside it, would put its 2 on a
hashed bond; the two are left crowding each other as before. Only these
moves are judged so, and the measure itself still takes no account of an
H's count on a bond: counted there, it moved other drawings that had no
label to clear. Gramicidin S's other H2N has its 2 on a bond, with these
moves or without.

The moves come in four kinds, by what they bend. First those that keep
every angle drawn by rule (a trigonal atom's 120 degrees, a ring atom's
bond out on its bisector) and turn a bond about a chain atom only to open
the angle there, to 150 degrees at most (`OPENED_TO`, below); a bond drawn
a little longer or shorter bends nothing and is among them. Then those
that close a chain atom's angle or open it past 150 degrees; then those
that bend an angle drawn by rule; last those that leave one more than 30
degrees off its rule, taken only where they leave fewer H's written into
something, or where the best move that bends less would add a fault. On a
piece with a sugar drawn as a chair, where a label left in the way draws
the whole sugar flat (`chairsPlaced`, its faults), they are also taken
where they leave fewer labelled atoms with something in the way and no
move that bends less betters the drawing at all: N-acetylglucosamine's
acetamide is turned so, its methyl 40 degrees off its place at the
carbonyl carbon, as it always was. In a round whose best move clears a
label - fewer labelled atoms with something in the way, or fewer H's
written into something - a move of a later kind is taken only where none
of an earlier kind leaves as few labels and H's in the way, with no more
faults: the chain atom next out gives way before the ring or trigonal atom
does, here as in setting the angles right below.
The faults are counted as the finished drawing will have them, with the
H's drawn on its stereocentres (`drawnFlaws`): alpha-amanitin's best move
that bent less left such an H on a bond, a clash the drawing never had.
Nor is a move that bends less taken where, read as the page will draw it
(`labelsLanding`, above), it leaves a glyph of a label on a bond or on
another label where the best move leaves none: romidepsin's stacked NH,
which the best move clears by bending an angle drawn by rule, stayed on a
side chain's bond after a move that bent only a chain atom's angle, ink
the measure counts as no fault.
Bacitracin A needs no move for two H's that meet: its ring drawn with no
dent, its peptide NH and its histidine's imidazole NH are 2.6 bonds apart.
Its imidazole, its phenylalanine's ring and its aspartate's acid stand
square on their CH2's, 120 degrees there and each bond of one length; only
its asparagine's CH2 is opened, to 130 degrees. A move that
clears no label and only eases the crowding round them is taken by its
score alone, as before: ordered by kind as well, the moves after it went
otherwise, and vinblastine ended with a 10-degree trigonal bend it never
had. The H is never moved under the symbol to make room, and no move that
crosses bonds is taken, nor one that runs a bond through a label it
moves, with the room the page keeps round a label (`labelsCrossed`),
where none ran through that label before - every atom drawn as it is,
only the labels the move carries read, and without the wedges and the
H's drawn on centres, whose placing would cost every move tried more
than the reading (`engine.ts` `carriedThrough`). Those labels are read
from the part of the drawing round them: the labels and the sides of
the double bonds are worked out from the whole drawing, as the page
does, and only the bonds within a bond length of a label's farthest
glyph are read, drawn with every bond three bond lengths further out
(`labelsRead.ts` `labelsLandingNear`); a check run reads the whole
drawing as well on every call and counts where the two differ
(`npm run layout-drawings -- --check-near`): bryostatin
1's hemiketal OH, in the pocket its macrocycle leaves between the two
pyrans joined by their CH2, was shortened and turned into that CH2's
bond.
Nothing else is moved for it: the drawing is set first, its H's last.
A label lying on a bare vertex it is not bonded to - nearer than 0.6 of a
bond, its letter running into the bonds that meet there - is given room
the same way and at the same time (`labelsOnVertices`): vancomycin's acid
C=O had its O on the corner of the benzene ring beside it, and forskolin's
9-OH sat on its ketone's carbon. A label already on one of the bonds
that meet there is a clash, and is not counted on the vertex as well:
one piece of ink, one fault. It is counted only then, not while the
parts are set, nor in turning a sugar to its face (a macrolide's sugar
turned over for it crowded an OH on an OH); on the sheet, as half a
crowding. So are two labels whose ink comes near - symbol on symbol, or
H on H, where the drawing puts each, with less than half a bond of paper
between them (`labelsCrowding`): cortisol's two HO's, one straight over
the other a bond apart, read as two lines of text. Besides the small
moves, a branch hung from a chain atom with nothing else on it may be set
on the chain's other side, the other way its zigzag goes: cortisol's
CH2OH, its HO turned off the 17-OH. No move is taken that leaves a
stereocentre of a solid, which the drawing showed for sure, unsure - the
way a group's bond leaves it is what shows it (tetrodotoxin's, none
wedged). And the turn that sets a piece square (`squareUp`) is read from
the drawing before these moves: a label's bond turned to clear another
does not turn the whole.

Semaglutide, 291 atoms, has some 1600 such moves tried, each scored as a
whole drawing. Four things keep that work small; none of them changes a
drawing, to its last digit. What lies near a label is found by the square cells of the page the
atoms and bonds lie in (`cells.ts` `cellsOf`), in the order of the atoms,
and the reader's own test is then made of it as of any pair: the work for
each residue is the same however long the peptide. What is worked out of a
few atoms' places alone - an angle, a bond's length and direction, where a
label's H goes - is kept while those atoms lie just where they did
(`metrics.ts` `keptWhere`, `keptAlong`). A move is measured only as far as
shows it to be no better than the best so far (`scoreUnder`): every
measure adds to the score and none takes from it, so the quick ones are
read first, then the labels, and what is drawn over what last, each only
where the score may still come out under. And a drawing the step comes
back to - it is made a second time without the moves for two H's that
meet, to judge them by, and goes the same way until the first of those is
taken - has its moves, its wedges and its faults kept from the first time
(`engine.ts` `readOnce`, `roomForHydrogens`'s `tried`).
`longPeptideWork.test.ts` counts the places read and the lengths and
directions worked out, and fails where they grow with the peptide again.

A label whose one bond is upright may be written either way, as the
maintainer ruled: OH or HO, NH2 or H2N. Where its H written after the
symbol would run into more - atoms, bonds, names, other labels' H's -
than written before it, it is written before it (`readingsChosen` in
`metrics.ts`). That moves no atom, so it comes before every move: every
measure of a drawing reads each such label so, and the finished drawing
carries the reading out (`Layout2D.reads`) for the page to draw it so.
Clean-up writes it on the atom (`Atom.reads`), and lets go of a reading
of its own where a new drawing no longer needs it. A side the chemist
set is never overridden, and a label on a ring drawn in perspective - a
Haworth ring's, a chair's, a cage's - keeps its own rule. A label on a
ring atom of a bridge drawn across flat rings, in depth but not in
perspective, is read as on a flat ring: gibberellic acid's 3-OH, on
ring A drawn across, is written HO, its H clear of the 6-carboxyl's O,
where written OH it took a round of moves to make room for.

No bond may run through a label: through its symbol, its H or the H's
count, nearer a glyph than the room the page keeps round a label for its
own bonds (`labelsRead.ts` `labelsCrossed`, measured on the glyphs as
the page draws them). The moves above clear most; what no move clears -
a group on a stereocentre, which no move may turn, or an H that no turn
of its group takes off the bond - is cleared, as the last step, by
reading the label another way where that leaves fewer bonds through
labels and fewer labels as near to each other in the whole drawing, a
place where the two touch counted twice (`engine.ts` `readClear`). A label on an upright bond may read either way, as above;
any other element's label with H whose side nobody set may have its H on
the row beside its symbol, on a side its bonds leave free - more than 45
degrees from each, as a side set by hand (`names.ts` `rowSideFree`); so
a label on one bond off the upright may read toward the side its bond
leans to, where that side is free. And where no row is clear, its H may
stand over or under its symbol, on the side away from its bonds, by the
same 45 degrees; on a group at the end of one bond (OH, NH2) only out of
a touch, since such a group is written on its row. A metal's donors are
read so once they stand on the bonds of its shape (`labelsClear`): in
one hand of [Co(en)3]3+ the lowest N, one bond up and one down to the
right, has its H2 under it, where H2N ran into the H2 of the next.
Saxitoxin's ring NH, its H stacked
under the N on the bond from the hydrated ketone's carbon to its upper
OH, is written NH on the row; ingenol's 4-OH, its bond 20 degrees off
the upright and its H on 5-OH's wedge, is written HO. The page draws
such a reading only on a free side, and every measure reads it so.
What no reading clears, two small moves do, and no other atom moves with
either. Where a C(=O)NH2 or a C(=O)OH still touches something, its two ends change
places if that leaves fewer touches (`endsExchanged`): an asparagine
before a proline has its O, one letter, between the main chain's C=O and
its own wedge, and its NH2 in the open. And a chain's bare end that stops
within a quarter of a bond of a label not its own, as if bonded to it, is
turned to the other side of its chain where it is clear there
(`endsTurned`): a methionine's CH3 under the H2N of the chain's N end.
Last, a group of one atom - an OH, a methyl - whose label is still met by
a bond or another label, or whose bond meets a label, is turned about the
atom it hangs from, at its own length, by the least angle that frees that
place (`endsAside.ts`): tacrolimus's OH on the hemiketal carbon stood
upright with its H 0.11 of a bond from the wedge of the methyl on the
next carbon, and leans seven degrees off it now; phorbol's OH beside its
five-membered ring the same, and forskolin's 9-OH four degrees off the
wedge of the methyl beside it. It is turned for twice the room the page
keeps round a label, for half as much again where there is not that, or
for that room itself, and by 20 degrees at most (`ASIDE_MOST`); it comes
no nearer than 35 degrees to another bond at its atom, unless it stood
nearer. Nothing else is moved: no ring, no chain, no group in depth, on
a metal or in a cross of four bonds (tetrafluorobromate, whose charge
stands close to a fluorine), and no other place may come as near for it,
no centre read otherwise, no fault or crowding be added. Where one such turn does not
free the place, or what is met ends in no single atom - polymyxin B1's
NH beside a phenylalanine's ring - the drawing stays as it is.
`layout-drawings` writes each drawing's readings and its bonds through
labels, lists every drawing with one, and counts a change in them as a
difference.

### The angles, last

The steps above turn a group about an atom where that clears a crowding,
and so can leave a trigonal atom off 120 degrees or a ring atom's bond out
off its bisector. Once they are done, and before the piece is set square,
the last step goes over the atoms the angle instruments read
(`trigonalBends`, `bisectorMisses`): each more than half a degree off, the
most bent first (`straightened` in `engine.ts`). It tries the few moves
that restore the angles - the smaller side turned about the atom the way
the rule sets it, or both smaller sides; the two branches swapped as they
are set so; and each side so turned flipped over its own bond - and takes
one only where the drawing is less bent after it and has no more faults:
atoms on atoms, bonds crossing, atoms on bonds and labels' H's in the way,
all counted together, and before them anything it would misstate (a
double bond turned the other way). Nor may a move crowd the labels more,
or read more against the way a drawing is read (a sugar's ring O at the
back and its anomeric carbon on the right, a sugar hung on a macrolide
seen by default from the face its carbons number clockwise from, an
acid's C=O up): a sugar is turned over to set a bond on its bisector only
on its link to a macrolide, where that alone sets the link's roots on
their bisectors with no H drawn (IUPAC 2-Carb-5.5, an unconventional
orientation for showing a linkage). Nor may a
move leave more stereocentres whose wedges no longer state their
configuration, read back as Clean-up reads a drawing (`readStereo`): a
centre left with two of its bonds in line and its wedge between them (a
T), with two on top of each other, or with all four in half the page
states none, and Clean-up would leave the structure as drawn. The faults
are counted on the drawing as it will be finished - each label on an
upright bond read the way it reads best, and the H's the flat
stereocentres will be drawn with standing where they will stand - and,
first, without those H's: a move that adds a fault even there is not
measured further, as placing the H's is what takes the time. Avoiding
overlaps comes first, as the maintainer ruled, so a bend stays only where
every move that would restore the angles puts something in the way; the
instruments count what is left. The largest side of an atom never moves, so the way the piece is
turned is as it was. An atom of a ring system drawn in perspective, in
depth or by its forms (a cage), of a sugar's chair, of a ring bound
face-on to a metal or of a propeller's blades is left to its own rule.
Where a ring atom has one bond out, to a carbon on no ring whose two
single bonds go to heavy atoms (a benzyl's CH2), and every move above
leaves something in the way, the bond out is set on the ring atom's
bisector and the angle at the CH2 is opened to make room, to 150 degrees
(`openedNextOut`, `OPENED_TO`). The smaller side moves: the ring and all
on it turned about the CH2 and then onto the bisector, or the rest beyond
the CH2 turned about it, or either of those flipped over its own bond.
These moves are tried last, after every move that keeps 120 degrees at
the CH2, as the maintainer ruled: where the bisector alone would overlap,
the methylene's angle widens first. Gramicidin S's phenylalanines had
their phenyls' bonds out 30 degrees off the bisector, because the phenyl
turned onto it lay on the ring; with the CH2 at 150 degrees both lie on
it. The opening stops at 150: that is one step of the page's 30-degree
lattice past 120, the most a vertex can open and still read as a corner
(nearer 180 the two bonds read as one line), and the same give the engine
allows elsewhere (a proline's N and alpha carbon on a level main chain).
The rule holds for any such CH2 between a ring and the rest.

The moves go over the drawing three times at most, as a move taken can
free another.

**Room made within.** A ring atom with one group out that every step
has kept within 150 degrees may still be left past it, where a group
beside it fills every place within and the last step, which takes no
move that brings something into the way, cannot set it back. Then the
group in the way is moved instead (`roomWithin.ts`, after the last
step). The ring atom's group is set at each place within - on its
bisector, every 10 degrees off it either way, and the last place within
(24 degrees on a five-membered ring, 30 on a six-membered one) - and the
groups that come within 1.5 bonds of it there, the two nearest, are each
moved or left: a group is the smaller side of a single bond on no ring
that holds the atom so near, the smallest one that may move. Each is
turned about the atom it hangs from - a ring atom's group to its own
places within, a chain atom's every 10 degrees round, leaving no angle
at that atom under 120 (or under what it is now) - and, off a chain
atom, drawn up to 0.4 of a bond longer; and that chain atom, where it
hangs by a single bond from a ring system, drawn up to 0.3 of a bond
longer along it, its direction kept (a steroid's C-19 still upright).
Nothing is drawn longer that holds a peptide's main chain or an atom
bonded to it, nor in a piece with a ring drawn with a bridge across it:
there a group is only turned.
A way is not measured where a moved atom lands within half a bond of
another or two labels within 0.8 of a bond, where a label's H - its
whole letter, 0.35 of a bond either way of where the drawing writes it -
comes onto a bond it was clear of, where it opens another such
ring atom, or where the drawing is no less bent for it. The 36 least
crowded - the moved atoms' nearness to the rest within 1.5 bonds - are
measured before the H's on centres are drawn; of those no worse, the
least bent first, the first that is no worse when measured in full than
the drawing as it stands - faults, labels crowded, reading order,
centres stated - is kept, and where none is, the drawing is left as it
was. A piece that rejoining or untangling left opened is drawn again
with those steps holding its ring atoms (section 3, *Not opened past 150
degrees*), and room is made in that drawing, not before: okadaic acid's
C29 is held so, its chain on its bisector, and is not turned to the
edge of 150 here instead. Ouabain's C10 (the steroid's C-1) had its OH
40 degrees from C9's bond and 160 from C11's, the three to one side:
now C-19 is drawn 0.3 longer, still upright, its O turned 50 degrees
off straight on and drawn 0.4 longer, and the 11-OH (C25's) turned 10
degrees, so the 1-OH stands 30 degrees off its bisector, 90 degrees from
C9's bond and 150 from C11's, with no fault. Ginkgolide B's C22, its OH
leaned out of a narrow gap as placed (166 degrees), is left so: the
best way for it brings the H of its OH, the whole letter, onto a bond
of the tert-butyl beside it, and none that does not is less bent and no
worse.

A name - a label that is not an element's symbol: OTBS, NHBz, PPh3, as
Clean-up writes groups by name - takes the room its letters take
(`src/lib/layout/names.ts`). Its first unit sits on its atom and the rest
follows, read outward from its bond: leftward from a bond coming in from
the right (TBSO, IUPAC GR-2.3.3, GR-2.1.6), rightward otherwise - and from its bonds
where it has several, as a ring's atom has: leftward where they come in
from the right all together, none leaving to the left (an NFmoc at a
ring's lower left reads FmocN, away from the ring); a name of one unit
(TMS, Ph) so is set before such a bond, its last letter on the atom.
Whether its bonds come in from the right is one test for every reader
of a label by its side (`names.ts` `bondsFromRight`): past 10 degrees
from upright, none leaving to the left. A label is kept as read outward
from its bond, its first symbol bonded, whichever way it is shown: a
pseudohalide's NCO, NCS and NCSe are the iso forms, N bonded (an isocyanate,
an isothiocyanate, an isoselenocyanate - NCS alone is N-chlorosuccinimide,
the reagent), and CN, OCN, SCN and SeCN a nitrile, a cyanate, a thiocyanate
and a selenocyanate, so that NCO left
of its bond is shown OCN, its N at the bond - and NCS SCN, its N at the
bond, SCN NCS, its S there, each turned symbol by symbol (Se one symbol:
NCSe is shown SeCN, SeCN NCSe; `abbreviations.ts` `reversedUnits`). NC typed is CN as drawn on a
bond's left, a nitrile (the maintainer, 2026-10-11). Text read off a picture is a label as shown, and is read
by its side: left of its bond, outward from it first (NCO there a
cyanate, O bonded: GR-2.1.6; NCSe there a selenocyanate, Se bonded,
turned symbol by symbol where its units would split the Se). NC read off
a picture is CN, as typed, on either side; right of its bond or upright,
where its N is at the bond and it shows an isocyanide, the atom is unsure
and says it may be one. ONO2 left of its bond is read outward from it,
O-O-N=O, and the atom says it may be a nitrate (written on that side, a
nitrate is O2NO). A file's alias is a name, not its display,
and is read as written on either side. An atom written with what it
carries - CMe2, NBoc, SO2 - between bonds on both sides of it, whose
row would lie over a bond of the atoms beside it, or as near to one as a
charge is kept from it, is drawn in two lines, as a CH2's H are (IUPAC
GR-2.1.7): the symbol on its atom, the rest under it in a valley and over
it at a peak - on the other side where only that one is clear, as over a
bond that rises steeply to the right the rest would run along it
(`lib/chem/layout2d` `offTheBonds`) -, measured by the letters of the style
it is drawn in. While its structure is on its way to another shape, or an
atom beside it is dragged and eases to where it snaps, it changes from the
one to the other once: it is set as it was till the bonds beside it have it
so no longer, and from then on as it is set at the end (`utils/rowsOnWay`,
`Atom.rows`), however the bonds lie between. Its atom and its bonds stay where they are, and a row that
lies on none stays a row, as CO does in a chain and NBoc at a ring's foot;
so NMe in a chain is a row in Meno's own style and two lines in the ACS's,
whose letters are wider. One whose atom has an H of its own there - CHOH,
CHPh, SiHMe (`carriedPastH`) - reads wrong wherever it is parted, and is a
row at every place, told to lie on a bond where it does (`TextItem.overBond`,
`lib/chem/layoutStructures` `rowsOverBonds`): one typed there is drawn out as
a branch (docs/EDITOR-2D.md). Set by hand over or under its symbol (*Label
side*, docs/EDITOR-2D.md), it is drawn there whatever its row meets, and the
layout reckons both its lines there (`lib/layout/names` `twoLineBoxes`);
with none set, the layout reckons the row where it
lays such a label; Clean-up draws most of them out. A piece of a chain,
OCH2O or CONH, is always a row: its last atom has the bond at the row's
end, so that only its two neighbours moved apart, or the piece drawn out,
as Clean-up does, keeps its letters off the bonds. On a bond within 35
degrees of upright a name may be read either way, and is read the way with
more room - a chemist writes taxol's C4 acetate OAc or AcO under the ring
as there is space - the usual way where both have as much; the drawing
reads it as the layout reckoned it. Its letters running into an atom, a
bond, another name or a label's H (OH's H is in BzO's way as much as its
O) count as labels crowding: lightly while the parts are set, so that the
way a molecule is turned comes first, and in full last, when room is made
for them as for an H, by the same small moves (wider turns of a name's own
bond). Two names one over the other keep a line's space between them, a
quarter of a bond: with less, taxol's AcO sat on its OBz.

- Two labels share a bond's length: together they may take nine tenths of
  it (`labelShareMax`), each giving up its share past that - and, drawn,
  never more than two thirds, whatever the labels: a third of a bond is
  always seen, its end touching a label's letters or digits (13C's) where
  it must, and a wedge shows its width (`BOND_SEEN_LEAST`; the maintainer,
  2026-10-14). The two to four lines between two metals are the exception:
  run over a letter they hide it, so they end half a line's width clear of
  the letters, a third of them seen where the letters leave that much and
  0.15 of them at the least (`LINES_SEEN_LEAST`); and the symbol whose
  second letter they leave toward, within 60 degrees of level, is centred
  on its atom, which leaves them that much room: Mo to Mo in dimolybdenum
  tetraacetate, lying as well as standing. Not where a charge is written at
  the end of either symbol: it stands beside the lines, and both are as any
  bond's. What the two thirds cannot give is taken first from the
  margins past the letters, down to the line's round end touching them,
  and what is still lacking is shared so that the deeper end goes in as
  little as it can - but no end goes further into its letters than taking
  from each end alike, in proportion, would take it (`seenTrims`). So an
  end that would be left clear of its letters gives its margin to the
  other: the l of a Cl set toward a platinum is no longer run into while
  the P keeps a margin. Not cured: where both ends would run into their
  letters, they still do, as much as before - on a bond of ordinary
  length between two labels the line can still meet a letter, and only
  a longer bond takes it clear. Where one of
  them is at a terminal atom (Mg-Br, O-3H), Clean-up draws that bond just
  long enough for the two to keep their margins, in the drawing's style -
  measured as the drawing measures it (`lib/chem/layout2d.ts` `labelTrims`,
  `Workspace/chem/engineLayout.ts` `roomForLabels`). The engine knows
  nothing of a style's letters; a bond drawn by hand keeps its length.

## 6. Stereochemistry that reads

- Wedges and hashes on bonds out of rings, never on ring bonds, their
  narrow end at the stereocentre: an end atom first, then a chain - but
  never a run of wedges sharing atoms, nor a wedge on the bond between two
  stereocentres: there the main chain stays plain and the centre's H is
  drawn to carry the stereo. A ring bond carries one only where there is
  no other: at a ring atom with no H to draw whose every bond out of the
  rings goes to another centre, a ring bond rather than the bond between
  the two centres (IUPAC 2006 ST-0.2, ST-0.5), and at a spiro atom (below).
- Which atoms are centres is the core's answer to which places are open
  (docs/CIP.md, *Open places*; `stereo.ts` asks it of the structure with
  every configuration read, of each piece alone - a salt's ions, a page of
  structures side by side - since the core's search for places alike goes
  over the whole graph it is given, and copies of one symmetric structure
  made it far slower than each piece alone): a centre is a place, open or
  stated - a neighbour with no configuration read that could carry one is
  a centre to the centres beside it, a configuration read where it says
  nothing is not. So too whether a centre's H must be drawn: at a ring atom with
  every bond in a ring, it must.
- The bonds a centre's mark may go on, most wanted first: a bond to an end
  atom that is not a centre - an OH, an NH2 or a halogen before a methyl,
  which ends the carbon chain and stays plain as the chain does (L-alanine's
  NH2, butan-2-ol's OH); a chain's first
  bond; a bond to an acyl carbon - a C=O's carbon - only after those, so
  that a centre beside an ester or an amide carbonyl is marked on its other
  chain (aspartame's, salinomycin's), and at a ring atom with an H after the
  H too (below); a drawn H; a bond to another centre;
  a bond along a peptide's main chain (below); and last a ring bond - at a
  centre whose bonds all lie in rings, a bond of one ring before a bond two
  rings share (a wedge on a bond two rings share reads as the fusion's own,
  not as the way one ring's bond leaves the atom; only where every bond is
  shared does one carry it, and a bond into a bridge drawn across or inside
  the rings keeps its mark, below), then to a
  saturated atom before one with a double bond or in an aromatic ring, and
  to another centre last of all: galantamine's quaternary carbon, all four
  of its bonds in rings, is marked on its bond to its CH2, not to its aryl
  or its alkene carbon (ST-1.3.1, ST-0.5). Of two bonds as wanted, the one
  drawn nearest the bisector of the centre's other bonds (ST-1.2.1), and of
  bonds alike there the structure's own order (`ranks.ts`), its canonical
  ranks those of the centre's own piece, asked alone as above - never the
  order the atoms came in.
- A ring atom with an H whose one bond out of its rings that may carry the
  mark goes to an acyl carbon - yohimbine's C16 beside its ester,
  proline's alpha carbon beside its acid - has its H drawn to carry the
  mark, and that bond stays plain (the maintainer's ruling). Only where the
  H has room: with less than half a bond's, hemmed in by the labels beside
  it - amphotericin B's C16 between its OH and its acid - that bond carries
  the mark, and nothing is crowded for it. With no H to draw - a decalin's
  fusion carbon with an ester - that bond carries it, before any ring
  bond; at a centre in no ring it comes before the H, as above.
- A peptide's main chain carries no mark (`stereo.ts` `placeStereo`): at
  an alpha carbon the mark goes on the bond that leaves the chain - the
  side chain's first bond, or at an end of the chain a hanging NH2 or
  COOH, whichever does not carry the zigzag on - and failing that on a
  drawn H, never on a bond along the chain: glutathione's cysteine on its
  CH2SH, aspartame's phenylalanine on its CH2Ph, a proline's on its H; at
  the N end, where the N is the chain's end, the side chain's first bond
  (aspartame's aspartate on its CH2COOH), and a residue whose side chain
  carries the chain on to the next one's N on its acid instead
  (glutathione's glutamate on its COOH). So
  too in a cyclic peptide; a side chain's first bond that lies on the
  macrocycle and no smaller ring counts there as a side chain's, not as a
  ring bond (oxytocin's cysteine 6 on its CH2S).
- A stereocentre with four bonds in no ring, drawn as above: a solid and
  a hashed wedge on the two bonds that lie a sixth of a turn apart, the
  other two plain (ST-1.1.1). Two such centres side by side: the bond
  between them plain, each with its own pair (ST-0.5).
- A spiro atom that is a stereocentre: one ring's two bonds plain, the
  other's a solid and a hashed wedge - the smaller ring's, or of two rings
  alike the one drawn narrower at the atom (ST-1.3.4); never a wedge to
  another centre, the other ring's two then taking them, or failing both,
  one wedge as before. An atom at a spiro and an ordinary fusion at once
  is shown as before.
- A bridgehead of rings drawn flat with a bridge across them (section 2)
  that has neither an H to draw nor a bond out of the rings - the
  quaternary carbon in the middle of morphine - carries its mark on its
  bond into the bridge, narrow at the bridgehead: a solid wedge where the
  bridge is drawn in front of the flat rings, hashes where it is drawn
  behind them; its other ring bonds plain (IUPAC 2006 ST-1.3.3: the
  bridging bonds marked, never the bridging bonds plain and the mark on
  another bond). Not where the bridge's first atom is a stereocentre too -
  a wedge between two centres stays the last choice - nor where Meno's
  reading of the drawing, with its depth or with every depth taken as
  none, would then read any centre otherwise than with the mark on
  another bond: there it is shown as before. Of two such bonds at one
  bridgehead, the one with more room on its narrower side. A bridgehead
  with an H or a group out of the rings keeps its mark on that.
- A stereocentre at a ring fusion with no bond out of the rings gets an
  explicit H, drawn straight up on a wedge or straight down on hashes, as
  a steroid's are - so the page shows the sense as well as the wedge.
  Where that spot is taken - the middle of morphine or strychnine, hemmed
  in by rings - the H goes wherever round its atom there is most room,
  clear of atoms, bonds and names' letters and crossing none (taxol's C3
  H once stood on the A of its C4 AcO, which reaches a bond's length from
  its atom); its wedge says the same
  whichever way it points. Its room from a label is taken half by the
  distance between the two and half by the paper between their letters'
  ink, as two labels' ink is measured: an H a bond off an O diagonally
  sits on the corner of its letter, which the distance alone took as room
  enough (ivermectin's H over its OH, vancomycin's and tacrolimus's). It goes into one of its own rings only as a
  steroid's does: straight up or down, into a ring with no double bond of
  its own (one no other ring shares, whose second line is drawn inside
  it). Aslant into a ring, or into lovastatin's ring with its double bond,
  it reads as pointing into the ring; it goes outside where there is room.
  An H with three rings or more round its atom keeps to the most room.
- Centres with fewest bonds out of the rings are shown first, so they get
  theirs. Of centres alike in that, the one that costs the others near it
  least, shown before them, goes first - each way weighed as it stands: a
  wedge that reads only as the bonds fall, a wedge on a ring bond, an H
  left little room or laid off upright at a fusion. Where two fusion Hs
  want one spot, the one that takes it upright can leave the other its
  ring bond, where the other way round both would lean 30 degrees. The
  canonical rank decides only between centres that cost the same either
  way.
- A ring atom's two groups - erythromycin's OH and methyl on one carbon -
  each show which face they are on: the one in front on a wedge, the other
  behind on hashes. Only two simple groups (the maintainer's ruling): where
  one of them is a ring's atom or itself a centre - salinomycin's and
  monensin's methyls beside the next ring - that one keeps a plain bond and
  the other alone is marked, never a wedge from one centre to the next
  (ST-1.3.1, ST-0.5). For that, a group that is a ring's atom is taken as
  late as one that is a centre, so the one mark goes to the small group
  whatever it is - vinblastine's C16' on its ester, not on its bond to the
  other half.
- Double bonds are drawn as they are: a cis double bond with its
  substituents on one side.
- A wedge says what a reader reads it as - and RDKit, which is how that is
  checked. With all four bonds of a centre drawn, that is the way they run
  round it and which stand out of the page, not the angles between them:
  where three bonds in the page lie within 180 degrees of each other (a
  bridgehead often has them so), read from the angles two of them and the
  wedge would say one thing and the other two the opposite
  (`drawnVolume`). With three drawn and the H left out, the angles are read.
- And where the layout leaves two of a centre's three bonds in one line,
  within 10 degrees, and its wedge on one of them - doxorubicin's and
  ouabain's sugar C1, ginkgolide B's C23, bilobalide's C10, vinblastine's
  C5 - a form the text grades not acceptable (Brecher 2006, ST-1.2.4)
  however a reader reads it: such a centre with an H has the H drawn in
  the widest gap round it and wedged instead (ST-1.1.4's form), the way
  Meno's reader reads as given (`hydrogensWhereUnread`, as a cage's
  wedges for a flat reader are); with no H, or where that reads no
  surer, it is left as placed. The H stands clear of every other atom -
  three quarters of a bond - and every bond - 0.4 of one - at the gap's
  middle where that is clear, else turned within the gap, up to 25
  degrees short of its bonds, where it is clearest (GR-2.1.6: a label
  clear of all else; an H on another label reads as that label's). It is
  always a bond long, as every H Meno draws: drawn shorter, its wedge, the
  H label's room taken off, reads as a speck - worse than an H near
  another atom. ST-1.2.4 grades so every wedge 180
  degrees or more from one of its plain neighbours; the layout catches
  the ones in line, within 10 degrees: those are the ones it leaves.
- An axis of chirality - a biaryl's bond, BINAP's C1-C1' - is shown by
  one wedge out of an end of it, narrow there, on the single bond to the
  neighbour that stands out of the page for the sense the axis has (or on
  hashes, behind it), both rings drawn flat: the only wedge that goes on a
  ring bond, as it must (`axisWedge`). Read back, a wedge narrow at an atom
  with three groups at the end of a single bond in no ring, or in none
  smaller than seven atoms, is such an axis's (`readStereo`) - a
  2,2'-bridged biphenyl's, a BINOL phosphoric acid's C1-C1' in its
  seven-membered ring through O-P-O, BINAP's in its chelate ring of seven
  through a metal, a metal counted as any atom of the ring. In a ring of
  five or six the two rings are held all but flat, or turn over fast
  (fluorene, 9,10-dihydrophenanthrene, 2,2'-bipyridine on a metal), and no
  axis is read. An atom with three
  groups and a wedge is a stereocentre instead for an S, Se, Te, P, As or
  Sb, its fourth group a lone pair (a sulfoxide's S, a phosphine's P).
- A stereocentre whose fourth group is a lone pair - a sulfoxide's or a
  sulfonium's S, a phosphine's P, an arsine's As, a selenoxide's Se - is
  drawn as one with its H left out: one wedge, the lone pair the fourth,
  undrawn group, and read back from it so (`readStereo`). The wedge goes on
  a single bond only: a sulfoxide's S=O and a sulfilimine's S=N are drawn
  plain (IUPAC 2006 ST-1.5, ST-2.5), and the page takes a wedge on no other
  bond. In no ring, it goes to an end atom first (a methyl, an NH2), then,
  at a centre with a double bond, to the smaller of the two groups that go
  on (ST-1.2.1) - an ethyl phenyl sulfoxide's ethyl, a tert-butanesulfinyl
  imine's tert-butyl; in a ring, to the ring bond away from another
  centre. Where each of its single bonds goes to a centre (a sulfoxide
  between two of them, 7-thianorbornene 7-oxide), it goes on one of those
  bonds, as ST-2.5 has it. A sulfilimine's S=N and a sulfonium ylide's S=C
  hold no cis or trans, the S being no trigonal-planar end (`trigonalEnd`),
  so neither is opened with a wavy bond (`openDoubleBonds`).
- A cage drawn in perspective shows its stereochemistry by the drawing
  itself, with no wedges; what it shows is read back from the solid the
  drawing has, by where its atoms are and how deep, and the way each bond
  out of it points (`drawn.ts`; docs/EDITOR-2D.md, *Drawn in
  perspective*). Drawn the other way, a bond
  turns its centre. So a stereocentre's one bond out of a cage, beside its
  H, is drawn the way the solid has it - never straight out from the
  cage's bonds, which is where neither of its corners is and says nothing.

### An H the page refers to

An H drawn as an atom on a stereocentre is, to the layout, one of the
centre's own: Clean-up folds it into its centre and draws it again only
where the centre's mark goes on it. Where something on the page refers to
that H - an arrow between atoms, or an electron-pushing arrow with an end
on it, on its bond, or on a gap at it - it is drawn again all the same,
the same atom, so that what refers to it still does
(`LayoutAtom.hydrogenDrawn`, set by the door from the page's arrows:
chem/cleanUp `hydrogensReferredTo`).

- It stands where the layout draws an H at that centre: a bond long,
  where there is most room round it, away from the atoms and bonds there
  and crossing none - upright out of a ring system where that is clear.
  Drawn whatever is wedged, it is read with every choice of where the
  mark goes; where that spot leaves the centre read surely by none - all
  four bonds on one side of it, or two of them in a line - it goes to the
  roomiest spot where one does.
- It carries the centre's mark only where the layout would put the mark on
  it anyway. Where the mark goes on another bond, it is drawn plain, and
  that mark is taken only where it says the centre with the H drawn there
  too. With the H across from it, a wedge on an OH is hashes for the same
  centre (butan-2-ol's). A centre shown by a cage's solid or by a ring system's forms, which
  draws no H, has it drawn plain all the same.
- Every option of Clean-up leaves it, and so do a part cleaned up between
  fixed neighbours (where its centre is with the rest, it stays where it
  is) and *Draw flat*. A structure with no H referred to is laid out
  exactly as before. A caption names a structure, not an atom of it, and
  does not keep an H drawn.

### What a group is left drawn for

Clean-up writes a group by its name by taking its atoms off the page but
one, the label's. What was tied to the atoms taken away, or put on them,
would go with them, and nobody would be told. So a group stays drawn out
where the page has something on its atoms - that group alone; the others
of the same structure are written as before (chem/cleanUp `heldDrawn`,
chem/tiedTo):

- **An arrow.** The atom an electron-pushing arrow or an arrow between
  atoms has an end on goes into no label, nor do the two atoms of a gap;
  of a bond with an end on it, no label takes in both atoms. With an
  arrow from the C=O of a Boc-NH to its O, the Boc-NH is drawn and an OTBS
  in the same structure is written; with one from the N to the N-C bond,
  the N is drawn and Boc is written on it. A bond that leaves a group
  stays where the label is written, and holds nothing: an arrow on the
  bond from the chain to an OTBS leaves the OTBS to be written. A ring
  drawn bonded to a metal atom by atom, which Clean-up draws as one bond
  to the ring, takes an arrow on one of those bonds over to that one
  (document `relayout`), and it holds nothing. An arrow from one of those
  bonds to another runs from that one bond to where the other was, the
  gap between the metal and the ring's atom.
- **An orbital.** The atom one is on goes into no label, and of a bond one
  is on, no label takes in both atoms: a phenyl with a p orbital on one of
  its atoms is drawn, and the rest of its structure written as before. One
  free on the page holds nothing.
- **An atom map that stands**, on a reaction arrow or between two
  structures without one: every atom of the drawings it was made of. A
  label it was made of stays that label, in every choice, for drawn out it
  would be other atoms; only *Drawn out*, which asks for it, says so. A
  map that no longer stands - a structure of it changed since, its arrow
  crossed out - holds nothing back.
- **What is put on part of a group**: a colour, a highlight, a label set
  bold or a number shown that is not one and the same on all of it, a ring filled with a
  colour or given a circle, which no label has, a mark of what was hard to
  read, a single bond drawn bold, hashed or dashed. The mark while the page
  shows it (utils/readMarks): a part changed since has none, and one said
  to be checked against its figure shows none; and Clean-up's own on an
  atom that lay on another holds nothing, for the new layout answers it,
  nor does one of an arrangement nobody gave, for a label says none either
  (SF4Cl drawn out is written SF4Cl again). A mark that stands goes on
  standing where Clean-up draws the wedge of a centre on another of its
  bonds: the structure is the one that was read (document `relayout`). A
  group all of one look is written, and its label takes it; a label drawn
  out gives its colour and highlight to the atoms and bonds it becomes, and
  its weight to the atoms
  (document `writtenAsLabels`, `expandAbbreviation`).

A label on the page with any of these goes into no larger one: Boc with an
arrow on it, on an N, stays Boc and does not become NHBoc. It is judged as
any other label for the rest: one the rules would not write - Ph, CO2Me or
Me on a carbon - is drawn out by the key too, and so is every one by
*Drawn out*; an arrow's end on the label is then on the atom it is attached
by, and its number shown on that atom alone. So a structure numbered whole,
with its labels drawn out, has Boc and TBS written on a numbered N and O by
the next Clean-up, not NHBoc and OTBS: the atoms drawn out carry no number.
But a label with a mark of what was hard to read stays that label, in every
choice, for the mark is about its words.

The key says nothing of a group left drawn: it writes a group only where
that reads better. Asked for every group by its name, or for every label to
be drawn out, Clean-up says how many it left and why, in one line, on the
screen and in a conversation's answer: "2 groups were left drawn out,
because of arrows drawn to them.", "1 label was left written, because of a
mark on it." (tiedTo `staySaid`). A group of which only one atom stays
drawn - Boc written beside its N - is not counted.

Words near an atom hold nothing: a caption names the structure, by one of
its atoms, and is kept beside it whichever atoms are written by name - an
atom a label takes in handing it on to the label's (document
`writtenAsLabels`), so that it stays where every atom the structure had is
written anew: a phenyl with the label CO2Et, made an ethyl with OBz.

### Fewer H's, or none

*Clean up with options*, *Hydrogens*, says how many of its stereocentres'
own H's a drawing draws (`LayoutInput.stereoHydrogens`, set by the door:
chem/hydrogensAsked). Each choice changes only which of a centre's bonds
its mark goes on; under each, every configuration reads back as given,
and none is given up for fewer H's. The row is offered for a whole
structure holding a stereocentre that carries an H of its own; a part
cleaned up between fixed neighbours is drawn as *Auto*.

- *Auto*: the rules above, the drawing exactly as without the option.
- *Fewer*: an H only at a ring atom whose every bond is in a ring - a
  steroid's or a decalin's fusion H's. Every other centre is marked on a
  bond out of its rings or on its chain, ranked as above, before its H:
  proline's alpha carbon on its acid, and kainic acid's C2 on its acid
  beside C3 and C4 on their chains. Its H is drawn only where no such
  wedge reads surely as given, and where two of its bonds are left in
  one line (above: bilobalide's C10 keeps its H).
- *None*: no H. A centre whose every bond is in a ring is marked on a
  ring bond, a bond of one ring before a bond two rings share (above):
  testosterone's C8, C9 and C14 on C7, C11 and C15, a decalin's two
  fusion carbons each on a bond of one ring. A centre that cannot be said
  without its H - sparteine's two bridgeheads, phorbol's C14 (the CH of
  its three-membered ring), in the bench 10 H's in 8 structures - keeps
  that H alone, and Meno says so once for the structure, by its one mark
  at its top right (*When the layout cannot draw it right*): "1 H drawn
  though none was asked: nothing else states its centre". No ring is
  drawn on the H.
  The mark stands while the H and its bond are as Clean-up left them.
- Under every choice an H the page refers to stays drawn (above). *Draw
  flat* is drawn as *Auto*.
- The conversation's `clean_up` takes the same choice by name
  (`"hydrogens": "auto" | "fewer" | "none"`); the same pick on the screen
  and by name gives the same drawing, atom for atom.

### Drawn flat because asked

*Clean up with options*, *Perspective*, says whether a bridged ring
system may be seen in space (`LayoutInput.ringsFlat`, set by the door:
chem/perspectiveAsked). *Auto* is the rules of this document, the drawing
exactly as without the option. *Flat* lays every ring system of two rings
or more flat with wedges - a cage Meno draws in space, and one the
chemist drew in perspective, alike. A ring on its own, a chair or a
Haworth ring, is not one of them: *Chairs* says what becomes of it. The
row is offered for a whole structure holding a bridged ring system.

- The structure is laid out as *Auto* lays it out, and each ring system
  seen in space there is then laid flat in its place (`engine.ts`
  `ringsLaidFlat`); what is flat already stays as it is, so morphine,
  strychnine and penicillin G are drawn alike under both.
- Its flat drawings (`flatOffers`) are its rings laid out from each other
  with a one-atom bridge inside the ring it bridges (cocaine's and
  camphor's), the same with no bridge inside, and its cage as an outline
  with its bridges inside. A bridge drawn inside a five- or six-membered
  ring goes, of two ways, on the side that carries less, and two groups
  on it stand 36 degrees apart, clear of the ring. In a ring of seven it
  goes toward the shorter side, its group into the longer; an NH with no
  group on it, whose letters need that room, on the line between its
  bridgeheads or a little to the longer side (`LETTERED_IN`: norcocaine,
  epibatidine across a ring of six).
- Each is finished with the whole structure round it and judged there, by
  what a reader could not take in, worst first (`flatRead`): centres and
  double bonds that do not read as given, more of them than in the
  drawing as it was; bonds of the rings that cross with nothing to say
  which is in front; an atom, a label (its letters where the page sets
  them) or a group's bond on something not its own, or any other two
  bonds, a group's over a ring's, that cross with no break in either
  (`acrossUnbroken`, by what the page breaks a bond by: the depth of the
  four atoms, else the configuration); labels too near each
  other; crossings with the bond behind broken; the drawing's score.
- Every centre of a system so laid is marked, and the marks alone read it
  as given: a depth left in it says only which of two crossing bonds
  passes in front, and with every depth taken out it reads the same. Such
  a drawing, morphine's too, is not one in perspective (`wayRound.ts`
  `atomsInDepth`): it is turned as any flat one, and turned over its
  bridge in front is behind.
- The two bridgeheads of an N, an O or an S inside its ring are marked in
  one way (`engine.ts` `bridgeheadsMarked`). Where one would have its mark
  on its bond into the bridge and the other on an H drawn for it, both have
  it on the bridge, wedges where the bridge is in front and hashes where it
  is behind, and no H (IUPAC 2006 ST-1.3.3: the bridging bonds marked):
  cocaine, tropine, epibatidine. Two H's stay as they are (scopolamine), and
  so do a mark on a group out of the rings (camphor's and fenchone's methyl)
  and the marks at a CH2 (norborneol): the wide ends of two wedges meet there
  at no letter and run into one shape, which *Read as structure* takes for
  more than one atom.
- A bond the chemist drew bold as a near edge of the cage is plain in the
  flat drawing, as it said only the depth that is gone.
- **Where the best of them has any of the first three, it is refused**
  and nothing moves (`Layout2D.notFlat`), in the words of what is wrong
  with it: "This structure cannot be drawn flat: a stereocentre or a
  double bond of it would not read as it is", "... bonds of its rings
  would cross", "... parts of it would lie on each other". It is asked of
  the drawing, not of the compound: adamantane, twistane and cubane have
  ring bonds that cross in every flat drawing with no centre to mark the
  one in front, and so has 1-(1-adamantyl)ethanol, whose one centre lies
  outside the cage; tetrodotoxin's groups fall across its rings, and
  inside the ring of seven of a protonated tropane there is no room for
  both the N's methyl and the letters NH+; tiotropium's N-methyls and
  ibogaine's ethyl fall across ring bonds with no break in either. A crossing with the bond behind broken is no fault: morphine has
  one, and so have camphor's methyls and ioflupane's chain.
- The conversation's `clean_up` takes the same choice by name
  (`"perspective": "auto" | "flat"`), refused in the same words.

### Two bonds that cross outside a cage

A cage is drawn with depth, and its crossings are broken by it (*Bridged systems*, above). A ring system that is no cage and still cannot lie flat without a crossing is drawn flat, no atom with a depth: ginkgolide B, three of whose rings share one bond, has its central lactone across two bonds of a ring. Which of the two bonds is in front is no choice of the drawing's: the configuration fixes it. So Clean-up breaks the one behind, with the band a cage's crossing has (above) - and moves nothing for it.

- **Which is behind** (`lib/chem/perception/projection/crossed.ts` `crossedBehind`), of each crossing whose four atoms do not all carry a depth:
  - *By the solid.* The rings of eight atoms or fewer that hold an atom of either bond and are one body, then the rings that share an atom with these, a round at a time, up to twenty atoms (the most a ring system seen as one solid has), are found as a solid from their bonds and their configuration (the core's `embed.ts`). It is seen the way it is drawn: the straight map from space to the page that brings the atoms of the rings beside the crossing nearest to where they lie (least squares), looked along. Where the bond nearer the viewer passes the other by half a bond or more (`LEAST_APART`), the other is behind.
  - *By the wedges*, where no solid says: the broad end of a wedge at one of the four atoms is in front of the page, of a hashed wedge behind it, every other atom in it.
- **Where neither says, no gap**: a front is never guessed. The solid says nothing where a junction of the rings beside the crossing has no configuration given, where a centre of it came out the other way round, where the two bonds belong to two ring systems a plain bond joins (which turn about it), where a group's first atom stands on a ring's own tetrahedral atom with two ring bonds (up or along as the ring puckers), or where a metal is in it. Where the solid and the wedges say different things, neither is taken.
- **One answer on every path**: it is worked out where a layout becomes a drawing (`chem/engineLayout.ts` `relayoutFrom`, `Relayout.gaps`), so a structure typed as a name or a SMILES, Clean-up, Clean-up of a part, a conversation and a drawing made from 3D have the same gaps. A part cleaned up leaves the crossings of the rest as they were; a structure turned over to lie as another does has front and back exchanged.
- **The chemist's own word wins** (docs/EDITOR-2D.md, *A bond in front of another*).

Of the 183 structures of the layout's corpus, three have a crossing that no depth says: ginkgolide B (two, both broken now), halichondrin B (one, broken now) and an organometallic whose crossings run by its metal (four, whole as before).

## 7. Metals

A metal's complex is drawn as chemists draw one: the metal in the middle,
its ligands round it, what is three-dimensional shown in perspective. None
of it is a template - each is a rule, and the drawing is what the rules
make of the molecule (`hapto.ts`, `assemble.ts`).

The metals ligands are drawn round are the transition metals - the d
block with the lanthanoids and actinoids, IUPAC's inner transition
elements - but Rf to Cn, whose complexes are not made
(lib/chem/perception/elements `drawnRoundMetal`). So uranocene and
thorocene are sandwiches as ferrocene is, and an H on U is a hydride, kept
as an atom as on Pd (foundation part 3, B1, 2026-11-16; before, the
actinoids were not drawn round). Praseodymium, actinium and fermium are
among them as elements - from a file's element column, a SMILES, 3D - and
a propyl, acetyl or 9-fluorenylmethyl typed as Pr, Ac or Fm is not: the
drawing holds the group, and the layout is given the group's name, as it
is given iPr's (chem/drawing `readAs`; foundation part 3, B2, the
maintainer's choice of 2026-11-16; before, the three were never drawn
round, as elements either).

- **A ring bound face-on to a metal through all its atoms** - η⁵-Cp, Cp*,
  η⁶-benzene, p-cymene - is seen as it is (drawn by hand, as a bond from
  the metal to each of its atoms - ferrocene, bis(benzene)chromium with no
  haptic bond - too: Clean-up gives the engine a star at its centre for
  those bonds, and lays them out as one bond from the metal to that star,
  as the CTfile's multi-centre bond is, the ring's atoms its endpoints -
  ferrocene's ten Fe-C bonds two; the maintainer, 2026-10-13 and
  2026-10-17, `etaBondedAtomByAtom`; such a ring's double bonds, bound
  face-on through every atom, are one Kekule form of it and have no cis
  or trans, so uranocene drawn so is laid out as ferrocene is, not refused
  for its eight-rings' double bonds - backlog 178, 2026-11-16; so too a chain of three atoms or more
  each bonded to the metal, an allyl, but not two, a three-membered ring
  with the metal being how a metallacyclopropane is drawn as well; an
  η3-allyl, once laid out, posed with its middle carbon away from the
  metal and its delocalisation curve inside it, one whose three carbons
  came out in a line, or at 150 degrees or more, bent to 120 degrees first, EDITOR-2D.md *An
  η3-allyl*, an end no side is given of laid out as a syn one
  (`inputLaid`) and its group's bond drawn wavy; where a group on its end then lies within 0.8 of a bond of
  what else the metal holds - cinnamyl's phenyl, of a phosphine - the
  allyl is turned over about the metal's line, unless a wedge or a depth
  is on it, and the metal's two other ligands are set back from it by up
  to 40 degrees each, whichever gives room with the least turned):
  the metal on its axis, a bond
  from its centre, the ring seen from a little above its plane (about 24
  degrees), so that it is drawn as deep as 0.4 of its width - a flattened
  polygon. Its lower half on the page is nearer - whichever side of it the
  metal is, and with no metal at all (a ligand's picture) - each atom as
  near as it is across the ring's axis. What hangs from it lies in its
  plane, pointing out from its centre and foreshortened as the ring is
  (Cp*'s methyls); to clear a clash it is moved out along its bond, never
  turned off that line. The ring may be spun about its axis: where its first
  substituent points - to either side, or away from the metal - is tried
  each way, and the one that reads best kept; a ring with nothing hanging
  from it, seen with a corner nearest, is spun half a step to have an edge
  there instead.
- **Which face the metal is on.** A ring bound face-on with unlike groups
  on it (2-methylferrocenecarbaldehyde, (o-methylanisole)Cr(CO)3) is
  another compound with its metal on the other face: planar chirality
  (`src/lib/chem/perception/faceHands.ts`). The drawing says which by the
  edge in front - the ring's bonds drawn bold, and as wedges broad toward
  the reader, else the depth its atoms are kept with - and the metal above
  or below; a SMILES by its marks at the ring's atoms. The engine is given
  it (`LayoutInput.faces`), and a ring that comes out the other way is laid
  mirrored: it and what hangs from it about the line to its metal, or the
  whole drawing, or the metal and all beyond it put on its other side,
  whichever the drawing is least at fault by (`src/lib/layout/facesKept.ts`).
  The drawing laid is read back, and one that shows another face is not
  taken: Clean-up says so and leaves the structure as drawn. Two faces are
  unlike where the ring's atoms, by what hangs from each, read otherwise one
  way round than the other; which of its double bonds are drawn does not
  count. A ring drawn flat, with no edge in front, says nothing, and nothing
  is made up for it: Clean-up lays it one way or the other. *Turn over* moves
  the edge in front to the one that was behind, so that the ring is the same
  compound seen from its other side. Where the depth kept says otherwise
  than the edge drawn, the edge holds, as the page shows it, for
  *Turn over* too (`depthAgainstEdge`): version 0.1.37 turned a ring's depth
  and left its edge in front, and an edge drawn on the ring's other side
  by hand leaves the depth as it was. Opening such a page changes
  nothing on it. An edge drawn by hand with plain wedges is turned over as
  one drawn bold, and leaves no hashes in the ring; hashed wedges in the
  ring, where nothing is drawn in front, show what is behind
  (`backDrawn`), so that they say the same face as an edge drawn in front
  across the ring, and *Turn over* makes them that edge; an edge at the ring's
  end, neither toward the metal nor away from it, shows no face, and stays
  on its bonds, drawn bold or by hand with wedges or hashes, so that none is made up
  for it. A MOL, SD or RXN file carries the edge as data on the
  ring's atoms in front (docs/CTFILE.md, *Drawing*), a SMILES copied
  marks the ring's atoms, and a molecule in 3D drawn as a formula gives
  the face it has in space. A ring whose faces are alike, or that shows
  none, has no mark on any atom, turned over or round as before: a
  ferrocene's CH is no centre. So a wedge on the ring's own bond states no
  configuration of an atom of it, whether the metal is joined to the ring's
  middle or by a line to each atom (`onlyInRing`): two drawings that differ
  by it alone are one compound, and *Copy as SMILES* does not say that
  stereochemistry was left out for it. A wedge from the ring out to a group,
  or to the metal, is read as any other.
- **Drawn as Haworth drew rings.** A ring in perspective - bound face-on,
  or a phenyl turned on its bond (below) - has a bond with both its atoms
  near drawn bold (the edge in front), a bond running from its far half
  toward the near one drawn as a wedge, broad at the near end, and the
  rest plain. These say nothing of configuration: they are how the bond
  is displayed (`display`: "bold", "wedge"), and on a double bond the bold
  bar or the wedge is the line its second line is drawn beside.
- **Its circle.** Such a ring is drawn with a circle - an ellipse, in
  perspective - for its pi system, not as a diene (Cp is never drawn with
  two double bonds). It stops short of the label of one of the ring's own
  atoms, as a bond does and by as much (`clearOfLetters`): the N at the
  front of azaferrocene's lower ring. A charge its carbons carry is the circle's and is not
  drawn, nor is it on the metal: ferrocene, Fe²⁺ and two Cp⁻ as written,
  is drawn neutral, as chemists draw it. A valence stated at one of its
  carbons - the odd one of a five-ring read from 3D, two bonds and one
  hydrogen - writes no CH there either.
- **Where the rings go.** A metal with two such rings - a sandwich - has
  them opposite each other, upright, one above it and one below; with
  other ligands too (Cp₂ZrCl₂), the rings lean 20 degrees away from them
  and they lie between, to one side. A metal with one ring has it above,
  the rest spread below as a stool's legs. A metal and its rings are laid
  out together, as one system.
- **A ring bound through two C=C of its own** - cod on Ni, Rh, Ir - is the
  tub it is: its two C=C parallel, a little apart, facing the metal, which
  lies beyond their middle; what runs between them on each side arching
  away from the metal. Seen from in front and a little above (the near C=C
  below and to the side of the far one), its near edges bold and the bonds
  toward them wedges, as for a ring face-on; stood with its C=C upright,
  the metal beside them. A second such ring goes to the metal's other
  side; the metal's other ligands opposite a lone one. Both C=C are cis,
  as they are; drawn as one ring with the metal, one came out trans. A
  metal that is in a ring of its own as well - a chelate's, Rh(cod)(acac),
  [Rh(cod)(dppe)]+; or norbornadiene's, whose C=C are not a ring of their
  own - has that ring system laid out flat, as it would be alone, and set
  on the metal where its other ligands go: its atoms bonded to the metal
  side by side, opposite a lone tub. The metal, its tubs and that ring
  system are one system (left out of it, the tub's stars had no place, and
  Clean-up threw).
- **A diene bound to its metal by a bond to each of its four carbons** -
  norbornadiene's or cod's, two C=C or more of one ligand, both atoms of each
  on the metal - is laid out as its C=C, each bound by its face, as the same
  compound typed by its formula is (`src/lib/layout/perceive.ts`
  `dienesBondedAtomByAtom`): PdCl2(nbd) is one drawing by either way. Only a
  C=C whose carbons have their four bonds without the metal is taken so: one
  with a bond of its own to the metal, no H left, is a metallacycle's. One C=C
  alone keeps its two bonds. The two C=C of norbornadiene stand some 60 degrees
  apart at the metal, and Clean-up reads which ligands of a metal of four are
  across from each other with each C=C at its middle, where it is drawn.
  Which way round each C=C is drawn is read with the metal's lines to it left
  out (`src/ui/features/Workspace/chem/engineLayout.ts` `dienesWayRound`): with
  them it is in a ring of three, which has no cis or trans, and a cod laid out
  would have shown one its drawing was not read to state. One drawn trans is
  never laid out cis: Clean-up refuses it and says so.
- **Two metals bridged by two atoms** - [Rh(cod)Cl]2's chlorides,
  [Rh(cod)OMe]2's methoxides; or a transition metal and a main-group one,
  the Tebbe reagent's Ti and Al, the transition metal first - are their
  four-membered ring seen a little
  from above: the metals level, left and right, the bridging atoms above
  and below between them, a metal's bond from each, the lower nearer.
  Each metal's own ligands go outside it, the second's the first's turned
  half round: a tub on each, mirrored; a ring bound face-on above and to
  the outside, a metal's bond off so that the metal's label stays clear of
  it, its other ligands below (the second metal's the other way round, as
  [RuCl2(p-cymene)]2 is drawn). The metals and their rings are one system.
- **Two metals held by four carboxylates** - Mo2(OAc)4, Rh2(OAc)4,
  Cu2(OAc)4(H2O)2, whatever the bond between the metals, or none: the
  metals one above the other; a carboxylate to the left and one to the
  right in the page's plane; one before it, by the lower left corner, and
  one behind, the same turned half round; what a metal carries besides at
  its end, in line with the two (`src/lib/layout/hapto.ts`
  `placeLantern`). The two that carry most are beside the metals, the
  metal with more at its end is above, and the bonds that cross are
  single ones (`lanternOrder`). Which is before and which behind shows by
  depth alone: the further bond is broken where two cross, with no wedge
  and nothing bold. The places keep every atom clear of every other and
  of every bond, a tert-butyl on each carboxylate among them. The second
  line of each C=O goes on the carboxylate's outer side, away from the
  metals, all four alike (*A double bond's second line*, below).
- **Two metals held by two carboxylates** - the dimers of palladacycles,
  [Pd(OAc)(ppy)]2, [Rh(OAc)(cod)]2, with no bond between the metals: a
  ring of eight in the page's plane, the metals level, left and right, a
  carboxylate above and one below with what it carries straight out, a
  metal's bond from metal to O (`src/lib/layout/hapto.ts` `placeTwice`).
  Each metal's own ligands go outside it, the second's the first's turned
  half round; a palladacycle as it is laid out alone, its carbon above on
  the left and below on the right, its two donors either side of the line
  through the metals. Where one donor carries larger groups - the
  phosphorus of cyclopalladated tris(o-tolyl)phosphine - the palladacycle
  is turned 24 degrees about its metal, which takes those groups clear of
  the carboxylate and leaves each donor plainly opposite an O. The C=O of
  each carboxylate, in the ring of eight, is neither cis nor trans however
  it lies (`src/lib/chem/perception/stereo/movingCN.ts`): a drawing whose
  atoms were moved about is laid out as any other. A third
  ligand across the two metals, a bond between them, or a carboxylate in
  another ring: drawn as before.
- **A complex ion typed with its charge behind the brackets** -
  [Ru(bpy)3]2+, [PtCl4]2- - is laid out as the same ion written as a
  SMILES is, and as it is beside its counter-ions (docs/CTFILE.md).
- **A compound typed by its name or its formula** - TFA, BINAP, NaOTf,
  PdCl2(PPh3)2, [Pd(allyl)Cl]2, K2Cr2O7, SnCl2 - is put down as Clean up
  lays it out (`chem/cleanUp` `asKeyLays`): the dictionary's drawing goes
  through the door once more, as one of a SMILES does, its groups drawn out
  where the key writes their names, an allyl and each donor as far out as
  its metal's label needs, a metal's four bonds the cross or the X. So Clean
  up, pressed on it, writes its names (CF3, PPh3) and moves nothing else;
  where the groups drawn out have no room where the names stood
  (RhCl(PPh3)3, BINAP), the names stand where the groups do (*One door*).
  Left as it came: one the key refuses, and one that would lie on itself at
  more places so. The finished drawings kept (`chem/complexesKept`) are all
  so made, those of a complex with a name of its own (HG-II, XPhos Pd G3)
  too (*A complex put down*).
- **Six metals in contact as an octahedron** - Stryker's reagent's Cu6,
  each metal in contact with four others, atoms bridging its edges - are
  the solid they are (`src/lib/layout/cluster.ts`): the octahedron, its
  edges long enough that the metals' labels and those of the atoms
  bridging them stand clear, each bridging atom just outside its edge,
  each metal's other ligands straight out from the middle. It is seen
  from the side that hides least: no label on another or on an edge, the
  ligands clear of it and of each other, no two metals stacked nor an
  edge seen end on, the fewest edges crossing - a face seen straight on,
  or the solid from the side with a threefold axis upright, where that
  does as well. Stryker's reagent, its hydrides on the edges of two
  opposite faces, comes out as its neutron structure is shown: a corner
  up and its opposite down, the four between them two by two, each
  hydride beside the edge it bridges, each PPh3 straight out. Its atoms
  keep their depths, as a cage's do; its metals' contacts are drawn
  dashed, as they are written.
- **Ligands round a metal** with no ring go evenly round it - two in a
  line, four in a cross - and the bulkiest go furthest apart: two bulky
  ligands trans to each other, the small ones (Cl, H, CO) between them. A
  complex is grown from its metal, unless a ring runs through the metal
  (a chelate), where the ring is drawn as rings are.
- **A metal's bonds are long.** A bond between a metal and a ligand is
  drawn 1.4 bond lengths long (Pd-P is 2.3 Å against C-C's 1.5 Å), which
  gives the ligands room - but in a chelate's ring, which is drawn regular.
- **A ring of nine whose three donors hold one metal of six bonds** -
  1,4,7-triazacyclononane, 1,4,7-trithiacyclononane, a group on each donor or
  none - caps one face of it and is too small to go round it: it is drawn
  as a crown over the metal, seen from the side
  (`chem/crownOnMetal.ts`, on every path, before the metal's donors are
  asked how they lie: `chelatesRoom.ts` `crownsRoom`). The metal
  keeps its three lines: the ring's donors on the three neighbouring spokes
  above, 1.7 bonds out, and each of the other three below, across from the
  donor it is drawn across from, or, where nobody has drawn it, the one the
  layout sets it across from; or a second such ring, turned half round. Every bond
  of the ring is one long. Two of its bridges stand over the spokes they
  join; the third crosses the bond to the donor in the middle, and the one
  behind is drawn broken there: the bridge, or, where the wedges of a stated
  arrangement bring the two donors it joins nearer than the third, that bond
  (`crownBehind`). Which donor is in the middle is told by the structure
  alone. Where a chelate holds two of the three places below -
  [RuCl(bpy)(tacn)]+ - its donors stand on two neighbouring spokes, so one of
  them is across from the donor in the middle, and it is given its room as any
  chelate on three lines is. Which donor is across from which, where nobody has
  drawn it, is the way that is straightest over all three. A ring whose carbons
  carry something, or a metal whose three other donors are one ligand's, is
  laid out as before.
- **Two metals bound to each other with four ligands of one atom on each**
  - octachlorodirhenate, [Re2Cl8]2- - are drawn as the symmetric thing they
  are (`chem/metalPairEven.ts`, after the layout, on every path): the bond
  between them level and 1.9 bonds long, each metal's four bonds, 1.25
  long, in one fan away from the other metal at 90 and 150 degrees from it
  above and below, and the one half the mirror image of the other. Two
  metals whose four differ, or that other ligands hold, are laid out as
  before.
- **A metal with six bonds is drawn as the text draws an octahedron**
  (Brecher 2006, ST-2.11; its own samples, SF6 and PCl6-): three lines
  through it, 60 degrees apart, one of them upright, plain bonds - the
  two donors on one line across from each other, any two not on one line
  next to each other. A chelate's two ends stand on neighbouring spokes,
  its ring drawn between them, never on one line; [Co(en)3]3+ has its
  three chelates on the three neighbouring pairs, and trans-[Co(en)2Cl2]+
  its two Cl on one line. A metal in a macrocycle - its donors closing a
  ring round it, cyclam's four N or a porphyrin's - keeps them square,
  as a metal of four bonds in a ring does, with its other two ligands
  beside - a porphyrin's as *Rings of rings* says: four donors cannot stand
  on neighbouring spokes and close round it. **How its donors stand, stated whole** - by a drawing's wedges, a
  SMILES's `@OH` or `@TB`, or places in 3D - is drawn with wedges where it
  tells one compound from another (`chem/shapesLaid.ts`, on every path):
  an octahedron as an upright line in the page, two hashed bonds above and
  two solid below; a trigonal bipyramid about its upright axis, the
  largest ligand beside it in the page, seen from above or, where that sets
  a chelate's two bonds nearer each other, from below; a square pyramid under its upright
  apex (Brecher 2006, ST-2.9 to ST-2.11). Six donors stay on the three
  lines the layout gave them, chelate rings as they were: of the six ways
  the form lies on those lines three state each hand, and the whole is
  turned half round where that puts the solid bonds below. Five donors are
  taken to the form's bonds, a chelate's ring closed again on two bonds 90
  degrees apart or less, what joins its donors as it was. A macrocycle's
  four donors laid square, a porphyrin's or cyclam's, stay so in plain
  bonds, the wedges on the metal's others (*Rings of rings*). What cannot be
  so drawn - another ligand of three donors or more on a metal of five, a metal
  in perspective - is refused where the chemist drew it, and drawn plain
  and said where a text gave it. A hand nobody stated is never drawn.
  Where a chelate's two donors are labelled and carry H - ethane-1,2-
  diamine's NH2 - and stand on neighbouring spokes, their H would meet
  each other and the metal's label: the two bonds to the metal are drawn
  longer, to 1.8 bonds (`CHELATE_OPENED`), each donor still on its own
  spoke, and the ring's other atoms set again with its own bonds one long
  and its angles opened (Brecher 2008, GR-4.3.5: of rings sharing an atom,
  only the bonds to it lengthened; GR-4.3.7: no further than needed). Any
  other ligand holding two donors in a ring of five or six with the metal
  - a glycinate, an acetylacetonate, a catecholate - goes out to the same
  length, its ring closed again with bonds one long, and one whose donors
  lie in rings of its own - a bipyridine, a phenanthroline - to 2 bonds or
  as wide as it is drawn alone: its rings are then regular and clear of
  the next ligand's (`chem/chelatesRoom.ts`, after the layout, on every
  path; with a hand stated and without). Where a group on such a ligand
  still lies on the next - a tert-butyl, a phenyl or an ester at position 5
  of a bipyridine - those bonds are 2.5 bonds long, or 2.75: the first
  that parts them (`RINGS_WIDER`). A group laid out written by its name
  counts for its atoms: two such names, the CF3 of the two ppy of
  [Ir(dF(CF3)ppy)2(dtbbpy)]+, lie on each other nearer than 1.5 bonds
  (`NAMES_MEET`). A 1,10-phenanthroline, whose rings hold
  its two donors a set way apart, cannot stand further out: such groups at
  its positions 3 and 8 can lie on each other. A ligand of three donors or more
  is left as it is, and so is a chelate ring of four atoms or of seven,
  unless the drawing still lies on itself (2026-12-30): two atoms nearer than
  half a bond, two written ones nearer than 0.75, or bonds that cross. Then
  every chelate of the metal is opened alike, to 1.8 bonds - a dppm's ring of
  four, a dppb's of seven, both rings of a triphos - and the groups on its
  donors are turned out from the next ligand: of a donor's two phenyls the one
  beside the metal's bond up to 120 degrees from that bond, 60 left between
  the rest, the other halfway from it to the ring; the middle donor of three
  has its one straight out (`squeezedOpened`). A metal's one chelate, or two
  across it from each other, then stand level with it, the whole drawing
  turned by the least there is, and three donors in a row on neighbouring
  spokes stand with the middle one up on the left (`levelled`); two
  chlorides across the metal from each other are as near it as the nearer
  of them was. It is taken only where less
  lies on itself so. Three donors that close on each other, a
  triazacyclononane's, stand on no three lines side by side and are left. A
  metal of four bonds with one
  chelate is laid out square: the chelate's two ends side by side, its
  other two ligands on the right angles left. A tridentate - dien, tacn -
  is set meridional (its two outer donors on one line, its middle one on
  a spoke of another) or facial (no two of its donors on one line). Put
  down from a SMILES that says neither, the layout's choice stands.
  Cleaned up, it is the one drawn: Clean-up gives the layout the pairs the
  drawing has across (`tridentatesDrawn`, `LayoutInput.arrangements`), and
  the metal's arrangements tried are only those that put those pairs on
  one line (`metalHub`), since no turn of the ligand round the metal makes
  the one of the other. Two of its joined donors drawn across each other
  are refused, as any chelate's are. A tridentate that cannot be set on
  three lines (a terpyridine's metal, its rings fused) is refused by
  Clean-up, saying so, until the layout can. A ligand of four donors or
  more - EDTA's, a tetradentate tren's - is no tridentate, nor is one whose
  three donors are joined only through a wider ring (a tren whose middle N
  is not bound, its three arms meeting there): such a ligand is laid out as
  before the three lines, and kept as Clean-up keeps any arrangement. A
  tridentate is three donors chained by chelate rings of six atoms or fewer
  through the metal - dien's, terpy's.
- **A donor bonded to a metal** (a phosphine's P) spreads what it carries
  away from the metal, as a tripod's legs, 75 degrees apart.
- **A chelate that closes at a metal** - dppf's two P on Pd, through the
  ferrocene - has the metal at the apex over its two donors, its bonds
  alike and as long as a square angle there needs.
  Its two donors are one ligand's, joined through the rings bound face-on
  and their metal: where Clean-up has donors change places round a metal, to
  keep across each other those the drawing has across, they go round it
  together, the ferrocene with them (`oppositesKept`). A ring so bound has
  the same hydrogens to the engine whether each of its atoms has a bond to
  the metal, as a SMILES writes it, or one bond goes to its centre, as
  Clean-up leaves it (`layoutJob`), so that what is pasted and what
  Clean-up makes of it are one drawing.
- **A metal that two chelates or more close at** - a salen's Mn, three
  rings through it; a bisphosphine's and a cyclometallated benzoate's on
  Krische's catalyst's Ir - is drawn as a metal is, not as an atom shared
  by rings each regular: its donors round it a square angle apart (four,
  or fewer, as a square-planar or an octahedral metal is drawn), or
  evenly round where five or more - or three that make a ring of their
  own - close round it; each chelate's ring then drawn between its two
  donors, giving at the metal where a regular ring would not (three rings
  regular round Mn left the salen's two O 35 degrees apart, Cl drawn over
  one: now they are a square angle apart, Cl between them). The donors of
  one chelate are next to each other, chelates sharing a donor in their
  chain; separate chains - Krische's two chelates - can go round the
  metal more than one way (which P is beside the benzoate's C), and each
  way is tried with what hangs from it, as a macrocycle's shapes are, its
  phenyls turned as a propeller's blades as well as flat. A ligand of the
  metal drawn inside one of its chelates' rings, of any size up to eight,
  is hidden there, as an atom inside a small ring is.
- **A metal in a chelate's ring** has its other ligands evenly over the
  room outside the ring - two a third of it apart, not a gem-dimethyl's
  pair - the ligand it was reached by among them: Hoveyda-Grubbs II's two
  Cl either side of its carbene, not both on one side of it, by the
  mesityl's methyl.
- **A pi system bound to a metal that makes no ring** - an alkene's C=C,
  dba's on Pd, an allyl's three atoms - lies across the metal's bond, its
  centre a bond from the metal: a C=C square to the bond, as chemists
  draw an alkene's complex; an allyl bent round, its middle atom away from
  the metal and its ends toward it. What its atoms carry points away from
  the metal (an E alkene's second group then toward it, as its
  configuration needs). Hung from its star as a chain, it was drawn end on
  to the metal, the metal's bond running to its far middle.
- **Aryl rings crowded round one atom** - PPh₃'s phenyls on a crowded
  metal - are each turned on their bond out of the page, all the same way
  round (a propeller), and so seen in perspective: foreshortened across
  the bond, its near edges bold and the bonds toward them wedges. Done
  only where it reads better by the benchmark's measures, at 45, 60 or 70
  degrees, whichever reads best - and only to rings that hang from the
  atom, not to what the atom hangs from (BINAP's naphthalene, beyond its
  P, is the rest of the molecule) - and only to a ring that carries nothing
  but its bond to the atom: a tolyl's or a mesityl's ring, turned, would
  state a configuration of hindered rotation, which it does not have (GR-4.3.6,
  which rules it out on such a ring; ST-1.7), and lies flat, its crowding
  cleared the other ways. The structure is grown with its blades
  so turned from the start, at each angle, as well as flat, and every
  start is set right and measured alike: grown flat, four PPh₃ round a
  metal lie phenyl on phenyl in pairs, every frame the same drawing
  turned, and setting that right went by hairs. Blades of two hubs are
  two things: one drawn on the other is a fault, as anywhere else - only
  the atoms of one solid may lie over each other's ink.
- **Clean-up draws a complex as writing out its label does**: the same
  engine, given the same structure - a haptic bond's star with its pi
  system - and each star put afterwards at the centre of its system's
  atoms (a ring's is there already; a C=C's, cod's, is not), so a complex
  expanded and then cleaned up does not move.

## A double bond's second line

Which side of a double bond its second line goes on is the drawing's to
choose, not the layout's. It is chosen afresh at every draw from where
the atoms are, for each double bond whose side the chemist has not picked
(`doubleMode` "auto"). One function does it (`lib/chem/doubleSides`
`doubleBondSides`), read by the drawing (`lib/chem/layout2d`) and by the
editor (`Workspace/utils/bondKinds` `doubleSideAuto`). So a bond drawn by
hand, the same bond after Clean-up, and the first step of its round
(docs/EDITOR-2D.md) all follow one rule. That rule is IUPAC 2008, GR-1.10:

- **In a ring, inside it**: into its ring, or an aromatic ring's into the
  ring its aromatic system puts it in (`aromaticSides`). A bond two rings
  share, a fusion bond, goes into the ring with more other double bonds.
  Where both have as many, it goes into a six-membered ring, then into the
  smaller ring (GR-1.10.4). So a fusion bond of a naphthalene skeleton goes
  toward the ring holding the other double bond, and hydrindene's toward
  its six-ring on a tie. A ring's trans double bond, cyclooctene's, goes
  toward the ring's centre (GR-1.10.3). A macrocycle's bond whose ring
  centre lies on the bond's own line has no inside, and the chain choice
  below decides it. Two refinements apply:
  - A bond of a ring that is aromatic as drawn counts as a double bond,
    being one in the ring's other form. So the Kekulé structure a fused
    benzene happens to be written in does not decide the side. An
    indole's C2=C3 stays in the five-ring when a saturated six-ring
    shares it, as in yohimbine.
  - A ring of more than eight atoms takes a bond only where no smaller ring
    shares it. So a porphyrin's or a corrin's C=N stays in its pyrrole
    ring, not in the macrocycle.
- **The C=O of one of four carboxylates that hold two metals** - Mo2(OAc)4,
  Rh2(OAc)4, whatever the bond between the metals, or none: away from the
  metals, not inside the ring it makes with them (`heldByFour`). Inside, the
  line of the carboxylate before the metals, and of the one behind, would run
  through the O of the one beside it. Outside, no line of a C=O comes nearer
  to another atom's letter than 0.15 of a bond in any of the five styles.
  One of two or three carboxylates has its line inside.
- **More groups on one side** of the line through its two atoms: that side
  (GR-1.10.1). Propene's goes toward its methyl, 2-methylbut-2-ene's
  toward its two methyls, and a (Z) bond's toward its two groups.
- **Groups at one end only**: centred, the two lines joining the bonds
  beside them (GR-1.10.2). This covers a ketone's or an acid's C=O and
  isobutylene's C=CH2.
- **As many on each side, at both ends**: a trans bond with one group at
  each end, or four groups with two on each side. Outside a ring, GR-1.10.3
  leaves the side to the author, and Meno chooses it:
  - toward the larger group, counting the heavy atoms of each group's
    branch, so (E)-pent-2-ene's goes toward its ethyl
    (2,3-dimethylpent-2-ene's likewise);
  - centred only where each end's two groups are the same, as in
    2,3-dimethylbut-2-ene (GR-1.10.4);
  - where the two sides weigh the same, on the lower side on the page,
    and on the right of a bond standing upright.

  So a zigzag chain drawn by hand, (E)-but-2-ene's or hex-3-ene's, has its
  second line offset below the chain, not centred.
- A double bond that runs straight on into the next, as an allene's or a
  ketene's does, is centred. Where a bond leans in along the double bond on
  the side chosen, within 45 degrees of it (the style's), it leaves the
  second line no room. The line then goes to the other side if that side
  is roomier, as before.

An offset second line is drawn shorter at both ends. A centred pair joins
the bonds beside it. Neither is changed here.

A side the chemist picked - by a double-click, the key 2, or the bond's
menu - is kept. Clean-up keeps it beside the groups it was beside: where
the new drawing has turned the bond over, so that more of the neighbours
beside it have crossed to its other side than have stayed, the picked
side is turned too, left for right (`Workspace/chem/pickedSides.ts`
`pickedSidesTurned`). *Turn over* keeps it so as well
(`pickedSidesTurnedOver`): a double bond turned over with both its atoms
has its second line beside the same groups, and one with no group beside
it, ethylene's, has its line where the mirror puts it. A picked middle
stays the middle.

## A structure from a plugin

A structure a plugin hands Meno - a SMILES it read, a stereoisomer it
made, a molecule in 3D it drew - comes as a drawing block and, where the
plugin sends it, the configuration it read beside it (PLUGINS.md, *A
drawing's configuration beside it*). Meno's engine lays it out from that
configuration, not from the block's wedges: the block is only places, and
a lossy carrier (a ring of 36 or more comes as a regular polygon, its
centres stating nothing). So a large ring comes out as Meno draws large
rings (*Macrocycles*, above) - with re-entrant angles and never round, as
a ring of nine or more is drawn (Brecher 2008, GR-3.3.2) - with every
centre and double bond given, a ring double bond as given (ST-4.3). A
group at a re-entrant atom points into the ring. IUPAC holds a
stereocentre at a re-entrant atom not acceptable where the ring can be
drawn another way, and keeps one exception: the traditional form of
erythromycin A and compounds close to it, whose groups at re-entrant
atoms point in (Brecher 2006, ST-1.4). Elsewhere it puts groups on the
atoms pointing out wherever the ring allows (Brecher 2008, GR-4.2.7).
Meno keeps erythromycin's form for macrolides, by the maintainer's
convention, and sets the atoms carrying the larger groups on the corners
pointing out; an odd macrolide on no other ring is offered outlines of its
own besides, its groups out (*Macrocycles*, above).

The drawing laid out is read back by the one reader, and must state every
centre, double bond, axis and odd cumulene given, each as given, and none
more; else it is refused, and the drawing is kept as it came, what it
was given kept with it (*When the layout cannot draw it right*, below);
but where only atoms come to lie on each other, the layout is put down,
marked. Where a
drawing kept as it came states less than was given, what it leaves out is
said with the count: "Drawn as it came: it could not be laid out. 4 of its
12 stereocentres are not shown by this drawing." A centre whose fourth
place is a lone pair is given only where Meno's own rules hold one there;
a wedge at a given centre is no reading of it - what is given is - so a
wedge the drawing's own reading could not keep does not stop the layout.
What is given goes to the engine in one fixed form (a centre's neighbours
rising, a double bond's group on each end the lowest-numbered), so that
the drawing Meno makes does not depend on who gave it. A double bond the
plugin gives nothing of that could be cis or trans is open: drawn so that
it states neither, each end straight on or a wavy bond on a group (ST-4.4),
worked out from what was given and the drawing alone - so a SMILES Meno's
own reader refuses (a metal's mark, a sense written at an aziridine's N)
still has its open double bonds open; and a drawing kept as it came has a
wavy bond on each. One that is no stereo unit, which Meno's rules read from
the drawing (an aromatic macrocycle's, a guanidine's), is laid out as the
drawing reads it, as before.
A plugin that sends no configuration is read as before.
A centre whose fourth place is a lone pair that a SMILES configures, that
Meno keeps and the plugin's reading leaves out (an N-aryl oxaziridine's
N), is given by Meno's own reading of the text, laid over the rest: over
the plugin's configuration where it sends one, else over the block's own
reading, whose other centres and double bonds stand. It never takes the
place of the whole, so the ring carbon beside such an N keeps the hand
its SMILES writes, by a mark of its own.

### One door

A whole structure is laid out by one door, by whichever way it comes
(`drawnAfresh`, `src/ui/features/Workspace/chem/cleanUp.ts`): the Clean-up
key, *Clean up this structure*, *Clean up with options* and *Draw flat*;
and a structure placed -
a SMILES typed into Quick Add, a name looked up, a paste, a molecule from
3D drawn as a formula, a workflow step's structure drawn, a conversation's
new structure, a ring by its size. The door lays the structure out once,
on the structure with the groups a chemist would write by name written so
(OAc, OBz, NHBz, PPh3), reading what is given and what its text leaves
open the same way for both kinds.
A complex placed goes through it twice (`laidOut`):
a metal's four bonds, as they grow among large ligands, lie between the X
and the upright cross, and the second time it is laid out in the nearer
one, as the key does - so what is put down is what the key gives. Where the
names the key writes would leave the skeleton another shape than the groups
drawn out have room in (the two Cy of XPhos beside a palladacycle), the key
writes them where a placement has the groups (`namesStanding`).

- **What it is asked: one record** (`src/lib/chem/cleanUpOptions.ts`),
  given by whoever asks and kept nowhere - not in the style, not in the
  file. Its options and their choices are one table; the first choice of
  each is the key's. *Labels*: *Auto*, the groups written by name where
  that hides less, or *Drawn out*, every placement's. *Chairs*: *Auto*,
  each sugar a chair where it is known which and a ring in perspective
  kept, or *Flat*, every sugar flat and a chair or Haworth ring the
  chemist drew laid out flat - *Draw flat*'s; a cage the engine draws in
  perspective stays so in both. *Perspective*: *Auto*, a cage seen in
  space where the rules draw it so, or *Flat*, every ring system of two
  rings or more flat (*Drawn flat because asked*). *Way round*:
  *Standard*, the layout's own way round, or the drawing so made turned
  as a whole about its middle, never mirrored (`src/ui/features/Workspace/chem/wayRound.ts`) - *As it
  lies*, by the step of the lattice (30 degrees) that leaves its
  principal part (the largest ring system, else the longest chain) moved
  least, as a sum of squares, from how it lay; or a bond named,
  `{bond, lies}`, by the smaller of the two turns that lay it level or
  upright, its two atoms kept drawn. A structure that holds a ring system
  in perspective is never turned: asked to be, it is refused, said. The
  turn comes after the layout, so the layout's rows never see it, and its
  tests state each turn against the standard drawing as it is made now.
  *Reaction*: *Each on its own*, or *Alike across the arrow* - each
  structure of a mapped reaction step laid out by the door as asked, then
  each after its arrow set the way round, by the lattice and turned over
  where that lies nearer, that puts its mapped atoms nearest the
  structure's before the arrow (`src/ui/features/Workspace/chem/alikeAcross.ts`);
  this too comes after the layout. Where the skeleton the two share still
  lies otherwise, it is held as it lies before the arrow (*Held across an
  arrow*, below).
  *Shape*: *As it comes*, or the drawing so made folded toward a width by a
  height (`src/ui/features/Workspace/chem/toShape.ts`; *A drawing folded
  toward a shape*), in the frame of the way round asked for, before it is
  put on the page: *Reaction*'s turn comes after it.
  *Clean up with options* asks the chemist's picks;
  the same table gives the form a conversation is told (a JSON Schema,
  `optionsForm`) and reads what it gives (`optionsRead`: an option left
  out is its first choice; an unknown option or value is refused, named),
  so one choice is one drawing whichever way it was asked. The door
  never asks who called.

- **The skeleton as it lies** (*Skeleton*): nothing is laid out whole. The door writes the
  groups as *Labels* asks (`drawnAfresh`, that drawing's places let go),
  then every group on the skeleton is one part, the skeleton the rest held
  (`FixedDrawing.held`, *The rest held*): `chem/skeletonKept.ts` says which
  atoms are which, and takes a double bond from a group to the skeleton
  as a single one while the group is set down. Where names are written,
  the skeleton is that of the drawing with every label drawn out
  (chem/cleanUp `groupsLaid`): the atom a name is written at is held with
  it, but where the name so lies on something (`liesOnItself`) and laid
  out again does not.
- **The rest of the page is as it was.** What is drawn out of a label takes
  ids free on the whole page (`From.ids`, chem/cleanUp `freeIdsOf`), one
  run of them for all the structures laid out in one step: the first id
  free in the structure alone may be an atom of the one beside it, which
  would be moved with it, its arrows laid again. A structure on the page
  cannot be given to the door without them. And each way of asking hands
  the page the labels that were drawn out with the layout, so that *Draw
  flat* and a conversation's `clean_up` draw what the key draws.

- **What its drawing is held to.** The stereochemistry as it was drawn or
  given (`chem/engineLayout.ts`, `relayoutFrom`), and the atoms: as many of
  each element and of each isotope as before, an H drawn or not, a label as
  the group it is drawn out as (`chem/atomsHeld.ts`, `sameAtomsHeld`). With
  a metal in it, the compound too: which atoms are bound to which, as
  identity has it (`chem/cleanUp.ts`, `sameOnMetal`), for a ring bound by
  one carbon and the same ring bound by its face count the same atoms. A
  drawing that would not hold one of these is refused, the structure left
  as it is and said so - for the compound and the configuration, where it
  does not hold them laid out once more with no label written either. The stereochemistry is looked at twice: by
  `relayoutFrom` on the structure with its labels already written, and
  once more, every label drawn out again, against the structure as it was
  before any of them (`chem/cleanUp.ts`, `configurationKept`) - what a
  label had taken away was missed by the first.
  Where Clean-up makes a metal's bonds to each atom of a ring one bond to
  its centre, a valence a file states for the metal, or for an atom of the
  ring, goes down with them (`document.ts`, `relayout`): ferrocene's iron
  ten, then two, with no H either way, and a hydride a file states so
  kept; each CH of its rings five, then four, with its one H.

- **What no label takes in.** A label stands for its group's atoms and says
  nothing of a configuration (`chem/cleanUp.ts`, `sayingConfiguration`), so
  what says one stays drawn, and the label is the group on it: both atoms
  of a double bond that has an E and a Z, stated or open - the N of an
  imine, a hydrazone, an oxime ether, a nitrone, an azo compound, an
  amidine: Boc on the N, never NBoc - the ends of an allene's or a
  biaryl's axis and of a longer run of double bonds, and each centre. A
  double bond with two groups alike at an end has neither, and its N is
  written as any other: Ph2C=NBoc. The page and a structure put down go by
  one rule, for a placement lays the groups out by name first and draws
  them out after: with NMs written on a C=N, the methylsulfonyl drawn out
  again lay on whichever side had room.
  A label that would stand for other atoms, another charge or another
  isotope than its group is not written, and its group stays drawn, the
  others written as before (`labelsThatHold`). Where a drawing made with
  labels does not show the configuration of the structure as it was before
  them, it is laid out once more with none written; where that one does
  not either, it is refused.

- **What a placement and the key share: the drawing.** The key writes the
  groups by name. A placement makes no label but in a complex (*A complex
  put down*, below): it draws each of those
  groups out where the key would write it, onto its bond as a label is
  drawn out, and moves no other atom. So the key, pressed on a structure
  just placed, writes its labels and moves nothing else; pressed again,
  nothing moves; and the same structure placed by any of the ways above
  is drawn the same. A group drawn out so lies flat, and its rings' edges are
  plain, though the drawing it came from had them turned on their bonds with
  their near edges bold (`edgesFlattened`: PdBr2(PPh3)2's phenyls). A group that holds a main-group atom of six bonds
  whose arrangement is drawn or given is written by neither: its name
  (SF4Cl) would not say which isomer it is. Where none is given it is
  written, and marked where it is drawn out.
- **Where a group cannot be drawn out clear** - onto another atom or a
  bond, or across a bond - the placement lays the whole structure out
  with every group drawn out instead, as the engine lays it out
  (`chem/cleanUp` `groupsOut`; a palladium with two PPh3 kept side by side:
  drawn out in place, their phenyl rings would cross). So too where one so
  drawn out would lie nearer another part than half a bond, or its letters
  on a bond, and the whole so laid out lies on itself at fewer places
  (Pd(OAc)2(PPh3)2). The key then writes its names there, each at the atom
  its group is joined by (`namesStanding`): one drawing. But not where a
  complex's groups lie on something in that one too, as it is placed with
  those by name (*A complex put down*, below), nor, of any other structure,
  where the names would lie on more there than in their own layout (a
  hexitol's six OFmoc), nor where a shape, or every group by its name, is
  asked for. A complex whose names so lie on something is laid out with the
  fewest of them, as it is placed (tBuXPhos Pd G4). The middle of the atoms
  drawn stays where it was, so that Clean up done again moves nothing. Where
  the engine
  cannot lay that out either, the placement leaves the structure as it
  came and says why - but where its layout only lays an atom on another,
  every configuration kept, it is put down so, marked (*When the layout
  cannot draw it right*, below).
- **A complex put down** is drawn out, but for those of its ligands'
  groups that so drawn would lie on another part of it, or keep the cis or
  trans given from showing: these are written by name (the maintainer's
  ruling), as cis-PdCl2(PPh3)2 is with two PPh3 and RuPhos Pd G2 with two
  Cy. One rule for every placement (`laidOut`, by `chem/namedWhereCrossed`
  `fewestNamed`). It is first drawn out whole, and stays so where that
  lies on itself nowhere (`liesOnItself`: two bonds that cross, an atom on
  another or on a bond, a bond's bare end on a line of a double or a triple
  one - a tenth of a bond from the line as it is drawn, as an atom is from
  a single bond's: the CH3 of GPhos Pd G4's isopropyl ended 0.07 of one
  from the outer line of its mesylate's S=O, which is written OMs -, two
  atoms not bound to each other nearer than half of the drawing's own
  middle bond, a label's letters on a bond as wide as
  it is drawn, a label inside a ring it is no part of, be it clear of every
  line of it - `chem/insideRings`, a ring of eight atoms or fewer, flat, not
  bound by its face - and a ligand squeezed between the rings of others,
  below) and shows
  what is given: Pd(PPh3)4, RhCl(PPh3)3, trans-PdCl2(PPh3)2. A ligand of two
  atoms or more is squeezed where a bond of it has a ring of another ligand
  on either side, both nearer than one bond to both its atoms, though it
  touches neither: the CO of Vaska's complex, 0.54 of a bond from a phenyl
  on each side. There the groups with those rings are written by name where
  they stand, PPh3 twice, and no other atom moves. A chloride, which ends
  where the rings begin, does not count. Of 185 complexes drawn, that one
  alone has a ligand so; the next nearest have 1.5. Else it is laid out
  with those of its groups by name that lie on something there - where
  none does but the rest has no room beside them (an isopropyl of
  BrettPhos on its own ring), or it could not be laid out drawn out at
  all, with each of its groups in turn -, like ones on a like atom
  together, the fewest names first, and the first such drawing that shows
  well is taken; where none does in eight, the one that lies on itself at
  the fewest places. A group is a name of the dictionary's, of three atoms
  or more, on the metal or on a heteroatom of a ligand: an aryl's
  isopropyl is its ligand's skeleton. What no name would change does not
  count: a place of metals and the atoms bound to them alone, as in a
  cluster. A complex typed by its name in the dictionary starts from the
  dictionary's own drawing, laid out as above where that lies on
  itself (`complexPlaced`), and is then as Clean up lays it out. Half a bond: a ring of a PPh3 0.42 of a bond
  from an allyl's end beside it reads as joined to it;
  the complexes that show well drawn out keep 0.51 and more.
  *Several complexes in one text* are each laid out so alone - its groups by
  name, its faults, its eight layouts its own - with those alike laid out
  once, and then set beside each other as the engine sets a mixture's
  pieces: the largest on the left - of two whose charges cancel, the cation
  before its anion -, a bond and a half from ink to ink, their middles on
  one line (`chem/complexesApart`). So each is drawn as it is
  where it comes alone, and seven take as long as the seven do one after
  another. What is no complex among them - ions, a solvent - is laid out
  together, as a mixture is, and set beside them; a salt of one complex is
  laid out as one, as before. The arrangement each one's SMILES marks is
  checked against its own drawing alone too (`marksKept`).
  To find which go by name takes seconds and comes out the same each
  time, so the finished drawings of the dictionary's compounds of twenty
  atoms or more, with a metal in them or not (BINAP, RuPhos, DMP), of the
  precatalysts it reads by a phosphine and a generation, and of some
  complexes often written by formula are kept in the app
  (`chem/complexesKept`): put down with nothing laid out. Each is found by
  the structure its name reads as, so by any of its names, and never for a
  name that reads as another structure. `npm run complexes` draws them, in
  about four minutes (scripts/complexes; its `names.ts` says which), and is
  run again when the layout or the dictionary changes one: a test draws a
  few anew, and says so.
  A kept complex is the drawing Clean up makes of it: it is cleaned up,
  the names that writes drawn out where they have room, until it stays
  (`scripts/complexes/draw.ts`), and the names are kept with it. So Clean
  up need lay nothing out for one of these compounds, and takes the drawing
  itself (`chem/cleanUp` `asKept`), its middle where the structure's was:
  HG-II is the same typed by its name, by a SMILES, read from a file, made
  from a 3D structure or drawn by hand and cleaned up. The compound is
  found by its identity, every configuration in it
  (`complexKeptOf`), so in whatever order its atoms come and however they
  lie, each atom matched to the kept drawing's (`chem/keptMatched`: as the
  two lie, where that fits, else by the canonical order). Its look is
  Clean up's with the first choice of every option, or with every group
  drawn out where the kept drawing has none by name; anything else is laid
  out as ever: a compound with one group more or less, which comes out as
  the same drawing where that group leaves the rest its room (HG-II with a
  nitro group, PdBr2(PCy3)2); another option; larger letters; a metal of
  four bonds the chemist drew as the other of the cross and the X; and one
  with something on an atom a name would hide, a colour or an arrow's end.
  They stand as they were made in every style whose
  letters take no more of a bond than Meno's own styles' do; in one of
  larger letters, each is laid out once more, its names as they were found.
- **The labels round a metal** lie clear of each other and of the other
  ligands' bonds, and none reads on into the next, in each of Meno's styles
  and in the page's own (`chem/labelsAtMetals` `labelsClearAtMetals`), on
  every way a complex is drawn: put down, cleaned up, cleaned up with its
  groups drawn out. The mesylate of PPh3 Pd G3 wrote its MsO onto the 2 of
  the NH2 beside it, and its Pd-O bond ran over that 2; the H2 of PCy3 Pd
  G3's NH2, set over its N, stood right before the palladium and read H2Pd.
  Clear is more than a pixel at the size a drawing prints, 0.05 of a bond
  (`JOINED_WITHIN`): the Cl of DavePhos Pd G2, 0.027 from a corner of the
  cyclohexyl beside it, read there as bonded to it. What was cleared once is
  kept for as long as the complex is laid out, and not worked out again.
  - *Two labels read as one word* (`lib/layout/labelsRead`
    `labelsReadingOn`) where a line of the one stands on the height of a
    line of the other - they share more than a third of a letter's height
    (`LINES_SHARE`) - and nearer it than 0.4 of the font size
    (`WORDS_APART`). Measured in Meno's five styles, two letters of one word
    of a complex's labels stand 0.13 of the font size apart (0.03 to 0.19),
    and a letter is 0.5 of it wide: a letter's gap, and half a letter more.
    Two symbols with a bond between them are parted by it; the H under or
    over one of them is not.
  - *Nor inside a ring* (`chem/insideRings`): a label at the metal does not
    stand within a ring of another ligand, nor a bond of the metal run
    through one - an OMs written within a phosphine's cyclohexyl. Each counts
    for more than any label that lies on something.
  - *First the label*: read to its other side, as a chemist writes it - OMs
    for MsO, on a bond near upright; an NH2's H over, under or to either
    side of its N where no bond goes, the side away from the metal before
    the one it is on (NH, and not HN, with the palladium up on the left) -,
    the fewest labels turned (`Atom.reads`), and no atom is moved.
  - *Then the ligand beside it.* Where none of that clears it, a ligand held
    by one atom is turned about the metal, or about its donor where that has
    one more bond (a mesylate's O), 5 degrees at a time and 40 at most, or
    set out along its bond as far as that turn would carry it, 0.4 of a bond
    at most, to the first place where every label is clear: its donor 45
    degrees or more from the next, no bond of it over another, no atom of it
    by another ligand's, and in a four-coordinate complex the same donors
    across from each other. So is a methyl on a chelate's donor about that
    donor: turned down, it leaves the NH of PhDavePhos Pd G4 in line, on the
    side away from the palladium.
  - *Then the metal*, where labels still touch or read on: set out from its
    chelate, with all else on it, straight away from the middle between the
    chelate's two donors, till both its bonds there are 0.2 of a bond
    longer, or 0.4 - as long as the other ligands' - and the ligands tried
    again from there.
  - Not turned or set out: a chelate, a ligand held by a ring's face
    elsewhere too (dppf), and any ligand of a metal drawn in space, with a
    wedge on it, or of six donors. At a metal of six donors what is on a
    chelate's donor is still turned about that donor, and the metal still
    set out from such a chelate: in RuCl2(dppp)2 the two upright Cl ran
    into a Ph of the dppp on their right, above and below, and the ruthenium
    stands 0.2 of a bond further from that dppp for it. Four donors that
    are each a ligand of its own stand as an X or a cross, and stay there:
    what is on one of them is turned about it, as the C(CH3)(CF3)2 on an O
    of Schrock's catalyst is, whose F stood right after the NDipp. A bond that says
    nothing of a wedge, as those read from a SMILES do, has none, so a
    complex pasted is cleared as the one put down by its name is. Two
    ligands' labels on each other are cleared where neither is the metal's
    or a donor's too: a mesylate's O on an OPh. A side the chemist set for a label
    stays as set. Clear is measured of the letters' outlines, the room the
    page keeps round a label asked for first and no touch second; where
    nothing tried is clear, the drawing with the fewest such places is
    taken.
- **A complex cleaned up.** The key keeps its own rule, and writes what a
  chemist would write by name whether it crosses or not - trans-PdCl2(PPh3)2
  with its two PPh3 - where the drawing so made lies on itself nowhere.
  Where it does, the complex is drawn as one put down is, by the same
  `fewestNamed`: its groups drawn out but for the fewest names that show it
  well, if that lies on itself at fewer places (`drawnAfresh`). So
  (1,1-diphenylallyl)PdCl(PPh3), put down with its PPh3 by name, stays as it
  was put down, and cleaned twice is cleaned once. Several cleaned up
  together are each drawn as alone: what stands beside one, and where on the
  page it stands, has no say in it. A label on the page is judged as
  any group, whoever wrote it, and one that stays is that label, its colour
  with it. This is *Labels*, *Auto*, alone: *Kept as written* keeps every
  label and writes no other, and *Drawn out* draws every group out, on
  itself or not. A structure without a metal is cleaned up as before.
- **A SMILES comes in with no drawing.** Meno's own reading of it goes
  to the door as it is read, every atom at one point - its bond orders,
  its H and every configuration it states given beside it - and is laid
  out there once, as the key lays out the same structure: no drawing is
  made before it (`laidOut`'s `unplaced`). An alkene or a chain on a metal
  whose cis or trans it states is bound by its middle (`chem/faceOnDrawn`
  `givenByMiddles`): lines to both atoms of a C=C, as the text has them,
  make a ring of three with the metal, in which the drawing would state
  neither. One that states none has its lines, as ever. A double bond the layout
  draws in a ring of eight or more that the text neither states nor
  leaves open - a porphyrin's - is the layout's, as the key's is.
- **A salt or a mixture** is set out together, as one placement, and then
  each of its pieces laid out where it stands, as the key lays each out;
  two complexes or more in it are each laid out alone (*A complex put
  down*).
- **A trial ahead.** Each trial of the groups to write by name is laid
  out on the drawing's worker; the trial that would follow it, should it
  hide anything, is laid out at the same time on a worker beside it, and
  taken where it is the one asked for (`chem/layOut.ts` `layOutAhead`).
  Where the trial on the drawing's worker faults with its forms, the one
  ahead is let go of, so that the two ways laid out then have the cores
  to themselves, and laid out on the drawing's worker should it be asked
  for. Between the door's own steps - each trial, the layout taken, each
  group drawn out - the page is given a breath.
- **Outside the door**, each for its reason: Clean-up of part of a
  structure (*A part between fixed neighbours*: what is selected, the
  rest held); a conversation's rewrite of a structure (its atoms kept
  where they are, only the new ones placed); a file read without
  coordinates (laid out once as it is read, before it is anything placed);
  a group drawn out onto its bond (a label drawn out, Quick Add's group:
  the group placed, nothing else); and *Draw as chair* (a projection, not
  a layout).

That every way agrees is checked over the benchmark by its own command,
`npm run layout-one-door` (`src/ui/features/Workspace/chem/cleanUp.door.ts`):
a placement and then the key, the key a second time, a placement of a
placement, the same structure from 3D and from a conversation, and a ring
by its size; *Clean up with options*' choices asked by the screen and by
a conversation's JSON, one record - *Way round* among them: a structure
turned a quarter turn by hand, then *As it lies*, is the key's drawing
turned a quarter turn, each piece Clean-up lays out about its own middle
(W1), and a bond named lies level or upright within a millionth of a
radian, its piece the key's drawing turned by the smaller turn and every
other piece as the key draws it (W2); and the structure turned a quarter
turn before an arrow and as placed after it, mapped atom to atom, then
*As it lies* and *Alike across the arrow*: what is after the arrow is
what is before it (R1); and *Hydrogens* *Fewer* and *None*, picked on the
screen and given by name, one drawing, every configuration read from it
as given, and under *None* each H still drawn marked (H1, H2);
*Perspective* *Flat* the same way, no atom of a bridged ring system left
as part of a solid, or refused in its own words with nothing moved (P1);
and *Shape* *Square* the same way, one drawing or one refusal, every bond
as long and every configuration as the key's, a second press moving
nothing (S1). It says the ways agree, not that the drawing is right; that
stays with the benchmark.

## When the layout cannot draw it right

Three things the layout can meet that it cannot draw right, and what
Meno does with each - and a fourth that is what was asked, *Hydrogens*
*None* (the maintainer, A5-Q1 and A5-Q2: the best drawing
there is, marked, rather than none). What is marked is each atom it is
about: ringed, as an atom whose drawing is in doubt is (dashed), its
words on the ring when the pointer is over it; and the structure's one
small mark at its top right - the warning sign, the notice of a structure
read from a figure - its words in the tip, one line for each kind, the
atoms counted (`utils/layoutNotes.ts`). The marks are kept with the
drawing and saved with it, as any atom's mark is; each goes by itself,
with nothing said, once its atom is no longer so, and comes back with an
undo that brings it back. No mark is put for anything the chemist did.
The same mark says a change of configuration an edit made in the
structure, before these lines (EDITOR-2D.md, *When an edit changes a
configuration*); and, among them, the labels a file of an earlier version
leaves in doubt (EDITOR-2D.md, *A group held under its label*).

- **An atom on another, in a structure placed.** A structure placed - a
  SMILES, a name, a paste, a molecule from 3D drawn as a formula, a
  plugin's drawing, a conversation's new structure - has no drawing of
  its own to fall back to. Where the engine's layout of it keeps every
  configuration it was given but lays two atoms on each other, or an atom
  on a bond (closer than a tenth of a bond, `utils/onEachOther.ts`), that
  layout is put down, and each atom lying on another atom or on a bond is
  ringed: "This atom lies on another atom or on a bond: the layout could
  not keep them apart. Move it clear, or draw it another way." The tip
  says "5 atoms lie on another atom or a bond: ringed". An atom moved
  clear by hand loses its ring, and only it. Clean-up of the structure is
  never refused for those atoms - they lay so before it - and, where the
  engine lays it out the same, changes nothing; a layout that brings them
  apart takes the rings with it. Halichondrin B from its SMILES was refused
  before, as the catalogue's card showed, and is now put down so, five
  atoms ringed. Where the layout would also lose a configuration it was
  given, the placement is refused, as before; and a drawing on the page
  that Clean-up would lay an atom on another is left as drawn, as before
  (`chem/engineLayout.ts` `OverlapsRefused`, taken only for a structure
  placed).
- **Wedges that say no configuration, in a drawing the chemist made.**
  Clean-up of a drawing whose wedges at a centre say no configuration -
  drawn crossed, two of its bonds in line, at a metal of four, at an N+
  with an H, at an amine's N, at an atom with five groups (`drawn.ts`
  `unreadWhy`) - lays the structure out with the rest, every centre it
  can read kept, and that centre with no wedge, ringed: "Its wedges were
  taken off: they did not say its configuration (" and why ")." The tip
  says "1 atom's wedges taken off: they said no configuration (ringed)".
  One undo brings the drawing back, wedges and all. A wedge put back at
  the centre, or anything else changed at it, takes the ring away; a
  later Clean-up, which may draw a neighbour's wedge on its bond, does
  not. A structure placed is still refused so: what nobody drew is not stripped
  of its wedges.
- **A drawing kept as it came.** A plugin's drawing refused at placement
  is kept as it came; the configuration the plugin gave beside it is kept
  with it for as long as Meno is open (`chem/givenKept.ts`), not saved
  with the file. Clean-up of that drawing, unchanged - or of a copy of it
  put down, at any place or bond length - lays it out from what it was
  given, as the placement did, not from its wedges, which were just found
  not to state it. Once the chemist changes it - an atom moved, a bond
  added or wedged - it is the chemist's drawing, read from itself alone.
- **An H where none was asked.** Under *Hydrogens* *None* (*Fewer H's,
  or none*), an H drawn because nothing else states its centre is said by
  the structure's mark alone - no ring on the H: "1 H drawn though none
  was asked: nothing else states its centre". The mark goes once the H or
  its bond is changed, or Clean-up draws the structure again otherwise.

A label Meno reads as words - CF, COH, CMe on three bonds - is no centre it
can read, but its wedge is the chemist's word for the group in it: where the
three bonds go all round it before and after, the wedge is kept, the other
kind where they now go round the other way (chem/engineLayout
`wedgesOfWords`), and nothing is said. Known answers: cleanUpWords.test.ts.

## The same drawing in every engine

The Mac app's web view runs one JavaScript engine; the Windows app's web
view, the tests and CI run another. The language leaves each engine to
round `Math.sin`, `Math.cos`, `Math.atan2`, `Math.hypot`, `x ** 3` and the
rest of its elementary functions as it will, and the two round them
differently in the last bit. The layout weighs near-ties everywhere - an
angle against another, a score against the best so far - so a last bit can
turn a choice, and the drawing with it: before, 42 of the benchmark's 183
drawings came out differently in the two engines (by more than a millionth
of a bond; 169 in the last bit), by up to 23 bond lengths (actinomycin D),
caffeine by 4.

So everything the layout runs takes Meno's own elementary functions
(`src/lib/ownMath.ts`): sin, cos, tan, atan, atan2, asin, acos, hypot, cbrt
and pow, built only from what every engine does exactly alike - `+ - * /`
and `Math.sqrt`, each rounded to nearest, comparisons, and BigInt - so each
gives the same bits in any engine. Each is the true value rounded to
nearest but in the rarest near-ties: at most 0.5000 of an ulp off over
thousands of samples a function, where the tests' engine's own atan2 is up
to 1.2 ulps off and its hypot up to 1.8 (measured). `x ** 2` is written `ownMath.sq(x)`, a whole power
`ownMath.powInt(x, n)`, each a plain product in a fixed order.

- **How.** An angle is reduced by pi/2 in four pieces whose products are
  exact, or, past a million, exactly in BigInt; then taken to the nearest
  point of a small table (sin and cos at j/32, atan at j/16), and the rest
  summed by a short series, all carried in two doubles - a value and what
  it leaves out - and rounded once at the end. hypot squares exactly in two
  doubles and corrects the square root by one Newton step; pow is worked
  out in BigInt.
- **What it costs.** Each takes about twice as long as the engine's own (sin
  25 ns against 14, atan2 26 against 15; hypot, 8 against 10, less),
  measured: the median molecule lays out 7% slower, on the worker, never on
  the page's thread; the whole benchmark, each molecule's median summed,
  67.8 s against 66.5 s (three rounds turn about with main, on a loaded
  machine). A molecule whose near-ties now fall another way can search more
  or less than before: Krische's catalyst about twice as long (2.2 s against
  1.0), daptomycin and ouabain less (4.3 s against 5.5, 0.5 against 1.1).
- **Ties broken by rule.** The same bits everywhere are not yet the right
  drawing: where exact arithmetic puts a choice at a tie, which way it goes
  still rides on a last bit, only the same one everywhere. So each such tie
  the benchmark and the tests met is broken by a stated rule, with a
  tolerance far above a last bit and far below anything a reader sees (`TIE`
  in `geometry.ts`, `TOUCH` in `metrics.ts`, 1e-9 of a bond or a degree): an
  atom laid on a bond of an atom it is bonded to, along one line - a ligand
  laid on the ray of a donor of a macrocycle round a six-bond metal -
  touches that bond, and counts as crossing it, whichever side the last bits
  put it, while a pi system's star, drawn on its own C=C by design, touches
  nothing; a sugar ring laid 30 degrees off the lattice reads 30 degrees
  off, each bond at 30 counted +30 as in exact arithmetic, never some +30
  and some -30, cancelling; of the places a macrocycle can be drawn together
  at, eased alike (mirror images on the ring), the first is kept, one eased
  a last bit less not winning; and a boat's bowsprit, level with the plane
  of the other four, faces by rule the side its axis does.
- **How it is held.** eslint refuses `Math.sin` and the rest, and `**`, in
  the files the layout runs (`eslint.config.js`, *sameEverywhere*);
  `src/lib/layout/sameEverywhere.test.ts` follows every import from the
  layout's doors and fails on one in any file they reach, so that a file
  newly reached is held too; `src/lib/ownMath.test.ts` holds known answers
  bit for bit, every answer against the true value worked out in BigInt,
  and the tables worked out again. On a Mac, `npm run layout-engines`
  draws the whole benchmark in both engines and compares every number bit
  for bit: 183 of 183 the same.
- **What it leaves.** The rest of the app - the 3D, how a bond's lines and a
  label's letters are drawn round the places the layout gives - still takes
  the engine's own functions: what differs there is in the last bit of a
  line's end, below anything seen, and is never weighed against anything.

## How the engine goes about it

1. Find the rings (smallest set of smallest rings) and the ring systems -
   fused, bridged, spiro - and the chains between them; and ask the
   foundation, once, for the sugar units and chains and, for each unit,
   whether its chair is known and which (*Sugars and nucleosides*).
2. Lay each ring system out in its own frame, square on the lattice - or,
   for a cage, in perspective and upright (two joined by a bond that would
   lie over each other turned apart about it); a sugar unit drawn as a chair,
   as its chair, level; a ring bound face-on to a metal, with the metal,
   in perspective (section 7).
3. Grow the structure out from the frame (section 3), or, with no ring,
   from the middle of its longest chain - a peptide with no ring, or whose
   rings are small ones on its side chains and its prolines', from the
   middle of its main chain, its long side chains then laid level beside
   it - placing
   each bond by the rules of section 2 and choosing among free placements
   by section 5.
4. Try the frame's orientations and keep the one that reads best by
   section 4, its free choices tried the other way and its parts
   untangled (section 5). Where finished drawings are chosen between - a
   macrocycle's shapes, a cage's views, a piece's best few at the end -
   the one with the fewest faults (an atom on another, bonds crossing, an
   atom on a bond) always wins, whatever else it costs, and those with as
   many are chosen between by how they read (GR-4.3; the maintainer,
   2026-10-29). Only there: inside the search a drawing part made has
   clashes the passes after it clear, and weighed above everything they
   steer it off.
   What is worked out is worked out once (`workedOutOnce`): of the ways
   round a metal, those that draw it alike but for which of two like
   ligands is where are one drawing (`sameDrawing.ts`), grown and set
   right once, the first; and what the rules' drawing and the one by
   the score alone have in common is not done again for the second. Of
   the moves of a round, those that leave the fewest known faults are
   measured first, and one whose faults left there, bonds, rings and
   names already show it no better than the best so far is measured no
   further (`scoreAtLeast`). Neither changes a drawing: a move is left
   only where what is read of it proves it no better.
5. Last, turn a macrolide's sugars to their face, set a sugar's root on
   its bisector, and make room for the
   H's of labels and the letters of names, each by a small local move
   (sections 4 and 5); and turn
   aryl rings crowded round an atom as a propeller (section 7), where
   they were not grown so. Drawings that read as well as each other
   until then - phorbol's skeleton turned end for end - are each set
   right to the end and measured with their stereochemistry drawn as it
   will be (section 6): an H drawn on a centre may find a clear place in
   one and none in the other, its wedge going onto a ring bond instead.
   Of the one kept, each trigonal atom and each ring atom's bonds out the
   steps left bent is set straight again where nothing comes into the way
   for it, an H to be drawn on a centre counted as ink (section 5, *The
   angles, last*), before the piece is set square.
6. Set the pieces of a salt or a mixture side by side, the largest first,
   with a bond and a half of paper between one's ink and the next's: a
   label's symbol, its H beside it and its charge count as ink (an OH
   facing an HO stands off further than two carbons). The ions of one salt
   go as one, where the largest of them would: the cations first, then the
   anions - a cation is written before its anion: NaN3, CaCl2 -, those of
   one sign in the order of the text, and three quarters of a bond apart
   (`lib/chem/saltRow`; a choice of Meno's, not a measured distance). That
   gap is measured between the glyphs as they are drawn, a charge's circle
   with them (`labelsRead` `inkAcross`), so that the gaps of Ca2+ Cl- Cl-
   are alike; between two structures a label's width is counted roughly
   (`inkReach`).
   One salt is ions whose charges cancel, those nearest each other in the
   text first (`lib/chem/salts` `saltsByNearest`). A salt with a metal
   bonded in one of its ions - KMnO4, K3[Fe(CN)6], [Co(NH3)6]Cl3 - is set in
   the same order, its ions as far apart as two structures. Ions that do not
   cancel stand as two compounds do; a metal ion given with a tetrapyrrole
   goes to the middle of its four N.
   The finished drawings kept (`chem/complexesKept`) stand in the same order
   and at the same gaps. A structure put down has its groups drawn out, and
   each ion laid out once more by itself, after the row is set; the row is
   then set again by the same rule, from the ink as it is in the end
   (`chem/saltRowSet`), so that no ion is left over another.
   This is where nobody has placed the ions: Clean up keeps each on the
   side it stands on (docs/EDITOR-2D.md, `chem/ionsBeside`).
7. Put the stereo on (section 6).
8. Last of all, where most C=O of a large ring point into it, go through
   this once more for each outline found for the ring that can be better,
   and keep the first drawing that is (section 2, *A large ring's C=O
   out*).

Every step is measured on the benchmark, and a change is kept only if the
drawings it makes are better. How to go about changing the engine, and
what the maintainer has decided, is in
[`LAYOUT-2D-TUNING.md`](LAYOUT-2D-TUNING.md).

## Many at once

A workflow's generated set - a summary's grid of samples, a series of
analogues varied round one core - is laid out structure by structure, as
one would be, and set out together (`src/lib/layout/many.ts`).

- **Each read back against the molecule it was given** (`readBack.ts`
  `notAsGiven`; the maintainer, 2026-10-21: a laid-out structure must be
  the same molecule it was given, checked, not assumed, on every path that
  lays out many at once). Every atom placed and none on another; each
  double bond given cis or trans drawn so, none in a small ring drawn
  trans; each stereocentre shown as given and none shown where none is
  given, atom by atom; and the structure read back - its atoms, charges,
  H's, bonds and the configurations the drawing shows - the same as given,
  by its identity text. One that is not says how, in words, and is kept:
  never dropped, never passed over.
- **Lined up on a core.** Where what made a series gives its core, the
  core is found in each structure atom for atom (`scaffold.ts`
  `coreMatches`: the same elements, every bond between core atoms the same
  and no other); where it does not, the series are the structures sharing
  a ring scaffold - their rings and the chains between them - and the
  result says so, since analogues whose groups carry rings then stand in
  series of their own. Each member is turned, or mirrored with every wedge
  turned to hashes and back, to lie on the core as the first member draws
  it, and read back again where it was moved. A drawing with depth is only
  turned. A core of rings lines up exactly; a core with a chain in it - a
  benzamide's C(=O)N - comes out the other way round in about half of a
  series, which lining up afterwards cannot change.
- **Set out in a grid.** Every cell alike, as large as the largest
  drawing and a gap; each series beginning a row of its own.
- **Off the drawing's thread.** In the app, in batches across a pool of
  workers (as many as the cores but one, at most eight), apart from the one
  that lays out a drawing (`chem/layOut.ts` `layOutMany`).
  `npm run layout-many` times a thousand analogues
  (`testdata/analogues.ts`) and reads every one back.

## A drawing folded toward a shape

*Clean up with options*, *Shape* (docs/EDITOR-2D.md), asks for the drawing
square, twice as wide as high, twice as high as wide, or - in a
conversation - of any width to height. `src/lib/layout/foldToward.ts` takes
the drawing `layout2D` made and brings it nearer that shape. A shape is a
ratio and no size: the drawing is never made smaller, and none of it is
drawn anew.

- **What a fold is.** All that lies beyond a single bond is turned over that
  bond, as the IUPAC recommendations turn a portion of a structure to make
  it fit a space (Brecher 2008, GR-0.6). A chain bends there; a ring system
  or a branch hangs the other way. Every bond keeps its length, every ring
  its shape, every atom its angles, every double bond its geometry; a centre
  turned over with its side has its wedges and hashes exchanged, so that the
  compound is the one it was.
- **Where none is made.** At a bond in a ring; at a double or triple bond;
  at an ester's or amide's own bond, which stays trans as drawn; at an axis
  of chirality; at a metal. And nothing is turned over that holds a ring
  system in perspective, a bold front edge, a metal or a ring bound
  face-on: that is the part that stays where it is, and what hangs from it
  folds. Else the part that stays is the largest ring system, or, of a
  chain, its end further left.
- **The whole turned.** A quarter turn, the left end to the top, so that a
  drawing read from left to right is read from the top down: cholesterol
  asked tall is its usual drawing turned so, with no bond bent. Not where a
  way round is asked for besides (*Way round*: *As it lies*, a bond level or
  upright), in whose frame the shape is then measured; and not where
  something stands in perspective or a metal's surroundings are held. A flat
  drawing one of whose bonds passes in front of another - morphine's, or a
  cage's under *Perspective* *Flat* - is turned in its plane as any other
  is; that ring system is turned over by nothing.
- **Which folds.** What is weighed: the smallest box of the shape asked for
  that holds the drawing with its labels, with the outline's own area; each
  fold, so that the fewest are made; chains that run neither level nor
  upright; a ring system of two rings or more seen from its other face; a
  bond between two double bonds drawn cis; the quarter turn; and, of a
  peptide, a first row that does not run from left to right, or a C end
  above its N end - folded, a sequence reads as lines of text do. Folds are
  made one after another, the best forty drawings kept each time, until four
  rounds bring none better.
- **A peptide the right way round.** Where the best fold of a peptide has
  its N end elsewhere than at the top left of its backbone, its first row
  not to the right or its C end above, the folds are looked at once more,
  each turned over or half round as a whole, which costs nothing: a wedge is
  exchanged for a hash where the whole is turned over, and the letters stay
  upright. The best that reads as lines of text do is taken, if it has the
  shape or comes as near it; else the one nearest to reading so. A drawing
  turned a quarter to be tall reads down, its rows from left to right. Not
  where a way round is asked for besides.
- **A fatty acid read from its carboxyl.** Oleic acid lies level but for the
  step at its double bond, its tail the lower part, and folds from there with
  its carboxyl under its tail. A fatty acid with one double bond in its chain
  or two (linoleic acid), and nothing on the chain, and the methyl ester of
  one (methyl oleate), is then turned over as a whole, which costs
  nothing, and has its C=O and its OH the way about that puts the C=O up: the
  carboxyl above the tail, as *A chain folded back on itself* has it. An
  upright U, its ends side by side, stays, and so does one whose way round is
  asked for besides. Other acids and esters lie as their folds leave them: a
  saturated acid too, its carboxyl under its tail.
- **What is never taken.** A drawing with a crossing, an overlap, a label on
  a bond, a misshapen ring or a crowded label more than the drawing came
  with (`measureLaidOut`, the benchmark's own measure), with two atoms
  nearer each other than a bond is long where none were, or in which a centre
  or a double bond reads otherwise than in the drawing it came from.
- **Looked for once more.** Of the folds found, the best twenty-four are
  finished and measured. In a long peptide they may all have one fault in
  common: labels stay upright, so that a quarter turn puts an amide's H and
  a side chain's OH, one over the other before, side by side, or an amide's
  H runs into an H drawn at a centre. Where none of them can be taken, the
  folds are looked for a second time, each H of a label that runs into
  something weighed as much as two atoms too near each other, so that a
  further fold clears it: semaglutide asked tall. The drawings left out for
  such an H are told by where its label is written, before they are finished,
  which saves most of the time the second search takes.
- **When it is not folded.** A drawing within a fifth of the shape is left
  as it is. One within 1.4 times is taken as having it where nothing comes
  nearer by a fifth. So is one that lies the way asked already, more than a
  fifth wider than high or higher than wide, though less so than asked or
  more: gramicidin S and tetracene, asked wide, stay as they are. Farther
  off, and with neither a fold a fifth nearer nor
  a turn two fifths nearer (benzene asked wide), there is none: the
  structure stays as it was drawn on the page and Meno says "This structure
  does not fold to that shape."
- **The same drawing** from every order of the atoms, and in every engine:
  the folding goes in the structure's own order (`canonical.ts`), and the
  search is counted, never timed - each time at most two hundred thousand
  comparisons of two atoms for each atom, and sixty million in all, after
  which the best drawing found by then is taken: a fold of 100 atoms takes
  less than a second beside the layout it folds. Asked again, the drawing is the same:
  it starts from the drawing Clean-up makes, not from what is on the page.
- **Not done.** A large ring is not redrawn in another of its shapes: a
  macrocycle folds only at the bonds outside its ring.

Known answers (`foldToward.test.ts`): oleic acid asked square is one U, its
carboxyl above its tail, its double bond cis; cholesterol asked tall and
naphthalene asked tall are turned; cholesterol asked square has its side
chain run up from its rings, C20's marks exchanged; benzene asked wide
is refused, and so is cyclosporin A asked wide or tall, its ring as wide as
high; semaglutide folds tall, and peptides of twenty-five residues square and
tall; angiotensin (1-12) runs to the right, down and back; an ester's
and an amide's own bond are trans in every fold; cocaine and two adamantanes
on one chain, in perspective, are neither turned nor turned over; bornyl
stearate under *Perspective* *Flat* folds, the bond in front still in front; a
square-planar platinum keeps its four neighbours where they stood; and
made-up chains and rings, sixty of them at each run and a thousand under
`MENO_FOLDS=1000`, have nothing worse than they came with.

## A part between fixed neighbours

A part of a structure can be drawn afresh while the rest stays where the
chemist drew it (`src/lib/layout/around.ts` `layoutAround(input, part,
fixed)`). Its caller is Clean-up of a part: with part of a structure
selected, Clean-up draws that part afresh and nothing else of the
structure (the maintainer, 2026-12-02: with a part selected, Clean-up
cleans the selected part; `chem/cleanUp.ts` `partCleaned`, in the layout
worker). The rules below are the maintainer's rulings of 2026-10-23.

- **Where the part ends.** Only at single bonds in no ring. A part whose
  edge would cut a ring system takes the whole system in, and the result
  says which atoms were taken (`taken`). A part joined to the rest by a
  double or triple bond is refused.
- **The part as the engine draws it.** The part is laid out on its own by
  `layout2D`, each bond to the rest a stub: the rest's atom, standing for
  all the rest holds past it (`perceive.ts` `LayoutAtom.onward`, `beyond`:
  how many atoms). So a tert-butyl or a CF3 is a group on a skeleton, its
  three ends a fan, and a chain runs through the part from one stub to the
  other - a C(CH3)2 or a silyl ether's Si in it at four right angles - as
  in the whole structure's drawing. It is set down onto the rest without
  being bent: its rings stay regular, its bonds of one length - the
  caller's (`FixedDrawing.unit`: Clean-up gives the style's bond length, so
  a part is never drawn smaller), else the rest's own, the middle of its
  bonds.
  - **On one bond**, exactly. The stub lies on the rest's atom and the
    bond along the room the rest leaves there: the middle of the widest
    gap between its bonds, or, on an atom with one other bond, either way
    at 120 degrees from it. The rest does not move.
  - **On two bonds or more**, as a chemist redrawing it would: as many
    of the bonds to the rest as can be are kept at the standard - each as
    long as a bond and along the way the part's own drawing has it - and
    the others are let be off, so that a part already drawn clean is put
    back as it was. The turns and shifts tried: for every two of the
    bonds, the one that puts both at the standard (or, where they cannot
    both be, nearest), and the one that puts all the stubs nearest the
    rest's atoms. Taken: the most bonds at the standard (`AT_STANDARD_LENGTH`,
    `AT_STANDARD_ANGLE`), then the least misfit of the others, then the
    nearest to the rest's atoms. The part's drawing or its mirror
    image, its stubs alike (a gem-dimethyl's two methyls) paired with the
    rest's atoms each way its symmetries allow. On one bond, of two ways
    as good, the one nearer how the part lay.
    Each branch of the rest (what hangs from one bond to the part) is
    then moved as a whole onto its new bond: it keeps its own drawing and
    is turned, about its atom, only as far as the new bond needs to lie in
    the room the branch left for the old (`moved`). Where a branch so
    placed lands on the rest - an atom on an atom or on a bond, bonds
    crossing - it is flipped over its new bond, each in turn, where that
    clears more: its bond, and so its direction, as before, and its kept
    wedges turned to hashes and back, which keeps their centres as they
    were. The rest is never otherwise moved.
- **Refused, and why said**, in a chemist's words: what is in the way,
  never how it is drawn. A part that cannot be drawn alone moves nothing
  (the maintainer, 2026-12-02; it was: "so that the caller draws the whole
  structure afresh instead"); Clean-up says "This part cannot be cleaned
  up alone:" and the reason. Refused: a part's stubs ending more than one bond from the
  rest's atoms (`MISMATCH_LIMIT`: a 1,2-substituted ring swapped for a
  part with its substituents far apart); a metal complex or an axis of
  chirality in the part; a part that holds a cage, drawn in perspective;
  a part that is the whole structure, in pieces where the rest is not
  held, or not bonded to the rest; a part whose bonds to the rest alike could be paired with the
  rest's atoms more ways than are compared (96), or whose symmetries the
  search cannot all find - a few of the ways would go by the order of the
  atoms; one that would not read back as the structure given.
- **Stereochemistry.** The rest's wedges and drawn H's are kept, except
  at a centre in the part or bonded to it. Those centres are given theirs
  afresh by the chooser `layout2D` uses (`stereo.ts` `placeStereo`), told
  what the rest shows (`shown`): each centre of the rest that keeps its
  own is a centre to the part's centres beside it, as in the whole
  structure - a bond to it is one between two centres, a wedge narrow at
  it starts a run - and its wedges and drawn H's are there. A part's
  centre beside a centre of the rest so shows itself as the whole
  structure's layout shows it (its H drawn rather than a wedge wide at
  the other centre). The whole drawing is then read back
  (`readBack.ts` `notAsGiven`), and one that does not read as the
  structure given is not handed over.
- **Crowding** left is said, not mended by moving the rest: atoms of the part
  or of a moved branch within half a bond of another, and bonds crossing
  (`crowded`, in words). Of the ways the part can be set down, the one
  nearest the rest's atoms is taken, then the one that reads best by the
  engine's own measure.
- **In any order.** The molecule is worked in its own order (`canonical.ts`, over the core's ranks),
  as `layout2D` is, and every choice goes by the drawing or by that order;
  placements are compared to a millionth, and of two that read alike the
  one taken goes by each element where it lies and each bond between two
  places (a benzene's double bonds where they are), not by how the atoms
  are numbered. The same structure and
  the same rest, given with their atoms in any order, come out the same -
  a symmetric one too, its atoms alike given the rest's places one way or
  another.
- **The rest held** (`FixedDrawing.held`, Clean-up of a part: nothing
  outside the part moves). No branch is moved onto a new bond; what is
  open is how the part goes on (`heldRest.ts` `waysHeld`), and the ways
  are compared by what each runs into:
  - *The bond to the rest* leaves the rest's atom as the engine would draw
    one there (`openingsAt`): straight out of a ring, a ring atom's pair
    60 degrees apart, on along a chain or to its other side, the place an
    atom's form leaves. Where the rest is drawn at odd angles, by hand,
    the direction is turned with the rest's own bonds - the middle of a
    ring's outside by its two bonds as they are - and is the middle of the
    widest gap where they are as no form has them. From an atom drawn in
    perspective (`FixedDrawing.deep`: a chair, a solid) it is the way the
    bond was drawn, which says where the group stands.
  - *The part's own ways*: its drawing or the mirror image, each of its
    single bonds in no ring turned over - a chain's other side - and the
    branches about an atom of four right angles changed over, the fewest
    changes first, 1,024 at most.
  - *What a way costs*: what it runs into - an atom on an atom, on a
    bond, bonds crossing, two labels too near - weighed as the engine
    weighs a whole drawing (`metrics.ts` `SCORE_WEIGHTS`), of the rest and
    of itself; and less than any of those, a chain turned back on itself
    where the engine would carry it on as a zigzag. The part is so kept off the rest
    wherever a way round it is free. Where none is, its bond to the rest
    is also tried turned by 15 or 30 degrees and drawn a quarter or half
    longer, and the way that runs into least is taken.
  - *Between two atoms of the rest or more*, the part is put down by the
    turn and shift that put its stubs nearest the rest's atoms, all of them
    or two by two, and each bond to the rest off its length or its angle
    costs.
    Where no more than one of them can be at the standard, the part gives:
    what is wanting is shared by all its angles, its rings kept regular
    and its bonds their length, or taken up by the bonds a little too
    where that is less.
  - *As good as each other* are ways that differ by less than a chain's
    turn: of those the one nearest how the part lay is taken. A part
    already drawn as the engine draws one is put back as it was, one turn
    of a chain in it or none, and a part cleaned up a second time does not
    move.
  - *A part in pieces* - two groups selected at once - is cleaned piece by
    piece, those between two atoms of the rest first, then the largest,
    each kept clear of those before it.
  - A part that holds an atom of a double bond or ring bound to a metal by
    its pi system is refused: the metal's bond ends at the middle of that
    system, which would move with it.

  Its bonds to the rest end within `MISMATCH_LIMIT` of the standard
  length. A centre beside the part keeps its own wedges, one on its bond to
  the part turned to hashes and back where only that keeps its configuration
  as the read-back finds it; never a new wedge on a bond of the rest.
  A part that comes back where it was - every atom of it within
  `AT_STANDARD_LENGTH` of its place - is left exactly as drawn: no atom
  moved, no bond's look changed, no drawn H added or taken away. Clean-up
  never makes a clean part worse (`chem/cleanUp.ts` `partCleaned`).
- **Flat.** The drawing it hands back is flat. A rest drawn in
  perspective keeps its depth only as the caller keeps it. Clean-up keeps
  it: a ring system drawn in perspective in the part (a chair, a cage's
  solid) is held with the rest, as Clean-up of a whole structure keeps a
  projection, and the flat rest of the part is laid onto it, or between
  two of them, where `layoutAround` puts it; a part that
  is only such a ring system moves nothing ("This part is drawn in
  perspective and stays as it is"). A branch carried keeps its depth.

## Held across an arrow

*Clean up with options*, *Reaction*, *Alike across the arrow* turns each
structure after an arrow, as one rigid thing, to lie as the structure
before it. Two drawings laid out apart can still differ after that: a
chain bent the other way, a group on the other side of it. There the
skeleton both share is held where it lies before the arrow, and only the
rest laid out round it, by the same `layoutAround` as a part between fixed
neighbours (`src/ui/features/Workspace/chem/alikeAcross.ts`
`skeletonHeld`), told that the rest is not to move (`held`).

- **What is held.** Each atom the step's atom map pairs, by the bonds both
  structures have, a piece of three atoms at the least. Not the atoms of a
  ring system that is not the same on both sides - one made, opened,
  widened or closed is laid out whole, so it stays regular - nor an atom
  that is linear on one side only. Of two pieces a new bond joins, the
  larger alone: their places are no bond apart.
- **Three ways are tried**: every piece held, the largest alone, and the
  changed part put in with each piece carried on its new bond as it is
  drawn. Taken: the one that leaves the most mapped atoms within a
  twentieth of a bond of where their partners lie.
- **Never the worse drawing.** The drawing without stays where that one
  has more atoms on atoms, bonds crossing, atoms on bonds or rings out of
  shape, or rings or angles less regular than the drawing without; where a
  bond out of a ring, a ring fusion's methyl too, one of a carbon with
  a double bond, or one of a chain would stand more than 10 degrees further
  off its place, as one can that stood beside a chair or a group now gone,
  or a new group turned aside to keep clear (*The rest held*); where a bond
  would have to be stretched to reach a held place, or drawn longer to keep
  clear of what is held; and where a centre, a double bond or an axis would not read as it does.
  So a wrong atom map never makes it the worse drawing: at most atoms lie
  where others lay before the arrow.
- **Never onto what stands beside it.** Where it would come within a fifth
  of a bond - about what a double bond's two lines lie apart - of an arrow,
  its head among it, a "+" sign or words, and nearer than the drawing
  without comes by a tenth of a bond, it is not held (`chem/besides` `reachesMore`), each
  measured as it is drawn. Words that belong to a structure go with it.
- **Nothing in perspective.** A structure with a ring in perspective, or a
  ring or a chain bound to a metal by all its atoms, is drawn as a whole,
  never held; and nothing is held where the partner of an atom stands in
  such a ring, or on it, placed as the perspective has it
  (`chem/wayRound` `atomsInDepth`).
- **Not for a small part.** Where less than half the structure's atoms,
  H's apart, would lie as before the arrow, nothing is held: a small group
  held would turn all the rest off the way round it has on its own.
- **Nor round a part with many bonds to it.** A changed part with more than
  four bonds to what would be held leaves the drawing as it is without:
  `layoutAround` sets a part down by every two of its bonds and measures
  each way, which takes seconds for ten bonds in a large structure, and
  such a part comes of a wrong map far more often than of a reaction.
- **Whichever way the atoms are numbered.** The changed parts are set down
  one after another. One that would not read as the structure does while
  another is still to come - a new alcohol beside an epoxide's carbon not
  yet laid out - is tried again once another is down, three times in all
  and only where something was set down since; then nothing is held.
- **What the drawing without states, this one states, and no more**: each
  configuration, the H's an arrow on the page points at, the marks of a
  centre left open; *Hydrogens* and *Chairs* as asked. An H that Clean-up
  takes away is its centre's own again, as in the drawing without. The two
  drawings are read against each other at the end, and one in which a
  centre, a double bond or an axis were not read, or read otherwise, is
  not taken. A new double bond
  on a held ring with a stated configuration has its far group turned over
  the bond where it came the other way.

## A drawing made regular, cleared keeping its arrangement

A structure read from a figure keeps its arrangement and takes the style's
geometry (the maintainer, 2026-10-27). Where making it regular puts two of
its parts in each other's way, `untangledKeeping` (`untangleKept.ts`) clears
them as the engine clears its own (`untangle`): a branch turned off its
angle, a little and then more, and at last the bond it hangs from drawn
longer. Only moves that keep the arrangement are taken:
- no ring is turned, nor anything the caller keeps as drawn (a chair's). A
  ring system, with what is kept as drawn on it, may be moved whole by a
  bond drawn longer - its shape and its turn kept - by at most 0.6 of a
  bond; anything else kept as drawn does not move at all (the maintainer,
  2026-10-27);
- no turn leaves two of an atom's bonds next to each other closer than 100
  degrees, or 110 at an atom with a double bond, where that pair was not
  already - each pair by its own angle, so a ring's narrow corner leaves
  the wide angles at its atom wide (the maintainer, 2026-10-27: angles near
  the style's, never squeezed to clear the way);
- no atom's neighbour ends on the other side of another from where the
  regular drawing has it - a substituent across its bond, a chain's turn
  the other way. That is where the drawing has it, the regulariser seeing
  to that, but for a pair drawn near in line and set to one side (held so),
  a triple bond's neighbours put in line (held in line), and an unsure
  atom put by the bonds about it;
- the engine's own rule holds: the drawing never ends with more bonds
  crossing than it began with.

Atoms only move, so every mark on a bond (a wedge, its narrow end, a wavy
or bold bond, a double bond's side) stays as read. A chain curled on itself
that only a turn the other way would clear is left as it is; whether what
is left is clear enough is the caller's to judge.
