# File input and output

What comes into Meno and what goes out of it - files, the clipboard,
Office - and who reads and writes each kind. Written on 2026-10-06 at the
maintainer's request - to put all of it in order and make plain where a
reader stands - from main at #147 with the PySCF reader of #148.

The first half is how things are. The second is the plan, along the
maintainer's answers of the same day, built step by step in the order at
its end. Plugins
beyond files - SMILES, R/S, conformers, what comes later - are in
[`PLUGINS.md`](./PLUGINS.md).

## Words

- **Kind** - what a piece of data is: a molfile, an ORCA output, a cube
  file, a Meno record on the clipboard. Told by what it holds; a file's
  name is a hint.
- **Structure format** - a program-independent description of molecules
  or a drawing: MOL, SDF, RXN, XYZ, PDB, SMILES.
- **Calculation output** - what a program wrote about a calculation:
  ORCA, Gaussian and xTB output, Gaussian's formatted checkpoint, Molden
  and cube files. **Calculation input** - what a program is given to run
  one.
- **Reader, writer** - what reads or writes one kind for Meno, under one
  contract. Each is part of a plugin (the ORCA interface, the Gaussian
  interface, the xTB plugin, cclib, PySCF) or one of Meno's own parts.
- **Plugin**, **Meno's own parts** - as in PLUGINS.md. A plugin is
  independent and added or removed; Meno's own parts come with Meno.
- **Meno's own formats** - `.meno` and the record (on the clipboard, in a
  picture, in an Office object): Meno's alone, never a plugin's.

## What comes in, as built

The inventory as it was when this plan was written (2026-10-06), before
any of its steps, and kept as it was: what is built now is in
ARCHITECTURE.md (*File format support*) and in each step's *As step ... was
built* below.

| Way in | Kind decided by | Read by, where | Becomes |
| --- | --- | --- | --- |
| **Open** (Cmd/Ctrl+O; `<input type=file>`, `App.tsx`) | `openedAs` (`ui/views/openFile.ts`) tells a kind from text, from the extension, `detectFormat` and `outputKindOf`; the canvas then decides again (`processFileContent`, `Workspace/utils/io.ts`) | see the formats below | added to the workspace in front as a drop adds it (`ui/views/files.ts`, `openFilesAt`), in free space near the middle of the view (`utils/freePlace.ts`: clear of all on the page, a workflow's sets and steps' cards too, and each molecule in 3D's frames chip under it and notes over it, `shownBeside`), one step to undo. A molecule in 3D a file brings is first seen along its principal axes (2026-10-24, `utils/align3d` `principalTurn`, set as it is added: modelSlice `shownTurns`, by the one rule of `utils/firstTurn` that a workflow's results are first seen by too) in the frame it is first shown at (`firstFrame`: a calculation's output at its last geometry, the one on screen as it opens; a file of several geometries that names no such frame at its first) - its longest extent across the screen, its least towards the viewer: HCN side-on, not end-on as one ball, a planar molecule face-on - its coordinates as the file has them, only the view turned; one tied to a drawing as the drawing lies. The same molecule is always seen the same way, whatever noise its coordinates carry: each axis pointing the way the lowest-numbered atom off it lies, and a symmetric top's axes (benzene, methane: their spread alike two or three ways, within 2%) taken through the lowest-numbered atoms off the rest; such a molecule, where it is symmetric, is then turned so that no atom of it hides another (docs/WORKFLOWS.md, `utils/atomsApart`). *Reset turn* goes back to that first view - for an output of several geometries, for now, along its converged geometry where it has a single entry, else along its first, not the frame it opened at (the frame a file opened at is the view's, not kept in the workspace). An undo of a file opened over the canvas puts the molecules it replaced back turned as they were - by hand, or as first seen - and a redo the file's own (the turns go with the step: store/turnJournal) - only a `.meno` opens a tab of its own (the maintainer, 2026-10-13), untouched, beside the workspace in front where other files are opened with it; one that cannot be read says so there, and no tab is made; text, a text in its column (`ui/views/texts.ts`). With no workspace in front (Settings, say), the one last in front is brought forward; with none at all, a canvas is opened for it |
| **A file dropped** on the canvas (`dropAppend`, `useStructureEvents.ts`) | the extension first (`STRUCTURE_FILE`), to know whether to look at the drag's clipboard flavours; then as Open | as Open; a `.meno` opened as Open opens it, in a tab of its own (the maintainer, 2026-10-12) | added to the page; a `.meno`, a tab; text (`opensAsText`), to the column. Several files dropped or pasted: each read, one beside the other; molecules in 3D of the same atoms in the same order asked about, every time - each on its own, or as one molecule's frames, the files whose atoms are bonded otherwise named (`utils/framesOfFiles.ts`; the maintainer, 2026-12-02). While it is read, a small mark turns where it was dropped - coming after a moment, so that a quick one shows none - and fades as what it brings is placed, or as the card saying why not takes its place |
| **An Office picture or object dragged** in | the drag's flavours, in order: Meno record or embedded object, Mac Office object, GVML, PNG, RXN, MOL (`fromClipboard.ts`); read by Rust (`drag_read`; on Windows an overlay window, `drop.rs`) | the record Meno put in it (EMF comment, PNG text chunk, OLE stream) | pasted |
| **Paste** (`clipboardActions.ts`) | the clipboard's flavours, in the order above, then plain text that looks like a molfile, then SMILES (`fromClipboard.ts`; Rust `clipboard_read`) | the record; CTfiles in TS; SMILES by Meno's own reader (`lib/chem/smiles.ts`), text after a space ignored; a list of them, one to a line, shown first (docs/EDITOR-2D.md, *A list of SMILES pasted*) | pasted; a list, as a set or as text |
| **Office re-edit** (Windows OLE: Word or PowerPoint opens Meno) | always a record; named `office.meno` to reach it (`App.tsx`) | `readRecord` | a tab linked to the object |
| **Calculation output**, through Open or a drop | `outputKindOf` (`lib/calc/catalog.ts`) - by content only, and only once `detectFormat` has found no structure format | every reader added that reads the kind (`readOutput`, `lib/calc/read.ts`) | a molecule in 3D with what the calculation found |
| **A promise asked for** (a list row chosen) | the result's key | the reader that gave the promise, sent the output again (`askFor`, `lib/calc/asks.ts`) | a grid, drawn as a surface |
| **`.meno`** (Open, drop) | the extension | `readWorkspace` (every version up to 8, older ones converted as they are read: *Files saved by earlier builds*); its results checked as a reader's answers are | the workspace, in a tab of its own - dropped too. Dropped from the Finder, or pasted from the Finder or Explorer, it is opened by its path, as from the system, and Save writes it back (`open_workspaces_from`, `src-tauri/src/clipboard.rs`); one already open in a tab, by where it is saved - its one true path, however the path it came by was written (*One file, one tab*) - brings that tab forward rather than a second one (`tabHolding`, `lib/doc/savers.ts`); a drop on Windows is read by what it holds, the webview naming no path, and Save asks where |
| **`.meno` from the system** (double-clicked, dropped on Meno's icon) | the extension (`src-tauri/src/opened.rs`) | as Open (`openPaths`, `App.tsx`) | a tab of its own, as Open opens a `.meno` |
| **SMILES** typed or pasted | the panel; text that looks like SMILES | Meno's own reader (`lib/chem/smiles.ts`), laid out by Meno's engine - on its worker, off the page's thread - through the one door (`chem/fromSmiles.ts` `smilesArriving`), for ten minutes at most, said on the page with *Stop* where it takes longer than a moment, and coming also where the page was edited or wiped meanwhile (EDITOR-2D.md, *Laid out while you draw*); no plugin asked unless one was chosen for it; its atom classes kept as map numbers and an atom written short of its H's a radical (item 13 below). Where the engine cannot lay it out, or the drawing kept would leave out what the text gives, "It could not be laid out." | added to the page (one Meno's reader refuses is not: its words are said, and in Quick Add's field the characters at fault are selected) - and, where it leaves stereocentres or double bonds without a configuration, said where a paste says what it left out: "1 stereocentre not specified", "2 stereocentres and 1 double bond not specified", "1 axis not specified" - a run of cumulated double bonds one element, an allene's axis or a butatriene's cis or trans (`stereoOpenSaid`, by Meno's candidates read from the molfile itself - chem/openStereo, the one definition a step refusing a structure for open stereo uses; which of its open places decide worked out on a worker of its own, off the page's thread, once the structure is on the page: the drawing never waits for it, and it is said a moment after; dropped where the structure is undone or deleted meanwhile, counted anew where it is edited or brought back by redo, and where it cannot be told, or not within 3 s, "Whether it leaves any stereochemistry open was not worked out."). With the pointer on that notice, the stereocentres it counts are ringed on the canvas, the rings easing in and out. The notice goes with the structure - undone, deleted, or drawn otherwise, by hand or by a Clean-up - and is back with the redo (`aboutPutDown`). Drawn as it is, nothing chosen for it. A structure put down by its name from Meno's own dictionary says it alike (`opensDrawn`): the N of a palladacycle's NHMe is a stereocentre by its name as by its SMILES |

### Structure formats

| Format | Read by, where | Written | Notes |
| --- | --- | --- | --- |
| MOL (V2000/V3000) | `readSDfile` (`lib/chem/ctfile.ts`) via `parseSDF`, main thread | Save, Copy (`molWriter.ts`) | 3D when it says so or spreads in depth; written with no coordinates - every atom at one point - laid out as the file is read (`laidOutWhereUnplaced`), as large as its SMILES is drawn where nothing in the file has places, and the labels round its metals clear of what is round them as Clean-up has them (`utils/io` `clearAtMetals`; an RXN file's are not yet); any other flat one sized so that its bonds with no metal in them are one bond long in the mean, and a complex with no others, as cisplatin, so that a metal's bonds are the 1.4 they are drawn at (`computeScaleForMols`; an SD or RXN file the same); a chair from the Projections tool (docs/EDITOR-2D.md) is written as a flat drawing, wedges for what its depth says, a z of 0 throughout, the .meno keeping it as drawn |
| SDF | the same | Save (each structure of a set as one record, the rest of the drawing as one, each molecule in 3D as one) each record with no coordinates laid out, the same; of a record in 3D, three data items are read - `Energy (Eh)`, `Charge`, `Multiplicity` (*An SD file*, below) - and its title line, where it is not empty, is its molecule's name, else the file's name |
| RXN (V2000/V3000) | `readRxnfile` via `buildEditorModelFromRXN` | Save, Copy a molecule with no coordinates laid out, the same, before the scheme is |
| XYZ, many frames | `xyzFrames` (`utils/structureParsers.ts`) via `readStructures`; bonds from covalent radii (their single-bond radii together and a fifth over - a tenth before 2026-10-22, which left out every peroxide's O-O - or 0.15 Å over where that is more, as for H2; none between atoms within 0.1 Å; a metal's to what binds it: *Bonds by distance*, below), the first frame's (frame by frame where drawn) | Export: molecules in 3D only (`writeXyz`, `lib/chem/xyzWriter.ts`; *XYZ written*, below); it holds elements and positions only, so the Export card says, with counts, the charges, radicals, isotopes and bonds not written (`xyzLeavesOut`, 2026-10-22) | each frame's energy from its comment line, where it gives one - Meno's own `E = <n> Eh`, with no plugin, and the patterns of the plugins added (`utils/xyzEnergies.ts`; *XYZ written*, below); each frame's name, its comment line less Meno's own energy (`xyzFrameName`); an element in any case or as its atomic number; a frame cut short or with a place that does not read as a number (not Fortran's D, "nan", "Infinity" or hexadecimal) left out, with its energy, and the molecule says how many (`wholeXyzFrames`); blank lines between frames, and a line that is ">" alone (as in ORCA's .allxyz), passed over; a line after the frames that is no count of atoms (a separator, text at the end) ends the reading, and what follows is said as a frame left out (2026-10-14); a file a plugin knows as an optimisation's steps (`xyzSteps`: by its name - xtb's `xtbopt.log`, ORCA's `*_trj.xyz` - or, renamed, by its frames' comment lines) gives no entry, "No frame is an entry (convergence not stated in this file)" (docs/WORKFLOWS.md); none whole, the file refused, saying why of its first frame ("w.xyz could not be read: its first frame ends before its atoms do (it says 3, and gives 2).", "w.xyz could not be read: line 4 gives C a place that is not a number: …"); atoms in one place said too |
| SMILES | Meno's own `lib/chem/smiles.ts`, every SMILES: typed, pasted, a step's, a name service's, an abbreviation's | Copy as SMILES (Meno's own `lib/chem/smiles.ts`, the text the structures table writes: `chem/drawnSmiles.ts`) | |
| `.meno` | `readWorkspace` (`workspace.ts`) | Save | version 8: whether copies of one conformer are in a set of conformers (`mayHoldCopies`), and a page's reaction arrows gone through once as it opens (*Files saved by earlier builds*). Version 7 says where the arrangement round an atom of six bonds, or round a square-planar metal, is not stated (`arrangementUntold`). Version 6: in a cage drawn in perspective, a stereocentre on a ring that looks flat shown by a wedge or hashes, not by the drawing alone (docs/EDITOR-2D.md, *Drawn in perspective*). So is each group held under a label by the atoms its bonds out leave by, in the order of those bonds (docs/EDITOR-2D.md, *A group held under its label*). Version 5 gave each drawn atom its kind of number shown (`numberShown`: `order`, `map` or `locant`; docs/WORKSPACE.md, *Atom numbers*), the number itself written again as it opens; a map's numbers plain numbers. An orbital, on an atom or a bond or by itself, is one of the page's relations, of the kind `orbital` (docs/EDITOR-2D.md, *Orbital lobes*), written since version 6 too: a Meno that reads up to version 5 refuses the file and says that a newer one saved it, so none opens it without its orbitals and saves it so. Version 4 said a conversation's calls and answers by its seven tools (CONVERSATIONS.md, *Saved with the workspace*). Version 3 held electron-pushing arrows as relations (docs/REFERENCES.md) and kept the page's counter of ids (`nextId`). Version 2 added each set's members - a structure by its atoms' ids, a molecule in 3D or a picture by its place in its list - and a result set kept out of the file by its count and collection hash (`notKept`). Version 1, whose sets kept no members, is read once: each set holds what lies inside its frame as it opens. Files of versions 1 to 7 are converted as they open (*Files saved by earlier builds*). A file of a version does not open in a Meno before it |
| Meno record | `readRecord` (`utils/copyPaste.ts`) | Copy, Office | in the clipboard's own flavour, an EMF comment, a PNG text chunk (also of a PNG written into HTML, as a browser's page has it copied), OLE streams; version 6: its electron-pushing arrows held as relations, its atoms' numbers of their kinds, its cages' centres marked and its arrangements not stated said so as a workspace's - a record of versions 1 to 5, made by an earlier build, converted as it is read (*Files saved by earlier builds*) |
| PDB | `readPdb` (`lib/chem/pdb.ts`) via `readStructures`, in Meno's worker: every atom, MODELs as frames, bonds from CONECT, the residues' kinds and distances | Export: molecules in 3D only (`writePdb`, `lib/chem/pdbWriter.ts`), an entry's atoms in their residues by their names, with the records still true of them (*What is written*, below); bond orders are not written (the format has none), and a mass number but hydrogen's D and T, and a charge past 9 either way, are left out, and the Export card says so before it is written, with how many atoms lose each, and what else a chemist would not expect of the file (`pdbSaid`; *What the card says*, below) | wwPDB Format v3.3; see *As step 7 was built* |
| KET | not read | never | Open does not offer it; one dropped says "not supported yet" |

### Where Meno's reading goes beyond the specification

Meno's own SMILES reader (`lib/chem/smiles.ts`) reads OpenSMILES as its
specification writes it, except at these places, each by one rule:

1. The nitro family - an N written with five bonds as a nitro group, an
   N-oxide as N=O, a nitrone, a diazo group, an azide or a nitrate ester -
   is read charge-separated, `[N+](=O)[O-]` (`fiveBondNitrogen`). The
   specification reads an N with five bonds.
2. An atom with more bonds than Meno's page allows is refused, named
   (`tooManyBonds`). The specification reads it, and gives an N with four
   bonds one H. An atom the page marks is read all the same where it is a
   P⁺ of up to six bonds or an S⁺ of up to seven, and the elements below
   them: an oxide written with its =O and its charges both,
   `C[P+](=O)(C)(C)[O-]` (`mostRead`).
3. A neutral C#O bonded by its C to a metal - written as Meno writes it,
   `[Ni]<-[C]#O`, or plainly, `O#C[Ni]` - is read as the page's carbonyl
   ligand, its C lending its pair to the metal (`carbonylLigands`); one
   written with its charges, `[C-]#[O+]`, is read as written. The
   specification reads `O#C[Ni]` with an O of three bonds.
4. A space, a tab or a line break inside the text of a field a person types
   in is refused, named. The specification ends the SMILES there. Spaces
   before the SMILES are skipped, where the specification's grammar has
   none.
5. A bond to a metal does not lift a P or an S to a higher valence: a
   phosphine's P on a metal takes no H (`implicitHydrogens`, `toMetals`).
   The specification counts the bond to the metal with the others.
6. `@TB1-20` and `@OH1-30` are read in full and drawn with wedges
   (docs/LAYOUT-2D.md); where the drawing cannot show one, one sentence
   says so (`notShown`). Meno writes them, and `@SP1-3`
   (docs/WORKFLOWS.md, *A structures set as a table*): a square pyramid,
   which the specification has no class for, is written without a mark,
   and said.
7. The lent bonds `->`, lent by the atom before it, and `<-`, by the atom
   after it, at a ring's digit too, are read: to a metal a coordination
   bond, put on the page as a MOL file's is - a plain line that keeps its
   donor, so that *Copy as SMILES* writes the arrow again, whatever was
   done in between -, between two main-group atoms a single bond with its charges
   (`lib/chem/perception/lentBond.ts`) - but from the atoms of a ring or a
   chain to a tin, a lead or a bismuth that binds it face-on, a stannocene
   drawn with dashed lines, as to any metal: lent, and no charge. Meno
   writes them. The specification has no such bond.
8. `te` is read as an aromatic symbol in brackets. The specification's list
   ends at `se` and `as`.
9. A `/` or `\` at both ends of one ring bond is read by what it says at
   each end: a `/` at one and a `\` at the other say one direction, as the
   specification's own cyclooctatetraene, `C/1=C/C=C\C=C/C=C\1`, writes
   them, and are read; the same symbol at both ends points the bond two
   ways and is refused. The specification's *Rings* asks for the same
   symbol at both ends.
10. A `/` or `\` at one end of a double bond only is read as stating no
    configuration. The specification counts it invalid unless the reader is
    asked to relax its rules.
11. `@SP` is read only at a metal, and `@OH` at a metal or at a main-group
    atom that takes six bonds (S, Se, Te, P, As, Sb, Bi, Si, Ge, Sn, Pb,
    Al, Ga, In, Tl, Cl, Br, I, Xe: `octahedralMainGroup`). The
    specification allows them on any atom.
12. A tetrahedral mark on an atom of three neighbours and no H, which the
    specification does not describe, is read with the atom's lone pair in
    an H's place where the atom keeps a configuration, as a sulfoxide's S
    does (`lib/chem/lonePairCentres.ts`). It is refused where the atom keeps
    none, as an amine's N does, and where readers read the same text
    differently: the lone pair written first, or a ring closed at the
    centre itself with no double bond.
13. A mark that cannot state a configuration - a tetrahedral mark on a
    centre of three neighbours with its own H among them, `[C@H](C)C`, a
    centre with two H, an allene with two H on one end - is refused. The
    specification allows it.
    So are the marks at the atoms of one ring bound to a metal by all of
    them, where they put the metal on both faces of it and its groups make
    the two unlike, `the marks at its 3rd and 7th atoms put Fe on the two
    faces of one ring` (`perception/faceHands` `senseMarked`). The
    specification does not speak of it.
14. An H written inside the bracket of an `@SP`, `@TB` or `@OH` centre,
    `[Pt@SP1H]`, is refused, asking for it as an atom, `[H]`, so that its
    place among the neighbours is written. The specification counts a
    bracket's H as the first neighbour at a tetrahedral centre, and says
    nothing of one at the other centres; refusing it there is Meno's
    choice.
15. `@TH1` and `@TH2` on an allene's middle atom, and `@AL1` and `@AL2` on
    any other atom, are refused: each class is read only where it is one.
    The specification does not say.
16. An empty SMILES is refused: there is nothing to draw. The
    specification's grammar allows one.
17. All 118 elements are read in brackets, `[Nh]`, `[Mc]`, `[Ts]` and
    `[Og]` among them, which the specification's list of symbols does not
    have.
18. A ring of lowercase atoms that can be read only with an atom in
    brackets a bond short - a radical as written, `c1cc[n+]cc1`,
    `c1cc[c]cc1`, `c1cc[n]c1`, `c1cc[o+]c1` - is refused, saying which
    atom: a radical is written with the ring's single and double bonds,
    which say where it is, and an H meant is written in the brackets. A
    bond to a metal counts as any other; an atom class only numbers its
    atom, so `c1ccc[c:1]c1` is refused as `c1ccc[c]c1` is. Only Meno's
    ligand dictionary reads its own text with a class marking the atom
    that binds a metal; it drops the class when it places the ligand, so
    Meno never writes such an atom for a person to read back. The
    specification says a bracket atom has exactly the H written and asks
    that valences be checked, and lists no aromatic ring atom a bond
    short; refusing such a ring is Meno's own choice.

### The block between bars after a SMILES

A SMILES may be followed, after a space, by a block between two bars that
says what a SMILES has no mark for: `C[C@H](F)Cl |&1:1|` is the racemate of
the hand written. Its form is the published one ("ChemAxon Extended SMILES
and SMARTS", docs.chemaxon.com); atoms are counted from 0, in the order the
SMILES writes them. It is read (`lib/chem/smilesBlock.ts`) typed, pasted and
in a list alike, by the callers that keep what it says (`readSmiles`,
`block`); to any other it is text after a space.

| Written | Read as |
| --- | --- |
| `&1:1,3`, `o1:1`, `a:1` | the AND, the OR, the absolute group of those centres |
| `^1:0`; `^3:0`, `^4:0` | a radical; a carbene's, a nitrene's singlet, triplet - where the hydrogens written leave the atom those electrons |
| `$_R1;;OMe$` | the labels of the atoms written `*`, in order: R1, OMe |
| `r` | with a centre in no group: said, that which hand it is is not known |
| `c:0,2` | nothing, in rings of seven atoms or fewer, where a double bond is cis |

What Meno does not hold is named in one sentence with the drawing, never
dropped with no word: the layout (a SMILES is laid out anew), wavy bonds,
bonds lent to a metal, hydrogen bonds, repeat units' brackets, data, the
grouping of parts (read of a reaction, below), the R groups' own structures, search conditions, lone
pairs, labels of atoms that are elements - and a group of a centre with no
configuration written, or a radical the hydrogens leave no room for.
A block that names an atom the SMILES does not have, puts one in two groups
or is not closed is refused, with its place: a racemate is never read as one
hand for a slip in its block. A bar begins a block only with one of the
form's features straight after it, so that a table's columns are none.

It is written by Copy as SMILES alone, and only where a structure has a
centre in an AND or OR group or an R with a number: the groups, numbered by
their first atoms, and the numbers. Every other structure has the text it
would have without one. Whatever compares structures by a SMILES or keeps
one as a key - the structures table, a conversation, a reaction SMILES copied - has
the text without a block, and says the group is not written in it.

### A reaction SMILES

"reactants>agents>products" - typed, pasted, a line of a list, or put down
by a conversation - comes in as an RXN file of the same reaction does: the
reactants with a "+" between each two, the arrow, the agents over it, the
products, its atom classes kept as map numbers, one step to undo. It is read
by `lib/chem/reactionSmiles.ts` from the language's published manual
(Daylight Theory Manual, chapter 3.5, *Reaction SMILES and Reaction SMARTS*)
into its compounds, each a SMILES Meno reads and draws as it does one alone
(`chem/reactionDrawn.ts`), and set out by the RXN reader's own layout
(`utils/importers` `schemeSetOut`). Laid out by a plugin chosen for SMILES,
each compound is asked of it. A text is a reaction where its first word has
two `>` or more outside brackets, the `->` of a lent bond not one; one alone
is a slip in a structure's SMILES, refused as it was.

- **A side may be empty**, as the manual has it: `CCO>>` is an arrow with
  nothing past it. `>>` alone holds nothing to draw, and is refused.
- **A dot** parts compounds. Two parts one ring number bonds, `C1.C1`, are
  one; a ring number does not go across a `>`. Ions side by side whose
  charges add up to nothing are one salt, with no "+" between them:
  `[Na+].[I-]`. The manual leaves which parts belong together unsaid; that
  one is Meno's rule, as a drawing's ions are read, and `f:` in the block
  after the text says it otherwise.
- **The block between bars** is read of the whole text, its atoms and parts
  counted from 0 through the reactants, the agents and the products as they
  are written. `f:0.1,5.6` makes parts 0 and 1 one compound, and 5 and 6;
  with it, no salt is put together besides. Parts of two sides are refused.
- **Several steps** in one text, `A>>B>>C`, are refused: the manual's
  reaction has two `>`, and an RXN file holds one reaction too. So does Copy
  as SMILES, which copies one step at a time.
- **A compound that cannot be read or laid out** and the reaction is not put
  down: never short of one unsaid. A fault says its side and has its place in
  the whole text; what a drawing does not show says whose it is, "Reactant
  2: ...".

In a list of SMILES a line may be a reaction: all are then put down as
drawings, one under another, each name as words before its line, and not as a
set, which holds structures and no arrow. Copied again, a reaction Copy as
SMILES wrote is the same text (`chem/reactionDrawn.test.ts`).

### SMARTS

A SMARTS is a pattern: part of a structure, each atom and bond of it a
test. Meno reads one (`lib/chem/smartsText.ts` `readSmarts`) and finds it
in a structure (`lib/chem/smarts.ts` `smartsFound`) by itself, from the
language's published manual (Daylight Theory Manual, chapter 4, *SMARTS -
A Language for Describing Molecular Patterns*) and, for what the two
languages share, OpenSMILES. Read are every atom test of the manual's table
(`*`, `a`, `A`, `D`, `H`, `h`, `R`, `r`, `v`, `X`, `x`, charges, `#n`, mass
numbers, `@`, `@@`, the classes and `?`), every bond test (`-`, `=`, `#`,
`:`, `~`, `@`, `/`, `\`, `/?`, `\?`, and OpenSMILES's `$`), `!`, `&`, `,`
and `;` in their order, patterns inside a pattern, `$(...)`, components in
parentheses, `(C).(C)`, and maps, `[C:1]` and `[C:?1]`, which are no
condition on a structure that is no reaction. A bond not written is single
or aromatic.

The manual leaves some of the answer to the program. Meno's answers, each
decided once (`lib/chem/smartsTarget.ts`):

1. **Aromatic** is Meno's own rule (`perception/aromatic`): 4n + 2 pi
   electrons round a ring of the smallest set, or round two of them fused at
   a bond, whichever Kekule structure is drawn. A 2-pyridone's ring is
   aromatic and a quinone's is not. A bond is aromatic where it is one of
   such a ring's, or of the outer ring of such a pair: the bond azulene's two
   rings share is single, and so are the two that join a fluoranthene's
   benzene to its naphthalene.
2. **`R<n>`** counts the rings of a smallest set and every other as small
   that could stand in the place of one (`Facts.ringFamilies`). The manual
   counts those of a smallest set, which for a cage is not one set: five of
   cubane's six faces make one, and which five would go by the order the
   atoms were drawn in. Each atom of cubane is in three rings to Meno, and a
   bridgehead of bicyclo[2.2.2]octane too. Of ring systems with one smallest
   set, which nearly all have, the count is the manual's. Macrocycles (nine
   atoms or more) as long as each other that share a bond and differ by
   smaller rings only count as one: a ring through para-phenylenes is one
   ring, whichever side of each it goes by. `r<n>`, the
   smallest ring an atom is in, and `x<n>`, its ring bonds, are the same by
   any set.
3. **A plain hydrogen** - no mass number, no charge, one single bond to an
   atom neither a hydrogen nor a metal of the d or f block - is its atom's,
   drawn or not: `H`, `h`, `X` and `v` count it, `D` does not, so that one
   compound has one answer however it is drawn. It is an atom only to an atom
   of the pattern that asks for hydrogen by name, `[H]` or `[#1]`: `[H]O`
   finds an alcohol's O-H, and `*` finds no hydrogen. Any other hydrogen, a
   deuterium or a bridging one, is an atom like any.
4. **`H` is the element** where the bracket is a hydrogen as a SMILES writes
   one, `[H]`, `[2H]`, `[H+]`, `[H:1]`, and a count everywhere else: `[*H]`,
   `[!H]`, `[H,Cl]` (one hydrogen, or a chlorine). In a longer test the
   element is `#1`.
5. **A symbol of two letters** is read before two tests of one: `[Rh]` is
   rhodium, and `[R&h]` a ring atom with a hydrogen.
6. **A hand** is asked of a centre whose configuration is stated. One not
   stated has neither hand; `@?` takes it too. Where three atoms are written
   round a centre, the fourth stands where a SMILES's H does, after the atom
   before the centre, or first where none is. The centres of an AND or OR
   group are found as drawn or all turned over, together. `@SP`, `@TB` and
   `@OH` are asked with every neighbour written.
7. **`/` and `\`** say sides where a double bond, or an odd run of them, has
   one at each end; at one end alone they are single bonds and no more. A
   double bond in a ring of seven atoms or fewer is cis in its ring. One
   whose sides are not stated is found where the marks at one end all have
   their `?`.
8. **A pair lent to a metal** is a single bond. A metal bound face-on is
   joined to each atom of its ligand by a bond that `~` alone finds, and
   that no count and no ring takes in: ferrocene has one answer, drawn with a
   line to each carbon or to the middle of each ring.

Refused, with its place, and never read as something else: an extension some
program or other has made to the language, `^2` or `{2-4}`; a mass number
after its element, `[Cr6]`, which the grammar reads as chromium of mass 6
and which is written for a carbon in a ring of six, `[C;r6]`; a hand with
fewer than three atoms written round it; an arrow for a lent bond; and the
pattern of a reaction, with its `>`.

A search gives each set of atoms once, every way the pattern lies on them,
or the first. It counts its steps, those of patterns inside patterns too,
and one that has taken a million stops and says it did not finish: what it
found is found, and what it did not is not known. Each part of a pattern is
begun from the atom of it that fits fewest of the structure's, and the way
through a pattern is found once for the structure, however many atoms a
`$(...)` is asked of. A search of the page (`smartsSearch`) stops for a breath
every thousand steps, so that the page's thread is given back, and takes
10,000 steps and 200 more for each atom of the structure at the most; one atom
asked of a `$(...)`, a stretch with no breath in it, 10,000 and 20 for each.

Everything else follows the specification - the quadruple bond `$` among
it, read and written between any two atoms (docs/EDITOR-2D.md, *A quadruple
bond*).

### Bonds by distance

A file that gives atoms and no bonds - an XYZ file, a calculation's output,
most of a PDB entry - is given them by how near its atoms stand
(`bondedPairs`, `utils/structureParsers.ts`): within the sum of their
single-bond radii and a fifth over. A metal's radius is large, and so is its
reach: 2.95 Å from calcium to a carbon, where the carbon of a carboxylate
that holds it by both oxygens stands at 2.8. So a metal is bonded, of the
atoms within its reach, to those that can bind it where they stand
(`lib/chem/metalBonds.ts`, which names its sources):

| Bonded to the metal | Not bonded to it |
| --- | --- |
| O, N, S, P, a halide, by a lone pair of their own | the N of a nitrate, the P of a phosphate, the S of a sulfate, the Cl of a perchlorate, the Si of a silylamide, behind the atom that binds |
| a carbon of a carbonyl, an alkyl, an aryl, a carbene, bridging or not; a carbanion's between two S, as in 2-lithio-1,3-dithiane | the carbon of a carboxylate, a carbonate, an amide or an amidinate held by its O or N, and an alcohol's or a ketone's held by its O |
| every carbon of a ring or a C=C bound by its face, a pyrrolyl's N with its carbons | a carbon with four bonds of its own, as across a metallacyclobutane |
| the C and the O together of an eta-2 acyl, ketone or CO2, both at a bond's length | |
| a hydride, bridging or not; the hydrogens of B-H-M, Si-H-M and H2 side on | the boron of a borohydride whose hydrogens it reaches; a hydrogen on C, N, O or another nonmetal, a water's and an amine's |

- **An agostic C-H is drawn with no bond to the metal**, neither from its
  hydrogen nor from its carbon: the C-H is a bond still, and the metal has the
  alkyl's near carbon.
- **A manganese's long bonds to oxygen** are given to 2.30 Å, past the 2.18 its
  radii reach: high-spin Mn(III) has two of its six drawn out, at 2.10 to 2.21,
  and Mn(II)'s are 2.24 in the mean. From there to 2.71 Å, where a bond would
  have a third of that one's strength (inferred, not measured), the distance
  says neither, and that is said.
- **H2 on a metal**: two hydrogens on one metal, and on nothing else, are bonded
  to each other below 1.0 Å; from there to 1.6 Å - an elongated H2's, or two
  hydrides' (S. Dutta, C. R. Chim. 14, 1029 (2011)) - no bond is given between
  them, and that is said; farther apart they are two hydrides.
- **Two alkali metals** that each stand by an O, an N, a halide or the like are
  two ions, and are not bonded, however near: two sites of one potassium in a
  crystal, the sodiums of an alkoxide's cube. With no such atom by one of them
  they are bonded by distance, as K2 is. Any other metal to metal is by
  distance alone.
- What is left open so is a line of the molecule's notice (docs/WORKSPACE.md,
  *Said over it*): "Mn-O at 2.45 Å: bonded or not, left open". *Compare bonding*
  says of a bond of its reference that the distance does not say, that the two
  are ions, or that they stand in one place, each for what it is. Where a step
  is given a reach of its own, that reach is the one asked.
- Which other donors are near enough is by distance alone: the waters round a
  sodium, a potassium or a calcium are bonded as they were.
- A bond the file states, by a PDB file's CONECT record or a molfile's bond
  block, is kept whatever it joins.
- Where a file leaves its hydrogens out, a carbon's bonds are counted without
  them. An agostic ethyl's far carbon then cannot be told from an ethene's,
  and is bonded if it is in reach.

Every reader of bonds by distance asks the same: a file as it opens, a
trajectory frame by frame, *Compare bonding*, and whether a calculation left
a compound the one it was given. Only whether two geometries are the same
conformer goes by distance alone (`pairsInReach`), being asked how the atoms
stand and not what is bonded.

### Coordinates in a text

Built 2026-10-15 (`lib/io/coordinates.ts`; the maintainer's request: a
paper's supporting information, printed, made into 3D structures with no
tidying by hand). Text holding atoms' coordinates becomes the structures
it holds, shown first in a card - each its name, which can be changed, its
atoms, its formula, its notes and what looks wrong - and those ticked
placed in 3D as a set of their own, laid out as a step's results are, in
free space nearest where they were asked for, one step to undo
(`placeAsSet`, `workflow/setsLaid.ts`). The set is named for where they came
from - the PDF's name and its page or pages (*made-up-si.pdf, p. 2*), the
text's name, or *Pasted structures* - and can be renamed as a chemist's
set is (docs/WORKFLOWS.md). Each molecule is bonded by distance, its bonds'
orders unknown, as an XYZ file's; its chip says its name always, with its
energy where a note gives one in hartrees, and a click on it opens what
the text says of it - its charge and multiplicity and its notes (*In the
text*). Its energy is an electronic energy a note names as one - E (or
E_SCF, Etot, E_tot, E_el, E_elec), Energy, or the electronic, total, SCF,
final or final single-point energy, after "=" or ":" - in hartrees, said
after it or in its bracket, or not said where the bracket names a method;
or a line of a program's printout as the program's plugin added declares
it (`quotedEnergies`, PLUGINS.md; 2026-11-01), named as it says - the
Gaussian interface's "SCF Done: E(...) = ..." as "E(...)", the ORCA
interface's "FINAL SINGLE POINT ENERGY" line with no "=" as the final
single point energy. A
bracket after the name says a method (its basis after a "/":
RB3LYP/6-31G(d), CCSD(T), B3LYP-D3(BJ)/def2-TZVP) or a unit, nothing
else: one with a space or a "+", a word of another quantity or a part
of one (ZPE, corr, thermal, solv, rel, gCP, CP, vdW, BSSE, XC, ...), a
dispersion correction alone (D3) or a lone
T, G, H or S is no electronic energy's. Its name is kept with it
("E(MP2)") as what its energies are, and is what worked its energy out
wherever its energy is read - a set's table, a diagram's ΔE - so that
energies named otherwise are never set against it. Any other quantity -
a zero-point energy, a correction, a free energy, an enthalpy, a sum of
them - is a note only, never its energy; and where two notes give two
that differ, it is given none, and says why.

- **Where from.** Pasted on the page, where nothing else on the clipboard
  reads as a structure (the card offers *Paste as text* as well, to put
  the words on the page instead); pasted in Quick Add's SMILES field; *3D
  structures* in a PDF's menu, on the words selected or in a box drawn; and
  in the menu of a text in the column, on what is selected or the whole
  text, and of a text's sheet. A text file opened or dropped opens as a
  text, as ever (the maintainer, 2026-10-15).
- **A calculation's output is no text of coordinates.** Where what is
  pasted, in Quick Add or on the page, or the text or part of it chosen
  for *3D structures*, begins as a program's output does - its program's
  banner, told as a file's is (*Open, drop, paste*) - it is read as that
  output opened is, by its reader, and put down there: its molecule, its
  energies and its calculation, as Open gives them. Where only a plugin
  not added reads it, Meno says so and names the plugin, as Open does;
  nothing of it is read as coordinates (2026-11-01; `lib/calc/probe`
  `outputKindIn`). A part of an output chosen without its banner - a
  geometry copied out of it - is coordinates in a text, as any.
- **An atom** is an element - its symbol as it is written, or its atomic
  number - and three numbers with a decimal point or an exponent, read from
  the words in turn rather than the lines, so a line broken anywhere reads
  whole: `C 1.2 3.4 5.6`; its element as a label of up to four letters and
  digits (`C1`, `H1A`); one whole number between, read as nothing - no
  meaning is given it (`C 0 x y z`, `C -1 x y z`); its items apart by
  spaces, tabs or commas; `1 C x y z`, numbered. A minus printed as a
  typographic minus or a dash reads as one.
- **A table of atoms a program prints in a form of its own** is read as
  that program's plugin declares it (`quotedTables`, PLUGINS.md;
  2026-11-01): its headings and the heads of its columns, never a
  structure's name, and its columns in turn - the Gaussian interface's
  orientation tables, a row of centre, atomic number, type, x, y, z. Only
  where that plugin is added: where only a plugin not added declares it -
  one here, or one on offer online, by its catalogue entry
  (`quotedTables`, PLUGINS.md, *Plugins online*) - none of the table is read - its rows read as nothing else either - and
  the card says so, naming the plugin (*A table as its program prints it:
  the Gaussian interface plugin reads it, once added in Settings,
  Plugins*), not to be placed.
- **Left out**: a page's number set alone ("S12", "Page 3 of 40", "- 4 -")
  and a line of words set again and again (a running head, a journal's
  foot); from a PDF, besides, a line near a page's top or foot set there on
  another page too, its numbers aside. And what only looks like atoms:
  a crystal structure's table - fractions of its cell, on lines with a
  value's uncertainty in brackets (`0.41270 (14)`) or a hydrogen's
  displacement starred (`0.037*`); a table of positions numbered 1, 2, 3
  with values beside them (an NMR table's shifts), atoms written by
  atomic numbers that count up one by one as no molecule's do; and a lone
  atom met among a text's words or another table's numbers (an elemental
  analysis, a peak list with the page's number in it) - one atom is a
  structure only where an energy, a charge and multiplicity, a count or a
  table's heads before it say it is one.
- **A structure's own**: its name, the line before its atoms nearest them
  that names something - not a note, a table's heads or numbers alone; its
  charge and multiplicity, on a line of their own ("0 1", "0,1") or said in
  words, on one line or two ("Charge = 1 Multiplicity = 2", "charge: -1",
  "spin multiplicity: 1") - never two numbers at the end of a title ("TS 2
  1", "Conformer 12 3"), unless the text's lines' ends were made spaces and
  they stand right before its first atom; its count of atoms, said ("52
  atoms") or set alone as an XYZ file sets it; and its notes, lines of
  energies, frequencies or its method ("E = -1234.5678 Hartree", "SCF
  Done", "Imaginary frequencies: 1") - those written after a structure's
  atoms and before the next's name are its. A number set alone is its count
  where it is as many as its atoms; otherwise, nearer its atoms than any
  other name, its name - a compound's number set over its coordinates.
- **Where one ends**: at words between atoms, and where numbered atoms
  begin again at 1, or a count set alone is followed by as many atoms. A
  page's number between two atoms is passed over, unless it counts the
  atoms after it. Two parts that words set once (a page's foot) part are one
  where together they bond as one and no atom of either stands where one
  of the other does: two structures each about the origin stand in each
  other's place.
- **Said, never guessed** (2026-10-23). The lines among a structure's atoms
  that are none of them - a page's number, a running head, a table's heads
  set again on the next page, a caption - are left out and listed on the
  card under it (*3 lines not read: S12 · Supporting Information S13 ·
  Atom X Y Z*). A line among them that looks like an atom's but does not
  read as one (an element and two numbers, a number with a letter in it),
  or one that names a charge or multiplicity that does not read, keeps the
  structure from being placed: the card names the line, and it cannot be
  ticked. So a molecule split over two pages comes out as one, its
  table's heads on the second page left out, and nothing is half-read.
- **Bohr**: where the text says so ("bohr", "a.u.", "atomic units",
  "Units=Bohr"), the lengths are turned into ångströms (CODATA 2018), and
  the card says so - but not where atomic units are said of an energy only
  ("SCF energy (a.u.) = -154.98"): that says nothing of the lengths.
- **Columns.** From a PDF, each word where it lies: line by line, a page's
  two columns one after the other, where the words either side of a gap in
  the page's middle half each make whole atoms on their lines - two at
  least each side - or one side's atoms stand beside the other's words (a
  column of each structure's energies beside its atoms), so that a table's
  x, y and z set far apart stay one. The gap is looked for between lines
  of numbers only, and a line run on across it as a line runs - a heading
  over both columns, a word set over the gap - is read whole where it
  comes.
  Pasted text has no places: two atoms whole on a line are two columns read
  across, each a structure, an atom alone on its line (one column run on
  past the other) given to the one it bonds to as an atom can (no H bonded
  twice, no two atoms closer than any bond); atoms of two structures taken
  in turn are parted every other one, where each part is then whole. Where
  neither tells them apart, the card says the columns came mixed and that
  structure cannot be ticked - nothing is guessed.
- **What looks wrong**, said in the card: a count the text gives that is
  not the atoms found; an atom more than 4 Å from every other; two atoms
  closer than 0.6 Å (H2's bond, the shortest, is 0.74).
- Tested on texts made up for the tests - water, methane, ethanol set out
  as a supporting information's pages set them, with page ends, two
  columns, running heads and feet and broken lines; no paper's text.

### Calculation output

| Kind | Told by | Read by |
| --- | --- | --- |
| ORCA, Gaussian, xTB output; Gaussian formatted checkpoint; since step 3, every program cclib reads | each program's banner, as the plugins added that read it bring it in their manifests | each program's own plugin, for what its program writes, by default: the ORCA interface (plugin, uv; ORCA's output), the Gaussian interface (plugin, uv; Gaussian's output and its checkpoint) and the xTB plugin (plugin, pixi; xtb's output, a job's log read the same way, and its frequencies in Gaussian's form); cclib (plugin, uv), a reading of its own where chosen in *Files* |
| Molden file | `[Molden Format]`, as PySCF's manifest brings it | PySCF |
| Cube file | its layout: two comment lines, four lines of a count and three numbers (`CUBE_MARK`) | cube (built in, web worker) |

A reader is a process of its own - a Python sidecar for a plugin, a web
worker for a built-in - spoken to in JSON lines (`lib/calc/client.ts`,
`builtin.ts`). A kind's reader reads it - the one chosen in *Files*, else
Meno's own, else the plugin of the program that writes it, else the first
added (`readerFor`) - and each chosen to read it as well does; what each
finds is kept as its own (`combine`); Meno checks every answer (`checked`,
`readResults`) - the same checks a saved workspace's results go through.

## What goes out, as built

| Way out | Written by, where | Kinds | Carries |
| --- | --- | --- | --- |
| **Save, Save As** (`fileActions.ts`) | main thread, then Meno's writer of documents (`writeDocument`, `src-tauri/src/savefile.rs`) | `.meno` only | everything on the page, with the files it keeps |
| **Export…** (the selection's menu; `fileActions.ts`, `lib/io/writers.ts`) | main thread, or the plugin that writes the kind | MOL, SDF, RXN, PDB, XYZ, SVG, PNG and PDF by Meno; for molecules in 3D, what the added plugins write | the selection: the drawing; SDF each molecule in 3D at the frame shown, or every frame a record; PDB the molecules in 3D alone, an entry's in its residues; XYZ the molecules in 3D alone, their atoms only, a block a frame; SVG the page as drawn, pictures as they are, molecules in 3D as the picture Meno draws of them - where that cannot be drawn, no file, and said (the maintainer, 2026-12-02; docs/WORKSPACE.md, *Measurements*) - no record; PNG the same picture in pixels; PDF one page as large as it, the pages of PDFs among it too; each as wide as asked (*Save and Export*) |
| **Copy, Cut** (`clipboardActions.ts`) | TS makes each flavour but the DIB, Rust makes the DIB from the PNG (`dib.rs`) and puts them all on the clipboard (`clipboard.rs`) | Mac: the record, MOL, RXN, GVML (with EMF; with the PNG for molecules in 3D alone), PNG. Windows: the record, MDLCT and MOL, RXN, GVML, PNG, EMF, DIB, or an OLE object in place of GVML and PNG | the record carries molecules in 3D and their results; a surface promised stays a promise |
| **Copy as SMILES** | Meno's own writer, then the clipboard as text: no plugin is asked | SMILES as Meno writes it from the drawing, the text the structures table shows (`drawnWritten`, docs/WORKFLOWS.md, *A structures set as a table*): Kekule, as drawn, not a canonical text - toluene `CC1=CC=CC=C1` - each label written as its group's atoms - one that names a ligand bound to a metal face-on, Cp, Cp*, allyl or cod, bound as the same ligand drawn on its middle is, on a main-group metal too (Cp*Li, Cp2Mg, Cp*2Sn) -, configurations as Meno reads them of the drawing, an allene's hand by an `@` or `@@` on its middle atom (`CC=[C@]=CC`) and a butatriene's cis or trans by a `/` or `\` at each end (`C/C=C=C=C/C`) among them, and the E or Z of each of two double bonds side by side on a small ring's own (`C/C=C/C1=C(\C=C/C)C(=O)NC1=O`: a ring of seven atoms or fewer holds its double bond cis, and the marks at both its ends say so) - and where the drawing states stereo that this SMILES does not write (a biaryl's axis, a square pyramid's, one N of a diaziridine's two, a wedge at a centre two of whose groups are alike, such as a tert-butyl's carbon, four donors in a plain cross at a metal a tetrahedral one could be, but not where one ring holds all four, a haem's), the rest is copied and it is said at the atoms: "Copy as SMILES: stereo drawn, not written here."; its AND and OR groups and its R groups' numbers in the block after it (*The block between bars after a SMILES*); a reaction SMILES, "reactants>agents>products", where the selection shows one reaction - its molecules in their roles as an RXN file has them, each written so, those of one role after a dot, an atom mapped by the arrow's atom map with its number (`reactionForSmiles`) - and refused, saying why, where it shows more than one arrow, an arrow that means no reaction, or nothing on one side of it: never its molecules as one mixture (2026-10-22); refused too, saying so, where a metal's ligands are not stated. A ring, a chain or a double bond bound to a metal at its middle is written with a bond from the metal to each of its atoms, the text the same compound has when it is drawn so (`chem/etaLines`); where the ring's groups make its two faces unlike and the drawing shows which one its metal is on, each atom of that ring is marked `@` or `@@`, and it is read back as the same hand. A bond to some one of several atoms, or to the middle of atoms no metal is on, is refused ("Copy as SMILES: a bond to the middle of several atoms has a SMILES only where a metal is bound to all of them.") | the selection's structure |
| **Copy as text**, in a table's menu | `tableAsText` (`utils/tableOnClipboard.ts`), then the clipboard | tabbed text and an HTML table | the whole table; raised, lowered, bold and italic letters in the HTML |
| **Office live link** (Windows) | TS, then Rust `ole_update` | the record and EMF in the object | as `.meno` does, the surface shown included |

**The label fonts.** A copied picture's EMF names its labels' font -
IBM Plex Sans, regular or bold, upright or italic (`lib/chem/emf.ts`) -
and Office draws them in it only where it is installed. Meno carries the
four faces (`src-tauri/resources/fonts`, SIL OFL 1.1, IBM's release
v6.4.0) and installs them for this user: on Windows the installer runs
`Meno.exe --install-label-fonts`, which puts each face not yet in
`%LOCALAPPDATA%\Microsoft\Windows\Fonts` there and lists it under this
user's fonts, keeping which it put under `Software\Meno\LabelFonts`;
uninstalling runs `--remove-label-fonts`, which takes out those and no
others. On the Mac Meno puts each face not yet in `~/Library/Fonts` there
at start, quietly, a line in its log. A face of the same file already
there is left as it is. Settings, *Copied pictures*, says whether the
four are installed (`label_fonts_installed`; `src-tauri/src/labelfonts.rs`).
To share a deck with someone without them, PowerPoint's *Embed fonts in
the file* carries them in it (the manual says so).

**A written picture shows what the page shows** - Export's SVG, a copy's
PNG and EMF, a print frame's PDF. Its words are text, not outlines, so a
program that opens the SVG sets the letters again; what it would set
otherwise, the file says (`lib/chem/svgPieces.ts`). *Spaces*: a run's
spaces at its start, its end or side by side ("(cat.)" after the 4 of
H2SO4) are taken out by a reader that is not told to keep them, and
programs differ in what tells them. The letter after such a space
therefore has its own place in the file, which every reader follows, and
`xml:space` keeps the space itself for whoever copies the words.
*Letters* stand where the page's text renderer draws them: kerned by the
typeface's file as that renderer reads it (`lib/chem/kerning.ts` - its
GPOS table, and the older `kern` table only in a file without one, so that
Times New Roman is not kerned, though a browser would). One function gives
the places (`letterPlaces`): the EMF's letters all have theirs, and an SVG
gives its own to each letter that does not follow from the widths of those
before it, and tells its reader not to kern besides (`font-kerning`).
*Bold and italic letters* are the typeface's own on the page as in a
picture (docs/ARCHITECTURE.md, *Bold and italic*), so they follow from
their own widths; where the page thickens or leans the upright letter for
want of its own, every such letter is given its place. How wide a run is taken to be, for
what is set after it or for a line's middle or end, is still its letters'
own widths, on the page and in every picture alike. *An
aromatic circle* has the plain bond's pen, in both the EMF's drawings.
*A text's size* is the one the layout gives it (`textSize`), on the page
and in every picture: an atom number, inv and ret, and1 and or1, a query
bond's S/D and a bracket's n are 0.8 of the labels' size, words given a
size of their own at theirs. *A structure shown magnified* is written as
large as it is shown, its lines and letters with it (docs/WORKSPACE.md,
*Magnified display*): a picture hands each atom to the layout as the page
does (`layoutAtomOf`). *A copy's PNG* is drawn by the web view from an SVG
in which the letters are shapes, not text (`createSVG`'s "drawn",
`lib/chem/svgOutlines.ts`): the page's own letters, from the same files, a
bold or italic one with no letter of its own thickened or leaned as there.
Text would not do: the web view gives an image only the typefaces that come
with the computer, not those installed since, and one the image carries is
read only once a letter needs it. For a letter the typeface before it lacks,
a Japanese one beside Arial, that is after the image has said it is
ready, and the first copy of such words had none of them, or none of their
line. With no typeface in it, there is nothing to wait for. The files are
read before the picture is laid out (`utils/withLetters`). Words with a
letter no file has a shape for - an emoji - or whose letters join, take
marks or run from the right are left as text, the whole run of them, in the
computer's own typefaces, which are there at once. So are the words a file
of Meno's was to draw that is missing or refused, or that has not come in
ten seconds (`ui/fonts/fileWait.ts`): a slow file is waited for, and no
picture waits for ever, or leaves a letter's place empty. A Chinese,
Japanese or Korean letter or an emoji left as text is given an em, so that
the picture is as wide as the words. An SVG that is exported waits for its
files in the same way. The picture a conversation is shown is made as a
copy's PNG is.

**The letters an EMF's typeface has not** - Japanese ones in Arial, an
emoji. An EMF carries no typeface: its text is characters, never numbers of
a typeface's glyphs, with the name of the typeface each is looked up in, so
it stays text and is set in the reader's own typefaces. It has every word
twice, for GDI and for EMF+. GDI finds a letter its typeface has not in
another; EMF+ looks in the one named alone, and draws an empty box. So
`lib/chem/readerFaces.ts` divides a run where its typeface has not the
letters, and names those one that every Windows has, with the character set
of their writing:

| Letters | Typeface | Character set |
| --- | --- | --- |
| Japanese | Yu Gothic | SHIFTJIS_CHARSET |
| simplified Chinese; the newer elements' names and other characters no code page has | Microsoft YaHei | GB2312_CHARSET |
| traditional Chinese | Microsoft JhengHei | CHINESEBIG5_CHARSET |
| Korean | Malgun Gothic | HANGUL_CHARSET |
| signs, Greek, raised and lowered letters, a vector's arrow and a key's cap | Segoe UI Symbol | DEFAULT_CHARSET |
| emoji | Segoe UI Emoji | DEFAULT_CHARSET |
| Chinese characters beyond the Basic Multilingual Plane | SimSun-ExtB | DEFAULT_CHARSET |

A word - East Asian letters with nothing between them - has one typeface,
however it is marked: the drawing's own where that has every letter of it,
or else the first that has them all. Korean is asked for words with Hangul
alone; then the writing the text is in, which kana tells to be Japanese and
characters alone the writing whose code page has the most of them; then
Japanese, simplified and traditional Chinese in turn. Where two have as many
it is Japanese, as the page draws them (a word such as "temperature", 温度, is
the same in both). The text is the whole of the words typed together: each of
its lines, and each word of a spread one, is told what it is among
(`TextItem.among`), so that a word broken over two lines has one typeface
too. Only a word that no typeface has whole is divided: at its Hangul, and
then letter by letter. IBM Plex Sans JP does not count as having
them: it comes with Meno, and a reader has it not.

Each letter is told the place it has on the page, so nothing beside it moves,
whatever the reader's typeface has for its width. Emoji are the exception:
Segoe UI Emoji has every one of them 2812 units of 2048 wide, and the page
keeps an em for one. In an EMF an emoji has the room it takes there, and what
follows it in its line stands after that; so a line with an emoji can be a
little wider in a slide than on the page, and the picture is made as wide as
that line. In an atom's label the letter on the atom stays there, off its
bonds, and what is before it stands further back. The page and the other
written forms do not change by it.

The picture's frame is the page's where the ink of such letters stays within
it, and larger, to any side, where theirs would be cut off: an emoji is taller
than a capital, a squared unit an em wide where the page gave it the room of
a white square. How far each typeface's letters reach is `inkReach`'s, at the
most. The words are therefore set before anything is written, and a larger
frame moves the whole drawing in it alike, at its own size: the records say
the frame's size, and so does what goes beside the picture on the clipboard.

EMF+ looks up a letter by one code unit, which most emoji are not; an emoji,
and any letter beyond the Basic Multilingual Plane, is therefore a string of
its own ([MS-EMFPLUS] 2.3.4.14), set by the top of its line. Half of such a
letter, left in words by a cut through it, is in no record. Two emoji joined
into one are drawn there side by side. A mark an EMF's typeface
has not - the arrow over a vector, the cap round a key's digit - is written
apart from its letter, which keeps the drawing's typeface, about the middle of
it, and higher over a tall letter. Letters of other scripts an EMF's
typeface has not - Thai, say - are still named it.

Every file a chemist chooses where to put - a workspace saved, an export,
a text, a style, a procedure, a picture or film, a PDF - is written by one
writer, whole or not at all (*Save and Export*, *A document is written
whole or not at all*). Meno's own files, kept in its folders - its
settings, its environments' notes - are not.

Which bond is in front where two cross (`Bond.behind`, with `behindLaid`
for those Clean-up laid and `noGap` for a crossing the chemist wants
whole; docs/EDITOR-2D.md) is kept in the .meno and carried by the Meno record -
on the clipboard and in an Office picture or object. A MOL, SD or RXN
file has no place for it: nothing of it is written there.

Never written: an EMF as a file, anything printed or dragged out.
Plugins write nothing that leaves them (a temporary copy of the output,
deleted); the chemistry worker answers over its pipe.

A saved workspace keeps each molecule's results and, for a promise, the
output's name and SHA-256: the value of the one shown is kept; the others
are asked for again only once that output is opened in the session, by the
reader that gave them, added.

### Atom numbers in files

A molecule is written in its own order, always: the order its file gave
it, or its making gave it (a drawing's atoms in its structure's order,
then their hydrogens) - the order *Atom order* numbers on its balls, and
the one a calculation's output numbers its atoms by. A map never reorders
it: mapped or not, its rows are the same, line for line. Its atom-map
numbers go in the format's own field for them, where the format has one:

- **A MOL file, an SD file's records and a molfile copied**, drawn or in
  3D: the atom block's atom-atom mapping field - V2000's mmm, V3000's aamap
  ("CTfile Formats") - 0 for an atom with none. A molecule in 3D's numbers
  are those of the frame written, as its balls show them (one place gives
  them: utils/atomNumbers `atomNumbersOf`, through
  utils/mapNumbersWritten): each record of an SD file of every frame
  carries its own conformer's - two alike hydrogens swapped with their
  places - and a conformer whose numbering was not resolved carries none,
  never the first frame's. A number past 999 is written in V3000, as V2000's
  three columns cannot hold it (lib/chem/molWriter `needsV3000In3d`).
  Before, a molecule in 3D's records carried no map numbers at all.
- **An RXN file**: the same field, the arrow's map's numbers
  (docs/ATOM-MAPPING.md).
- **A SMILES** (*Copy as SMILES*): the atom's class, `[CH3:9]`.
- **An XYZ file** holds elements and places only: no number is written,
  and a mapped molecule's file is the same as the molecule's unmapped.
- **What a plugin is handed** is written as before: its own order, and no
  map numbers.

Meno's own readers read them back: a MOL or SD file's mapping field gives
the atoms of a drawing, and of a molecule in 3D, their map numbers - shown
on the molecule's balls under *Numbers*, *Atom map* - and Meno's SMILES
reader reads a class (lib/chem/smiles `readSmiles`). Tested both ways,
writer to reader, in `ui/features/Workspace/mapNumbersInFiles.test.ts`.

Two writers put a molecule in map order on purpose: *Export reaction in
3D...* and a workflow's *Atom map* step (`lib/steps/reaction.ts`). A
program that goes from one side to the other - a nudged elastic band,
QST2, an IRC's ends - needs line k to be atom k on both; what they write
is a new record whose own order is the map's (docs/ATOM-MAPPING.md).

### XYZ written

Export offers XYZ for molecules in 3D (the selection's menu, beside MOL,
SDF and PDB; molecules in 3D alone: the format holds no drawing and no
bonds). There is no official specification; Meno writes the common
definition (`writeXyz`, `lib/chem/xyzWriter.ts`):

- Line 1: the number of atoms. Line 2: a comment. Then one line for each
  atom: its element's symbol (padded to two), then x, y and z in ångströms,
  each with eight decimals, in columns. A file of several frames repeats
  the block, with no blank line between.
- The atoms are in the order the molecule has them (the numbering a
  calculation uses, counted from 1) - never reordered - hydrogens included.
  Charge, isotope and unpaired electrons are not written: the format has no
  place for them.
- The comment is the molecule's name (the file's own name where it has
  none), then, where there are several frames, `frame i/n`, then, where the
  frame's energy is known, `E = <hartrees to ten decimals> Eh`: for
  example `water frame 2/3 E = -76.0261000000 Eh`. Where the frame did
  not finish - it failed, or whether it finished is not known, its file's
  record of which frames failed not read - why, after it, as an SD file's `> <Failed>` says it:
  `oh frame 2/2 E = -75.3900000000 Eh failed: not converged: stopped at
  200 cycles`, so that no reader takes its energy for a result. On one
  line, and plain text, which programs that read the layout take as a
  comment. No method is written: Meno does not hold one for an energy.
- A frame with a name of its own - read from a file's comment line, or
  a record's title where records were joined as conformers - is written
  with its energy, where it is known, and then its name, in place of the
  molecule's name and `frame i/n`: `E = -76.0261000000 Eh conformer A`,
  or `conformer A` where it has no energy. Read back, it is that name
  again. An SD file written with every frame titles each record with
  its frame's name, where it has one, else `<name> <i>`.
- The writer's option *Molecules in 3D* says the frame shown (one block a
  molecule) or every frame (a block each, in order). Several molecules
  selected are written as SDF export writes them: one after another, each as
  it is in its file - not placed on the page as one system.
- Meno's own reader reads the file back: the same atoms in the same order,
  the coordinates to the eight decimals, and each frame's energy by that
  `E = ... Eh` pattern - a pattern of
  Meno's own, which needs no plugin (a program's patterns are its plugin's;
  `utils/xyzEnergies.ts`). A one-frame file's comment line is read by the
  same rule as a frame's in a longer file - its name, and its energy where
  the rule finds one - and kept with the molecule, so that a join and an
  export keep them; a molecule of one frame shows no chip for them, and
  looks on the page as one without them.
- **A frame's name is its comment line** (`xyzFrameName`,
  `lib/chem/xyzWriter.ts`): of a file of one frame or more, each frame's
  comment line as written, less the energy Meno reads from it in its own
  form (`E = <n> Eh`), trimmed - none where nothing else is on it. Meno
  reads no other form into the line: a writer chooses what is shown by
  what it puts there. The name stands beside the frame's number on the
  molecule's chip, cut at 14rem, and whole in the chip's details as it
  opens; it names the frame's row in a set's table and its entry in a
  workflow, and stays that conformer's own in every set a step makes of
  them (workflow/run `moleculesOf`): the first's names no other. A line in Meno's own form for a frame with no name - less
  the energy, `<text> frame i/n`, where `i` is the frame's place in the
  file, counted from 1, and `n` the file's frames - gives no name, so
  that a file Meno wrote reads back as it was: unnamed frames unnamed,
  named ones named. A line whose numbers are not the frame's own
  (`run 7 frame 9/3` on a third frame) is a name like any other.
- **Each frame keeps the energy its line gives.** Where some frames' lines
  give one and others' none, the frames that have one keep theirs and the
  others have none - the chip says "no energy" of such a frame, and its
  height above the lowest is of the frames that have one. What needs every
  frame's energy - shares - is not worked out ("#2 has no energy, so no
  shares are given"). Saved in the workspace, a frame with no energy is
  `null` in its molecule's `energies`; its frames' names are its
  `frameNames`, "" for a frame with none.
- A frame whose elements are not the first frame's, in the same order, is
  kept, its atoms the first's - as before - and the molecule remembers it
  (`atomsDiffer`): its frames are not offered as conformers.

### A structure's name on the page

A name that follows its structure (docs/EDITOR-2D.md, *Text*) is written in a
`.meno` file as the text it is, with the key of the structure it names
(`name.of`) and whether its width was given by hand (`name.wide`). A name whose
key is its structure's is opened as it was saved; another is asked anew.
Pictures, copies for other programs and printed pages leave out a name that is
empty or not its structure's at that moment; Meno's own record in them keeps
it. Version 0.1.39 reads it as plain text that belongs to the structure, leaves
out an empty one, and saves it without the key: it follows no more.

### The settings file

Meno's settings are kept in `settings.json` in its data folder. Since
2026-10-21 it holds only what the user changed - what differs from the
defaults - and not every setting (the maintainer: so that a default changed
later reaches everyone who never touched it).
- Within a setting, only the part changed is written: one plugin's role,
  not the plugins' other settings.
- A drawing style chosen, and a 3D style chosen, are written whole where any
  part changed. A preset and its changes are read only together; a 3D
  style's two looks are never the same.
- What the file does not hold is the default as it is then. A file written
  before holds every setting; it is read as it is, and written back with
  only what differs from the defaults now. A value it held that is no
  longer the default - 2x drawing resolution, say - stays as it was.
- A value the user sets that is the default as it is then is not written:
  it is the default, and follows it if the default changes later. Only a
  value that differs from the default is kept as the user's own.
- The templates a chemist keeps (`templates`; docs/EDITOR-2D.md,
  *Templates*) are in it, each an id, a name and its drawing in the form a
  copy writes (`recordText`), read as a copy is, so that one kept by an
  earlier Meno is brought to the form of the day. One in a form of a later
  Meno is kept as it is, shown in Settings as not read here, and put down by
  no name. A file from before there were any has none.

## What is unclear today

Each point is resolved by the plan below (see *Every point resolved*).

1. **"Reader" means two things.** `lib/calc/readers.ts` holds a
   `CalcReader`: two patterns for the energies CREST, xtb and ORCA write on
   an XYZ file's comment lines. It says these "are to become plugins".
   `lib/calc/catalog.ts` holds the reader plugins. The two share no code
   and meet only in `Molecule3D.energies`.
2. **What a file is, is decided in five places.**
   - `openedAs` decides the tab, from the extension, `detectFormat` and
     `outputKindOf`.
   - `processFileContent` decides again, and always asks `detectFormat`
     first. A calculation output that holds a `V2000`, a line ending
     `M  END`, or starts like an XYZ file is read as a structure.
   - The drop's `STRUCTURE_FILE` pattern decides by extension.
   - The clipboard's order decides by flavour.
   - Each reader detects again inside itself: cclib's `ccread`, and PySCF's
     own Molden test.

   The order goes by family - structure formats before outputs - not by
   how strong the evidence is.
3. **Built-in readers are listed twice:** in `READER_PLUGINS`, and in
   `builtinWorker.ts`'s own map, kept in step by hand.
4. **A reader is found by its shown name.** Results keep `from` as
   "name version", and `asks.ts` and `sources.ts` find the plugin by the
   name's start. A renamed reader would lose its results' promises.
5. **The cube reader is listed in Settings beside the plugins**, as
   "Comes with Meno", with an overlap row of one choice. MOL, SDF and XYZ,
   which Meno reads as it reads cube, are not listed.
6. **A calculation's geometries come in as XYZ text.** `calcResult` writes
   them as an XYZ file (`xyzOf`) and reads that back.
7. **Every reader added reads every output of its kind**, and opening
   waits for the slowest (`Promise.allSettled` in `readOutput`).
8. **A reader that fails is said only to the developer console.**
9. **Office's record reaches the canvas under a made-up name,
   `office.meno`**, so the `.meno` suffix stands for two formats.
10. **Open reads every file as text, through an `<input>`, and keeps no
    path.** As a result:
    - the first Save always asks for a name;
    - a saved workspace cannot find the output its promises came from
      (WORKSPACE.md planned to keep "where its output was");
    - a binary kind cannot be read.
11. **Closing a tab with unsaved changes offers no Save.**
    `ConfirmDiscard` still says that nothing can be saved yet.
12. **SMILES is copied two ways.** The menu goes through Meno's clipboard
    (Rust); the SMILES panel's button goes through the browser's.
13. **SMILES is read one way, by Meno.**
    - Every SMILES is read by Meno's own reader (`lib/chem/smiles.ts`,
      its three passes in `smilesText.ts`, `smilesGraph.ts` and
      `smilesMeaning.ts`, its stereo tables in `smilesStereo.ts`): what
      the chemist types or pastes into the SMILES field or onto the page;
      a compound found by its name whose service gave a SMILES; what a
      step such as Generate makes; the
      SMILES of abbreviations, ligands, reagents and counter-ions; the
      chemist's own abbreviations, typed in Settings; Quick Add's test of
      whether a text is a SMILES; and a conversation's put-down, search
      and rewrite. What it reads goes straight to the one door and is
      laid out once, as Clean-up lays a structure out
      (`chem/fromSmiles.ts` `ownSmilesPlaced`, `laidOut`'s `unplaced`):
      no drawing is made first. The door is given the reader's own
      bond orders and H (`utils/smilesDrawn.ts` `smilesUnplaced`), each
      centre's and double bond's configuration, its axes and odd
      cumulenes, the double bonds it leaves open, and each marked metal's
      donors set round it as its mark pairs them; a plain H written on
      a marked centre is that centre's own, folded into it; a `*` is an
      R; and a configuration that states nothing - at an atom that is no
      centre (a metal, a CH2), or where two of a centre's groups are
      alike and the structure is written the same without it (an
      isopropyl's CH) - is not drawn (OpenSMILES, *Writing SMILES:
      Normalizations*); a mass number tells two groups apart, so a
      centre only an isotope makes one (`C[C@H]([2H])CC`) keeps its
      configuration, and so does each `*`, a group left open, which a
      template numbers (`F[C@](*)(*)Cl`). Where the door cannot keep a marked metal's pairs
      it lays the structure out again with its large groups written by name,
      then, where that has not the pairs either, with none set, and the
      metal is marked as not given. One typed, pasted or
      made by a step keeps each atom class as its atom's map number
      (`[CH3:1]`), and a bracket atom one or two short of the H's the
      page counts there is a radical - one unpaired electron a doublet
      (TEMPO's `[O]`, `[CH3]`), two a triplet for any element but these
      (`[O]`, `[NH]`), as a MOL file's RAD gives them; more, none (`[C]`).
      A carbene's carbon two short is a singlet, its two electrons a pair,
      where an atom beside it has a lone pair to give it - an N, an O, a
      sulfide's S, an F, a Cl or a Br: an N-heterocyclic carbene
      (`CN1C=CN(C)[C]1`), a methoxycarbene, CO written `[C]=O`,
      dichlorocarbene - and so is a silylene and a germylene. Any other
      (`[CH2]`, `CC[C]CC`) may be a singlet or a triplet: the drawing marks
      neither, and it is said, "Its 1st atom, [CH2], is a carbene, and
      whether a singlet or a triplet is not given: a calculation takes a
      singlet unless given its multiplicity." A carbon short beside a metal
      (`CN1C=CN(C)[C]1[Ag]Cl`) has no electron of its own: it is a carbene
      on that metal, its pair the metal's
      (lib/chem/perception/lonePairs `pairedAsDrawn`). So are the atoms of
      an adduct written by a plain bond (`C[P](C)(C)[BH3]`,
      `CN1C=CN(C)[C]1[BH3]`): the donor has the H's it is written with and
      no electron of its own (docs/EDITOR-2D.md, *A pair lent by a plain
      line*). Where Meno's engine cannot lay it out, or
      its drawing would leave out what the text gives, "It could not be
      laid out." stands where the drawing would be: never a drawing short of
      its text, unsaid. A plugin chosen for SMILES (PLUGINS.md, *Several
      plugins, one role*) reads and draws one in Meno's place. Meno's reader reads
      OpenSMILES whole:
      - the organic subset, each atom's H by the specification's rule;
        atoms in brackets with isotope, H, charge (-15 to +15) and class;
        `*`;
      - aromatic atoms (`b c n o p s`, and in brackets `se as`, with `te`
        besides - no other lowercase symbol: `[si]` is refused, with the
        form to write), given single and double bonds as written and
        never an H nobody wrote: a ring that cannot alternate, or an
        aromatic atom in no ring, is refused. Whether they can is asked
        ring system by ring system (`kekulizedBySystem`), so a long chain
        of rings reads in time that grows with its length;
      - branches, ring closures (digits and `%nn`, a number used again
        once closed, a bond symbol on either end) and `.`. An atom's ring
        digits come before its branches, as the grammar has them: `C1(C)`,
        never `C(C)1`. A `/` or `\` on a ring bond is written at one end
        of it only;
      - every stereo mark, each kept with its neighbours in the order
        written: `@` and `@@`, `@TH1-2`, `@AL1-2` on an allene's middle
        atom, `/` and `\`, `@SP1-3`, `@OH1-30` and `@TB1-20`. A bare `@`
        on a metal, or on such a main-group atom, of six neighbours is
        `@OH1`, as the specification's own
        table writes it. A centre's own H is placed only by a tetrahedral
        mark; at `@TB`, `@SP` or `@OH` it is written as an atom, `[H]`.
    - A SMILES ends at a space, a tab or a line break. In a field a person
      types in, text after one is refused, naming which it is; where a
      SMILES is pasted or listed with a name after it, the rest is
      ignored (`after`).
    - Where it goes beyond the specification is said once, by rule, in
      *Where Meno's reading goes beyond the specification*, above.
    - A SMILES not read is refused for one fault, the first in the text:
      a code, its place (first character and length), and one sentence,
      as "the = at character 2 joins no atom" - counted in the text as
      it was typed, spaces before it included. A field puts "This SMILES
      could not be read:" before it, and Quick Add selects those
      characters in its field; a conversation is told the same sentence
      and "(character 2)"; a step names the SMILES and the sentence.
    - A trigonal bipyramid's arrangement, and which of two mirror images
      an octahedron is, where its mirror image is another arrangement, is
      drawn with wedges (LAYOUT-2D.md) and nothing said; nor is anything
      said of a trigonal bipyramid of five groups alike, Fe(CO)5, which has
      one arrangement only; where the drawing
      cannot show it, it is still read and told apart by
      identity (`shaped`, `lib/chem/perception/polyhedral.ts`: the
      neighbours by the shape's corners, the same whichever of the marks
      and orders that state it is written), the structure drawn,
      and said in one sentence (`notShown`), to the conversation and in
      the row of its put-down that the person reads, and on the page
      where a SMILES typed or pasted is put down; the drawing then states
      none, and the metal's menu says that ("Octahedron; mirror image not
      stated"). Drawn with wedges it is read (docs/EDITOR-2D.md), and a
      molfile's wedges at a metal with it. A rewrite and a
      group refuse a metal's arrangement, which they do not keep.
    - Meno also writes SMILES itself, for an abbreviation made from a
      selection - a lent bond inside it in the same form, so an
      amine-borane on a CH2 is saved as `*C[NH2+][BH3-]` and a phosphine
      on a gold chloride as `*C[PH2]->[Au]Cl`, which comes back with its
      coordination bond. Every SMILES it writes for a drawing the page
      holds reads back to the same atoms, bonds, charges and H; a
      carbonyl drawn on a metal with a plain line comes back as the
      carbonyl ligand, its bond lent by the C. An atom of too many bonds
      drawn so is read back as drawn.
14. **The clipboard has gaps.** XYZ text is not recognised. The EMF and DIB
    flavours are written but never read.
15. **An RXN cannot be dragged in on Windows** (`drop.rs`'s kinds).
16. **PDB and KET are offered by Open and then refused.**
17. **Code no path reaches:** the RXN branch of `readMoleculesFromText`.
18. **Writing where the chemist chose relies on the dialog plugin** adding
    that path to the file scope. That is right, but it is said nowhere.
19. **ARCHITECTURE.md is out of date.** Its format table lacks
    calculation outputs and the writers, and it still calls `lib/calc`
    "energies, for now".

## The plan

### Decided by the maintainer, 2026-10-06

- **Meno is not a plugin.** Its own parts come with it. The Plugins tab
  lists plugins only, and a tab named for files holds who reads and
  writes each kind.
- **PDB and other formats are read too**, by a plugin or by Meno.
- **One reader reads a kind**, as assigned for that kind in a single
  table. Readers can still read together: others added for a kind read
  as well, and their results are combined.
- **A plugin's drawing comes in the record's form**, held to a table of
  fields before it is read (*A drawing a reader gives*). A writer's options
  are declared in a general form and drawn by Meno.
- **Save and Save As write `.meno` only.** Everything else is Export.
- **Meno's own readers sit behind the contract, all in a web worker.**
  What they give is handed back compactly, its coordinates in buffers -
  decided once the measurements were seen (see *Response*).
- **RDKit is a plugin.** No plugin is kept running ahead of need: each
  starts when first needed and stays for the session, as RDKit does now
  (PLUGINS.md). Since 2026-10-13 a worker unused for 15 minutes is
  stopped, and started again when next needed.

### The line

- **Meno's core keeps what is Meno's own.** That is:
  - the drawing, the molecules in 3D, what is known of them, and how
    they show;
  - `.meno` and the record;
  - the table of kinds;
  - putting answers together and checking them;
  - the files themselves: opening, saving, the clipboard, Office.
- **Every other format is read and written by a reader or a writer**, a
  plugin's or one of Meno's own parts, under one contract.
- **Only Meno touches files.** A reader is given a file's content, never
  its path. A writer gives back content, and Meno writes it where the
  chemist chose.

### The contract for files

PLUGINS.md's contract, with three requests for files:

- **`read {kind, name, text}`** gives any of:
  - **molecules in 3D** - atoms, geometries, each one's energy, and what
    the calculation was, with bonds where the file says them (an SDF's
    bond block, a PDB's `CONECT`). Where it does not, Meno finds the
    bonds as for an XYZ file;
  - **a drawing**, in the record's form, of a kind that says its reader
    gives one (*A drawing a reader gives*, below);
  - **results** in the general form, any of them a promise;
  - of a file of several jobs one after another - Gaussian's Link1,
    ORCA's `$new_job` - **one output for each job**, in order (`jobs`),
    each saying which job it is and what it did (`job: {number, of,
    kind}`): each opens as a molecule of its own, side by side, its
    geometries, energies and populations its own, and its job said in
    the line of what the calculation was ("job 1 of 2, optimisation").
    The answer's own fields are its last job's. A route run in steps -
    Gaussian's Opt Freq - is one job (the maintainer, 2026-10-13;
    PLUGINS.md, *The contract*). An ORCA job the program went on from to
    the next came to its end: ORCA says it once, at the end of the file,
    and each job before the last was said, until 2026-10-22, not to have
    come to its end. Gaussian's Link1 jobs each say their own end, and are
    held to it: one without it did not come to its end;
  - **`converged`**, of an optimisation's or a relaxed scan's geometries,
    each one's being one the run found converged; and **`unmarked`**,
    where all are false for a reason of their own: `error`, `cut`,
    `path`, `unstated` (docs/WORKFLOWS.md, *Compound sets and conformer
    sets*).
- **`ask {kind, key, name, text}`** gives a promise's value.
- **`write {kind, name, molecules, options}`** gives the file's content
  (`{text}`); Meno writes it where the chemist chose.

In each:

- **`text`** is the file's text: every kind a plugin reads so far is text (a binary kind, when one comes, will need its own field).
- **The kind is decided by Meno** before anyone is asked; a reader may
  answer that it cannot read the file.
- **Each reader and writer is known by its id.** Names kept by
  workspaces saved before are not read as ids: no reading of what was
  saved before, for now (the maintainer, 2026-10-06).

### A drawing a reader gives

A plugin that reads a file format for drawings gives what it read as
a drawing. Its kind says so in the plugin's manifest (`gives: "drawing"`,
contract 2: PLUGINS.md, *A reader that gives a drawing*), and from then on
such a file is a drawing wherever Meno takes a file in.

- **How it is used.** The file is opened, dropped on the page, or its text
  pasted, as any file is. The drawing comes onto the page as a pasted copy
  does: selected, in free space where the page has something on it, laid out as the
  file has it - no Clean-up is run on it -, in the workspace's style, one step to undo. A canvas
  of its own that starts with the file (`openPayload`) shows it whole, and has it as it
  has a structure's file: where the document starts, nothing to undo and
  nothing unsaved. Opened or dropped onto a page already there, an empty
  one too, either file is one step to undo - on an empty one, nothing
  unsaved either (*Closing a tab with unsaved changes*, below).
- **Its size.** The drawing says how long its usual bond is printed
  (`bondPt`), and how large its labels are (`labelPt`). What it holds is
  scaled by them as a copy from a workspace of another style is, so words
  keep their size beside the bonds.
- **It is never trusted.** `drawingGiven` (`lib/io/drawingGiven.ts`) makes
  a new record of the fields its table lists and no others, before the
  record's reader sees any of it. What does not read is dropped and
  counted: a field alone, or the arrow, the words, the shape it is of.
  - An atom or a bond that does not read refuses the whole: without it,
    it is another drawing. So does a drawing that does not say `bondPt`,
    or one of a newer form of the record than this Meno writes.
  - One of an earlier form is brought to this Meno's by the record's own
    converters (*Files saved by earlier builds*). It is checked before
    they run, so they never meet what was not checked.
  - A wedge that does not say its narrow end is dropped, not guessed:
    which end it is says which compound it is.
- **It has limits** (`DRAWING_LIMITS`), and past one the whole is refused,
  saying which. They are set by what the page takes in a second or two:
  20,000 atoms are down in one to two seconds, 100,000 took 25.
- **Its pictures** - PNG and JPEG - come beside it and are checked each by
  itself (`lib/io/picturesGiven.ts`; PLUGINS.md, *Pictures*). They are on the
  page where the file has them, kept in the workspace's file as any picture
  is. One that is not as the reader said is left out alone, and counted with
  what was damaged.
- **What its brackets are round**, where the file states it, is Meno's own
  mark on the atoms, as from a MOL file (`lib/io/groupsMarked.ts`;
  PLUGINS.md, *What brackets say*): the formula is the whole compound's, or
  is not stated.
- **What is not on the page as the file has it is said once**, in the
  corner: what the reader says it left out, drew as something near it, or
  found damaged (`notCarried`), what Meno dropped of its answer, and the
  curved arrows it tied to the drawing or could not (PLUGINS.md, *Curved
  arrows*). Five
  things are named, then the rest counted. Only the names are the
  plugin's: on one line, cut to 60 letters, shown as text. Nothing is
  marked on the drawing, and where all of the file came, nothing is said.

A geometry in the same answer is not looked at, and such a kind has one
reader: drawings are not put together, so Settings offers no other beside
it.

### Who reads and writes each kind

The tab named for files (PLUGINS.md, *Settings*) has a row for every kind
Meno knows of:

- **Read by:** one - Meno, or a plugin added that reads it.
- **Also read by:** none at first. The chemist may add any plugin that
  reads the kind; each then reads the file as well, and its results join
  under its name, as #147 keeps them. Example: a Gaussian output read by
  the Gaussian interface, with cclib's reading beside it where it is
  chosen.
- **Written by:** one, where anything writes the kind: Meno for the
  workspace and for each kind Export offers of its own - MOL, SD, RXN, PDB
  and XYZ files -, else the plugin added that writes it.

How these behave:

- **Defaults.** A kind Meno reads stays Meno's when a plugin that reads it
  is added. A kind nothing read goes to the first plugin added that reads
  it.
- **Opening.**
  - The reader assigned reads the file, and what it gives shows as soon
    as it answers.
  - The others read alongside, and their results join as they come, so
    a slow one never holds the file up.
  - One that fails says so on the molecule, by name.
- **What Meno keeps one of** - the geometries, the drawing, what the
  calculation was - comes from the reader assigned. The others give
  results only.

### Open, drop, paste

- **One table of kinds** (`lib/io/kinds.ts`, built in #150) holds, for
  every kind:
  - its id, name and marks;
  - its extensions;
  - whether it is text or bytes.

  Readers and writers name kinds by these ids.
- **Kinds are registered, not only listed by Meno** (the maintainer,
  2026-10-06), so that a plugin can read a program Meno has never heard
  of:
  - **Meno registers its own kinds only**, by id: the workspace, the
    record, MOL, SDF, RXN, XYZ and cube. **It knows no program** (the
    maintainer, 2026-10-06, on seeing Gaussian and ORCA listed with no
    plugin added): every kind of a program's output comes from the
    plugins that read it.
  - **A plugin registers its kinds in its manifest.** That is data in its
    folder, beside its worker and its lock, and it lists the kinds the
    plugin reads and writes:
    - one of Meno's own kinds by its id;
    - a kind it brings, with its id, name, extensions and marks. A plugin
      knows of no other: two that read the same kind each bring it, by
      the same id: the ORCA interface and cclib each bring ORCA's output.
  - **The manifest is read when the plugin is added**, never asked of the
    running plugin, so nothing is started to learn what a plugin reads.
    Its kinds join the table then, and leave it when the plugin is taken
    away, unless another plugin added registers them too.
  - **Two plugins that register the same id** give one kind - the first's
    name, their marks put together - with both in its row in Files.
  - **A file no plugin added reads** opens as text - unless a plugin on
    offer, added or not, would read it: then Meno says which plugin to
    add (the maintainer, 2026-10-06: against the ideal, but needed for
    those new to Meno). The kinds of the plugins on offer are looked at
    for this only.
- **Marks are data.** A mark is text that a file's first 64 KiB holds,
  anywhere or at a line's start, with runs of spaces counted as one. A kind may say its files are bytes, not texts: its marks are tried on those 64 KiB with each byte one letter, and its reader is given the bytes (PLUGINS.md, *A kind that is bytes*).
  - No code, and no regular expression, is taken from a plugin: a pattern
    can be written so that matching it never ends, and holds the page up.
  - **A kind told only by how it is laid out** is told by its plugin when
    asked: `probe {kind, name, head}`. Meno asks only where nothing
    stronger decided and the file's extension is one of the kind's.
    Asking starts the plugin, as opening the file needs it anyway.
  - **No plugin claims what is not its own.** When a plugin is added, each
    of its marks is tried on samples of Meno's own kinds, which Meno
    carries. A mark one of them would match is refused, and the plugin is
    added without it, as Settings says.
- **What a file is is decided once, by content, strongest evidence
  first:**
  1. Meno's own records;
  2. a program's banner, as a plugin brings it - the first in the file,
     where an output quotes another program's;
  3. CTfile and RXN markers;
  4. a PDB's records;
  5. a cube's layout;
  6. an XYZ file's layout;
  7. a plugin's `probe`.

  The extension decides only where the content does not; where neither
  does, the file opens as text. Open, a drop and pasted text all ask this
  one decision. The clipboard's flavours keep their own order, since a
  flavour is already a kind.
- **Open uses the system's dialog through Tauri**, so Meno has the file's
  path. It reads bytes, and decodes the text kinds. It offers `.meno`,
  text, and the kinds something reads: Meno, or a plugin added - and,
  the kinds the plugins here or on offer online but not added read
  (PLUGINS.md, *A plugin to suggest for a file*). A file whose reader is
  not added says which plugins would read it, with Add. What a plugin added
  writes or colours - a Gaussian or ORCA input - it offers as text, to be
  read and changed in a workspace's column (2026-10-07).
- **A file's text is read as its bytes are written** (2026-10-13,
  `lib/io/text.ts`). Open, a drop, a file pasted and an output read again
  all read it so:
  - as UTF-8;
  - as UTF-16 where a byte order mark says so, either way round, or
    with no mark where its start has NULs - which no UTF-8 or Shift_JIS
    text has - nearly all on one side of each pair (the high byte of
    Latin letters, digits and line ends: a text mostly in Japanese has
    some, one in English half), and read that way round is nearly all
    letters a text holds;
  - bytes that are not UTF-8, as Shift_JIS, which Windows in Japanese
    writes text in;
  - those that are not Shift_JIS either, as Windows-1252.

  A file of no kind Meno reads is held as a text by Open as by a drop,
  unless it is bytes (a NUL in its start, once read as above) or of a kind
  Meno says it does not read yet: those are said so by both alike.

  A text is held with its lines ended "\n", however its file ended them.
  Text Meno puts on the clipboard on Windows has them ended "\r\n", as
  Windows programs take it - copied through the menu or with the keys
  (2026-10-14). Export writes a text beside its original as
  UTF-8 with no byte order mark, whatever its file was written in: Meno
  holds the text, not the bytes it was read from. Its lines end as its
  file's did, "\n" or "\r\n", what was typed since with them; a file with
  both kinds is written with the one most of its lines had. The kind is
  kept with the text in the workspace's file and in a copy of its sheet
  (`crlf`).
- **Office's record is handed to the canvas as the record**, not under a
  made-up name.

- **A PDF** opened or dropped goes onto the page of the workspace in front
  (docs/PDF.md), held in Meno's cache by its SHA-256; a workspace's file
  keeps it, stored as it was (`application/pdf`). A PDF copied in the
  Finder or Explorer and pasted goes there too, as a file dropped does.
- **A picture** - a PNG or a JPEG opened or dropped, or a picture pasted
  where nothing on the clipboard reads as a structure - goes onto the page
  likewise (docs/PDF.md, step 4a), held this session by its SHA-256
  (`lib/picture/held`); a workspace's file keeps it, stored as it was
  (`image/png`, `image/jpeg`).

### Save and Export

- **Save and Save As write `.meno`.**
  - A workspace opened from a `.meno` file is saved back to it.
  - Anything else asks for a name the first time, so the file it was
    opened from is never overwritten.
  - In a canvas opened from an Office document (`hooks/useOfficeLink`),
    Save sends the document what it has not been given yet, at once, and
    asks nothing: each change goes there by itself 0.25 s after the drawing
    settles. Save As makes a workspace file of it. The tab is marked as
    changed until the document has the change, and what it does not take is
    said. A document holds the drawing and its molecules in 3D: with steps,
    sets, texts, PDFs, pictures, slides or conversations on the canvas the
    tab stays marked, and Save says that Save As keeps those.
  - Once Save As has made a file of such a canvas, Save writes that file and
    sends the document what it has not been given yet, both at once
    (`saveNow`, `fileActions.ts`). The tab stays marked while either lacks
    something (`markBehind`, `lib/doc/document.ts`): a drawing gone to the
    document by itself is still to be saved in the file. What the document
    cannot hold is in the file, and is not said. Where one of the two fails,
    the other is done all the same, what failed is said, and the tab stays
    marked.
  - The workspace keeps, for each output, where it was as well as its
    SHA-256. A promise is asked for from there when the file is still
    there and unchanged, and Meno may still read it. Otherwise it asks
    for the file, as now.
- **Closing a tab with unsaved changes** asks, with Cancel, *Close
  without saving* and Save. One opened from an Office document is sent what
  is still to go and closed, and asked about only where the document did
  not take it. Saved to a file since, it is sent to the document likewise,
  its file not written by that, and then asked about as any other where the
  file lacks something (`documentSendOf`, `lib/doc/savers.ts`).
- **The Office document closed, or its object deleted there** (`documentGone`,
  `ui/views/leaving.ts`), the tab closes with it, and nothing is asked - but
  where it has a `.meno` of its own that lacks something, as the tab's mark
  says once the document counts no more: then it stays, an ordinary tab of
  that file, named after it and marked. Nothing is said of it, the page stays
  as it was, and nothing is sent to the document or asked of it any more
  (`endOfficeLink`, `Workspace/officeSend.ts`). A save under way is waited for
  first, and so is Save As asking where; and, with a file, so is what is in
  hand on the page - a bond being drawn out, a label being typed -, as what
  the file lacks is known only then.
  - **A file only opened is no change.** What Open puts on an empty page, and
    what is dropped on one - a structure's file, a drawing's, a text, a PDF, a
    picture, one or several dropped together - leaves the tab without its mark,
    and it closes without being asked about, till something is changed. It is
    one step to undo as before, and neither undoing it nor doing it again is a
    change; nor is what Meno learns of the file afterwards
    (`Workspace/utils/opening`, `markOpened` in `lib/doc/document.ts`). Save
    writes the workspace all the same, and from then on what counts is what
    its file holds. It is a change, as anything put down is, on a page with
    anything on it, one drawn on and emptied, a workspace that has a file of
    its own, and a structure's canvas from an Office document; and so is
    anything pasted, a file among it, and what is dragged out of another
    program and dropped.
- **Export…** (on the selection's menu since 2026-10-10: what is
  selected, Select all first for the whole page) offers every kind a
  writer added writes, each written by the one assigned:
  - MOL, SDF, RXN, PDB, XYZ, SVG, PNG and PDF, by Meno;
  - Gaussian's input, by its plugin, where it is added (step 7).

  The writer says what it takes: what is selected on the page, or, for a
  plugin's, the molecules in 3D selected, as one molecule. Meno shows the
  writer's options, then asks for the file's name.

  The name it suggests is never the file the canvas was opened from, as
  Save's never is (the maintainer, 2026-10-07, after the v0.1.7 Windows
  check): where it would be, the first free name beside it, numbered from
  2 - `cholesterol-2.pdb`.
- **Copy stays as it is**: the record and the clipboard's flavours, not
  Export. The SMILES panel copies through the same clipboard as the menu.
- **A document is written whole or not at all** (2026-10-21; `writeDocument`,
  `lib/io/writeDocument.ts`, and `write_document`, `src-tauri/src/savefile.rs`).
  Every file the chemist chose where to put - Save, Save As, Export, a
  text exported, a style, a procedure, a picture, a PDF - is written beside
  where it goes first, under a hidden name of its own (`.work.meno.<id>.part`),
  made to reach the disk, then put in its place in one step. A save that fails
  part way - the disk full, the drive taken away - leaves the file that was
  there byte for byte as it was, and nothing of its own beside it; the
  failure is said. Meno closed as it writes: *Not closed on a file being
  written*, below. Meno stopped by force, or the computer, leaves the file
  as it was too, its hidden copy perhaps beside it; the next save of that file
  takes away such a copy left more than six hours before (`sweep_parts`): one
  can be as large as the file. The page that asked for a save stopping under Meno
  stops nothing of it: bytes handed over are written to the end, and the
  file is as saved - or, where the write then fails, as it was; bytes not
  yet handed over are never written after it, and the file is as it was.
  Which it is, the page started again says once the write has ended, and
  only then opens that file again (ARCHITECTURE.md, *When the page stops*).
- **A workspace's file is never larger than Meno can open again** (#555).
  Opening reads the whole file into the page, and the reader takes no ZIP64
  (`lib/binary/zip.ts`), so a file of 4 GB or more would never open. On a
  Mac (32 GB, macOS 26) workspace files of 0.5, 1, 1.5 and 2 GB all opened
  (2026-10-22); a save of a `.meno` is held to half of that, 1 GB
  (`MOST_WORKSPACE_FILE`, `src-tauri/src/keptjobs.rs`, and
  `lib/doc/menoFile.ts`). Past it the save is refused before the new file
  takes the old one's place, which is left as it was, and the failure says
  how large it would have been. This holds whatever the workspace keeps:
  before #555 nothing held its total, and several files of up to 1 GB each
  could add up past it. Its steps' jobs' files never bring it there: as many
  are kept as there is room for (*A step's jobs*, *Room for them*).
  - The file keeps what it had besides its bytes - it is the chemist's too
    - as far as the system lets it be kept: a new file takes the old one's
    place, and would else have the folder's defaults. Its permissions; on
    a Mac and Linux its owner and group, where the system lets the user
    give them (the user's own file; another's group the user is in); on a
    Mac its extended attributes - a Finder tag, where it was downloaded
    from - and its access list (copyfile(3), `COPYFILE_XATTR` and
    `COPYFILE_ACL`, and not `COPYFILE_STAT`: the file is new, and has its
    own time of change). On Windows it is put in place by ReplaceFileW,
    which keeps when the file was made, its short name, its object id, its
    access list, its security attributes, its being kept encrypted or
    compressed, and its other streams. Only the permissions failing fails
    the save; one of the rest that cannot be kept - another user's file, a
    file system that keeps none - is logged, and the new work saved, never
    lost for it.
  - What no save that puts a new file in place can keep: hard links. A
    file with a second name elsewhere has the new bytes under the name
    saved to; the other name still holds the bytes as they were. On Linux
    a file's extended attributes and access list are not carried over. A
    file whose access list forbids deleting it (on a Mac, `deny delete`)
    cannot be saved over: it is left as it was, and the failure said.
  - On Windows, a file held a moment by another program - an antivirus
    looking into the new file, a cloud drive syncing the old one - is tried
    again: five tries over a second (`ERROR_SHARING_VIOLATION`,
    `ERROR_LOCK_VIOLATION`, and `ERROR_ACCESS_DENIED`, as Windows says of a
    file open elsewhere without leave to delete it; whether the file may be
    written at all was looked at before). That look - the file opened to
    write it, and closed again - is tried again the same way while the file
    is held by one that lets no one else open it, as a spreadsheet program
    holds a file it saves (`ERROR_SHARING_VIOLATION`,
    `ERROR_LOCK_VIOLATION`); a file that may not be written
    (`ERROR_ACCESS_DENIED`, kept read-only) fails at once. ReplaceFileW is always given a
    hidden name to keep the old file under until the new one is in place,
    so the file is never gone: where the system leaves it under that name
    (`ERROR_UNABLE_TO_MOVE_REPLACEMENT_2`), it is named as it was again,
    and the save fails; where even that cannot be done, the failure says
    what it is now named. Done, the hidden copy is taken away. Where the
    access list cannot be merged - the user may not set it - the file is
    still saved, as a plain rename would have saved it
    (`REPLACEFILE_IGNORE_MERGE_ERRORS`, `REPLACEFILE_IGNORE_ACL_ERRORS`).
  - Saved through a link, the file the link points at is written, and the
    link stays a link.
  - A file that could not have been written to in place - kept read-only, a
    folder of that name - is not written over.
  - It writes only where the page may write through the file system plugin:
    a file picked in Open's or Save's dialog, dropped, or opened from outside
    Meno (that plugin's scope; for a link, the file it points at). A path
    that steps up (`..`) is refused, as the plugin refuses it.
  - **Meno's own files are written the same way** - `settings.json`, its
    environments' notes (`writeAppFile`, and `write_app_file`, which writes
    only a path inside Meno's data folder or its local one: never a whole
    path, one that steps up, one a link leads out of the folder by, or one
    in a folder whose contents Meno or a plugin runs, as ARCHITECTURE.md
    says of the page's file scope), the
    window's size and place, and how a conda-forge environment is activated
    (`activation.json`). A settings file left half written would lose every
    setting. Not so written, as nothing is lost by them: the logs, which
    are added to; what is fetched and kept to be fetched no more (a PDF
    held, the wwPDB's components, the tools that make environments, a
    plugin's files), each written beside and put in place, and fetched
    again where it does not read; a job's own files, made before the job is
    named, and its state, written beside and put in place.
- **Never over a file another tab holds** (2026-10-21; `writtenWhere`,
  `fileActions.ts`, and `heldElsewhere`, `lib/doc/savers.ts`). A Save As
  onto the file another tab's workspace is saved to, was opened from, or
  is being saved to - known by its one true path, however it was
  written - would write it, and that tab's next save would overwrite it
  unseen. It is refused, as a save's failure is said, naming the tab as
  the tab bar does: "Save failed: that file is open in the tab
  "aspirin.meno"; save there, or close it first." Nothing is written, and
  both tabs are as they were. A tab's save holds its file from the moment
  no other tab is found to hold it until the tab holds it as saved
  (`writingTo`): so of two saves to one file under way at once, the one
  that comes to it first is written, and the other refused. A tab saving
  to its own file, or to a file no tab holds, is saved.
- **One save at a time** (`lib/doc/saveTurns.ts`). Save or Save As asked for
  while a save of the same workspace is under way waits for it, then runs
  once - however many times it was asked for meanwhile - writing the
  workspace as it is when it begins; one that fails does not stop the next.
  Ctrl/Cmd+S held down saves once, as it is pressed. What changes while a
  save writes is still unsaved after it, as before - but not for what is no
  change to be saved, a conversation scrolled say, which leaves a saved
  workspace saved too (`quietlyAmended`, `lib/doc/document.ts`).
- **Not closed on a file being written** (`lib/doc/closing.ts`,
  `lib/doc/beingWritten.ts`, `ui/views/leaving.ts`, and
  `src-tauri/src/underway.rs`). A large
  workspace takes seconds or minutes to save, and Meno's going ended the
  save where it was, unsaid. Now closing the window - its button, Alt+F4, the
  last tab's ×, Cmd+Q, a restart into an update - with a file still being
  written waits for it: "Closing once Large.meno is saved", shown where it
  takes more than 0.4 s, and Meno closes by itself as soon as it is. A file is
  being written from the moment its save begins, the time the page takes to
  pack it with it, and whichever tab it is of, one closed since too; an
  exported file as well, from when its bytes are handed over: what the page
  takes to make them is not known as a file being written. While a save asks
  something (*Save it all*?), nothing is being written, and the wait makes way
  for its question, its tab brought in front - also where what was changed in
  that tab since the save began was let go of, for the save itself was not.
  Only a tab let go of whole, its save asking already, takes that question with
  it. One whose tab is closed with its question standing is taken for
  cancelled, so that none is left asking.
  - *Cancel* - Escape, a press beside it - keeps Meno open, the save going on.
  - *Leave at once* gives the save up: the file stays as it was, unless it was
    just being put in place, and the changes since are lost, as the words over
    the button say; the jobs of a workspace so left are stopped, as *Close
    without saving* stops them. Called off before Meno is gone, nothing is
    given up.
  - **The question names everything that would go**, and comes first: every tab
    with changes, one being saved too where it was changed since that save
    began, and each job they run, for a workspace closed without being saved
    does not pick its jobs up again. Whichever way it is answered, the save
    under way is waited for, as the question says. *Save* saves a tab changed
    since its save began once more.
  - **An answer is for what the question named**, no more. What came up after
    it - a tab changed while its save, or another's, was written, a job begun -
    is asked about in its turn, that alone, once nothing is being written - what was changed while the jobs let go
    of were being stopped too, whichever tab it is in, though not that they were stopped (`onlyStoppedSince`), and a
    file begun to be written in that moment is waited for; a tab closed by its × likewise -; none
    of its jobs is stopped before. What the chemist let go stays let go. So too
    where a tab is saved as it closes, and changed again while that is written.
    An answer about what was changed since a save began counts once that save is
    written: one that is not written was not let go of with it. What is no change
    to be saved (a conversation scrolled) is not asked about.
  - Where all that came of a tab since its save began is how the jobs its file
    names went on - the log shown of one grew, say -, it is not asked about,
    and they are not stopped: the file says that they run, and opened again it
    picks them up, those done too (`onlyJobsSince`; WORKFLOWS.md, *When Meno
    closes*). Results that came onto the page are a change as any other.
  - A save that fails keeps the window, its tab in front, which says why. Where
    the tab is closed, or what was written is an export: "Meno is still open:
    Large.meno was not saved." One that failed and is then written after all -
    asked for once more, or tried again within the save - keeps nothing: Meno
    closes, as it said.
  - A save that fails, or comes to ask something, while the closing question
    stands makes it a question of its own, which names that first -
    "Large.meno was not saved.", "Large.meno is not saved yet: its save asks
    something first." - for all that its tab holds would go by now. It comes in
    anew and takes no press for a moment, as one that comes after an answer.
  - A save begun while the question stands - its name was still being asked
    for as the window was asked to close - may leave nothing to ask about:
    the question goes then, and Meno closes once that is written, as asked.
    Where another tab still has changes, the question stays, about that. A
    tab asked about does the same. So does a change that goes to the Office
    document its tab was opened from while the question stands, as each does
    by itself.
  - **However Meno goes** (`RunEvent::Exit`; macOS, a quit let go at once, or as the window
    could not be closed: `goes_now`, `quitask.rs`), its back end sees to what is still being written, for a page that has stopped
    or a computer shutting down asks nothing: each write is given a moment to
    end (2.5 s; a document none, where *Leave at once* was pressed), and else
    given up. What it had made is then taken away - each file by the very name
    that write made it under, never by a pattern, never what a link leads to,
    and a copy kept beside the document (`.bak`) only while the document is
    there; a write so given up takes nothing more away itself, for another
    Meno may have a file of that name by then. The file that was there is whole at every step: a new file is only
    ever put in its place in one, and one being put in place as Meno goes is
    let finish. In all this holds Meno's going 4 s at the most, whatever the
    disk does; what a disk that no longer answers has not let be taken away by
    then stays beside the file.
  - **A save left by a page that stopped** (docs/ARCHITECTURE.md, *When the page stops*) is a file being written to
    the page started again too (`Back.waits`, `Back.ended`): closing Meno then waits for it as for its own, where the
    save alone has the chemist's work.
  - **The computer shutting down** is not asked to wait: Windows gives a
    program some five seconds, a Mac asks as for a quit. A save that is not
    done within the 2.5 s is given up on Windows, the file as it was before
    it, and the changes since are lost, as they are for any work not saved
    then.
  - Copies earlier versions of Meno left (`.Large.meno.<id>.part`, beside
    `Large.meno`) are not looked for: nothing tells whose they are. The next
    save of that file takes away those six hours old, as above; else a person
    may.
- **A tab waits for its save too** (`ui/views/leaving.ts` `closeTab`). A tab
  closed - its ×, Cmd/Ctrl+W - while all it holds is being saved asks nothing:
  it closes by itself once it is saved, its jobs going on. Where that takes
  more than 0.4 s, "Closing once "Large.meno" is saved" says so: *Cancel* keeps
  it open, *Close now* closes it, the save going on. It is asked about only
  where there is something to lose: a save that fails ("It was not saved."),
  or what was changed since the save began, that alone - let go of, the tab
  still waits for the save itself. A save that asks something keeps the tab,
  in front, with its question. The window asked to close meanwhile sees to
  that tab as to the others.
- **Not closed on a message not sent** (`conversation/unsent.ts`). Words typed in
  a conversation's box - its card's or the column's - and not sent are in no
  file. Closing the tab, the window or Meno while there are any asks as for
  changes not saved, and says it: "A message not sent is lost." - after what is
  said of changes, or alone where the rest is saved; then there is nothing to
  save first, the answer is *Close anyway*, and the tab's jobs go on. Blanks
  alone are no message, nor is what was sent, nor what was typed for a
  conversation since deleted.
- **The save keys, from wherever the keys are** (`saveKey.ts`,
  `ui/controls/keptOnLeaving.ts`). Ctrl/Cmd+S and Ctrl/Cmd+Shift+S are heard
  in every field too. A field typed in on the page - a question's, a set's
  name, a style's name, a SMILES for bond orders - keeps its keys from the
  page behind it, and these were lost with them: the workspace stayed
  unsaved, and nothing said so. They are heard now as the key goes down to
  its field, on the document; Ctrl/Cmd+O likewise (`App.tsx`).
  - What is typed and not yet kept is kept first, by the field's own way of
    keeping it as it is left, so that the file has what the screen shows: a
    set's or a style's name, an atom's label, a number in a card or in
    Styles - one past its most as the most it may be. A field still there
    has the keys again, its caret where it was.
  - Words being written on the page are kept as leaving them keeps them, and
    written on: their caret, the space just typed at their end and what can
    be undone of them as they were. Escape after a save goes back to the
    words saved.
  - What its field does not keep on leaving is not put in the workspace: a
    question not sent, a SMILES not given yet, a page's number, a distance or
    an angle not entered with Enter. It stays in its field. A question not
    sent is asked about as its page is closed (*Not closed on a message not
    sent*, above).
  - Nothing is saved while an input method composes a word, while a question
    over the window waits for its answer, while a save asks about the file's
    size (it was asked a second time after *Cancel*), or while a talk is
    given.
- **A tab says that it is being saved** (`lib/doc/saving.ts`, `Tabs.tsx`): the
  word "Saving…" between its name and its ×, in the tab's grey, easing in and
  out with its room, and on the tab's tip. Said from 0.4 s after the save
  begins, so that a save of a moment shows nothing, and for 0.4 s at least,
  so that it does not flicker. It is each tab's own, and gone however the save
  ends: written, failed, refused. While the chemist is asked - where to save,
  or whether a large workspace is to be saved whole - nothing is being
  written, and it is not said. A tab narrower than 112 px, in a full bar,
  keeps its name and says it on its tip alone.
- **One file, one tab** (2026-10-21; `true_path`, `src-tauri/src/truepath.rs`,
  and `lib/io/truePath.ts`). A workspace is known by its file's one true
  path: the path the file system itself has for it - every link followed,
  no step up (`..`), each name in the case it is kept in (and, on a Mac, in
  the form of its accents it is kept in), on Windows a long name for a
  short 8.3 one, and written plainly (`C:\...`, `\\server\share\...`) where
  that names the same file. So a file opened again through a path written
  otherwise - in another case, where the file system takes no notice of
  case, as Windows' and a Mac's as it comes do; through a link - brings
  forward the tab that holds it, never a second tab whose saves and the
  first one's overwrite each other (`tabHolding`, `lib/doc/savers.ts`).
  - Every way a workspace file comes in is given it: opened from outside
    Meno, dropped or pasted, in the app (`opened.rs`); picked in Open's
    dialog, by the page (`openEachOnce`). A save writes where the dialog
    said, then holds the file's one true path (`writtenWhere`,
    `fileActions.ts`): a file not there yet has its folder's, with its name
    as given.
  - The file system plugin's scope takes the one true path of a file
    picked, dropped or opened from outside as the file itself: it matches
    a path by its own one true path, and holds a file allowed by its path
    as given and by that.

As this part of step 5 was built (#155, from main beside step 3):

- **A workspace opened from its `.meno` is saved back to it.** Open hands
  the canvas the file's path, and Save writes there. The dialog put the
  file in the write scope as it was picked. Anything else opened is
  saved nowhere yet, and Save As suggests its name in its folder.
- **Export asks first, in a card over the canvas**, for the kind and its
  options, then for the file's name.
  - It opens beside what is written - at its right, its left, under it or
    over it, the first with room - so that it covers none of it, and stays
    there (`utils/besideExported`); where no side has room, over the middle
    of the canvas. A table's button opens it under itself. It is whole in
    the window whatever part of what is written is in view, and moves only
    as far as it must to stay so: the window made smaller, or the column at
    the right opened. A window smaller than the card it fills, and scrolls
    (`exportCardStyle`).
  - The kinds offered are those the canvas can be written as. The first
    is the kind of the file it came from, else the one chosen last time.
  - Each kind's options are declared by its writer in the general form
    (`lib/io/writers.ts`, `lib/options.ts`) and drawn by `OptionsForm`.
    An option about the drawing, or about the molecules in 3D, is shown
    only where the page holds them.
  - The last choices are remembered in the settings, by role
    (`options`: `export`, `write:sdf`, ...).
  - **What a kind of file has no room for** of what is chosen is said on the
    card, in the line it has for that, before anything is written: "Not in the
    PDB file: a structure drawn and an arrow." (`utils/leftOutOfFile`). A PDB
    or XYZ file, and a plugin's, holds the molecules in 3D alone; a MOL file
    the structures drawn; an SD file both, and a structure's own words; an RXN
    file the reaction. A picture's line names what has no drawing in it, as a
    print's does (PRESENTING.md) - what is found only as it is made, a picture
    that cannot be read, is said after it, that alone. An RXN file's
    structures apart from the arrow are named there too: "CH5N stands apart
    from the arrow and what is beside it, so it is not written." - with how
    to take them in (`apartFromArrowSaid`).
  - **How many records an SD file will have** is said on the card first,
    where more than one structure or molecule is chosen: "5 records in the
    SD file." Those a set holds off the page are counted and named, every
    frame is counted where every frame is chosen, and structures in no set,
    which are one record together, are said to be: "3 records in the SD
    file, the 2 structures in no set together in one. In a set, each has a
    record of its own." (`utils/sdRecords` `sdRecordsSaid`, counted by what
    divides the file as it is written.)
  - **MOL, SD and RXN files** may be written in V3000. Otherwise they are
    written in V2000, or in V3000 where they need more than V2000 holds,
    as before.
    In an SD file the choice holds for its records in 3D too, and is
    offered where the page holds molecules in 3D alone.
  - **A ring or chain bound to a metal through all its atoms** in a
    molecule in 3D (`Molecule3D.centres`) is written as a file holds one
    ("CTfile Formats", a multi-centre bond): a star atom (*) at its atoms'
    centre in that frame, after the molecule's own atoms, and a coordination
    bond from the metal to it whose endpoints are the ring's atoms, bound to
    all of them (`ENDPTS`, `ATTACH=ALL`; `withRingStars`, lib/chem/molWriter)
    - in V3000, which V2000 cannot hold, in an SD file and a molfile copied
    alike. That the bond is a coordination bond (type 9) is Meno's own
    choice, not the format's: it is the type Meno's 2D writer gives a
    drawing's ring bound to a metal, and the one its reader reads back.
    Without it, the ring was written as if it were not bound at all.
  - **An SD file** may hold every frame of each molecule in 3D, a record
    each, numbered, with its energy where it is known
    (`> <Energy (Eh)>`). Beside it: why a frame did not finish
    (`> <Failed>`); the charge and spin multiplicity every step is told -
    what it was given, by a calculation or the chemist, else what its atoms
    say - (`> <Charge>`, `> <Multiplicity>`; none of a skeleton); and its
    imaginary frequencies in cm-1 as its calculation gave them
    (`> <Imaginary frequencies (cm-1)>`), `none` where its vibrations were
    worked out and it has none, the item left out where they were not -
    frame by frame for a conformer set, each conformer's as its own job
    found them, as a step reads them.
    After them, what else was found of that frame - a model's value, a
    descriptor, what it was made from (`made_from.nll`) - each under its
    own name, as a structure drawn's record writes its properties (below):
    a number worked out with its unit beside its name (`mw (g/mol)`), one
    not worked out saying why in place of a value. None where the molecule
    does not hold them one for each frame, and the export says so ("2
    properties could not be written for ...: they are not one for each
    frame"). A property named as one of Meno's own items (`Charge`,
    `Multiplicity`, `Energy (Eh)`, `Failed`, `Imaginary frequencies
    (cm-1)`, `Caption`, and a record's `State`, `Set aside`, `Stale`, `From`) is
    written under that name and "(property)", here and in a structure
    drawn's record, and the export says so: read back, a second `Charge`
    would be taken for the species. A property whose value is a table - a
    conformer's vibrations, one row for each - is not written, here or in
    a record, nor are the displacements that go with it: on one line it passes the 200 characters an SD data line
    may hold at about 20 atoms. The export counts and names them ("3
    properties not written, "vibrations": an SD file does not hold a
    table"); the imaginary frequencies item above still says what they
    found. They are written only: opened
    again, an SD file's items other than `Energy (Eh)`, `Charge` and
    `Multiplicity` are not read back into a molecule in 3D.
    Opened again, a record's `Energy (Eh)` is its molecule's energy, in
    hartrees - only that name, the one Meno writes, and no other unit -
    where it is one number, given once; else it is named ("Part of the
    file not taken": "Record 4's Energy (Eh): "low" is not a number, so it
    was not taken."), never guessed at. A record's title, its first line,
    where it is not empty, is its molecule's name - wherever the molecule
    is named: its chip, a set's rows and entries, a step's lines, and the
    title it is written back with; a record whose title line is empty is
    named by the file's name.
    Opened again, an SD file's `Charge` and `Multiplicity` are what a
    molecule in 3D was given, its atom block as it is - only where nothing
    speaks against them; each not taken is named ("Part of the file not
    taken"), never guessed at. Not taken: an item given twice, or not one
    whole number (a multiplicity, one or more); a charge other than the
    one its atoms carry, where they carry one (where they carry none - a
    radical cation from a calculation - it is taken); and both, where the
    electrons they leave cannot have the multiplicity.
    Each keeps its atoms' charges, radicals and
    isotopes, as a copy's MOL file does (docs/CTFILE.md). Each frame - the
    one shown, or every one - is written with the bonds it has, as the
    page shows them: a trajectory's bonds, found from distances, form and
    break as its frames go. A copy's MOL file, a PDB file and what a
    plugin's writer is given are the same.
  - **Text that belongs to a structure** (docs/EDITOR-2D.md, *Text*) is
    written as its record's `Caption` data item, its words plain (their
    marks left out): a structure
    drawn with text of its own is a record of its own, titled as the
    rest; a molecule in 3D's is in each of its records, a set's member's
    after its record's items. Read back, a record's `Caption` item is text
    belonging to that structure, under it - a structure drawn, where the
    file's structures are not opened as a stack, or a molecule in 3D.
    `Caption` is one of Meno's own items: a property of that name is
    written as `Caption (property)`. Every line of the words is written,
    in order, without the blank lines among them - a blank line ends an
    item - so every word is read back.
  - **An SD file of a workflow's structures drawn** - a set selected -
    has a record for each structure the set holds, whether or not a step
    has said anything of it: of a chemist's set of five compounds, five
    records. A salt is one structure of it, its ions in one record, as the
    set's own count has it (docs/WORKFLOWS.md, *A salt is one structure*;
    `utils/sdRecords`). One a step numbered (*Enumerate*'s) is titled with
    the file's name and that number, any other by its place in the file
    (*The names of its records*, below), and
    what the set has of it (a step's products, what was worked out of
    them) follows as data items: `State` (finished, failed or set
    aside; or *read otherwise since*, and how, where a value of it was worked
    out by an earlier version that read the structure otherwise) and
    `Failed` or `Set aside`, why; `Stale` where the structure
    was edited since its values were worked out (none of them written
    then); `From`, what it was made from; and each property under its own
    name - a number worked out with its unit beside it as the page shows
    it (`mw (g/mol)`) - its number, `made.how`, the values of what it was
    made from (`made_from.nll`) among them: a number with every digit it
    is held to; one not worked out saying why in place of a value, under
    its bare name. A value worked out of the structure as it is is written
    whatever a later step did, beside its `State`: a step on structures
    drawn answers for a structure whole, and one it set aside or failed
    is given none of its values. A text value's lines never end its item
    nor begin another: a blank line is written as one space, and one
    beginning `>` or `$$$$` with a space before it. Every structure a set
    holds is written - those it shows, then those it holds off the page,
    in its order: holding is for the page alone - of a set selected, and,
    nothing selected, of every set on the canvas. The rest of what is
    drawn, in no set, is one record - but a structure with text of its own
    (above), and each record of a stack of drawings, which are records of
    their own. A MOL or RXN file, one molfile, holds
    no records: what a set holds off the page is not written there, and
    Export says so ("N structures this set holds off the page were not
    written; export the set as SD to write them all").
  - **The names of its records** (`utils/sdRecords` `recordTitles`). A
    record with a name of its own is titled with it: a molecule in 3D's, a
    frame's, the title a stack's record was read with, the numbers a PDF
    gives a compound, the name a list of SMILES pasted gave a structure
    (its record's value `name`, an item of the record as well), the number a
    step gave a structure. The rest are
    named in one count over the whole file, first to last, by the place
    each has in it - the loose structures, the sets', the stacks' and the
    molecules in 3D's alike ("five 1" to "five 6") - so that the file
    opened again as a stack reads "4 / 6 five 4". No two are named the
    same by it: where a place is another record's own number, the file's
    name stands alone, or, that taken too, the count goes on from the
    last. A file of one record has the file's name.
  - **An SD file of a PDF's compounds** (docs/PDF.md, *A PDF's compounds
    as a set*) - rows chosen in their table, in the table's order, or
    their set selected - has a record for each, as drawn, titled with the
    numbers the PDF gives it ("1, 1'"), and where it gives none, with that
    and the page ("no number, p. 3"): never a number Meno counts. Its data
    items, before those of its record: `Number`, its numbers, none where
    it has none; `Pages`, the pages that draw it ("3, 7"), a line for each
    PDF; `PDF`, those PDFs' names in the same order, where any of them is
    on the page; and `To check`, why it is still to check, only where it
    is. A property of such a compound's under one of these four names is
    written with "(property)" after it, as for Meno's other items; of any
    other structure they are plain names, written as they are. A family's
    generic drawing is written with the groups the PDF states for its
    number, `To check` saying which were filled in; where it states none,
    as drawn, its R group an atom named `R`.
  - **A picture is written as wide as asked** (`lib/picture/askedWidth.ts`,
    `ExportSize.tsx`): *Width* is *As drawn*, *84 mm* or *178 mm* - a
    journal's single and double column - or a width typed, in millimetres or
    with "in" in inches, the last one typed kept as a choice of its own. A
    drawing wider than that is made smaller, bonds, letters and lines by one
    factor; one as narrow or narrower is written at its own size, never
    enlarged and never padded. The page does not change. Before anything is written the card says what the width makes of
    the drawing: "184 mm made 178 mm: bonds 13.9 pt, letters 5.8 pt, lines
    0.48 pt." - the style's own sizes times the factor, and the smallest
    letters on the page where some are smaller than the labels
    (`fileActions.ts` `pictureDrawn` measures them, by the layout the file is
    made from). Of a drawing narrower than the width asked it says its own
    width, and that the other is the most it may be: "As drawn: 63.8 mm
    wide. 84 mm is the most." A column of the page has a width of its own, which *Width*
    says with nothing to choose (docs/PRESENTING.md, *A column*).
    - An SVG's file says its width and height with their unit, in points,
      as a column's does (`svgInPoints`): a program that takes a bare number
      for something else than 96 to the inch opens it as large. A PNG says
      its resolution, a PDF is in points.
    - An SVG so made is the one *As drawn* writes but for the width and
      height it says (`sizedSvg`): its view and everything in it are the
      same. Molecules in 3D, which are pixels in it, are drawn again at the
      resolution of the size it is written at.
    - **PNG** has *Resolution* too - 300, 600 or 1200 dpi of the size it is
      written at, which the file says, so that it opens at that size. It is
      drawn as a copied picture's PNG is (`picture.ts` `drawnPng`), the
      pictures on the page in it as in an SVG, and carries no record of the
      structure. Where it would be more pixels than can be drawn (`MOST_PIXELS`,
      `MOST_SIDE`), the card says the finest resolution that fits at that
      width and the greatest width that fits at that resolution, and *Export…*
      waits: it is never made at a lower resolution than asked, as a copy is.
    - **PDF** is one page exactly as large as what is selected, or as the
      width asked for makes it (`presenting/partPdf.ts`), with no slide
      round it. It is found and drawn as a print frame's page is
      (`printPage`) and written as the slides' PDF is (docs/PRESENTING.md,
      *Slides as a PDF*): lines as lines, words as words, molecules in 3D at
      600 dots an inch of that page. The pages of PDFs in the selection are
      drawn as their authors allow printing them, and the page reaches as
      far as they do. What is not in it - a PDF that may not be printed, a
      text's sheet, a workflow, a picture that cannot be read - or is in
      another typeface is said once it is written.
  - **What is in an SVG, and in a PNG.** A picture on the page is in it as its own
    bytes (a film as the frame it shows), at its place, size, turn and
    level, under the drawing on its level; one whose image cannot be read -
    not had, or damaged so that no image can be made of it - is left out,
    and said (`utils/pictureShown.ts`, the one place a print and the
    slides' PDF take their pictures from too). What has
    no drawing there - PDFs, texts' sheets, workflows, conversations, what a
    set holds in its frame - of a selection those selected, of a slide those
    lying on it - is said in the same notice, by kind and count: "A PDF, 2 texts
    and a workflow on the page." (`notInSvg`; Export's PDF says it in the
    same words, `presenting/printFrame` `leftOutOfPrint`). That notice is
    one, of the last way out taken: the next print, export or copy puts its
    own in its place, or, leaving nothing out, lets it go
    (`presenting/notInSaid`). A slide's Export takes the pictures lying on it. A copy's pictures for
    other programs (the EMF, the PNG) leave out the same, and pictures on
    the page too: Meno's own
    record beside it carries what a copy takes, and a picture copied alone goes as
    itself. That is said, *Not in the copied picture*, wherever a picture
    was made; a copy that makes none - a step alone - says nothing.
    **Every kind of thing a page holds is written or said on every way out**
    of it - a print, the slides' PDF, Export's PDF, SVG and PNG, a copy's
    pictures: `presenting/notDrawn` (`ON_A_SLIDE`, `WAYS_OUT`) is the one
    table of it, and `leftOutSaid.test.tsx` walks it. Whatever a document gives an SVG as text -
    labels, words, a typeface's name, a colour - is escaped, in elements
    and in attributes alike, and a character outside the range XML takes
    (the controls but tab and the line breaks, a surrogate without its
    pair, U+FFFE and U+FFFF) is drawn as the replacement character, so
    the file is well-formed whatever was pasted.
    The SVG carries the letters it uses of the typefaces Meno ships:
    IBM Plex Sans (regular, medium, semibold, bold, each with its italic; SIL Open Font
    License) and, for a character it has not, IBM Plex Sans JP. For each
    face used, one `@font-face` rule in the file's `<defs>` holds a
    subset of it - only the glyphs of the characters the text uses, and
    `.notdef` - as a TrueType font in a `data:` URL, limited by
    `unicode-range` to those characters; the `font-family` of the text
    is unchanged. The text stays text, and a reader that honours
    embedded fonts (a browser) draws it in the letters Meno placed it by,
    whether or not it has the typeface. The subset is Meno's own cut of
    the font (`lib/chem/fontSubset.ts`): the outlines and advance widths
    are the font's, its hinting programs are left out, and it is named
    "Meno subset", with the font's copyright and licence notices kept. It
    adds a few kilobytes to a picture (about 2 KB for one face and a
    dozen letters). A typeface picked from the computer's own is not
    carried - its licence is not Meno's to judge - and is only named, as
    Arial is (a reader has it); a letter it has not - a Japanese one in
    Times New Roman - is carried, in IBM Plex Sans JP, as the page draws
    it. The card says so before the SVG is written, of any but Arial and
    Helvetica: "The SVG only names Hiragino Mincho ProN: on a computer
    without it, its words are drawn in another typeface." It says so of a
    column of the page too.
    (`utils/withLetters` `typefacesNamed`). A PDF carries the letters of
    such a typeface, or says once it is written that they are Meno's own.
- **What a writer takes** is said by it (step 7): Meno's own take what is
  selected on the page; a plugin's, one molecule - the molecules in 3D
  selected, several as one system. A plugin's writer is offered only where
  the selection holds molecules in 3D.
- **Outputs are found again by path.**
  - A molecule read from an output keeps where the output was, where
    Open said (its `source.path`), with its SHA-256. A workspace saves it.
  - A promise asked for when the output is not open this session is
    asked for from the file there - read only where Meno may read it, and
    taken only if its SHA-256 is the same.
  - **Where it cannot be had** - Meno may no longer read it there after a
    restart, it has moved, or it has changed - the list says to open it
    again, with *Find <name>…*. That opens the system's dialog at where the
    output was, and the file chosen is taken only if it is the same output.
    Once taken, the promises that waited on it are asked for again.
  - A saved workspace holds an output's path only where it does not
    keep the output itself (*The workspace file*): where the file was on
    the computer that saved it.
- **Meno's writers behind the contract** came with the first writer that
  is not Meno's - Gaussian's input, in step 7 - so that the contract was
  shaped by both (*As step 7's writer was built*).

### The workspace file

Decided by the maintainer, 2026-10-06, with PDFs to be pasted later in
mind: `.meno` is a zip, laid out as EPUB and ODF lay theirs out - not
Word's OPC, whose content types and relationships Meno has no use for.

```
work.meno (zip)
  mimetype          first, stored: application/vnd.kfchem.meno+zip
  workspace.json    stored: the workspace, the JSON `.meno` was before
  files.json        stored: each file kept - name, kind, media type, size
  files/<sha256>    each file kept, as it was: text and a step's jobs' files
                    deflated, the rest stored
```

- **The workspace stays JSON, uncompressed.** Measured in Node before the
  decision (median of nine, with a 2.5 MB cube, a 0.4 MB output and 5 MB of
  PDF-like bytes kept beside it):

  | Workspace | As JSON | Zip, JSON stored | Zip, JSON deflated |
  | --- | --- | --- | --- |
  | 2000 atoms, 200 frames (0.55 MB) | 1.4 ms | 1.4 ms | 3.5 ms |
  | 2000 atoms, 2000 frames (3.2 MB) | 8.0 ms | 8.0 ms | 22.3 ms |

  Stored, it opens as fast as before and reads as it is once unzipped.
  Deflating it would cost 4 to 5 ms a megabyte to save a little room.
- **Files kept are read only when wanted**, each by its SHA-256 - the cube
  above in 9 ms - and taken only if they are what it says. Text (a
  calculation's output, a cube) is deflated; a PDF or a picture is kept as
  it was.
- **A calculation's output opened is kept in the workspace** (the
  maintainer: kept, and seen as needed). Saved, the workspace keeps every
  output its molecules were read from that is held this session - opened,
  or kept in a workspace opened - or can be read again, unchanged, where
  it was. Opened, a workspace holds what it keeps
  for the session. A molecule's menu shows its output in the workspace's
  column of texts (*Show <name>*); where it is held nowhere, it is read
  again where it was, or else the system's dialog asks for it
  (*Find <name>*).
- **A structure's chip of properties** is one field on one of its atoms,
  `propertiesShown: true` (docs/WORKSPACE.md, *Properties under a
  structure*). No value is saved: they are worked out from the structure.
- **A workspace's styles are kept in it**: its drawing style (`style`,
  docs/WORKSPACE.md, *Drawing style*) and its styles in 3D (`style3d`,
  *Styles in 3D*) - `primary` and `secondary`, each `{ id, name, look }`
  with the whole of its look (a built-in style's id, or one of the user's
  own, `own-` and a UUID), and `scene`, the light it is seen in
  (`ambientLight`, `keyLight`, `shadows`, `surfacePlus`, `surfaceMinus`,
  `ribbonColours`). So it opens the same on any computer. A file saved
  without `style3d` - before workspaces carried them, or a procedure's -
  opens in Settings' styles in 3D as they are then, and keeps them.
- **What is chosen to be seen of a PDB entry's chains** (docs/WORKSPACE.md,
  *Ribbons*) is kept on its molecule in 3D: `chainsDrawn`, under `primary`
  and `secondary`, the look it was chosen in - `ribbon` (true or false) and
  `atoms` (`"near"`, `"shown"` or `"hidden"`) of the entry; `chains`, each
  `{ chain, ribbon, atoms }` where it is otherwise, and its ribbon's own
  `colour` (`#rrggbb`) where it was given one; and `residues`, those
  `shown` and those `hidden` alone, by their place among the entry's
  residues. Each is left out where it is as the look has it, so a file
  saved before this could be chosen opens as it was shown, and one before a
  chain could have a colour has none. One that does not read - a chain or a
  residue the entry has not, a colour that is none - is left out, and said.
- **A workspace's texts are kept in it too** (the maintainer, 2026-10-07:
  held in the workspace, editable, written back by Export). Each is a file
  kept, `text/plain`, by its SHA-256 - one that is an output's words kept
  once - and `workspace.json` lists them in order (`texts`: each one's
  name and SHA-256 - and, a text with a sheet on the page, the sheet's top
  left, `at`, `icon: true` where it is made an icon, and `reading: false`
  where its column has no tab for it; a text with no sheet, what it is the
  text of, `of` - a step's log its step's id, an output its molecule's
  place among `molecules3d`;
  docs/PDF.md, step 5) with the one its column showed (`textShown`). Where a
  text was opened from is not saved, as an output kept is not. A text the
  file does not hold whole is named as the workspace opens, and kept as
  one that could not be read (below, *A file kept, damaged*). A PDF
  read in the column keeps where it was read (`reading`, in its entry in
  `pdfs`), and `pdfShown` names the one the column showed, in place of
  `textShown` (docs/PDF.md, step 2). Words on the page taken out of a PDF
  keep where they came from (`captions[].from`: the PDF's SHA-256 and two
  places in it; docs/PDF.md, step 3), and words given a size of their own
  or letters marked keep them (`captions[].size`, in points, and
  `captions[].marks`: ranges of their letters, each bold, italic, a colour,
  raised or lowered, or in a typeface of its own, by its name (`font`, read
  only where it is a name a typeface can have, as `captions[].font` is), or
  tied to a compound as its number (`of`, an atom of it, and `shows`,
  "suffix" where only its letters are; read only where that atom is there),
  or, not tied, left as they were when the compounds were numbered again
  (`maybe`: the atom they read as, "lost" or "words"); a compound's number
  (`number`) may have `paper`, the PDF its structure was put down from, by
  its SHA-256, and the number (`label`) that PDF has it by;
  docs/EDITOR-2D.md, *Text*). A file from before a typeface could be marked
  reads as it is: it has none. Words that are a table have `captions[].grid`
  (docs/EDITOR-2D.md, *A table*): `widths`, `aligns`, `head` and `lines`
  ("three", "all" or "none"), each only where it is not as it is without; what
  of it does not read is left out, and words without it are words, as in every
  file from before there were tables. Words of a catalytic
  cycle's arrow coming in or going out name it (`captions[].branch`: the
  cycle's `id`, the angle `at` where the arrow joins the circle, and its
  `way`, `in` or `out`; docs/EDITOR-2D.md, *Catalytic cycles*); one naming
  an arrow the file does not hold reads as free words. Words taken from
  their arrow, or it from them, keep how they stand (`captions[].stands`:
  `breaks`, where their lines begin besides the typed ones; `parts`, where
  the middle of them is from their place - or of each half, over and under
  where the arrow was, `over` the lines of the first); one that does not read
  is left out, and they lie as they were typed. Pictures on the page are listed in
  `pictures`, each by its image's SHA-256 with its place, size and turn
  (docs/PDF.md, step 4a); one cut out of a PDF keeps where it came from
  (`pictures[].from`: the PDF's SHA-256, its page and the box on it;
  step 4b); one a workflow's step rendered says, where a slide of the
  workspace has steps, which entry it is of (`pictures[].entry`: hashes of
  its atoms with their places, and of its name with its stereoisomer;
  docs/PRESENTING.md, *Steps*). Slides are listed in `slides`, in the order
  a talk shows them, each by its middle and its size, `around: true` where the page
  about it is shown while it is (docs/PRESENTING.md). A print frame is
  listed among them with its `paper` - its `size`, `a4` or `letter`, and
  `landscape: true` where it lies on its side - its width and height its
  paper's at the workspace's point (docs/PRESENTING.md, *Print frames*);
  or, a journal's column, `paper` is its `width` in millimetres, 10 to 2000,
  and its height is what was in it as it was saved;
  a paper that does not read leaves a slide, and a file from before print
  frames has none. A slide's `steps` (docs/PRESENTING.md, *Steps*) are in
  the order they happen, each with its `things`, its `motion` (`in`, `out`
  or `morph`, that with what it goes `into`), its `start` (`click`, `with`
  or `after`; of a slide's first, also `come`: by itself, once the slide has
  come) and its `seconds`; how the talk comes to the slide is its
  `change` - a `fade`'s seconds, and the `pairs` that go over into each
  other. Its `notes`, where it has any, are the words of whoever gives the
  talk (docs/PRESENTING.md, *Notes*). A thing is named by its place, counted from 0: a structure by an
  atom's in `atoms` (`{ "structure": 4 }`), any other by its place in the
  list it is in (`{ "thing": "arrow", "at": 0 }`). A slide with none of
  these has no such field; a step that does not read is left out, and so is a thing
  of a step that has others - a picture that does not read, say -, and
  each is named among what was. Shapes are listed in
  `shapes`, from the back, each with its kind (a rectangle, an ellipse or a
  line - an arrow is in `arrows`), its corners or ends and what of its
  look is not as a shape is made: a rectangle's corners' `radius` and its
  line's `width`, in points (docs/PRESENTING.md, *Shapes*). Writing by hand
  is listed in `inks`, each piece with its pen, width, colour and strokes -
  each stroke's points as x, y and pressure, three numbers to a point
  (docs/PRESENTING.md, *Handwriting*); writing on a PDF's page is kept with
  the PDF (`pdfs[].inks`, each piece with its page, its points the page's
  from its top left). What was brought to the front or sent to the back
  has its `level`, a whole number, over 0 or under it - an atom (each of
  its structure's), a relation, and whatever is listed for the page: a
  shape, words, an arrow, a "+", a cycle, writing, a picture, a PDF, a text,
  a molecule in 3D (docs/EDITOR-2D.md, *Front and back*). None is 0; one
  that is no whole number reads as none.
- **Written off the page.** The files kept are compressed in a worker of
  their own as the workspace is saved (`lib/doc/menoFileWorker.ts`), so a
  long output never holds the canvas up.
- **Nothing is unpacked to the disk** - but a step's jobs' files, written
  back out when *Show files* asks for them (*A step's jobs*, below). What
  the file says of its sizes is held to limits before anything is inflated
  (`lib/doc/menoFile.ts`): its workspace at most 256 MB, any one file kept
  1 GB, and 10,000 files.
- **Nothing is taken for more, or other, than the file says.** What it
  says of a part's size is not trusted to set room aside by - a few bytes
  may say a gigabyte: each part is inflated a little at a time, stopped as
  soon as it comes to more than it says, and taken only if it comes to
  just that, and is what the CRC-32 the zip's central directory gives for
  it says (`lib/binary/zip.ts`) - so that a byte changed on the disk after
  the file was written, `"x":1` read as `"x":9`, is not taken for data.
  Office's clip format is read the same way. And each file kept - an
  output, a text, a PDF or a picture alike - is taken only if its bytes
  are what its SHA-256 says, so that no file can pass for another held
  this session.
- **A part it cannot open without, damaged, is said to be.** Its
  workspace (`workspace.json`), what it says it holds (`meno.json`) or
  what it is (`mimetype`) damaged, the file is not opened, and the part is
  named: "Its workspace is damaged, and cannot be read.", "It is a Meno
  file damaged where it says what it holds, and cannot be read." A style
  file whose styles are damaged likewise: "It is a style file whose styles
  are damaged, and cannot be read." (`DamagedMenoFile`, the part named,
  so that it can be told from a file that is no Meno file at all.)
- **A file kept, damaged, is that file alone.** The workspace opens with
  the rest; the one damaged - or not in the file at all - is named as it
  opens: a text or a picture in the canvas's alert ("figure.png could not
  be read from the workspace."), a PDF in a notice ("A PDF could not be
  opened"), an output on its molecule when it is asked for. A text that
  cannot be read stays in the workspace, after the texts in the column,
  as what it is - its tab marked, and shown, "notes.txt could not be read
  from the workspace." - never as a text: it has no words to edit, copy,
  export, find or read, and nothing that takes the workspace's texts sees
  it (`textsLost`, store/types `LostText`). Its sheet is not drawn on the
  page; where it lay, what it was the text of and its place in the column
  are kept in the workspace's JSON with its name and SHA-256. It goes when
  the chemist closes its tab, or when a text of the same words comes (the
  same SHA-256), which takes its place. A picture or a PDF stays where it
  lay, crossed from corner to corner (`lib/doc/notHad`), with the warning
  sign beside its top right corner saying *Could not be read from the
  workspace* as it is pointed at (WORKSPACE.md, *A thing's notice*), until it is had
  again - the same image or PDF put down afresh, or opened in another
  workspace's file - or is taken away: never healed unseen, never let drop
  unsaid. A PDF Meno holds whole already, where it keeps the PDFs it has
  opened, is not damaged: it is drawn and saved from there, unmarked. Its
  copy there is read back and checked by its SHA-256 before a save keeps
  it, as every file kept is. A save names each of them it could not keep (below); one it
  could - from the file saved to before, or a text's words held after all
  - is in the file saved, and opens as itself from it, the session going
  on with it marked as it was.
- **A list of the files kept that is damaged, gone or not a list is not
  believed.** The files are had without it, each by its SHA-256 and named
  as the workspace's JSON names it - its molecules' outputs, its texts,
  its PDFs and its pictures (`keptNamedIn`) - so that none is dropped by
  the next save; a notice says so ("Part of a workspace is damaged": its
  list of the files it keeps is damaged, and its files were opened without
  it). A file the list leaves out is had the same way. A broken list alone
  never keeps a workspace from opening.
- **Save takes every file a workspace keeps from where it is, never
  through the page.** The outputs its molecules were read from, its texts,
  its PDFs and its pictures are listed by the page, by their SHA-256, with
  the workspace's JSON - the pictures a step's earlier runs gave with those
  on the page, each once; Meno then adds each to the file being written from
  wherever it finds it whole (`src-tauri/src/keptjobs.rs`,
  `kept_files_where`): the file saved over as it is now - whoever wrote
  it - the workspace file the canvas was last saved to, or opened from, a
  copy a save kept beside either, an output's own file where it was read
  from (only bytes that are what its SHA-256 says), the PDFs Meno holds -
  each through the same reach Open and Save gave Meno to that file, and
  each checked against its SHA-256 as it is written, as a step's job files
  are (*A step's jobs*). Save As takes them from the file saved to before.
  Each is kept as the page always kept it: a text deflated, a PDF, a
  picture or a film stored as it is; the same names, the same list. Only
  one found nowhere is sent from what the page holds of it, alone, once the
  save is to be written, and set down by Meno until it is; the page never
  reads the file saved before, nor gathers or packs a kept file's bytes.
- **Save never drops a file still to be had, and names what it could not
  keep.** One to be had from nowhere - damaged where it was, not in any
  file, held nowhere this session - does not keep the workspace from being
  saved, which would put new work at risk: it is saved without it, and
  Save says so, where its failures are said, until dismissed: "Saved, but
  figure.png is not in the file: it could not be read." Job files had
  from nowhere are counted in the same sentence: "Saved, but figure.png
  and 2 files of steps' jobs are not in the file: they could not be
  read." Save never leaves the chemist with less than they had. Where a
  save could not carry something into the new file - a file of the
  workspace's own, or a file of a step's job - and the file saved over is
  the one it was last saved to, and that still has something of one in
  it, damaged, or cannot be looked in - held by another program (a backup,
  a virus scan) for longer than the five tries over a second it is given
  (`looked_in`, `while_held`), or not to be read - or does not read as a
  whole workspace - cut short, or none at all - so that what it holds is
  not known, it may be the only copy, and to be had whole or in part: it
  is first kept beside the new one, as it is, and Save says so: "... The file as it was is kept beside it as
  aspirin.meno.bak." - with job files alone too: "Saved, but 2 files of
  steps' jobs are not in the file: they could not be read. The file as it
  was is kept beside it as aspirin.meno.bak." (`lastHolds`, `workspaceFile`,
  with the job files' `lost`; `kept_files_where`; `write_document` asked
  with `keep-old`). So is another workspace's file saved over with Save As,
  where that has something of one in it, or what it has is not known
  (`overHolds`) - or has a file of these steps' jobs that would be nowhere
  once it is replaced (*A step's jobs*, below). Either, where it could not
  be looked in, is looked in once more as the new one is to be written
  (`shut`; `saveTo`): let go by then, what it holds is known, and taken
  from it. One of no bytes at all holds nothing. Never over a copy
  kept before, which may hold more: `aspirin.meno.bak`, else `aspirin.meno.1.bak`,
  `aspirin.meno.2.bak` and on. The same file under a second name where the
  file system has them (a hard link: everything it had with it, and
  nothing read of it), else a
  copy of its bytes; where it cannot be kept, the file is not saved over,
  and why is said. Kept once: the file saved then holds nothing of it, so
  the next save keeps no copy. A save that can keep everything keeps no
  copy. Its place in the
  workspace's JSON is kept - by what it is known by, which the file then
  does not hold, nor list - so that, opened again, it is named again,
  never taken for a file that is there.
- **A save says it in one sentence.** However many things the new file does
  not have, "Saved, but" is said once, each thing its clause - "Saved, but
  figure.png is not in the file: it could not be read; and 1 structure is
  not in the file: it has no place on the page, where nothing of it is
  seen." -; then what is said of a job's files (where they are, what makes
  room), and last the file kept beside the new one (`utils/savedSaid`).
- **A structure that lies nowhere on the page is not written.** An atom's
  place that is no number has no word in JSON: written as nothing, it kept
  the whole file from opening, with everything else in it. So a structure
  one of whose atoms has no place is left out whole, from the drawing and
  from the sets it is in (`utils/workspace` `lyingNowhere`), and the rest
  is saved. The page shows nothing of such a structure. It is not laid out
  anew: its wedges would then state a configuration nobody drew. Save says
  it, until dismissed: "Saved, but 1 structure is not in the file: it has
  no place on the page, where nothing of it is seen." Nothing Meno does is
  known to make one. A ring on a metal did, laid out by a step: the layout
  was given the ring's atoms by their places in the list, where it looks
  them up by id (`src/utils/importers` `layoutOf`).
- **What a molecule in 3D was made from** is written with it, on the
  page or in a large result set's collection, and read back
  (`Molecule3D.madeOf`): the entries it was made from, by id - its
  lineage (WORKFLOWS.md, *Lineage in 3D*). It is not the molecule a
  step's entry is a frame of (`SetEntry.from`), which is where the entry
  is, not what it came from. An entry record's lineage (lib/entry
  `Entry.from`) is `madeOf` where there is one.
- **What does not read is left out, counted and said - never silently.**
  A workspace's file, or Meno's own record of a copy, can hold something
  that does not read: damaged, or written by hand. Only an atom or a bond
  of the drawing keeps the whole file from opening (and that is said).
  Everything else that does not read is left out alone, and each kind is
  counted as it is read (`utils/readNotes`). Opening says so with the
  texts and pictures that could not be had: "1 picture, 1 step and 1 wire
  in the file could not be read and were left out." A paste says the same
  of the copy.
  - **What is counted.** Whole records: arrows, plus signs, shapes, words,
    electron-pushing arrows, molecules in 3D and their measurements,
    pictures, slides, catalytic cycles, handwriting and its strokes, texts,
    PDFs, their pages laid apart and the writing on them, sets, steps, wires,
    a step's earlier runs and jobs under way. An atom map, an arrow's
    (the arrow stays) or one between structures: one with any value that
    is none of a map's, in a copy's record one of atoms the record does not
    hold, and one an arrow holds of the reaction it was copied from
    (docs/ATOM-MAPPING.md, *Files saved before*). Ties whose other end is
    not there: a set's member, a result set's step, a text's molecule and
    words tied to an arrow. Within a molecule in 3D: a calculation's record, its
    results and its notes of what could not be read, and each property of
    a frame (`Molecule3D.properties`) that does not read, and each entry
    it was made from that is no text. Within a
    structure a step gave a set: each property of its record, and each
    entry it was made from. Within a set holding a table:
    a column that does not read (with its cells), a row not of the table's
    width, and a cell not of its column's kind - none in its row, and named
    among what the table says was not read; a table with no column that
    reads, whole. A number a set holds that is no finite number in a unit
    Meno knows; a field of what worked a value out, or where, that does
    not read. Within a step's earlier run, a chart, a table or a number
    it gave, as a set's are, and what an exit gave of no kind Meno knows (a
    result of an earlier run): the run stays, with what of it reads. Its
    molecules, structures and pictures that do not read are counted on the
    run's own row of the step's card.
  - **Marks of which frames failed, or are no minimum, fail closed.** A
    molecule's marks of failure or of imaginary frequencies that do not
    read - not one for each frame, or one that is neither a mark nor
    none - are left out, and said ("marks of a molecule's failed
    frames"). The molecule is kept whole - its geometry, frames, energies
    and the rest - and marked so (`marksUnread`), which is saved with it.
    Its frames are never taken for minima: *Populations* and *Energy
    window* refuse it, saying "whether it finished, and so whether it is
    a minimum, is not known: its file's record of which frames failed
    could not be read", its chip gives no shares, and
    each of its entries says it as its status. The mark, like each frame's
    failure and imaginary frequencies, goes with its frames wherever a
    molecule is made of some of them - a step's results (*Remove duplicates*,
    *Choose one*'s two exits, *Energy window*'s rest, *As conformers*) and
    rows of a set's table taken out (workflow/entriesMade `marksOf`).
  - **Nothing more is left out than what does not read.** A conformer or
    frame that does not read is left out with its own energy, number, share,
    degeneracy and symmetry number. Every other frame keeps its own, and its results of
    frames stay its own; a row of a list of a frame left out is of none.
    It is counted with the frames its file left out (`framesLeftOut`). An
    R/S or E/Z label of an atom or bond the molecule does not have is
    left out alone, and so is a ligand atom of unknown orders that is not
    one of its own. Before 2026-10-22, one damaged frame lost every
    conformer's energy, and one label out of range lost every label.
    The shares are kept as they were saved, of the whole ensemble.
  - **What a file says by place is never taken for another.** A text's
    molecule and a set's members are matched to the molecules that read by
    their places in the file. The text and the PDF its column showed are
    matched by their places among those listed. One that did not read is of
    none, or shown none, and that is said. A PDF one of whose pages' sizes
    does not read is left out whole, because every page after it would
    otherwise be a place wrong.
  - **Presentation is put right silently.** A colour, a width or an angle
    out of range is read as its default, as before, and not counted.
  - **Save says it, every time.** None of what was left out is in a file
    saved since: "Saved, but 1 picture and 1 wire that could not be read
    when it opened are not in the file." The first save over the file it
    was opened from first keeps that file beside it, as above: "... The
    file as it was is kept beside it as aspirin.meno.bak." It is the only
    copy of what was left out.
- **Saved within the same limits.** A workspace that would come to more
  than a workspace file is read with is not written: Save says so, with
  the sizes, rather than leave a file that would not open again.
- **The JSON `.meno` of before is not looked for** (the maintainer: not
  needed). One still opens, the JSON being the same as `workspace.json`,
  and it is saved as a zip. It opens as any workspace file does, in a tab
  of its own, whichever way it came: by Open, dropped or pasted, or given
  to Meno from outside. It is never handed to the page in front as a
  structure's file is (`App.tsx`, `openPathsAlone`, `openFilesAlone`).
  One that does not read is said not to, in one line.
- **The clipboard and Office keep the record**, JSON as before: a copy
  carries no file.

### Files saved by earlier builds

Decided by the maintainer, 2026-12-10. A file saved by an earlier build
opens: it is converted to the form this build saves as it is read, once.

- **Each file says its form.** A workspace (`workspace.json`) and Meno's
  record of a copy each say which form they are in (`version`). A file
  that says none is of the first form.
- **A change to what is saved comes with a converter.** It turns data of
  the form before the change into the form after it, and the form goes up
  by one. The converters are kept in one list, in order, each from one
  form to the next (`src/lib/fileForms`).
- **Converted as it is read, before anything else reads it.** Every way in
  converts first: Open, a drop, a file from the system, a workspace's
  form asked before its tab is made, and a copy on the clipboard, in a
  picture or in an Office object made by an earlier build. A file of the
  form saved now passes through as it is. Once saved again, the file is
  in that form.
- **No converter keeps a file from opening.** One that cannot read what a
  file holds leaves the data as it was given it, and the ones after it run
  on that. Opening, or a paste, says so: "Part of the file, saved by an
  earlier version, could not be updated and is as it was: check what is
  drawn." The first Save keeps the file as it was beside the new one, as
  for what does not read. The same is said where a structure of it cannot
  be settled as it is opened (`chem/groupsSince`); and a group under a
  label that does not read, in a damaged file, stays as it is while the
  others of its structure are settled.
- **The rest of Meno knows only the form saved now.** The converters are
  kept apart: they work on the data as JSON holds it and use nothing of
  the rest of Meno. Meno's own code has no branch for an older form.
- **A file of a newer form does not open.** It says why: "it was saved by
  a newer Meno - update Meno to open it". A form that is no whole number,
  or one before the first, is not read: "it is not a workspace Meno reads".
- **The converters so far.**

  | Kind | From | To | What changes |
  | --- | --- | --- | --- |
  | Workspace | 1 | 2 | nothing in the data: a set saved with no members has them found from its frame as it opens |
  | Workspace | 2 | 3 | each electron-pushing arrow (`pushes`) becomes a relation (`relations`, docs/REFERENCES.md), its two ends in order and what the chemist chose of it kept |
  | Workspace | 3 | 4 | a conversation's calls and answers said by its seven tools, each call moved as it was |
  | Workspace | 4 | 5 | each drawn atom with a map number shows it (`numberShown: "map"`), as the drawing showed it; what an atom, a molecule in 3D or a renumbered map held in a number's place - a locant, 4a (`mapText`, `mapTexts`, `texts`) - leaves: a map's numbers are plain numbers, the locants a kind of their own |
  | Workspace | 5 | 6 | in a cage, each stereocentre on a ring that looks flat, saved with a plain bond and said to be shown by the drawing (`stereoCentre`), gets the wedge or hashes that state the configuration it keeps (`config`), and is no longer said so; in a flat drawing kept under a chair (`flatKept`) as well |
  | Workspace | 5 | 6 | after that, each group held under a label: the atoms its bonds out leave by (`attach`, and the electrons they lend, `lends`) in the order of the label's bonds, and which way the first of those went (`toward`), as the lengths of the bonds out tell them; what they leave open - turned over or not, another order that fits as well - and how the file had it, said beside it for the opening (`since`), and not in the file once it is saved again (docs/EDITOR-2D.md, *A group held under its label*); each label with no group under it said to come from that version (`labelSince`), for the opening to ask whether it reads otherwise now; so too in the structures a workflow keeps off the page, a large set's (`drawnCollection`) and those an earlier run of a step gave |
  | Workspace | 5 | 6 | and an unpaired electron marked on the odd carbon of what a metal holds face-on - a ring's fifth, an allyl's end - taken off, where every one that metal holds has it (`electronsOfMetals`) |
  | Workspace | 5 | 6 | and a pair lent to a metal, kept as a plain bond where a SMILES with its arrow was put down, made a coordination bond, drawn as the same line (`pairsLentToMetals`, below) |
  | Workspace | 5 | 6 | and, last, that it may hold values worked out of a structure, or steps run on one, that is read otherwise now (`valuesToRead`), where it has any set or step: each is asked of as the file opens (below), and the mark goes |
  | Workspace | 6 | 7 | what the form left unsaid of the arrangement round a main-group atom of six bonds, and round a square-planar metal with an H drawn on it unless its bonds lay as an X, is said to be unsaid (`arrangementUntold`, `ofUntold`), and settled as the file opens (below); a group folded under a label says so of its own atom (`arrangementOpen`) |
  | Workspace | 7 | 8 | nothing in the data: a page with a mapped reaction arrow has its arrows' maps gone through as it opens, each to be of the arrow's own structures (docs/ATOM-MAPPING.md, *A mapped reaction copied*) |
  | Workspace | 7 | 8 | whether copies of one conformer are in a set of conformers (`mayHoldCopies`): each such set, on the page, held by a set off it, or given by a run kept of a step, marked to be asked of, and measured by the page that opens it (docs/WORKFLOWS.md, *No shares while copies are there*); its shares come where there are none. With it the page measures in how many ways each conformer lies on itself (`symmetryNumbers`), which its share counts by (docs/WORKFLOWS.md, *How much a conformer counts*) - as it does for any set that does not say it. A count of forms that was a search's own, and not of a mirror image counted in, which leaves the atoms it swaps (`mirrors`), is said to be so (`countsFrom`: "search"). The lowest a set's energies above are told from (`zero`) says with its energy which conformer it is and what worked it out (docs/WORKFLOWS.md, *One lowest*); a number alone, as the form before kept it, is read as that energy, of what worked the set's own out. A part of a sum that is an ensemble's value says over how many members that is (`ensemble`; docs/WORKFLOWS.md, *Ensemble energy*); one that says nothing is read as before. Each such set on the page that says no frame, said to be at its first (`conformersShownAsSaved`): saying none meant so, and one that says none now shows its lowest. And nothing else in the data: a page with words over or under a reaction arrow has each arrow made as long as those words drew it, as it opens (docs/EDITOR-2D.md, *Text*) |
  | Record | 1 | 2 | the same as workspace 2 to 3, for the arrows a copy carries |
  | Record | 2 | 3 | the same as workspace 4 to 5, for the atoms, molecules and maps a copy carries |
  | Record | 3 | 4 | the same as workspace 5 to 6, for the structures a copy carries |
  | Record | 4 | 5 | the same as workspace 6 to 7, for the structures a copy carries |
  | Record | 5 | 6 | the same as workspace 7 to 8, for the arrows and the sets of conformers a copy carries |

  Forms up to 6 come from a Meno that did not read these arrangements from
  a drawing, and so did not mark every one it drew with none given. The
  drawing alone does not say which it was, so as such a file opens
  (`utils/arrangementsSettled`), before anything else reads it:

  - a platinum, palladium, gold, rhodium or iridium of four bonds with an
    H drawn on it, not on the X, and an aluminium, gallium, indium, tin,
    thallium, lead or bismuth of six bonds, that could be arranged another
    way, is marked "not given" (docs/EDITOR-2D.md, *An arrangement not
    given*), whoever drew it: one compound, neither isomer, as that Meno
    had it. Moving the atoms round states the isomer;
  - any other main-group atom of six bonds (SF4Cl2) is marked so too in a
    workspace of form 1 or 2, or a record of form 1: a Meno that wrote them
    did not yet mark those it drew;
  - in a later form it is, unmarked, as the chemist drew it, and is read as
    drawn - but for a sulfur or a selenium with five halogens and one
    other group of two atoms or more, which that Meno drew out of its
    formula (SF4Cl) unmarked: that one is marked;
  - such an atom in a group folded under its label is said to be not given
    (`arrangementOpen`): the group did not keep the mark;
  - a step's record says which structure its values are of (`of`), made by
    that Meno with the arrangement of a main-group atom left out, a
    chelate's two like ends told apart by which was drawn with the double
    bond, a label read as the isomer it happened to be laid out as, one
    hydrogen too many at each atom bound to a metal by its ring's middle,
    and which face of a ring its metal is on left out, though the ring's
    front edge says it. The last is left out of the key of what a step ran
    on too, and put in as the file opens (`workflow/flow`
    `keysOfEarlierForm`).
    Where the structure has a metal, such an atom or such a label and has
    not changed since, that is written as this Meno has it: a step finished
    then shows its result, its values and what it said as it did. Run
    again, it gives the result of now. (What was worked out of such a
    structure's hydrogens or bonds says that it is read otherwise now:
    *A value of a structure read otherwise now*, below.) Not so where the structure reads as
    another compound now than that Meno had it - a group under a label bound
    otherwise or turned over, a label read otherwise: the values are not
    taken for that compound's, and the set's table says that they were for
    the structure as it was. A label read otherwise is marked, and a group
    where the file does not tell which way it was bound (docs/EDITOR-2D.md,
    *A group held under its label*);
  - a complex with a ligand bound face-on had a key for each way of drawing it,
    and its hydrogens counted with each line to it a bond, or, on its middle,
    as if it were free (`chem/identityOf` `readBefore`): its record takes the
    key of its one form as the file opens. A flat drawing kept under a chair
    (`flatKept[].chair.structure`) and a value of a step's structure
    (`Property.of`) keep the key they have, and are taken for the structure's
    where it is this Meno's or that Meno's (`projections/flatAgain`
    `sameAsKept`, `lib/steps/restructure`);
  - a radical had a key for each atom of its pi system its unpaired electron
    and its charge were drawn on: its record takes the key of its one form as
    the file opens, where the key it has is the one that Meno gave the drawing,
    and a flat drawing kept under a chair is taken for the structure's by either
    key. A value of a step's structure (`Property.of`) has the key it had: that
    structure names no unpaired electron;
  - a label that names a ligand or a complex with an allyl or a ring on a metal
    (dppf, [Pd(allyl)Cl]2, a Cp* on iron) was read with an unpaired electron on
    a carbon of it: its record's key is asked for as that Meno made it, with
    the mark (`chem/identityOf` `labelsDrawnOut`, `before`), and is given the
    key of now. One drawn out on the page has the mark on its atom, seen
    nowhere: it is taken off (`lib/fileForms/electronsOfMetals`), so that it is
    the compound the same name gives now, and its values, and the runs of the
    steps it went into, stay its. Only where every odd carbon of all that its
    metal holds face-on is marked so: any other mark was made by a person, and
    stays;
  - a cyclopentadienyl typed on a metal of group 1 or 2 (CpLi, Cp2Mg) was
    bound there by one carbon and is by its ring now: its record's key is
    asked for as that Meno made it, and is given the key of now;
  - any other step's record is marked too (`ofUntold: "cut"`): that Meno's
    search for a structure's identity ran out of steps where many groups are
    alike - ten valines in a row, Pd(PtBu3)2 - and its key was then made of the
    drawing as well. As the file opens, both keys that Meno may have written
    are worked out as it did, its search and its steps with it
    (`identityBefore`), of the identity alone and with the drawing; where the
    record holds either, it is given the key of now, and its values stay,
    through Clean-up too. A record with neither is of a structure edited
    since, as above. A page of 1,000 small structures takes about a second
    more to open, once. The keys kept with a flat drawing under a chair, and
    with a value worked out in 3D, hold no drawing and are as they were.

  A pair lent to a metal: version 0.1.37 put a SMILES's `->` and `<-` down
  as plain bonds, and copied a PPh3 on palladium as a phosphorus of four
  bonds. As such a file opens, a plain bond to a metal is a coordination
  bond where nothing else can be meant (`lib/fileForms/pairsLentToMetals`):
  its donor, of a ligand with no charge, has its whole valence without it -
  an N, P or As of three bonds, an O or S of two, a sulfoxide's S, its
  hydrogens as the file says them; the C of CO or CN-R; a carbon with two
  bonds, one to an N, O or S, said to have no H, and a ring carbene drawn by
  hand on a transition metal. One that may have a bond of its own to the
  metal keeps it: an amide's N, a phosphide's P, an alkoxide's O, an acyl's
  C; so does one with a charge or an electron a person put there, one
  between two metals with one pair to give, and one whose neighbour the same
  metal holds as well. The line is drawn as it was saved, the values of a
  step stay the structure's, and the file saved again holds the bond as it
  is now, so that it is asked once. A complex drawn in this version by plain
  lines is as it is drawn, and so is a molecule in 3D saved in that one.

  A value of a structure read otherwise now: version 0.1.37 handed a step
  ferrocene as C10H12Fe, its rings' hydrogens counted as if no metal held
  them, and what the step worked out of that - a mass - is no value of
  C10H10Fe. So, as such a file opens, each structure is read as that version
  read it and as this one does (`chem/readSince` `readAnew`), and where the
  two differ, how is said, the first of these that does:

  - its formula and charge: a ring or a chain bound face-on to a metal, by a
    line to each atom or by its middle, had there the hydrogens it has with
    nothing holding it ("as C10H10Fe now, C10H12Fe then");
  - its bonds to a metal: a pair lent to it was a plain bond ("with pairs lent
    to Pd now, with plain bonds to Pd then"), and a cyclopentadienyl typed on a
    metal of group 1 or 2 was bound by one carbon;
  - a label that names another group now, which is marked so: the file does
    not say what that version made of it, so what it is now is said alone.

  Said of each value a plugin worked out of the structure as it was handed
  over (`Property.anew`, `utils/valuesReadAnew`): the value stays, and its row
  is not finished (docs/WORKFLOWS.md, *A structures set as a table*).
  Not of a value no plugin gave - a file's, a person's -, a label, one of
  what the structure was made from, nor one given with the SMILES it was
  drawn from, which is of that SMILES. And said with each run kept of a
  step that was handed such a structure or such a value (`StepRan.anew`,
  `workflow/flow` `keysOfEarlierForm`), where that run is of what comes in
  still: the step shows *Changed*, as one whose input has changed, and which
  structures in its mark. Of Meno's own steps, *Check structures* and
  *Stereoisomers* read a structure's hydrogens and bonds; the others compare
  structures, or pass them on, and stay done where no such value comes in.
  A structure with no metal and no label is read as it was, and is not asked
  of. Nothing runs by itself, no value is changed, and both are kept with the
  file saved again, until the step is run again. A molecule in 3D made of
  such a structure holds the hydrogens it was made with, and is what it was.

  What version 0.1.37 wrote, a workspace of form 5 or a record of form 3,
  is brought to the form after it by five converters in one step, in this
  order: a cage's centres (`cageCentresMarked`), the labels
  (`groupsBoundAsDrawn`), the electrons a metal has (`electronsOfMetals`),
  the pairs lent to one (`pairsLentToMetals`) and that there may be values to
  ask of (`valuesToRead`); the arrangements and the
  maps follow in steps of their own. Each asks its own thing once, and one that cannot read the file
  leaves the others to run.

  A workspace of form 3 also keeps the page's counter of ids (`nextId`),
  so an id is never given twice (docs/REFERENCES.md, *Ids*). A file of
  an earlier form, which kept none, needs no converter for it: its page
  goes on from its largest id and one.

  An atom and a bond also keep, where *Draw as chair* turned a flat ring
  of their structure into a chair, what they were in the flat drawing
  (`flatKept`, docs/EDITOR-2D.md, *Draw flat gives back the flat
  drawing*), in a workspace and in a record alike; each part of it that
  is not whole is let go as it is read (`utils/flatMemory`
  `flatKeptRead`). It is a field a file may hold or not, and nothing else
  changes, so the form stays and there is no converter: a file saved
  before it holds none, and is read as it is - its chairs keep nothing,
  as a chair put down by the tool keeps nothing, and *Draw flat* lays
  them out as it lays out any such chair.

  A molecule in 3D that is one of a superposition says so likewise
  (`superposed`, docs/WORKSPACE.md, *Superposition*), in a workspace and
  in a record: which superposition, its number in it, its colour, and what
  it was laid by - the structure it is on, the pairs of atoms and how they
  were found - or, without that, its rigid move. Its atoms are its file's
  own, never the moved ones, and where it stands and how it is turned are
  saved as every molecule's are; no RMSD is saved, being worked out from
  the pairs. The form stays here too: a file saved before holds none. It
  is read strictly (`utils/superposedRead`): where one of the structures
  is missing, or a pair names an atom that is not there, or a turn's
  length is not 1 (within 0.000001), or structures are laid on each other
  in a circle, there is no superposition, each molecule stands by itself
  where the file has it, and the workspace says that a superposition was
  left out. One structure copied without the others is that molecule by
  itself, and nothing is said; two or more copied without the one they
  are laid on are written with their moves in place of the pairs.

  A molecule in 3D whose chip is hidden says so (`chipHidden: true`,
  docs/WORKSPACE.md, *Hidden chips*), in a workspace and in a record; one
  whose chip is shown says nothing, as every file saved before. The form
  stays here too: a molecule is read by the fields Meno knows, so an
  earlier Meno opens the file and shows the chip.

  A record's aromatic circles (`aromaticRings`, by the ring's atoms, as its
  fills are) are such a field too: a copy or a picture made before a record
  held them is read as it is, without. A circle of a ring the record does
  not hold is let go as it is read.

  That a file's or a copy's keys of its structures follow the ties of a small
  cage's bridgeheads (`tiesFollowed`, docs/CIP.md) is such a field too. Where
  one does not say it, as none of version 0.1.39 or before does, each key it
  keeps of a cage not wholly drawn is made this Meno's as it is read, where it
  is the one that version gave the cage as it is drawn
  (`utils/tiesSettled`); saved again, it says so, and is not looked at again.

  A slide's `steps` and its `change` (docs/PRESENTING.md, *Steps*), in a
  workspace and in a record, and a rendered picture's `entry`, are such
  fields as well, and the form stays: a file saved before holds none, and
  each of its slides shows all that is on it from the first and is come to
  by a move, as ever. A file whose slides have neither is written as it
  always was.

  A step's run keeps which compound each structure drawn that came in was
  (`steps[].ran.on`, `workflow/flow` `ranOn`; docs/WORKFLOWS.md, *Drawn
  another way*): the key of all else it ran on, and for each structure two
  short hashes, its drawing's and its compound's. A field a file may hold
  or not, so the form stays: one that does not read is compared by its
  drawing alone; a Meno of before leaves it out as it reads the file. A run
  in a file of an earlier form holds none: where what comes into its step is
  what it ran on still, it is given that as the file opens (`workflow/flow`
  `keysOfEarlierForm`), the compound of a large structure once that is known
  (`workflow/drawnTaken`), so that the step is done still once *Clean up*
  has drawn the same compounds another way. One that had changed, or failed,
  is given none.

  A run of a step a plugin did also keeps who did it and with what, in the
  words its card said (`steps[].ran.doer` and `steps[].runs[].doer`,
  `workflow/doneBy`; docs/WORKFLOWS.md, *A plugin not here*): the plugin's
  name (`name`), the options in a line (`how`), and, of a Render step's look
  and studio, the plugins added that they are of, each with its version
  (`looks`). They are for a card where that plugin is not, and are never
  asked where it is. A field a file may hold or not: a file saved before has
  none, opens and says what it did, and is not changed by being opened.
  Left out of the line is an option whose value has the form of a path, of a
  host's name or address, of a person at one, or of a long key
  (`workflow/doneBy` `saysPlace`). That keeps it off the card, not out of the
  file: the run beside it holds its options as they were typed
  (`steps[].ran.options`), as the step does. It goes by form alone, so a
  folder in a folder and no more (`one/two`), which is written as a method and
  its basis set are, is said.

  A run a plugin did, however it ended, keeps every option it ran with
  (`options`), those the step held no value of its own for among them. In a
  file saved before, one that failed, was stopped or ran at once may hold the
  step's own alone.

  A map between two structures (`structureMaps`) also keeps the catalytic
  cycle it was made on, by the `id` the cycle has in the file (`cycle`,
  docs/ATOM-MAPPING.md, *On a catalytic cycle*). It too is a field a file
  may hold or not, so the form stays and there is no converter: a file
  saved before it holds none, and each map in it is one between its
  structures.

  Workspace 5 to 6 judges a cage as it lies on its saved page, turned or
  not, moves no atom and adds none. A centre of a cage drawn by hand with its
  near edge bold gets its mark too: it was read from the drawing, and saved
  with nothing but the configuration it keeps. A centre is left as it was
  saved, still said to be shown by the drawing and read as before until the
  next Clean-up, where the file keeps no configuration of it, where a mark
  would say nothing (two of its bonds nearly in line), where its bond out is
  wavy, bold or a double bond, where a mark drawn there says otherwise, or
  where the mark would point against the side the depth has the group on, or
  the group leaves the page by less than 10 degrees and its side is not sure:
  Clean-up draws and marks the H there.

  Workspace 7 to 8 marks such a page and no more, as which map is whose is
  read from the drawing: `chem/mapsOpened` does so as the page opens, once,
  and the mark is not kept. A page of form 8 says by its form that each
  arrow's map is its own, and opens with every map as it was saved: gone
  through again, two reactions close together would be in doubt at every
  opening.

  The same step marks a page with words over or under a reaction arrow. Up
  to form 7 an arrow was saved as long as it was made and drawn longer for
  its words; from form 8 on it is drawn as long as it is made, and long
  words are laid in lines. How long an arrow lay is measured by its words in
  the page's style - a copy's, by the labels' size it says - so
  `utils/arrowsOpened` does so as the page opens or the copy is read, once,
  and gives the arrow that length: the page opens as it was left, its words
  on the lines they were typed in, and the arrow is made shorter by hand
  like any other. The mark is not kept.

### A step's jobs

Decided by the maintainer (docs/WORKFLOWS-FOUNDATION.md, *Keeping*): the
`.meno` is the whole record, raw outputs included, with a way not to keep
them. A step's runs, the current one and those it keeps, keep their jobs'
files in the `.meno`: the files the job was given, what its program wrote,
and its logs. A set's *Don't keep in the file* leaves out what the set held
(only how many, and their hash, are kept), never its step's job files. A
step's *Don't keep raw outputs* leaves out what its program wrote, except
the files Meno read back and the logs; each job's record names what was
left out, with its size.

- **What a job's files are.** Each job runs in a folder of its own in
  Meno's local data folder (`jobs/<id>/`, `src-tauri/src/jobs.rs`). Kept
  are its work folder (`work/...`: its input, as Meno wrote it, and all its
  program wrote) and its logs (`log.txt`, what its program said;
  `after.txt`, what the programs run after it said). Never kept: its
  `job.json`, which holds its program's path and environment on this
  computer, and `state.json`, Meno's own record of it. As a job is made,
  Meno writes beside it which files it was given and which its plugin
  reads back (`kept.json`, `src-tauri/src/keptjobs.rs`); a job made by an
  earlier Meno has none, and all its work folder counts as raw output.
- **Kept as they are, by their SHA-256**, each once however many jobs
  hold it, deflated, as `files/<sha256>` with the rest. A run's record in
  `workspace.json` lists, for each of its jobs (`steps[].ran.kept`, and
  `steps[].runs[].kept`), every file kept - its name in the job's folder,
  its SHA-256, size and what it is to the job (`input`, `read`, `log` or
  `raw`) - and every file left out, with its name, its size and why (`raw`,
  under *Don't keep raw outputs*; `not had`, where neither its job's folder
  nor any file Meno looks in gives it; `no room`, where the file had no room
  for it; with `gone` where its job's folder did not give it either - then
  with its SHA-256 and what it is to the job too, so that a later save finds
  it again, and says of it what was said before). A Meno before `no room`
  was written reads past such an entry, and drops it from the record as it
  saves, and the SHA-256 of any other: nothing kept is lost by that, only
  what was said of what is not.
- **Written from the disk, not through the page.** A study's outputs come
  to hundreds of megabytes. The page writes the workspace and lists the
  jobs' files in `files.json`; Meno then adds their bytes from the jobs'
  folders, each checked against its SHA-256 as it is read, to the file
  being written, before it takes the place of the one saved before. A file
  changed since it was listed fails the save, and the file saved before
  stays as it was. Only a plain file inside its job's folder is read: never
  through a link, whatever the page's list says.
- **What the file has stays in it.** No file of a job that the workspace's
  file keeps is left out of the next save, but by *Don't keep raw outputs*,
  or for want of room, asked or said (*Room for them*, below): of a job
  whose folder is on this computer, each file is taken from there, as it is
  there now - one changed since, and one new - and each that the folder no
  longer has, or that could not be read there, from the file last saved or
  opened, as where the folder is gone. A file another program holds as the
  workspace is saved is never taken for one thrown away (`kept_files` names
  it, with what it could not read), nor is a folder in a job's folder that
  could not be looked through, or one deeper than Meno looks: what the file
  kept of it is kept, until a save can read it. Where the one in the folder
  is another by its size - changed after its job ended, which only a person
  or another program does: a job's files are kept once its run is over -
  Save says how many it kept as they were: "Saved, but 1 file of a step's
  job, changed since, could not be read: the workspace keeps the earlier
  one." One changed and as large as before cannot be told while it cannot
  be read. One that no file keeps yet is recorded as not had, and said - a
  folder under *Don't keep raw outputs* too, for what is in it is not
  known, an output read back perhaps - until a save looks through that
  folder whole. So deleting an output from a job's folder does not make the
  file smaller: *Don't keep raw outputs* does. The folder of a job of which
  any file was not had stays where it is, until the user removes it (*Show
  files* opens it) or clears finished jobs' files in Settings.
- **A job of which nothing can be kept.** A step names a job whose folder is
  not on this computer - its files cleared in Settings before the workspace
  was first saved, say - and no file has a record of it. There is nothing to
  keep, and the first save that finds it so says it, by the names of the
  steps that have the job: "Saved, but the files of 1 job of Optimise 2 are
  not in the file: its folder was not found or could not be read." - one Meno
  has no leave to look in is not told from one that is gone; of more than
  three steps the first three are named, and how many more. The job's record then lists no files, so that
  neither the saves after it nor the workspace opened again say it once
  more; its folder there again, a save keeps the job as any other.
- **The file a save replaces is asked what goes with it.** It alone knows
  what it has: this workspace's own record may say nothing of a file that a
  save before left out - an earlier Meno drops the entry - or of a whole
  job. So at every save the file about to be replaced, the workspace's own
  as another's, is asked which files it has of the jobs this workspace's
  steps name, by its own records of them: each one's job, name, SHA-256 and
  what it is to the job (`named_in`). The jobs are all a step names: its
  last run's, its earlier runs', those of a run under way (`jobsNamedBy`).
  Each of those files that is not in the new file, nor in its job's folder
  under its name, by its SHA-256, would be nowhere (`goneOf`): that file is
  then kept beside the new one (`overHolds`), and Save says so: "Saved. The
  file as it was is kept beside it as route.meno.bak: it may have files of
  steps' jobs that this one does not." So is one that cannot be looked in,
  and one with a job's file in it that none of its records names. An output
  that has grown or changed in its folder since the workspace was last
  saved is not gone with its own file, for the new one has the same output,
  later: else every such save would leave a copy beside. One that is
  shorter now, emptied or cut short perhaps, is: the new file has the
  folder's, the one beside it the one before. In another workspace's file,
  saved over with Save As, each version counts for itself. Not asked for: raw outputs left out by
  choice now, under *Don't keep raw outputs*, and the jobs of steps that
  this workspace does not have, which go with the file replaced.
- **A job of two steps.** A step run on what another was run on, alike in
  all, takes the other's job up again: the two have one job. Its raw outputs
  are left out only where both steps say *Don't keep raw outputs*, and are
  counted to one that keeps them. So the question a save asks (*Asked, and
  said*; *A size warning*, below) names such steps together, as one of its
  largest, and *Don't keep their raw outputs* is answered for each of them
  (`stepsNamed`).
- **A name Windows does not open as it is.** A program may name a file or a
  folder in a way Windows takes for another - it leaves out the dot or the
  space a name ends in, so that `run.out.` would be read as `run.out` - or
  for a device (`nul`). Such a file is never read under the other's name
  (jobs.rs `taken_for_another`): it is recorded as not had, and said, and
  its job's folder stays; nor is a folder of such a name looked through.
- **A name that is not text.** A file's name may be none that text can give:
  half of a surrogate pair on Windows, bytes that are not UTF-8 on Linux. A
  workspace's record names a file by text, and so does the page as it asks
  for one, so such a file cannot be kept. It is recorded as not had under
  the nearest text to its name, and said, and its job's folder stays, as
  above (jobs.rs `as_text`, `Told.unnamed`). So is one the record could not
  tell from a path of another kind: a name with a backslash in it on Linux
  or macOS, or one that begins as a drive's does (`c:run.out`). Any other
  name is kept and read back, up to 4,096 characters with the folders it is
  in (`workflow/saved.ts` `keptName`). The record of what was not had is read
  back whatever its name, and so is that of the work folder itself (`work`:
  not looked through, or with more in it than Meno looks at): `notedName`.
  Renamed in the folder, the file is
  kept by the next save.
- **Room for them.** A workspace's file keeps at most 10,000 files, and
  comes to 1 GB at most (above). A job may write more, and a job's file
  never keeps a workspace from being saved: the page's own files find room
  first - its texts, PDFs and pictures, and the outputs its results were
  read from, which stay for good - and then the jobs' files, as many as
  there is room for (`workflow/keptJobs.ts` `inRoom`):
  1. those no job's folder has any more, which only a workspace's file has;
  2. those that the file last saved has too, or one of their name;
  3. the rest.

  Among each of these the files the job was given, those Meno read back and
  its logs go before its raw outputs. So one is left out only where its
  job's folder has it still, for as long as there is any such, and a second
  save leaves out what the first did. What is counted is what each comes to
  in the file, a file two jobs have or a result was read from once. One
  taken from another file is known only as it was packed there, so 1 MB is
  left free, and where the file still comes to more than it may, it is made
  once more with fewer.
  - **A file changed in its folder** since it was last saved takes the place
    of the one before. Where it finds no room, the one before stays in the
    file, and Save says so: never neither.
  - **Asked, and said.** The first time any is left out, Save asks: how many
    files there would be, or how large it would come to, the steps that add
    most, and *Save what fits*, *Don't keep their raw outputs* or *Cancel*.
    After that it says how many are not in the file, why, and where they
    are, with each save that leaves any out. It asks once more the first
    time one is left out that no job's folder has, and that the file saved
    over has. That file is then kept beside the new one (`route.meno.bak`),
    that time and each time after - under a name of its own, never over a
    copy kept before (`savefile.rs` `kept_beside`) - so that what goes from
    the one is still in the other. It is the file as it stands where this
    one is saved that is looked in (`workspaceFile`, `overHolds`), not only
    the one saved to last: Save As over another workspace's file asks, and
    keeps that file, where it has any of them; Save As to a new file, which
    takes nothing from the one before, does neither.
  - **A save not written leaves no choice behind.** *Don't keep their raw
    outputs* turns the raw outputs of the steps named off as it is pressed.
    Where that save is then not written - cancelled at a question after it,
    or failed, the disk full or no leave to write - they are turned on again
    as they were, as if never asked (`leaveRawOut`): else the next save
    would leave them out unasked, though only the file had them. What was
    done on the page meanwhile stays, and no Undo or Redo of it comes to a
    page with them off (`DocumentStore.trial`); where nothing was done, what
    was there to redo before the save is there again.
  - **Kept again once there is room.** One left out that no job's folder has
    is looked for with every save where all a workspace's files are (below),
    the copy kept beside it among them: it is back in the file as soon as it
    finds room, and is said to be left out till then.
  - **Its job's folder stays**, whatever *Keep job folders once saved*
    says: only a job the file holds whole has its folder moved to the Trash.
    Clearing finished jobs' files in Settings looks at no workspace, and
    takes the folder, and with it what no file holds.
  - **A folder of very many files.** Meno looks at 50,000 files and folders
    of a job's (`KEPT_MOST`). Where there are more, the files the job was
    given, those read back of it, and those the workspace's file has already
    are looked for by their names, so that none is taken for gone that is
    there; Save says "more than" so many, and the folder stays.
- **Kept again from wherever they are.** A workspace opened on another
  computer has its jobs' files in the `.meno` it was opened from. Saved
  again, Meno takes each from wherever it finds it whole
  (`src-tauri/src/keptjobs.rs`, `job_files_where`): the files the
  workspace was opened from or saved to this session, the file it is saved
  over as it is now - whoever wrote it, a copy of it put there from outside
  too - a copy a save kept beside any of them (`aspirin.meno.bak` and on,
  the latest hundred of them), the copy Meno has of one opened (below), and
  its job's folder, or the one *Show files* wrote it back out to
  (`jobs-kept/<id>/`: read whole first, as the chemist may have changed it
  there) - beside the file a link of any of them reaches, too. A
  save takes a file from a place Meno may read, or from a copy kept beside
  one or beside the file one reaches through links, and from nothing else:
  what the lookup may name, the write takes. Each is known by
  its name, its SHA-256, and taken only if its bytes are what that says,
  checked as the new file is written; its size is only a first filter of
  where to look, and when a file was written is not looked at. Where a file holds
  one under its name that is not it, the save is made again at once, each
  read whole and checked first, so that it is taken from elsewhere. So the
  second save of a session, and every one after, costs the page what the
  first did, whatever was done to the file meanwhile.
- **Never all through the page.** Only a job file Meno finds nowhere is
  sent from what the page holds of it - read from the file it was opened
  from as it was, one file at a time, only once the size warning is
  answered (none sent for a save cancelled, and none of those its answer
  leaves out), each sent alone as its bytes and set
  down by Meno, checked against its SHA-256, in its local data folder
  (`saving/`) until the save is written: the page holds no more than the
  largest of them at once, never all of them, packed or not. What was set
  down goes once the save is written, or not; what a page or Meno stopped
  half way left goes as Meno next starts, once it has been untouched for
  some minutes. One the page holds nothing of either is recorded as not
  had, as above, and Save says how many: "Saved, but 2 files of steps'
  jobs are not in the file: they could not be read." A save that takes
  every job file from the disk and one that sends some through the page
  count them by the one rule, and say the same words: a file a job's
  record names, or one in its folder that could not be read, is counted
  each time no save can put it into the file - in no place Meno looks, and
  held of nothing by the page - and only then; a file left out under
  *Don't keep raw outputs* is never counted. Of a job run since the
  workspace was opened, only the first such save counts it; the saves after
  it, and those of the workspace opened again, look for it still, and have
  it back once it is found, but say nothing more of it.
  One whose only copy was in the file saved over - its job's folder moved
  to the Trash by an earlier save (WORKFLOWS.md, *A job's folder*) - is counted once
  that file is written over from outside by one without it, and not
  before. No piece is taken that is larger than a workspace's file may
  hold.
- **Raw outputs can name this computer.** A program's output and its logs
  often hold the user's name, the folders it ran in and the computer's
  name: Gaussian and ORCA print the host they ran on, for one. Meno never
  alters what a program wrote. *Don't keep raw outputs* leaves the raw
  outputs out; the files a job was given, what Meno read back and the logs
  are still kept.
- **A size warning, not a choice made for you.** When a save would take a
  workspace past a size (Settings, General: 500 MB unless changed, at most
  1 GB) - it was not past it before, it is new, or it has grown by half of
  that size or more since - Meno says about how large it will be, names its largest steps by what their jobs add (each job's file
  as it comes to in the file, deflated: from its folder, or as the file
  it is kept from again holds it - never its size unpacked), says that raw
  outputs can name this computer, and offers *Don't keep their raw
  outputs* for those steps, *Save it all*, or *Cancel*, which saves
  nothing. A workspace is never made smaller than it need be on Meno's own
  part: only what a workspace's file has no room for at all is left out
  unless the user says so, and that is asked and said as above (*Room for
  them*).
- **The file opened is not held by the page.** The jobs' files can make a
  workspace's file hundreds of megabytes, and the page reads it whole to
  open it. Where it keeps any that the page does not have from elsewhere
  already, Meno makes a copy of it on the disk
  (`src-tauri/src/openedcopy.rs`, in its local data folder, `opened/`),
  once the workspace is open and apart from the page: only of the file as
  the page read it, its size and when it was written the same before and
  after, and each file the page lets go for it in the copy, by its name and
  size. The page then lets the file go, and holds only what its outputs
  and pictures came to in it - and a PDF, which may be a job's file too,
  where no copy is made of the file as the page has every other job file of
  it already. The jobs' files - an output the molecules
  were read from among them, or a picture put on the page, which the file
  lists once - are had from the file opened
  while it is as it was, and else from the copy - so a file moved, thrown
  away or written over from outside meanwhile loses none of them, and none
  is sent through the page, written once as it is sent and again as it is
  added; one looked for just before the copy was there is looked for again
  in it. The copies of a session are taken away as Meno ends, those of a
  Meno that stopped otherwise - ended by the system, say - only as the next
  starts, so that they stay for good where Meno is uninstalled then and its
  data kept (a session's folder has
  a lock file, held while its Meno runs): only files named as Meno names a
  copy or a lock file, whatever is in them, and the folder where nothing
  else is in it, never anything
  through a link; one another program holds open stays till a later
  start. No copy is made where it would leave less than 5 GB free on the
  disk, or that cannot be told; past 4 GB of them in a session; or of a
  file whose place the page is not told: the page then holds the whole
  file for the session, as it does till the copy is there.
- **Opened on another computer**, a workspace's jobs' files are read from
  its file only when wanted. *Show files* on a step
  whose job's folder is not there writes the files kept of it back out, in
  Meno's local data folder (`jobs-kept/<id>/`), and shows them; *Show log*
  has its log the same way. Each is taken from the file it was opened from
  or the copy of it, or else from wherever a save would find it, above;
  written back out before, it is had from there though it is nowhere else.
  A file there already is never written over: one changed since is left as
  it is, and named - a log's words are then not shown - as is each file
  found nowhere. Saved again there, the
  workspace keeps them again from the file it was opened from.

### What a .meno holds

Decided by the maintainer, 2026-10-15: "Meno's file is .meno alone, and
that will never change. What it holds varies: a template, a style and so
on." A `.meno` says what it holds in `meno.json`, stored, after `mimetype`:

```
style.meno (zip)
  mimetype          first, stored: application/vnd.kfchem.meno+zip
  meno.json         stored: {"kind": "style"}
  style.json        stored: the styles - each its name and the whole of it
  picture.png       stored, where there is one: what they look like
```

- **Kinds.** `workspace` - the default: a `.meno` with no `meno.json`, as
  every file written before kinds were, is a workspace, and workspaces are
  written as before - and `style`. A template, later, will be a workspace
  opened as a new, untitled copy, with its own kind.
- **A style file** holds one or more drawing styles and styles for
  molecules in 3D (`style.json`: `drawing`, each `{name, style}`;
  `molecules3d`, each `{name, look}`), at most 100 of each, each setting
  read as the settings file reads it - one that does not read is Meno's
  own. *Export style…*, on a style's menu in Settings or in a workspace's
  Drawing style, writes one, with the 3D style's picture.
- **Opened** - by Open, a drop, or a double-click in the system - a style
  file asks: "Add the style X to your styles?". *Add* puts them below the
  built-in ones (renamed where a style has the name); *Add and use* also
  uses them - the drawing style in the workspace in front, eased in, an
  edit that can be undone; the 3D one as the primary. It never opens as a
  workspace.
- **A kind this Meno does not know** - a file from a newer Meno - is said
  so, "It was made by a newer Meno, and holds what this Meno cannot open",
  and nothing is opened. A `meno.json` that does not say a kind is a file
  that does not read.
- **Built by script.** A development script, `scripts/document`, builds a
  workspace from a JSON manifest - a title, Markdown texts, structures from
  MOL, SD and RXN files, molecules in 3D from XYZ files with their energies
  and the conformer mark - through the page's own actions and Save's own
  writing, so that a change to the document breaks its build or test rather
  than a file. A structure's name is written as the text that belongs to that
  structure, as "Add text" ties it. Its manifest is a promised format, with a
  version and a written schema (docs/MANIFESTS.md). It reads no calculation's output; the app's plugins do.

### Opening a workspace file from the system

Decided by the maintainer, 2026-10-12: Meno is the app for `.meno`, and for
`.meno` alone - the other formats it reads stay with whatever opens them -
so a workspace file double-clicked opens in Meno, with an icon of its own.

- **Its icon** is a document's, not the app's: a sheet, its corner folded,
  carrying Meno's mark (`src-tauri/icons/document/`: `meno-document.svg`,
  and `meno-document-small.svg`, bolder, for 16 to 32 pixels). The
  `.icns` and the `.ico` are made from them by
  `scripts/icons/document_icon.py`: each size drawn by the Tauri CLI's own
  `tauri icon`, the `.icns` put together by `iconutil`, the `.ico` written
  with its images as PNGs.
- **macOS** (`src-tauri/Info.plist`, merged by Tauri into the app's own):
  Meno exports the type `dev.kfchem.meno.workspace` - extension `meno`,
  media type `application/vnd.kfchem.meno+zip`, described as "Meno
  workspace" - and opens it as its owner (`LSHandlerRank` Owner, role
  Editor), the document's icon in the app's `Resources`
  (`tauri.macos.conf.json`). The type conforms to `public.data` and
  `public.content`, not to `public.zip-archive`, though the file is a zip:
  a workspace is a document, not an archive to unpack, and an app that
  unpacks archives on its own - a browser opening "safe" downloads, the
  system's Archive Utility - would take one that said it was an archive
  apart.
- **Windows** (`tauri.windows.conf.json`, `fileAssociations`): the
  installer associates `.meno` with Meno under the ProgID `Meno.Workspace`,
  "Meno workspace", opened with `Meno.exe "%1"`; its hook gives the ProgID
  the document's icon, carried as `icons\document\meno-document.ico`
  (`windows/hooks.nsh`). Uninstalling takes the ProgID away, and gives
  `.meno` back what it was associated with before.
- **Offered for the files it reads, never their default** (the
  maintainer, 2026-10-19): Meno is in the system's Open With for the
  structure files, PDFs and Markdown texts it reads - `.mol`, `.sdf`, `.rxn`,
  `.xyz`, `.pdb`, `.cube`, `.cub`, `.pdf`, `.md`, `.markdown` (`OPENED_WITH` in `opened.rs`; not
  calculations' outputs, `.out` and `.log`, which other programs use too) -
  and whatever opens them still does - on macOS. A test holds the list and
  `Info.plist` alike.
  - macOS (`Info.plist`): a document type for the structure files, one
    for PDF and one for Markdown texts, each with `LSHandlerRank` Alternate - "a secondary viewer of
    files of this type", ranked after Owner and Default (Apple, Information
    Property List Key Reference) - and role Viewer. PDF by the system's
    type, `com.adobe.pdf`, and Markdown texts by theirs,
    `net.daringfireball.markdown`, which the system gives `.md` and
    `.markdown` alike - ranked None, not Alternate: no other app declares
    that type (the system opens a Markdown text as plain text), and an
    Alternate claim on it was found to make Meno the app that opens it by
    itself. So on a Mac Meno opens a Markdown text handed to it (dropped
    on it, opened from within Meno) and, after *Use Meno* in Settings,
    by double-click; it does not take Markdown texts over when installed,
    and Finder's Open With list may not show it for them. The structure files by their extensions
    (`CFBundleTypeExtensions`), with no type of Meno's own declared: where
    another app declares a type for one of them, the system gives the file
    that type, and a claim on a type of Meno's would not reach it.
  - Not on Windows (2026-10-21). Registering Meno there - its ProgID in
    each extension's `OpenWithProgids`, its `Applications` entry and
    `SupportedTypes` - was built and tried on a real machine, and Windows
    then gave Meno the double-click for extensions that belonged to other
    programs: where a type has no choice of the user's, Windows takes the
    most recently used registered program, and registering Meno made the
    times it had been chosen before count. Microsoft's own pages say as
    much ("available as default ... apps for the file type"; ownership
    information in HKCU "used only when the application that it references
    is registered"). So nothing is registered for them until the user asks
    for a format in Meno's own Settings (*Meno as the default app*, below).
    A file opened with Meno by the user's own choice is taken as on macOS.
- **Meno started by a file** begins with that file's tab. The page asks the
  app for the files it was started with before it asks for anything else
  (`askOpenedFiles`), and has the answer before it draws (`startUp.ts`): the
  app has them in memory, where the plugins in place and Settings, which the
  first draw waits for anyway, are read from files. A late answer is waited
  for no longer than 50 ms after those; the page then starts with an empty
  workspace, and the file takes its place as it comes.
  - The tab is named for the file from the first frame, its ground plain
    white while the file is read (`ui/views/arriving.tsx`), and what the file
    holds comes into the same tab: a workspace file's workspace, or a PDF or
    a text read in the column filling the workspace (docs/PDF.md, *Step 1*).
    Of several workspace files the first has it, and the others' tabs come
    as tabs come.
  - The first PDF among them is read from the moment the files are known,
    beside the plugins and Settings, not once the page is drawn
    (`lib/pdf/reader` `holdFirstAhead`).
  - The tab is for those files alone: what else is opened while they are read
    - another file double-clicked, one picked with *Open...* - has a tab of its
    own, and the file comes into its tab once it is read.
  - A file that could not be read leaves an empty workspace there, and the
    notice that says so; where another workspace is open by then, its tab is
    shut, and what is in front stays there.
  - A structure's file goes onto an empty workspace, which is there from the
    first and stays: the file's structure is put on it.
  - A file that comes after the page asked and before it hears the app is
    asked for again as soon as it does (`watchOpenedFiles`).
- **Each format's own icon** (2026-10-28): where Meno opens a format by
  default, its files show that format's icon - Meno's sheet and mark with
  the format's short name on a band (`src-tauri/icons/formats`, drawn for
  Meno; their words as outlines of IBM Plex Sans SemiBold, SIL OFL 1.1,
  `scripts/icons/outline_text.swift`; made by
  `scripts/icons/document_icon.py`) - not Meno's own app icon. One for
  each of the formats Meno can be made the default for (`OPENED_WITH`),
  a cube file's `.cube` and `.cub` sharing one, a Markdown text's `.md` and
  `.markdown` another. On macOS each format is a
  document type of its own in `Info.plist`, its icon named by
  `CFBundleTypeIconFile` and put in the app's Resources; on Windows each
  has its own ProgID (above), whose `DefaultIcon` is its `.ico`, installed
  in `icons\formats` beside Meno. A format chosen for Meno on Windows
  before this keeps earlier versions' one ProgID, and Meno's icon, until
  it is chosen again in Settings, Files.
- **Meno as the default app, chosen in Settings** (2026-10-21; Settings,
  Files, *Opening files*; `src-tauri/src/defaults.rs`, `lib/defaultApps.ts`):
  each of those formats with the app that opens it now, read again each
  time Meno comes to the front, so a default changed elsewhere shows as it
  is. Nothing changes until a format's button is pressed.
  - macOS 12 and later: *Use Meno* asks the system to make Meno the
    default for the type the system gives that extension
    (`NSWorkspace setDefaultApplicationAtURL:toOpenContentType:
    completionHandler:`, macOS 12; "If a change requires user consent, the
    system asks the user for consent", Apple's page for it). The app it
    replaced is kept by name and path (`files.before` in the settings) as
    the button is pressed, before the system answers - Meno may be closed
    while its question waits - and offered back: *Use Some Viewer again*.
    Until the answer the format's row says *Waiting for the system*. Where
    that app is no longer
    there (moved to the Trash since), its record goes and the page says so;
    the format still opens with Meno. The call came with macOS 12; before
    it, the page says to choose in the Finder instead (Get Info, Open
    with, Change All); Meno's minimum stays 10.13. Only an installed Meno
    can be made the default, not one run from a build folder.
  - Windows: a default is the user's to choose, in Windows' own
    Settings. *Use Meno* offers Meno there for that format alone, then
    opens Meno's own page in Default apps - `ms-settings:defaultapps?
    registeredAppUser=Meno` on Windows 11 21H2 and 22H2 with the 2023-04
    update and 23H2 or later, Default apps itself before (Microsoft Learn,
    *Launch the Default Apps settings page*). What is written, under
    HKEY_CURRENT_USER only (Microsoft Learn, *Registering an Application
    for Use with Default Programs*): `Software\Meno\Capabilities` with
    `ApplicationDescription` (required) and `ApplicationName`; under its
    `FileAssociations`, one value for each format asked for, `.sdf` =
    `Meno.File.sdf`; that format's own ProgID, `Software\Classes\
    Meno.File.sdf`, with its `shell\open\command` and its icon (*Each
    format's own icon*, below); and one value, `Meno`, in the shared
    `Software\RegisteredApplications`. Then `SHChangeNotify`. Never
    `OpenWithProgids`, never `Applications\Meno.exe`.
  - What opens a format now is asked of Windows, never read from the
    registry: the default ProgID (`IApplicationAssociationRegistration::
    QueryCurrentDefault`) and the program and its name
    (`AssocQueryString`). The user's choice is not always under the
    `UserChoice` key: Windows 11 build 26300 (tried 2026-10-22) keeps it
    under `UserChoiceLatest`, and the page read it right because it asks
    Windows. Nothing in Meno reads `UserChoice` itself. Where the program
    is Windows' own *choose an app* (`OpenWith.exe`), named *Select an
    app* in the user's language, no app
    opens the format yet, and the row says *No app opens it yet*.
  - Tried on Windows 11 (2026-10-21) with exactly these keys: a
    double-click did not go to Meno, and Meno's own page in Default apps
    listed its formats with their defaults. But for each format claimed,
    Windows asked which app to use the next time such a file was opened,
    offering Meno beside the app that opened it. So a format is claimed
    only when the user asks for it, and the page says what Windows does
    next.
  - *Stop offering Meno* takes that format's value out; with the last,
    the rest goes too: each format's ProgID (and `Meno.File`, the one
    ProgID earlier versions wrote for all of them), the Capabilities, the value in
    `RegisteredApplications` (never the key), and `Software\Meno` where
    nothing is left in it. The uninstaller does the same with whatever is
    left (`--unregister-defaults`, `windows/hooks.nsh`). On the last
    format, where Meno is the default, the row says that stopping takes
    Meno out of Default apps, so Windows asks which app to use the next
    time such a file is opened: the choice it kept names the ProgID taken
    out.
- **Opened as Open opens a file** (`src-tauri/src/opened.rs`,
  `lib/openedFiles.ts`): each file is kept by the app until the page
  takes it, so that one opened as Meno starts - before the page is there -
  is not lost; then it is opened as Open opens it - a workspace file in a
  tab of its own (in place of a blank one in front), anything else added
  to the workspace in front - with the same words where it cannot be
  read. On macOS the system tells the running Meno (`RunEvent::Opened`) at
  its start or at any time after. On Windows a file comes as an argument:
  to the Meno it starts; or, where Meno is running already, to that one -
  the second Meno passes it on and goes again at once
  (`tauri-plugin-single-instance`), and the first comes to the front. A
  Meno Office starts to serve a structure (`-Embedding`, `ole.rs`) is not
  one of these: it stays, as it must.
- **Not yet:** the Windows MSI, which Meno does not ship, associates
  nothing.

### Response

The maintainer's condition: Meno's own readers go behind the contract, in
a web worker, only if the response does not suffer - and all of them the
same way, never some in the worker and some on the page.

**Measured on 2026-10-06**, in the built app on a Mac (WKWebView) and on
Windows (WebView2). The branch `agent/reader-bench` holds the measurement
and is not to be merged. Four cases were each run five times after a
first run:
- a small molfile, as from a paste;
- an SDF of 1000 records, laid out as a drawing;
- an XYZ file of 2000 frames;
- a cube's grid of 80³ points.

The figures are medians. Each cell gives the time until the result is in
hand / the longest the page went without a frame. A frame is about 17 ms
on the Mac and 10 ms on the Windows machine.

| Case | On the page | Worker, objects back | Worker, JSON back | Worker, coordinates in a buffer |
| --- | --- | --- | --- | --- |
| small MOL (Mac / Win) | 0 / -, 0.2 / - | 1-2 / -, 0.4 / - | 2 / -, 0.2 / - | |
| SDF, 1000 (Mac) | 37 / 37 | 61 / 18 | 52 / 18 | |
| SDF, 1000 (Win) | 20 / 10-20 | 43 / 10 | 32 / 10 | |
| XYZ, 2000 (Mac) | 41 / 41 | 124 / 24 | 78 / 28 | 48 / 17 |
| XYZ, 2000 (Win) | 38 / 30 | 129 / 50 | 76 / 10 | 38 / 10 |
| cube, 80³ (Mac) | 47 / 48 | 45-51 / 17 | 45 / 17 | |
| cube, 80³ (Win) | 47 / 40 | 50 / 10 | 51 / 10 | |

- **Read on the page,** a large file holds the page 20 to 48 ms.
- **Sent back as objects,** the worker is worst. The page rebuilds every
  object it is sent, and on Windows that held the page 50 ms for the XYZ
  file.
- **With the coordinates handed over in a buffer,** the worker takes as
  long as the page and holds nothing up. A small file costs at most 2 ms
  more.

**Decided by the maintainer, 2026-10-06:** all of Meno's readers run in a
web worker.
- What they give is handed back compactly: coordinates and other runs of
  numbers in buffers, handed over rather than copied, and the rest as
  small plain data.
- The content is the record's, as decided; only how Meno carries it
  inside itself differs.
- Plugins' answers stay JSON lines.

### Every point resolved

| # | Point | Resolved by | Step |
| --- | --- | --- | --- |
| 1 | "Reader" means two things | XYZ's comment-line energies become part of Meno's XYZ reader; `lib/calc/readers.ts` goes; "reader" means only a reader | 3 |
| 2 | Five places decide what a file is | one table of kinds, one decision by content, strongest evidence first, used by Open, drop and pasted text | 2 |
| 3 | Built-in readers listed twice | one list of Meno's readers and writers; the worker reads it | 3 |
| 4 | Readers found by name | known by id | 3 |
| 5 | Cube beside the plugins | Meno's parts show only in the tab for files, as "Meno"; the Plugins tab lists plugins only | 3 |
| 6 | Geometries through XYZ text | molecules in 3D made directly, bonds found by the function XYZ uses | 3 |
| 7 | Every reader reads; opening waits | one reader assigned per kind, others only where added; the first answer shows at once | 3 |
| 8 | Failures only in the console | said on the molecule, by the reader's name | 3 |
| 9 | `office.meno` | the record handed over as the record | 2 |
| 10 | Text only, no path | Open through Tauri's dialog: a path, bytes; Save back to an opened `.meno`; outputs found again by path and SHA-256 | 2, 5 |
| 11 | No Save when closing | Save offered beside Keep and Discard | 5 |
| 12 | SMILES copied two ways | one way, through Meno's clipboard | 5 |
| 13 | SMILES parsed two ways | at first, what the chemist gives was read by the plugin chosen for SMILES (PLUGINS.md) and the dictionary's by Meno's own parser; since Meno's own reader reads OpenSMILES whole, it reads every SMILES unless a plugin was chosen for it, which then reads and draws it alone (item 13 above) | 6 |
| 14 | Clipboard gaps | pasted text asks the one decision, so XYZ is read. EMF and DIB stay written only, and are said to be: they are for programs that take only a metafile or a bitmap, and Meno reads neither back (`clipboard.rs` reads none on purpose); the record comes back through GVML, PNG or Meno's own flavour | 2 |
| 15 | RXN not dragged in on Windows | `drop.rs` takes the RXN flavour | 2 |
| 16 | PDB, KET offered then refused | Open offers only kinds something reads; PDB comes with its reader | 2, 7 |
| 17 | Code no path reaches | removed | 2 |
| 18 | Write scope unsaid | said in ARCHITECTURE.md (*What the backend accepts*) and beside the capability | 5 |
| 19 | ARCHITECTURE.md out of date | its format table drawn from the table of kinds; the stale lines rewritten | 8 |

### Also decided

1. **The tab for files is named "Files"**, and every kind Meno reads -
   its own, and those of the plugins added - has a row in it, so who
   reads what can always be seen.
2. **The defaults when a plugin is added:** Meno keeps its kinds, and a
   kind nothing read goes to the new plugin.
3. **"Also read with…" for one file** - from the molecule's menu, without
   changing the kind's row - comes later, if it is wanted.

## In order

Each step is a pull request from main.

1. **These documents** (#149).
2. **Kinds and Open** (built in #150):
   - the table of kinds and the one decision;
   - Open through Tauri's dialog;
   - the record from Office as the record;
   - pasted text through the decision;
   - RXN dragged in on Windows;
   - Open offering only what is read;
   - the dead branch removed;
   - tests for each misread case.
3. **Readers by the table** (built with this step's pull request):
   - kinds registered: Meno's own, and each added plugin's from its
     manifest while it is added; marks as data, tried on Meno's samples;
     `probe`; a file no plugin added reads naming the plugin that would
     (from what each plugin Meno knows of says it reads: PLUGINS.md);
   - each plugin a folder of its own, found by Meno and named by none of
     its code;
   - ids, and the kind sent with each request;
   - one list of Meno's parts;
   - the Files and Plugins tabs;
   - one reader per kind and the others added, the first answer shown at
     once;
   - failures said;
   - `readers.ts` into the XYZ reader, and geometries made directly.
4. **Meno's readers in the worker** (built in #156): all of them behind the contract,
   in a web worker, giving back coordinates in buffers (*Response*).
5. **Save and Export** (in part in #151 - Save writing `.meno`, Save when closing, one SMILES copy, the write scope - and #155 - Save back to the file it came from, Export with the writer's options; the rest to come):
   - Save writing `.meno` only, back to the file it came from;
   - Save offered when closing;
   - Export with the writer's options;
   - Meno's writers behind the contract;
   - outputs found again by path;
   - one SMILES copy;
   - the write scope said.
6. **RDKit as a plugin** (PLUGINS.md; built with this step's pull
   request), with SMILES read through it: the SMILES the chemist gave were
   read by the plugin that fills the role; the dictionary's stayed with
   Meno's own parser. Since, Meno's own reader reads every SMILES (item 13
   of *What is unclear today*).
7. **New kinds:** reading PDB, and a first calculation's input. Which
   program, and whether Meno or a plugin reads PDB, are decided then:
   Meno reads and writes PDB itself (built with this step's first pull
   request, *As step 7 was built*), and Gaussian's input comes first,
   written by a plugin, with the writer contract (built with its second,
   *As step 7's writer was built*).
8. **ARCHITECTURE.md** drawn from the table of kinds (built with this
   step's pull request): its table of kinds of file lists every kind
   Meno has, writes, and the plugins it carries bring and write, by id,
   and a test (`src/lib/io/architecture.test.ts`) fails where the two part.

As step 7 was built - decided with the maintainer on 2026-10-06:

- **Meno reads PDB itself**, not a plugin: it is a file of structures and
  where their atoms are, as MOL and XYZ files are, and it opens with
  nothing added. Gaussian's input is the first calculation's input; a
  plugin writes it, since Meno knows no program.
- **Written from the specifications only** - the wwPDB's "Atomic
  Coordinate Entry Format Version 3.3" for PDB, gaussian.com's input
  reference for Gaussian - never from another program's code or from
  memory. The code says which part of the specification each rule comes
  from.
- **What is read, for now** (`lib/chem/pdb.ts`, `lib/io/structures3d.ts`):
  - every ATOM and HETATM record, all its fields kept - name, residue,
    chain, occupancy and the rest - though Meno shows only the atoms;
  - an atom's element from its element columns, or - where they are
    blank - from how its name is aligned, as the format says; D and T,
    deuterium and tritium, are hydrogen of mass 2 and 3, the mass number
    kept with the atom, as Meno's table holds elements, not isotopes
    (since 2026-10-13: before, such atoms were left out unsaid);
  - an ATOM or HETATM record that does not read is never passed over
    unsaid (since 2026-10-13: before, such atoms were left out without a
    word):
    - its coordinates no numbers: the file is damaged, and is not
      opened, the chemist told how many such records there are and the
      first by its line;
    - its element none Meno knows (columns 77-78, or its name where they
      are blank), in a residue named as water is - HOH, DOD, SOL, WAT,
      TIP3, TIP4, TIP5 (`namedWater`, lib/chem/biopolymer) - such a water
      model's massless site (MW, LP, EP, OM): no atom, and left out;
    - its element none Meno knows, anywhere else - a wwPDB entry's
      unknown atom (element X, residue UNX), an old file's name with
      its element columns blank: the atom is left out and the molecule
      says how many, *1 atom left out* (`atomsLeftOut`;
      docs/WORKSPACE.md, *Said over it*);
  - MODELs as one molecule's frames, where each holds the same atoms: as
    many, each of the same element and name, in a residue of the same name,
    chain, number and insertion code. Else each model a molecule of its own,
    under its own names. What the file says of the atoms in each model - an
    alternate location, an occupancy, a temperature factor - is kept of each
    frame, where any model says otherwise than the first (`FrameRecords`
    `models`, `lib/chem/entryRecords.ts`);
  - a residue as the atoms listed one after another with the same chain,
    sequence number, insertion code and residue name: the format lists a
    residue's atoms together, its residues in order (ATOM, *Details*).
    Not every atom in the file of that number: a file of more residues than
    its columns number may number them over again. A HELIX or SHEET record's
    residue is the first so numbered;
  - a residue's name of four letters, which simulation programs' files have
    (POPC, TIP3), and a chain's of two, which programs for models of many
    chains write (BA): the format gives a name three columns (18-20) and a
    chain one (22), and leaves column 21 between them blank. Files with
    either fill it, and the file as a whole says whose the letter there is
    (`lib/chem/pdbColumn21.ts`):
    - the chain's, where every residue of a stretch of it - up to a TER
      record, or to where its numbers begin again - has the same letter:
      DC, DG, DA of chain BA. A ligand or a water apart from the stretch,
      with the same two letters, is of that chain too;
    - the name's, where a residue has it among others of its chain without
      it, or with another: HISD and LYSH in chain A, or a file with its
      names set to the right in four columns. The name's where the chain's
      own column is blank, ALAD with no chain: such a chain has no second
      letter. And the name's in a file with no chain of two letters;
    - neither's, where the file has both and nothing tells: the name's three
      columns and the chain's one are read, as they were before either was.
    What it says holds in every record that names a residue. A record that
    has a chain's last letter alone, as the atoms had it before they were
    given two, is taken for the one chain that ends with it. A ligand in a
    chain of two letters, in a file where no protein or nucleic acid has
    one, is not told from a name of four. Nor are several residues of one
    name, which may be as many molecules of one kind (METH, a methane): a
    chain BA of nothing but alanine, alone in its file, is read as ALAB of
    chain A. One such molecule by itself in a chain A is read as a residue:
    METH as MET of chain HA. A standard residue's name with a
    letter more is still that residue (`standardName`), where its atoms say
    so;
  - numbers past what figures say in their columns, 9,999 of residues and
    99,999 of atoms (`lib/chem/pdbNumbers.ts`), in both ways large files go
    on: with a letter first, in base 36, A000 the residue after 9999; or in
    base 16, 2710 the residue after 9999 - which is that, and not the
    residue 2,710, where it follows the numbers before it. A residue with
    asterisks or nothing for a number is counted on from the one before it:
    another where the name or the chain is another's or, of asterisks,
    where its atoms' names begin again. No residue is given the number 0
    for want of one;
  - where a residue is given in more than one place, one of them
    (`lib/chem/onePlace.ts`): the first alternate location that has every
    atom of it. Where none has, the first - and with it the atoms another
    place alone gives, where they are on an atom that has one place, or on
    each other: an amine's hydrogens on its nitrogen. Not those on an atom
    that is shown elsewhere, off which they would stand, nor a proton that
    has only moved, from one of a histidine's nitrogens to the other or
    between an acid's oxygens: with both, the residue would be neither of
    its forms. How many are not shown is kept (`EntryRecords` `elsewhere`)
    and said as the entry is written. Until 2026-12-24 it was the first
    location whatever it lacked;
  - bonds from CONECT records; and, for pairs CONECT does not speak for
    both atoms of, by the residues' kinds (*A PDB entry's bonds*, below) and
    from distances (*Bonds by distance*, above). A serial number two atoms
    carry names neither, and a CONECT
    record that names one is not taken: a file of more than 99,999 atoms - a
    molecular dynamics frame in its water - may number them over again, or
    with stars. Nor is one whose number may be either of two atoms', in a
    file that goes on in base 16. Those atoms' bonds are found as if no
    CONECT record named them;
  - REMARK 465's residues not located and SEQRES's sequences, for whether a
    chain's first and last residue with atoms are its ends
    (docs/WORKSPACE.md, *A protein's hydrogens*): marked on the residue
    (`BioResidue` `unseen` where the chain goes on, `tip` where it does
    not, neither where the entry does not say), and not kept otherwise;
  - which waters a LINK record names, one bonded to a symmetry copy's atom
    with them: marked on the water (`BioResidue` `linked`), which then stays
    where the entry's waters are taken off (docs/WORKSPACE.md, *A protein's
    waters*), and on the entry that they were looked at (`Biopolymer`
    `linksRead`), which one saved before does not say;
  - HEADER's ID code and TITLE;
  - HELIX and SHEET records (Secondary Structure Section, since
    2026-10-10), every field kept, and with them each atom's name and
    residue on the molecule in 3D: its chains drawn as ribbons
    (docs/WORKSPACE.md, *Ribbons*);
  - SSBOND, LINK and CRYST1 records, every field, those to a symmetry
    copy's atom with them. With the title, the sequences, the helices and
    the strands they are kept on the molecule as the file gives them
    (`EntryRecords`, `lib/chem/entryRecords.ts`), with each atom's
    alternate location, occupancy and temperature factor, where a TER
    record ends a chain, and which residues ATOM records give though they
    are no standard ones: nothing is drawn from them, and they are there
    to be written again (*What is written*, below). They are saved with the
    workspace and copied with the molecule, and go with the atoms left
    where some are taken off. A workspace saved before they were kept has
    none: its entries are written without them, and the card says so (*What
    the card says*, below).
  - of the SEQADV records, those that say a residue is an expression
    tag's, kept with that residue: such residues take no part in laying
    one entry's chain on another's (docs/WORKSPACE.md, *Superposition*).
    The other SEQADV records are counted as not read.
  mmCIF later. A big structure is read quickly: a 58,870-atom
  entry in about 0.2 s, its bonds found cube by cube
  (`bondsByDistance`).
- **What is read can grow.** Each record read has a handler of its own;
  every other record is counted by name. Reading one more - CISPEP, say -
  is a handler more, and what the atoms already keep is there for it.
- **A PDB entry's bonds** (`lib/chem/residueBonds.ts`). The file gives no
  bond of a standard residue: they are the residue's by its name. Meno has
  a table of its own of the residues chains are made of - the twenty amino
  acids, selenomethionine, the nucleotides of DNA and RNA and four caps
  (`lib/chem/chainResidues.ts`) - and takes their bonds from it, by their
  atoms' names, for every pair CONECT does not speak for. A name by itself
  says little - a program may call any molecule A, or ALA - so a residue is
  the table's only where its atoms say so too (`isKind`): at least half of
  them bear the names the table has, each once, its alpha carbon or C4'
  among them; and of the pairs the table bonds none stands over 3.0 Å
  apart, and at least half as near as bonds are long (2.1 Å, `LONGEST`).
  An imidazole called A, its atoms numbered N1 to C5, all of them adenine's
  names, is an imidazole. Of a residue that is:
  - a residue's own, where its two atoms stand up to 3.0 Å apart
    (`OWN_REACH`), twice a single bond between carbons. An old entry has
    bonds far longer than distances find, and by distances alone such a
    side chain would be drawn beside its chain, bonded to nothing; the two
    atoms' names say that they are bonded, and mean no other atom;
  - its link to the next one in its chain, up to 2.5 Å (`LINK_REACH`), as
    far as two atoms with one between them stand: here the chain's order
    says it, and further apart there is a gap;
  - between two atoms the table knows, of those near enough to be bonded:
    a disulfide; a chain's link where the entry's order does not follow it -
    a ring of residues closed; an amide, ester or thioester of a side chain,
    on a carbonyl that lacks the atom it lost; and any that a LINK record
    names, both atoms in the entry itself and not one in a symmetry copy.
    No other: two residues are only too near each other, and so are two
    atoms of one that its kind does not bond;
  - a residue's hydrogen, to one atom of its residue, whether it is listed
    with it or after all the entry's other atoms in its residue's name
    (`ownResidues`, `lib/chem/biopolymer.ts`): of those near it the one its
    name says it is on, or else the nearest; one of such a list that is not
    found to be a residue's - the file names them otherwise - to the
    nearest atom there is, a water's too;
  - water, to nothing but a metal and its own hydrogens; and two atoms of
    different alternate locations, never there at once, not to each other,
    but for a chain's link or a LINK record's;
  - for all the table does not know - a ligand, a sugar, a metal, a modified
    residue, a residue whose atoms do not bear out its name - by distance,
    as an XYZ file's.
  They are found as the file is opened. A workspace saved before keeps the
  bonds it was saved with.
- **What is written** (Export, molecules in 3D only;
  `lib/chem/pdbWriter.ts`), each record in its columns and the records in
  their order, as the format has them:
  - **An entry's atoms as the entry has them.** Each by its own record
    (ATOM or HETATM), name, alternate location, residue, chain, number and
    insertion code, occupancy and temperature factor; each chain ended by a
    TER record where the file ends it - or, where it does not, or that
    residue is gone, after the chain's last residue. A ligand's file with no
    chain keeps its residue's names too (`fileResidues`), and so do what is
    left of an entry when atoms are taken off and a part of one copied: a
    chain, or a ligand or a residue by itself.
  - **Hydrogens given to it, in their residues**, after the residue's own
    atoms and before its chain's end. A chain's and a water's have the
    dictionary's names (`hydrogenNames`, `lib/chem/chainResidues.ts`), a
    ligand's from the CCD the names it has there, and any other the
    first of H, H1, H2 and so on not in use in the residue. The residue's
    name stays the entry's: a histidine is HIS however it is protonated, and
    its hydrogens say how. A hydrogen has the occupancy and the alternate
    location of the atom it is on, and 0.00 for its temperature factor, for
    none is known.
  - **Occupancies and temperature factors as the file gave them**, to two
    decimals; one too large for the six columns so, with one decimal or none
    (1234.5, -100.5).
  - **No name twice in one residue.** An atom with no name, one too long for
    the four columns, or one another atom of its residue has already, gets the
    first free one: its element's symbol and a number.
  - **The entry's records, where they are true of what is written**
    (`headOf`): TITLE, of an entry by itself; SEQRES, of each chain with
    atoms there; HELIX and SHEET, where the residues they begin and end with
    are there - a sheet that has lost a strand is written as the sheets left
    on either side of it; SSBOND, where both sulfurs are there and bonded;
    LINK, where both atoms are there, by the alternate location it names;
    and CRYST1, with the SSBOND and LINK records to a symmetry copy, only of
    one molecule written where its file has it. A bond's length is the
    file's where its atoms have not moved, and else as it stands.
  - **Left out:** HEADER, REMARK and the rest of the title section, which
    tell of an entry of the archive and how it was made, and not of a file
    changed since; MODRES, HET, HETNAM and FORMUL, which the dictionary says
    of each name; CISPEP and SITE, which Meno does not read; ORIGX, SCALE and
    MTRIX, which turn the atoms into other frames or into copies not there;
    ANISOU, which is not kept; and MASTER, a count of records for the
    archive's own check. Two things are lost with them: where a chain's
    sequence does not say by itself that the chain goes on beyond the atoms
    there are, a file written no longer does (REMARK 465); nor does it say
    which residues are an expression tag's (SEQADV).
  - **CONECT**, each bond from both its atoms, as the format asks: every bond
    of a HETATM residue but water's own; disulfides; and any other bond the
    residues' names do not say (*A PDB entry's bonds*, above). A bond the
    names do say is given too where both its atoms are in others of these
    records, since a reader may take an atom's records for all of its bonds.
  - **A molecule of one's own** is a residue named UNL - the dictionary's
    unknown ligand - of HETATM records, all its bonds in CONECT records: in
    chain A, or beside an entry in a letter no chain of the entry has.
  - **Two entries with a chain of one letter**, whatever its residues'
    numbers: the second's is written with the next letter that no chain has,
    in every record that names it (`chainLetters`). Two chains of one letter
    would be one chain to whoever reads the file.
  - **A chain of two letters** over its own column and the blank one before
    it, in every record that names it, where no residue's name of the file
    has four letters and the file will say that the letter is the chain's,
    as it does when read. Else with one: its second, or, where another chain
    has that, the next that no chain has.
  - **A name of four letters** over its three columns and the blank one after
    them, as it is read; and **numbers past the columns' figures** with a
    letter first, residues from A000 and atoms, their chains' ends numbered
    among them, from A0000.
  - **Frames.** A MODEL for each frame where the writer's options ask, each
    with its own places, alternate locations, occupancies and factors; the
    frame shown alone, with its own. One set of CONECT records serves every
    model, the first frame's bonds. END.
  - **What the card says** before the file is written (`pdbSaid`,
    `lib/chem/pdbSaid.ts`), a sentence for each, where there is anything to
    say: how many atoms lose a mass number or a charge; that the file holds no
    bond orders, with how many bonds other than single ones lose theirs (its
    CONECT records say which atoms are bonded and no more; those within a
    chain's own residues are not counted, whose names give them); that occupancies and
    B factors are not known, where a workspace saved by an earlier Meno has
    none, or the file opened leaves them out, and that 1.00 and 0.00 are
    written for them; that atoms given in more than one place are written in
    the one shown, and how many are not shown and not written; which chain is
    written with another letter, and which with two; which residues' names
    have four letters, and that numbers go on with a letter; that the
    hydrogens added to a ligand have names of Meno's own and not the
    dictionary's; and that no B factor is known of the hydrogens added.
  - **Refused, saying why, and never cut short:** more than 9,999 models;
    more chains than the 62 letters and digits; a residue's name of more than
    four letters, a chain's of more than two, or a number past what a letter
    first can say; a coordinate, or a temperature factor, that does not fit,
    naming the atom.
  A coordinate that rounds to nothing in its three decimals is written
  0.000, never -0.000, as a MOL file's never has -0.0000. One molecule is
  written where its file had it; several, one system, as they stand on the
  page - each turned and placed as it is seen, its ångströms kept - as a
  plugin's writer is given them (utils/written `writtenAtoms`; *Which
  molecule*, below), not each where its file had it, on top of one another.
  Superposed structures are written on each other, in every model
  (docs/WORKSPACE.md, *Superposition*).

As step 7's writer was built - decided with the maintainer on
2026-10-06:

- **Gaussian's input is the first calculation's input**, written by a
  plugin of its own, `gaussian-input` (since the workflows' step 6,
  `gaussian`, whose steps run Gaussian as well): Meno knows no program. Its worker
  needs Python alone, no package; its environment is made by uv as any
  plugin's is, and where Meno has fetched Python before, adding it
  downloads nothing.
- **Written from Gaussian's own reference only** (gaussian.com: "About
  Gaussian 16 Input", "Link 0 Commands", "Molecule Specifications", the
  keywords' pages): Link 0 commands (%Chk named after the input, and
  %NProcShared and %Mem where given), the route section, the title
  without the characters the reference says to avoid, the charge and spin
  multiplicity, and each atom's element - an isotope as `(Iso=n)` - and
  Cartesian coordinates, each section ended as the reference says. A
  charge and multiplicity the molecule's electrons cannot have are
  refused before Gaussian would stop on them.
- **Its options' defaults**, the maintainer's: B3LYP/6-31G(d) with
  EmpiricalDispersion=GD3BJ, Opt Freq. The last chosen are remembered,
  but for the charge, the spin multiplicity and the title, which start
  from the molecule written each time (lib/options `Known`): its atoms'
  charges summed; one more than its unpaired electrons - its radicals',
  and one more where its electrons are odd without them; its name.
- **Offered only where the page holds molecules in 3D**: a drawing is
  made 3D first, by *3D structures*, so that the conformer written is the
  one seen.
- **Which molecule:** those selected - several are one system, written as
  they stand on the page, each turned and placed as it is seen, its
  ångströms kept. Export is for the selection (2026-10-10), so there is
  nothing else to ask.
  - **After a change of the drawing style** they are written in the same
    ångströms as before, those between separate molecules too: their places
    in the page's units stay (docs/WORKSPACE.md, *Drawing style*).
- **The contract** (`lib/io/writers`): a writer, Meno's or a plugin's, is
  one `Writer` - the kind it writes, its name, its files' extensions,
  what it takes, its options in the general form, who writes it. A
  plugin's manifest declares its `writes` as data, checked as its kinds
  are (`acceptOptions`): an option is drawn by Meno, never run. The
  plugin's worker is asked `write {kind, name, molecules, options}` and
  gives back `{text}`; molecules cross as Meno's plain data
  (`WrittenMolecule`: each atom's element, place in ångströms, charge,
  isotope and radical; bonds by index with their orders; a name).
  Meno's own writers run on the page - an SVG picture of molecules in 3D
  needs the page's WebGL - and are given the page, as before.
- **Settings:** *Plugins* says what a plugin writes; *Files* lists the
  kinds the plugins added write, by who writes each.

As step 3 was built:

- **Each plugin is a folder of its own**, `meno-plugins/plugins/<id>/`:
  its manifest, its worker and its lock (uv's `requirements.lock`, or
  pixi's `pixi.toml` and `pixi.lock`). Meno finds the folders it carries
  and reads each manifest as data, by the same check a fetched one would
  meet; no code of Meno's names a plugin. Plugins fetched over the
  internet later will be folders of the same kind. The backend allows a
  lock and a worker in such a folder only (`src-tauri/src/lib.rs`).
- **Meno knows no program.** Each plugin's manifest brings the kinds it
  reads: a program's own plugin its program's outputs (the ORCA
  interface ORCA's; the Gaussian interface Gaussian's and its formatted
  checkpoint; the xTB plugin xtb's and its frequencies in Gaussian's
  form); cclib's every program cclib reads and has outputs of to
  test with - ADF, CFOUR, Dalton, GAMESS (Firefly too), GAMESS-UK,
  Gaussian and its formatted checkpoint, Jaguar, Molcas, Molpro, MOPAC,
  NWChem, ORCA, Psi4, Q-Chem, Turbomole, xTB - each told by its banner as
  cclib tells it; PySCF's the Molden file. With no plugin added, *Files*
  lists Meno's own kinds only.
  - Psi3 is left out.
  - `probe` is in place, and tested with made-up plugins.
- **An ORCA output is read by the ORCA plugin** (2026-10-31; PLUGINS.md,
  *Several plugins, one role*): its manifest declares ORCA's output as its
  own program's (`writtenBy`), and its `reader.py`, beside its worker,
  reads it - a job's output, which its `collect` hands Meno to read, and a
  file opened by hand alike. Written from the ORCA 6.1 manual and the
  program's printed forms (`meno-plugins/tests/test_reader_orca.py`), it gives:
  - **each geometry** ORCA wrote (*CARTESIAN COORDINATES (ANGSTROEM)*),
    point charges (`Q`) and ghost atoms (no nuclear charge or mass in the
    block in atomic units after it) left out; where a run of one geometry
    wrote none, the input's one `* xyz` block, where that is surely the
    geometry it worked at;
  - **each geometry's energy as ORCA states it**, its *FINAL SINGLE POINT
    ENERGY* - every term the method adds (dispersion, gCP, a composite
    method's others, a correlated method's correlation) - one to each
    geometry and in order, the same stated again unchanged counted once.
    Where they are not one to each geometry - a compound job, a nudged
    elastic band, a geometry with none, one stated where no geometry of its
    own stands - no energy is given, and that is said ("Energies not read:
    ..."), the geometries and the free energies kept. Each read says what
    its energies are: "ORCA final single-point energy (includes dispersion
    and gCP where the method has them)";
  - **the level**, each as the input names it: the functional or composite
    method ORCA says it recognised (its "omega" for the input's "w"), else
    one the input names that the ORCA 6.1 manual lists (3.3, Tables 3.1,
    3.2, 3.4, 3.6, 3.8 and 3.9) where ORCA ran DFT (it says it recognised
    none for a functional with no dispersion correction, "! B3LYP
    def2-SVP"), a correlated method the input names (the MP2 and MDCI keywords, the
    manual's Tables 3.34 and 3.43), Hartree-Fock, or a tight-binding method
    by the xtb program's name; the orbital basis it says it used where the
    input names it, none for a composite or tight-binding method; and the
    **solvation** the input asks for - its simple keyword or its `%cpcm`
    block, "CPCM(water)", "SMD(chloroform)" - or "none" where its input,
    echoed whole, asks for none;
  - the charge and multiplicity, **each atom's mass** as ORCA used it, how
    the run went and why it stopped where it did, which geometry an
    optimisation converged on (the one ORCA worked out once more at the
    stationary point), and its results: the thermochemistry with its point
    group, symmetry number, treatment of low vibrations and its correction
    to G (*G-E(el)*); the dipole as printed, with its components and the
    point it was taken about; each charge scheme it printed (Mulliken,
    Löwdin, Hirshfeld, MBIS, CHELPG) and spin populations; the vibrations
    with their IR intensities, Raman activities and motions; the orbitals,
    all it printed; each geometry's RMS gradient; and a file's jobs
    (`$new_job`) each an output of its own.
  - A value ORCA did not print is not given: none is worked out in its
    place - but the entropy, its printed *T S* term over the temperature
    it printed, in cal/(mol K). A path's own points - a band's images and the point it refined,
    a reaction path's - are in files of their own, which a job's `collect`
    reads with the same module; an output opened by hand says they are not
    in it.
- **The one exception is closed** (the maintainer, 2026-10-15): the
  energies on an XYZ file's comment lines are read by Meno's own pattern
  and by the patterns of the plugins added. Each plugin whose program writes XYZ files
  declares, in its manifest, how that program carries a frame's energy on a
  comment line (`xyzEnergies`: a pattern with one capture group, and the
  unit of its number, taken from the program's documentation); xtb's,
  CREST's and ORCA's plugins declare theirs. Meno's own form, `E = <n> Eh`
  (*XYZ written*), is read with no plugin added. Meno reads an XYZ file's
  geometry always; a frame's energy, of a file of one frame or more,
  where Meno's own pattern or an added plugin's finds one on its line -
  each frame keeping its own, a frame whose line gives none having none -
  and where two patterns find different numbers on a line, none for that
  frame. With
  no such pattern matching, an XYZ file gives its geometry alone. A place
  is read only where it is a number (2026-10-13): "1.19D-01" is not taken
  for 1.19, nor "nan" for a place, and the file is refused, saying which
  line. A frame the file ends in the middle of - a trajectory still being
  written, or cut short - is left out, with its comment line's energy; a
  trajectory of 10,000 frames reads in about a tenth of a second.
- **The cube reader became Meno's own reading.** It is the reader `meno`,
  under the same contract.
- **A reader's late findings join every molecule read from the output,**
  by its SHA-256 - opened, dropped or pasted, in any tab. They join
  through the document's `amend`, which writes them into the history too,
  so undo does not take them back.

As step 4 was built:

- **Every file Meno reads itself is read in its worker**, under the
  contract: MOL, SD, RXN and XYZ files (`lib/io/structures.ts`) beside the
  cube, in the one list (`lib/calc/menoReads.ts`).
  - The worker has no plugins: they are registered on the page alone. How
    the programs of the plugins added write XYZ files (`xyzEnergies`,
    `xyzSteps`) goes along with each file to read (`xyzWays`,
    `lib/io/kinds.ts`).
  - What a structure's file holds comes back as `structures` in the
    reader's answer: the drawing, laid out, a reaction's arrow and "+"
    signs, and the molecules in 3D with their frames and energies.
  - The page checks it (`checkedStructures`), as it would a plugin's.
    A molecule's `energies`, where given, are one for each frame, some
    frame having one; a frame given none is `NaN`, or `null` in an
    answer sent as JSON, and is taken as a frame with no energy.
  - A structure's file goes to its reader through `whoReads`, as a
    calculation's output does: Meno's own, unless a plugin added is chosen
    for its kind. None is, yet.
- **The workspace and the record stay with Meno's core**, read on the
  page: they are Meno's own formats, no reader's (*The line*).
- **Answers come back compactly** (`lib/calc/packed.ts`). A list of
  numbers - a frame - goes as one buffer. A list of points - atoms, "+"
  signs - goes as its coordinates in one buffer and the rest of each as
  it is. Buffers are handed over, not copied. Short lists go as they are.
- **Everything that read a molfile on the page now asks the worker**: a
  SMILES the plugin that reads SMILES draws, where Meno's engine cannot
  lay it out (its molfile), and a molecule in 3D drawn as a formula, as
  well as Open, a drop and a paste.
- **The worker knows the label typefaces' ASCII tables only**, not the
  fonts the page reads. An RXN file's reaction laid out round a label of
  other letters is spaced by a capital's box for them, a full-width one's
  an em wide. Nothing else it reads depends on letters.

