# CTfiles: what Meno reads, draws and writes

Molfiles, SDfiles and Rxnfiles are read after BIOVIA's *CTfile Formats*
(Chemistry 2026), V2000 and V3000 alike, by a reader of Meno's own
(`src/lib/chem/ctfile.ts`). It keeps everything a file says about a
structure; how each part is drawn follows IUPAC's recommendations where they
say anything - *Graphical Representation Standards for Chemical Structure
Diagrams* (2008, GR-) and *Graphical Representation of Stereochemical
Configuration* (2006, ST-) - and Meno's own conventions, written down here,
where they do not. No other program's code or output is a reference for any
of it.

This was built in steps, each adding to what is written here: the reader;
bonds besides plain ones; atoms that are not elements; what is said about
atoms, bonds and structures; Sgroups and haptic bonds; reaction schemes,
written back as RXN files.

## Reading

Everything below is read and kept (`CtMolecule`, carried on a file's
molecule as `Molecule.ct`) - of an SD file, each record's molfile and its
title, its first line; of the record's data items, three (below):

- **Atoms**: coordinates; symbol, or a reserved type (R#, A, Q, X, M, R, *,
  LP) or an atom list (L, `[N,O]`, `NOT [S,Se]`); mass (V2000's mass
  difference and M  ISO, V3000's MASS); charge and radical (V2000's atom
  block and M  CHG / M  RAD, either of which clears the atom block's);
  valence; query hydrogen count; stereo care box (read, but not carried
  onto the canvas nor written back: a search query's, of no structure's
  meaning); atom-atom mapping;
  inversion/retention; exact change; query substitution, unsaturation and
  ring bond counts; alias (A) and value (V) lines; Rgroup labels
  (M  RGP, RGROUPS) and attachment points and order (M  APO, M  AAL,
  ATTCHPT, ATTCHORD).
- **Not read**: the atom stereo parity (V2000's sss, V3000's CFG on an
  atom). The text has readers ignore it ("Ignored when read", both atom
  block tables; Appendix A): a file's configuration is read from its
  wedges and its coordinates.
- **Bonds**: types 1 to 10 (single, double, triple, aromatic, the four
  query types, coordination, hydrogen); stereo (a single bond's up, down,
  either - a wedge or hashes narrow at the bond's first atom, as the file
  lists it, and kept narrow at that atom as the drawing is edited; a
  double bond's either - cis or trans, not known); topology;
  reacting centre; stereo care (as an atom's: read, not carried on nor
  written back); V3000's haptic endpoints (ENDPTS with
  ATTACH=ALL or ANY) and display (DISP: COORD, DATIVE, HBOND1, HBOND2).
- **Sgroups** of every type - abbreviations (SUP, and the old G line),
  multiple groups, polymers (SRU, MON, MER, COP, CRO, MOD, GRA, ANY), mixtures
  and formulations (COM, MIX, FOR), generic and data Sgroups - with their
  atoms, crossing and containment bonds, labels, subtypes, connectivity,
  brackets and their style, expansion state, attachment points, parents,
  and a data Sgroup's field - its name, type, units or format (V2000's
  M  SDT; V3000's FIELDINFO, which the format calls program-specific field
  information and gives as <type><units/format>: *CTfile Formats*, chapter
  2, the V3000 Sgroup fields - read so where it is F, N or T then its units,
  else kept as it was written) and query - its data and its display
  (M  SDD, FIELDDISP), all kept on its atoms in the editor to be written
  back.
- **Collections** (V3000): enhanced stereo (MDLV30/STEABS, STERACn,
  STERELn, and the bond collections STEBABS, STEBRACn, STEBRELn),
  highlighting, a file's own. An AND or OR group of centres is made in
  3D, and by *Stereoisomers*, as each of its halves; a group on a bond is
  made as drawn, said so (WORKFLOWS.md, *Stereoisomers is Meno's*).
- **The chiral flag**, link atoms, Rgroup definitions and their logic.
- **Rxnfiles**, V2000 (`$MOL` blocks) and V3000 (BEGIN REACTANT / PRODUCT /
  REAGENT blocks), their molecules in the file's order: reactants,
  products, then reagents.

Not read: an SD file's data items - the `> <name>` fields after each
record's M  END - but a record in 3D's `Energy (Eh)`, `Charge` and
`Multiplicity`, which Meno writes and reads back (docs/FILE-IO.md, *An SD
file*; lib/io/ctRecords `speciesItems`); V3000 3D blocks
and templates (SCSR), RDfiles and XDfiles.

A connection table that ends before the atoms and bonds its counts line
gives - an atom's line missing or with no place, a bond's line that joins
no atoms, V3000's END CTAB missing - is cut short or damaged, and the file
is not read but refused, saying so: read anyway, its missing atoms stood
at the origin as carbons. So is an Rxnfile with fewer molecules than its
counts line gives (`CtMolecule.cut`, `CtReaction.cut`).

So is one whose atoms or bonds do not read as what they are, saying what
(`CtMolecule.damaged`): an atom with no symbol (read anyway, a carbon); a
place, or another of an atom's or a bond's numbers, that is not a number
as the format writes one - with an E exponent or not, but no other text:
"1.19D+01" is not read as 1.19, nor "0N" as 0; a bond to an atom its
table has not (read anyway, in an SD file, a bond to the next record's
atom, or to the one before's for an atom 0). And so is one with a V2000
mass difference on an element whose mass in the periodic table Meno does
not hold - Tc, Pr to Lu, Hf to Ir, and from Po on - unless an M  ISO line
gives that atom's mass itself, which is read for any element
(`CtMolecule.unread`).

Of an SD file's several records, one refused so is left out, and the
others are opened; a notice names each left out, by its number and why,
as a trajectory's frames left out are said (the maintainer, 2026-10-14:
`recordsLeftOut`, `lib/io/ctRecords.ts`). A file whose only record is
refused, or none of whose records reads, is refused, naming the first.

An Sgroup that names an atom or a bond its table has not - in V2000's
SAL, SPA, SBL or SAP, or V3000's lists - keeps those it has, and a V2000
property line that counts more entries than it holds is read for those it
holds whole: the file is read (before, either failed as it was read).

## Drawing

| What | How | Why |
|---|---|---|
| A double bond of either configuration | The double bond as it is, and a wavy bond on a single substituent beside it (on an odd cumulene's double bond, a butatriene's, beside the run's ends): never on a bond to another stereocentre (one the page reads as a centre: an isopropyl's CH, wedged, its two methyls alike, is none, and its side takes the wavy bond as any other); on both substituents of an end that has two, where no end has one free; none where the drawing shows no configuration anyway (a substituent straight on, or an end with none). Read so, it has no cis or trans, wherever its ends lie (V2000's 3, V3000's CFG=2, in a MOL file or a reaction's): identity, Clean-up and the rest read none from its drawing (until 2026-11-06 the drawing's shape was read as E or Z). | IUPAC ST-4.4 prefers this; it does not accept a crossed double bond for general use. |
| A hydrogen bond (type 10) | Dotted: round dots a line and a half wide, three line widths apart, at least three. | GR-1.8: partial bonds dotted, at least three dots; GR-1.3: gaps of 2 to 4 line widths. |
| A coordination bond (type 9; V3000's DISP=COORD, or no DISP) | A plain line, its first atom kept as the donor: written back as type 9, read back plain. A type 9 with no DISP was drawn as a dative arrow before. | GR-1.7.1: a coordination bond to a single atom is a plain single bond; a dative arrow for it is not acceptable, nor (GR-1.7) a dashed bond. |
| A coordination bond the file shows as DATIVE (V3000) | A dative arrow, from the first atom to the second - the file's own choice; an arrow drawn in Meno is written so (DISP=DATIVE), and comes back an arrow. | |
| A quadruple bond | Written as a triple bond (type 3) with a data Sgroup over its two atoms, its field `MENO_BOND` and its data `quadruple`; read back as quadruple where the group's two atoms are metals with a triple bond between them, and otherwise kept as data (`lib/chem/quadrupleSgroup`). The data goes once the bond is made another in Meno. A molecule in 3D's file is written and read the same. An atom's stated valence counts the bond three, as the file does. | The format has no type for it: 1 to 10 are all something else. |
| "Which donors are next to each other is not given", the mark on a metal, or on a main-group atom of six bonds | Written as a data Sgroup on that atom alone, its field `MENO_ARRANGEMENT` and its data `not given`; read back as the mark where the atom is still such a centre by its element and its count of bonds, and otherwise kept as data (`lib/chem/arrangementSgroup`). Moving its donors round in Meno takes mark and data away. An RXN and an SD file are written and read the same. | The atom block has no field for it, and the lines alone would state the isomer they happen to show. |
| The front edge of a ring bound to a metal face-on (bold, with a wedge to it at each end) | The atoms in front written as a data Sgroup over them, its field `MENO_RING` and its data `front`, with `+` or `-`: which way the ring runs seen from its metal, against the clock or with it, from its first atom in the file toward the earlier of the two beside it; read back as the edge where they are atoms of one ring bound to a metal through all its atoms, and otherwise kept as data (`lib/chem/frontEdgeSgroup`). Where the atoms lie so that the edge would show the metal on the other face, or on none - another program flipped the drawing, or laid it out anew - no edge is read, and the ring is flat: the hand that was written, or none. Written, V2000 or V3000, for a structure with a ring whose groups make its two faces unlike and whose drawing shows which face the metal is on - for each ring of that structure bound so - and for no other: a ferrocene's file is as it was. A drawing kept in depth with no edge drawn is written so too. A ring fused to one bound so - an indenyl's six-membered ring, in front once the drawing is turned over - has its own atoms in front written as a second group, its data `front beside`: read back where they are atoms of rings fused to one whose own edge is read, left out with that edge where it is, and data where they are not. It is written where its atoms alone say how each bond of those rings is drawn; rings with an edge drawn otherwise by hand have none written. A ring in a contracted group is written and read the same, its edge and what it is bound to face-on kept with the group. | The format has no field for a bond drawn bold, and the edge says which of two enantiomers is drawn (LAYOUT-2D.md, section 7, *Which face the metal is on*). Without the word the ring is drawn flat, and says neither. |
| An aromatic bond (type 4) | Written out as a Kekulé structure: every carbon of the ring with one double bond, a pyridine-type N where the ring needs it, a pyrrole-type N-H or a furan O with none. A ring N bound to a metal is read as its ring has it (2026-11-13): it takes a double bond, lending its lone pair to the metal as a pyridine's N does, or none, the bond to the metal its own as a pyrrolide's or a porphyrin's N's is - and then it carries no H, the metal being where the H would be. Of the ways the ring's double bonds can go, the fewest atoms left without one come first, as for an N-H (below); of those, the fewest N given an H the input does not state. So a pyridine, a pyrazine or a phenanthroline bound by its N keeps every double bond, an imidazole bound by its N3 is an imidazole, and a zinc porphyrin has two N on the zinc as their own bonds and two lending (before, every such bond was counted as the N's own: a pyridine on a platinum was read as a dihydropyridine with a CH2; the same for a SMILES). Where the molecule as a whole has no Kekulé structure, each ring system - its aromatic bonds joined at their atoms - is written out on its own, so that a ring with none leaves the others theirs. A query atom in the ring - A, Q, *, an atom list - takes one where the ring needs it, as such an N does (until 2026-10-13 it took none, and a ring with a query atom between every two carbons came out with no double bond at all). Where the file does not say which nitrogen carries a ring's H - an imidazole's, a tetrazole's, a purine's, a porphine's - and another could have, the atom it is drawn on says so, dashed, on hover: "The file does not say which atom carries this H: it is drawn on this one." Until that atom is changed (2026-10-22, the maintainer: to be tried in use). A file's aromatic bonds are read so, leniently; a SMILES typed with a ring that cannot be given its double bonds as written is refused instead (EDITOR-2D.md, *Quick Add*). | The editor draws single, double and triple bonds. IUPAC defines aromatic compounds by a cyclic, delocalized (4n+2) π-electron system, after Hückel (Moss, Smith and Tavernier, Pure Appl. Chem. 67, 1307, 1995, p. 1319), and states Hückel's rule of monocyclic systems, generally n = 0 to 5 (Müller, Pure Appl. Chem. 66, 1077, 1994, p. 1122; E. Hückel, Z. Phys. 70, 204, 1931). Applying it to fused rings is Meno's extension: to choose how many nitrogens carry an H, Meno applies the 4n + 2 count to each aromatic ring system as a whole, fused rings included, with no upper bound on n - porphine's 26, n = 6 - each atom counted as Meno's rule on aromatic rings counts it (`lib/chem/aromaticity.ts`), a completion of what the file leaves out, not a statement of which rings are aromatic. |
| A query bond (types 5 to 8) | The first kind it stands for - single, or double for "double or aromatic" - labelled small beside its middle on the side with more room: S/D, S/A, D/A, Any. | GR-11.2: a bond's annotation by its middle, smaller than an atom's label. Meno's own labels. |

Neither a hydrogen bond nor a coordination bond takes a hydrogen from the
atoms at its ends, as a dative bond does not: an ammine stays NH3.

Nor is a hydrogen bond a bond of the structure for anything Meno reads of
it (`ofTheStructure`, lib/chem/perception/graph): it closes no ring, so the
double bond of an enol it closes a ring of six round keeps its cis or trans;
it joins no two molecules, so a water bound to an enol by one leaves the
enol's identity as it is drawn apart; and it takes no place round an atom,
so an amine's N it is drawn to keeps three bonds and no configuration. It is
kept, drawn and laid out as before: Clean-up gives it to the layout as a
bond. Until 2026-11-15 a hydrogen bond drawn so hid the double bond's cis or
trans, and the molecules it joined had one identity.

Nor is a hydrogen bond given to the plugin as a bond of a structure, on any
way to 3D (*Make 3D*, a step's conformers, the atom maps): what it alone
joins - an enol and a water, an acid's dimer - is two structures, made side
by side, both of them where only one is selected, and a counter-ion it alone
holds - a chloride to an ammonium's N-H - is told of as left out, as one
drawn apart is; one inside a molecule - an enol's own - is left out of it, so
the H is placed by the molecule's own bonds. *Check structures* counts such
a pair two parts, and a set round it holds two entries, each with its own
identity; a structure's own hydrogen bond is not in its identity. Moved out
of a frame's way, the pair moves together, as it is drawn; and the frame
round the two entries holds each one's labels as the page draws them,
toward the hydrogen bond (a water's OH2 with its H2 away from it), and
what is written of each beside its atoms (a stereo group's note, a
bracket's label) where the structure alone would have it. To take such a
pair as one entry - a complex, a salt - select both and *Make one
structure* (EDITOR-2D.md, *One structure of several parts*): it is then one
structure of two parts, one identity. Until 2026-11-15 the hydrogen bond went to the plugin as
a bond, and the embedding made it a covalent one: the H bonded to both
atoms. A hydrogen bond drawn or taken away after a molecule is made in 3D
leaves it its drawing's.

### Atoms that are not elements

| What | How | Why |
|---|---|---|
| An Rgroup (R# with M  RGP / RGROUPS) | R with its number superscript: R¹, R¹,². Typed as R1, and as R1,2 for one that is either; so it is said when it is opened to be edited. | GR-9.1: a superscript number; a subscript is not acceptable, being read as a count. |
| An Rgroup in a label that holds more: R2N, an abbreviation whose atoms are an N and the Rgroup 2 | Its number superscript there too: R²N; a count beside it subscript, (R¹O)₂CH, R¹₂N. Told by the atoms behind the label (`abbrev`, `lib/chem/rNumbers.ts`), and only where the label's words name each numbered Rgroup behind it as often as it is there: R2N over an N with R¹ and R² is two R's, R₂N, as is R2N with nothing behind it. The label's own letters say it too, `^` before the number as before a charge's: R^2N, with or without a group behind it. The atom bonded is at the bond, R² one unit: NR² at a bond's right end and R²N at its left, whichever was typed, where the group behind it says which atom that is - or, with none behind it, where the label has such an R at one end and an element of two bonds or more at the other. | GR-9.1: lowered, the number is a count, and R₂N another compound. |
| An atom list (L with M  ALS, or V3000's [..]) | The list in brackets, [N,O]; NOT [N,O] for a NOT list. | GR-9.1: a list in a label is enclosed in brackets. |
| An alias (A line) | The atom is drawn as - and taken to be - its alias, its letters' case as written: CO is carbon monoxide, Co cobalt, HO a hydroxy. One in small letters only is read as an element's symbol where it is one (co is Co), as a label typed so is. | |
| A contracted abbreviation (SUP not expanded, or the old G line) | One atom, labelled, where the group's first attachment is, holding the atoms and bonds it stands for (`abbrev`); its bonds out leave from it, each by the atom of the group the file's own bond is at - not by the order the group lists its bonds or its attachment points in. A group bonded twice to one atom is drawn out, and so is a metal's ring whose bond to the metal names a ring atom that is bonded out itself. *Expand abbreviation*, in its menu, draws them out, turned with its bond (docs/EDITOR-2D.md, *A group held under its label*). | |
| An expanded abbreviation | Its atoms. | |
| Any other label - an abbreviation, a class (Nu, Alk), a reserved type (A, Q, X, M, R, *) | Its counts subscript (CO2Me) - one after a closing bracket set as near to it as the same count stands to an h, P(OMe)3's 3 as PPh3's (`lib/chem/countGap.ts`): the bracket bends away from it - and a sign at its end its charge; read outward from its bond when that comes in from the right - or from its bonds, all of them from the right and none to the left, as a ring's atom on its left side has them: TBSO, MeO2C, BocHN, F3C - a symbol for a kind of group (PG, LG, EWG, EDG, Nu, E, Hal, Het: docs/EDITOR-2D.md) as the name it is, PGO, and a word read as nothing else whole, a capital and its small letters, AlkO. A salt, an onium with its halide and an atom with what it carries are read outward too where their bonds let them be read (AgO2C, BrPh3P, Me2Si between two), so that the bond ends at the C, the P, the Si. A label that reads as nothing at all (CH2CH2, xyz) is never turned round: drawn in the order typed on either side. No hydrogens of its own. | GR-2.3.3; reversed when bonded on its right, GR-2.1.6. |
| The prefixes n-, s-, t-, sec-, tert-, i- (hyphenated) and o-, m-, p- | In italics: *t*-Bu, *s*-Bu, *p*-Ts; iPr and iBu upright, unhyphenated. The typeface's own italic, on the canvas and in an SVG or EMF; the canvas leans the upright letters of one that has none. | Table II sets them so, and prefers it (upright is acceptable); the names have them so (isopropyl, *tert*-butyl). |
| A substituted aryl group named ring last (2,6-diMeBz, 4-MeOC6H4) | As written on either side of its bond - it is not read outward - the ring's group, or a formula's C6, at the bond when that comes in from the right. Positions are no counts: not subscript. | Meno's own: such labels name the ring last. |
| An atom with no valence set and no H count | The hydrogens its element's bonding number leaves (docs/EDITOR-2D.md, *The hydrogens an atom carries that are not drawn*): B, C, Si, Ge, N, P, As, Sb, O, S, Se, Te, the halogens; Sn, Pb, Al, Ga, In, Tl, Bi none. Written back with them, so a file of an arsine written "As" with three bonds to carbon is trimethylarsine, and "As" alone AsH3. | P-14.1.2's standard bonding numbers. |
| A valence the file sets (V2000's vvv, V3000's VAL) | Hydrogens counted to it; a carbon of other than four shows its label, CH2. At a metal, its coordination and dative bonds count toward it, as the file's own valence counts them: cisplatin written with Pt VAL=4 - two bonds to Cl, two coordination bonds from NH3 - has no H on its Pt (until 2026-11-13 they counted as nothing there, and the Pt was given two H nobody wrote: PtH2, and [Pt(NH3)4]2+ PtH4). At the atom that lends the pair they count nothing: a carbene's CH(OMe), written VAL=2, has its H. | |
| A query hydrogen count | Kept, and written back; not drawn. | |

### What is said about atoms, bonds and structures

Annotations are set smaller than labels, close to what they are about and in
the most open space beside it (IUPAC GR-11.1, GR-11.2); what is said about a
whole structure is set beneath it, half a bond and more clear of it, as
large as its labels (GR-11.3). What is said beside an atom is kept off every
bond and every line drawn - a double bond's inner line too, which lies
inside a ring where a note would otherwise go - every label and what was
said before it: of the ways out from its
atom, one where its letters cover nothing goes first, then the most open, so
a word as long as "and1" at a ring's centre goes outside the ring, not across
it. All of it - an atom number as a group's label - stands outside the rings
its atom is on wherever a clear place outside is: inside, it would read as
the ring's, or as that of the atom across from it (1-tetralone's 4 stands
outside beside its 4a, as its 5 does). Where nothing close by is clear, as
at a 4a between two rings' bonds, it may stand a little farther out, up to
0.3 of a label's size, as long as it is nearer its own atom than those bonded
to it; and where the outside is taken - a steroid's 10, with its methyl and
two rings - it goes to the freest place there is. R, S, E and Z keep off it
in turn.

| What | How | Why |
|---|---|---|
| Atom-atom mapping | The number, small, beside the atom. | GR-11.1 |
| Inversion or retention | "inv" or "ret" beside the atom. | Meno's own words for the format's flag. |
| Exact change | "exact" beside the atom. | Meno's own. |
| Reacting centre: bond made or broken (4) | Two short strokes across the bond's middle. | Meno's own marks. |
| Reacting centre: order changes (8) | One stroke. | Meno's own. |
| Reacting centre: both (12) | Three strokes. (5, 9 and 13 as 4, 8 and 12.) | Meno's own. |
| Not a reacting centre (-1) | A small cross on the bond's middle. | Meno's own. |
| A reacting centre otherwise (1), or no change (2) | "rc", "nc" beside the bond's middle. | Meno's own. |
| An enhanced stereo group taking in all a structure's centres | Racemic (AND): "and enantiomer" beneath it; relative (OR): "or enantiomer"; absolute: nothing. | ST-6.3 prefers text beside the diagram; ST-6.5 rules out "rac" and "rel" as labels; ST-6.2: a diagram with no indicator shows the configuration drawn. |
| Groups that do not (more than one in a structure, or of stereo bonds, or one beside a centre drawn with a wedge and in no group: its forms then diastereomers, no enantiomers - a centre the reader reads, no two of whose groups are alike: the structure, with every other configuration read, takes one onto the other and keeps the centre, the one test every comparison of configurations asks: a pseudoasymmetric centre between an R and an S arm counts, and so does each ring carbon of a 1,4-disubstituted cyclohexane wedged at both; a wedge that sets none, as on an isopropyl's CH, does not - unless the group's forms are each other's mirror image all the same: the structure with the group's centres turned is, by identity, the same compound as it with every centre turned, as beside such a cyclohexane, cis or trans, whose two ring carbons turned together are the same ring; the group is then said once beneath) | Each centre or stereo bond labelled small: abs, and1, or2. | ST-0.8 finds no consensus on how mixtures of diastereoisomers are depicted; these are Meno's, after the format's own names. |

A file with stereo bonds and the chiral flag set but no collections has
each of its stereocentres (where a wedge starts) taken as absolute, as the
format says the flag applies; one without the flag, as drawn (ST-6.2).

### Sgroups and haptic bonds

A file's Sgroups - all but a contracted abbreviation - are kept as marks
on their atoms (`SgroupMark`), the same on each, so that they go where the
atoms go; their brackets are worked out from where the atoms are, not
taken from the file's coordinates. A repeat unit put in brackets in Meno
(docs/EDITOR-2D.md, *Brackets round a repeat unit*) is the same mark.

| What | How | Why |
|---|---|---|
| A polymer or other bracketed group (SRU, COP, MON, MER, CRO, MOD, GRA, COM, MIX, FOR, ANY, GEN) | A bracket across each bond out of the group at its middle, its ends turned in towards it: of two, both square to the way the chain runs, or, where the chain leaves the group at more than 45 degrees to it, each square to its bond; for a group left by one bond, at a chain's end, a second past its far end, clear of the letters there, level with the first; for a group with no bond out, one either side of it. Parentheses where the file says so (SBT, BRKTYP). | Meno's drawing of the format's brackets. |
| What the group is | Small, at the last bracket's - the right one's - lower outside end: an SRU's subscript (n, as the file has it); co, alt, ran, block for a copolymer by its subtype; graft, mon, mer, xl (crosslink), mod, c and its number (component), mix, f (formulation), any; a generic group's label. An SRU without a subscript is drawn with n. Its connectivity, hh or ht, at the upper end (EU says nothing). | IUPAC's polymer words where they have one (co, alt, ran, block, graft); Meno's otherwise. |
| A data Sgroup (DAT) | Its data, and units, small beneath its atoms. Where the file places it is not followed. | |
| A multiple group (MUL) | Its atoms, expanded, as the file holds them; no bracket. | Drawn contracted, the repeats would have to be hidden and their bonds redrawn; expanded, the drawing is the structure. |
| An abbreviation shown expanded | Its atoms; written back as the expanded abbreviation it was. | |
| A haptic bond (V3000 ENDPTS) | A plain line to the star atom at the pi system's centre, the star drawn as nothing - to all its atoms (ATTACH=ALL) or any one (ANY, a variable attachment). | GR-1.7: coordination to contiguous atoms drawn to show it; GR-9.4. |

**The abbreviations Meno knows** (`src/lib/chem/abbreviations.ts`) are its
own list, compiled from what chemists commonly write, not taken from any
program's table: IUPAC's Table II (GR-2.2) - Me, Et, Pr, iPr, Bu, iBu,
s-Bu, t-Bu, Ac, Ph, Ms, Ts, Cp, marked as free to use - the protecting
groups and substituents of everyday use and the less common ones too
(peptide synthesis's Pbf, Pmc, Mtr, Mtt, Mmt, Dde, ivDde, Acm, Xan, Dmb;
NAP, POM, EE, Lev, Ses and their like), the leaving groups of active
esters (Su, Pfp, Bt, At: OSu, OPfp), and contracted labels such as CO2H,
NO2, NMe2 and NPhth. Each one's formula, worked out from its structure, is
checked against its name in the tests. Each has its structure, in SMILES
(`src/lib/chem/smiles.ts` reads it), and may have other names (TBDMS for
TBS, p-Ts and Tos for Ts, Bzl for Bn, C6H5 for Ph, C6F5 for Pfp).

What is put together from them is read by rule, not listed:

- a group or contracted label behind O, S or NH - OTBS, SPh, NHBoc, OCF3 -
  but Cp, which Table II allows only bonded to a metal;
- an ester, CO2 and a group - CO2Me, CO2t-Bu;
- an atom with as many of one group as fill its valence but the bond out -
  PPh2, PCy2, AsPh2, NBn2, NBoc2, BEt2, SiPh3, SnBu3 (B, N, P and As take
  two, Si, Ge and Sn three); three on P (PPh3, PCy3) is the ligand;
- an atom and two or more halogens on it, its H after it - CBr3, CHF2,
  CF2Cl, SF5, SiCl3, BCl2 - where the bond out, the H and the halogens
  make a valence the atom has (PCl3 and SiCl4 are molecules);
- an N or a P written with one group it carries, its other bonds the
  drawing's - an N in a ring with its protecting group: NBoc, NMOM, NTs,
  NMe, NBz - the group's name of two letters
  or more; drawn on a bond's left (BocN, MOMN) it is read turned round, as
  any label is. Every bond to such a label is the atom's;
- an atom written with its H, if it has any, and then the groups it
  carries, each one Meno names - its own, the user's, or one behind O, S
  or NH - its other bonds the drawing's, as a ring's atom has two, or one
  double bond (CH3CH=CHPh: the H written is kept): SiHCOOH
  (or SiH(COOH)) an Si with an H and a carboxy group, SiMeOMe an Si with a
  methyl and a methoxy, CHCO2Me a CH with a methoxycarbonyl, NCO2Me an N
  with one (the maintainer, 2026-10-18: a ring's SiHCOOH was read as
  nothing, its letters then as S and I). By rule: an atom that is no
  metal and takes three bonds or more (its valence as formulas read it),
  carrying exactly as many - its H and its groups together - as fill its
  valence but two bonds: an Si's or a C's two, an N's or a P's one; BH2Ph
  and CH2CO2Me are read as they were, whole. It is read the same on a
  chain's atom, comes after every other reading - what reads otherwise is
  read so - and is no part of a formula: BPh4 is still an anion. (On an
  atom that has bonds it comes before a whole molecule's: below, *A label
  on its bonds*.) A group that begins with a prefix is one here too: NiPr
  is N and iPr, PtBu P and tBu, BiPr B and iPr, for an atom written with a
  group has one group and a metal with one alkyl on it is written by
  nobody - NiMe, PtPh and PtMe2 stay the metals', and NiPr2 is N(iPr)2. An
  O or an S right after a P or an As is its =O or =S in brackets, P(O)Ph,
  before a group in brackets, PO(Me), and in no brackets before an N or an
  O, PONMe2, POOMe; and so is an O between a P and an aryl, POPh. Before an
  alkyl it is the ester's, POMe, POEt, POBn, PSMe, as it has been read all
  along, the alkyl named or written out, POCH3; and so it is in PSPh and
  AsOPh, and before a name written with its O, a protecting group's or an
  acyl's: POTBS, POAc;
- an O or an S with an alkali metal on it - ONa, OK, SLi - an ion pair, as
  NaOMe's sodium is bound;
- a substituted aryl group (`src/lib/chem/substitutedAryl.ts`): positions,
  a multiplying prefix (di, tri, tetra, penta) and a substituent before Ph,
  Bz (benzoyl) or Bn - 2,6-diMeBz, 4-MeO-3-NO2Ph, p-ClBn - or before the
  ring written as a formula, with their counts - 4-MeOC6H4, 2,6-Me2C6H3,
  3,5-(CF3)2C6H3. The substituents are Me, Et, iPr, t-Bu, Ph, F, Cl, Br,
  I, CF3, OMe, OEt, OCF3, OH, OAc, OBn, NO2, CN, NH2, NMe2, NHAc, SMe, Ac
  and CO2Me, each either way round (MeO, OMe). Positions must lie on the
  ring (2 to 6, o-, m-, p-), once each; counts must match them, and a
  formula's hydrogens make up the rest;
- last, a condensed formula (`src/lib/chem/chain.ts`; the maintainer,
  2026-10-10): a label that, with an H put before it, makes a whole
  molecule - closed-shell, each atom at a valence it has - is that
  molecule without the H, bound where the H was: OCH3 (HOCH3), CH2OH,
  CH2Ph, COMe (HCOMe), CO2CH3, OCOMe, SO2Me, CONHMe, COCl, OCHF2,
  CH(CH3)2, NO (HNO). It is read left to right as such a formula is
  written: the first atom is the one bound; an element's H follow it; a
  group or a halogen hangs on the atom before it; an O or an S is either
  =O on the atom before it or the chain's next atom - =O tried first,
  whichever leaves every atom at a valence it has (C 4, N 3, O 2; S 2, 4
  or 6; P 3 or 5), but never an O that an H is written right after: the H
  is that O's, as in CO2H, so SO2H is a sulfinic acid, S(=O)OH, not
  S(=O)2H; what parentheses hold, with its count, hangs on the
  atom before them - an O or an S alone in them an =O, as one unbracketed
  may be (C(O)NMe2, C(O)OMe, C(O)NiPr2), a group alone in them as it is
  unbracketed (N(iPr)2), a group with a hyphen in its own name too
  (N(t-Bu)2, N(i-Pr)2: a hyphen between a letter and the rest of a name
  is no charge). SiPr and SiBu that end the label, or what parentheses
  hold, are an S and iPr or iBu, as SiPr alone is: COSiPr is a
  thioester; SiPr3 is the silicon's. O's with H's written after them are
  an acid's:
  each H on an O of its own, the rest =O (CO2H, SO3H, SO2H S(=O)OH, PO3H2
  P(=O)(OH)2), never on the atom they hang on (the maintainer,
  2026-10-17). D is deuterium wherever an H could stand, an atom of its
  own written as hydrogen of mass 2 (CD3, OD, ND2, OCD3; a file gives it
  `M  ISO`). O to O and S to S are bonded only where the label says so:
  written out, OO is a peroxide's and SS a disulfide's (OOH, OOtBu, SSMe;
  an S=S only in brackets, S(S)Me), and a count of them is one only behind
  a carbon that takes no more of them otherwise (CO3H, a peracid; CH2O2H).
  A label that begins with a count of them - O2Me, O3H, S2Me - is none,
  but for the group a label turned round letter by letter names, its O's
  before the atom they are on: O2SPh is SO2Ph, the sulfone, O3SMe and
  OO2SMe OSO2Me, the sulfonate, O2NO the nitrate, O2PPh2 OP(O)Ph2. (OSPh,
  with one O, is what it says, O bonded, a sulfenate; the sulfoxide is
  SOPh.) Two O written one after the other on an S are its =O and the
  chain's next atom, as on a C: SOOMe is S(=O)OMe, COOMe C(=O)OMe. An =O
  is read so on C, N, P, As, S and Se, on no Si, Sn or B; an S or an Se
  takes it right after itself (SO2Me, no SMeO2), and has more bonds than
  two only for it, or all to halogens (SF5). CO and CH2 are
  none, nor anything with a charge; Cp is in none. A reagent this reads as the same molecule leaves the
  dictionary: (COCl)2, oxalyl chloride, is read so now.

**A label on its bonds** (`src/lib/chem/labelOnBonds.ts`). The rules above
say what letters stand for alone. On an atom that has bonds the label is
the part of the structure that is bonded there, and the bonds it takes
are the bonds drawn. It is written to a file so, and read so in every
place (*Copy as SMILES*, the formula, *Expand abbreviation*, 3D):

| Label | Alone | On its bonds |
|---|---|---|
| A group: OMe, CO2H, CHO, NBoc | the group, an H where its bond would be | the group, its H's as they are written |
| An atom with what it carries: CHOH, CHOMe, CHNH2, CHF, C(OH)Me, CMe2, CF2, SiMe2, NOH, CO, SO, SO2 | words, its two bonds not drawn: CHOH is no formaldehyde, which is HCHO | the atom and what hangs on it, between two bonds or on a double one |
| A piece of a chain, both ends open: OCH2O, OCH2CH2O, CH2OCH2, C(O)O, CO2, CONH, SO2NH, O(CH2)3O | a formula, or words | between two atoms, by a single bond to each: its first atom on the bond at the label's left, its last on the one at its right. One not the same from both ends, with no bond on one of its sides, is words; so is any on one bond, and OCO, which can be read two ways |
| A P or an As with an O or an S after it: PO2H, POOH, PO2Me, POPh, POCl, PONH2, PS2H, AsO2H | a formula, or words | its =O or =S, and an OH, an SH or the group on it: P(=O)OH, P(=O)OMe, P(=O)Ph, P(=O)Cl |
| A salt of a group's acid: CO2Na, COONa, SO3K, PO3Na2, CO2Ag, OAg | a metal's formula (CO2Na, PO3Na2), or words | the group's anion, its metals beside it as ions |
| An onium's salt, its anion written last: PPh3Br, PPh3OTf, NMe3I, NH3Cl, NMe2HCl, SMe2BF4, N2BF4, CH2PPh3Br | words | on one bond, not to a metal: the N+, P+ or As+ with its three groups, the S+ or Se+ with its two, or the diazonium, and the anion beside it as its ion. The anions are Cl, Br, I, a sulfonate (OTf, OTs, OMs), OAc, OCOCF3, NTf2, BF4, PF6, AsF6, SbF6, ClO4, NO3, HSO4, BPh4 and B(C6F5)4, and F and OH on an N. PCl4, PPh2Cl2, PPh3F and PPh3OH keep five bonds; with too few groups for a cation (NMe2Cl, PPh2Cl) the label is words |
| A P's two O and two H: PO2H2, OPO2H2 | the group, an H where its bond would be | a phosphinic acid's, P(=O)(H)OH; P(OH)2 is as it is written |
| 9-BBN | the reagent | on a carbon, the group, its B in the place of its H |
| A whole molecule: MeOH, THF, NH3, PPh3, BF3 | the molecule | on a metal, by an arrow, or between boron and a donor: the molecule, all its H kept, bound by its one donor atom; on a double bond PPh3, PH3 and SMe2 are an ylide's; elsewhere words |
| CO on one bond to a metal | - | carbon monoxide |

An O or an S written before a metal is what is bonded: OAg is an alkoxide's
silver, OCu is words, never the metal on the carbon with the O doubly
bonded to it; and ONp, named whole, is 4-nitrophenoxy. And a label typed as on a bond's left is never a name
it spells backwards: DOC is no COD.

A charge set at a label is on the atom bonded there, and changes the bonds
it takes as it does an element's: NMe3, PPh3 and py with a + take one,
SMe2 one, NMe2 two or a double one, BF3 with a - one. On a metal the label
is what it is there without the charge, no H gained or lost: H3N+-Pt2- is
written with a plain bond, and the - of Cp is on one of its carbons. The
- of an acid's group written without its H - CO2, SO3, PO3H, PO3 with two
- is on its O. Where more of a chain stands before the group the charge is
written after, it is on that group, as it would be there alone, and never
on one before it, in brackets or not: CH(OH)CO2 with a - is a carboxylate
with its alcohol, CH(OH)PO3 with two - a phosphonate, CH2NMe3 with a + an
ammonium, CH2S with a - a thiolate (`chargedEnd`). A group in brackets may
have its own: CH(NH3+)CO2-. So too the O- of a salt: CH(OH)PO3Na2. Where
the rest is no chain Meno reads - C6H4CO2-, (CH2)2SO3- - the label is words.
A group with a charge of its own (NO2) takes no other.
N2 with a + - N2+ typed - is the diazonium, its one charge on the N bonded;
N2 without it, and either bonded to nothing, are words.

A charge written last in the letters - NMe3+, SO3-, CO2-, PO3(2-) - is that
same charge, wherever it leaves the label just the bonds drawn: choline
with NMe3+ typed at its end is written out whole in a SMILES, a formula, a
file and 3D. Elsewhere the sign is no charge and the label is words: NMe2+
on one bond, Ph-, CO2- between two atoms. A name the dictionary has with
its sign (OTf-, BF4-) is that ion, bonded to nothing.

A label bonded to nothing is the molecule its name is, or its group with an
H where it would be attached. NO and NO2 are nitric oxide and nitrogen
dioxide there, each with one electron unpaired and no H; CO, CO2, SO2, SO3,
N2O, N2, O2, CS2, N2H4 and NH2OH, and those two written NH2NH2, H2NNH2 and H2NOH, are those molecules, SO2 a sulfonyl and CO a carbonyl on their
bonds only (`lib/chem/labelOnBonds` `moleculeAlone`); NO2 with a charge,
and NO with a +, are words. NOCl, NOBr and NOF are the nitrosyl halides,
O=N-X, and never what their letters in a row would be as a SMILES,
H2N-O-X (`formulaAlone`). IMes, SIMes, IPr and SIPr are the free carbene,
its pair its own and no H on that carbon.

What does not fit is not written as something else. A label with fewer
bonds than it takes (CHOH at an end), a molecule on a carbon, and a
molecule with more than one donor on a metal (DMSO, DMF) are words: a star
in the file, with the label as its alias. A label with more bonds than it
takes is written as drawn, its H's kept, and is marked on the page.
A label of one element and its H (NH, CH2, OH) is that element, its H's
from its bonds. A group the dictionary reads that takes two bonds and has
one (NMe, NBoc, CHPh at an end) is written as it is read, and marked on the
page.

No row of O's or S's is read that the chemist did not write as one: OOH,
OOtBu and SSMe are, and CHO2H, CHO3H, BO2H, PO3H and PO2Cl between two
bonds are words, never a peroxide.

**Ligands and complexes** (`src/lib/chem/ligands.ts`). The ligands of
transition-metal chemistry are known by their labels, each the molecule it
is, in SMILES, its donor atoms marked by atom class ([P:1], [P:2] for a
chelating diphosphine; several atoms of one class for a pi system bound
through all of them): phosphines, arsines and phosphites (PPh3, PCy3,
P(t-Bu)3, P(o-Tol)3, TFP, AsPh3 ...), Buchwald's biaryl phosphines
(XPhos, SPhos, RuPhos, BrettPhos, tBuXPhos, DavePhos, JohnPhos, and the
less common CyJohnPhos, MePhos, tBuMePhos, tBuDavePhos, PhDavePhos, CPhos,
tBuBrettPhos, AdBrettPhos, RockPhos, Me4tBuXPhos, EPhos, GPhos, sSPhos),
chelating diphosphines
(dppm to dppb, dppf, BINAP, SEGPHOS, DTBM-SEGPHOS, Xantphos, DPEphos), N
donors (bpy, dtbpy, phen, py, TMEDA, en, MeCN), chiral diamines (DPEN,
TsDPEN, DACH), salen, N-heterocyclic carbenes (IPr, IMes, SIPr, SIMes), pi
ligands (cod, nbd, dba, p-cymene, Cp*, dvtms), acac and THF; and, in a
complex's formula only, CO, H2O, NH3, Cp (η⁵), allyl (η³) and the
alkylidenes =CHPh and =CH2, bound by a double bond. A label bonded to a
metal binds it as the ligand does when it is expanded or written out: a
neutral donor by a coordination bond from it (drawn, as before, as a plain
line), an anionic one (acac's O, TsDPEN's sulfonamide N) by a bond, a pi
system by a haptic bond to the star at its centre. Where it binds, it is
neutral, its charge left to the bond drawn (acac's O, Cp*'s ring, dppf's
iron and rings), and the odd carbon of a pi system there - a ring's fifth,
an allyl's end - gives its electron to the bond: it has no radical's mark,
as one drawn there by hand has none (a Cp* bound to nothing is a radical,
and is marked; one on an atom that is no metal is the group bound by its sp3
carbon, docs/EDITOR-2D.md); a charge apart from where it binds is the ligand's own
and kept: sSPhos is written with its sulfonate's O- and its Na+. A chiral ligand is
given as one enantiomer, and named as one by its descriptor:
(S,S)-DPEN, (R,R)-DPEN (see *Configurations* below). Each ligand's formula,
and that each of its ring bonds is in a ring of five or six (cod's of
eight), is checked in the tests.

A complex's formula is read as the structure it stands for - Pd(PPh3)4,
PdCl2(dppf), Pd2(dba)3, Pd(OAc)2, Cp2ZrCl2, [Ir(cod)Cl]2, [Rh(cod)2]BF4,
Mo(CO)6 - from its metals (the d block and the lanthanides), its ligands in
parentheses or not, halides, hydrides and groups bound by one bond (OAc,
OTf, Me), a part in brackets made as many times as its count, and the
counter-anions after it, each leaving a positive charge on the part's
metal: read by rule as a salt's anion is (BF4, PF6, SbF6, AsF6, BPh4,
ClO4, NO3; see below), or BArF (BArF24, BArF4), which names its aryl groups by no
formula, from a list. A part in brackets with its charge behind them is that ion alone:
[Ru(bpy)3]2+, [PtCl4]2-, [Rh(cod)2]+, the charge typed as 2+, ^2+ or +2
(`src/lib/chem/formula.ts` `chargedBrackets`) and left on the metal, where
a counter-ion leaves it. An ion of several metals, [Re2Cl8]2-, stays a
label, its formula and charge known: which metal has the charge the formula
does not say. A counter-anion may stand in the brackets with the rest, or in
brackets of its own: [Cu(MeCN)4(PF6)] and [Cu(MeCN)4][PF6] are
[Cu(MeCN)4]PF6, where the anion is one that stands apart from a metal - a
centre with fluorines or aryls alone round it (BF4, PF6, SbF6, BPh4,
BArF). Another anion in the brackets, a perchlorate, a nitrate or a
borohydride, may be bound to the metal: the formula stays a label, its atoms
known ([Cu(phen)(NO3)2]); behind them it is an ion ([Cu(py)4](NO3)2). A
hydroxide in a transition metal's brackets is on the metal, K2[OsO2(OH)4],
[Pt(OH)6]2-, and bridges two as a methoxide does ([Rh(cod)(OH)]2); with no
brackets written it is where the formula is a metal's hydroxide and nothing
else, as many as the metal takes (Cu(OH)2, Al(OH)3), and beside other groups
the formula does not say, and is not read. An
anion with its charge left out, [AlCl4], is no neutral compound: it stays
words.

So does a metal with more groups by one bond than any compound of it has
(`src/lib/chem/metalStates.ts` `chargeLeftOut`): ZnCl4, [FeCl4], AlF6 and
[Al(OMe)4] are each an ion's formula with the charge left out, not a neutral
compound, and stay a label, their atoms known. So does a metal with nothing
on it but a number of chlorides, bromides, iodides, cyanides or thiocyanates
that only an ion of it has, though as many fluorides may make a compound of
it: PdCl4, PtCl6, IrCl6, AuCl4, Au(CN)2, AgCl2, where PdF4, PtF6 and PtCl4
are compounds. In square brackets by itself,
so does a metal with groups alone and of no usual state, one of four on
palladium or platinum, [PdCl4], [PtCl4], and one of two halides, cyanides or
groups bound by a carbon on copper, a cuprate(I)'s, [CuCl2], [Cu(CN)2],
[CuMe2]: PtCl4 and CuCl2 with no brackets are the chlorides. Written with the charge, or behind its cations, each is drawn
([ZnCl4]2-, K2[PdCl4]). An ion of a metal and nitrates alone, [Ce(NO3)6]2-,
is a label with its atoms and its charge known, for a nitrate may be bound by
one O or by two; the cerium's ammonium salt is in the dictionary.

As it stands on a bottle, a formula has no brackets about its ion. An anion
that stands apart from a metal makes what is written before it an ion all the
same: Cu(MeCN)4PF6, Rh(cod)2BF4 and Pd(MeCN)4(BF4)2 are [Cu(MeCN)4]PF6,
[Rh(cod)2]BF4 and [Pd(MeCN)4](BF4)2, where a ligand is on the one metal and
the anions are no more than the charge the metal may have (`usualStates`).
Behind brackets, a triflate, a sulfonate like it or a triflimide is a
counter-anion as a halide is ([Cu(MeCN)4]OTf, [Rh(cod)2]OTf); with none
written it is bonded to the metal, as it may be (Cu(MeCN)4OTf), and so it is
where the metal in the brackets has a single donor: [Au(PPh3)]NTf2 is
Au(PPh3)NTf2, gold(I) with two. A halide is too, where that donor is a
ligand: [Au(PPh3)]Cl is AuCl(PPh3), and [Au(PPh3)]BF4 stays the two ions.
So are the halides behind a metal whose compounds are flat squares and that
has room for them beside its neutral ligands, one on rhodium(I) and
iridium(I), two on palladium(II) and platinum(II) (`metalStates`
`roomForHalides`): [Rh(cod)]Cl is RhCl(cod), [Rh(PPh3)3]Cl is RhCl(PPh3)3 and
[Pd(dppe)]Cl2 is PdCl2(dppe), while [Rh(cod)2]Cl and [Pt(NH3)4]Cl2, with four
donors there, are salts. With three there is room for one: [Pt(NH3)3]Cl2 is
[PtCl(NH3)3]Cl. Where it does not say which isomer that is,
[Pt(NH3)2]Cl2, the formula stays a label, its atoms known. TFA
on a metal is its trifluoroacetate, not
the acid: Pd(TFA)2, bonded as Pd(OAc)2 is; so is a carboxylate written from
its O, Pd(O2CCF3)2, Cu(O2CMe)2. Dimethyl sulfoxide is on platinum by its S,
cis-PtCl2(DMSO)2; on another metal it may be by its O, and the formula stays
a label, its atoms known (RuCl2(DMSO)4).

What is written before a formula of how its ligands lie is kept where it says all of
it - trans-[Co(en)2Cl2]+, two alike with two chelates each the same from
either end; and cis or trans of four donors, each a ligand of its own, two of
them alike, which the word is of: cis-PtCl2(NH3)2, trans-IrCl(CO)(PPh3)2 -
and else the formula stays a label (cis-[Co(en)2Cl2]+ is two mirror images;
trans-PtCl(NH3)3 says nothing). The dictionary's layout, to which four such
ligands are alike, has two of them change places where it set them otherwise,
each turned about the metal with all it carries
(`src/lib/chem/abbreviationPlace.ts` `donorsSetAcross`); from there on the
drawing says its isomer as one of a SMILES with @SP1 or @SP2 does.

Any other ion in brackets with its charge behind them (`src/lib/chem/ions.ts`)
is read by the rules a salt's anion is: [BF4]-, [PF6]-, [AlCl4]-, [SiF6]2-;
an ammonium, a phosphonium, an oxonium or a sulfonium with as many hydrogens
and groups as it takes, [NH4]+, [NBu4]+, its centre written first or last
([Bu4N]+); a carbon with three aryls, [Ph3C]+; nitrosonium and nitronium,
[NO]+ and [NO2]+; and a metal's oxoanion, MO4 with one
O- for each charge, no metal past its highest oxidation state ([MnO4]-,
[RuO4]-, [CrO4]2-), and M2O7 of chromium, molybdenum and tungsten, its two
MO3 joined by an O ([Cr2O7]2-). A salt with its cations first - alkali
metals and such ammoniums, in brackets, in parentheses or bare - is those
ions, its anion of the charge the cations leave it: [NBu4][PF6], K2[PtCl4],
K4[Fe(CN)6], K3[Fe(CN)6], NH4PF6, K2Cr2O7; of a complex anion with no
brackets about it only where one metal has halides or cyanides alone
(Na2PdCl4, K2PtCl4). One of the cations of one charge beside an anion that is
never bound needs no brackets at all: Bu4NPF6, Ph3CBF4, NOBF4 (`cationApart`).
Nor does an ammonium, a phosphonium or an arsonium of four parts beside a
halide, Ph4PBr, PPh4Cl; a halide on any other such cation is bound to it
(Ph3CCl, NOCl), and with brackets about the cation nothing is read.
Where the charges do not come out even, nothing is read.

Nothing of a formula is left out of what it is read as. Every reading made by
rule - a complex, a salt, an adduct, a condensed formula - is counted against
its label once, in one place (`src/lib/chem/formulaWhole.ts` `holdsFormula`,
asked by `abbreviations.ts` `composedOf`): the label is taken apart by itself
into the names the dictionary has and the elements, each as often as it is
written, and one way of doing so has to come to the structure's own atoms,
hydrogens among them, and its charge. A reading that does not is none, and
the label stays the words it is.

A label of a main-group metal of groups 1, 2 and 13 (Li to Cs, Be
to Ba, Al to Tl) with the halides or groups written on it, which reads as
nothing else, is read the same way: MgBr, BrMg and AlCl2 on a carbon are
the metal bonded there, with its halides (a Grignard reagent's C-Mg-Br,
an organoaluminium's C-AlCl2), as PdCl on a carbon is. MeMgBr and n-BuLi
read as the formulas they are, their bonds drawn; MgBr2 and CaCl2 alone as
their ions (below), and on a bond as the metal with its halides on it. Not tin, lead nor bismuth;
and a metal written with L, Ln or X (LnPd, L2Mg, MgX), ligands not
stated, reads as nothing yet. A ligand written as an anion (Cp⁻, Cp*⁻) leaves its charge on the
metal, so that the whole is as charged as the formula says. An O with
its count, or before a halide, a bracket or the end of the formula, is an
oxo, bound to its metal by a double bond: MoO2Cl2 and CrO2Cl2 are two M=O
and two M-Cl, UO2Cl2 is uranyl's O=U=O with two chlorides, WOCl4, VOCl3,
VO(acac)2, MeReO3 and ReO3Me - each element written with its count, as an
inorganic formula is, never a group read across it; an O that begins a
group (OAc, OTf, OiPr, a carboxylate's O2C) is the group's, and a μ-O
is bound to each metal it bridges by a single bond. A part with an oxo
made twice ([MoO2Cl2]2) is bridged by its halide, its oxo M=O on each
metal. A part of several metals with an oxo not marked μ is not
read (Re2O7: which O bridge, the formula does not say). A ligand in
brackets may have its descriptor: RuCl[(S,S)-TsDPEN](p-cymene),
RuCl2[(S)-BINAP][(S,S)-DPEN]. Where one part
has several metals, how they are held together is taken from what is known
of the compound: four carboxylates and two metals of the kinds that make
such compounds - Mo2(OAc)4, Cr2(OAc)4(H2O)2, Rh2(OAc)4, Cu2(OAc)4(H2O)2,
and [Rh(OAc)2]2, the same written otherwise - each carboxylate on both
metals, with a quadruple bond between two Mo or Cr, a single one between
two Rh and none between two Cu; the halides Al2X6, Ga2X6, Fe2Cl6 and
Au2Cl6, two of them on both metals; Mn2(CO)10, Tc2(CO)10 and Re2(CO)10,
two M(CO)5 joined by a bond. A part of one metal made twice is bridged by
its halide, [Rh(cod)Cl]2, or by its carboxylate, each on both metals by
one O each: [Pd(OAc)(ppy)]2, [Rh(cod)(OAc)]2. Of any other - Pd2(dba)3, Fe3(CO)12,
Pd3(OAc)6, Ru2(OAc)4Cl - a formula does not say which ligands bridge: its
ligands are shared among the metals in turn to count its atoms and
electrons by, and it stays a label, its formula known, never drawn out as
so many compounds nor written into a file as them. Unless it marks one
with μ (IUPAC's mark for a bridging ligand): a bridging ligand's donors are
bound to the metals in turn - Karstedt's Pt2(dvtms)2(μ-dvtms) - and a
bridging halide or group to each of them. A part of one metal with a
halide or a group on it, in brackets and made twice with no counter-anion
- [Ir(cod)Cl]2, [RhCl(cod)]2, [RuCl2(p-cymene)]2, [Pd(allyl)Cl]2,
[Rh(cod)OMe]2 - is the dimer they bridge, as such dimers are: each part's
first halide (or group) is bound to the other part's metal as well. One
with a hydride on it, made six times - [CuH(PPh3)]6, Stryker's reagent -
is the octahedral cluster such hydrides make: the metals its corners, in
contact along its twelve edges (drawn dashed), each part's hydride
bridging an edge from its metal (μ2-H): the edges of two opposite faces,
as neutron diffraction places them (Bennett et al., Inorg. Chem. 2014,
53, 2963, Figure 1). A
complex written out is V3000,
its coordination bonds needing it. Expanded on the canvas it is laid out
by Meno's engine, which is not yet made for coordination compounds: the
drawing of a large complex is crowded.

**Reagents** (`src/lib/chem/reagents.ts`). The reagents, catalysts and
solvents written over reaction arrows are known by their labels, each the
whole molecule it is, so that a scheme's conditions are structures too:
oxidants (DMP, IBX, PIDA, TEMPO, PCC, TPAP, NMO, mCPBA, DDQ, Oxone, OsO4
...), reductants (LAH, STAB, DIBAL, L-Selectride, 9-BBN, B2pin2, TIS ...),
bases (DBU, DMAP, DIPEA, TEA, LDA, LiHMDS ...), acids (TFA, PTSA,
CSA, PPTS), coupling reagents (DCC, EDC, HATU, COMU, PyBOP, T3P, DPPA, DEAD
...), halogenating and fluorinating ones (NBS, Selectfluor, NFSI, DAST,
Togni I and II ...), electrophiles (TFAA, Comins' reagent, Meerwein's salt
...), organometallic reagents and metal catalysts (Tebbe, Petasis,
Schwartz, Stryker; Grubbs I to III, Hoveyda–Grubbs I and II, Schrock,
Wilkinson, Vaska, Crabtree, PEPPSI-IPr, Jacobsen, Karstedt and Krische's
π-allyliridium C,O-benzoate; ferrocene), organocatalysts and chiral reagents (proline,
MacMillan's, Hayashi–Jørgensen, CBS, Shi's ketone), solvents (DMF, DMSO,
NMP, DCM, dioxane, toluene ...), the plain alkanes to icosane (methane by its
formula, CH4) and named reagents (Burgess, Martin's
sulfurane, Lawesson's, Bestmann–Ohira, TBAF) and platinum's drugs
(cisplatin, carboplatin, oxaliplatin; transplatin beside them). Where a
name says which donors lie across a metal - cisplatin's chlorides side by
side, transplatin's and Vaska's phosphines across - the complex has it
(`across`). Each is written in SMILES - a
salt as its ions after dots - or, a metal's complex, as its formula, read
as complexes are, from Meno's ligands and any of its own (Hoveyda's
chelating benzylidene; Krische's 3-nitrobenzoate, as the catalyst is sold,
bound by its carboxylate and the ortho carbon away from the nitro group).
The tests check each one's formula against its name. Its labels may be
written with an apostrophe or a dash either way (Comins' or Comins’,
Hoveyda-Grubbs or Hoveyda–Grubbs). A reagent's name is one unit of a label,
its digits not counts (T3P, 9-BBN); a formula's are (NaBH4, B2pin2).

**Short names** (`src/lib/chem/shortNames.ts`) are a part of that list too:
the letters of journals' lists of standard abbreviations for a whole compound
(EDTA, AIBN, CSI, HCTU), the solvents of spectra (DMSO-d6, (CD3)2SO, C6D6) and
reagents by who made them (Meldrum's acid, Koser's reagent). Each has the
structure its systematic name is read as, but for the few whose name Meno does
not read, which the test lists; a salt is its ions, and a hand the name does
not say is none (MTPA; (R)-MTPA has it). `SHORT_FOR` has the letters for a
compound listed by another label, read where a name is and no label on the
page (ACN; THP, a group there). `ALSO_MEANT` has the other compound of letters
two are called by, offered second where they are typed: TEA is triethylamine,
then triethanolamine. Letters of more compounds than that, or that leave an
isomer open, are none: TPP, TBAC.

**Common compounds** (`src/lib/chem/commonCompounds.ts`) are the last part
of that list, and of Settings › Dictionary: a hundred and fifty known to
every chemist by one name - the common fatty and dicarboxylic acids,
benzocaine, menthol, cholesterol, caffeine, the amino acids, the bases of
nucleic acids, the simple arenes, phenols, ketones and heterocycles. Each is
a name, its SMILES and any other name it goes by, written from what the name
means and from no list of another's. A double bond has the geometry the name
has (oleic acid is Z). A name of one enantiomer is that one - menthol is
(1R,2S,5R), nicotine and naproxen are S, cholesterol all eight centres
(`plain`) -, and one of either or both has no configuration until a
descriptor says which: ibuprofen, (S)-ibuprofen; alanine, L-alanine. A name
that means several compounds is not in it: glucose, a chain or either of two
rings; cresol, whose three have their own; benzoquinone. A name of the
chemist's own goes before all of these, in the field, pasted and on an
atom's label: a template's, in any capitals, and an abbreviation's, where
smart labels read it (menthol, of their Menthol: `ownForCompound`). So any of
these names may be given to either. To add one: its row,
and in `chem/commonCompounds.test.ts` its formula and each centre's R or S
and double bond's E or Z, written by hand and read back from its drawing.

The list holds only what no rule reads: Ac2O, Boc2O, Tf2O, TfOH, TsOH,
HOBt, KOt-Bu, NaH, EtOAc, NaBH4, LiAlH4, NaIO4 and K2CO3 are read by rule
(below), not listed - and the tests check that no name in it is read by
rule as the same molecule.
Settings › Dictionary shows every entry of it, Meno's groups and
ligands (by family, the Buchwald ligands one of them), the counter-anion
no rule reads (BArF), and Buchwald's precatalysts by generation - what
each label is, drawn as it comes near the view of the page it scrolls in,
those in view first, each in a box of its size from the first; a picture
once drawn is kept while Meno runs, so the page opened again shows each as
it was, drawing none and moving nothing; how labels are read is
documented here, not there. Its search narrows the user's own as it does
Meno's, by one rule (`SettingsPanel/dictionarySearch` `finds`): what is
typed within a label, another way it is written, its name or its SMILES,
capitals or not. One being changed stays while it is, whatever is typed,
and one saved that the search does not find lets the search go, so that it
is seen. The templates under them (docs/EDITOR-2D.md, *Templates*) are
narrowed alike, by their names.

Read by rule, besides, as whole molecules:

- a simple formula (`src/lib/chem/condensed.ts`): read into groups and
  elements with their counts, it is a molecule where one atom of valence
  two or more has as many groups and univalent atoms as its valence - Et3N,
  i-Pr2NEt, MeMgBr, Bu3SnH, CH2Cl2, MeOH, Ac2O, (Boc)2O - or two univalent
  parts are joined - n-BuLi, TMSCl, TBSOTf, Fmoc-OSu, HCl. D in it is
  deuterium, an atom of hydrogen of mass 2, wherever an H could stand
  (CDCl3, CD2Cl2, D2O, NaBD4), its molecular formula written with D
  after H (CDCl3). Sodium and
  potassium are bound as ions, lithium so but to carbon: NaOMe is Na⁺ and
  MeO⁻, NaN3 Na⁺ and azide, n-BuLi keeps its C-Li bond. A metal of group 2
  but beryllium, with two halides and nothing else, is its ion and theirs - CaCl2, MgBr2: Ca²⁺ and two
  Cl⁻ -, as a SMILES Meno proposes for it writes it; and so is one with one
  group twice, bound by an atom that is no carbon (Mg(OTf)2, Mg(OMe)2), with two
  hydroxides (Mg(OH)2, Ca(OH)2), or with an oxide or a sulfide (MgO, CaO). On
  a bond (MgBr2 or Mg(OTf)2 on a ketone's O) it has its anions on it
  (`anionsOnMetal`). KHF2 is K⁺, F⁻ and the HF that the fluoride holds.
  BeCl2, Be(OH)2, MeMgBr, and any other metal's halide (ZnCl2, AlCl3, FeCl3,
  CuI, and tin's of two and of four, SnCl2 and SnCl4), have their bonds;
  germanium and lead have two halides as tin has (GeCl2, PbI2), and each of
  the three two groups by an O (Pb(OAc)2, Sn(OTf)2) or an oxide (PbO). Ca(Cl)Cl
  drawn with its bonds stays drawn so, and is another compound to *Duplicates*
  than the ions, as Na-Cl drawn is than NaCl. A label with a bond
  left free (OMe, NMe2, CH2Br) is no such formula, and stays a group;
- a salt (`src/lib/chem/formula.ts`): alkali metals, and the rest an anion
  of as many charges - NaBH4, LiAlH4, NaBH(OAc)3, NaBF4, NaIO4, NaClO2,
  CF3SO2Na, K2CO3, NaHCO3, K3PO4. An anion has one centre, and round it
  oxygens, hydrogens and parts bound by one bond. With no oxygen, it is an
  ate anion: a centre with no lone pair left at a valence of its own takes
  one part more and the charge (BF4⁻, PF6⁻, SbF6⁻, BPh4⁻, BH4⁻, AlH4⁻).
  With oxygens, they are bound by double bonds but one for each charge,
  which carries it, and one for each hydrogen, which is theirs (ClO4⁻,
  IO4⁻, CO3²⁻, HCO3⁻) - as many bonds as a valence of the centre's own:
  below the second row P(V), S(IV) and S(VI), Cl(I) to Cl(VII) too, and in
  it no more than four bonds - nitrate keeping to four by a charge of its
  own, N⁺ with one N=O and two O⁻ (NaNO3, KNO3). A group in parentheses
  is one part, as counted: NaBH(OAc)3, and Pb(OAc)4 as a molecule;
- a metal's salt of one oxoanion - a metal of groups 2, 12 or 13, tin,
  lead, bismuth or a transition metal, its count, then the anion, in
  brackets with its count or bare: AgNO3, Cu(NO3)2, Mg(ClO4)2, CuSO4,
  Fe2(SO4)3, Ag2CO3, Ca3(PO4)2 - is read as its ions, before a
  complex's formula would read its oxygens across: the anion of the least
  charge its formula makes (NO3⁻, ClO4⁻, SO4²⁻, CO3²⁻, PO4³⁻), and the
  metal's charge as many as balance them, one to four; and so is a metal's
  salt of an anion no metal binds, where the charge is one the metal has:
  AgBF4, AgSbF6, Cu(BF4)2, but no MgBF4
  (`metalSaltStructure`, `src/lib/chem/condensed.ts`). Mercury(I) is the
  Hg2²⁺ ion, its two Hg bonded, each +1 (Hg2(NO3)2, Hg2SO4); Hg(NO3)2 is
  Hg²⁺. HgNO3, mercury(I)'s empirical formula, is left unread: one Hg⁺
  alone is no ion, and the formula does not say the pair. Mercury(I)'s
  halides and its acetate, read as a complex's formula, are X-Hg-Hg-X:
  Hg2Cl2 (calomel) and Hg2(OAc)2 have the Hg-Hg bond, one group on each
  Hg (`complexStructure`, `src/lib/chem/ligands.ts`). A formula that
  one of these readers would read as two O bonded, where the label does
  not write them together (OO, or O2 as a peroxo ligand in brackets), is
  not read: MoO2NO3 is no compound, and read across it would be three
  O-O-N=O. Nor is a metal of oxo groups with an O2 or O3 and then an S, an
  Se or a P in no brackets: MoO2SPh is as well the dioxido's thiolate as
  the sulfinate's, and MoO2(O2SPh)2 says which; typed on an atom, the notice
  names both ways, MoO2(SPh) and Mo(O2SPh). A peroxide or a peracid
  from the tables (H2O2, mCPBA, TBHP) is never such a reading. An oxo formula that would take its metal past its
  highest oxidation state, two for each oxo and one for each other group
  by a single bond (Ti, Zr, Hf +4; V, Nb, Ta +5; Cr, Mo, W +6; Mn, Tc, Re
  +7; Ru, Os +8: MoO3Cl2 would be Mo +8), is not read either. CrO5 is a
  compound, CrO(O2)2 with two peroxo ligands, which the formula's O count
  does not say. Typed as a label, each such formula is
  kept as words, and a notice says that it is not read as written and
  that drawing it gives it its structure; what it would have been read
  as is no structure the chemist wrote, so the notice does not say it.
  A halide (CuCl2), a
  group bound by one bond (AgOTf, Cu(OAc)2) and an oxo (MoO2Cl2) are a
  complex's, as before;
- a metal oxoacid of one of those metals, written HnMOm (H2CrO4, HMnO4,
  HReO4, H2MoO4, H3VO4) or with its hydroxo written out (CrO2(OH)2,
  MoO2(OH)2, ReO3(OH) or ReO3OH, VO(OH)3), is read as the molecule
  (HO)n-M(=O)(m-n): each H on an O of its own, bound to the metal by a
  single bond, the other O oxo by a double bond - before a complex's
  formula would read its H as groups on the metal and every O as oxo.
  H2CrO4 and CrO2(OH)2 are one molecule, Cr(=O)2(OH)2, chromium +6.
  It is read only where the oxidation state the formula gives the metal,
  two for each oxo and one for each hydroxo, is the one listed above for
  it, and with one oxo or more: H2CrO3 (Cr +4) and H2MnO4 (manganic
  acid, Mn +6) are kept as words, with the same notice, never read at a
  state guessed. It is named additively, its ligands in alphabetical
  order - dihydroxidodioxidochromium, hydroxidotrioxidomanganese (IUPAC,
  Nomenclature of Inorganic Chemistry, Recommendations 2005, chapter
  IR-8) (`metalOxoacid`, `src/lib/chem/abbreviations.ts`). A main-group
  acid is no such reading: H2SO4, HNO3, HNO2, H3PO4 and HClO4 are the
  reagent table's, HBF4 and HPF6 a proton and its anion there;
- an ion written alone, a counter-ion set beside a complex or a salt: an
  anion with its charge last, read as one is in a salt (PF6-, BF4-,
  SbF6-, AlCl4-, ClO4-); a group bound by an O or an S with the charge
  there (OTf-, OAc-); any of these in parentheses, counted, an element's
  own ion too ((Cl-)2, two chlorides; Cl- alone is read as an element
  with its charge is); any ion that is read in square brackets, without
  them, its charge written last with its figure (SO42-, SO4 2-, PO43-,
  Cr2O72-, H3O+, Cu(NH3)4 2+), and mercury(I), triiodide, tribromide,
  cyanide, hydroxide and hydrogensulfide; and several with a space
  between, each counted (Na+ Cl-, Ca2+ 2Cl-);
- an adduct of known parts, a middle dot between them, each counted:
  BF3·OEt2, CeCl3·7H2O, EDC·HCl - or a full stop typed in its place,
  between two parts of a formula (Na2SO4.10H2O, BF3.OEt2,
  NaBO3.4H2O), or a hyphen beside a boron's, an aluminium's, a gallium's
  or an indium's three halides, hydrides or groups (BF3-OEt2, Me2S-BH3); a
  number's point (0.5) and a SMILES's dot (CC.O) are none;
- a Buchwald precatalyst named by its phosphine and generation - XPhos Pd
  G2, SPhos-Pd-G3, RuPhos Pd G4 - as its palladacycle: the phosphine, a
  2-aminobiphenyl's carbon and nitrogen, and a chloride (G2) or a mesylate
  (G3; G4's amine N-methylated), the phosphorus across from the nitrogen
  (docs/LAYOUT-2D.md, *A metal with four bonds*).

**Configurations.** A stereocentre in SMILES, @ or @@, is read as the
configuration Meno's layout engine takes (`readSmiles`: its neighbours in
OpenSMILES's order, put in the engine's, the H last). A chiral reagent or
ligand is given as one enantiomer, with the descriptors that name it and
its mirror image: (S,S)-DPEN and (R,R)-DPEN, (1S)-CSA, L- and D-proline,
(R)- and (S)-CBS, (R,R)- and (S,S)-Jacobsen's catalyst. Its label alone
says no configuration, and none is drawn - unless its name is of one
enantiomer (Shi's ketone, made from D-fructose); (±) says none too. One
given no descriptors is one compound whoever writes it - NAD, FAD, FMN,
CoA, SAM - and is drawn with every centre its SMILES says. An
axially chiral one - BINAP, SEGPHOS, DTBM-SEGPHOS, and so Krische's
catalyst and RuCl2[(S)-BINAP][(S,S)-DPEN] - has its axis given with it,
beside its SMILES: the bond C1-C1' (BINAP's), and the
P-bearing carbon at each end, CIP's first, turned as (R) is - M, a
negative torsion between those two. (S) turns it the other way. Written
out, the axis is drawn by one wedge out of an end of it, narrow there, on
the single bond to a neighbour that stands out of the page (or hashes,
behind it), the other ring's in the page, as an atropisomer's wedge is
read (RDKit reads Meno's (R)-BINAP as M and (S)- as P; checked locally).
Clean-up reads it back from that wedge and keeps it (`drawn.ts`); a MOL
file has it as that wedge. Written out, a stereocentre is drawn as Clean-up draws it,
by the same engine: a wedge on a bond out of its rings, its narrow end at
the centre, an H drawn where it has no other way, or - in a cage - the
perspective drawing itself; Clean-up reads the configuration back from it
as the one given (tested). A cage's, shown by its perspective with no
wedge, is written to a MOL or SD file - and copied, and sent to RDKit,
for its R/S and its SMILES and to be made in 3D (`chem/make3d.ts#blocksOf`) -
with a wedge that says it, as any cage Clean-up draws is: on a bond out of
the centre, or - where it has none to take one, or where a wedge on one
would not say it read flat, two of the centre's bonds lying in one line
as the projection left them (epibatidine's C2, its pyridyl straight on
from a bridgehead) - on an explicit H atom added to the file for it, in
the widest gap round the centre, after every atom there is
(`chem/drawing.ts#forFlatReaders`, lib/layout/wedgesForFlat;
docs/EDITOR-2D.md). A label whose group Meno draws so - a sugar's chair, a
cage - is written with that group's wedges too, none on its bond out. Each such wedge is checked by Meno's own reader to say
the configuration the drawing shows; a ring atom's two groups take a wedge
and hashes only where the pair reads so, else the one wedge
(lib/layout/stereo `placeStereo`). The depth itself is
not written, so the cage opens again flat, its configuration wedged. A chair the Projections tool put down is written the
same way (docs/EDITOR-2D.md, *Projections*): its 2D places, wedges for what
its depth says, a z of 0 throughout, never the conformation it is drawn in;
the .meno keeps it as drawn.

**Hydrogens drawn as said.** Where a structure says an atom has more H
than its valence leaves - Bu3SnH's tin, a metal's hydride, LiAlH4's
aluminium - the rest are drawn as atoms; where fewer, it is a radical if
one short (TEMPO's oxygen), and else keeps the valence it has. A carbon at
either end of a coordination or a dative bond is the one lending its pair -
an NHC's or a carbene's, CO's - and the pair is two of its valence, so it
carries no H for it (`molecule.valenceOrder`); any other atom's lent pair
takes none, as before. The valence an atom keeps counts a pair lent to a
metal one at the metal and none at its donor (`molecule.setValenceOrder`),
as a file's own does: `[PdH](Cl)(<-P(C)(C)C)<-P(C)(C)C` has its hydride on the
page, in the SMILES copied, in its formula, its files and its 3D.

**Abbreviations of the user's own** are kept in Settings › Dictionary
(`settings.json`): a label, other ways of writing it, a name, and the
structure as SMILES with a "*" where it is attached, drawn as it is typed.
A group on a canvas can be saved as one too: selected, *Save as
abbreviation…* in its menu takes its structure (written by Meno's own
SMILES writer, `writeSmiles`), and shows the atoms as the new label unless
asked not to. A label of one's own may not be an element's symbol, nor one
that already means something - Meno's but a common compound's name, one put
together by rule, or another of one's own - as IUPAC (GR-2.2) does not accept
either; nor the name of a template of one's own (docs/EDITOR-2D.md,
*Templates*). Once
saved it is known as Meno's own are, and stands behind O, S or NH and in an
ester as a group does, wherever its "*" is written: CC[C@H](*)C is read
there from its "*". One whose configuration no SMILES from there says (an
allene's) stands only by itself.
In a formula - of a metal, or of one element with its groups - an alkenyl's cis or trans is
to the metal or the atom it is on.

A label known any of these ways can be expanded, is counted and written out
whole, and is what RDKit is asked about; one not known is text. Ar is
argon's symbol as well as aryl's (GR-9.2): typed alone, it is argon; drawn
with a bond, which argon never has, it is aryl's - written as a label, a
star atom with its alias, as is any element that forms no bonds (He, Ne)
drawn with one. With a charge it is the element's ion, drawn with a bond
or not: HeH+. Y is yttrium's symbol and a variable's: with one bond and no
charge, in a substituent's place, it stands for a group as X and Z do, and a
file is written with it as a label, a star atom with its alias; alone, with
one bond lent to it by a donor or to a whole ring, with
several bonds, or with a charge (a variable carries none), it is yttrium. A hydrogen bond
counts for none of this. One rule says so (`src/lib/chem/symbolOnBonds.ts`),
and all that reads a drawing's atoms asks it - the file, *Copy as SMILES*, a
formula, R and S, a set's columns, what a plugin is sent, a conversation -
so that such an Ar or Y is read everywhere as an R or X is: "*" in a SMILES,
no formula, and no rank of argon's or yttrium's. The groups
named as an element is - Ac (acetyl), Pr (propyl), Ts (tosyl), Fm
(fluorenylmethyl), At (HOAt's) - are the groups (the maintainer,
2026-10-10): typed, or written by Clean-up, the atom holds the group
(`abbrev`), drawn as a label, written out whole and expanded as any
abbreviation is; typed with more - AcH, Ac+ - it is the element. So is
one read from a page's figure. The atom that holds the group is read as
the group everywhere - the layout, identity, a metal's tests - and never as
the element; the same symbol with nothing held - a file's element column,
a SMILES's [Pr], 3D - is the element: PrCl3 from a file is
praseodymium's chloride (chem/drawing `readAs`; the maintainer's choice,
2026-11-16). A drawing saved before this, with Pr typed and nothing held,
opens as praseodymium: type Pr again. Settings ›
Abbreviations shows Meno's list, each drawn as what it stands for.

A bond that came from a file as one of these becomes an ordinary bond once
its order or stereo is changed in the editor.

### Reaction schemes

An Rxnfile says which molecules are reactants, products and reagents, and
nothing of how the reaction is drawn; IUPAC's recommendations say nothing of
a scheme's layout either. Meno lays one out after the usual practice of
journals:

| What | How |
|---|---|
| Reactants, products | Along one line, each centred on it: the reactants, the arrow, the products. A bond and a quarter apart, as drawn, labels and all. |
| "+" | Between each two molecules on one side of the arrow, on its line. A cross about as wide as the sign set in the labels' typeface (0.6 of their font size), its bars as thick as a bond's line, in the bonds' colour. |
| Reagents | Above the arrow, side by side, their lowest point two fifths of a bond above it - clear of its head. |
| The arrow | Two and two-thirds of a bond long, or half a bond longer than the reagents above it are wide on either side. Its line and head as the drawing style has them, or as the arrow sets for itself. |

An arrow and a "+" can also be added - from Quick Add - moved and
deleted, and an arrow drawn out by either end, given a kind, heads,
dashes, a weight, corners, more heads and a colour (docs/EDITOR-2D.md, *Arrows*). The arrows and pluses drawn
among a selection go with it: they are copied, cut, deleted and moved with
it (but not turned). Pictures - SVG, and the EMF and PNG a copy puts on the
clipboard - show them, and Meno's own record of a copied drawing keeps
them. Words written over or under an arrow - the reagents' and conditions'
names, as text - go with it the same way (docs/EDITOR-2D.md, *Text*); an
Rxnfile holds molecules, and the words are not written to it: a reagent
written as a structure above the arrow is the file's reagent.

## Writing

A repeat unit made in Meno is written as the format's own: an SRU group
with its atoms, its two bonds out, its count (SMT, LABEL), the places of
its two brackets as they are drawn (SDI, BRKXYZ) and their form where they
are round (SBT, BRKTYP); its connectivity is written only where a file gave
one. Read back, it is the same. The file holds the one unit drawn, as the
format has it.

Every Sgroup goes back with its type, atoms, bonds out, label or
multiplier, subtype, connectivity, bracket style, parent, component number,
expansion state and data, and its brackets where Meno draws them; a data
Sgroup with its field's name, type and units or format (M  SDT; FIELDINFO
as <type><units/format>, or another program's FIELDINFO as it was), query
and display (M  SDD, FIELDDISP) as its file gave them -
the display as the file wrote it, its place not followed; a haptic bond
with its endpoints (V3000).

A label's group is written out as atoms, placed on from its bond. Where
that bond is a double one - NBoc or NTs on a C=N - the group lies on one
side of it only because it has to lie somewhere, and the label says no E or
Z: the bond is written as either (V2000's stereo 3, V3000's CFG=2), so that
no reader takes a side from the places of the atoms (`lib/chem/molWriter`
`withSidesOpen`). Not one that has no cis or trans - two groups alike on
the carbon, an S=N - and not one whose side the drawing says: a group held
under its label as it was drawn, or another bond drawn on the label's atom.

Mapping numbers, inversion and retention, exact change and reacting
centres go in their fields. A V2000 atom's charge, doublet radical and
mass difference go in the atom block's ccc and dd fields too, where they
are in those fields' range (a charge of -3 to 3, a mass difference of -3
to 4 from the table's), beside M  CHG, M  RAD and M  ISO: *CTfile Formats*
(Chemistry 2026, p. 66) asks every writer to put them in both, so that a
reader of the atom block alone sees them (2026-10-22; before, the atom
block's were 0). Enhanced stereo is written as V3000 collections
- V2000 says only the chiral flag, set where every group is absolute.

V2000 has no bond to the centre of a ring, a chain or an alkene (V3000's
ENDPTS). Where V2000 is asked for all the same, each such bond is written as
a plain line to each of the ligand's atoms, with no star, every atom stating
the valence that leaves it its hydrogens (lib/chem/molWriter
`withLinesForCentres`): read again, a ferrocene cleaned up is ferrocene drawn
by its ten lines, and Clean-up gives it its two bonds back. A structure with
such a bond is written V3000 unless V2000 is asked for.

Each stereocentre's atom stereo parity goes in its atom line - V2000's
sss (*CTfile Formats*, Chemistry 2026, the V2000 atom block, pp. 64-65),
V3000's CFG (the V3000 atom line, p. 9) - as Appendix A, *Stereo Notes*
(pp. 120-121) defines it: the atoms round the centre numbered in
increasing atom number, a hydrogen the highest, whether drawn or not; seen
with the bond to atom 4 behind the plane of atoms 1, 2 and 3, 1 where they
turn clockwise, 2 where counterclockwise; 3 for a centre at a wavy bond
(`lib/chem/ctfileParity`). It is worked out from the wedges the file
carries, so the two never disagree: a reader that takes the parity finds
what one that reads the wedges finds. The centres and their hydrogens are
those Meno reads everywhere else: each atom's hydrogens as the core counts
them (an H-phosphinate's P(V) carries one, its fourth group), and a centre
at a wavy bond wherever the core finds a place for a stereocentre - a
carbon of four groups, and a sulfoxide's S or a phosphine's P by its lone
pair, each written 3. Not written: a 1 or 2 for a centre by its lone pair
(the text numbers four atoms round a centre), and the 3 the text gives an
unmarked stereocentre - such an atom is written 0, as a centre the drawing
does not mark (telling a stereocentre from a centre of
two alike groups is the identity's search, not the writer's). A wedge
that sets nothing (an isopropyl's CH) has its parity as any wedge, the
file stating what the drawing states (2026-11-20; before, every atom's
was 0).

An abbreviation is written out - the atoms a file gave it, or the
dictionary's, laid out by Meno's own engine on from its bond - with an
abbreviation Sgroup labelling them, so that it reads back contracted. A
label bonded more than once at the atom it is attached by - an NMe in a
chain, an NBoc in a ring - has its own bonds there in the widest opening
between those, on its bisector, as a drawn substituent's are (IUPAC
GR-4.1.2): an NMe's methyl 120 degrees from each carbon. Where a label that
holds its group as it was drawn leaves a double bond with the next bond
straight on from it, within 10 degrees, or back along it, or with both
groups of an end to one side of it, and no other atom of the group at that
end tells its side, that double bond is written as cis or trans, not known
(V2000's 3, V3000's CFG=2): the page says neither there
(docs/EDITOR-2D.md, *What a label does not say*), and the places alone would
name one. A stereocentre with a bond into such a group that has two of its
bonds in line, so that its wedges say neither hand, is written with a wavy
bond for its wedge - or a plain one, where the wavy bond would go to an
atom of a double bond or to another centre. A
label on a metal that names a ligand bound in a complex - Cp, Cp*, allyl,
cod, CO - is written out as bound (lib/chem/boundLigand): a pi system
through all its atoms, by a multi-centre bond (ENDPTS, ATTACH=ALL) to a
star at its centre, one for each of its pi systems (cod's two C=C); a
neutral donor by a coordination bond, written from the donor's atom, the
one that lends its pair (PPh3's P, py's N), whichever way it was drawn.
A coordination bond drawn between a metal and an atom of no metal is
written from that atom so too; an arrow, as drawn. Read back, its Sgroup
contracts to the label again, on its metal by one bond as it was drawn, the pi systems
kept with it (the bonds out to its stars, `haptic`), so that it is written
and made in 3D as before: a ferrocene drawn with Cp labels, saved and
opened, is still a sandwich. A
label the dictionary does not know is a star atom with an alias (V2000), or
an abbreviation Sgroup of its one star atom (V3000, which has no alias). An
Rgroup, an atom list, a valence and a query hydrogen count go in their
fields. V3000 lines longer than 80 characters are continued, as the format
has it.

A valence is stated (V2000's vvv, V3000's VAL) for each atom whose
hydrogens a program reading the file would count otherwise than Meno does,
so that it finds the hydrogens Meno counts and no more:

- a tin, lead, aluminium, gallium, indium, thallium or bismuth atom, and
  any metal: Meno gives these no hydrogens they are not drawn with, where
  a reader may fill them to a valence of its own - Me3Sn-R read as
  Me3SnH, Me2Al-R as Me2AlH, an ether's Mg as MgH2, a lone Na as NaH;
- a carbon that lends its pair, to a metal or by an arrow - an NHC's, a
  Fischer carbene's, CO's, an isocyanide's: Meno counts the pair two of
  its valence, a reader none, and would read it as CH2;
- a halogen of more than one bond, an iodine of two or four: Meno takes
  it no further than its bonds, a reader on to a higher valence with an H;
- a P, an S or an Se bonded to a metal: Meno chooses its valence by its
  bonds to non-metals alone (a phosphine on Pd is P(III), no H), a reader
  by all of them (P(V), with an H);
- an atom of a ring, a chain or an alkene bound to a metal face-on, and an
  atom whose pair a plain line holds (a ring carbene's carbon on a metal,
  the P of Me3P-BH3), where a reader's count of the lines gives another
  number (docs/EDITOR-2D.md).

The valence stated is the atom's bonds' orders as a reader sums them, and
the hydrogens Meno counts: a single, double or triple bond its order; a
coordination bond nothing at the atom that lends the pair, written first,
and one at a metal it is written to, as a file's valence counts it there
(cisplatin's Pt is stated 4: two bonds to Cl, two from its NH3). An atom
whose valence or hydrogen count the drawing sets keeps it. Not stated: an
O that an N, S or P lends its pair to by an arrow (an amine oxide drawn
Me3N->O), which a reader would take, its valence stated, for a radical -
the file leaves it as drawn. A molecule in 3D states the same, each H an
atom. Opened in Meno again, a carbon so stated shows its symbol, as a
carbon of any set valence but four does.

Meno counts an atom's unpaired electrons as drawn: none unless a radical
is drawn on it. A program reading the file may count some where none are
drawn, and the file has no field to tell it otherwise: an atom whose
bonds and hydrogens come to no valence the program knows for its element
may have the rest counted as unpaired electrons, its valence stated or
not (a radical is not read beside a stated valence). These are a tin,
lead, aluminium, gallium or bismuth atom short of its usual valence
(Me3Sn-R, SnCl2, Me2Al-R), an iodine of two or four bonds, the carbon of
a carbene (an NHC's, a Fischer carbene's), a P, S or Se bonded by a
plain bond to a metal (a phosphine on Pd, its P of four bonds), a metal
drawn short of every bond it makes (an ether's Mg alone), an atom whose
valence or hydrogens the drawing sets at an odd or short count (C[Se](C)C,
a carbon of valence three), and an atom drawn alone (a carbon, an H, an
Na). Their hydrogens are read as Meno counts them.

A drawing with one arrow showing a reaction - a structure drawn near its
tail or its point, and past one head alone of an arrow with several - is saved as an RXN file (*Save* to a name ending
`.rxn`, offered first for a drawing with such an arrow), whatever the
arrow's kind: the file holds none, and is a plain reaction; and a copy of a
reaction puts one on the clipboard beside the MOL file - as
`chemical/x-mdl-rxnfile` - for chemistry programs that take one; a paste
reads one back as a scheme. Which molecule is which is read from the
drawing:

- a molecule is the atoms its bonds join - a haptic bond's to the atoms it
  reaches, an Sgroup's atoms to one another - and two of those in one role
  are one molecule where they lie less than a bond apart with no "+" between
  them, a salt drawn as its ions also where they stand farther apart;
- the reactants and the products are what the arrow's atom map has at its
  tail and past its point (docs/ATOM-MAPPING.md, *On a drawn scheme*); a
  molecule over or under the arrow, within five bonds of the line its words
  are over, is a reagent;
- a molecule that is none of these stands apart, and is not in the file: it
  is named once the file is written (*Not in the RXN file*), with how to take
  it in. A reaction copied as SMILES is read the same, and says the same;
- each in the order drawn along the arrow, reagents above it before those
  below.

The file is V2000 - $MOL blocks, each a MOL file - where every molecule can
be written V2000, and V3000 - a CTAB for each in REACTANT, PRODUCT and
REAGENT blocks - where one cannot. The reagents' count is left out where
there are none, which the format reads as none. A drawing with no arrow
showing a reaction, or more than one, is not saved as an RXN file: the save
says why. An arrow alone - on a slide, with nothing near its ends - shows
none, and is left out.

MOL files are written V2000 where that holds everything, and V3000
otherwise: past 999 atoms, bonds or Sgroups, a mapping number past
999 or a coordinate past xxxxx.xxxx (V2000's fields are fixed in width:
the format's *automatic V3000 output*, long fields); an atom list past the
16 symbols an M  ALS line holds; a data Sgroup's field name past the 30
columns of its M  SDT line, its units past their 20, or its data past the
200 characters V2000's SCD and SED lines hold (V3000 holds its type too,
in FIELDINFO); a coordination or hydrogen bond (V2000's types stop at 8), and
whether a coordination bond is shown plainly or as an arrow (DISP=COORD,
DISP=DATIVE). A title is cut
at 80 characters, never within one. A query bond is written with its query
type, and a double bond of either configuration as V2000's stereo 3,
V3000's CFG=2. What RDKit is asked about takes a query bond as the bond it
is drawn as.

A molecule in 3D - an SD file's records, a copy of molecules in 3D alone,
and what is sent to a plugin chosen to draw it as a formula - is written by `writeMolfile3d`, its header
saying 3D: V2000 wherever it can be, and V3000 past 999 atoms or bonds, a
coordinate or a symbol wider than V2000's field, or a coordination or
hydrogen bond (types 9 and 10). V3000 gives a charge, a radical and an
isotope on the atom (CHG=, RAD=, MASS=) where V2000 has M  CHG, M  RAD and
M  ISO lines, a radical coded as the format codes it: 1 singlet, 2
doublet, 3 triplet. A PDB entry such as 1STP, 1001 atoms, is past 999.
Its atoms are in the molecule's own order, and each mapped atom's map
number, in the frame written, is in the atom-atom mapping field (V2000's
mmm, V3000's aamap), V3000 written for one past 999 (docs/FILE-IO.md,
*Atom numbers in files*).
V3000 strings that hold a blank, a quote, a double quote, "=", "(" or ")"
are written in double quotes, and so are those that end in "-", which at a
line's end continues it: a counter-anion's label beside a complex, Nu- or
OTf-, read back as "NuEND" when written bare.
