# Plugins

What Meno does beyond itself comes from plugins: making structures in 3D, reading structures from pictures, rendering pictures and films, reading calculations' outputs and running them. How to add one, choose between them, and take one away.

## The list {#list}

Settings, *Plugins*, has a card for each plugin Meno offers, once it has the list of plugins online: until then the tab shows *List them*, and Meno asks before it fetches the list. Each card gives its name and version, what it does, what it reads and writes, its licence and where it comes from. On the right, *Added* or *Not added*, with *Add* or *Remove*. Some plugins run on some systems only; each card says which, in place of its button.

## Adding one {#adding}

Press *Add*. Meno asks before it downloads anything, as it does before anything first uses the network ([Installing](installing#network)): the question says what it fetches, from where, under which licence and about how large. *Allow and download* sets the plugin up; *Not now* fetches nothing. Meno remembers the yes for that plugin until you withdraw it.

- While it is set up, its card says how far it has got, and a card in the corner of the window says what is being downloaded and from where.
- Plugins are set up one at a time; one waiting its turn can be left out with *Skip*.
- As Meno first starts, its card *Set up chemistry?* adds the plugin for 3D ([Installing](installing#first-start)).
- Meno offers a plugin where one is needed, too: where something says *Needs a plugin* - a structure made in 3D before chemistry is set up, say - or when a file is dropped that no added plugin reads.
- If setting one up fails, its card says why. Press *Add* again to try again; a download that stopped goes on from where it stopped.

## Programs you install yourself {#installed}

A few plugins work with a program installed on the computer separately: ORCA, Gaussian 16, Multiwfn and NCIPLOT. Their cards have a line for the program: where Meno found it, with its version, or "Not found". Press *Locate…* and choose the program itself.

## Choosing who does what {#roles}

Settings, *Chemistry*, lists what plugins do for Meno's own work - *Structures from SMILES*, *Structures in 3D, and their conformers* and the rest - and which one does each. Where the list has *Meno*, Meno does it unless you choose a plugin. A plugin chosen for *Which stereoisomer each molecule in 3D is* tells it for the steps that need it, such as *As conformers*; the step then says "stereoisomers told apart by" and the plugin's name, and says what the plugin does not tell. Where two plugins can do the same, choose there which one does it: *Structures read from pictures* can be done by MolScribe or by MolNexTR. What a plugin can be asked to do differently stands under it, such as RDKit's *Conformers sought*.

Looking a name up is the one thing no plugin is chosen for: each plugin that looks names up says which names it takes, and a name is looked up at every plugin that takes it, together - in a dictionary on your computer first, and online only where that has no compound by the name. Under *A structure found by its name, in a database outside Meno* and *A structure found by its name, in a dictionary on this computer*, each is listed with the names it takes, such as *Names in Latin letters, Greek letters and digits* (see [A structure by its name](drawing#by-name)).

## Taking one away {#removing}

*Remove* takes a plugin away, with what it downloaded. If it has work running or waiting, Meno asks first: *Stop and remove*, or *Cancel*. A plugin taken away is not set up again by itself; *Add* brings it back.

## Working offline {#offline}

Click *Online*, at the top of the window, to work offline - or turn on *Work offline* in Settings, *Network*. Nothing then leaves this computer: nothing is asked, nothing is downloaded, and so no plugin can be set up meanwhile.

Settings, *Network*, keeps the record: what has been allowed, each with *Withdraw* to take the yes back, and every connection since Meno started.
