# Reaction atom mapping

What it is for, how Meno does it, and how the port it rests on was checked.
Judge it, like everything else, against [PURPOSE.md](PURPOSE.md).

## What a map must be

A reaction's atom map, in Meno, is for calculation first:

- It pairs **every** atom of the products with an atom of the reactants,
  hydrogens included, one to one, between structures in 3D.
- From it Meno writes the products' 3D geometry in the reactants' atom
  numbering - what a nudged elastic band, QST2/QST3, and matching an IRC's
  two ends to the reactant and product need.
- Hydrogens are placed by geometry, consistently with stereochemistry
  (E/Z, R/S, which face reacts), as ACCeL's mapper places them.
- A map of heavy atoms only, for showing on a drawn scheme, is read off a
  full map. It never stands in for one.

A map that leaves an atom out, pairs heavy atoms only, or pairs an atom
with one of another element, is not a result: Meno says it is incomplete
and writes nothing from it. A product with other elements than the
reactants - as many atoms or not - is refused before it is mapped, the
elements it has more or fewer of named.

## How it is done

`src/lib/chem/reactionMap.ts` is Meno's side; `src/lib/chem/accelMapper.ts`
is ACCeL's mapper, ported, with departures of Meno's own (*Where
Meno departs from ACCeL*). Both are pure (no DOM, Tauri or network).

`mapReaction({ reactants, products })` takes each side as one or more
structures (`Molecule`: atoms with 3D coordinates, hydrogens as atoms,
bonds with their CTfile types) and gives:

- `reactant`, `product` - each side as one structure, as mapped. Several
  structures on a side are set side by side as ACCeL's
  `Modeler.incorporate` sets them (each next one past the last's far
  corner, 2 Å apart on each axis) and numbered on from one another, the
  first first. That combined numbering is the reactants' numbering.
- `maps` - every map, in ACCeL's order, best first: for each product atom,
  the reactant atom it is (from 0), -1 where none.
- `complete` - for each map, whether it pairs every atom of both sides one
  to one, each with one of its own element.
- `productsInReactantNumbering` - for each map, the product with its atoms
  where the reactant's atoms they map to stand in the numbering, its own
  coordinates and bonds. Empty unless every map is complete, as ACCeL's
  `get_mapped` gives nothing then.
- `changes` - the first map's bonds made, broken and changed in order,
  in the reactants' numbering, with their CTfile types before and after.
  A bond of an aromatic ring on both sides (identity's `aromaticForm`) has
  not changed in order, whichever Kekulé structure each side is drawn in:
  a map that turns a symmetric ring over pairs one side's single bonds
  with the other's double bonds, and the ring is the same. The same holds
  for every map's bond changes (`bondChanges`): the drawn arrow's reacting
  centres and the *Atom map* step's *Bond changes* among them. A bond given
  as aromatic (type 4) on one side and in a Kekulé structure on the other
  has not changed either. The rule is identity's: a ring is aromatic where
  its bonds alternate around it, so a bond-shift isomerisation -
  cyclooctatetraene's ring bonds shifting, cyclobutadiene's automerisation
  - reads as no bond change, as bond-shift isomers are one structure to
  identity (docs/WORKFLOWS-FOUNDATION.md, *Remove duplicates, and what judges
  them*).

`withMapNumbers` gives the structures as they came in, each atom's
atom-atom mapping number (`map`, which Meno already reads and writes in
molfiles and RXN files) set from a full map: a reactant atom its place in
the reactants' numbering plus one, a product atom that of the reactant atom
it maps to, hydrogens too. `heavyAtomPairs` reads the heavy-atom pairs off
a full map, for a drawing.

What it will not do:

- **Map a flat drawing.** If every atom of both sides lies at z = 0 and
  some atom is short of the hydrogens its valence asks, the structures are
  a 2D drawing with its hydrogens implicit, and `mapReaction` refuses them.
  (Small molecules that happen to lie in the plane with all their atoms -
  water, a lone ion - are mapped.) A drawn
  scheme is mapped through its 3D structures - Meno's own 3D generation -
  never as drawn, with its hydrogens implicit.
- **Guess bonds.** The bonds come with the structures. ACCeL reads a
  molfile's bond types 1 to 4 as single, double, triple and aromatic, and
  any other type as a bond of no stated order; Meno hands them over the
  same way, with one thing more that ACCeL's own flow does: an aromatic
  ring's bonds are handed over as aromatic, whichever Kekulé structure the
  ring was drawn in. ACCeL perceives its rings before it maps
  (`Box.calc_bonds` calls `Modeler.aromatize`), from the geometry; Meno
  perceives them from the bonds (identity's `aromaticForm`), as its
  identity and symmetry do. The map is built over the bonds whatever their
  type, and the types are read only in a few of the checks and scores
  (`_correct_maps`, the pericyclic and face terms of `_order_maps`), so a
  ring drawn in either Kekulé structure maps the same. The two readings
  differ in both directions. ACCeL takes a ring of bonds between single
  and double length with 4n + 2 electrons, so pyrrole, furan and thiophene
  are aromatic to it and cyclooctatetraene and cyclobutadiene are not.
  Meno takes a ring whose bonds alternate, so for these four it is the
  other way round. A charged
  ring drawn with its charge on one atom (tropylium as three C=C and a C+,
  the cyclopentadienide anion as two C=C and a C-) has no ring of
  alternating bonds, and is handed over as drawn. On the corpus below and
  on these rings mapped (cyclooctatetraene's ring closure to
  bicyclo[4.2.0]octatriene, a dimethylpyrrole methylated at N, furan and
  cyclobutadiene onto themselves), the first map is the same either way;
  cyclooctatetraene's later maps come in another order. On the corpus of
  134 runs it was checked on (67 reactions, two embeddings each), handing
  the mapper aromatic bonds changed no map: it is there to match ACCeL's
  own flow, for the checks and scores that read bond types.

Mapping runs in a worker when the interface asks for it (*On a drawn
scheme*). How long it takes, and why like molecules standing apart once
made it long, is in *Speed* below.

## The port

`accelMapper.ts` is ported from ACCeL (kfchem/accel, MIT, © 2021 Keisuke
Fukaya) with its author's permission: `accel/base/modeler.py` on master -
the same file as the accel 0.3.0 release - `Modeler.get_maps` and
`get_mapped` and what they call (`_get_maps`, `_correct_maps`,
`_order_maps`, `_kabsch`; `Modeler.incorporate`, `merge`, `get_splitted`),
with the parts of `accel/base/atoms.py` they rest on. Its MIT notice is in
the file's header and in `src-tauri/resources/licenses/ACCeL-MIT.txt`.

It is literal: function by function, branch by branch, every condition,
threshold, sign and order kept - the staged initial-pair criteria, the
proper-bonding check with its 1,2-migration case, the H-count preference,
the combination of four to eight single-pair chains, the extension over
every atom with its geometric choices, every recursion entry and exit,
`_correct_maps` and `_order_maps` with all their scores. Each function and
block names the line range of `modeler.py` it comes from. Nothing has been
simplified.

### Python's orders, kept

Where the original's result depends on how Python iterates, the port does
the same:

- lists and dicts in insertion order; a dict key set again keeps its place
  and takes the new value (JavaScript's `Map` does the same);
- `sorted` stable, comparing with `<` only, tuples element by element;
- the depth-first stack of the initial chains, and the extension's deque
  (`popleft`, `appendleft`, `extendleft` putting each pair in front in
  turn, so in reverse);
- `list(set(a) & set(b))` of small integers (the known-neighbour indices
  whose order decides a tie in the torsion choice): CPython iterates the
  table it built, so `pyIntSetAnd` builds the same table - linear probes
  of nine, then perturbed probing, resizing as `setobject.c` does - and
  reads it in slot order;
- `round(x, 1)`: the nearest tenth to the exact binary value, an exact half
  to the even tenth;
- `itertools.combinations` in its order; Python's `max` keeping the first
  of equals; `for ... else`.

numpy's arithmetic is followed where its rounding could tip a comparison:
a 3-vector's sum and dot product left to right, `np.linalg.norm` as the
square root of that, a mean down a column row after row, a whole array's
sum pairwise as numpy sums it, `np.cross` by its formula, a determinant by
LU with partial pivoting. Measured against numpy on random inputs, the
torsion, chirality and E/Z decisions agree in every case.

### Where ACCeL's own order is not fixed

Two sets in `_correct_maps` hold atoms - the bonds a map leaves unmatched,
and the swaps found from them - and Python iterates a set of objects in the
order of their memory addresses. The port takes one fixed
order there: the unmatched bonds as they are met, each atom's own first;
the swaps sorted by their atoms' numbers.

Over the corpus below, three reactions in both embeddings of each (two
Diels-Alder reactions, cyclopentadiene with maleic anhydride and furan with
acrylonitrile; a ring-closing metathesis) depend on that order; Meno's
result is one the original gives for them.

### Numbers

`_kabsch` takes numpy's SVD; Meno's own 3x3 SVD (one-sided Jacobi) agrees
with it to a few units in the last place for most maps (about 1e-11
relative at worst, where the RMSD is near zero), not bit for bit. Two maps whose total RMSDs
differ by less than that - hydrogens of a methyl, or a symmetric molecule's
equivalent atoms - may come in the other order. The rounded scores
(`bonding_local_rmsd`, `local_rmsd`) and every other score agree exactly.

### Where Meno departs from ACCeL

Meno departs from the original in eleven places. The port keeps them as
ACCeL has them (`ACCEL_EXACT`, which the checks below run); Meno maps with
the departures (`MENO_DEPARTURES`), each marked `[Meno departure: ...]`
where it is in `accelMapper.ts` and tested beside what ACCeL does with the
same input (`accelMapper.departures.test.ts`; the last two, under *Like
molecules standing apart*, in `accelMapper.spectators.test.ts`). `mapReaction({ ..., accelExact: true })`
maps as ACCeL does.

- **The first of a group, with nothing to measure it from**
  (`firstOfGroupByGeometry`). When three or more like atoms hang on an atom
  with no torsion to place the first of them by - no paired neighbour, or
  none with a paired neighbour of its own, as for the methyl of an SN2 at a
  methyl - ACCeL pairs the first by atom order with the first, the rest
  following by chirality. Meno pairs the first with the one nearest it
  once the two structures are laid over one another: by the best rotation
  over the pairs
  so far within the central atoms' own molecules, where at least three of
  them span a plane, else by setting the two central atoms on one another.
  Where there is a torsion to go by, nothing changes. With nothing but the
  central atoms to go by, "nearest" means something only where both sides
  stand in one frame (an IRC's two ends, structures laid over one another);
  structures made apart give it nothing to go by.
- **A torsion of exactly 180°** (`clampTorsionCosine`). `_get_most_dihedral`
  takes `arccos` of a torsion's cosine, which rounding can push past -1;
  Meno keeps the cosine within [-1, 1], so that an atom exactly anti is
  taken as anti (an exactly staggered ethane, rigidly moved, keeps its
  methyls as they were). Real structures
  are seldom exactly anti; hand-built and symmetrised ones are.
- **A pair of faces with no face flag** (`skipUnflaggedFacePair`). Where two
  faces read the same forwards and backwards and their flag is `None`,
  Meno leaves that pair out of the pericyclic score, so that such a
  reaction is mapped: an oxa-6π electrocyclisation (a dienal closing to a
  2H-pyran), for one.

- **A group turned, read by its sign** (`signedTorsion`). Three or more
  like atoms on an atom (a methyl's hydrogens) are placed by a torsion
  about the bond to a paired neighbour: `_get_most_dihedral` takes, on each
  side, the atom whose torsion is furthest from 0 and pairs the two. Meno
  keeps ACCeL's choice on the first side and pairs it with the atom on the
  other side whose torsion, sign and all, is nearest its own, so that a
  methyl turned a few degrees (-124 on one side, +125 on the other) does
  not come out turned 120 degrees; the rest of the group follow as in
  ACCeL.

- **Fewest bonds made or broken** (`fewestBondChanges`). `_order_maps`
  ranks the maps by fourteen scores in turn. Among maps with the same first
  score (metathesis), Meno puts first those that make and break the fewest
  bonds, hydrogens' included, and only then goes on to ACCeL's second
  score and the rest. For chloroacetaldehyde going in one step to acetyl
  chloride, the map that makes and breaks the fewest bonds then comes
  first. A single step makes and breaks as few bonds as it can, so Meno
  counts that first; between maps that change as many bonds, ACCeL's order
  stands. Like ACCeL's own scores, it orders only the maps the search
  builds.

- **The hydrogen in line goes** (`transferAlignedH`). Where a map moves a
  hydrogen from one atom (the donor, D) to another (the acceptor, A) and
  the donor holds other hydrogens like it, Meno has the one in line with A
  go: in hydrogen abstraction from methane by a chlorine atom lying in line
  with one C-H, that hydrogen goes to the chlorine. A hydrogen is passed along
  the line D-H...A, so Meno, after ACCeL's ordering, has the one already
  nearest that line go, and puts it in the place on A in line with D where
  A holds hydrogens of its own. "Nearest the line" is the turn, about the
  bond to the atom's one other heavy neighbour, between the hydrogen and the
  partner (D or A), where there is one such neighbour (a methyl); otherwise
  the angle at the hydrogen, atom-H...partner, short of 180°. Meno takes
  another hydrogen over ACCeL's only when it is nearer by more than 60°
  (`TRANSFER_MARGIN`): a methyl's hydrogens stand 120° apart about its
  axis, so nearer by more than half that is not the same hydrogen reached
  by turning the other way. Nearer by less, the geometry cannot tell them
  apart, and ACCeL's choice stands. Only which of an atom's like hydrogens
  is which changes; each map keeps its bond changes.
- **Hydrogens held in a frame keep their places** (`localLeastTurn`). Like
  hydrogens that stay on one atom are placed by ACCeL by chirality or a
  torsion. Where the atom has two or more heavy neighbours, Meno, after
  `transferAlignedH`, lays the atom and those neighbours on one side over
  the same atoms on the other and gives each hydrogen the one nearest it:
  such a group cannot turn freely, so its hydrogens keep their places about
  their atom through a step. In an SN2 at a CH2, the centre inverts as an
  umbrella folding over, and its two hydrogens keep their places about it.
  A methyl, or an atom with no heavy neighbour, has no frame to
  lay over and is left as ACCeL placed it, as is a group a hydrogen comes
  to or goes from. So is an atom with more neighbours on one side than on
  the other, hydrogens counted: it goes from one shape to another - a
  double bond added to, as at a Diels-Alder's =CH2 ends, or a cation's or
  a carbene's CH2 bonded to - and which of its hydrogens is which follows
  the faces the reaction meets, which ACCeL's face and syn-or-anti scores
  weigh. Laid over its
  frame, it was turned against them: a Diels-Alder's two outside
  hydrogens (trans to the diene's inner carbons) came out on opposite
  faces of the new ring. An SN2 centre keeps its number of neighbours,
  and is laid over its frame as before. Checked on a
  corpus of 134 runs (67 reactions, two embeddings each): 18 first maps
  changed when this was put right, in their hydrogens only, their bond
  changes the same; 16 of them are now ACCeL's own first map.

  With either of these two, maps the search built apart can become the
  same once their hydrogens are placed; each is then kept once, the first
  in ACCeL's order, so there can be fewer maps than the search built. (The
  Diels-Alder in the tests keeps its 64, which differ only in the ring
  CH2s' hydrogens: all four of its CH2s change order.)

- **The same rounding elsewhere** (`clampEzCosine`, `clampFaceCosine`).
  Meno keeps the cosines of `_det_ez` and of `_order_maps`' face tests
  within [-1, 1] too, so that an exactly anti torsion reads as E, and as
  over 90°. A cosine that is not a number to
  begin with (a zero vector's) stays one, in both.

### Like molecules standing apart

ACCeL's search pairs every water of a solvent with every other, and tries
the reaction's pieces and the waters in every order: an SN2 beside n waters
gives 2, 2, 8, 96 and 768 maps for n = 0 to 4 (ACCeL 0.3.0 itself, and the
port, alike: n!·2ⁿ pairings of the waters), calling its search 177 492
times for n = 4. Its own placement of isolated molecules by RMSD
(modeler.py 1161-1228) places them once every other piece is placed.

Meno departs here, on the maintainer's ruling (2026-10-17):

- **`spectatorsByRmsd`.** Like molecules standing apart - four or more of
  one kind (the same graph) on each side, as many on each, bonded to
  nothing else: the count ACCeL's own placement asks for - are held out of
  the initial pairs until everything else is placed. Then ACCeL's own
  placement places them, one kind after another: the placement ACCeL
  reaches once the rest is placed, reached directly.
- **`spectatorsRefined`.** That placement is greedy, one molecule at a time.
  Each map's like molecules are then given to one another again, whole,
  for the least total RMSD - the key ACCeL's ordering decides them by
  where it has tried them all. Where there are few enough ways (50 000:
  six waters) every permutation is tried, each molecule turned every way
  it can be turned as a rigid body (not a mirror image of a methyl); then,
  for all, a Kabsch fit and an optimal assignment (the Hungarian method)
  alternate while the total falls. Nothing that is not lower is taken.

Wherever the port without these departures finishes (the corpus, an SN2
beside up to five waters, Diels-Alder, Claisen, tautomer and SN2 reactions
beside four or five waters, methanols or acetonitriles):

- the set of distinct maps of the rest - every map with the like
  molecules' atoms left out - is unchanged: only permutations of the like
  molecules are gone from *Other map*;
- the first map pairs the rest the same way, and ranks the same on all of
  ACCeL's keys but the last;
- its total RMSD is the same in 22 of the 32 runs that have like
  molecules, and lower in 10.

Where the port cannot finish (six waters and more), the refined map's
total RMSD is never above that of the placement it starts from.

## Speed

The port runs the original's search as it is; what it saves is work that
cannot change a map (checked against the port without it on the whole
corpus, exactly and with the departures, every map in its order):

- an atom's number, and its bonded atoms by kind, kept rather than looked
  up in its parent's list and bond matrix again and again;
- lists that are only asked `in` or `.index()` kept as maps;
- a recursive _get_maps call answered from an earlier one of the same set
  of known pairs, in another order: its maps, the known pairs stripped, are
  the same - unless a choice on the way was a tie the pairs' order (or
  rounding with it) could tip: a torsion as large as another's, two RMSDs
  within 1e-9 of one another, Meno's geometric fit near its threshold. Such
  a call is made afresh.

| | port, as first written | now |
|---|---|---|
| SN2 beside four waters | 10.5 s | 0.6 s (exactly) · 2 ms (like molecules placed) |
| the corpus (225 inputs), exactly | 23 s | 2.9 s |
| SN2 beside 6 / 10 / 20 waters | - | 0.4 s / 35 ms / 0.1 s |

(One machine, the minimum of three runs, while other work shared it.)

## How the port was checked

Against ACCeL itself, on the same inputs, stage by stage - in a scratch
environment, nothing of it committed:

- **The oracle.** accel 0.3.0 and numpy from PyPI in a scratch uv
  environment, run unchanged. A harness records, as each call of
  `_get_maps` returns, its locals by name (the initial pairs, the initial,
  canonical, H-matched, extended, extracted and recursive chains, and what
  it returns), then the output of `_correct_maps`, every map's scores in
  `_order_maps` and their order, and the public `get_maps` and
  `get_mapped`. The port is run with the same trace hook (`MapperTrace`)
  and compared atom by atom, hydrogens included, and map by map, in order.
- **Functions alone.** The nested functions (`_det_ez`, `_det_chirality`,
  `_get_most_dihedral`, `_get_large`, `_isproper_bonding`, and `_kabsch`)
  were taken out of `modeler.py` verbatim and run on thousands of random
  and degenerate inputs beside the port's: all agree (`_kabsch` to 1e-12).
  So do the set order, `round` and `combinations`.
- **The corpus.** 3D reactant and product structures with every hydrogen,
  embedded with the RDKit Meno's RDKit plugin had installed: the
  ConfoTS-showcase examples (simple, flexible and intermolecular
  Diels-Alder reactions, a sigmatropic rearrangement, Lewis-acid catalysis,
  a dipolar cycloaddition, an electrocyclic reaction and an SN2 model, and
  the showcase's own 3D Diels-Alder structures), rearrangements (Claisen,
  Cope, pinacol, 1,2-shifts, [1,5]-H shift), cycloadditions,
  substitutions, eliminations, additions, metatheses, tautomers, symmetric
  and identity cases, aromatic bonds kept as type 4, reactions beside four
  or six waters, unbalanced ones, known pairs, ordering options, and one
  past 256 atoms - 147 reactions, two embeddings of most. Statement
  coverage of ACCeL's mapper over the corpus was measured and the corpus
  widened toward what it missed: 849 of its 894 statements run (the
  reactions beside four waters left out of that count, too slow to trace
  line by line).
- **Results.** Every stage agrees on all 147 reactions - each `_get_maps`
  call (177 492 of them for an SN2 beside four waters), `_correct_maps`,
  every map's fourteen scores, the order, and `get_maps` and `get_mapped` -
  but for the cases above: where the original's order is not fixed, Meno's
  result is one it gives; and in two reactions (a cyclopropanation
  and a butadiene ring closure) maps whose total RMSDs differ only in their
  last digits come in the other order. The first map agrees on every
  reaction.

The unit tests (`accelMapper.test.ts`, `reactionMap.test.ts`) hold small
hand-made reactions (`reactionMap.fixtures.ts`: ethane moved rigidly, an
SN2 at a methyl, an enolisation, a Diels-Alder reaction) with the maps
ACCeL gives for them, and the Python behaviours above.

## On a drawn scheme

A reaction drawn on the page is mapped from its arrow's right-click menu,
*Atom map* (`ui/features/Workspace/chem/atomMap.ts`, `useAtomMaps.ts`; which
structures stand at an arrow's two sides, `lib/chem/arrowSides.ts`):

- **Which structures.** The reactants are the structure nearest the arrow's
  tail and those standing on from it, each within four bonds of the last (room
  for a "+"); the products, likewise from its point. The nearest stands within
  five bonds of that end or, in the arrow's own line, within eight: a row put
  down by hand and not lined up yet is one scheme, numbered to its end. Reagents written over or
  under the arrow are not of the reaction. The menu offers the map only where
  something stands on either side. Two joined by a "+" midway between them may
  stand farther apart, up to eight bonds each from it, in the arrow's row or
  one above and one below its line: A gives B and C by two aslant arrows, and
  B + C, the "+" at the tail of a third, give D. Each of the first two arrows
  has what it points at alone; that B stands level with the arrow drawn aslant to C
  makes it no reagent of that one. With no "+", as near the tail the one as the
  other, the nearer is taken and Meno names the other.
  The "+" may stand up to a bond off the middle, and the third arrow's tail
  between the two; where the "+" is farther off, it joins nothing, and what the
  arrow leaves out for it is named.
  Beside a row written as a sum, A + B, a structure above or below it with only
  space between is another row's: left out, and named; a "+" takes it in. Where
  the row is no sum, one starting material under the other is taken as it was.
- **Beside a catalytic cycle.** What stands on a cycle's circle
  (`lib/chem/cycle` `onCycle`) is the cycle's: no reactant, product or reagent
  of an arrow beside it, however near, and not said to be left out. An arrow
  that leads to one of its compounds, or from one - in that arrow's line, and
  the nearest its end - has that one alone.
- **A row that begins with an arrow.** A level arrow to the right with
  nothing before it in its row, no compound and no arrow, starts from the last
  compound of the row above (`fromAbove`): where that row ends in one compound
  that no arrow starts from, past where this row begins, and stands no farther
  above than it is long. Else the arrow has no starting material, as drawn.
- **Beside the page's other arrows** (`reactionOf`). An arrow is never read
  as if it stood alone:
  - A structure beyond another arrow is not this one's: in A -> B -> C drawn
    close, the first arrow has A and B, however near C stands. B is the
    first arrow's product and the second's reactant.
  - Between an arrow's point and the next arrow's tail, the structure
    nearest the point goes on: the one's product and the other's reactant.
    Where a small structure is written before the product - the next step's
    carbon monoxide or methanol - the one that holds far more of what went in
    goes on. Of the rest the heavy atoms drawn say whose it is
    (`lib/chem/betweenSteps.ts`):
    - In A + B -> C + W -> D, W is the first arrow's product: what went in is
      C and W, atom for atom, and D needs none of W. So are the salt of an
      exchanged halide, what a reagent over the arrow became (a phosphine's
      oxide, a carbodiimide's urea), and a water the next step has no use for.
    - In A -> B + R -> C, R is the second arrow's reactant: C has atoms of it
      that A had not left over; or it has no atom of what A had left over; or
      it is a base, a hydride, an organometallic or a metal, which a step uses
      up.
    - Where both could be - the water between an esterification and a
      hydrolysis, the hydrogen chloride of an amide's making before a Boc
      group is taken off - or the first step's atoms are not all drawn, the
      second arrow has it. The first says so, by its formula, once its map is
      made; a later arrow does not say it again.
    - There a "+" decides: drawn under C with one between them - beside it, in
      a scheme that runs up or down the page - it is the first's. Where the
      atoms do say whose it is, a "+" changes nothing.
    - What is said names a drawing that does what it says: where to put the
      structure, and to close the gap where that leaves an arrow's end
      reaching nothing. Where the first step made it in place of what is read
      as its product, that one goes over the next arrow; where no drawing
      gives it to the first, none is named.
  - Where a scheme turns a corner - the next arrow more than 45 degrees off
    the one before - the second starts beside the first's row, not at its
    end, and what stands at the one's point and the other's tail is between
    them as in a row. There one over the other for the first arrow is one
    before the other for the second, so standing over or under the product
    says nothing: with no "+" the atoms say whose it is, and in doubt the
    second arrow has it. Joined by a "+" on the side away from the second
    arrow, it is the first's. What goes on from the one to the other is
    both's, a salt drawn as two ions with both of them.
  - One arrow's two products with a "+" between them, one over the other, and
    the next arrow starting between the two, at the "+": it starts from both.
    Level with one of them, it starts from that one.
  - Two products drawn one over the other, one of them going on: the arrow
    has both where it stands midway between them. Level with the one that
    goes no farther, it has that one and says so of the other.
  - A reagent written over or under another arrow is on neither side of
    this one, however near it stands and however little the arrows of a row
    lie off level. It is not joined to a structure close beside it, as a
    salt's ions are: those are told by their charges, which add up to
    nothing, the nearest first unless that leaves ions over (an ammonium
    chloride beside sodium hydroxide). A salt written over the arrow as its
    ions is the reagent whole, the ion that stands past the arrow's end too:
    it is on no arrow's side. An ion over an arrow goes first with another
    over the same arrow, and one in a row with another in that row; an ion
    that is an arrow's own starting material or product is never the
    counter-ion of one over another row's arrow. A line with no head has no
    reagents and takes nothing.
  - Arrows between the same structures - the reaction under other
    conditions, one crossed out - are not two rows: each has them all. An
    arrow and its reverse, an equilibrium drawn as two arrows, have the same
    two sides.
  - Two arrows into one structure, one along the row and one from above or
    below, have the same products: what the one along the row made, by the
    next step's atoms where a step goes on from there. But the arrow from
    above may make what that step takes in: in A -> B + C -> D, with an
    arrow down to C, it is C's own. So what an arrow points at is asked
    first, and it has the row's product only where its own atoms fit that at
    least as well; where they do not tell the two apart, Meno names the
    row's product as one it could have made. Where no step goes on from
    there, one of several products may stand too far to the side of an
    arrow: it is left out of that one's, and named.
  - Two arrows out of one structure both have what a "+" joins to it. With
    no "+", one going on along the row and one turned off it: the arrow
    along the row has the structure the step before made and what stands
    beside it, while the turned one has the structure alone, unless the
    atoms say that it uses the other, and Meno names what it leaves out.
    With no step before them the drawing does not say what stands together:
    each arrow has the structure nearest it, and Meno names the rest.
  - Each row of a scheme is its own: a structure two arrows could take is
    the one's whose line - on from its tail or its point - it stands nearer
    by more than a bond. A "+" says more than nearness: it joins a structure
    to the one beside it whatever row it stands in.
  - As near the one as the other, with no "+", the drawing does not say
    whose it is: neither arrow takes it, and Meno says so - once a map is
    made, by its formula, with what tells it (a "+" drawn beside it); on a
    set's count line; and where a conversation reads the arrow. It is never
    guessed. What was left out is kept with the map (`left`), and what was
    taken in that the step before may have made (`doubted`): once the arrow
    takes the one in, or no longer has the other, its menu offers *Atom map*
    again. Both are kept in a file and a copy, a copy's being the copied
    structures.
  - One arrow alone on a page takes what it took before these rules. A map
    made before them is kept as it was made, whatever structures it holds,
    until one of them is changed: *Atom map* is offered again then.
  - Not settled by the drawing:
    - A by-product or a reagent of a step whose other atoms are in words is
      said each time that step's map is made, though a chemist knows it: the
      phosphine oxide of a phosphine in words, the trifluoroacetic acid of the
      step after. Only "the first step makes it" can be drawn (under the
      product, with a "+"); there is no mark for "the next step uses it", but
      over the next arrow it is that arrow's reagent, and nothing is said.
    - What the next step takes in, written before the product, of atoms the
      first step had too and not much smaller than the product (ethanol before
      acetic acid), is read as the product. The product is then the one named,
      with how to draw the two the other way.
    - Of two products one over the other and four bonds or more apart, the
      arrow has the nearer.
    - With one arrow alone on the page, an ion of a salt written over it that
      stands past the arrow's end is read onto that side.
    - Where the next arrow starts midway between the product and what stands
      beside it, with no "+", the step before says of the second that it
      could be its own. It is the next step's where that takes it: no "+" is
      wanted then.
    - With no "+", a water the next step takes in, beside a product that two
      arrows come into, may be read as made by both; and of two rows four to
      six bonds apart, an arrow may take a structure of the other row that
      stands in its line. Neither is said.
    - A structure beside a product that no arrow goes on from is read as made
      with it: nothing drawn says that a step to come would take it in.
    - Where arrows from above and below come into a product and what stands
      beside it, pointing midway or at the second, an arrow may have one of
      the two alone (220 of 44,604 arrows of such pages); and in B + C -> D
      with a "+", no step before it and an arrow from above to C, the step
      along the row may lose B (14 of 384 pages). Neither is said.
    - An ion of a salt that stands more than a bond off the next arrow's
      line, drawn uneven by hand, may be left out of the step before without
      a word (1 of 36,972 arrows drawn up to 0.3 bond uneven).
  - Known limitation: opening one arrow's menu reads the arrows beside it
    too, and theirs. 100 one-line reactions on a page take about 0.08 s, 60
    arrows drawn over one another 0.16 s, and 160 arrows with 640 structures
    drawn over one another 2.6 s, where that arrow alone would take 0.015 s.
  - What a set says of each structure's role (WORKFLOWS.md) and what a
    conversation reads of an arrow (CONVERSATIONS.md) are this same reading
    (`chem/arrowSides.test.ts`). A reaction file is written of a drawing
    with one arrow alone, and holds all that is drawn on either side of it,
    however far (FILE-IO.md).
- **Which arrows.** Only an arrow that means a reaction
  (`lib/chem/reactionScheme` `reactionMeant`): a plain, dashed or bent
  arrow, or an equilibrium, read as drawn with the tail side the reactants.
  A crossed-out arrow says the reaction does not happen; a retrosynthetic
  one has its target at the tail and its precursors at the point, the sides
  the other way round; a line with no head does not say which way the
  reaction goes; a two-headed arrow that is no equilibrium joins resonance
  forms of one species; a dipole arrow shows a direction by one molecule.
  For those five the menu has no *Atom map*, none is
  made by any other route (the reason is said), and an RXN file is not
  written of them either - the same rule, said in the words of exporting
  (`reactionMeant`, chem/reactionFile `notOneReaction`). A map made
  before the arrow came to mean none - its kind changed after mapping - is
  kept, shown as *Not a reaction now* with *Remove map*, and shows nothing on
  the drawing until the arrow means a reaction again.
- **An arrow with several heads** (docs/EDITOR-2D.md, *Several heads*) is a
  reaction to each head, and an arrow holds one map: its menu has no *Atom
  map*. A map made before the second head was put on is kept, shown as *No
  map with several heads* with *Remove map*, and is there again with one
  head. Each reaction is mapped with its structures selected (*Between
  structures on the page*). A step before or after it is read beside an
  arrow to each of its heads: the step that goes on from one head starts
  from what stands there, and takes nothing from another.
- **In 3D, every hydrogen an atom.** Each structure is taken as a molecule
  in 3D made from it, where one is still its drawing's (the conformer
  shown); else one conformer is made, as *3D structure* makes it. A lone
  ion is an atom alone. The drawn structures are never mapped as drawn.
- **Off the drawing's thread.** The mapping runs in a worker of its own; a
  status at the canvas's foot says what is being done and for how long, and
  *Stop* ends it. ACCeL's search is used as it is, solvent and all - no
  pieces are picked out by hand, and nothing is set to make it faster.
- **Kept on the arrow** (`ArrowAtomMap`): both sides in 3D as mapped, which
  drawn atom each 3D atom is, and the complete maps best first (up to
  100). Of maps that pair the heavy atoms alike, and so show the same
  numbers, only the first is kept, its hydrogens as ACCeL ranked them.
  Also kept: the map in use (the best, unless *Other map* stepped on), and
  whether it is shown. What it shows is put on the drawing and on its
  structures' molecules in 3D in the same undo step:
  - each heavy atom's map number, the reactants' numbered one after
    another, a product atom given its reactant atom's - shown at once
    beside each drawn atom of the map's structures, as their *Atom map*
    numbers (docs/WORKSPACE.md, *Atom numbers*: one kind to a group). An
    arrow whose structures another map holds too is numbered with it, as
    one scheme (*Along a scheme*, below);
  - each bond the map makes or breaks marked as a reacting centre (CTfile
    code 4), and each whose order it changes (8);
  - on each structure's molecule in 3D still its drawing's, **every atom's
    number, hydrogens too**: the reactants' heavy atoms as the drawing
    numbers them, then their hydrogens; each product atom its reactant
    atom's. They are shown as the molecule's atom-map numbers
    (docs/WORKSPACE.md, *Atom numbers*), turned on where the map is the
    first to number the molecule; a molecule whose numbers were hidden by
    hand keeps them hidden. (Whether they show at once is decided in one
    place, `numbersOnceMapped` in document.ts.)
  Hydrogens are in the map, not numbered on the drawing. The drawing and
  the molecules in 3D are written by one function from the maps that
  number them - an arrow's and those between structures alike - so an atom
  never shows one number beside its drawn atom and another on its ball.
- **Conformers, and 3D made later.** Each frame of a mapped structure's
  molecule in 3D is numbered onto the geometry the map was made on, as for
  a map between structures (below, *Conformers*): alike atoms that changed
  places swap numbers, and a frame not resolved shows none. A molecule in
  3D made after the map - *3D structure* on a mapped structure, or made
  again - or reshaped is numbered in the step that makes it.
- **Show / Hide atom map** puts the numbers and centres on the drawing and
  the numbers on its molecules in 3D, or takes them off both; the map is
  kept either way. In a scheme it acts on every map of the scheme, in one
  step (*Along a scheme*).
- **Other map** takes the next of the maps kept, round again after the
  last; the best stays first. The menu stays open on it and says which of
  how many is in use ("2 of 4"). Each pairs the heavy atoms its own way,
  so each shows other numbers; maps that differ only in where the
  hydrogens go, which the drawing does not show, are not stepped through.
  `mapReaction` gives all of them, as ACCeL does.
- **Renumber atoms** numbers each reactant as IUPAC numbers the parent of
  its name (*IUPAC numbering*, below), the reactants one after another in
  the drawing's order, then each heavy atom's hydrogens in its turn; the
  products' atoms take their partners' numbers, on the drawing, on the
  molecules in 3D and in the export alike. One undo step. Without it, the
  heavy atoms are numbered as the map holds them and the hydrogens after
  them. Only a complete map is renumbered: a partial one's menu says it
  needs every atom mapped. Once renumbered, a line under the item says
  how: *IUPAC numbering* where a rule decided every number; *IUPAC
  numbering, except 7, 8 and 12 (Meno's own order)* where some were not -
  the atoms by the numbers they show - or *except 14 atoms* past six. A
  map renumbered before this version says nothing. (`renumbering` in
  chem/atomMap is the one place the order is chosen; the maintainer,
  2026-11-06: IUPAC's numbering instead of the drawing's order. Undo gives
  the old numbers back.) In a scheme, *Renumber atoms* on any of its maps
  renumbers the whole scheme (*Along a scheme*).
- **Export reaction in 3D...** writes an SD file of two records: the
  reactants in 3D, and the products with every atom - hydrogens too - in the
  reactants' numbering, the atoms in the order of their numbers, lowest
  first, as a nudged elastic band, QST2 or an IRC's ends need. (Two XYZ
  files may follow, written by a plugin, as Meno writes no XYZ of its own.)
  A step of a scheme has gaps in its numbers; the file still has one atom
  to a line. Of a metal whose ligands are not stated (LnPd, or a metal with
  an L on it) the map holds the metal alone, and so does the file: nothing
  bonded to it is in either record, a phenyl or a bromide drawn out
  included, and the menu says so under the map's rows, on an arrow, on a
  cycle's and between structures alike: "Only LnPd is mapped, not what is
  bonded to it".
- **An RXN file** (Export, copy) carries the map's numbers and centres
  whether or not they are shown - in a scheme, the scheme's numbers.
- **Partial** (the maintainer, 2026-10-30). Where not every atom finds its
  counterpart, the arrow keeps the partial maps, best first: the atoms they
  pair are numbered, the rest left without a number and named in the menu
  ("Not mapped: O, 2 H of the reactants"). As it is made, a notice names the
  drawn atoms without one ("The map is partial: C, O of the reactants have no
  counterpart on the other side."; `partialSaid`), and says nothing where every
  atom drawn has its own: an alcohol made a ketone leaves out two hydrogens
  that the drawing does not show, which the menu alone names. No bond's change is marked:
  which bonds change is the whole map's to say. What needs every atom paired
  is not offered for a partial map, and says why: *Export reaction in 3D*,
  the RXN file's numbers, a workflow's *Mapped*.
  - Each reactant atom paired shows the number it has among all the
    reactants' atoms, paired or not: the numbers have gaps where the
    unpaired atoms stand, and no atom ever shows another's number.
  - A partial map may set an atom against one of another element (an
    iodine against a carbon). That is no pair: both atoms are left without
    a number and named as not mapped (`chem/atomMap`, `pairedOf`).
- **Changed since: it fails closed.** An edit to the drawing of a mapped
  reaction (an atom, a bond, a charge) takes the map's numbers and reacting
  centres off it, and the numbers off its molecules in 3D, in the same
  step: numbers that no longer match the structure are never shown as if
  they did. The map is kept, and undo of the edit shows it again. The menu
  offers *Atom map* again. So does an arrow that comes to mean no reaction
  (above): its map shows nothing on either until it means one again.
- **A structure in two maps** (the middle of A -> B -> C, each arrow
  mapped) keeps the numbers the scheme first gives it, on the drawing and
  in 3D alike, whichever map was made or shown last (*Along a scheme*).
- **A workspace saved before** an arrow's map numbered its molecules in 3D
  opens with them numbered: what each map shows is written again as the
  workspace is opened, as it is after every edit, from the map the arrow
  keeps. No field of the file is new, and none means anything new. A
  workspace saved before schemes were numbered along their maps opens with
  one numbering along each: the structures after the first step may show
  other numbers than they did.

## Between structures on the page

Any two or more structures on the page can be mapped, with no arrow
between them (`ui/features/Workspace/chem/structureMaps.ts`; the
maintainer, 2026-10-30): selected, the right-click menu of one of them
offers *Atom map*.

- **Before and After.** The structure right-clicked is Before. Each other
  structure selected is an After, mapped onto Before on its own, as a
  workflow's *Atom map* step maps "each its own". A structure is a drawn
  one, or a molecule in 3D still its drawing's. A side of several molecules
  is one structure of several parts (docs/EDITOR-2D.md, *One structure of
  several parts*): made one first, it is one side, its parts set side by
  side in 3D.
- **A drawn reaction selected whole is mapped as its reaction.** Where the
  structure right-clicked is a reactant or a product of an arrow that means
  a reaction, and every structure of that arrow's two sides is selected,
  *Atom map* maps that reaction as the arrow's own menu does (*On a drawn
  scheme*): its reactants together onto its products together, the map kept
  on the arrow. Its structures are never mapped each onto the one
  right-clicked: cyclohexanol + iodoethane -> the ethyl ether + HI is one
  reaction, not three maps onto cyclohexanol. Reagents over or under the
  arrow, and anything else selected, are not of it. Where the structure
  right-clicked is of two arrows' reactions, both selected (the middle of
  A -> B -> C), the drawing does not say which is meant, and the structures
  are mapped as Before and Afters (`chem/atomMap`, `reactionSelected`).
- **One numbering of Before.** Before's numbers are its own: each of its
  atoms has the same number in every map made of it. A map that pairs only
  some of its atoms numbers those with their numbers in the whole, so the
  maps of one Before onto several Afters, shown together, never give one
  atom two numbers or two atoms one.
- **Each in 3D, on the page.** A structure with no molecule in 3D of its own
  is given one first, beside it, as *3D structure* makes one (one
  conformer). A mapped drawing so keeps its 3D. Then each side is mapped as a
  reaction is (above, *On a drawn scheme*): off the drawing's thread, with
  the status at the canvas's foot and *Stop*.
- **Kept on the page,** not on an arrow: one map for each After, as an
  arrow's map is kept (Before as its reactants, After as its products), in
  the workspace's file with it.
- **What it shows,** in the same undo step:
  - on the drawing, as an arrow's map: each heavy atom's map number,
    Before's numbered one after another, and the reacting centres of the
    bonds it makes, breaks or changes in order;
  - on each side's molecule in 3D, **every atom's number, hydrogens too**:
    Before's heavy atoms as the drawing numbers them, then its hydrogens
    after them in the same order; each of After's atoms its Before atom's.
    They are shown as the molecule's atom-map numbers (docs/WORKSPACE.md,
    *Atom numbers*).
- **Conformers** (the maintainer, 2026-10-30). A map is made on each side's
  molecule in 3D as it stands: no conformer search is run to map.
  - Each frame of a side's molecule - the conformers *3D structure* made,
    or makes again later - is numbered onto the geometry the map was made
    on (`lib/chem/referenceNumbering` `numberedLike`, the light way). A
    conformer that puts two alike atoms (a methyl's hydrogens) each in the
    other's place has their numbers swapped with them, and each frame
    shows its own.
  - A frame whose numbering is not resolved shows no numbers, and the menu
    says how many ("Not numbered: 1 of 6 conformers of Before").
  - The menu says how many pairs of conformers the two sides make, before
    any is made ("Conformers: 6 × 3 = 18 pairs").
  - **Pair conformers** (a complete map, each side one molecule in 3D):
    each of Before's numbered conformers with each of After's, kept on the
    map; *Export reaction in 3D...* then writes a pair of records for each
    pair, each in the reactants' numbering, ready for a path search. Past
    1000 pairs (`MOST_PAIRS`), the lowest-energy k of each side, k as large
    as keeps within it - a side with fewer kept whole ("Pair the
    lowest-energy conformers: 31 × 31 = 961 pairs"); without energies, as
    they come. Nothing is made until it is chosen; a conformer paired that
    is gone since says so on export, and is paired again. (The maintainer's
    number is still to come; `MOST_PAIRS` and `pairedCounts` in
    chem/structureMaps are the one place it is set.)
- **From a structure's menu** in a map: *Show / Hide atom map* (of every
  map of its scheme), *Other map* ("2 of 4", stepping each of the maps it
  is in), *Renumber atoms* (the scheme renumbered, as above), and *Export
  reaction in 3D...* (Before and the first After, as above). A structure
  of a scheme that no map between structures holds - one an arrow's map
  holds - has *Show / Hide atom map* of its scheme in its menu as well.
- **Partial** is as an arrow's: a map whose atoms do not all pair numbers
  those that do - on the drawing and on the molecules in 3D - and names the
  rest in the menu ("Not mapped: C of Before; C of After"); its export says
  it needs every atom mapped.
- **Changed since: it fails closed,** as an arrow's does. An edit to either
  structure of a map takes its numbers and reacting centres off the drawing
  and off its molecules in 3D, in the same step; undo of the edit gives them
  back. The structure's menu says *Atom map of the structure before its
  edit* and offers *Map again*: made again between the structures as they
  are now, in the old map's place.

## On a catalytic cycle

An arrow of a catalytic cycle (docs/EDITOR-2D.md, *Catalytic cycles*) is
mapped as a reaction arrow is: *Atom map* in the menu a right-click on it
opens (`ui/features/Workspace/chem/cycleMaps.ts`).

- **Its step.** The structure before the arrow on the circle, the way the
  cycle goes, is its starting material; the one after it is its product.
  Three structures round a cycle make three steps, each structure the
  product of one and the starting material of the next; two make a step
  there and a step back. What the arrow is drawn between is what it maps:
  both are read from what lies on the circle by one function
  (`lib/chem/cycle` `cycleStretches`, `utils/cycles` `stepAt`).
  - Right-clicked in the break round a structure, the menu is that of the
    arrow on the side nearer. On a side where another structure or words
    stand so close that no arrow is drawn between the two, the row is not
    there: it is on the arrow itself, and on the sides that face one.
  - Things on the circle with no arrow drawn between them stand on one side
    together: two structures side by side are both starting materials, or
    both products, and words beside a structure - its number, say - do not
    part it from its arrow.
- **Where there is no step, the row is not there:** an arrow from or to
  words with no structure beside them, a structure alone on the circle, a
  circle with nothing on it. The structure beyond the words is never taken
  in their place.
- **What comes in and goes out is not in the step.** The words of an arrow
  coming in or going out are no structure, and a structure drawn beside the
  circle is not on it, so neither is read. A step that gains or loses atoms
  so has a partial map, as an arrow's is: the atoms that pair are numbered,
  and the menu names the rest ("Not mapped: O, 2 H of the reactants").
- **The map** is made by the same mapper, each structure's molecule in 3D
  where it has one, or else made for it and not put on the page. It is
  kept on the page as a map between structures is, as the cycle's: its
  arrows are drawn from what lies on it and hold nothing of their own. In
  the workspace's file it is one of `structureMaps`, with `cycle`, the
  cycle's `id` there. One naming a cycle the file does not hold opens as a
  map between its structures.
- **Its menu's rows** are a reaction arrow's: *Show / Hide atom map*,
  *Other map*, *Renumber atoms*, *Export reaction in 3D...*. Its
  structures' menus have a map's rows too (above). A map made between the
  two structures selected, the one before the arrow right-clicked, is the
  arrow's map as well.
- **Numbered round the circle once** (below, *Along a scheme*). With every
  arrow mapped, the last step comes back to the first structure, which
  keeps its numbers; the arrow's menu says which atoms come back under
  others ("Back at the start: 4 and 6 have changed places").
- **Changed since.** A structure edited, as on an arrow. The cycle turned
  round, or another structure put on it between two mapped: the arrow there
  is another step now, and its menu offers *Atom map*. The map made before
  is not offered as this step's, nor written as its export. Its numbers
  stay between the structures they are true of until the arrow is mapped
  again, which takes that map's place, or are hidden from the same menu.
  Two structures are each other's way there and back, so a cycle of two
  turned round keeps both its maps.
  - The map whose place is taken is the one this step was: from the same
    starting material, to the same product, or the way back. The map of the
    arrow beside it, which only shares the structure between them, is never
    taken, though its other structure is off the circle for a while or
    words stand on its arrow.
  - Its own map is told by its structures, not atom by atom: a Cp, cod or
    PPh3 written as a label, a ring bound to a metal through its middle, a
    metal whose ligands are not stated (LnPd), and a plain hydrogen drawn
    since on a stereocentre leave the arrow its map.
- **Not kept,** and said so, where the cycle was turned round or deleted, or
  a structure taken off it, while the atoms were being mapped.
- **Deleted with its cycle:** the numbers and the reacting centres of the
  maps made on it go in the same step, and undo brings them back. A map
  made between structures selected stays.
- **Copied with all its structures,** a cycle has their maps on the copy,
  as maps between its structures: each arrow of the copy has its own, and
  they stay when the copy's cycle alone is deleted.

## Along a scheme

The maps on a page that hold the same drawn atoms - a side of one and a
side of another, the same atom ids - are one scheme, and its atoms are
numbered once along it (`ui/features/Workspace/chem/schemeNumbers.ts`;
the maintainer, 2026-12-17). A -> B -> C with both arrows mapped is one
scheme; so is a map between two structures on the page joined to an
arrow's, and a catalytic cycle whose arrows are mapped. Two
schemes on one page each start at 1.

- **One function.** Every number shown on a drawing or on a molecule in
  3D, and every number written in a file of one step, is read from the
  maps by one function, each time they change. Nothing else is kept: the
  numbers are never read back from where they were written.
- **The same atom, the same number.** Two atoms a map pairs have one
  number, and a drawn atom has one number in every map that holds it. B
  in A -> B -> C keeps the numbers the first step gives it when it becomes
  the second step's reactant. A branch (A -> B and A -> C) shares A's
  numbers: the same atom on two roads.
- **Different atoms, different numbers.** No number is on two atoms of one
  side of a step, and no number is given again: an iodine that leaves in
  HI keeps iodomethane's number, and no atom met later takes it.
- **Heavy atoms first.** The heavy atoms of the whole scheme are numbered
  first, in the order they join; all the hydrogens after them. The
  drawings count on without gaps: acetone 1 to 4, iodomethane joining at
  the second step 5 and 6. A step added later moves the hydrogens'
  numbers on.
- **The order.** The maps are walked from a map whose reactants no other
  map makes. Where several could be next - two starting materials, a
  branch, a ring with no start - the first in the page's reading order is
  taken: rows from the top, each from the left, as *Number compounds*
  reads a scheme, each map where its arrow's middle is (a map between
  structures, where its Before is). A chain has one order whatever is
  moved; moving an arrow above another where the order is open numbers
  the scheme again, in the move's own undo step.
- **A step that no longer stands** - its structures edited, its arrow
  deleted or come to mean no reaction - parts the scheme: what comes after
  it is a scheme of its own, numbered from its own first reactants, in the
  same step. What the map wrote goes with it: a structure of a deleted
  arrow that no other map holds keeps no map number and no reacting
  centre, on the drawing or in 3D. Mapped again, the whole is one scheme
  again. Undo gives every number back as it was.
- **Numbers no map gave** - a file's, or written by hand - stay on atoms
  that no map holds, whatever becomes of the maps beside them. On the
  atoms it numbers, *Atom map* takes their place: the arrow deleted, those
  atoms have none, and only undo gives a file's numbers back.
- **A mapped reaction copied**, with a paste or a drag, has the map of the
  copy: it is numbered as a scheme of its own, and hiding either map,
  changing a structure of either or deleting either arrow leaves the
  other's numbers alone. So has a map between structures with no arrow,
  copied with both sides; and a map of a drawing changed since is so of
  the copy too, and says it.
  - **A map goes whole or not at all.** Copied without every structure of
    it, or without its arrow, it stays behind, and nothing it wrote is on
    the copy: no number and no reacting centre on its atoms, its bonds or
    its molecules in 3D, nor in a file written of it (`utils/mapsCopied`).
    Numbers no map gave go with their atoms. *Atom map* makes the copy's.
    A picture or a file of part of a page shows that part as it is seen,
    numbers and all; only what is copied leaves them.
  - **Its conformers paired** (*Pair conformers*) stay paired where the
    molecule in 3D of either side came with it; else the copy's reaction
    in 3D is of the map's own two.
  - **Files saved before.** Releases to v0.1.37 gave a reaction pasted the
    map of the one it was copied from, on that one's atoms: the copy read
    as mapped, and *Export reaction in 3D* wrote the first. Such a file is
    set right as it opens (`chem/mapsOpened`). Where the numbers on the
    copy say of every atom which of the map's it is - one atom for each
    number, of its element, on its side - and the structures so found are
    the map's bond for bond and in each label, charge, isotope, ring on a
    metal and configuration they state, the map is given the copy's atoms.
    An atom the map pairs with none shows no number. The order the page
    holds its atoms in, which a paste keeps, says which to try for it, and
    no more: every atom, number and bond has to fit then. A structure no
    atom of which shows a number is the copy's where the map's others are
    found by theirs and one alone of its kind stands at that end of the
    arrow. A map that pairs no atom at all says nothing of a copy, and is
    left out of it. A drawn hydrogen is of the atom it is on, and a hydride
    on a metal an atom of its own, as everywhere (`lib/chem/perception/fold`):
    a copy with one more is another compound.
    A copy may lie so close by the first that
    its arrow takes structures of both. Whose are whose is then said by
    how they lie: a paste moves a reaction as one, so each arrow's own lie
    from it as the first's do from the first, to a hundredth of a bond,
    and where one such way leads every arrow of one map to structures of
    its own, drawn alike, they are those, on one another or not. A row that
    lacks a structure does not hinder the whole ones: theirs lie from their
    arrows as the first's from the first. Where no way leads so - an
    arrow of them deleted, a structure moved or changed - an arrow's own
    are those nearer its ends by half a bond or more, with no other that
    may be their copy within a bond of them. All of them are of one paste,
    never of two rows: a paste gives its atoms their ids one after another,
    in the page's order, and that is asked of every map so given.
  - **The first's map stays the first's.** Of the arrows with one map the
    first drawn is the one it was made for, unless that one was deleted.
    Drawn anew once its reaction was copied, or cut and pasted back, it is
    a later one: where one alone of them stands at the map's own atoms, in
    line with them and taking them at both its ends, and the first drawn
    two bonds farther off, turned about or not, that one is the first's.
    It keeps its map wherever it was moved or turned since, and its
    structures too, while the page holds no more structures like the map's
    than those arrows have; an arrow with nothing at its ends keeps one in
    no other case. A page on which nothing was pasted opens with its maps
    as they were saved, and nothing is said, but for this one case. A first
    arrow drawn anew five bonds or more from its structures, or with its
    product two bonds off its line, may not be told from the copy's: its map
    is then left out, and said, and in a few pages the copy's arrow keeps it.
  - **An arrow copied alone** and taken to other compounds has the first's
    map as well, and once the first's arrow is deleted it is the only one.
    Whether it is that copy or the first's own, moved, the page does not
    say. So the map is left out, and said, where an arrow drawn before it is
    gone from the page (the numbers arrows are given run without a gap) and
    it stands between others: at both its ends another structure is nearer
    than the map's own there by half a bond or more, and it does not stand
    at those two turned about, or on one side it takes the map's own and on
    the other none of them. A reagent written over or under an arrow that
    takes the map's own on both sides is at neither end, however near; past
    them, a compound an arrow lies over is one it was put to. Not told, and
    so its map stays with nothing said: one left within about five bonds of
    the first's row whose own arrow was moved two bonds or less, and some of
    those put down over a new compound. A page that a release before this
    one opened and saved again has its arrows numbered anew, and no longer
    says that one is gone.
  - **Else it is in doubt**, and the
    map is left out, and said, and the
    arrow offers *Atom map*: the first's map too, where its structures and
    a copy's lie on one another and one of the two arrows is gone, as the
    arrow left may be either's. What it had put on the copy goes with it,
    where the copy was changed since as well: the reacting centres, to a
    drawn hydrogen too, and each number that it gives that atom; another
    one, a file's or a hand's, stays. A map whose arrow takes its structures and
    no copy of them is that arrow's, and is left as it was saved. So is
    every map of a page where each structure and its copy are in a map of
    their own: the copy was mapped anew. It is done once, for a page or a
    copy of an earlier form (docs/FILE-IO.md, *Files saved by earlier
    builds*): one saved since opens with each map as it is.
- **Two drawings of one compound** (the end of one row, the start of the
  next) are two structures: only a map the chemist makes between them -
  both selected, *Atom map* - joins them into one scheme.
- **Back at the start, or reached by another route.** A step both of
  whose sides are numbered already keeps both sides' numbers. Where its
  pairs set heavy atoms against other numbers, its menu says so, under
  *Atom map*, and so does the menu of each structure in it. A step that
  closes a ring - maps lead from its After round to its Before, as the
  last arrow of a ring points back at the first structure - says "Back
  at the start: 4 and 6 have changed places", or past six atoms "Back at
  the start: 14 atoms under other numbers". A step that reaches a
  structure another route numbered already - two routes joined, A -> B
  -> D beside A -> D, with no ring - says "Reached by another route: 4
  and 6 have changed places", or past six atoms "Reached by another
  route: 14 atoms under other numbers" (the maintainer, 2026-12-17). A
  change among hydrogens alone is not said: where heavy atoms and
  hydrogens both changed places, only the heavy atoms are named, and
  where only hydrogens did, there is no line. Nothing is drawn for it.
  A file of that one step (RXN, reaction SMILES, *Export
  reaction in 3D*) gives each product atom its reactant atom's number,
  which there is not the number the drawing shows. To see where each atom
  ends, draw the first structure again at the end: that is another
  structure, and nothing closes.
- **Hydrogens.** Hydrogens are not drawn, so a structure in two maps has
  its hydrogens twice, once in each map's geometry. The second copy's are
  tied to the first's by where they stand (`lib/chem/referenceNumbering`
  `numberedLike`, as a conformer's are). Where that is not resolved, the
  second copy's hydrogens, and the atoms its map pairs with them, show no
  number in 3D, and the map's menu says how many ("Not numbered: 3 H of
  the products").
- **Partial maps** number what they pair; Before's other atoms are
  counted as they stand, so a number is the same in every map of one
  Before.
- **Show / Hide atom map** on any arrow or structure of a scheme shows or
  hides the whole scheme's numbers and reacting centres, in one step. A
  map made shown on a scheme that is hidden shows the scheme with it.
- **Renumber atoms** on any map of a scheme renumbers the whole scheme:
  each map's Before put in IUPAC's order (*IUPAC numbering*), so that each
  starting material and each reagent that joins is numbered in that
  order where it is first met. The line under it says how, for the whole
  scheme (*IUPAC numbering, except ...*).
- **Other map** steps one step's map; every structure after it follows,
  in the same step.
- **The mapper is asked the same.** Each arrow is mapped for its own step,
  as before: its reactants and products in 3D, nothing of its neighbours -
  no atoms pinned, no numbers, none of the numbers its molecules in 3D
  show. The scheme is only read off the maps afterwards. Meno never steps
  *Other map* itself, nor chooses among a step's maps the one that agrees
  with its neighbour.

## IUPAC numbering

*Renumber atoms* numbers each molecule as the 2013 IUPAC recommendations
number the parent of its name, as far as rules that need no name reach
(foundation part 16, level 1: the skeleton's own numbering;
lib/chem/perception/locants). It names nothing: the name is not made.

**The parent** (P-44.1 to P-44.4). The senior element in a place that
counts - any element in a ring, an acyclic P, Si, B and the like, an N
only in an N-N chain - chooses it (P-44.1.2: tetramethylsilane's Si, a
silyl ether's Si, triphenylphosphane's P); then a ring system before a
chain; among ring systems a heterocycle, one with nitrogen, the senior
heteroatom, more rings, more atoms, more heteroatoms (P-44.2.1); then
their kind - spiro, fused, bridged fused, von Baeyer, ring assembly
(P-44.2.2.2) - and among fused systems the larger ring first (azulene
before naphthalene); then more multiple bonds (P-44.4.1). With no ring,
the longest chain of acyclic carbons (P-44.3). Identical ring parents in
one symmetry orbit of the molecule are both parents, the second primed
(P-45.1.1, P-51.3.1: 1,1'-methylenedibenzene), and so are step 0's
chains of a heteroatom (P-15.3: 1,1'-methylenebis(disilane)); a carbon
chain never is.

**The parent's own numbering** (P-14.4), by its kind:
- one ring: its heteroatoms low, the senior one 1 (P-22.2);
- two fused rings of five or more atoms: round the edge from beside a
  fusion atom, a fusion carbon lettered (4a), a fusion heteroatom numbered
  in its turn (P-25.3.3);
- larger fused systems and the exceptions: a table of 27 numbered by
  hand (anthracene, phenanthrene, purine, pyrene's interior atoms 3a and
  5a each with a superscript 1, and the rest;
  lib/chem/perception/locantParents): 21 read from IUPAC's tables, five
  calculated from their rules and one inferred, each marked so in the
  file;
- bridged systems by von Baeyer's rules, built as a search (P-23.2);
- spiro systems of single rings (P-24.2);
- ring assemblies: each ring its own way, the junctions low; two rings,
  the second primed (P-28.2.1); three to six, composite locants - the
  ring's number with the atom's locant as a superscript (P-28.3.1);
- a chain from either end.
Then, in order (P-14.4 (b) to (j)): indicated hydrogen, saturation (the
fewest compound locants first in a von Baeyer system or a chain,
P-31.1.4), the substituents as one set, isotopes (P-14.4 (i): an atom's
mass number, or a hydrogen's - 2H, 3H - on the atom it is on), configuration
(P-14.4 (j): R before S, Z before E, each read from the molecule in 3D).

**Seen.** A map's numbers are plain numbers, renumbered or not: in a
reaction they run on from one reactant to the next (ethylene after
butadiene is 5 and 6), and a product's atom shows its partner's. The
locants are a kind of their own (*Numbers: Locants*, docs/WORKSPACE.md,
*Atom numbers*): the parent's atoms show their locants - naphthalene 1 to
8 with 4a and 8a, biphenyl's second ring 1' to 6' - and every other atom
none, on the drawing and on the balls of its molecules in 3D alike (in
every conformer, from the drawing: `Molecule3D.locants`). A ball writes
digits, the letters a to f, primes and a superscript of digits, four
glyphs at most, and shows nothing where a locant needs more. A workspace
saved before the locants were a kind of their own, whose renumbered map
showed 4a in a number's place, opens with the plain map numbers (docs/
FILE-IO.md, *Files saved by earlier builds*).

**The order 1 to N** (Meno's own; the recommendations number a parent, not
a molecule): the parent's atoms with plain-number locants at their numbers
(C5 is the fifth atom); then its lettered, primed and interior atoms, in
the order of their locants (naphthalene's 4a ninth, 8a tenth; biphenyl's
1' to 6' seventh to twelfth); then each group hanging from the parent,
whole, in the order of the locants it hangs from - two on one atom, a ring
before a chain, the larger first - each numbered from its point of
attachment (P-29.2), after a ring's indicated hydrogen (P-14.4:
1H-pyrazol-5-yl). The export carries these numbers.

**A natural product's own numbers** (lib/chem/perception/classLocants,
`moleculeLocants`: the one place *Locants*, *Renumber atoms* and an atom's
name in what is said of its configuration ask). Chemists number a taxane,
a steroid or a morphinan by its class, and the recommendations keep those
numbers for the class's parent structures (P-101). So where a molecule has
such a parent's skeleton, its atoms take the class's numbers - taxol's 1
to 20, quinine's 1 to 11 and 1' to 10', a steroid's with 18, 19 and the
side chain - and not those of its systematic parent. Names are not
touched: they are made with the systematic numbers (./locants).

- The table (lib/chem/perception/classSkeletons): 60 parents, from
  Nomenclature of Organic Chemistry, IUPAC Recommendations and Preferred
  Names 2013, Appendix 3, *Structures for alkaloids, steroids, terpenoids
  and similar compounds*, each read twice and written by
  scripts/chem/class-skeletons.mts where both readings agree. An atom the
  source gives no number has the one it can only have where it stands
  between two that leave one out (lanostane's 15, between 14 and 16),
  and shows none elsewhere (spirostan's two O). Labdane's two CH3 on C8 and C10 show none either: the source numbers
  them the other way round from its other diterpenes. Menthane, one ring
  and its chains, is left to the systematic numbers, and so is fenchane,
  whose numbers in the source would make fenchone's C=O 6, not the 2 of
  its name.
- Found by the graph alone: the whole skeleton, by element, its bonds of
  any order. It lies in the molecule's largest ring system and covers it,
  or two thirds of it and more, the rest being bridges of one O, N or S
  (taxol's oxetane, morphine's ether), rings fused on one bond, or rings
  on one atom. A bond between two of its atoms that it has not is taken
  only in a ring of three (a 9,19-cyclo). The largest skeleton is taken. A
  molecule that has it twice, apart, keeps the systematic numbers.
- Which way round: as most of the skeleton's centres stand, or as most of
  its mirror image's do, so that an enantiomer, or a compound with the
  other hand at a few centres (quinine at C8), has the same numbers; then
  the lowest numbers for the atoms that bear a heteroatom, for the double
  bonds, and for the atoms that bear anything. An isopropyl's two ends at the end of a chain
  are told by the double bond, which takes the lower (lup-20(29)-ene),
  then by a heteroatom.
- What cannot be told shows no number: the two methyls on a ring carbon
  whose configuration is not drawn (C23 and C24 of betulin, C16 and C17 of
  taxol), or a side chain's two like methyls (C26 and C27 of cholesterol).
  The rest keep theirs. Bornane, pinane, carane and thujane are
  drawn with no configuration in the source, so their two methyls on one
  carbon are never told apart.

**Not built, and said** (the menu's line names the atoms whose numbers are
Meno's own): what needs the name - the alphabet of prefixes (P-14.4 (g),
P-45.2.3) - added hydrogen, nonstandard valence, the orientation of fused
systems of three or more rings not in the table, bridged fused systems,
spiro systems with fused or bridged parts, branched ring assemblies,
identical parents not in one orbit, chains named by replacement, and units
holding a metal. And, so that the page never waits on a numbering, what
is over the budget: a molecule of more than 150 heavy atoms, numbered in
the drawing's order, and tied parents too many to compare for the
molecule's size (a poly(ethylene glycol) of fifteen units and more), the
first of them taken.

**The principal characteristic group leads** (level 2; `perception/locantGroups.ts`,
`perception/locants.ts`). The groups are found by their patterns and by what
each must not match, in the order of P-41 Table 4.1: carboxylic, sulfonic and
sulfinic acids; esters, acid halides and amides, each as its acid ranks (a
sulfonyl chloride and a sulfonamide after every carboxylic one); nitriles;
aldehydes; ketones (a C=O between two carbons, a lactone's or a lactam's ring
C=O, an acyl group on a ring N, a ketene: P-64); a thioketone; OH, then SH;
hydroperoxides; amines; imines (an oxime is one). The class that stands first
is the principal one:
- the parent is the unit holding the most principal groups (P-44.1.1),
  before every other criterion; among those, A3 as at level 1 - a step-0
  element's chain, then a ring before a chain, then the longest chain;
- at a chain's end an acid's, an amide's, a nitrile's or an aldehyde's carbon
  is the chain's own (two at most); where three or more such groups are
  linked to one unbranched chain, all of them hang on it, none of their
  carbons in it (citric acid is a propane: P-65.1.2.2.1); a carboxy or cyano
  carbon that is not principal is never in a chain (B2.4);
- an ester is numbered from its acid, whatever its alcohol (P-65.6.3.2.1),
  and an amide from its acyl side; identical acids or chains one orbit apart,
  each holding its groups, are multiplied, but never through the principal
  group itself (two rings on one amine's N: one is the parent);
- the principal groups' locants, as a set, are lowest after indicated
  hydrogen and before saturation (P-14.4 (c)).
Said as Meno's own (`not built`): a molecule whose first group is of a
class not built - the carbonic family (carbonates, carbamates, ureas; but
on the N of a ring they are that ring's ester, amide, nitrile or aldehyde),
acyl isocyanates and azides, peroxy acids and their esters, thio acids and their esters and amides, anhydrides, hydrazides, amidines,
the oxoacids of P, B and S and their esters and amides, N-halo amines and
hydroxylamines - or that holds one below the principal class whose carbon
ends a chain of carbons; a charged group that is not of the principal class
(an aminium beside an ester); and esters of one alcohol whose acids
are not one parent. A not-built group whose carbon cannot be in a chain - a
Boc carbamate of an open N, a urea - beside a built class above it is a substituent like
any other.

## For a workflow's *Atom map* step

`mapOnto` (`reactionMap.ts`) is what the *Atom map* step does
(docs/WORKFLOWS-FOUNDATION.md, *Atom mapping, and what Meno does itself*;
docs/STRUCTURE-STEPS.md, *Atom map*), and what the page calls for the same:

- **A reference side, and sides mapped onto it.** Each side is one or more
  structures, set side by side as one as above: a reaction's reactants and
  one product, or all its products; a compound and one of its conformers.
  Each side is mapped onto the reference on its own, in 3D with every
  hydrogen.
- **Mapped.** Each side is written in the reference's numbering: its own
  atoms, where they stand, put at the places of the reference atoms they
  map to, and its bonds renumbered with them (`order`: for each atom of
  the reference, the side's atom that is it). Its first map gives one;
  *every* map gives one for each, best first.
- **Bonds that may change, or not.** With `bonds` "change", a reaction.
  With "same", the side is to be the reference's own structure - a
  conformer of it - and a map that forms, breaks or changes any bond is
  not passed on, the bonds said. A map of a conformer onto its compound
  pairs like atoms as ACCeL's map extension does (a CH2's hydrogens by
  their handedness, an =CH2's by E or Z, a methyl's by the torsion), so
  each comes out where the reference has it.
- **Bond changes.** For each mapped side, a table: each bond the map
  forms, breaks or changes in order, its two atoms in the reference's
  numbering with their elements - from 0 as `mapOnto` gives them, as an
  entry's bonds number them; from 1 in the step's table on the page, as a
  card numbers them - and its bond type before and after (0 where there is none; 4,
  aromatic). The types are the structures'
  own; nothing is perceived from the geometry here. A bond of an aromatic
  ring on both sides is no order change (`changes` above).
- **Nothing in part.** A side whose atoms cannot all be paired one to
  one - a different number of atoms, other elements, a flat drawing, a map
  that leaves an atom out - is not passed on, and the reason is said for
  it. A map in part, for showing on a drawing, is `mapReaction`'s (each
  map with its `complete`).
- **Conformers of a mapped structure, the light way.** Where a structure
  is already mapped and only its conformers - the same structure in the
  same numbering - are to follow, `numberedLike`
  (`referenceNumbering.ts`) swaps their equivalent atoms' numbers as ConfoTS's
  `map_numbers` does, without a full map: on a conformer of a 60-atom
  compound with tert-butyl groups, about a tenth of a millisecond where a
  full map takes a few seconds. `throughRepresentative` carries a
  conformer through the representative its structure was mapped by.
- **One compound, its atoms in another order** (`atomOrder.ts`
  `orderedAs`). Two geometries of one compound, listed in two orders, are to
  be frames of one molecule: no reaction, no cost, and the answer has to be
  right or none. Each atom is matched with one of its own element and mass
  number, bond onto bond, its bonds' orders and charges written as the
  first's or so that the two are one by resonance (below). Bonds alone leave equivalent atoms open, so the match also has
  to stand alike: what turning about bonds never changes is the same in both
  - which way round the neighbours of a tetrahedral atom, or of a pyramid
  that keeps its shape, stand; which two ligands are across from each other
  where any are - a square's, a trigonal bipyramid's, an octahedron's, a
  T-shaped halogen's; which side
  of a double bond a group is on; how an allene is turned. So a CH2's two
  hydrogens, a CF3's fluorines, two like branches and the two faces of a ring
  are never exchanged, and a chiral molecule keeps its hand in every frame.
  A geometry whose atoms are listed as the first's, written as it or one
  with it by resonance, and standing alike, stays as it is listed: nothing
  is touched and nothing is said, though another way to match its methyls'
  hydrogens may lie nearer. Only the hydrogens of one N are paired by place
  there: an N turns over, so the way round its neighbours stand is no
  configuration, and an NH3(+)'s, an NH2(+)'s or an NH2's two hydrogens
  listed in each other's place would pass for standing alike. Two of them
  change places where the N stands the other way round, or is flat, and that
  lies nearer the first; one with an atom-map number stays. Any other is
  matched with the nearest of all the
  right orders, none of its atoms held at its place for standing well there.
  What is open among these is a turn about a bond (a methyl's thirds, a
  phenyl's halves), or like parts of a molecule or of a record (two ends,
  three waters, three trimethylsilyl arms): of all these ways the one nearest
  the first is taken, by the RMSD of every atom, hydrogens too, after the best
  fit (`equalAtoms.ts`); of ways as near, the one that leaves most atoms where
  they are listed. So one geometry listed in two orders is at an RMSD of 0
  from itself - but where its second record lists only a methyl's hydrogens,
  or another part that turns about a bond, otherwise: that is listed right,
  and stays, and *Duplicates*, which goes over a molecule's symmetries,
  finds the two alike all the same. That none is nearer is shown, not
  assumed: each turn of the whole that could lay it nearer is looked at, by
  boxes of turns. Where a compound has too many ways for that - seven or more
  waters in one record, seven or more like ligands round one atom, nine
  methyls crowded together, as in tris(trimethylsilyl)amine - in another
  arrangement, the nearest found is taken, and the step says that a nearer
  one could be missed. One geometry listed twice is found there too.
  A geometry listed as the first, but for a centre no order has standing as
  the first's, is left as it is listed, and the step says so; one whose double
  bonds no order lays on the first's is refused.
  Two ways to write a structure are one by resonance where the electrons can
  move from one to the other with every atom where it is (`writtenForms.ts`):
  a double bond more at an atom goes with a charge less, along bonds that
  hang together, or within one system of bonds, no saturated atom between, its
  hydrogens listed or not - a
  carboxylate, a nitro group, an amidinium, acetylacetonate, an allyl anion, a
  cyanine, squarate. Double bonds change places round a ring, no
  charge moved, only in rings of 4n + 2 electrons - benzene, azulene -: those
  of cyclobutadiene, pentalene and cyclooctatetraene stay where they are, the
  two forms two structures, and none of their double bonds is laid on a single
  one. A
  ring of ten atoms and more with no bond across it is asked for its lengths
  too. Bonds a file gives as aromatic (type 4) are double or single, as the
  other record has them. It is told by the electrons, never by a list of groups. A proton that
  has moved is another structure, and so is a charge that has moved to an atom
  no conjugation leads to.
  Many records leave out a charge, or the hydrogen of an O-H. An O or an N that
  lacks a bond has the one or the other, and its atoms and bonds do not say
  which: acetate, its charge not written, and acetic acid, its O-H hydrogen not
  listed, are one list. The bonds' lengths say it. Such a double bond may
  be at the other end only where each bond that is written otherwise is as long
  as the one it is laid on, to 0.05 A, and none at that end is as long as a
  single bond. An ion's two C-O are both 1.25 to 1.27 A; an acid's are 0.07 A
  and more apart, so its C=O stays on the C=O, an amide is not its imidic acid,
  and 2-pyridone not 2-hydroxypyridine. Where the lengths do not say - a rough
  geometry, a C=O as long as a C-OH - the bonds stay as they are written. So
  they do wherever an N that lacks a bond has a part in it: the bonds at an
  imidazole's N-H and at its =N are 0.01 to 0.045 A apart, too near to tell. An N
  of four bonds or an O of three - any atom with a bond too many, by the rule
  that marks one on the page (`perception/overBonded.ts`), hydrogens and
  unpaired electrons a file states counted -, and a carbon that lacks one bond
  where the carbons' hydrogens are listed, has a charge for sure, and is asked
  for no length. Such a charge goes with an unpaired electron too, with no bond
  changed: the radical cation of a p-phenylenediamine is one with its electron
  at the one N or at the other, its charge written or not, as it is to a
  compound's identity.
  As much charge is in both, written or not: a quinone is not its
  hydroquinone. (What nothing in the record tells is not known: an acid whose
  O-H hydrogen is not listed and whose two C-O are both of an ion's length, as
  a disordered crystal gives them, is taken for the ion; and an amidinium or a
  guanidinium with neither its charge written nor the hydrogens on its N listed
  is taken for an amidine, its double bond where it is written.)
  An atom that has an atom-map number goes first to the one of the same number.
  What identity counts as no configuration - the side of an amidine's or an
  N-H imine's C=N, the hand of an ammonium N with a hydrogen - and which way
  round four ligands stand at a metal, or a pyramid of three does, is kept
  where it can be and refuses nothing, unless the metal is known to be a
  stereocentre; where the metal's ligands the other way round would lie nearer
  by more than 0.1 A, the step says that it was kept. No match, or more than
  400 000 places tried, gives no order and says why.
  Used by *As conformers* and *Atom map*, and by *Join as conformers*, which is
  offered only where the elements and the bonds are listed alike already.
  Known answers: made-up molecules with a chiral chain, a CF3, a meso
  compound, a flipped ring, a sulfoxide, an allene and an octahedral metal,
  each listed in shuffled orders, every atom checked against the one it is;
  16 molecules with double bonds, each group's side read by a sum of the
  test's own; 27 structures written in two resonance forms, and rings whose
  double bonds do not move; eleven acids and their like, two pairs of
  tautomers, a quinone and its hydroquinone, and ions whose charge is not
  written, each with no hydrogen listed, those on carbon alone, and all;
  32 flexible molecules, each listed in 20 orders against itself; ligands in
  15 arrangements round a centre, three to nine of them, regular and not, the
  same way; and, for 12 small molecules, every way there is counted plainly
  beside it.
- **Checked against known answers.** The tests hold hand-made reactions
  whose map is known by construction: a Diels-Alder (two bonds formed,
  four orders changed, nothing broken), an SN2 (C-Cl formed, C-Br
  broken), and the same product with its atoms in another order (the same
  answer). The ConfoTS showcase's first Diels-Alder, one reactant and two
  products, was checked the same way outside the repository: for both
  products, the two bonds formed and four orders changed are those the
  reactant's diene and enone call for, every hydrogen stays on its own
  atom, and each product keeps its R or S at the ring fusion.
- **Conformers, checked the same way.** Propene with its =CH2 hydrogens
  each in the other's place comes back to propene's places, atom for atom,
  by the full map and by `numberedLike`; so do 2-chloropropane's two
  methyls swapped whole. Outside the repository, on RDKit's conformers of
  two compounds of 60 and 99 atoms with several tert-butyl groups, every
  conformer came out with each equivalent atom where its reference has
  it, by both.
