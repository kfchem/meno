# Plugins

What Meno does through plugins and what it does itself, how the chemist
chooses which plugin does what, and when plugins run. This is a plan,
written on 2026-10-06 with the maintainer, and its decisions are made; the
manifest, the guide and the catalogue were tidied and added on 2026-10-10
(*The manifest* and after). How files come in and go out under it is in
[`FILE-IO.md`](./FILE-IO.md).

## The maintainer's direction (2026-10-06)

- **Plugins are not only about files.** They will add features too:
  running calculations, connecting to structure search, and more. Meno
  itself is not a plugin; it comes with its own parts.
- **The chemist chooses the program.** Which program reads a kind of file
  - a calculation's output by its program's own plugin, or cclib's reading
  beside it - and which parses SMILES, assigns
  R/S, or searches conformers.
- **RDKit is a plugin of its own**, independent like the others.
- **Nothing is kept running ahead of need.** Every plugin starts when it
  is first needed and stays for the session, as RDKit does now. More
  plugins kept running would only take more memory. (Since 2026-10-13, a
  worker unused for 15 minutes is stopped: *When plugins run*.)
- **A fingerprint might lead into a workflow**, and so might other such
  results.
- **Plugins are completely independent, and Meno builds only a general
  place to take them in** (the maintainer, 2026-10-06, not for the first
  time). Plugins will be distributed and fetched over the internet.
  Meno names no plugin and knows no program: what a plugin is, does and
  reads is the plugin's own data, in its folder.

## Words

- **Role** - a job Meno defines, with what it is given and what it gives,
  in Meno's forms. Examples: read a kind of file, write one, parse
  SMILES, assign R/S, make conformers, make a fingerprint.
- **Plugin** - an independent package that fills roles: a folder of its
  own (*A plugin's folder*). It has an environment of its own, made from a
  lock with the network's consent, a worker, and a manifest: data saying
  which roles it fills and which kinds of file it brings, reads and
  writes, read when it is added (FILE-IO.md). It shares no code with
  another plugin, and knows of none (the maintainer, 2026-10-06).
  Examples: RDKit, cclib, PySCF. A plugin may also run nothing and bring
  texts it colours alone. A plugin brings no guide and suggests no other
  plugin (*A plugin to suggest for a file*).
- **Meno's own parts** - what comes with Meno and fills roles too: its
  readers and writers of MOL, SDF, RXN, XYZ and cube, its SVG, its 2D
  layout. Meno's own parts are not plugins and are not listed as plugins.
- **Assignment** - which plugin, or Meno, fills a role. It is the
  chemist's choice, made in Settings, with a default Meno ships.
- **Core role** - a role Meno's everyday drawing rests on: a structure in
  3D, say. What a drawing says is no role: its hydrogens, valence, aromatic
  rings and electrons (EDITOR-2D.md; WORKFLOWS.md, *What Check structures
  counts*), its R/S, E/Z and Ra/Sa (CIP.md) are read by Meno itself. A role an
  earlier Meno had for them, `checks`, may still be named in a manifest and in
  a catalogue: it is passed over, and the plugin taken for the rest it does
  (`lib/plugins/roles` `isRoleOrWas`).

## Roles

| Group | Role | Filled today by |
| --- | --- | --- |
| Files | read a kind; write a kind | Meno (MOL, SDF, RXN, XYZ, cube; MOL, SDF, RXN, SVG); each program's own plugin, for its program's outputs; cclib, as a reading of its own; PySCF - see FILE-IO.md |
| Chemistry (core) | Structures from SMILES (Meno writes a structure's SMILES itself: *Copy as SMILES*, docs/FILE-IO.md) | Meno: every SMILES is read by its own reader and laid out by its engine (FILE-IO.md, item 13 of *What is unclear today*). Or the plugin chosen for it (*Several plugins, one role*, below): RDKit (its worker's `from_smiles`), whose drawing Meno's engine lays out |
| Chemistry (core) | stereoisomers: those a drawing left open, or with AND or OR groups, stands for, each with its configuration, SMILES and drawing | Meno (WORKFLOWS.md, *Stereoisomers is Meno's*). RDKit (`stereoisomers`; `stereo_elements`, which Meno no longer asks) where it is chosen in Settings: then it does it first and alone, each tried in 3D |
| Workflows | new structures from a generative model: the step *Generate* (WORKFLOWS.md) | REINVENT 4 (`run` with no entries; its prior trained on PubChem downloaded besides, `downloads`), sampling on the CPU with the seed set - a whole number from 1 (REINVENT 4 takes 0 as no seed given) - so that the same asking gives the same SMILES; each handed on as sampled, with its NLL and SMILES_state - every one it samples, those it marks a duplicate or could not read among them (its own filter left off, `unique_molecules = false`: which are the same and which are kept are Meno's *Remove duplicates* and *Filter*), nothing made of it, nothing refused. An option outside what it may be is refused in words, never run as another (2026-11-02) (*Generate*, below) |
| Chemistry | structures read from pictures (PDF.md, *Stage 5*, part B) | MolScribe, MolNexTR - each standing alone, the chemist choosing which (`read_picture`; a model's trained weights downloaded besides, `downloads`) |
| Molecules in 3D (core) | a structure in 3D, and its conformers | RDKit (`conformers`) |
| Molecules in 3D | which stereoisomer each molecule in 3D is (*Configurations*, below): Meno's own reading, or the plugin chosen for it | RDKit (`configurations`) |
| Molecules in 3D (core) | a formula drawn of a structure in 3D: Meno, or the plugin chosen for it (WORKSPACE.md, *A drawing of a molecule in 3D*). A file's bond orders, from its shape or from a SMILES, and its hydrogens, are Meno's own (WORKSPACE.md, *Hydrogens and bond orders*) | RDKit (`drawing_of`; `add_hydrogens` and `orders_from_smiles`, which Meno no longer asks) |
| Molecules in 3D | pictures and films of them, rendered (RENDER.md) | Blender (a job: Blender, Meno's own copy, fetched as the plugin is set up) |
| Drawing | 2D layout, Clean-up | Meno (its layout engine) |
| Conversations | talking with a model, in a conversation on the page (`language-model`, with the hosts it talks to: [CONVERSATIONS.md](CONVERSATIONS.md), *Talking through a plugin*) | a plugin in the catalogue, added in Settings, *Plugins* |
| Chemistry | a structure found by its name, in a database outside Meno (`names`, with the hosts it talks to, and what names it takes - `accepts`, *A name is looked up at every plugin that takes it*, below): Quick Add's field looks a name up only when that row is chosen, at every plugin that takes it, the person asked the first time for each (EDITOR-2D.md, *Quick Add*) | plugins in the catalogue, added in Settings, *Plugins* |
| Chemistry | a structure found by its name, in a dictionary on this computer (`names-here`, with what names it takes - `accepts`, as above): the same field asks it first, offline too and with no question, and the databases outside Meno only where it has no compound by the name (*A name is looked up at every plugin that takes it*, below). A plugin that fills it names no hosts and fills nothing else, so its worker is given no way out | none yet |
| Conversations | a program outside Meno, connecting to a conversation on the page (`outside-entrance`: [CONVERSATIONS.md](CONVERSATIONS.md), *Connections*): Meno's backend listens, only while a conversation waits with a code or holds a pair, and hands each call the program makes on to core, which answers it as it answers a model's; the plugin brings the bridge the program starts (CONVERSATIONS.md, *The outside entrance, as built*). A plugin that fills it names no hosts and fills nothing else | none yet |
| Later | fingerprints, similarity | - |
| Later | structure search in outside databases | - |
| Later | running a calculation, an input written and an output read back | - |

Meno defines the roles and their contracts. A plugin says, in its
manifest, which roles it fills. A new kind of role comes with Meno, and a
new plugin for an existing role needs no change to Meno.

A conversation on the page asks a role only as the person's own menu does:
its *3D structure* asks the plugin for a structure in 3D - and, where one is
chosen to find stereoisomers, that one, only of a drawing that leaves a
configuration open, which Meno reads itself (`chem/asked3d`) - with the options chosen in
Settings, and its *structure from a figure* asks the one chosen to read
pictures only where asked again for it, as the person's offer is clicked
(CONVERSATIONS.md, *3D structures and figures read*). The same requests,
the same workers: a plugin cannot tell whose they are, and needs nothing
new for them.

### Configurations

Which stereoisomer each molecule in 3D is, read from its own geometry -
asked before a step that needs it runs (*Populations*: a Boltzmann sum
over two stereoisomers, which do not interconvert, is wrong), and of every
conformer on its own, so that a set holding two configurations is seen to
hold two. A conformer search on a structure with a centre left open can
embed both.

Meno reads it itself (`src/lib/chem/stereoIn3d.ts`), in a worker
(`workflow/stereoOff.ts`), and needs no plugin for it: one is asked only
where the chemist chose it (below). It reads the
molecule as a drawing of it is laid out from (docs/WORKSPACE.md, *A
drawing of a molecule in 3D*): its centres, those of three bonds and a
lone pair among them, its double bonds, allenes and longer cumulenes, and
how the donors of a metal stand.

**The axis of a single bond, a biaryl's or an anilide's, counts only
where the drawing states it.** A 3D structure alone states no such axis:
every biaryl is twisted, and whether its two hands keep apart is not
worked out. Where the drawing a molecule was made from states one (its
signature has it: `utils/drawnLink` `axesStated`), which way each
conformer is turned there is read from where its atoms are, not taken
from the drawing: BINOL's two hands are then two stereoisomers, a
conformer that has gone over to the other hand is another, and one lying
nearly flat there is left unspecified. Conformers made of BINOL drawn
flat, or read from a file, are one compound, whichever way each is
turned.

And, which a drawing does not say:

- **A helicene's hand**, of six rings or more, and that of **a trans
  double bond in a ring of eight**. [5]Helicene and (E)-cyclononene turn
  over too easily to be kept apart.
- **The face of a ring or chain a metal is on**, where the two differ: a
  ferrocene with two different groups on one ring.
- Not read, so that two that differ there alone have one key: the plane of
  a cyclophane, a knot or a catenane.

**A key is one compound's, whichever conformer it is made of.** It holds
the atoms and their hydrogens, how they are joined, the configuration and
the charge in all - not the orders of the bonds, nor which atom has the
charge, but at a double bond with sides and in an allene. A file with no
bond orders has them read from each conformer's own lengths, and those of
a guanidinium, an imidazolium or a tetrazolate are nearest one mesomer in
one conformer and another in the next: they are one compound
(`src/lib/chem/stereoIn3dConformers.test.ts`, over many conformers of each
of its compounds). Where a double bond with sides is itself in one mesomer
and not in the other - an enolate's, an amidate's - such a file can still
give two. No key is saved with a page: what is compared is read by one
Meno.

A C=N that moves with its hydrogen, an amidine's, has no side of its own.
A place too near flat to show one or the other is left unspecified, and
the step that needs it says what its geometry does not clearly show - a
stereocentre, a double bond, an axis, a cumulene, the groups round an atom
(`src/lib/entry.ts` `notShown`) - and a
molecule whose bond orders are not known, one of which may be a double bond
with two sides, is not perceived, saying so. A molecule tied to no drawing
has no axis stated: one made from a structure its step held off the page,
or a conformer set gathered from several drawings.

**A plugin chosen for it in Settings is asked first and alone**
(`workflow/configurationsAsker.ts`), by *As conformers*, *Join as
conformers*, *Duplicates* with mirror images counted, and *Populations*:

- What it could not do is said by its name in its words. Meno's reading is
  not put in its place.
- Of what a toolkit's key often holds nothing of, Meno looks which the
  molecule has (`lib/chem/stereoIn3d` `oftenUntold`): an axis the drawing
  states, an allene, a longer cumulene, a metal's arrangement where another
  arrangement of the same donors is another compound, a helicene's hand or
  that of a trans double bond in a ring of eight, the face of a ring a metal
  is on. One of these the plugin does not name among its elements is said not
  to be told by it ("Sketchkit does not tell how the groups round an atom
  stand"), and the entry's stereoisomer is not known. Meno's own key is never
  added for it. An axis of a single bond that the drawing does not state is
  asked of nobody.
- Answers are kept by who gave them, a plugin's by its version too. A step
  asks one of them for all its entries, so that keys of two are never
  compared. One that finds two tellers all the same - another chosen while it
  began - does nothing, and says so.
- The step's line names the plugin ("stereoisomers told apart by
  Sketchkit"). A result made before the choice changed stays as it was, with
  that line, until its step is run again.

The role is filled so:

- **Given**: MOL blocks in 3D (`configurations`, `{ molblocks }`), in order.
- **Gives**, for each: its elements that could be stereogenic - a centre
  (its atom), a double bond, an axis or a cumulene (its two atoms), by
  atom number from 0 - and whether each one's configuration is given
  (from 3D, every one the geometry fixes); and a key that two molecules
  share exactly when they are one stereoisomer. Or, for one it cannot
  read, why: the others are still answered.
- **Core** keeps the answer on the entry (`src/lib/entry.ts`,
  `EntryStereo`) and compares entries by `stereoIdentity`: the key with
  the plugin and version that made it, so that keys of two versions are
  never taken for one another. An element left open, or a molecule not
  perceived, matches nothing. CIP labels (R and S, E and Z) are
  Meno's own, for showing (docs/CIP.md), and are never part of it.
- **A centre of three bonds the plugin leaves unspecified is Meno's to
  read** (`lib/chem/lonePairsIn3d`), the one thing the role has Meno add. Of every element the plugin gives as a
  centre with no configuration, those of three bonds, a lone pair the
  fourth group - a phosphine's P, an arsine's As, an N-chloro aziridine's
  N, which the toolkit does not fix from a geometry - are taken by Meno's
  rule on lone pairs (docs/EDITOR-2D.md, *Centres by a lone pair*), as a
  drawing and a SMILES are:
  - one the rule keeps is read from where its atoms are, by the sign of
    the volume its three neighbours span. It is specified, and the key is
    the plugin's, then Meno's for those centres, so that two P-epimers are
    two stereoisomers, and a phosphine is not taken for one whose
    configuration is unspecified. Meno's is the identity of the molecule
    with those centres, its bonds marked aromatic (a file's type 4)
    written out as a Kekulé structure first, so that one molecule has one
    key whichever way its file gives its rings (2026-11-06);
  - but only where its three bond angles add up to 350 degrees or less.
    A pyramid inverts through the planar form, its three angles then 360
    (Rauk, Allen and Mislow, Angew. Chem. Int. Ed. Engl. 9, 400, 1970,
    Sec. 1): one within 10 degrees of flat is too close to it to have a
    configuration. The bound is Meno's own, wider than a geometry's noise
    or an N's conjugation flattening it short of 360, far narrower than any
    pyramid that keeps its configuration. Such a centre stays unspecified,
    as before, so *Populations* refuses its entry, naming the centre;
  - one whose lone pair keeps no configuration - a plain N-alkyl
    aziridine's N - is no centre: it goes from the elements, and its two
    invertomers are one stereoisomer, as conformers are.
- **Not perceived is not "no stereo".** Where a molecule could not be
  read, the entry says so and why; a step that needs it does
  not go on as if there were none.

RDKit fills it with `FindPotentialStereo`, after its own geometry has
assigned the configuration (`AssignStereochemistryFrom3D`), and its
canonical SMILES as the key. RDKit marks `FindPotentialStereo`
**experimental**: its answers may change in a later RDKit. So its answers
are held on cases worked out by hand -
cis- and trans-1,4- and cis-1,3-dimethylcyclohexane (each ring carbon a
centre), methylcyclohexane, 1,1-dimethylcyclohexane, propene and
1,4-dichlorobenzene (none), meso-2,3-butanediol (two), (E)-2-butene (one
double bond) - in `meno-plugins/tests/test_plugin_rdkit.py`, *Configurations*,
which CI's plugins job runs on every push, in an environment installed
from the plugin's lock. A test in Meno's own suite fails when the plugin's
lock moves to another RDKit (`workflow/configurations.test.ts`), until the
version those cases passed with is written there.

## A plugin's folder

Everything a plugin is lives in one folder, named by its id:

```
<id>/
  manifest.json      what it is, and all it does, as data (*The manifest*)
  worker.py          its worker, spoken to in JSON lines under the contract -
                     where it runs anything
  bridge.py          the outside entrance's alone, in place of a worker: the
                     command a program outside Meno starts (*The contract*)
  requirements.lock  its environment, made by uv from PyPI - or, where it
  (or pixi.toml and  needs conda-forge, by pixi
   pixi.lock)
  requirements.in    what its lock was made from (uv's), kept to make it again
  <script>.py        a script of its own that a job runs, in its environment
                     (RDKit's conformers_job.py, Blender's render.py)
  <name>.grammar     how a text of a kind it knows is coloured, where it says
  overrides.txt      what its lock takes in place of a release its makers
                     name (MolNexTR's)
  LICENSE            the licence of its own code, where that is not Meno's
                     (*Licences*): the Blender plugin's alone
```

What it needs besides - a model's trained weights, too large to carry and
no package - is not in its folder: its manifest says where Meno fetches it
(`downloads`), into its environment's folder.

A plugin that runs nothing - one that only colours texts - has a manifest
alone.

- **A plugin's step may take less than its kind does** (`takes`): CREST's
  conformer search starts from a molecule in 3D, so it takes `molecules`
  and `conformers`; RDKit's says nothing, and takes structures drawn as
  well, making them in 3D as its `conformers` role does.
- **A plugin may be for some systems only** (`systems`): CREST, whose
  program conda-forge builds for macOS and Linux; elsewhere Settings,
  *Plugins*, says so in place of *Add*.
- **Plugins added are set up one at a time** (`lib/calc/workers`
  `addPlugin`), in the order *Add* was pressed: those after the first say
  whose set-up they wait for ("Waiting for <plugin>'s set-up…"), and each
  begins as the one before it ends, done or not. Several set up at once
  share uv's Python and its cache, and on Windows a file one holds is
  another's failure. Asked again while it waits or is set up, nothing more.
  One waiting can be skipped (*Skip*, beside "Waiting for…"): it leaves the
  line, not added, saying so - where the set-up before it holds the line, a
  download that goes on and on or a question not answered.
- **A plugin not added says why**, on its card in Settings, *Plugins*,
  until *Add* is pressed again - looking at the plugins afresh, as
  *Plugins* is shown or a file is read, never takes it away - and in a
  notice in the window's corner that stays until it is put away
  (`ui/setUpSaid`): "<plugin> was not added: weights.bin stopped after
  250.0 MB of 900.0 MB (the connection broke; taken up again 4 times). What
  came is kept: Add goes on from there." Until 0.1.18 a set-up that failed went
  back to *Add* without a word as soon as the plugins were looked at again.
  A set-up's program that fails says the last it said (`uv pip install
  failed: …`), and that goes to Meno's log too.
- **A plugin may run a program installed separately** - ORCA, Gaussian,
  Multiwfn, NCIPLOT - which Meno never provides (`installed`). Meno finds
  it where the system finds programs, or where the chemist locates it in
  Settings, *Plugins*. Such a plugin, and only such a plugin, is named as
  an interface (the *ORCA interface*), and its steps by the program's name
  (*ORCA*) (the maintainer, 2026-10-12).
- **A plugin may run a program Meno fetches for it** as it is set up -
  Blender - and never a copy installed on the computer (`downloads`,
  `provides`; *A program Meno fetches*). It is not an interface: it is
  named by the program alone (*Blender*).
- **Where plugins are** (2026-11-05): each in place in Meno's local data
  folder, `plugins/<id>/<version>/` - its manifest, worker, lock and the
  rest, as the plugin is - the version in use named by `plugins/<id>/current`
  (the version alone, renamed into place at once). A version's folder
  `current` does not name is no plugin Meno knows of. Only Meno's backend
  puts them there (`src-tauri/src/installed.rs`): the page may not write
  in `plugins/`. It gives the page each plugin in place - its manifest and
  grammars - as Meno starts and again after one changes
  (`plugins_installed`; read by `lib/plugins/inPlace.ts`, kept in `known.ts`), and checks every path a
  job or a worker names against the version in use: a lock, a worker, a
  job's plugin. No code of Meno's names one.
- **Meno carries none.** Each is got from the plugins online (*Plugins
  online*) and put in place there; their source is the plugins' own
  repository, kfchem/meno-plugins - a path `meno-plugins/...` in these
  documents is one there. As Meno starts, each version's folder its
  plugin's `current` does not name - one an update replaced, one half put
  in place - is taken away, but none of a plugin a job of which is waiting
  or running (`tidy`; `plugin_jobs_running` asks the same). Nor any of a
  plugin whose `current` names no version in place - none, one that cannot
  be read at that moment (a file a virus scanner holds), or one naming a
  folder that is not there or holds no readable manifest: which version
  it uses is then not known, so every one is kept, and Meno's log says so
  ("rdkit: its current names no version in place, so none of its 2
  versions were taken away"). Until 2026-11-13 every folder was taken for
  unused there, the one in use too. `.staging/` and `catalogue*` in
  `plugins/` are the catalogue's.
- **Kinds are shared by id, not by code.** Two plugins that read Gaussian's
  output each bring the kind `gaussian`, with its name and marks, and Meno
  puts them together. A plugin reads only the kinds it brings and Meno's
  own: one it names in `reads` that is neither - another plugin's - is
  left out as the plugin is taken in (`lib/calc/catalog.ts`, `pluginOf`).
- **Meno checks every manifest as data**, wherever it came from: its id,
  its lock and worker in its folder (the backend allows nothing else), its
  marks as text of some length (`lib/plugins/manifest.ts`); and, as its
  kinds are registered (`lib/io/kinds.ts`, `registered`), no mark that one
  of Meno's own sample files holds - an SD, an XYZ, a PDB and an RXN file
  Meno carries, and its workspace's and a structure's records. Such a mark
  is not taken, and Settings, *Plugins*, says which.
- **A grammar is data too** (`<name>.grammar`, in Lezer's form, named in
  the manifest with the tone each of its parts is drawn in): Meno makes it
  into tables - a tokenizer that reads each letter once, a parser that
  never goes back - tried apart, in a worker, within 5 seconds. One that
  asks for code (`@external`, `@context`) is refused. Two plugins that
  bring a kind each carry a grammar for it, as they do its marks; Meno
  uses the first's.

## The manifest

As tidied on 2026-10-10 (the maintainer agreed the spec as proposed: each
thing said one way, checked one way). Read as data, whoever wrote it
(`lib/plugins/manifest.ts`, `acceptManifest`): what reads wrong in it is
left out, and what it cannot do without makes it none. What it does not
say, it has none of. Meno's backend reads the parts it acts on - a step's
programs, a program installed separately - from the same file, and checks
them by the same rules (`src-tauri/src/jobs.rs`, `lib.rs`).

| Field | Form | What it says, and how it is checked |
| --- | --- | --- |
| `id` | text | Its id: a lower-case letter or digit, then up to 39 more or hyphens; its folder's name. The same rule in the backend. |
| `name`, `version`, `description`, `licence`, `homepage` | text | What it is called; the plugin's own version (*Versions*, below); one line on what it is; the licence of what it brings, as its version is that one's - the program's or package's, or its own code's (*Licences*); its home. A result keeps the version its worker says it runs (*The contract*). |
| `uses` | list of `{name, version}` | The programs and libraries it wraps, each with the version its lock or pin fixes (*Versions*): said beside its own version in Settings › Plugins. |
| `setUpBytes` | number | About how much room its environment takes once set up, in bytes, as measured: asking to set it up says it beside the packages it fetches ("about 1.0 GB once set up"), for a plugin whose environment is large. Unsaid, where none was measured. |
| `packageBytes` | list of `{system, arch?, bytes}` | About how much its packages are to download on each system, in bytes: the sizes, added up, of the files its lock's set-up fetches there, at least 1, `arch` (`aarch64`, `x86_64`) where they differ by processor. Asking to set it up says it ("about 62 MB to download"), and while its packages come Meno says the share of it that has come; unsaid for a system, the question says no size and Meno says how much has come. One that is wrong is left out. Only for a plugin with an `environment`. |
| `environment` | `"uv"` or `"pixi"` | What makes its environment, from its `requirements.lock` (uv, PyPI) or its `pixi.toml` and `pixi.lock` (pixi, conda-forge), into `plugin-<id>`; its worker is its `worker.py` - or, for the outside entrance, which runs no worker, the Python its `bridge.py` is started with. None, and it runs nothing: `reads`, `writes`, `roles` and `steps` are then left out. |
| `systems` | `["macos", "windows", "linux"]`, some | The systems it can be added on; none said, every one. |
| `kinds` | list of `{id, name, program?, writtenBy?, extensions, marks?, lines?, probe?, gives?, bytes?, grammar?}` | Every kind of file it knows. A kind it reads is told by its `marks` - text a file's start holds, at least six letters, anywhere or at a line's start (`at: "line-start"`), in any case (`anyCase`) - each tried on Meno's own sample files as the kind is registered (`lib/io/kinds.ts`), and not taken where one holds it; or, where it says `probe`, by asking it, for files of its `extensions`. A kind it only colours - a program's input, written by hand - is told by its files' names, and among those that share them by what its lines begin with (`lines`, as short as a letter: they claim no file). `program` names the program that writes it, as a molecule read from it names it. `writtenBy` (2026-10-31) says which of the plugin's own programs writes it - one its `steps` or `roles` run, by that name, else it is left out: the kind is that program's output, and the plugin is its own reader, which reads it unless the chemist chooses another (*Several plugins, one role*). Its `grammar` colours the kind's texts, before another plugin's of the same kind. `gives: "drawing"` (contract 2) says the kind's reader gives a drawing, not a calculation's output (*A reader that gives a drawing*); in a manifest of contract 1 it says nothing. `bytes: true`, beside it, says the kind's files are bytes, not texts (*A kind that is bytes*); without `gives`, or in a manifest of contract 1, it says nothing. `grammar` is `{file, tones}`: a grammar in its folder, and the tone of each of its parts. |
| `reads` | ids | The kinds it reads: its own, or Meno's; one that is neither is left out as the plugin is taken in (`lib/calc/catalog.ts`). |
| `writes` | list of `{kind, options?}` | The kinds of its own it writes, each given one molecule - one system of molecules in 3D - and its options; its name and files' names are the kind's, the first the one Export gives. |
| `xyzEnergies` | list of `{id, pattern, unit?}` | How the program writes a frame's energy on an XYZ file's comment line, from its documentation: `pattern` a regular expression (case-insensitive) with one capture group holding the number; `unit` its number's - `hartree` (the default), `eV`, `kcal/mol` or `kJ/mol` - which Meno converts to hartrees. Meno reads a frame's energy only by the patterns of the plugins added (docs/FILE-IO.md); where two find different numbers on a line, none. |
| `quotedEnergies` | list of `{id, pattern, name, unit?}` | A line of the program's printout giving an electronic energy, as a paper's supporting information quotes it, from its documentation and its printout: `pattern` a regular expression (case-insensitive) with a named group `value` holding the number and, where the line names a method, one named `method`; `name` what the energy is called, given `name(method)` where the method is named; `unit` as `xyzEnergies`'. Meno reads such a line only by the patterns of the plugins added, before its own reading of notes (FILE-IO.md, *Coordinates in a text*; 2026-11-01). |
| `quotedTables` | list of `{id, headings, heads?, columns}` | A table of atoms the program prints in a form of its own, as papers quote it: `headings` the lines that head it and `heads` the lines of its columns' heads (each the start of its line, without regard to case or how many spaces), and `columns` its columns in turn, from `centre`, `atomic-number` or `element` (one of the two), `type` (a number of the program's own, read as nothing) and `x`, `y`, `z`. Read only where the plugin is added; where only a plugin not added declares it, none of such a table is read, and Meno names the plugin (FILE-IO.md, *Coordinates in a text*; 2026-11-01). |
| `xyzSteps` | list of `{id, file?, comment?}`, one or both | The XYZ files the program writes whose frames are an optimisation's steps, which of them converged not said in the file (its output says it): `file` the file's name as the program's documentation or its own output gives it, `*` any run of characters (`xtbopt.log`, `*_trj.xyz`), matched in any case; `comment` a regular expression every frame's comment line matches, so that the file is known renamed too (xtb's `energy: ... gnorm: ...`, ORCA's `Coordinates from ORCA-job <name> E ...`) - of a file of two frames or more, and never an ensemble's (a conformer search's, a relaxed scan's points). None of such a file's frames is an entry of a set, and the molecule says why (docs/WORKFLOWS.md, *Compound sets and conformer sets*). A file no plugin names is read as before, every frame an entry. |
| `roles` | list of `{role, programs?, options?, looks?, motions?, unsure?, hosts?, pictures?, accepts?}` | The roles it fills (*Roles*), each one Meno defines, each once; the programs it runs for one as a job, by name, as a step's are (Render: Blender); options only for a role that takes them (*Structures in 3D, and their conformers*); for Render, the looks it makes (`looks`: each declared in full - *Looks*, below) and the motions it makes of a film (`motions` - *Motions*, below); and, for *Structures read from pictures*, the confidence its model reports below which Meno says a part of its reading is unsure, and on what that was set (`unsure: {below, basis}`: a number between 0 and 1, and its basis in words). Each model's confidence is its own, not on one scale with another's, so each plugin says its own; none, and nothing is said unsure for its confidence (PDF.md, *A picture read*). For *Talking with a model* and *A structure found by its name, in a database outside Meno*, the hosts it talks to (`hosts`: each a public host's name exactly, 1 to 8 - its last label letters alone, no label `localhost`, so no pattern, address in any spelling, or port): the role is not its without them, and no other role names any (CONVERSATIONS.md, *Talking through a plugin*). For *Talking with a model*, whether its model is given a picture as a picture (`pictures: true`): then a conversation through it may `look`, and a look's picture is sent to it with the answer (*converse*, below); not said, it is offered no `look` and sent no picture. For either role of *A structure found by its name*, what names it takes (`accepts: {characters?, alongside?, pattern?}`: *A name is looked up at every plugin that takes it*, below); not said, every name; amiss, the role is not its. A plugin that fills a role naming hosts fills nothing else - no other role, no step, no file read or written - or it is none: one worker serves all of a plugin's roles, so the one that goes out is handed nothing but that role's requests. The gate looks its hosts' names up itself and opens no tunnel to an address on the computer or its own network (loopback, private, link-local, unspecified). For *A structure found by its name, in a dictionary on this computer* (`names-here`), no hosts, not even an empty list, and nothing else filled, as for the next. For *A program outside Meno, connecting to a conversation* (`outside-entrance`), nothing besides: a plugin that fills it fills nothing else - no other role, no step, no file read or written - and names no hosts, not even an empty list, or it is none, never taken for the rest of what it says. It brings a bridge and runs no worker (*The contract*). |
| `steps` | list of `{kinds, programs?, options?, takes?, files?, seeds?, noLoneAtom?, solvation?, restraints?}` | The kinds of a workflow's step it fills - each one Meno defines (`lib/plugins/steps`), each once - several said in one where they share their programs and options. Only kinds that run a program (*Conformers*, *Optimise*, *Energy*, *Frequencies*, *Render* and the like): one of Meno's own - its judgements, which are the same, which kept, how many, how weighted (*Remove duplicates*, *Energy window*, *Filter*, *Rank*, *Choose*, *Populations*, *Ensemble*, *Barrier*, *Add*...), and its rules that run no program (`MENO_ONLY`), *Check structures* among them, Meno's own reading of the drawing, and *Stereoisomers*, on Meno's own count, each made by the plugin that makes stereoisomers (`stereoisomers`) - is left out, as a kind Meno does not define is (the plugin boundary, 2026-10-31). `programs` are the programs it runs, by name, from its environment or installed separately; none, and it does the step in its worker. A step of a kind that is also a role it fills and says no options takes the role's, starting from those chosen for the role in Settings (2026-10-13; before, from the manifest's defaults). `takes` is what it takes, where less than the kind does. `files` are the kinds of file it takes besides, by their ids: each entry is given the output its molecule was read from where it is of one of them (NCI.md, *How the plugins and Meno meet*). `seeds`: `true` on *Generate* where it makes from seeds: the step then takes *Seeds*, structures drawn (*Generate*, below). `noLoneAtom`: `true` on *Conformers* or *Optimise* where its program is given no lone atom (CREST's): such an entry is never sent, and passes through Meno's step as it came, with no energy and no calculation, said so on it and on the step's line (WORKFLOWS.md, *Kinds of step*; 2026-11-01). Said of another kind, it is left out: an entry it does not run is the plugin's to refuse, entry by entry (`refused`). `solvation`: `{says, none: {id, is}}`, how its options ask for a solvation, in the words its program says one it ran in: `says` those words, each option's value put in where its id stands in braces (xTB's and CREST's `ALPB({solvent})`), `none` the option and value that ask for none (`{"id": "solvent", "is": "none"}`). Each option named is a choice of the step's own; one that is not, and the whole is left out. Meno holds what each job's output says it ran in to that, refusing an entry where it is not, whatever program ran it (WORKFLOWS.md, *Solvation as asked*; 2026-11-04). `restraints`: on *Conformers*, *Minimise with restraints*, *Optimise*, *Path search* or *Optimise to a saddle point*, the kinds of restraint its program holds as it runs - `"fixed"`, atoms fixed where they stand; `"distance"`, `"dihedral"`, held by a strength (restrained); `"distance-exact"`, `"dihedral-exact"`, held exactly at their value (constrained) - the rows of a *Restraints* table wired into the step's *Restraints* input (WORKFLOWS.md, *Restraints wired in*; 2026-11-11). A row of a kind it does not name is refused before anything is sent, per entry, in words: never held another way, restrained for exact or exact for restrained. A *Minimise with restraints* step whose plugin names none holds `"fixed"`, `"distance"` and `"dihedral"`, what the kind is for. Where restraints are wired in and it names `"fixed"`, Meno gives the step its option `hold`, `"fixed"`, with the plugin's own, and each entry its `restraints`, their atoms from 0. Said of another kind, it is left out; a kind of restraint Meno does not know is left out too. |
| `installed` | list of `{name, label, files, path?, env?, places?, version?, beside?, parallel?}` | The programs installed separately its steps or roles run: its name as they name it; what it is called; its file's name on each system; the folders put first where programs are looked for, and the variables it is given - each `{folder}` (where its file is) or `{parent}` (the folder above), with a path inside it; and, on each system, the folders it is usually installed in, looked in after those the system finds programs in - each from `/`, `{home}` or `{programs}` (Windows' Program Files), a `*` in a folder's name for any text, a version's, the newest first; and how it says its version, and the least Meno takes - `{args, after, least}`: run with `args`, options alone (never a file or a path), it prints a line beginning `after`, then its version, digits and dots. Then Meno asks each copy it finds - as it looks, as one is located and before each job - and takes the newest that is new enough, saying of an older one why it will not do ("Meno needs <program> 5.0 or later; this one is 4.1"). And the programs installed with it, in its folder, that a job may run after it (`beside`: a few, each by a name - as a job's `then` names it - and its file's name on each system: ORCA's `orca_2aim`). And how it runs in parallel (`parallel`): `"threads"`, or unsaid - told its job's cores as its threads - or `"processes"`, as under MPI (ORCA's `%pal`): its job's cores, never more than the computer's physical cores, are its processes, each told one thread, and the queue counts each process as a whole physical core (WORKFLOWS.md, *Several at once*). Never a shell or Python; never `PATH`, what loads code into a program (`LD_PRELOAD`, `LD_AUDIT`, `DYLD_INSERT_LIBRARIES`), the network's way out, or the threads Meno sets. Where its libraries are looked for (`LD_LIBRARY_PATH`, `DYLD_LIBRARY_PATH` and the like) it may be told, as any variable, only a place in its own installation - `{folder}` or `{parent}`, with a path inside it (`jobs.rs` `ENV_NEVER`, `place_ok`). Only one a step or a role runs. A macOS app picked where it is located stands for the program inside it. |
| `downloads` | list of `{file, name, licence, url, sha256, bytes, system?, arch?, unpack?, program?, provides?, unpackedBytes?, cite?}` | Files it needs besides its environment - a model's trained weights - each fetched by Meno as the plugin is set up, under the same leave: asking to set it up says each one's name, licence and size, and where it comes from. `url` is HTTPS, pinned to a revision where its host has them; it is checked against `sha256` and `bytes` before it is kept, as `file` - a name, not a path - in `files` beside its environment (`uv/plugin-<id>/files`, or `pixi/plugin-<id>/files` for one pixi makes), taken away with it. A download cut short is taken up where it stopped: of itself, from where it stopped (a range asked for, taken as the rest only where the server's reply says it begins there; all of it again where the server sends all of it, another range, or says the part is past its file's end), up to four times, after 2, 5, 15 and 30 seconds - each stop written to Meno's log, with how much came - and only then said to have stopped, with how much came of how much and how often it was taken up, the task failed with that reason in the network's record (`fetch_resuming`, 2026-10-24); what came is kept, and *Add* goes on from there. What came is kept under the file's name and its SHA-256's first twelve digits (`model.pth.<digits>.part`), so that what came of a file an older manifest named is never taken up as the new one's: it is thrown away. Once kept, a file is read through for its SHA-256 again once a launch - and again where its size or the time it was last changed is not what it was then - as the plugin is first used in a launch - set up, started, or its worker given its files - never at launch itself, where Meno asks only whether each is there at its size (2026-10-27; `there`): one there that is not its size, or whose SHA-256 is not the manifest's - changed or damaged since - is said plainly ("model.pth is not the file Meno downloaded: its size or fingerprint (SHA-256) is not the one Meno carries - changed, or damaged, since.") and asked about again, even where setting the plugin up was allowed, before it is downloaded anew over it; no, and the plugin does not run, saying the same. One that could not be read through - held by another program, not allowed, a share gone - is neither: said, with why, the plugin not run, and read again the next time; never fetched over. While its files are read through, where that takes more than a moment, Settings' *Plugins* and the workspace say so ("Checking its files…"). An archive Meno unpacked is as the stamp it left says: what it unpacked to is not read through again. Meno keeps the files it downloaded as they were: weights of one's own belong in a plugin of one's own, never put in place of these. The worker is given that folder as its one argument. All as they must be, or the plugin is none; the backend reads them from the manifest itself (`src-tauri/src/plugfiles.rs`). Only those for this computer are fetched: its system, and processor, where a file says one (`system`, `arch`). One may be a program the plugin runs, Meno's own copy of it (`provides`: its name, as the plugin's steps and roles run it): *A program Meno fetches*, below. One may be data compressed with gzip (`unpack: "gz"`, never a program), which Meno unpacks itself into `files/<its name without .gz>/`; it must give `unpackedBytes`, said when asking to set the plugin up, and is never unpacked past it. `cite` is how its makers ask to be cited, said there too. A plugin that comes to need a file it did not as it was set up asks again, even where its setting up was allowed: the record of its set-up keeps the files the user was told of. |
| `depends` | list of `{plugin, versions, optional?, programs?, interfaces?, kinds?}` | The other plugins it uses (2026-10-31; *Depends*, below): each by its id, with the versions of it it works with (`">=0.1.4 <0.2.0"`, always bounded above), whether only some of its work needs it (`optional: true`), the interfaces of it it uses, each `{id, versions}` (*Interfaces*, below), the kinds of file of it a step of its takes (`kinds`, by their ids - Multiwfn's: the Gaussian interface's `gaussian-fchk`), and the programs of it its jobs may run, each `{program, env}` - a program that plugin's manifest declares, by the name it gives it, and the variable a job is told where it is in. ORCA's: the xTB plugin, `>=0.1.4 <0.2.0`, optional, its `xtb` in `XTBEXE`, for the xTB methods ORCA runs through the xtb program (`XTB2`, `GFN2-XTB`, `GFN-FF` and the rest; ORCA's own `NATIVE-GFN2-XTB` needs none). A job uses a program of one only where its plugin's worker says so of that job (`prepare`, a job's `needs`: the ids). Meno finds the program as that plugin's own jobs would. On macOS and Linux it is linked into the job's work folder under its own name, and the variable names it there (`./xtb`): a path with a space in it, as Meno's data folder has, is never given, as a program may take one as two words. On Windows its path is given, and refused where it has a space; it is never quoted. The link is never listed among the job's files: neither kept as a raw output nor saved in a workspace. That plugin's version is part of each job's key. Never the plugin itself; never one twice, nor a variable twice; never a shell; never a variable that finds or loads programs (`ENV_NEVER`), the network's way out, or the threads Meno sets. All as they must be, or the plugin is none (`src-tauri/src/jobs.rs` `needs_declared`, `lib/plugins/manifest`). |
| `interfaces` | list of `{id, version}`, at most 8 | The interfaces it declares, for other plugins to use it through (*Interfaces*, below): each by an id, with its version - three numbers. |
| `presets` | `{interface, looks?, studios?, motions?, files?, options?}` | What it brings another plugin through that one's interface (*Presets*, below): a plugin that brings presets runs nothing, and needs no `environment`. |
| `long` | list of request names, at most 40 | The requests of its worker that can take long (`"long": ["conformers", "stereoisomers"]`): asked of a second worker of its own, so that what is quick never waits behind them (*A second worker for what takes long*, below). Unsaid, Meno's own table holds: `conformers`, `stereoisomers` and `run` (`lib/plugins/long.ts`). Empty, none does, and the plugin keeps one worker for all it is asked. A list with anything in it that is not a request's name is left out. |

A plugin that does nothing - reads, writes, fills, colours, guides and
suggests nothing - is none. Options are in the general form (`lib/options`:
a choice, a number, a text or a switch, each with a label and a default it
takes; a number's `min`, `max`, `step`, `unit`, and `whole` (true: a
whole number alone - a count, a seed, a charge - its field refusing one
with a fraction as it refuses one out of range, and a remembered value
with one none it takes: what a plugin is sent is in range and whole, so
it refuses nothing itself; a whole number's step is whole, or the option
is left out); `from` the molecule's charge, multiplicity or name, for a
writer's).

A step's options are saved with its workspace, and a workspace may come
from someone else: whatever a text option holds runs, as the plugin
writes it into its program's input, when Run is pressed on the computer
it is opened on. So a plugin writes a text option so that it names no
program and no file, by its program's own reference, and refuses one
that would (2026-10-13). A text for Gaussian's route section may hold no
External, however shortened, and no `@`, `%`, `#`, `!` or double quotes;
one for ORCA's simple input line no `%` or `#`, the manual naming a file
or a program only in a block, in quotes. These input texts are checked by the
plugins' workers alone (ARCHITECTURE.md, the known boundary under the
jobs' rules); what Meno checks itself is which program runs, and that a
program installed separately is given no file but its job's.

A step's `files` (built 2026-10-11, NCI.md): `{"kinds": ["nci"],
"programs": ["multiwfn"], "files": ["molden", "gaussian-fchk", "wfn",
"wfx"]}` - a wavefunction another plugin read is given to Multiwfn's step,
the two joined by a kind's id and sharing no code; an entry given none is
worked out from its geometry.

## A plugin to suggest for a file

A plugin brings no guide, suggests no plugin and names no other plugin's kinds of file: it runs its program and converts what it wrote, and nothing else (the maintainer, 2026-10-31). The Getting started plugin, which brought a first-run guide and a catalogue of plugins to suggest, is gone, and Meno has no first-run guide.

Which plugins to suggest for a file no plugin added reads is worked out from what each plugin Meno knows of says it reads - its kinds, each told by its own marks, as a kind of a plugin added is (`lib/io/kinds` `offeredKinds`). Such a file is told as that kind, and Meno says which plugins would read it ("water.out (ORCA output): ORCA interface or cclib would read it."), each with Add, the file read again once one is added. The plugin whose program writes the kind (its `writtenBy`) is named first, the others in Meno's order. None of them is started or asked: only what its manifest says is looked at.

The plugins on offer online that are not here count too (*Plugins online*), by the kinds their catalogue entries say they read (`fileKinds`) - only those made for this system and this Meno, the plugins here first. Add then gets one first, asking first, and adds it as any plugin is (`lib/calc/workers` `addOnline`). The list kept from before is read as Meno starts, nothing fetched, so these are told from the start. Where no list is here at all - the network never allowed for it - a file nothing tells opens as text, as it would; unless Meno shows it as what it is (a note, a table, code, a shell or job script: any text it colours - a log or an output is not one), Meno says in the corner that no plugin added reads it, with *List the plugins online*. Nothing is fetched until the chemist clicks it. Once the list is here, the same notice says, in its place, what the file is and which plugin reads it ("water.out is xTB output: the xTB plugin reads it."), with Add: the plugin got and added, and the file then read as what it is.

The plugins Meno knows of are those in place - got from the signed list of plugins online - so their manifests are read whether added or not (the maintainer, 2026-10-31, when Meno carried them in its own folder); this replaces the rule of 2026-10-10 that only the catalogues of the plugins added were looked at.

## Licences

Meno is Apache-2.0, and so is what the folders of the plugins online
(kfchem/meno-plugins) hold - their workers, manifests, locks and grammars - but
for the plugins below. A plugin's `licence`, as its `version` and `homepage`, is that of
what it brings: the program or package its environment is made with
(cclib's BSD-3-Clause, xTB's LGPL-3.0-or-later, MolScribe's MIT), or,
where it brings only its own code - an interface to a program installed
separately - that code's. Settings,
*Plugins*, shows it.

What a plugin brings is fetched as it is set up - from PyPI, conda-forge
or its makers' repository, as its lock says - and is carried neither in
its folder nor in Meno. A model's trained weights (`downloads`) are
fetched under their own licence too. Each plugin's folder in
kfchem/meno-plugins says its licence.

A plugin's folder holds a licence's text (`LICENSE`) only where its own
code is under another licence than Meno's. Such a plugin:

- is a folder of its own, with its licence's text, and says it
  (`licence: "GPL-3.0-or-later"`);
- is never taken from by Meno's code or other plugins, and speaks to
  Meno only through files and arguments;
- has its licence shown in Settings, *Plugins*, as every plugin has, and
  stated in its own folder of the plugins online (kfchem/meno-plugins).

Two such plugins are among the plugins online, both GPL-3.0-or-later: the
Blender plugin (`meno-plugins/plugins/blender`, RENDER.md), and the Film looks
and motions plugin (`meno-plugins/plugins/blender-presets`), whose looks,
studios and film motions are scripts for Blender too.

A plugin Meno stops carrying leaves its files behind on Windows unless the
installer's hook deletes them (`src-tauri/windows/hooks.nsh`,
`NSIS_HOOK_POSTINSTALL`), as was done for the Gaussian input plugin once it
became the Gaussian interface, and for the console's worker and Meno's own
Python locks.

## A program Meno fetches

Meno may download a program a plugin runs itself only where all of these
hold (the maintainer, 2026-10-11):

1. Its licence lets anyone obtain and use it, with no registration and no
   terms each user is asked to accept.
2. It is an official prebuilt build, from its makers' own host; Meno never
   hosts it again.
3. It needs nothing installed on the system - no administrator's rights,
   no installer, no change to the system: it is unpacked into the plugin's
   data folder (never inside Meno.app) and taken away with the plugin.
4. Its version is pinned, and checked by its SHA-256.
5. The user is asked first, told the program, its licence, its size and
   where it comes from.

How (`downloads`, `src-tauri/src/plugfiles.rs`): a download that
`provides` one of the plugin's programs, by the name its steps and roles
run it by, is an archive for one system - and processor, where it says one
(`system`, `arch`: `aarch64`, `x86_64`) - with how it is opened (`unpack`:
`dmg`, `zip` or `tar.xz`) and where the program is in it (`program`, `*`
for the one folder there is). It is fetched as the plugin is set up, as
its other files are, under the same leave: the one question that sets the
plugin up says it - its name, its licence, its size and where it comes
from. It is checked against its SHA-256; unpacked by what the system has -
a disk image mounted read-only and the app copied out of it as it is, its
signature kept (macOS: `hdiutil`, `ditto`); a zip or a tar.xz opened by
the system's own `tar`, which shows no console on Windows - into
`files/<archive's name>` in the plugin's data folder, what was there taken
away first (tried again for a few seconds, where a virus checker holds a
file in it), a stamp written last saying it is whole - one cut short has
none, and is unpacked again; and the archive thrown away. A job runs the program from there (`src-tauri/src/jobs.rs`,
`plugin_program`), and from nowhere else: no copy installed on the
computer is looked for - not where the system finds programs, not where
programs are usually installed - and there is no *Locate…*. Such a plugin
is not an interface (*A plugin's folder*). Taking the plugin away takes
the program with it.

As the programs stand (the maintainer, 2026-10-12):

- **Blender** is fetched, and always used: GPL-3.0-or-later, official
  builds from download.blender.org - 5.2.2 LTS for macOS on Apple silicon
  and for Windows on x64 (RENDER.md). The manifest names Windows on arm64's
  too, but a download is chosen by the processor Meno was built for, and
  Meno's Windows build is x64 alone: on an arm64 Windows, run emulated, it
  fetches the x64 Blender. A Blender located in
  Settings before is not carried over.
- **ORCA** and **Gaussian** are not fetched: each is obtained under its
  makers' own terms, which each user accepts.
- **Multiwfn** is not fetched: its licence asks each user to agree to its
  terms.
- **NCIPLOT** is not fetched: it is published as its source.

## Room for what comes next

What Blender and NCI bring fits this spec as it is; the rest comes with them:

- **Blender** (real pictures and films of molecules in 3D): built
  (2026-10-11) - the role *Render*, the glTF 2.0 scene Meno writes, the
  Blender plugin, and pictures and films on the page:
  [`RENDER.md`](./RENDER.md); and *Render* as a workflow's step
  (2026-10-12), its pictures in a result set (RENDER.md, *Render as a
  step*).
- **NCI**: built (2026-10-11) - the kind of step *NCI*, a surface
  coloured by another grid as a general form, a step's `files`, and the
  NCIPLOT and Multiwfn interfaces: [`NCI.md`](./NCI.md).
- **A language model** (designed 2026-11-04): a new kind of role, for
  a conversation on the page. The plugin calls its service and converts,
  and is the only way a conversation is sent anywhere; the conversation,
  its tools, its scope and keeping its key are core's. A program outside
  Meno connects through a plugin too (*outside entrance*):
  [`CONVERSATIONS.md`](./CONVERSATIONS.md).

## Several plugins, one role

- **One plugin fills a role at a time**: the one assigned. The others that
  could are offered in the same place. Where none is assigned, the one
  that is added fills it - the one the chemist added, of MolScribe and
  MolNexTR - else the one that could, set up when it is first needed,
  asking first. Where several are added, or none is and several could be,
  and none is assigned, none fills it: the chemist chooses, in Settings
  ("Choose which"), and asked for, the role says so ("MolNexTR and
  MolScribe each do this: Read pictures - choose which in Settings.") -
  never the first by its name (the maintainer, 2026-11-02).
- **What Meno does itself, it does unless a plugin was chosen for it.** Some
  roles need no plugin (`MENO_FILLS` in `lib/plugins/roles`: structures from
  SMILES, formulas drawn from molecules in 3D, and which stereoisomer each
  molecule in 3D is). There nobody's choosing is
  Meno, whichever plugins are added, and no plugin is asked behind it:
  what Meno cannot do, it says. *Meno* stands first in the role's list in
  Settings, then each plugin that fills it. One chosen there does it on every
  path of the role, first and alone (`filledByMeno` in `lib/roles/worker`,
  `lib/roles/chosen`): what it cannot do is said by its name in its own
  words, and Meno's answer is not put in its place. While it is taken away,
  Meno does it, and the choice is kept for when it is back.
- **A name is looked up at every plugin that takes it** (the maintainer,
  2026-12-16), not at one assigned: a database of English names and one
  of Japanese names each find what the other does not. Each plugin that
  fills *A structure found by its name* may say in its manifest what
  names it takes - `accepts`, with its role - and Quick Add asks each
  whose declaration the text fits, all at once, every answer waited for -
  but a dictionary on this computer first (`names-here`), and the
  databases outside Meno (`names`) only where none has a compound by the
  name, so that a name a dictionary has goes out nowhere. That order is
  one line (`ASKED_IN_TURN`, Workspace/chem/nameLookup): which roles are
  asked together, and in which turn. What the text itself reads as - an
  abbreviation, a group - comes before both, as the look-up is the field's
  last row.
  Each compound found is shown with the plugin that found it
  (EDITOR-2D.md, *Quick Add*). Settings, *Chemistry*, lists them under
  the role, each with what it takes, none chosen. `accepts` holds:
  - `characters`: the kinds of character its names are written in, from
    `latin`, `greek`, `cyrillic`, `digits`, `kana` (hiragana and
    katakana, the long-vowel mark among them), `kanji` (々 among them)
    and `hangul`; and, if it likes, `alongside`, kinds a name may hold
    besides, none of which alone makes a name its. A text fits where each
    of its letters and digits is of a kind of either list and one at
    least is of `characters`. Spaces, punctuation (hyphens, commas,
    brackets, the Japanese middle dot) and symbols are of no kind: any
    name may hold them. Each character is judged in its compatibility
    form (NFKC): a full-width Ａ is a Latin letter, half-width ｱ kana. A
    letter of a script that is no kind here fits no declaration. English
    names: `{"characters": ["latin", "greek", "digits"]}` - aspirin,
    2-butanol, α-tocopherol. Japanese names: `{"characters": ["kana",
    "kanji"], "alongside": ["latin", "greek", "digits"]}` - アスピリン,
    ビタミンC, 2-ブタノール, but not aspirin.
  - `pattern`: the form of the whole text, in a small part of the syntax
    of regular expressions - characters (`\-` for one of
    `\[](){}.*+?|^$-/`), classes (`[A-Z0-9]`, `[^.]`), `\d`, `\s` and
    `.`, each followed, if it likes, by `?`, `*`, `+`, `{n}`, `{n,}` or
    `{n,m}` (at most 1000); no group, no choice (`|`), no anchor: it is
    matched against the whole text. At most 200 characters. A CAS
    registry number: `{"pattern": "\\d{2,7}-\\d{2}-\\d"}`. Meno
    matches it itself, in time that grows only with the text: it is
    tried as the text is typed, and a pattern that could take long would
    hold the page up (`lib/plugins/accepts`).
  Both given, a text fits where it fits both. A kind this Meno does not
  know - a later Meno's - is left out, never taken as another; a
  declaration none of whose `characters` it knows fits nothing. Any
  other `accepts` - an empty list, `alongside` without `characters`, a
  pattern Meno does not read - and the role is not the plugin's, as with
  hosts amiss. A plugin that says nothing is asked every name, as before
  plugins said what they take. Only the text is sent, as it was typed,
  its ends' spaces aside: Meno changes nothing of it for a plugin.
- **A program's output is read by that program's own plugin** (the
  maintainer, 2026-10-31): where none is chosen for a kind and Meno does
  not read it, the plugin added whose own program writes it (its kind's
  `writtenBy`) reads it - before a reader of many programs' outputs -
  else the one added that reads it. Where several added read it and
  nothing says which, none reads it until the chemist chooses, in
  Settings, Files ("Choose which"); the file says so ("a.out (ORCA
  output): cclib and PySCF each read it - choose which in Settings,
  Files.") - never the first by its name. A job's output and
  a file opened by hand are read alike, by that one reader. Core names no
  plugin for it: each says it in its manifest.
- **For reading a file, others may add to it.** The assigned reader reads
  the file. Others the chemist adds for that kind read it as well, and
  their results join under their names, as cclib's reading joins the
  program's own plugin's. See FILE-IO.md.
- **A role's options** - a conformer search's method and its settings, a
  calculation input's method and basis - are declared by the plugin in a
  general form: a choice, a number, a text or a switch, each with a label
  and a default. An option may be shown only while another has one of some
  values (`when: {id, in}`: a band's size, only under toon shading), may be
  folded with others under a name (`group`), may say which part of a card
  of several parts it belongs to (`section`: Render's `look`, `render`,
  `scene` or `motion` - docs/RENDER.md, *The card's parts*; none said, it is
  shown under the plugin's name), and a choice may fill in other
  options' values when picked (`sets`: a preset's parts, each still the
  chemist's to change); the rule may name an option of Meno's own form
  beside the plugin's (Render's shading). A number may name the value that
  sets nothing, left to the program (`unset`: ORCA's %maxcore at 0). A
  step's line says only the options that apply - one shown under another,
  only while it is - and no number at its `unset`, as no choice of none:
  ORCA's solvent is said only with a solvation. Meno draws them and remembers
  the chemist's last choices. The form, its drawing and the remembering are in place, used
  first by Meno's own writers in Export (`lib/options.ts`, FILE-IO.md).
  A plugin declares a role's options in its manifest, with the role
  (`roles: [{role, options}]`, for a role that takes them); Settings draws
  them under the role, where it is chosen, and the plugin is sent them
  with each request for the role (`options`). RDKit declares its conformer
  search's: the force field (MMFF94, MMFF94s, UFF), the steps an
  optimisation may take, the random seed - and its *Conformers* step takes
  the same, said once. It also says that its search takes a number of
  tries (`tries: true`, on the conformers role), which Meno sends, that it
  takes a share of them free of its own rules for torsions (`free: true`),
  and that it starts from geometries given (`starts: true`; all below).
  When two conformers are the same is no option (below).
- **How many conformers are tried is Meno's to say** (the plugin
  boundary, 2026-10-31; `lib/chem/conformersSought`). A fixed number is
  too few for a molecule with much to explore and more than a rigid one
  has shapes, so Meno works out as many as the molecule needs, unless the
  chemist sets a number (*Conformers sought*, *This many*): on the page
  in Settings, Chemistry, 3D; on a *Conformers* step among its own
  options, Settings' choice its default. These are shown only for a
  plugin whose conformers role says `tries`; it is sent the number with
  each request (`count`) and, for a step's job, with each molecule. A
  search that takes no such number (CREST's) is offered no choice. By the
  bonds that turn, it is Ebejer, Morris and Deane's rule - fifty up to
  seven such bonds, two hundred to twelve, three hundred beyond
  (*Conformer Generation using RDKit*, 1st RDKit User General Meeting,
  London 2012; *Freely Available Conformer Generation Methods: How Good
  Are They?*, J. Chem. Inf. Model. 2012, 52, 1146-1158). Which
  bonds turn is Meno's own count, of the heavy atoms (hydrogens carried
  or not change nothing): a single bond outside any ring with another
  heavy atom at each end, but none whose turn gives the same shape:
  - a straight line - the atoms of triple bonds and the two at its ends -
    is one turn, and none where an end has nothing beyond it (a nitrile,
    a methyl alkyne): diphenylacetylene's rings turn against each other
    once;
  - an end that is a symmetric top - three alike end atoms on it (CF3,
    CCl3, a tert-butyl's centre, a trimethylsilyl's) - gives the same
    shape at each third of a turn;
  - a bond from a carbon with a double bond to O, N or S, to an N, O or
    S, is held flat by the lone pair's conjugation (an amide's C-N, an
    ester's C-O, a thioamide's, an amidine's), and its two flat forms - an
    amide's cis and trans, an ester's Z and E - are conformers of their
    own, so it counts; but not where the lone pair's atom carries two
    alike (an N,N-dimethylamide's methyls), whose two forms are one
    shape;
  - a bond to an end N, O or S carrying hydrogens counts - an OH's, an
    amine's NH2, a thiol's - since the same conformer keeps OH and NH
    rotamers apart, but not an amide's NH2 (its two flat forms one shape)
    nor an NH3 (a symmetric top); and a C=N whose N carries a hydrogen
    and nothing else counts too, the hydrogen on either side - an E/Z
    never chosen - being two conformers.

  The rule is by the bonds that turn; which those are is Meno's
  definition, above: a bond whose turn gives conformers of their own.
  Bonds marked aromatic are read in the core's Kekule form first, in a
  ring or outside one (`perception/kekule` `valenceOrders`): a carboxyl
  written with two aromatic C-O bonds is a C=O and a C-OH, and its OH
  turns as acetic acid's does; acetate's and a nitro group's ends turn
  nothing. Where they have no such form (a nitro group written without
  its charges), no number is worked out: the molecule is set aside in
  the core's own words, never counted with H nobody wrote.

  Two things are added to the rule, both measured:
  - **a ring that can flip is worth at least two hundred.** A ring's two
    chairs are shapes of its own that no turning bond counts, and an
    embedding falls into the rarer one seldom - 3.8% of embeddings for
    tert-butylcyclohexane, 4.3% for phenylcyclohexane, over 8000
    embeddings of each of twelve monosubstituted cyclohexanes (RDKit's
    search, 2026-10-20) - so thirty tries missed the axial chair of
    phenylcyclohexane altogether. At two hundred, both chairs came back
    for all twelve, at every seed tried. A ring counts if it has five
    atoms or more, is not held flat, and is not bridged, a bridge holding
    its ring in the one shape - bridged meaning that it shares more than
    one bond with a ring of its own size or smaller, since against a
    larger ring it is no bridge but the way round it, as each sugar of a
    cyclodextrin lies on its macrocycle. A ring is held flat where every
    atom of it is aromatic under Meno's rule (`lib/chem/aromaticity.ts`):
    Hückel's 4n + 2, n from 0 to 5 (22 at most, as far as the rule is
    generally held to go), of each ring of the smallest set and of each
    pair of rings fused at a bond - a benzene's 6, azulene's 10 round its
    two rings, each six-ring of pyrene or coronene, not [26]annulene -
    each atom giving one from a double bond within its ring system
    (however drawn), none from a
    carbon with a C=O, C=N, C=S, C=Se or C=Te out of it or a carbocation,
    two from a lone pair (pyrrole's N, furan's O, a carbanion), and a ring
    with any other atom (a CH2, a fulvene's C=CH2) none; nor a ring of lone
    pairs alone, with no pi bond and no empty p orbital in it (As4's and
    P4's three-rings, a triaziridine): lone pairs complete a pi system and
    never make one alone (backlog 182, 2026-11-16). So a
    fluoranthene's five-ring, aromatic in none of its own, is held flat,
    every atom of it lying on an aromatic six-ring; and so, whatever its
    count, is a ring drawn with aromatic bonds or bound to a metal through
    all its atoms (a metallocene's) - a metal as the core's elements say
    one is, Al among them, never Ge, As, Sb, Te, At, Ts or a noble gas (foundation
    part 3, B4, 2026-11-16; before, any heavy atom with no most bonds
    was). Cyclopentadiene's
    CH2 and cyclooctatetraene's eight pi electrons leave theirs free to
    pucker.
  - **a molecule that cannot change shape is worth ten**, the number
    RDKit's embedding takes when given none: nothing in it turns and no
    ring of it can flip, so each try gives the same shape back (benzene,
    caffeine, adamantane, N,N-dimethylacetamide).

  A number set by hand (*This many*) may be up to 5000
  (`MOST_CONFORMERS`). The rule's number is a floor for a chain, not
  enough for one.
  For butyl octanoate (nine turning bonds, so the rule asks 200),
  5000 embeddings found 1523 conformers within 3 kcal/mol of the lowest.
  Each count, run on its own with the same seed, found:

  | asked | of those 1523 | lowest found |
  |---:|---:|---:|
  | 200 | 110 | 0.32 kcal/mol above |
  | 500 | 266 | 0.23 kcal/mol above |
  | 1000 | 487 | 0.23 kcal/mol above |
  | 2000 | 819 | the lowest |
  | 5000 | 1523 | the lowest |

  Conformers here are told apart by Meno's measure (WORKFLOWS.md, *The
  same conformer*). On ten cores
  (Apple M4), the job for 5000 of it took about a minute and 111 MB at
  most, and wrote 4.9 MB.
  The set they make holds them itself, off the page, as any set of more
  than 50 does.
- **As many as the molecule needs, in rounds** (2026-11-05;
  Workspace/chem/conformerRounds). Where a plugin's conformers role also
  says `draws` - its search gives another set of tries for each draw it
  is sent, the same draw and options the same set - Meno asks it in
  rounds rather than once: the first round the molecule's own count
  (above) or the chemist's *First round*, the second as many again, so
  that "nothing new" is never judged on a round smaller than the one
  before, then each twice the one before, up to *Tried at most* (5000
  unless the chemist says fewer). After each round, a conformer is new
  where it lies within the chemist's window of the lowest found so far,
  by the search's own energies, and is none of those found before by
  Meno's one definition of the same conformer (WORKFLOWS.md, *The same
  conformer*; of a complex with a ring held over its metal, each piece by
  itself: WORKSPACE.md, *The page's conformers*). It ends where a round brings none new, at the most it
  tries, or - on the page, where a search takes ten minutes at most, the
  maintainer's ruling of 2026-10-29 - where the next round would take it
  past its time; how it ended is said with how it was made (*Rounds*).
  - The window is the chemist's (*New conformers within*, in kcal/mol):
    in Settings, Chemistry, 3D, for the page, and among a *Conformers*
    step's options, Settings' its default. Until the chemist gives one it
    is Meno's, 5 kcal/mol (`WITHIN_3D`, lib/chem/conformersSought), on the
    page and for a step alike, so that a 3D structure is made and a step
    runs with nothing asked first - the maintainer's choice, first for the
    page (2026-11-08), then for a step too, no measured basis claimed: the
    field's guide says it is Meno's, the chemist's to change. A step
    whose window is no number is refused at once on structures drawn, in
    its card's words ("Give the window for new conformers, in kcal/mol"):
    nothing is asked of the plugin, and no structure is set aside for it -
    never said as not made in 3D. A step keeps the options it was put down
    with (WORKFLOWS.md, decided: 17): one put down before Settings asked for
    a number keeps asking for as many as the molecule needs. One that
    holds no window of its own, as one saved when there was none to start
    from, starts from Meno's too. What its run is known by says none for
    it, as then, so that such a step that was done - a number of the
    chemist's own, or molecules in 3D, where the window plays no part -
    is done still; should Meno's number ever be another, a step that
    holds none and ran with the one before does not say it has changed
    (workflow/doers `windowMenos`). As a guide,
    2.73 kcal/mol at 298.15 K is a conformer a hundredth as populated as
    the lowest (RT ln 100).
  - A search that takes no draws is asked once, as before. So is one
    whose conformers come back with no energies: there is nothing to
    tell a new low one by. A *Conformers* step on molecules in 3D, run
    as jobs, asks each once with its own count, and says so; its card
    asks for no window, first round or most of it (`askedOnce`), and says
    under *As many as the molecule needs* what that is before it runs.
    What comes in decides, as soon as anything does (workflow/flow
    `searchesSolids`): the values the step holds are kept for structures
    drawn wired into it later.
  - Each stereoisomer is asked for alone, in rounds of its own.
- **No rule of the plugin's leaves a conformer out.** A program that makes
  conformers may hold some torsions one way as it makes them: RDKit's
  ETKDG v3 holds an amide, an ester and an acid trans, does so across a
  bond of a larger ring too, and prefers for the rest the torsions common
  in crystals. A form it holds away from is then never made, however many
  tries it is given - the cis amide of N-methylacetamide, the E form of
  methyl acetate, butadiene's gauche form, the cis amide of a lactam of
  nine, which is the lowest that one has. So where a plugin's conformers
  role says `free` (with `tries`), Meno asks in every search for half its
  tries free of such rules (`free: 0.5`, a share from 0 to 1, beside
  `count`): on the page, for an atom map, for a conversation, and on a
  *Conformers* step, with each molecule where it runs as jobs
  (`lib/plugins/searchFree`: said once where the plugin's client is made,
  and in the step's jobs). It is no option of the chemist's: each
  form is then minimised with nothing held, and which are minima, and how
  high each stands, the force field says. RDKit makes the free half by its
  KDG, its amides let go and each double bond laid flat before it is
  minimised (KDG alone leaves it twisted, by as much as 70 degrees), and its
  rows say so (*Embedded*: "ETKDG v3; 50%
  of the tries KDG, amides cis or trans"). A plugin that does not say it is
  asked as it was, and its rows say what it embedded with: nothing more is
  told of it.
  Half, and not all: the rules also find what free tries seldom come to.
  Measured over 43 small molecules (amides, esters, acids, dienes, biaryls,
  chains, rings of 6 to 14, lactams and a cyclic tetrapeptide), by how
  often a try of each kind met each conformer within 5 kcal/mol of the
  lowest: tries held to the rules never came to a secondary amide's cis
  form, nor to butadiene's gauche one; free ones never came to 25 of the 64
  of a lactam of eleven, nor to the lowest one of the cyclic tetrapeptide.
  Half of each, at as many tries in all, comes to both, and to as many as
  the better kind alone does, or nearly.
- **Each conformer is the stereoisomer asked for.** A force field can take
  a try over to another: MMFF94 has no minimum for the Z form of
  1-phenyl-3,3-dimethyltriazene, and turns every try to E. So the RDKit
  plugin looks at each conformer once it is minimised, however it was
  embedded - its centres, double bonds and axes, by its coordinates - and
  leaves out those of another stereoisomer. How many is said: as `setAside`
  in the answer, on the row that counts them (*Kept*: "27 of 50 embedded
  (50 sought); 23 came out as another stereoisomer: set aside"), and in a
  workflow among the job's results (*Set aside, another stereoisomer*).
  Where none is left the search is refused, in words ("all 50 structures
  made of it came out of MMFF94 as another stereoisomer than the one asked
  for"): never an empty list, and never the other one. On the page the
  refusal stands as it is where the drawing states that stereoisomer. Where
  the drawing leaves several open, the others are made without it, and each
  says that one cannot be made in 3D (chem/make3d `madeWithoutRefused`). A
  double bond a restraint turns is not looked at.
- **A search from geometries given** (`starts`, where the role says it):
  in place of tries, Meno may send geometries of the molecule - each the
  coordinates of all its atoms, in the order the role's `frames` come
  back in - and each is minimised as a try is, nothing of its shape held,
  and comes back in its place: one that is no minimum falls to the one it
  leads to, and is then the same conformer as one found, by Meno's
  measure. They are those of one stereoisomer, so of one at a time: one
  that is another's, or comes out as another's, is refused, saying which. The
  rows say *Started from* where they would say *Embedded*. Meno asks for
  none yet.
- **Which conformers are the same is Meno's** (the plugin boundary,
  2026-10-31; WORKFLOWS.md, *The same conformer*). RDKit's conformers come
  back every one, as RDKit made them (below): Meno's own page keeps each
  once (WORKSPACE.md, *The page's conformers*), and in a workflow a
  *Remove duplicates* step does.
- **Minimise with restraints, and a search that holds them.** Meno does
  *Minimise with restraints* itself (WORKFLOWS.md, *Minimise with restraints,
  by Meno*), in the same three force fields under the same names, and a plugin
  may fill it besides, a step being the one's it was put down as. The RDKit plugin fills it: each entry minimised in MMFF94
  (or MMFF94s, or UFF, as the step asks; where MMFF has no parameters,
  UFF in its place, or the entry refused, as the step's *Where MMFF has no
  parameters* says - UFF unless chosen otherwise; refused, said, where
  neither has), its restraints held by
  RDKit's own constraints as the entry record states them:
  - a distance by RDKit's distance constraint, ½ k d², the record's k as
    it is (kcal mol⁻¹ Å⁻²);
  - a dihedral by RDKit's torsion constraint, which is k (the angle off in
    degrees)², so the record's k times ½ (π/180)² (`TORSION_K`); both go
    the shorter way round;
  - atoms fixed as RDKit's fixed points.

  Nothing between the molecule's parts is left out. It takes at most the
  steps the step gives, 2000 unless set (`STEPS`, the conformer search's
  own), and an entry that does not converge in them goes out of *Failed*,
  saying so. Its energy is the force field's own at the places reached,
  the restraints' not in it. How far it missed what its restraints hold -
  the largest distance miss, in Å, and the largest torsion miss, in
  degrees - comes back as results on the molecule (*Restraints*:
  `restraint-distance-missed`, `restraint-torsion-missed`, the ids any doer of
  the step gives them by, Meno too, so that a table has them in one column),
  so a strength set too weak shows rather than passing in silence. Each energy
  law is tested against energies worked by hand, across ±180° for a
  dihedral (`meno-plugins/tests/test_plugin_rdkit.py`). Asked to start *where its restraints were
  first held*, it starts from the entry's `start`, which Meno writes on its
  result from where the entry stood as it came, the first time (case F's
  rounds each start from the geometry before the first, WORKFLOWS-FOUNDATION.md
  F15). Its conformer search holds the restraints wired into a
  *Conformers* step's *Restraints* input too - where its manifest says
  so for *Conformers* (`restraints`: `distance`, `dihedral`; a plugin
  that says none is refused them, in words, before anything is sent) - as
  each conformer is optimised, where the molecule has no metal (a metal's own
  holds are not yet combined with them); none fixed, since a search moves
  every atom. Either refusal is in words, before anything is embedded. Its
  *Held* row says the largest miss over the conformers it kept. A
  distance held is embedded at its value too (`held_bounds`): laid where
  ETKDG lays a molecule's parts, an acid and its base were left apart -
  pyridine's BH3 17 Å off at any strength - and embedded at it they hold
  within 0.02 Å at 239 kcal mol⁻¹ Å⁻² and within 0.01 Å at 500, over
  eight acid–base pairs (`scripts/calc/measure_restraint_strengths.py`
  measures it again). A coordination bond that a
  distance restraint holds - case F's acid held at its base at a factor
  of their van der Waals radii - is held by that restraint alone: the
  force field has no bond for it, so the acid and the base are each as
  their own hydrogens make them (H3N→BH3 held at 3.21 Å comes out as NH3
  and BH3 that far apart). From RDKit plugin 0.1.15.
- **A coordination bond is RDKit's dative bond, taking no hydrogen.** A
  drawn dative arrow or coordination bond (a MOL block's type 9), or a
  plugin entry's bond marked `coordination`, is read as RDKit's dative
  bond, from the atom that lends its pair - never as a covalent single.
  RDKit counts a dative bond in its acceptor's valence, so a plain B drawn
  H3N→BH3 was given two hydrogens, where Meno counts three: the molecule
  in 3D came out H3N→BH2 (RDKit plugin to 0.1.11). Its acceptor, not a
  metal, is given the hydrogens Meno counts, the dative bond taking none
  (`acceptors_as_drawn`), from 0.1.12. A metal acceptor keeps its ligands'
  hydrogens as they are (cisplatin drawn with arrows: six).
- **A group-13 adduct is held in its dipolar form inside RDKit.** RDKit
  cannot hold a dative bond to a full group-13 acceptor: B, Al, Ga, In or
  Tl, neutral, with three bonds besides. So such a bond, from a donor that
  can carry a charge (N, P, As, O, S, Se or a halogen), neutral, is held
  inside RDKit as a single bond, the donor +1 and the acceptor −1
  (`dipolar_adducts`). The total charge and the electrons are the same as
  drawn. Every op reads a drawn adduct so (`read`, `drawing_of_parts`):
  *Check structures* keeps it as drawn - Meno's own rule marks no atom
  of it as having too many bonds, an arrow or a plain line alike
  (EDITOR-2D.md) - and *Descriptors* works it out, drawn or in 3D. What
  the plugin writes of the molecule is of that form, the same molecule
  written as RDKit holds it: its SMILES and the keys made from it
  ([NH3+][BH3-] for H3N→BH3), the SMILES of its stereoisomers, and
  *Descriptors*' values (its weight the same either way). What it gives
  back as a structure is as drawn: a conformer's atoms carry the charges
  drawn (`drawn_charge`), and each drawing its `stereoisomers` makes carries the
  arrow and the charges drawn (`as_drawn`). The force field's energies are for that form, and *How it was made*
  says so: "N→B computed as a single bond, N+ and B−" (or, for several,
  "N→B, O→B computed as single bonds, each donor + and acceptor −").
  H3N→BH3, Me3N→AlCl3, the BF3 adducts of an ether and a ketone, and
  Al2Cl6 drawn with its bridges as arrows are each made, with all their
  atoms. A coordination bond to a main-group acceptor that cannot be held
  so is refused in words, naming the reason: an acceptor not of group 13,
  a charged acceptor or donor, a donor that cannot carry the charge, or
  two such bonds onto one acceptor. From RDKit plugin 0.1.15.
- **What a metal complex is held to is Meno's** (lib/chem/metalHolds; the
  plugin boundary, 2026-10-31): its metals' bonds at their covalent
  lengths, an η ring's atoms 0.15 Å beyond theirs (0.5 Å at a metal of the
  p block; a main-group metal is held where it has such a ring, and
  otherwise not), its ligands kept apart,
  which four-coordinate metals are square planar, its bridging halides'
  angles and a square-planar metal's trans pairs held as embedded, a
  metal's hydrides, and which lighter metal stands in where the force
  field has no type for one - all worked out by Meno and sent with
  `conformers` as `holds`, for a plugin that fills the role to hold as
  given. Which of what was made are kept is Meno's too (`keptMade`,
  below). The RDKit plugin does not take `holds` yet: it holds a complex
  by its own copy of these rules, which gives the same holds but at a d10
  metal and a metal's hydrides (below), and drops those under a floor
  itself. Its copy goes when it takes Meno's.
- **Which axes are held in 3D is Meno's.** The axes a drawing states, as
  Meno reads them from its wedges (perception/stereo/from2d) - a biaryl's -
  go with `conformers` and `stereoisomers` as `axes`, beside the structure,
  never in a stereoisomer's configuration: each by the block's atoms
  (from 0), the two `atoms` it turns about, a neighbour of each (`refs`)
  and its `sense`, the sign of the torsion refs[0]-atoms[0]-atoms[1]-refs[1]
  (perception/stereo/configuration `ConfiguredAxis`); none is sent where the
  drawing states none, and a mirror image or a part asked of alone goes
  with its own (chem/make3d `axesBeside`). A plugin that fills the role
  holds those as given, and no other axis its toolkit reads from the
  block's wedges; given none - by a Meno that sends none - it holds none.
  An allene's axis, its ends not bonded, is not held, and is chosen among
  the embeddings by its sense, as before (WORKFLOWS.md, *Stereoisomers is
  Meno's*). The RDKit plugin holds Meno's axes from its version after
  0.1.26 (`axes_given`); before, it held each axis RDKit read from the
  block's wedges.
- **A metal's ligands are kept apart, where that is sound.** While a
  metal complex is embedded and optimised, two atoms bonded to its metal,
  of different ligands, are held at least a floor's angle apart, so that
  its ligands do not pile up: ETKDG knows no angle at a metal, and without
  one the seven fluorides of [ZrF7]3- came out 33 degrees apart, the
  halides of OsCl4Br4 25. The floor goes by how many atoms are bonded to
  the metal, and its source is geometry - each sits below the narrowest
  angle between neighbours of the ideal polyhedra it is for:

  | Atoms bonded | Floor | Narrowest ideal polyhedra |
  |---|---|---|
  | 2 to 6 | 75° (`FLOORS`) | trigonal prism with equal edges, 2 asin(√(3/7)) = 81.8°; octahedron, square plane, trigonal bipyramid, square pyramid, 90° |
  | 7 to 12 | 60° (`FLOORS`) | pentagonal bipyramid, 72° (360°/5); icosahedron, 63.4° (arctan 2). No common polyhedron of 10 or 11 points was worked out: there the margin rests on the icosahedron alone, 3.4° |
  | more | none | |

  Only between point donors:
  - none at a metal with a ligand bound through atoms side by side (eta),
    whose atoms spread round where it sits: Cp2TiCl2's Cp carbon and Cl
    come near 76 degrees, a Zeise-type alkene's carbon and its cis Cl near
    71. Its own holds keep the other ligands off it (*η*, WORKSPACE.md);
  - never between two atoms of one ligand, whose own bonds set its bite
    (en on a lanthanide bites about 65 degrees);
  - nor for a hydride, which may sit closer to another (cis H-M-H).

  The metal's row on the chip says which floor held, or that none did and
  why. In Meno's holds, a metal's hydrogens its file gives it past its
  bonds (a hydride written as a valence) count among its atoms bonded,
  and are held at their covalent length from it; the RDKit plugin's own
  copy does not hold them yet.
- **Which of what was made are kept is Meno's** (`keptMade`, lib/chem/
  metalHolds), on the page, in a *Conformers* step on structures drawn,
  and in a search Meno tells how many to try: a conformer is set aside,
  and counted on a row of Meno's own, *Set aside*, after the search's
  rows, with the worst of each reason, where
  - two ligands came out closer than its floor by more than five degrees
    (`FLOOR_SLACK`) - the holds give up to two, measured on complexes
    pressed against the 60° floor: it sat in a well of the force field the
    hold could not pull it out of. [OsCl6]2-, with Fe standing in, gave
    one 87.7 kcal/mol above the octahedron with two Cl 62 degrees apart;
  - two heavy atoms of one part, neither bonded to the other nor both to
    one atom, came nearer than 0.65 of their van der Waals contact
    (`CONTACT_FLOOR`) - two parts of it run into one another: of normal
    molecules none was seen under 0.69, of Cp2ZrCl2 one Cl 1.16 Å from a
    ring carbon;
  - a metal's bond to a point donor came out more than 0.15 of its length
    from it (`METAL_BOND_OFF`) - a bond the hold lost: of Pd(PPh3)4 made
    300 times, 47 had a phosphine pulled off or into the metal.

  Where none is left, it is refused, saying which. The search's own rows
  are left as it wrote them - the RDKit plugin's *Dropped* row for those
  it drops under a floor itself, until it takes Meno's holds - and none of
  their words are read. In a workflow's step, Meno's row goes with each
  conformer kept, in how it was made; a program's populations are of all
  it made, so where Meno set any aside they are not carried, and each
  kept conformer's degeneracy is.
- **Four-coordinate metals are square planar, or not, by their d
  electrons** (`metalGeometries`): the d count is the metal's group less
  its oxidation state - its charge and one for each anionic donor (a
  halide, an aryl, an amide's N), a dative bond's donor neutral whatever
  its charge says, a phosphine, an amine or a carbonyl's C drawn [C-]#[O+]
  neutral, a halide between metals one anion shared by its plain lines
  ([PdCl(PMe3)(μ-Cl)]2 is Pd(II)). d8 (Pd(II), Pt(II), Ni(II), Au(III)) is held square planar, as
  UFF types it; d10 (Pd(0), Pt(0), Ni(0), Zn(II)) is not: Pd(PPh3)4 and
  Ni(CO)4, which UFF types square planar for want of a tetrahedral type,
  are not held so in Meno's holds (2026-11-04). The RDKit plugin's own
  copy of the rules still holds them square planar, until it takes
  Meno's. An ammine drawn as N alone reads as
  an amide, as its valence gives it hydrogens, so cisplatin drawn so has
  no count to be sure of, and is left as UFF types it. Embedding a d8
  metal square planar from the first, and keeping a chelate's two ends
  cis, are not done yet.
- **A structure of more than one part - a salt, a mixture - has its parts
  set side by side** (Workspace/chem/partsApart): each part turned as in
  the first conformer, and set along x, largest first, the gap between the
  two atoms that face each other the sum of their van der Waals radii.
  Each part is embedded where the others are and optimised with nothing
  between parts counted, so that they lay on one another - a salt's two
  ions at 0.00 Å; where they lie against each other is no result of the
  method, and the *Parts* row says so (2026-11-04).

  Before (RDKit plugin 0.1.4 to 0.1.7, from 2026-10-17), one floor of 75°
  held at every metal, between every two of its atoms not joined within
  two bonds otherwise. It held 75° where real structures go under it -
  seven- to twelve-coordinate metals ([ZrF7]3- came out at 73°, held,
  where a pentagonal bipyramid's neighbours are 72° apart), and a
  chelate's ends three bonds apart on a large metal - and it held atoms it
  had no reason to: a Zeise-type complex's alkene carbon and cis Cl, and a
  cis dihydride's hydrides, though there the force field's own angles
  stayed above it (77° and 88° here, as now).
- **Where a lighter metal stands in, or eta rings are held, that model's
  energies are given as the model's.** Where UFF has no type for a metal
  and a lighter one of its group stands in, or a ring bound through its
  atoms is held over its metal, UFF's energies of that model are not the
  molecule's, so none are given as its energies and no populations come of
  them. They are what the shapes were optimised in, and come back as the
  model's (`modelEnergies`), the model said once in the line that says how
  they were made ("modelled: Fe for Os"; "modelled: Ti for Zr, the η rings
  held"; "modelled: the η rings held"). Meno's own page orders the
  conformers by them, lowest first, and says so on that line ("ordered by
  the model's energies"): [OsCl6]2-'s first is then its octahedron.
- **What a plugin made says how it was made**, in its own words, as rows
  to show: RDKit's conformers carry their embedding, force field, how many
  were kept and RDKit's version (`how`), kept with the molecule and shown
  when its chip is opened (the maintainer, 2026-10-07).
- **RDKit's conformers come back as RDKit made them** (the maintainer,
  2026-10-30; the plugin boundary, 2026-10-31): every one embedded and
  optimised, in the order RDKit embedded them, each with its energy - none
  taken for another, laid over another, renumbered or ranked - for Meno's
  own page and for a workflow's *Conformers* step alike. Which are the
  same, which comes first and how they lie over each other are Meno's
  (WORKSPACE.md, *The page's conformers*; a workflow's *Remove duplicates* and
  *Rank*). Each stereoisomer is made as it is asked for. Of two
  enantiomers, which one Meno's own page makes and which it gives as that
  one's mirror image is Meno's (Workspace/chem/pageMirror): the one whose
  identity with its configuration comes first is asked for, and the
  other's conformers are its reflections, each checked to have the
  configuration asked for (one that has not is asked for itself). So a
  molecule with one shape can come back as many frames of it: [OsCl6]2-,
  ten embeddings sought, gives ten, its octahedron and eight relabellings
  of it, and one with two ligands under the floor, which Meno sets aside
  (lib/chem/metalHolds `keptMade`); the page keeps one, and a
  *Remove duplicates* step after a workflow's *Conformers* keeps one. Where it
  embedded from random coordinates (an η complex, or a crowded cage that
  would not embed otherwise), its *Embedded* row says so.

## Versions

(The maintainer, 2026-10-16.) A manifest's `version` is **always the plugin's own**, semver (`major.minor.patch`), bumped whenever the plugin's files change. What the plugin wraps - a program or a library - is `uses`, `[{name, version}]`, each the version its lock or pin fixes: a pip lock's `name==version`, a pixi lock's package, the commit a git pin names, or a download's own file name. `src/lib/plugins/versions.test.ts` holds each to its lock or pin, so the two cannot drift; a plugin that wraps a program the chemist installs (ORCA, Gaussian) declares none, and Settings shows the version of the program found.

Settings › Plugins shows the plugin's version, and below it *Uses cclib 1.9rc1* where it declares what it uses. A worker's `ready` event keeps saying the version of what it ran (xtb's, cclib's), which results record as where they came from ("xtb 6.7.1") - that is provenance, and not the manifest's `version`.

On update: nothing keys on `version`. An environment is set up again only by its lock's hash, its Python and its files (`stamps`, `lib/pyEnv`), a fetched program by its pinned file and SHA-256, and what is learned of a computer (the render's device timing) by the devices' names and the program's version - so a plugin's version changing, as these did once, re-fetches and wipes nothing.

## Depends

A plugin may use other plugins, as a library uses libraries (the maintainer, 2026-10-31): its manifest's `depends` says which, each by its id, with the versions of it it works with, and what of it is used - only what that plugin declares in its own manifest (its programs, and its interfaces), never its files. Meno keeps each one's presence and version, and never what it does: core names no plugin and no program (`lib/plugins/depends`).

- **Versions** are written `>=A <B`, each of three numbers, B after A - always bounded above, an interface's too, so that a plugin's next major is never taken on trust (2026-11-01; before, `>=A` alone was taken too); nothing else is taken - no caret, no "or" - so that what a 0.x version takes is never misread. A plugin's version is compared by its numbers (0.1.10 after 0.1.9).
- **Refused** - not offered at all - is a plugin that uses a program, an interface or a kind of file that a plugin it uses does not declare, or whose step takes a kind of file that is none of its own, none of Meno's, and none it says it uses; and every plugin of a circle (a uses b, b uses a), named, which could be set up in no order. One that uses a plugin refused is refused in turn. One that uses a plugin Meno does not know yet - not got from the plugins online - is not refused: that plugin is missing, as one not added is (*Optional*, *Stopped*, below), and what is used of it is checked once it is got (2026-11-05): one got later that does not declare what is used of it refuses the plugin then, as any is refused. A plugin not in place is named as the plugins online name it, or by its id where they do not list it - so an id written wrong in `depends` stays named so, the plugin stopped while it is needed, inert while it is used only for some of its work.
- **Optional** is one only some of its work needs (`optional: true`): the ORCA interface's xTB, for its xTB methods alone. It is not set up with it, and missing it stops nothing: a job that needs its program is refused, saying so ("Needs xTB, which is not added."), and the plugin's other steps run as ever. There, it is kept as one it needs is: never taken away unasked while it is used, and of a version it does not work with, the plugin is stopped - unless it uses that one for no program and no interface, for its kinds of file alone (below).
- **Adding** a plugin sets up first those it needs - not those it uses only for some of its work - that are not added, each before any that uses it, all asked of the network in one question - each one's own words under its name ("Set up the ORCA interface, with xTB?"); a yes allows each of them, a no sets none up. Where one it uses cannot be set up, neither is it, saying which. One it needs that is not in place yet is got first from the plugins online, of a version it works with - and so on, for each that one needs in turn - then set up with it (2026-11-06); where the plugins online offer none of it, or none of a version it works with, the plugin is not added, saying so. A plugin it uses only for some of its work is never got with it.
- **Taking away** a plugin another added uses is never done alone: Settings asks ("Remove xTB?" - "ORCA interface uses it. Removing xTB removes it too." - *Remove both*), and those that use it go first, their jobs asked about as its own are; asked to take it away alone otherwise, Meno takes none away, saying why ("xTB was not removed: ORCA interface uses it.").
- **Stopped** is a plugin added that a plugin it needs is not added for, or one it uses - optionally or not - added of a version it does not work with, or with an interface it uses of a version it does not work with ("Needs Blender's preset interface from 1.0.0 to before 2.0.0; 2.0.0 is added"): Settings says so on it ("Stopped: needs xTB, which is not added."), and its steps run nothing, saying the same ("ORCA interface is stopped. Needs xTB from 0.1.4 to before 0.2.0; 0.2.0 is added."); a job of it that would run that plugin's program is refused by the backend too, reading that plugin's version from its own folder, never from what the job's spec says ("orca needs xTB >=0.1.4 <0.2.0; 0.2.0 is here").
- **A kind of file of another's** that a step takes (`kinds`: Multiwfn's NCI, the Gaussian interface's formatted checkpoint) is taken only while that plugin is added, of a version it works with; used for some of its work, as Multiwfn uses it, it stops nothing - not added, or of a version it does not work with: an entry read from such a file is given none, and Settings says why on the plugin ("Gaussian formatted checkpoint is not taken: Needs Gaussian interface from 0.4.0 to before 1.0.0; 1.2.0 is added.").
- **Settings** shows, on each plugin, the plugins it uses with their versions and the interfaces of each it uses ("Uses the plugin xTB, from 0.1.4 to before 0.2.0, for some steps, where it is added.") and those that use it ("Used by ORCA interface."); on a plugin that brings presets, what it brings, and to which ("For Blender: 12 looks, 2 studios and 8 motions.").
- **One that runs nothing** - a plugin that brings presets - uses another as any plugin does: that one is set up first as it is added, asked of the network in one question ("Add Film looks and motions, with Blender?"), and it is taken away with that one.
- **Asked once** for several, a set-up is not asked again for what it fetches having grown; but where Meno went offline since, or that leave was withdrawn, it is asked - or refused - as anything that uses the network is; and a question it did not ask then (a file found changed since) is asked as ever.

## Interfaces

A plugin may declare interfaces (2026-11-01), for other plugins to use it through: its manifest's `interfaces`, each an id and a version (`{"id": "preset", "version": "1.0.0"}`) - semver, a field added a minor, a meaning changed a major. Another uses one in the `depends` entry of that plugin, with the versions of it it works with (`"interfaces": [{"id": "preset", "versions": ">=1.0.0 <2.0.0"}]`), as it says the versions of the plugin itself; an entry may use interfaces alone, and no program. What an interface is - what is handed through it, and how the plugin that declares it takes it - is that plugin's, written down beside it (Blender's: meno-plugins/docs/blender-presets.md); Meno checks only that both say the same id, and that the versions meet (*Depends*: refused, stopped), and hands over what is to be handed, unread. Core names no interface.

## Presets

A plugin may bring another plugin presets through that one's interface (2026-11-01; the Blender plugin split in two, the maintainer, 2026-10-31): its manifest's `presets` - looks, studios and motions, each with the file the plugin it is for runs for it - and nothing else. It runs nothing: no environment, no worker, no step, no role. Meno reads its manifest alone, never its files.

| Field | Meaning |
|---|---|
| `interface` | The interface it brings them through: one its `depends` uses, of exactly one plugin - the one they are for. |
| `looks` | Each as a render role declares a look (*Looks*, below), with its `file`. |
| `studios` | Each `{id, label, description?, file, fixed?}`: a scene a render is made in. `asked` is the card's plain scene, and no studio's id. `fixed`, as a motion's (*Motions*): what the studio is made with whatever was chosen - a studio that is itself the background fixes the renderer's background - shown on the card as that one choice, said, with why beneath it. |
| `motions` | Each as a render role declares a motion (*Motions*, below), with its `file`. |
| `files` | The files those share, each a path in its folder. |
| `options` | Its options, in the general form (`lib/options`), each `when` it says - of its own options, or the card's `look`, `studio` or `motion`. |

A `file` is a file's name in the plugin's folder - letters, digits, dots, hyphens and underscores, beginning with a letter or a digit; no folder, as Meno carries only the files of a plugin's folder itself; never its manifest or its worker, in any case; at most 64 files, all told. Any item not as it must be, and the plugin is none.

- **Offered** on the Render card (docs/RENDER.md, *Presets*) only while the plugin is added, not stopped, and the plugin chosen to render is the one they are for: its looks after Meno's and the renderer's own, its motions after Meno's and the renderer's, its studios as a choice of the Scene, *Studio* ("As asked" first). An id offered already - Meno's, the renderer's, or an earlier plugin's - is not offered again. Its options are shown only while one of its looks, studios or motions is chosen, each `when` it says, in the part of the card it says.
- **Handed** to the renderer as a render's entry's `presets`: one item for each plugin whose presets are chosen, `{interface, from, look?, studio?, motion?, values}` - each chosen one's id and file, and its options' values, only those it declares. Where the look or the motion is one of them, the entry says the canvas's look (`meno`) and no `motion` in its place; `mode` stays.
- **Copied** by the backend, unread, into the job's work folder: every file the plugin's `presets` names, in `presets/<its id>/` - the job's ask names the plugins (`presets`), and the backend works out again, from the plugins' own folders, that each uses the job's plugin through an interface that plugin declares, both of versions it works with, and that each file is a file in its folder, by no link (`src-tauri/src/jobs.rs` `presets_given`); its runner checks the same. A job's own file is never in `presets/`. What is copied is never listed among the job's files: neither kept as a raw output nor saved in a workspace. In a workflow, the version of each plugin a Render step's look and studio are of is part of its key.
- **Not offered any more** - a choice remembered from a render before, of a plugin taken away or stopped since - is said on the card in a line, by name, with the plugin and why ("Chalk is a look of Tool looks, which is not added: the first look is used."), and the first is used for that render. A Render step set to one is refused before it runs ("This look is not offered by any added plugin"); never the first used in its place, unsaid. A Render step's preset options are each plugin's defaults.

## Looks

A render plugin declares its looks in its role's `looks`, each as an object; Meno keeps no list of them (docs/RENDER.md):

| Field | Meaning |
|---|---|
| `id` | The look's id: lowercase letters, digits and hyphens. `meno` is the canvas's look, and `glossy`, `matte`, `glass`, `metal`, `cartoon` and `lineart` are Meno's own looks made of its parts alone (docs/RENDER.md): no manifest declares them, and a declared look of one of those ids is not offered twice. A renderer's own looks are those it makes with materials and light of its own (`own`); a bundle of Meno's parts alone is Meno's to offer, not a plugin's (the boundary, 2026-10-31). |
| `label` | What the Look choice calls it. |
| `description` | A short sentence saying what it is: one of more than 300 characters ends at its last whole word before that, with an ellipsis. |
| `parts` | A bundle of Meno's own parts, each optional: `molecules` (`meno`, `glossy`, `metal`, `glass`, `matte`, `clay`, `white`) and `surfaces` (`meno`, `glass`, `glossy`, `matte`) - what the scene's file is written with; `shading` (`lit`, `toon`) and `band`; `outlines` (`none`, `thin`, `outer`, `mixed`), `outline` (width) and `outline_colour`; `sticks` (`shown`, `stopped`), where a look sees through. Those left out are the plain ones. |
| `own` | `true` for a look the plugin makes with materials and light of its own: the molecules are left as the scene's file has them, and the plugin is sent the look's id. |
| `seeThrough` | `true` where what is inside a ball shows: the card then offers where the sticks stop. |

The options that adjust a look are the role's own, each shown `when` its look is chosen (`when: {id: "look", in: [...]}`). An option may be shown by any of the card's own options so, and by whether a picture or a film is made - `when: {id: "kind", in: ["film"]}` for an option of a film alone; core names none of a plugin's options. The card offers the canvas's look and then those the added render plugins declare, in their order. A plugin that adds a look changes no line of core.

## Motions

A render plugin declares the motions it makes of a film in its role's `motions`, each as an object; Meno keeps no list of them (docs/RENDER.md, *Motions a renderer makes*):

| Field | Meaning |
|---|---|
| `id` | The motion's id: lowercase letters, digits and hyphens; none of Meno's own (`turn`, `frames`, `vibration`, `several`). |
| `label` | What the card's *Moving* calls it. |
| `description` | A short sentence saying what it is: one of more than 300 characters ends at its last whole word before that, with an ellipsis. |
| `shortest` | How short a film of it can be and still be read, in seconds, from 0 to 600: `film`, a whole film's; `loop`, a Loop's, where that is longer; `change`, each change's, for a motion that changes one molecule into the next. Meno counts the changes - one fewer than the molecules, or as many in a Loop - and asks no film shorter (docs/RENDER.md, *How long a film can be*). |

| `fixed` | The choices it is always made with, whatever was chosen: each `{id, value, why}` - an option of the role's, or Render's own, its value, and why, which the card says under it (`"This motion is made with light traced"`). The card offers that choice alone (docs/RENDER.md, *The card's parts*). |

A motion that can be one of several in a film (docs/RENDER.md, *Several motions in one film*) says besides:

| Field | Meaning |
|---|---|
| `starts` | What its film begins with: `whole`, the molecule as Meno wrote it, at rest; `empty`, none of it; or `dark`, the molecule out of the dark - then it can only be a film's first. |
| `ends` | What its film ends with: `whole` or `empty`. |

Both, or neither: with one left out, or one amiss, the motion is a whole film's alone, as every motion was before these fields. They are read of a preset's motions (*Presets*), which have a file for the renderer to run; and only where the interface they are brought through is of version 1.1.0 or later, from which a renderer takes the entry's `steps`: each `{from, motion: {id, file}, molecule, next?, frames}`, in order, their frames adding up to the film's. The entry's `presets` then holds every plugin a motion is `from`, and none of them says a `motion`. Each motion begins with what the one before it ended with.

*Once or Loop* is Meno's, for every declared motion: the entry says it (`mode`: `once` or `loop`), and Meno counts a Loop's changes, and its `loop` length, by it.

The card offers Meno's own motions the molecules can make, then those the added render plugins declare, in their order. A film of a declared motion is written still, the molecules' atoms and bonds in the scene's extras, and the entry says the motion (`motion`). The options that adjust a motion are the role's own, each shown `when` its motion is chosen (`when: {id: "motion", in: [...]}`). A plugin that adds a motion changes no line of core.

## The boundary, kept by a test

Core knows no program and no plugin by name: what a plugin makes, reads or does it says in its manifest, and Meno learns it there. `src/lib/plugins/boundary.test.ts` keeps this. It reads the manifest and the worker of every bundled plugin, and looks through core's source (`src/` and `src-tauri/src`, the whole of each Rust file but the items it keeps for its tests) - its string literals, its regular expressions and the text of its pages (JSX); comments may say anything. It fails on:

- a word a plugin declares, where a literal is exactly that word: plugin ids, programs and what they provide, the files beside them and the variables they are given, looks, studios, motions, interfaces and the files a preset names, kinds of step, kinds of file read and written and their extensions, the files a step takes, a download's file;
- a name a plugin gives, as a word anywhere in a literal, whatever its case: its own name, its programs' as shown, what it uses, the program a kind of file is of and the marks it is told by ("ORCA's %maxcore" is found by "ORCA");
- an option a plugin declares, where core asks for an option of its id (`o.id === "grain"`, `options.grain`) that is none of Meno's own - a plugin's option says itself when it is shown (`when`);
- a key a plugin's worker says - dotted or hyphenated, `thermo.zpve`, `not-converged` - unless this document or WORKFLOWS-FOUNDATION.md defines it, as Meno's general form.

The words core legitimately owns are in the test's `ALLOWED` list, each with why (the kinds of step Meno defines, the materials of its scene file, an element's name); a new entry is a decision, made in a review.

Not yet within its reach, and so kept by review alone: text of a program's output that no plugin declares (headings, energy lines a pasted text is read for), and numbers or defaults core took from one plugin's program (a time limit, a sameness threshold). Each is to become the plugin's declaration, or core's own value stated as such - as a restraint's strength is, said by what each program measured holds with it (STRUCTURE-STEPS.md).

## When plugins run

**As built** (step 6, `lib/roles/worker.ts`): RDKit is a plugin, a folder
of its own (`meno-plugins/plugins/rdkit/`), its manifest saying the roles it
fills.

- **Setting it up.** Its environment (`plugin-rdkit`, from its lock, made
  by uv) is set up the first time a role it fills is needed - a
  structure in 3D, a step that asks it - asking first for the network. Once the
  chemist takes it away in *Plugins* it is not set up of itself again: a
  role it fills says to add it there (the maintainer, 2026-10-06).
- **Starting it.** Once set up, the worker starts the first time it is
  asked for, not when Meno starts. In practice that is as soon as a
  structure is drawn in 3D or a step asks for it, and for a plugin that
  looks names up as a name is typed, before it is sent, where the person
  has allowed it before, or where it goes out nowhere - a dictionary on
  this computer - in any case (EDITOR-2D.md, *A name looked up*); the drawing's own checks - too many
  bonds, R and S - are Meno's and start no plugin, nor does a SMILES
  typed, pasted or made by a step, which Meno reads itself. Its first
  import may take a while; up to 90 s is allowed.
- **Keeping it.** It is then kept while it is used. If it stops, the next
  request starts it again.
- **Stopped when unused** (the maintainer, 2026-10-13;
  `lib/plugins/idle.ts`). A worker that has gone 15 minutes unused is
  stopped, and started again when next needed, so that a plugin holding a
  large model does not keep its memory all day. Unused means:
  - no request unanswered: each request asked holds the clock, and the
    last one answered (or given up on) starts it again;
  - nothing heard from the worker: each line it says starts the clock
    again;
  - no job of its plugin waiting or running (`liveJobsOf`). A worker kept
    for a job is looked at again after another 15 minutes.

  The stop is no one's error: nothing waits on the worker, and nothing
  says it stopped. Settings, *Chemistry* says again that the plugin is
  set up and starts when something needs it, as before its first start.
  The next request waits for the worker to start, as a session's first
  request does: a role says "Starting RDKit…" meanwhile, and a file's
  reading or a step waits as on its first use.
- **The computer kept awake while it works** (2026-11-11;
  `lib/plugins/awake.ts`, backend `worker_awake`). A step a worker
  computes itself - conformers made on the page, in rounds, say - can take
  long, as a job can. A request still unanswered 10 s after it was asked
  keeps the computer awake, as a running job does, for every worker at
  once; once no worker is on such a request, it is let go 3 s later,
  unless a request comes meanwhile (the next round of a step). A quick
  request holds nothing. Settings, *Calculations*, "Keep the computer awake while
  calculations run" holds for this too: off, nothing is held. The page loaded anew -
  reloaded while a worker held it - lets go of what the page before held.
- **Held on a request.** A worker answers one request at a time. Its
  requests wait on Meno's side, in the order asked, and each is handed to
  the worker once the one before it is answered (`lib/plugins/queue.ts`);
  a request's time runs from its hand-over, not from when it was asked. A
  structure asked for in 3D while the worker makes conformers for a large
  molecule waits its turn and is not given up on, however long the making
  takes.
  If the request the worker is on is not answered in its time, that
  request fails and the worker is stopped; what waits is handed to a
  worker started in its place. A picture plugin loading its model for its
  first picture has five minutes; a picture after that, the model loaded,
  has a minute and a half: one is read in seconds, the slowest in about
  half a minute. The part that asked says *Reading the picture took too
  long, so nothing was read from it*, and the next picture starts the
  worker afresh, with the five minutes again for its model (`readByPlugin`
  in `ui/features/Workspace/utils/figures.ts`).
- **A second worker for what takes long.** A plugin's requests that can
  take long - conformers and stereoisomers searched, a step its worker
  computes itself - are asked of a second worker, the same program, started
  the first time one is asked; all else is asked of the first. A structure
  made in 3D while conformers are made for a large molecule is answered at
  once, by the first. Each worker answers its own requests in the order asked,
  but for a search's rounds after its first: those give way to what
  another 3D structure asks before its first picture - its stereoisomers,
  its first look or first round - which goes before them. Where such a
  round is on the worker, the worker is stopped and started again, and the
  round is asked again after, the same request: the same draw, so the same
  conformers (`lib/plugins/queue.ts`). It is asked again a moment after the
  last of those is answered, so that the next of them - the first look after
  the stereoisomers, the first round after the look - goes before it
  without the worker stopped again. The plugin says
  which of its requests take long in its manifest (`long`); one that does
  not say is taken to be as Meno's own table has it (`lib/plugins/long.ts`).
  A plugin whose requests are all of one kind - one that fills no role but
  those that take long and reads and writes no file, or one whose requests
  none take long - keeps one worker, so that what it loads is never loaded
  twice. The second worker is stopped once unused for 5 minutes, sooner
  than the first, as it holds more while it lives; its plugin's jobs do not
  keep it. Nothing on the page says which worker is on what.
- **Let go of.** A request can be let go of by what asked it: Stop on a 3D
  structure being made, or on an atom map's 3D structures, lets go of what
  that making asked and nothing else. A request let go of while it waits
  is taken out of the queue; one let go of while the worker is on it stops
  that worker, and what waits is handed to one started in its place - on
  the network's record, where it was on the network, as stopped by the
  person, not as failed (docs/ARCHITECTURE.md). A
  worker that stops of itself fails the request it was on and those
  waiting, each saying the plugin stopped; the next request starts it
  afresh.
- **In Settings.** *Plugins* lists it with the others, to add or take
  away. *Chemistry* says whether it is running, set up and to start when
  a structure is drawn, not set up, or taken away; it and *Molecules in
  3D* say who fills each of their roles, a choice where more than one
  plugin fills it (`plugins.roles` in the settings).
- **Its name is the plugin's.** What Meno says while it sets up or starts
  - "Setting up RDKit…" - and the consent it asks for take the plugin's
  name and description from its manifest; no code of Meno's names it.

The calculation readers start the same way, on first use, and are stopped
the same way: unused for 15 minutes, taken away, or when Meno quits. Every plugin's environment is
named for it, `plugin-<id>` (the maintainer, 2026-10-06); those made before
under other names are left where they were.

**One worker for each plugin** (2026-10-10, `lib/plugins/process.ts`):
whatever asks it first - a role it fills, a file it reads or writes, a
step it does - starts its one process, and all of them ask that one, each
through a client of its own that shares the process's question ids, so
that each hears only its own answers - and a second process for what
takes long, where the plugin asks for both kinds (*A second worker for
what takes long*, above). The clients are the plugin's, kept
until it is taken away: a request asked of one waits in the worker's queue
on Meno's side, so it outlives a worker stopped and started again under
it. Before, RDKit could run twice: once
for its roles, once for its steps. Meno's backend lets a plugin's
`worker.py` run only in that plugin's own environment.

**As planned, the same for every plugin** (the maintainer, 2026-10-06:
no plugin is kept running ahead of need):

- **Set up** the first time something needs it, asking first for the
  network. The consent names every host the set-up contacts, and the
  set-up - and the fetch of its files besides - may reach those hosts
  alone: Meno's proxy refuses any other (docs/ARCHITECTURE.md, *The
  network*).
- **Started** the first time it is asked for. Nothing starts with Meno.
- **Kept** while it is used, and started again if it stops.
- **Stopped** when it has gone 15 minutes unused (the maintainer,
  2026-10-13), when it is taken away, or when Meno quits.

RDKit is an ordinary plugin. It is in use all day only because, by
default, it fills the core roles, structures in 3D among them. A core role
with no plugin installed says what to add, as reading an output with no
reader does today.

## Two faces of a role

Every role has the same contract wherever it is used:

- **Directly** - a menu command, Settings, opening a file;
- **as a step in a workflow** - its input and output in Meno's forms, so
  that steps join. A fingerprint feeds a similarity search; a conformer
  set feeds a calculation; an output is read back.

A plugin that fills a role that is also a kind of step fills that step in
workflows on the page as well as a command (Meno defines the kinds of
step, plugins fill them: WORKFLOWS.md, planned). This is what PURPOSE.md asks for: a procedure that combines
several methods and outside tools, that can be read, rearranged and run
again.

## The contract

The same for every plugin and for Meno's own parts:

- **Known by its id.** It also has a version and a shown name. What a
  plugin gave - results, files - keeps the id and the version. The name is
  looked up only to show it.
- **It says it is ready, and its version**, in its first line:
  `{"event": "ready", "version": "..."}` - the version of what it brings,
  as it runs, which what it gives keeps. (`ping`, never sent, is gone:
  2026-10-10.)
- **Requests, one a line - `{id, op, ...}` - one answer each - `{id, ok,
  result}`, or `{id, ok: false, error}`, an error an answer:**
  - `read {kind, name, text}`, `ask {kind, key, name, text, grid}` (a
    promise, with the grid Meno lays values about the molecule on, where
    it has one to give - `{origin, axes, counts}` in ångströms, as a
    grid's are: a reader that works values out works them out there and
    lays no grid of its own - WORKSPACE.md, *Surfaces*), `write
    {kind, name, molecules, options}` (answered `{text}`) - the file
    roles - and `probe {kind, name, head}` (answered `{yes}`) - whether a
    file is of a kind it registered (FILE-IO.md); of a kind that is
    bytes, `read {kind, name, bytes}` and `probe {kind, name, bytes}`
    (*A kind that is bytes*);
  - for *Talking with a model*, `converse {told, said, tools, options,
    stream, key}` (answered `{text, calls?, keep?}`: its words, plain text;
    the tools it calls, `{tool, args?}`; and what it keeps of the reply -
    its service's own record of it, opaque to Meno, given back with what
    was said and never saved), `key` added by the backend alone
    (CONVERSATIONS.md, *Talking through a plugin*). `tools` lists the
    tools the conversation may call, each `{name, does, takes}`: its name;
    what it does, when to use it and when another, naming every argument
    it takes; and the form of its arguments, a JSON Schema of an object
    (`type`, `properties`, `required`, `additionalProperties: false`;
    each argument `string`, `integer`, `number`, `boolean`, `object` - a
    place, `{x, y}`, as `move`'s `by` and words' `at` - or `array` - a
    list, its members' form in `items`, as `change`'s `ids` - perhaps with
    `enum`, `minimum`, `maximum`, `maxLength`, `minItems`, `maxItems` or
    `description`). `put`'s `what` and `change`'s `command` list every
    command in an `enum`: `put` an arrow between atoms, an electron arrow,
    words, a 3D structure and a structure from a figure among them, `change`'s `number` and, in `set`, a colour, a
    highlight, an arrow's `kind`, `heads`, `head`, `line` and `dash`, and
    words' `text`, each with the words its menu offers as its `enum`. The plugin passes `takes` on to its service as the
    tool's input form where the service takes one; one that does not still
    works, `does` naming the arguments too. Meno checks every argument
    against the form itself, whatever the plugin sent, and refuses in words
    what is not of it (CONVERSATIONS.md, *Seven tools, one table of
    commands*). With `stream: true`,
    its words may be sent as they come, before its answer, each part a
    line of its own - `{id, partial: "..."}`, the words that part says on
    from the last, plain text - and its answer then still holds them all.
    Meno waits for the answer from each part again: a part may be empty,
    to say the reply is still coming while the model says nothing. A part
    is no answer: a line with `ok` is - an error too, after which Meno
    keeps the words that came and says the reply broke off. Sending parts
    is the plugin's to do or not: a request without `stream`, or a plugin
    that sends none, is answered whole, and the reply shown whole.
    A tool's row in `said` may carry a picture - `look`'s, `picture:
    {type: "image/png", data, width, height}`, its PNG as base64 - only
    to a plugin whose role says `pictures: true` (*Roles*, above): it
    gives it to its model as an image, with that row's answer; a plugin
    that does not say so is never offered `look`, and is sent no picture;
  - for *A structure found by its name*, `find_name {name, most, unasked}` (answered
    `{found, more}` - at most `most` compounds the database holds under
    exactly that name, in its own order, each `{id, page, title, smiles,
    formula, charge, centres, doubleBonds, parts}`: its id as it writes it,
    its page there (https, on a host the plugin names), what it calls it,
    its SMILES with configurations and isotopes, its formula and charge,
    its stereocentres and stereo double bonds, each `{defined, undefined}`,
    and its covalently bound parts; and how many more it has - or
    `{none: true}`, or `{error}` in its words). `unasked`, always true, asks
    the plugin to say beside `found` and `more` which entries under the name
    it could not look up now - a service it needs for them did not answer,
    say: `unasked: [{id, title}]`, empty where none was left out. Only an
    answer known to be whole is kept by Meno, `{none: true}` or one whose
    `unasked` is empty; one with some is offered in rows, never drawn at once,
    and says how many ("1 more could not be looked up now"). A plugin that does
    not know the field ignores it and answers without it, as before: what it
    found is drawn or offered as ever, and never kept, as Meno cannot tell
    whether any was left out. A plugin gives the field only where asked
    for it: a Meno made before it refuses an answer that has it. With nothing
    found and some not looked up, the answer is an `{error}`, never
    `{none: true}`. In place of `smiles`, a
    MOL block (`molblock`, at most 200 000 characters), where the
    database gives a drawing; one of the two, never both. And a plugin
    whose database gives the structure alone may give only `{id, page,
    title, smiles}` or `{id, page, title, molblock}` - none of formula,
    charge, centres, doubleBonds or parts: Meno works them out itself
    from the structure, as it reads them to check a database's
    (`chem/foundWorkedOut`): its formula and charge as Meno reads its
    drawing, its parts, and its stereocentres and stereo double bonds by
    Meno's own candidates, open only where the choice changes the
    compound - a run of cumulated double bonds once, as InChI counts it:
    an allene's axis with the stereocentres, an odd run's cis or trans
    with the double bonds. A SMILES given alone is read for that by
    Meno's own reader and drawn by its engine, as one pasted is
    (`nameLookupRun` `MENO_WORK_OUT`): no plugin is asked; where Meno does
    not read it, the compound's row says its title and id alone. Some of the five given and not all, and the record is refused.
    A record of either form may say `configurationDiffers: true`, and
    never false: the name's entries of this one compound contradict each
    other's configuration, and nothing in the database tells which of
    them is meant. Every entry of that compound under the name says it,
    and its row then says "Entries differ on the configuration". Entries
    of which one only leaves open what another says contradict nothing.
    A Meno made before the field reads the record as it is without it.
    Read strictly: a field missing or of another kind, a page on another
    host, more than asked for, a name over 300 characters sent, a title
    over 300 or a SMILES over 4000 taken back - refused whole. Its worker
    goes out under its own purpose, `lookup:<plugin id>@<hosts>`, to
    those hosts alone, once the person has allowed it; it is given no key
    and no `converse`. The plugin does no chemistry: it maps the
    database's fields to these. Before anything is drawn, Meno reads the
    structure and compares it with the formula and charge given, as
    element counts (D and T as hydrogen): unlike, or a formula it does
    not read, and it is not drawn, said in words that put the fault on
    neither side. A structure given alone has nothing of the database's
    to compare, and is drawn as it reads. For a dictionary on this
    computer (`names-here`) the request and the answer are the same,
    without `page`: it has no hosts, and a record of its that gives one is
    refused. Its worker is started with no way out
    (`src-tauri/src/model.rs` `hosted_of`), so it is asked offline too and
    nobody is asked first; it is given 20 s, as the databases wait behind
    it;
  - for *A program outside Meno, connecting to a conversation*
    (`outside-entrance`), no request: its plugin runs no worker, and
    nothing starts one of it (`lib/plugins/process` `workerOf`). Its
    contract is its `bridge.py`, in its folder beside its lock. Meno's
    backend copies it, as `entrance_command` asks, to
    `<local data>/entrance/<plugin>/bridge.py`, with the tools the page
    gives beside it; a program outside Meno starts it as the command for
    its tools, in the Python of the plugin's own environment
    (`ensurePyEnv`). The backend itself listens for that program, and
    hands each call on to core, which answers it as it answers a model's
    (CONVERSATIONS.md, *The outside entrance, as built*);
  - each role's own requests, by the role (*Roles*): `from_smiles
    {smiles}` (answered with `molblock`, and with `configuration` beside
    it: see below), `to_smiles {molblock}` and `rxn_to_smiles {rxnblock}` (a
    reaction as an RXN file holds it, as a reaction SMILES), and
    `smiles_read {smiles}` (what the toolkit makes of a SMILES, as facts:
    whether it reads, whether it parses at all, and the problems its own
    check finds, each with the atoms it names - `{reads, parsed,
    problems}`) (SMILES). Meno asks `from_smiles` only of a
    plugin chosen for the role, and says a refusal of one line as the
    plugin words it; it asks `smiles_read` nothing,
    since its own reader says why a SMILES is not read, in its own words
    and at its place (`lib/chem/smilesWhy`). Both stay in the contract,
    for a plugin that fills the role.
    **A drawing's configuration beside it:** an answer that carries a
    drawing block - `from_smiles`, `drawing_of`, and each stereoisomer
    drawn by `stereoisomers` - carries `configuration` beside it: each
    centre and double bond the toolkit holds a configuration for, by the
    block's own atom and bond numbers (`{centres: [{atom, neighbours,
    sense}], doubles: [{bond, ends, cis}]}`; `sense` +1 where det(n1 - c,
    n2 - c, n3 - c) is positive in a right-handed frame, the neighbours
    in the order given; `ends` an atom on each end, `cis` whether the two
    are on one side). Meno lays its own drawing out from that, never from
    the block's wedges: the block is only places for Meno's engine to lay
    out again (LAYOUT-2D.md, *A structure from a plugin*). A plugin that
    sends none is read as before, its block's wedges read as a file's;
    `stereo_elements {molblocks}` (every element of a
    structure that could be stereogenic, as the toolkit perceives it - its
    `kind`, the atom or bond it is `at` and its `state`: `specified`,
    `unspecified`, or `unknown`, drawn as not known - none left out; what
    is left open, which atoms of three neighbours are centres by their
    lone pair (lib/chem/perception/stereo/lonePairs), which C=N bonds are never
    enumerated and which open double bonds are cumulated are Meno's:
    lib/chem/stereoOpen. Meno no longer asks it: what is open is read by
    Meno's candidates, chem/menoIsomers);
    `stereoisomers {molblocks, open, configured?, axes?, notEnumerated, most,
    whole?, withinMs?, inThreeD, drawings?}` (asked only where the plugin is
    chosen for the role, for all of a structure's at once: the stereoisomers of what is
    unassigned once `configured` is made - each tried in 3D, with
    `inThreeD`, holding `axes` as `conformers` does - the C=N bonds `notEnumerated` held while the rest are
    given and let go again, and what `configured` gives standing over what
    a block marks as not known; an answer kept for the next request is kept
    by all of what was asked, `configured` too, never by the block alone;
    at most `most`, or, `whole`, `tooMany` past it
    with the toolkit's `bound`; `tooLong` past `withinMs`; else each its
    configuration of the `open` elements, its SMILES and, with `drawings`,
    a drawing of it - or why it cannot be one - and `free` where none
    holds in 3D); `conformers {molblock, isomers?, axes?, count,
    draw?, free?, starts?, holds?, options}` (structures in 3D and their conformers - of
    each configuration `isomers` gives, which Meno chose, or of the
    structure as drawn; its axes held as `axes` gives, and no others (below);
    a metal complex held as `holds` says, lib/chem/
    metalHolds - `count`
    tried - Meno's number, where the role says `tries`; `draw`, which
    set of tries, where it also says `draws`; `free`, the share of them
    free of the plugin's own rules for torsions, where it says `free`;
    `starts`, geometries to minimise in place of any tries, where it says
    `starts` - with the role's
    options, and `options.threads`, how many threads it may use: the
    cores Settings, *Calculations*, gives a job - for a search made on
    the page (a 3D structure made from a drawing, an atom map's), where
    Settings sets no number, all but one of them, at least one, so that
    the page is drawn on the one left while it searches (lib/jobs
    `pageThreadsOf`; a search on every core starved the page of its
    frames) - (a plugin that does not
    know it ignores it, and takes every core as it did): every one made, in the order made, each its energy - or,
    where the molecule's are none, those of the model it was optimised in,
    `modelEnergies` - each stereoisomer made itself);
    `drawing_of {molblock, perceive?}` (a drawing of a molecule in 3D,
    asked where Meno's own reading of it does not settle its bonds' orders,
    answered with whether it found the bond orders, `perceived`, and with
    `configuration` beside its block),
    `orders_from_smiles {molblock, smiles}` and `add_hydrogens
    {molblock, hydrogens?}` (its bond orders from a SMILES; its hydrogens
    added - as many on each atom as `hydrogens` says, by atom, where it is
    given, its valence not checked: whether a bond to a metal is in place
    of a hydrogen is the chemist's to say. Meno no longer asks either: a
    plugin need not answer them);
    `read_picture {picture}` (structures read from pictures: a PNG or a
    JPEG in base64, answered with its model's reading as the model gives
    it - the structure's atoms where the model places them, across the
    picture as it cropped it, with `pad` pixels of white round what is
    drawn, or across the structure itself; each an element with its
    charge and isotope, or a label as drawn; its bonds by index, a
    wedge's or a hash's nearer end; and the model's confidence in each.
    Meno lays it on the picture and says what is unsure: PDF.md, *A
    picture read*).
    (A general `run {role, input, options}`, planned at first, was never
    needed: a new role comes with Meno, and with it its requests);
  - `prepare {step, entries, options, cores}` and `collect {step,
    entries, options, files, log, ended}` - a kind of step its program
    does (WORKFLOWS.md, *What changes in the contract*): the jobs Meno is
    to run - each its program and arguments, its input files, and, where
    its program reads one of them as its standard input, which
    (`stdin`: Gaussian's), and the programs installed beside its own to
    run after it, in turn, where it ended well (`then: [{program, args}]`,
    each declared in the manifest's `installed[].beside`: ORCA's
    orca_2aim) - and what one gave, read back: a job may be
    for several entries (CREST optimising an ensemble), each read back
    in Meno's output form, with each geometry's `populations` where its
    program works them out (CREST's, its rotamers counted in);
  - `collect` may answer, for each entry, not an output but which of
    what the job wrote is an output of a kind Meno's readers read -
    `{"read": [{"kind": "orca", "log": true, "name": "water.out"}]}` - or
    a file it read back, for them to read as an opened one is (ORCA's and
    Gaussian's: what each printed); and, with it, a wavefunction the job
    wrote, read back, to keep with the molecules read from it
    (`"wavefunction": {"kind", "file", "name"}`): given, as the output
    is, to a later step that takes its kind (a step's `files`);
  - `prepare` may refuse an entry alone, preparing the others' jobs:
    `{"jobs": [...], "refused": [{"entry": 1, "why": "...", "kind":
    "refused"}]}` - as the xTB plugin refuses an isotope's frequencies,
    which it never gives as of the natural element. The entry is in no
    job; it goes out of the step's *Failed* exit with its why. A step whose every entry is
    refused, or whose options cannot be done, is refused as a whole, as
    before (an error);
  - `collect` may answer that a job as a whole stopped, `{"why": "..."}`,
    and add what to read of what it wrote, one for each entry, as
    `read` says it - `"partial": [{"kind": "orca", "log": true, "name":
    "water.out"}]` - where the run stopped once under way: Meno reads it
    for the geometry the run reached alone, the entry going out of
    *Failed* there, its frames from where it came in, no energy of it a
    result (WORKFLOWS.md, *Runs again*). ORCA's and Gaussian's plugins
    say so for an optimisation;
  - `collect` may answer, for one entry of a job, why that entry alone
    failed - `{"why": "...", "kind": "no-geometry"}` in its place among
    the outputs - the others taken as they are. A `kind` is one of
    core's failure kinds (WORKFLOWS.md, *Failed*): `not-started`,
    `stopped`, `program-error`, `refused`, `wrong-molecule`,
    `no-geometry`, `not-converged` or `failed`; any other, or none, is
    taken as `failed`, its words kept. An output whose `optimised` is
    false is not done: its last geometry goes out of the *Failed* exit as
    *not converged*. An output's `warnings` - `[{"kind":
    "hessian-not-stationary", "text": "..."}]`, the text the program's
    own words - are kept with the molecule and said on its chip; a kind
    core does not know is `other`. A kind is what the warning says,
    whichever program says it (`src/lib/calc/warnings.ts`): for now
    `hessian-not-stationary` - frequencies worked out at a geometry the
    program says is not a stationary point - given by any plugin whose
    program says so, and `other`. A warning never moves an entry. An
    output's `imaginary` - its imaginary frequencies in cm-1, negative,
    as the program itself judged them (xtb's "significant" ones,
    Gaussian's NImag, the modes ORCA marks), `[]` where it judged none -
    marks the molecule as no minimum;
  - `prepare` may say, in a line of plain words beside its jobs, what
    it chose for the chemist in preparing them (`{"jobs": [...],
    "note": "frequencies computed numerically"}`: ORCA's own xTB, its
    frequencies asked for by NUMFREQ). It is
    said on the step's line when the step ends, so that nothing is
    hidden; it changes nothing Meno does;
  - a job `prepare` gives may declare the memory it takes, in MiB
    (`"memory": 12000`): what its program is asked for - ORCA's %maxcore
    times its processes, Gaussian's %Mem - counted against what this
    computer's jobs may use; none declared, it is counted by its cores;
  - `prepare` is told where each program installed separately was
    found (`programs`, by its name: `{"orca": "/Applications/orca/orca"}`),
    the folder its jobs' PATH begins with (2026-10-31);
  - a job `prepare` gives may take fewer cores than it was given
    (`"cores": 1`): ORCA's, where the computer has no MPI to run its
    processes with - and, on every computer, where ORCA computes a
    Hessian numerically at its own xTB (frequencies, and a saddle
    point's first Hessian "computed"), which it runs serially (ORCA
    plugin 0.5.9: WORKFLOWS.md, *ORCA in parallel*). Meno
    asks for it at that many, never more than Settings gives, and the
    queue counts it so (2026-10-31);
  - `prepare` and `collect` for the role *Render* too (RENDER.md, *The
    role, and its contract*): given the scene Meno wrote, put into the
    job's folder by Meno, and answered with the picture or film the job
    made (`{made: [{entry, file, media}]}`; a film on a transparent
    background, two items of its entry - its MP4 with `matte`, where its
    alpha lies, and its QuickTime film with an alpha channel: RENDER.md);
  - a job may say how far it is, in lines of its log of their own -
    `progress <done>/<all>` - which Meno shows as it runs;
  - `collect` may answer, for each entry, surfaces in cube files the job
    wrote, which Meno reads itself - `{"surfaces": [{"name", "rows":
    [{"label", "file", "iso", "colour": {"file", "from", "to",
    "label"}}]}]}` - an RDG surface coloured by sign(λ2)ρ (NCI.md); an
    entry is given, in `files`, the outputs its step's `files` take;
  - `run {step, entries, options, holds}` - a kind of step it does at
    once, in its worker, with no job: the entries it kept, by their
    place. `holds` says whether they came as a conformer set or a
    compound set, and an entry given carries its `degeneracy`, where it
    has one: its count as it stands, a mirror image counted in or its
    search's own. Of a conformer set each carries its `forms` besides: how
    many equal forms of it there are beside the others of its compound that
    came in, in the smallest whole numbers (*Alike* in the set's table) - its
    count over its rotational symmetry number, or its search's own count,
    which has the symmetry in it. So `forms` x exp(-E/RT) weighs a conformer
    by an electronic energy, a force field's or an enthalpy; a free energy
    that has a symmetry number in it already is weighed by `degeneracy`
    (WORKFLOWS.md, *How much a conformer counts*). None may fill one of Meno's judgements (the manifest's
    `steps`);
  - **values worked out of each entry** (`run` with `holds` "molecules" or
    "conformers", of a kind Meno marks so - `workflow/kinds`
    `givesValues`: RDKit's *Descriptors*): each entry as any step's, its
    molecule in Meno's plain data, and the answer is `{"entries": [...]}`,
    one for each entry it was given, in their order: `{"properties":
    {...}}`, each `{value, unit, method}` as a step on structures drawn
    gives them - its unit from Meno's units table or "none" - kept among
    the entry's own properties as `computed` by the plugin, its version,
    the program and the method, which *Filter* and a set's table read by
    name; or `{"aside": why, "kind": kind}`, set aside, why in a few plain
    words and a short kind to count it by, out of the step's second exit
    with its why on itself. An answer that is not one for each, or a value
    of no unit Meno knows, is taken as none: nothing is taken in part. One
    with no answer for each at all is taken for an older version's, made
    before this was asked, and the step says to update the plugin (`doers.ts`
    `olderSaid`) - to the version on offer, where the plugins online are
    listed, and nothing of its age where none is newer. The
    step gives back the kind of set that came in, every entry as it came -
    the plugin changes no atom, bond or place of one. Meno does not send
    an entry whose bond orders are not known or were estimated from where
    its atoms stand, or whose hydrogens are not in its file (WORKFLOWS.md,
    *Descriptors from a molecule in 3D*), and a plugin that works values
    out of a molecule's bonds may count on their being stated. It reads
    every mark an atom is given with - its isotope as its charge and its
    radical - as they are what the molecule is;
  - **steps on structures drawn** (`run` with `holds` "structures":
    RDKit's *Descriptors*): each entry is a
    structure as `{molblocks}`, a MOL block for each of its parts - a
    lone ion or atom of an element among them (Na+, Cl-, a lone metal),
    which has no 3D structure but is part of what was drawn, its valence
    written as none (`VAL=-1`) so that a reader adds no hydrogens to it:
    `chem/make3d` `drawnBlocksOf` - and
    the answer is `{"structures": [...]}`, one for each, in their order:
    `{"as": "drawn"}`, kept as it is - with `"properties"`, where the step
    works numbers out of it (*Descriptors*): each `{value, unit, method}`,
    its unit from Meno's units table (g/mol and Å² among them) or "none",
    kept on its record as `computed` by the plugin, its version, the
    program and the method; `{"made": [block, ...], "smiles":
    [...]}`, made anew as drawings (V3000, laid out in 2D, wedged), each
    one's own SMILES beside it - with `"properties"` too, as above, where
    the step said something of each it made alike (as Meno's own
    *Stereoisomers* does, its answers of this same form - workflow/
    stereoisomers: `stereo_not_enumerated`, a C=N whose E/Z it left
    alone, and why: WORKFLOWS.md, *C=N double bonds whose E/Z is none of
    their own*) -
    which Meno reads and lays out as it does a
    plugin's drawing of a SMILES (`chem/fromSmiles` `drawingOf`), at most
    64 of one - one it
    cannot draw sets the structure aside whole, *could not be drawn*; or
    `{"aside": why, "kind": kind}`, set aside, why in a few plain words
    and a short kind to count it by on the step's line (*3 set aside (2:
    radical; 1: parts)*). A made one is another structure, with a record
    of its own (WORKFLOWS.md, *A structure drawn's record*): what the one
    it was made of came from (`from`), which of how many it is (`made`:
    *1 of 2*), its own SMILES (`smiles`); and each value of the one it was
    made of as that one's, named so (`made_from.nll`, `made_from.smiles`),
    each as it was and by what worked it out then - never as its own,
    since none was worked out of it (an NLL of a SMILES with its stereo
    left open): a Filter takes `made_from.nll < 40` by that name, and its
    own values are none until a step works them out. Made of one that was
    made itself, it carries that one's `made_from.*` as they were, one
    level - still of the structure it was made from, at a remove - that
    one's own values over them, and not which of how many it was. One set
    aside keeps its record, its status saying why. An answer that is
    not one for each is taken as none: nothing is taken in part.
- **Molecules cross it in Meno's own forms.** Chemistry plugins are
  given and give back MOL blocks (decision 4, revised); a writer is given
  Meno's plain data - each atom's element, place in ångströms, charge,
  isotope and radical, the bonds by index with their orders, a name
  (FILE-IO.md, *As step 7's writer was built*). A step's entry gives an
  isotope's mass too (`mass`, in daltons; 2026-10-13), where one is
  measured: NIST's relative atomic mass ("Atomic Weights and Isotopic
  Compositions for All Elements", physics.nist.gov, Compositions;
  `lib/chem/isotopes.ts`, written by `scripts/chem/isotopes.py`). A
  plugin writes it where its program's input takes a mass, and otherwise
  refuses what the mass would change, naming the isotope - never giving
  it as the natural element. A reader gives back
  Meno's own plain data, checked by Meno on the way in.
- **A file of several jobs, one after another** (the maintainer,
  2026-10-13) - Gaussian's Link1 jobs, ORCA's `$new_job` - is read by a
  reader that tells them apart as one output for each job, in order,
  under `jobs`, each saying which it is and what it did - `job: {number,
  of, kind}`, its kind in words ("Optimisation", "Single point") - and
  each its own atoms, geometries, energies, method and basis, charge and
  multiplicity, and results. The answer's own fields are its last job's,
  so that what knows nothing of jobs reads the file's end. Each job
  opens as a molecule of its own, side by side; nothing of one job is
  put with another's. A job of one route that runs in steps - Gaussian's
  Opt Freq - is one job. Only the reader knows its programs; Meno takes
  `jobs` from any. A reader chosen to read the file as well joins each
  job's molecule with what it read of that job, where it read the file
  job by job; where it read it as one, it joins the last job's alone.
  (Each job's record - its geometry, its charge and multiplicity, as the
  file says them, its energy with its method and basis, the file and the
  job it came from - is what an entry of the rebuilt workflow is to
  carry.)
- **What an energy was worked out in, as the output says it**
  (2026-10-21), so that every number carries its method and its level:
  - `solvation`: the model, the solvent, and anything else of it that
    changes the energies, in the program's own words - xtb's
    `ALPB(water), reference state gsolv [1 M gas/solution]`, its
    reference state among them, as a free energy differs by state (xtb
    6.7.1 run here: the bar-gas state's free energy 1.90 kcal/mol above
    the default's, RT ln 24.5); CREST's `ALPB(water)`, in its echo of
    its options. `none` where the output says no model was used - xtb's setup
    box ("GBSA solvation false"), or, where it prints none (GFN-FF), its
    program call holding no option that asks for one and no model
    printed; CREST's echo of its options holding none. Left out where the output does not
    say: never filled in from the step's options. Meno holds it to what
    the step asked for, where its manifest says how (`solvation`),
    refusing an entry where it is not (WORKFLOWS.md, *Solvation as
    asked*);
  - the method without it: `GFN2-xTB`, never `GFN2-xTB (ALPB, water)` -
    one place for each. Meno shows them together (`lib/calc/output.ts`,
    `levelOf`);
  - with a frequency job's thermochemistry, as results of their own: the
    temperature it is at, `thermo.temperature` (K) - of several, the one
    the program used; the pressure, `thermo.pressure` (atm), only where
    the program prints one; and how it was worked out, `thermo.treatment`,
    a text in the program's words, its units as Meno writes them (cm⁻¹, 2026-10-31): xtb's `rotor cutoff 50 cm⁻¹, imag. cutoff -20 cm⁻¹,
    scaling factor 1` from the setup it prints (GFN-FF's factor is 1.03);
    ORCA's `quasi-RRHO (Grimme), 100 cm⁻¹`, from where it says its
    vibrational entropy is the QRRHO of S. Grimme and at which reference
    frequency - or `RRHO`, where it says it did not ("Quasi RRHO ...
    False": the harmonic oscillator alone, ORCA's `%freq QuasiRRHO false`,
    which the ORCA plugin's Frequencies writes where its *Low-frequency
    vibrations* option says *Harmonic (RRHO)*; ORCA's own treatment, unless asked,
    2026-10-31). Two values of one treatment are written alike, so that
    they compare. And the symmetry its thermochemistry took, as the
    program printed it - of several prints, the last, as the other
    thermochemistry is read, so that all are of one: its point group,
    `thermo.point-group` (ORCA's "Point Group: D3h", Gaussian's "Full
    point group", xtb's box's "symmetry"), and the rotational symmetry
    number its rotational entropy counts, `thermo.symmetry-number` (ORCA's
    "Symmetry Number: 6", Gaussian's "Rotational symmetry number", xtb's
    "rotational number"). Not printed, not read: Meno works none of them
    out itself (2026-10-30). Meno puts them on each thermochemical
    property it makes of the readings, in its `by` (WORKFLOWS-FOUNDATION.md,
    *The entry*).
- **Gives a calculation's orbitals as data** (`orbitals`, 2026-11-01;
  WORKSPACE.md, *Orbitals are listed by Meno*): each its spin (`both`,
  `alpha`, `beta`), its energy in hartrees, its occupation, its symmetry as
  printed and, where the reader can work it out, its surface as a promise
  - all of them, in the program's order; where the program printed only
  those about the frontier, the rest left out between them, those alone,
  each with its `number` as the program counts them (from 1; xtb's,
  2026-11-02). Meno names the HOMO and the LUMO,
  writes the energies in electronvolts, lists them about the frontier and
  works out the HOMO-LUMO gap (`homo-lumo-gap`); a list a reader gives of
  its own (`orbitals`, `orbitals.a`, `orbitals.b`) is shown as it gave it.
- **Gives a wavefunction whole, where its program writes its orbitals
  otherwise** (2026-11-04; `lib/calc/expansion.ts`): one promise,
  `expansion`, answered `{expansion: {nuclei, centres, powers, exponents,
  functions, orbitals}}` - the nuclei in bohr; each Gaussian primitive's
  centre (a nucleus, from 0), powers of x, y and z (summing to at most 5)
  and exponent, unnormalised; each basis function's primitives, by their
  places, and its coefficients of them; each orbital's coefficients of the
  functions, in the order its orbitals are given - and each orbital's
  surface promised as `expansion:<its place>`. Meno asks for the whole
  once, checks that the orbitals a list offers (of one spin: an
  unrestricted calculation's alpha and beta orbitals are not orthogonal to
  each other) are orthonormal over the primitives (`C S Cᵀ` within 1e-4
  of one, S worked out from the primitives themselves, by Obara and
  Saika's recurrence), and only then works an orbital's values out on its
  grid and draws it; where they are not, none is drawn, and it says so.
  The check catches a conversion gone wrong in a molecule, where the
  atoms' functions overlap, but is no proof of one: a sign turned on
  every function of one l and m of a lone atom leaves `C S Cᵀ` as it was.
  A reader's conversion is shown right by comparing it with its program's
  own expansion of the same orbitals, where the program writes one.
  A reader converts its program's own basis and coefficients so, and works
  out no values itself. The Gaussian plugin gives a formatted
  checkpoint's so.
- **Names a geometry's RMS gradient alike** (`rms-gradient`, of each frame,
  in Eh/bohr, where the output gives the forces), whichever reader reads it,
  Meno's own WFX reader among them.
- **Keeps nothing between requests**; what it needs is sent each time.
- **Gives data, never code or markup**, in Meno's units, checked by Meno.
- **Runs apart from the page:**
  - a plugin in its own process and environment;
  - Meno's own readers all in a web worker, giving coordinates back in
    buffers - decided once the measurements were seen (FILE-IO.md,
    *Response*). Meno's own writers run on the page: an SVG picture of
    molecules in 3D needs the page's WebGL.

### A kind that is bytes

A file's text is made of its bytes (FILE-IO.md, *Open, drop, paste*), and
the bytes of a file that is no text cannot be had back from it. A kind whose
reader gives a drawing (`gives: "drawing"`, below) may say `bytes: true`
(contract 2). Then its reader is sent bytes, and no text:

- `read {kind, name, bytes}`: the whole file, in base64 (RFC 4648, with
  its padding, no line breaks);
- `probe {kind, name, bytes}`: its first 64 KiB, the same way, in place
  of `head`.

Its `marks` are text as any kind's, at least six letters, tried on the
file's first 64 KiB with each byte one letter (Latin-1), and on Meno's own
samples as any mark is. A text pasted is never such a kind. Meno sets no
limit to the size of the file, as it sets none for a text's. A
calculation's output is kept, and asked about again, as a text, so a kind
that does not say `gives` is never bytes.

### A reader that gives a drawing

**Contract 2** is contract 1 with this. A plugin needs it only for a kind
that says `gives: "drawing"`; one written to contract 1 works as it did. A
Meno that speaks only contract 1 lists a plugin of contract 2 as *for a
newer Meno*, and never gets it.

Asked to `read` a file of such a kind, the worker answers:

- **`drawing`**: the drawing, in the form of Meno's own record -
  `{format: "meno-structure", version, bondPt, labelPt?, atoms, bonds, captions?,
  arrows?, pluses?, shapes?, inks?, relations?, curvedArrows?,
  groups?, aromaticRings?, ringFills?, pictures?}`. `version` is the form of the record it is written in: Meno
  converts an earlier one, and refuses a newer.
- **`notCarried`**, where the file holds what the drawing does not: a list
  of `{what, count, how, as?, on?}`.
  - `what` is what it is, in words, written for its count ("2 spectra": `what`
    is "spectra"), of 60 letters at most.
  - `how` is `left-out`, `nearly` (drawn as something near it, `as` saying
    what) or `damaged` (it could not be read, and is left out).
  - `on`, of an entry that is `nearly`, may say which things of the
    drawing it is of, by the ids they have there: `{atoms?, bonds?,
    captions?, arrows?, shapes?, inks?}`, a list each. Besides the corner's
    notice, the structure those atoms and bonds are of, the words, the
    arrow, the shape or the handwriting (`inks`) then carries Meno's one small mark at its top right,
    its tip saying *From <file>: <count> <what> as <as>.* - the count only
    where all of the entry is on one thing. It goes when a thing named is
    edited, or by *Checked against the file* in the thing's menu. An id
    that is none of the drawing's is let go, and nothing said of it; what is
    said of brackets Meno draws itself (`groups`, below) is said of the
    atoms they are round; `on`
    of an entry left out or damaged is not read. Meno names the bonds it
    drew single itself (order 4, below) in the same way.
  - The first 200 are read, and the others counted.

**Every field, with its kind and its range, is in one table**:
`DRAWING_FIELDS` in `lib/io/drawingGiven.ts`, written out as data in
`src/lib/io/testdata/drawingContract.json` with the limits, and with the rules between
fields in words. A test keeps the two the same. The plugins' repository
holds a copy of that file for its own tests.

A bond that stands for more than one order says so beside its `order`, by
`query`: `single-or-double`, `single-or-aromatic`, `double-or-aromatic` or
`any`. They are Meno's own words for a query bond, as it draws and writes
one; a reader only names them.

**Aromatic bonds.** A bond the file calls aromatic, not saying it single or
double, has the `order` 4, as in a MOL file: a value of `order`, not a mark
beside it, so that a bond never says two orders. The reader works nothing
out. Meno gives each ring system its single and double bonds as it does a
MOL file's (`lib/io/drawingSettled.ts`, by `lib/chem/perception/kekule`). A
nitrogen whose H the file states, or writes in its label (NH), keeps it.
Where the file does not say which of several nitrogens has the H, Meno puts
it on one and says so on that atom. A ring system that cannot have single
and double bonds in turn - five carbons alone - has all its aromatic bonds
drawn single, and Meno says so in the corner with what the reader says.

**Hydrogens the file states.** `hydrogens`, on an atom, is how many it
carries that are no atoms of the drawing. (`hCount` is another thing: a
query's least count.) Where Meno counts as many, nothing is kept of it.
Where it does not, the atom carries what the file states: a carbon of two
bonds with `hydrogens: 1` is a CH, of valence 3. It goes with an element's
symbol alone: a group's label writes its own.

Both hold for the atoms and bonds of an abbreviation's group too.

**An R atom's number in a label.** A label that is an R atom and more in one
- an amine's N with the substituent R² - is given as its letters, `el`
"R2N", with the group in `abbrev`: an N and an atom `R#` with `rgroups` [2].
Meno draws the number raised, R²N, because that atom is behind the label.
Given without it the label is an N with two R's, R₂N, another compound; so a
reader that knows which R atoms a label holds gives them. One that knows only
that the figure is raised says that in the letters, `^` before it: `el`
"R^2N", with or without `abbrev`. It is drawn the same. The label's words
name every numbered R atom behind it, each as often as it is there
((R1O)2CH: R¹ twice), or no number is raised.

**Where words are.** A caption has a place, one of two: `x` and `y`, its
middle, or `start`, `{x, y}`, where its words start - the left end of the
first line's baseline. A file that says where its words begin gives that,
since how far they run is known only in the typeface and size they are set
in, which are the workspace's: Meno works the middle out as it puts them
down (`lib/chem/captions` `wordsStart`). `start` is the same point however
the lines are aligned: of words centred or to the right, the left end of
the first line as it lies, not of the widest one - any spaces the line
begins with before its first letter counted. The lines after it lie
below. With both places the start is dropped and counted; with neither the
caption is left out.

**Pictures.** A picture the file holds as a PNG or a JPEG is handed over as
it is, its bytes apart from the drawing, so that no line the page reads is
long (`lib/io/picturesGiven.ts`).

1. **Meno says what it takes.** The question `read`, of a kind that gives a
   drawing, has `takes: {pictures: {one, all, part}}`: the most bytes of one
   picture, the most of all of the file's, and the most letters of base64 on
   one line. A reader keeps to the numbers it is told and holds none of its
   own. Told nothing - by a Meno before this - it hands no picture over, and
   says so in `notCarried`.
2. **The bytes come first.** Before its answer the worker writes, for each
   picture, lines `{"event": "part", "of": <the question's id>, "picture":
   <the picture's id>, "at": <0, 1, 2 and so on>, "bytes": "<base64>"}`,
   each part in base64 by itself. A picture whose parts are not in order
   from 0, each once, is left out; so is one past `one`, or that would take
   the pictures past `all`. The reader's time for a file, two minutes, is
   for the parts and the answer together.
3. **The drawing says what they are**: `pictures`, a list of
   `{id, x, y, w, h, media, bytes, turn?}` - the id its parts have, its
   middle and its size on the page in the drawing's units, `image/png` or
   `image/jpeg`, how many bytes its parts come to, and how far it is turned,
   anticlockwise, in radians. Parts no picture names are let go.
4. **Meno checks each, and puts it on the page** as a copied picture is,
   named by the file and its place in the list. One whose fields, length or
   header is not as said is left out alone, and counted in the corner with
   what was damaged; the drawing is never refused for it.

The numbers are `PICTURE_LIMITS` in `lib/io/drawingGiven.ts`, there alone:

| Limit | | Why |
| --- | --- | --- |
| `count` | 200 pictures | more than a page of drawings holds; the rest are left out |
| `one` | 8 MiB | a full page at a printer's density |
| `all` | 32 MiB | what is held at once while the answer is waited for |
| `part` | 262,144 letters (196,608 bytes) | what the page reads in one go, let go on between two |
| `side`, `pixels` | 16,384 along a side, 64 million in all | a small file can say it is vast, and is decoded at the size it says |

The parts are read, put together and checked on the page's thread, one line
at a time; a picture's SHA-256 is worked out by the browser off it, and it is
decoded as it is drawn, as any picture is.

**Curved arrows.** A file may draw a curved arrow as a line and no more,
on nothing it names. A reader hands it over as that, in `curvedArrows`, at
most 10,000, and says nothing of what it means:

| Field | | What it is | Where it does not read |
| --- | --- | --- | --- |
| `id` | must | a whole number, once in the list | the arrow is left out, and counted |
| `from`, `to` | must | `{x, y}`: the two ends of its line | left out |
| `heads` | may | two booleans, whether there is a head at `from` and at `to`; unsaid, at `to` alone; not both false | left out |
| `half` | may | `true`: half a head, a fishhook | the field is dropped |
| `through` | may | `{x, y}`: a point its line passes about halfway | dropped |
| `dash` | may | `true` | dropped |
| `color` | may | its colour | dropped |

Meno ties its ends to what lies under them, by the rule and the distances a
person's pointer ties one by (`lib/chem/relationEnds`): the atom within 0.35
of a bond, else the bond within a quarter of one, else, for a head, the gap
between two atoms not bonded (`lib/io/curvesTied`).

- **A head at one end**: an electron-pushing arrow, from an atom or a bond to
  an atom, a bond or a gap, its head half where `half`, its curve through
  `through` at its middle. It has no dashes.
- **A head at both ends, each on an atom**: an arrow between those two atoms,
  its heads filled, dashed where `dash`, on the side of them `through` is on.
  It has no half heads, and how far it bows is Meno's.
- **Anything else** - an end on nothing, both ends on one atom, two heads and
  an end on a bond - is left out, and said in the corner.

Each one tied is Meno's arrow near the file's, not the file's own: it
carries the small mark (*From <file>: 1 curved arrow as an electron-pushing
arrow tied to what lies under its ends.*), and what it could not keep - the
dashes, the half heads - is said there. An end on the H's written in a label
is tied to the label's atom, where that is within reach. `curvedArrows`
itself is never kept: on the page and in its file they are relations.

**What brackets say.** Where a file states what its brackets are round - a
repeat unit, a part there three times, a component of a mixture - a reader
hands that over in `groups`, at most 500 of them, holding at most 100,000
atoms together, one in several counted in each. It says what the file
states; what it means for the compound is Meno's.

| Field | | What it is | Where it does not read |
| --- | --- | --- | --- |
| `id` | must | a whole number, once in the list | the group is left out, and counted; its brackets stay |
| `atoms` | must | the ids of its atoms, each once, all of the drawing | left out |
| `kind` | must | one of those below | left out |
| `count` | may | with `unit` and `times`: what stands at its lower right as the file has it, "n", "3" or "1.5", up to 20 letters | the field is dropped |
| `joined` | may | `head-to-head`, or `either` where the file says it may be both; unsaid, head to tail | dropped |
| `order` | may | with `component`: its place, 1 to 999 | dropped |
| `round` | may | `true`: round brackets | dropped |
| `in` | may | the id of the group it lies in, not itself by any way round; at most 16 in one another | dropped |
| `shapes` | may | the ids of the shapes of kind `brackets` it is drawn with, up to 8 | an id of no such shape is dropped alone |

Meno makes each its own mark on those atoms (`lib/io/groupsMarked`), the one
a MOL file's groups are, written to a MOL or an SD file and read back as it is:

| `kind` | What it says | Meno's mark, as a MOL file names it |
| --- | --- | --- |
| `unit` | a repeat unit | SRU |
| `times` | a part there a known number of times | SRU, with that count |
| `monomer`, `mer` | a polymer by its monomer, or by its repeating part | MON, MER |
| `copolymer`, `alternating`, `random`, `block` | a copolymer, and of which kind | COP, with ALT, RAN or BLO |
| `crosslink`, `graft`, `modification` | those parts of a polymer | CRO, GRA, MOD |
| `component` | a component, by its place (`order`) | COM |
| `mixture`, `formulation` | components in no order, or in one | MIX, FOR |
| `generic` | brackets that say no more | GEN |
| `anyPolymer` | a polymer of any kind | ANY |

- **The compound is the whole one.** A unit whose count is a whole number is
  there so many times: the formula, the SMILES, the 3D structure, and what a
  plugin is given to work a mass out of, are those of all of them
  (EDITOR-2D.md, *Brackets round a repeat unit*). With any other count - "n",
  "1.5", none - and for a polymer given by its monomers or its parts, the
  structure is in the state *repeat count not stated*, and has none of them.
- **A count is never made up.** Where the file gives none the reader gives
  none; words near a bracket stay words.
- **What cannot be repeated as it is drawn** - a unit that one bond leaves, or
  three; two units with only some of their atoms in common - is taken as the
  file has it, and Meno says why it has no formula, as of one drawn in Meno.
  A unit that may be joined either way has its formula, which is the same
  both ways, and no SMILES or 3D structure, with the reason said.
- **A group in another** has its atoms in that one too, whether the reader
  lists them there or not: so a unit there three times in one there twice is
  there six times.
- **A label** in a group stands in it with all it stands for. A group of some
  of the atoms behind a label cannot be given: its brackets are given as
  shapes, and the rest said in `notCarried`.
- **The brackets are Meno's own**, drawn for every kind above, where the bonds
  out of the group are: the shapes it names are taken away, so that none stands
  twice. A shape with a word that is not the count stays, as the word would be
  lost with it.

`groups` itself is never kept: on the page and in its file they are marks on
the atoms.

**Where it goes.** What a drawing holds - its structures, words, arrows,
shapes, handwriting, orbitals and pictures - is put down as one block, its parts as
they lie to each other in the file, where the box round all of it is free.

**Who checks what:**

| Checked | By | What does not pass |
| --- | --- | --- |
| The file is of the kind | Meno, by the kind's marks, before the plugin is asked | another kind's file |
| What the file says, and what Meno has no place for | the plugin | said in `notCarried` |
| The answer is the record, of a form Meno reads; `bondPt`; every atom's `id`, `x`, `y`, `el` and every bond's `id`, `a`, `b`, `order`; the limits | Meno | the whole is refused, in words |
| Every other field, and each arrow, plus sign, caption, shape, piece of handwriting, relation and curved arrow | Meno | dropped alone, and counted |
| What a curved arrow's ends lie on | Meno, as for a person's pointer | left out alone, and counted |
| Each group in brackets: its atoms, its kind | Meno | left out alone, and counted, its brackets kept as they are drawn |
| What a group's count comes to, and whether it can be repeated as it is drawn | Meno, as of its own | the state it is in is said, and no formula stated |
| Each picture: its fields, its parts, its length, its header, its pixels | Meno | left out alone, and counted as damaged |
| A field no table lists; a list a drawing does not hold (molecules in 3D, a workflow) | Meno | dropped, and counted |
| Whether the compound is the file's | the plugin's own tests | Meno cannot tell |

What Meno drops of an answer is a fault of the plugin: it is said beside
what the plugin itself says it left out.

### Path search

A plugin filling *Path search* is sent pairs: each entry is the start, as
any entry is, with its end beside it (`end`, an entry of the same atoms in
one numbering and of one charge and spin - Meno has checked both). Its
`prepare` runs a job for each. What it reads back is an output in Meno's
form, its frames the path in the order the program gives them, the point
it refined among them, each with its energy; `converged` true for that
point alone, which becomes the molecule's entry frame. A frames result
`path.frame` says what each frame is - "highest point refined" for that
point, words of the plugin's own for the rest (ORCA's: "NEB image 3 of
10"). `imaginary`, and a `vibrations` list, are that point's, where the
frequencies were worked out. Meno works out the barriers itself, and calls
no frame a saddle point.

The words of a path are Meno's, for any plugin that works one out
(`src/lib/calc/paths.ts`): the frames result `path.frame`, and for the one
frame a step takes as the molecule's entry, "highest point refined" (a
path search's) or "the point it started from" (a reaction path's) - the
frame its output also marks `converged`. Meno reads those two words and no
others: what a plugin says of the other frames is shown as it says it.
The step takes the frame marked `converged` all the same; but where Meno
later takes a molecule's frames apart (a set's table, *Take frames*), one
whose frames name none in those words has its calculation taken as its
last frame's.

### Follow the reaction path

A plugin filling *Follow the reaction path* is sent each point as any entry
is. What it reads back is an output in Meno's form, its frames the path one
end to the other, each with its energy; `converged` true for the point it
started from alone, which becomes the molecule's entry frame; a frames
result `path.frame` saying what each frame is, "the point it started from"
for that one. Where a side stopped before its end, `optimised` false and a
warning in the program's words: the molecule is kept with the others, the
path as far as it came, its ends where it stopped for the steps after it,
and the step's line says how many.

### Optimise to a saddle point

A plugin filling *Optimise to a saddle point* is sent each guess as any
entry is; where the step's sides are wired, with them beside it (`sides`,
`reactant` and `product`, each an entry of the guess's atoms in one
numbering, of one charge and spin - Meno has checked both). A plugin whose
program takes no sides refuses a guess sent with them, saying so. What it
reads back is an optimisation's output, as *Optimise*'s is.

### Generate

*Generate* makes new structures from nothing that comes in, so it has no
input to wire and no entries to send. Meno asks its plugin `run` with the
step's kind, `"entries": []`, and the step's options.

A plugin that makes its structures from seeds says so on the kind in its
manifest (`"seeds": true`). Its Generate then has one input, *Seeds*,
which takes structures drawn, and is ready only once seeds are wired in.
Each seed is sent as `{"molblocks": [...]}`, as for any step on
structures drawn.

**A Generate plugin hands on what its model gives, as it gives it**
(the maintainer, 2026-10-22: format conversion yes, chemistry no). Each
structure is the SMILES the model wrote - never canonicalised, its stereo
as written or left out - with the model's own values beside it, named.
Nothing is made of it in 3D, no stereoisomer is enumerated, and nothing is
refused. What a structure is - a radical, one that leaves stereo open, one
of odd valence - is for the general steps after it, and for
*Conformers*, which alone makes 3D:

```
{"outputs": [{"smiles": "...", "properties": {"nll": {"value": 36.9, "unit": "none"}, ...}, "seed": 0}],
 "by": {"program", "version", "model", "method"}, "said": "..."}
```

- `properties`: each value a number, a text or true/false, with its unit
  from Meno's units table, or "none" (REINVENT 4's `nll` and
  `smiles_state`, as it writes them; a model's Tanimoto similarity, its
  scaffold and R-groups, under the names it uses). A value the model gave
  none of is `null` - REINVENT 4 writes an NLL that is no number so,
  counting it in `said`, since JSON holds no NaN - and is not kept.
- `seed`: where a generator makes a structure from one that came in, that
  one's place among them. None comes into REINVENT 4's. CReM's *Replace
  fragments* replaces a fragment of one heavy atom or more, and *Add to
  it* a hydrogen: a hydrogen replaced is the second's, not the first's
  (`min_size` 1). CReM gives its
  values as `change` (the change made) and `frequency` (how often the
  fragment put in occurs in its database).
- `seeds`: where seeds came in, one for each by its place, `{"place",
  "made"}` or `{"place", "why"}` (not read). Meno names on the step's
  line each seed that made none and each not read, with why, from this
  tally (*seeds 2 and 5 made none; seed 3 not read: ...*), never from
  `said`, which it cuts short: five of each on the line, the rest
  counted, and every one where the line is pointed at. A plugin that
  makes from seeds must give it: without it, none of the run is taken.
  Where no seed could be read, it gives no structures and the tally
  says why of each.
- `by`: what made them all: the program and its version, the model, how.
- `said`: the run in a line.

Meno reads each SMILES itself, as one pasted is: its own reader, its
engine laying it out (`chem/fromSmiles` `smilesMadeDrawn`), text after a
space ignored. No plugin reads it. One Meno's reader refuses is not read,
and the step names it with the reader's sentence; one its engine cannot
lay out is not read either, "it could not be laid out".
Each becomes a structure drawn of its own in the step's result set, in the
order given. Its record (WORKFLOWS.md, *A structure drawn's record*) holds
the SMILES as given (`smiles`), the model's values, each `computed` by
the plugin, its version and the program, model and method; and, where
it leaves stereo open, how many centres and double bonds
(`stereo_open`: what Meno says is left open, by its candidates read from
the structure itself, none of its stereoisomers tried in 3D, which
*Stereoisomers* and *Conformers* do). A structure made from a seed keeps the seed's `from`,
and the seed's values as the seed's (`made_from.<name>`, one level, as
*Stereoisomers* carries them), never as its own. Nothing is chosen for it. One whose stereo cannot be
asked about is kept, and counted as *with stereo not examined*. A SMILES
that cannot be read is counted on the step's line as *not read*, never
dropped unsaid: *20 sampled ... · 18 made · 3 with stereo left open · 2
not read*. Each one - its SMILES as given, whole, and why - is named
where the line is pointed at, one to a line, the first thirty, the rest
counted (*C1CC: a ring left open*; workflow/programs `notReadNamed`,
`StepRan.named`). Fewer are named where long ones would pass what a saved
page keeps (4,000 characters, `NAMED_KEPT`), so every line is kept whole. Named on the line itself, a few long SMILES with their
reasons made it a paragraph, cut short where it mattered (2026-11-06).
Where none can be read, the step fails, saying so.
What the plugin gives that is not this form - a value with a unit Meno
does not know, a SMILES missing, a seed that did not come in - takes none
of the run, saying which. At most a thousand from one run
(`GENERATED_MOST`). The step is ready as it is put down, and changed when
its options or who does it change - its plugin's version, or the files
it was set up with, a model's weights by their hash, included: another
prior is another run (`workflow/flow` `inputKey`, `doers` `doerStamp`).
Made from seeds, it is also changed when the seeds change.

### The entry a plugin is given

Each entry in `prepare`, `collect` and `run` is one molecule, as JSON:

```
{
  "schema": 2,
  "name": "...",                      (where it has one)
  "atoms": [{"el", "x", "y", "z", "charge"?, "radical"?, "isotope"?, "mass"?}],
  "bonds": [{"a1", "a2", "order", "coordination"?}],
  "fragments": [[0, 1, 2], [3, 4, 5]],
  "charge": 0,
  "multiplicity": 1,
  "files": [{"kind", "name", "text"}], (where the step takes some)
  "restraints": [{"kind", "atoms", "value"?, "strength"?, "exact"?}], (those its step holds for it)
  "start": [x, y, z, ...]            (where a minimisation first held them)
}
```

- `schema` is the entry's version (`src/lib/entry.ts`, `ENTRY_SCHEMA`),
  2 for the entry as described here (2026-11-01: its `fragments`). A
  change to what an entry holds comes with the next number, so that a
  plugin can tell which it is given.
- `fragments` are the molecules the entry's bonds make of its atoms, each
  its atoms by number, in order, and the fragments in the order of their
  first atom (`src/lib/chem/fragments.ts`, Meno's one rule): two atoms are
  in one fragment where a path of bonds joins them, a coordination bond as
  any other - a metal and its ligands are one; two waters, or a salt's
  ions with no bond between them, are two. One fragment where all are
  joined. A plugin whose program takes molecules apart writes the
  fragments it is given and works out none (the NCIPLOT interface's
  interactions between molecules).
- The atoms are in the entry's fixed numbering: a plugin answers with
  them in the same order (WORKFLOWS-FOUNDATION.md, *The numbering is
  fixed*), mapping back any its program reorders.
- Places are in ångströms. `mass` is the isotope's in daltons, where
  Meno knows it.
- A coordination bond - a dative arrow or a coordination bond as drawn, a
  file's bond of type 9 - is `order` 1 with `coordination: true`, `a1` the
  atom that lends its pair (the entry record's `EntryBond`). A plugin
  maps it to what its program has (the RDKit plugin: RDKit's dative bond)
  or refuses the entry in words; it never takes it as a covalent single.
  A program given only atoms and places has no bonds to map.
- A quadruple bond between two metals is `order` 3, as a triple bond is: an
  entry a plugin is given has no word for it (the entry record's `EntryBond`
  says `quadruple: true` of one).
- `charge` and `multiplicity` are by Meno's one rule
  (`src/lib/io/writers.ts`, `speciesOf`): what the calculation the
  molecule was read from said, where it said; else what its atoms say.
- Energies a plugin gives back are in hartrees; Meno converts any other
  unit with its units table (`src/lib/units.ts`, CODATA 2018), never a
  plugin's own factor.
- A plugin that holds a geometry to restraints (`Restraint` in
  `src/lib/entry.ts`) holds each by the energy the record states - a
  distance by E = k d²/2, k in kcal mol⁻¹ Å⁻²; a dihedral by E = k φ²/2,
  φ in radians the shorter way round, k in kcal mol⁻¹ rad⁻²; atoms fixed
  where they are; a distance or a dihedral marked `exact`, with no
  strength, held exactly at its value - converting k into its program's
  units and saying here, under its name, how; or it refuses them in words.
  `exact` is said, never read from a strength left out. An entry gives the
  restraints its step holds for it - those wired into its *Restraints*
  input, matched to it (WORKFLOWS.md, *Restraints wired in*) - as
  `restraints`, and `start`, the places a minimisation first held them
  at, where one has. The RDKit plugin holds them (*Minimise with
  restraints, and a search that holds them*, below). The ORCA plugin's
  *Optimise* holds a distance or a dihedral exactly in its `%geom`
  block's constraints, as ORCA's manual writes them - `{B a b value C}`
  in Å, `{D a b c d value C}` in degrees, written in (-180, 180] - and
  atoms fixed as `{C a C}`, atoms from 0; to a saddle point, atoms fixed
  alone; one held by a strength it refuses (meno-plugins: the ORCA plugin
  of the release that holds exact rows).
  The Gaussian plugin holds atoms fixed alone, in an optimisation or to a
  saddle point: `Opt=ModRedundant` with `X n F` for each, atoms from 1,
  after each molecule specification, and `NoSymm` so that they come back
  in the orientation they were given; a distance or a torsion it refuses,
  as the reference's ModRedundant input freezes a coordinate where it
  stands, at no value it is given (meno-plugins: the Gaussian plugin of
  the same release). What
  each held is checked where its run ended (WORKFLOWS.md, *Restraints
  wired in*). A step that holds
  none - an *Optimise*, an *Energy* - is given them all the same and leaves
  them aside: what its program gives back is unheld. It need not refuse
  them, as case F optimises, unheld, what it minimised with restraints
  (WORKFLOWS-FOUNDATION.md, F16).
- A temperature, a pressure and a solvent a plugin gives with a property
  are those its program says it used; a solvent is named with its model
  as the program names them (`ALPB(water)`), or `none` where the
  program's own setup shows it used none. A plugin that cannot tell from
  its program's output says nothing, and the solvent is then not stated -
  never taken for the gas phase.

## Settings

- **Plugins.** A tab of its own that lists every plugin on offer, added or
  not - those that run nothing first:
  - what roles it fills, by name - the kinds of file it reads and writes
    among them - the plugins it uses, with the versions of each it works
    with, and those that use it;
  - its version, licence and home; "Nothing to set up: its files only"
    for one that runs nothing - its files are all it brings;
  - Add, and Remove. Removing a
    plugin while any of its jobs waits or runs asks first, saying how
    many; once the chemist says *Stop and remove*, those jobs are stopped
    and waited for until they have ended, and then the plugin is removed
    (the maintainer, 2026-10-12). Cancel leaves the plugin and its jobs
    as they are.

  Meno is not in it. Above the plugins, the list online (*Plugins
  online*, below): when it was listed, or why it is not here, and *List
  them* or *Look again*. A plugin here with a newer version online says
  *Update to x.y.z* beside Remove, and the terms and what to cite that
  the list gives; those online not here yet follow, under *Online, not
  here yet*, each with what it does, its licence, its size to download,
  its terms and what to cite, and *Add* - or why it is not for here: for
  another system, or for a newer Meno.
- **Files.** The tab named for files (FILE-IO.md) holds, for each kind
  of file, who reads it, who else adds to it, and who writes it. Meno's
  own parts show there as "Meno".
- **The other roles are chosen where they are used:**
  - in *Chemistry* - what is done on a structure drawn, at once, and who
    does it (the maintainer, 2026-10-17) - who parses SMILES, reads
    pictures and looks names up, and, on a card of their own, *3D*, who
    makes a structure in 3D and its conformers, and by what method, its
    stereoisomers, a formula drawn from it, and its renders. (Settings'
    *3D* tab itself is how they look and turn; a workflow step's
    defaults are in *Calculations*);
  - in a workflow step, who runs it, defaulting to the choice in Settings.
- **A choice taken away gives way** (the maintainer, 2026-10-12): when the
  plugin chosen for a role is taken away and another plugin that fills it
  is added, that one fills the role. With none other added, the role stays
  with the one chosen, and says to add it again.
- **What, never how** (the maintainer's rule): a choice names the program
  and the method a chemist would name, never how Meno talks to it.

## Plugins online (2026-11-04)

Plugins have left Meno's repository and its installer, and are got
from a list online: a catalogue, signed, that names every plugin Meno may
get. Meno names none of them; the catalogue does. Built so far: the
catalogue read, and Settings' side of it (`lib/plugins/catalogue`,
`lib/plugins/online`). Meno's backend - fetching the catalogue, checking
its signature, and fetching, checking and unpacking a plugin's files -
comes in its own pull request.

- **The catalogue.** One file, its signature beside it: its form
  (`schema`, 1), when it was issued (`issued`), and its plugins - no
  counter (the maintainer, 2026-11-05). `issued` is UTC, to the second,
  in one form alone - `2026-11-05T13:04:09Z` - and a real time, so that
  its order as text is its order in time; each list released is issued
  later than the last. Each plugin on offer gives:
  - its id, version (three numbers), name, licence, and - where its program asks - its terms and what to cite; a description and home page where it has them;
  - the plugin contract it is made for (`contract`): Meno lists one made for a contract it does not speak as *for a newer Meno*, and never gets it;
  - the systems it is made for, the roles it fills, the kinds of step it adds and the kinds of file it reads: what an offer of it is made for;
  - the kinds of file it reads that marks tell (`fileKinds`), as its manifest says them - each one's id, name, file names and marks, and, where its own program writes it, that program (`writtenBy`), and `gives` where its reader gives a drawing, with `bytes` where its files are bytes - so that a file only it would read is told before it is got (*A plugin to suggest for a file*). None said, none. Read as strictly as the rest: a mark with any key but its text, `at` (`line-start`) and `anyCase` (true), or one a manifest's mark could not be, refuses the whole;
  - the tables of atoms its program prints, as papers quote them (`quotedTables`), as its manifest keeps them - four at most, each one a manifest's could be, exactly - so that such a table is said to be its to read before it is got (FILE-IO.md, *Coordinates in a text*). None said, none;
  - its files: one archive, where it is - on https, at the hosts the plugins' releases are at, and nowhere else - its fingerprint (SHA-256) and size; and its manifest's fingerprint;
  - where it brings presets for another plugin, that one's id (`presetsFor`, its manifest's `presets.for`): offered with it where that one is added again (*Plugins used before*).

  Beside its plugins, the list may name those no longer offered
  (`retired`), each by its id, its name (at most 60 letters) and why, in
  words, at most 160 ("Meno reads these files itself now"), so that one
  set up before is said not to be added again, and why. None on offer may be
  among them: a plugin is said either not made for here or no longer
  offered, never both.
- **Read strictly, whole.** The backend checks the signature before
  anything of it is read, and when it was issued against the one kept:
  one issued earlier is refused, and one issued the same second is taken
  only where it is that very list, byte for byte (its SHA-256 kept with
  it); the one kept stays, so that an older list replayed never undoes a
  plugin taken off it. A list that still carries a serial is refused. What comes to Settings is read again
  as data (`acceptCatalogue`). One entry Meno cannot read - its id,
  version, name, licence, contract, where its files are, their
  fingerprints - or a plugin offered twice, refuses the whole of it, as it
  is signed whole, and says why. One that says what this Meno does not know
  - a system, a role, a kind of step or file, a table of atoms, the plugin
  it brings presets for, as a newer Meno writes them - is a newer Meno's:
  listed as such (*for a newer Meno*), never got, nothing of what it says
  taken (no presets offered with it), and the list is not
  refused for it, so that a plugin made for a newer Meno never takes the
  plugins online from an older one (2026-11-06). A plugin got whose
  manifest is a newer Meno's - its contract, environment, a role or a kind
  of step this Meno does not know - is not taken either, and adding it
  says it is for a newer Meno, not that it could not be read
  (`lib/plugins/manifest` `newerOf`).
- **Two lists of one release, one for each generation of reader.** Each
  release of the plugins publishes `catalogue.json` - the plugins every
  Meno still in use reads whole, which Menos up to 0.1.22 fetch, refusing
  the whole for one they cannot - and `catalogue-2.json`, the whole list,
  which this Meno fetches, and alone: one list, one signature and one
  floor for each Meno. Both are signed with the same key and issued the
  same second. When no Meno in use refuses the whole any more, the first
  is no longer written (meno-plugins' README says by which rule). A list is not refused for its age: Settings shows the day it was
  issued, beside when it was listed.
- **Asked of its release by name** (2026-11-11): this Meno fetches
  `releases/download/catalogue/catalogue-2.json`, the release
  `catalogue` asked for by its name, not as the newest release - a step
  fewer for GitHub to hand it on through; that release is the one marked
  newest, for the address earlier Menos fetch. A server that fails (a
  5xx, which GitHub gives now and then), or a connection that fails or
  goes silent before it answers (30 s to connect, 60 s with nothing
  coming; one that goes silent partway through its file is not asked
  again, but said), is asked again
  2 s later and once more 5 s after that; failing still, it is said by the
  host that answered - where a request was handed on, the one it was
  handed to - with what to do (`tools::fetch`). The plugins' own files are
  fetched so too.
- **Where a plugin's files may be.** On https, at the hosts the plugins'
  releases are at - each exactly, its letters made small, nothing only
  like one, nor one with a dot at its end - with no port and no name or
  password. Any repository there: the signature makes the choice the
  signer's. The backend follows redirects to those hosts alone, and
  fetches no more than the entry's size, nor than a most of its own.
- **When it is fetched.** Under a purpose of its own, `plugin-catalogue`,
  asked once as any first use of the network is: whenever the chemist
  asks (*List them*, *Look again*), and, where the network was allowed
  for it, as Settings' *Plugins* opens, once a launch - the one kept from
  before after that. Where it was never allowed, nothing is fetched or
  shown until the chemist asks. Offline, or where a fetch fails, the one
  kept from before is shown, saying it is. As Meno starts, the one kept is
  read, nothing fetched or asked, for the kinds of file its plugins read
  (*A plugin to suggest for a file*).
- **What is offered** (`offersOf`): a plugin not here, *Add*; one here at
  an older version, *Update to x.y.z*; one here at that version or a
  newer one, nothing; one for another system or a newer Meno, why not.
- **Got.** A plugin's files are staged by the backend - fetched, checked
  against the catalogue's fingerprint and size, unpacked apart from the
  plugins in use, and its manifest checked against the catalogue's
  fingerprint of it, all before it answers; anything not as the
  catalogue gave refuses the whole. Then its manifest is checked again,
  by its fingerprint, and read as any plugin's is. Only where it is the
  plugin and version the catalogue offered are its files taken into use;
  else they are thrown away and nothing of them is used. Nothing of a plugin
  runs before all that. It is then added as any plugin is: its
  environment set up, asked of first.
- **Updated.** The newer version is got the same way, and set up again
  only where it was added and its environment is no longer the one it
  needs.
- **Its files taken away.** A plugin here and not added - one no plugin
  added uses - has *Remove its files*, asking first: the version in use
  unnamed, then its folder, as the plugins in place are read (`installed.rs`,
  the backend's one rule for where they are); then they are read again,
  and it is gone at once. It can be added again from the list.
- **Offered where it is needed** (2026-11-05). Where a role is asked of -
  a structure made in 3D, a name looked up - and no plugin here fills it,
  the line that says so ("Needs a plugin: Structures in 3D, and their
  conformers.") offers the plugins online that fill it, each to
  add: got, then set up as any plugin is, asking first. (No plugin is
  needed for the stereoisomers of a drawing: Meno counts them, so a
  structure in 3D needs the one that makes it alone, whatever is drawn.) Where the list is
  not here yet, it offers to list them, asking first too; offline, it says
  the list needs the network. The list is fetched only with the
  chemist's consent - asked first, or already given for the list, when it
  is fetched once a launch as Settings does - and no plugin is added of
  itself. Added from Quick Add's SMILES field, a compound found by its
  name there is drawn, not looked up again. Each entry says the roles it fills
  (`roles`), which is what it is offered for (`offeredFor`).

### Plugins used before

A Meno that carried its plugins set each up where it was asked for, and
kept its environment's stamp (`uv/stamps/plugin-<id>.json`,
`pixi/stamps/plugin-<id>.json`; a later Meno keeps it in `env-stamps/uv/`
and `env-stamps/pixi/`: `lib/pyEnv`). A Meno that carries none
starts with none in place. As it first starts, it offers to get those again
(`lib/plugins/usedBefore`):

- **Which.** Each with a stamp (installed.rs `set_up_before`), none the
  chemist took away in Settings, none in place already, and of those only
  the ones the list online offers for this system and this Meno. A plugin
  that sets up no environment of its own has no stamp, and is not among
  them.
- **Two questions at most.**
  - Where the network is not allowed for the list yet: whether to look
    them up online, naming them as they were set up - by their names where
    a list kept from before has them, else by their ids, and none that list
    says is no longer offered (`retired`); where only such are left, nothing
    is asked, and why is said once. A no is said in the corner of the
    window, and asked again as Meno next starts, unless the chemist chooses
    *Don't ask again* there.
  - With the list fetched: whether to get them, each by its name and the
    size of its files. Those not added again are said in it, each with why:
    another system's or a newer Meno's, no longer offered as the list says
    (`retired`), or not on it at all; where none is got, that is said
    once. With them is offered what the list says brings presets for one
    of them (`presetsFor`) - presets that came inside a plugin before, and
    apart from it now - unless it is here already or the chemist took it
    away. A no is kept.
- **Got as Settings gets them**, one after another. An environment whose
  lock is the one its stamp was made for is kept, and nothing of it is
  fetched again. One whose lock changed is set up as any plugin's is,
  asking first.
- **Never asked again** once all are got, after a no to getting them, or
  where there is nothing to get. Offline, where the list could not be
  fetched, or where one could not be got, it says so and asks again as
  Meno next starts, for those not in place.

### First start

Where no plugin here makes structures in 3D, nothing was set up here
before (that is *Plugins used before*), the card was never answered and
Meno is online, a card at the edge of the window asks once: *Set up
chemistry?*, with *Set up* and *Not now* (`lib/plugins/firstSetUp`,
`ui/network/FirstSetUpCard`). It holds up nothing and takes no key: the
page works whether or not it is answered.

- **Which question goes where.** A question Meno asks of its own accord
  comes on the card; a question that answers the chemist's own click comes
  over the page, as ever. A card left unanswered holds up no other
  question.
- **What the one yes covers, and nothing more.** The card names, before
  the click, every host its yes lets the set-up reach: the list of plugins
  online and the plugin's files (the list's hosts), uv and Python from
  Astral, the packages from the Python Package Index - one list with the
  lines it shows (`lib/plugins/setUpSources`). The plugin is found on the
  list by its role, never by a name in the core; the card names it, its
  licence and its size once the list has them, and says each step as it
  goes, with *Stop*.
- **Anything beyond it stops the card**, which shows that question in its
  place and waits: a host the card did not name, a file beside the
  plugin's packages, terms, or another plugin it uses first. Where the list
  offers more than one plugin for the role here, or none, the card shows
  each to add, or why not, as the line under the SMILES field does.
- **A SMILES typed meanwhile is drawn at once**: Meno reads it itself, and
  waits for no set-up.
- **Not now** is kept: never asked again of itself. Chemistry is then set
  up from the line under the SMILES field, or in Settings, *Plugins*.
- **A failure** is said on the card, with *Try again* - on the card alone,
  not again in a notice. *Dismiss* there is *Not now*. A yes whose set-up
  did not finish (Meno closed while it ran) is taken up again as Meno next
  starts, with no question. A plugin whose files are here already but
  which was not added - its set-up failed after its files came - is the
  one set up, by *Try again* and as Meno next starts, its files not got
  again; one here at another version than the list's is not, and the card
  shows what the list offers to add instead. A plugin the chemist took away
  in Settings counts as their answer: the card is not offered. While the
  card sets chemistry up, the line under the SMILES field says its step in
  the card's words, with how far the download has come: a share, where the
  plugin says how much its packages are (`packageBytes`), else how much has
  come.
- **Stop** ends it for good. While the environment is set up - the most of
  it - the set-up ends at once: a download is let go of, and uv or pixi is
  ended with everything it started (`src-tauri/src/setupstop.rs`). The
  list, and the plugin's own few files, come to their end first; an archive
  being unpacked does too. Packages fetched whole are kept, and used where
  the plugin is added later. An environment left half made is never taken
  for a whole one: its record of being set up is taken back before it is
  made (`lib/pyEnv`).

## Decided

By the maintainer, 2026-10-06:

1. **No plugin is kept running ahead of need.** Every plugin runs as RDKit
   does now: started when first needed, kept for the session. (Revised
   2026-10-13: kept while it is used, stopped once unused for 15 minutes.)
2. **The other roles are chosen where they are used** (*Chemistry*,
   its *3D* card among them, a workflow step), not in the Plugins tab. The
   Plugins tab says what each plugin offers.
3. **RDKit can be taken away like any plugin.** The core features then
   say what to add.
4. **Molecules cross the contract in the record's form**, RDKit
   included. *Revised by the maintainer on 2026-10-06, as step 6 was
   built:* chemistry plugins are given and give back MOL blocks, as RDKit
   always was. Meno keeps its MOL writer for Export and the clipboard
   anyway, and only Meno can write out its abbreviations - by its
   dictionary - so a record sent instead would be a MOL block written as
   JSON, its conversion copied into every plugin. The record stays Meno's
   own form: the clipboard, Office, the workspace.
5. **The tabs are named "Plugins", and "Files"** for the per-kind choices.
6. **Kinds of file are registered by plugins** in their manifests, so that
   a plugin can read a program Meno does not know (FILE-IO.md) - and only
   by them: Meno knows no program, and lists a program's kind only while
   a plugin that reads it is added.
7. **Plugins are completely independent**, each a folder of its own, and
   will be fetched over the internet; Meno builds only the general place
   to take them in.
8. **A file no plugin added reads, but one on offer would, names that
   plugin** - against the ideal, but needed for those new to Meno.
   *Revised on 2026-10-10 (9-12 below):* the plugin is named by a
   catalogue, never by the marks of a plugin not added.

By the maintainer, 2026-10-10:

9. **One manifest spec**, as proposed (*The manifest*): every kind of file
   in one list; roles and steps as objects, a step's several kinds in one;
   fixed file names; `stereo-labels` folded into the checks; `ping` gone;
   one worker for each plugin; the same checks in Meno and its backend.
   The plugins Meno carries were rewritten in it, and behave as before.
10. **The first-run guide was a plugin**, Getting started, from
    2026-10-10, until 2026-10-31. Meno has no first-run guide.
11. **The plugins to suggest are worked out from what each plugin says it
    reads** (2026-10-31; before, from Getting started's catalogue): what a
    file is, where no plugin added reads it, is told by the kinds the
    plugins Meno knows of but not added read, by their own marks - none
    started or asked (*A plugin to suggest for a file*). The suggestion
    offers Add, and the file is read again once a plugin is added.
12. **A plugin may carry its own licence**; one that must be GPL - for
    Blender - comes with Meno while it stands strictly apart, and may be
    distributed apart later (*Licences*).

## In order

After the files (FILE-IO.md's order, steps 2 to 5):

1. **RDKit as a plugin** (FILE-IO.md's step 6; built). It gets its own
   entry in the list. Its roles are named, and it is assigned to the core
   roles by default, started when first needed as now. Molecules reach it
   as MOL blocks (decision 4, revised). The choices go in *Chemistry* (its
   *3D* card for molecules in 3D), with RDKit as the only plugin at first.
2. **New roles, each with a plugin that fills it:** fingerprints into
   the workflow, a structure search, running a calculation.
3. **Plugins without Python, perhaps** (raised by the maintainer on
   2026-10-06, as Gaussian's input writer was built): a plugin of
   TypeScript, run in the app, would need no Python and start at once -
   right for a writer that only lays text out. It would run inside the
   app's web view, so it needs a sandbox first - no Tauri, no network -
   shown to hold before plugins are fetched online. Until then every
   plugin is Python, made by uv or pixi.
