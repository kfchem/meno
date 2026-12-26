# Files

How Meno keeps your work in one file, opens other files, writes structures out in other formats, and becomes the app files open with.

## The workspace file {#meno}

Everything on a workspace's page is kept in one file, a .meno: its drawings and molecules, its texts, PDFs and pictures, the calculations' outputs its molecules were read from, and what a workflow's calculations wrote.

- *Save* is the button at the top of the window (⌘S on a Mac, Ctrl+S on Windows). A workspace saved before goes back to its file; one never saved asks where first, and its tab then takes the file's name. A save that takes more than a moment says *Saving…* on the tab until it is done; you can work on meanwhile, and what you change by then is not in that save.
- *Save As…* (⇧⌘S, or Ctrl+Shift+S) saves it as a new file. Press and hold the *Save* button, or right-click it, for a menu of *Save*, *Save As…* and *Open…* - and, where the workspace has slides, [*Slides as PDF…*](slides#slides-pdf).
- The keys work while you are typing in a field too. A label, a name or words on the page are saved as typed so far; a question you have not sent, or a SMILES you have not finished, stays in its field and is not in the file.
- *Open…*, on the same menu (⌘O, or Ctrl+O), opens a .meno in a tab of its own, or brings its tab forward if it is open already. A .meno double-clicked in Finder or File Explorer, or dropped on the window, opens the same way.
- *New workspace*, the + beside the tabs, opens an empty one, and *Close tab*, the × on a tab, closes one, as ⌘W (Ctrl+W on Windows) closes the one in front. A dot on a tab means changes not saved: Meno asks before such a tab or the window closes - *Save*, *Close without saving*, or *Cancel*.
- Close Meno while a file is still being saved, and it waits: *Closing once Large.meno is saved* shows, and Meno closes by itself when the file is written. *Cancel* keeps Meno open. *Leave at once* stops the save: unless it is just ending, the file stays as it was, and the changes since are lost. What you change while a file is being saved is not in that file, so Meno asks about it before it closes.

## A large workspace {#large}

A workspace that keeps calculations' raw outputs can grow large. Past a size - 500 MB at first, set in Settings, *General*, *Say a workspace is large past* - Meno asks as it saves: *Save it all*, *Don't keep their raw outputs*, or *Cancel*.

A workspace file holds at most 1 GB, and at most 10,000 files. Where a job wrote more than there is room for, Meno asks the first time, and *Save what fits* saves the workspace with as many of its jobs' files as fit: what a job was given, what Meno read back and the logs first, raw outputs last. The results on the page are always kept. Each save then says how many files are not in the workspace; they are in their jobs' folders, which *Show files* opens, and which Meno does not move to the Trash. Clearing finished jobs' files in Settings deletes them.

To leave raw outputs out ahead of that, choose *Don't keep raw outputs* on a step's right-click menu, or *Don't keep in the file* on a set's. Deleting an output from the folder *Show files* opens does not take it out of the workspace: once saved in the file, it stays there.

## Opening other files {#opening}

Choose *Open…*, or drop files on the window: each goes where it belongs.

- Structures in MOL, SD, RXN, XYZ and PDB files, and cube files, are read by Meno itself and put on the page - where they are dropped, or near the middle of the view with *Open…*. An SD file's records in 3D, two or more, open as one stack: one molecule shown at a time, in one place. The chip under it says which of how many, with the record's title - the record's first line - as *2 / 3  ethanol*; click it for a slider through them. An SD file of one record in 3D opens as a molecule of its own, and its chip gives the title and, where the record has an item `Energy (Eh)`, that energy in Eh. Records drawn flat open as one stack of drawings, its chip as *1 / 2*, with no title. An XYZ file's frames are one molecule's: the chip under it says which frame is shown, with that frame's name - its comment line, less an energy written there - and its energy above the lowest frame's; opened, the chip shows the name whole under *Name*, as *Frame 1* and the name. Frames can be taken as conformers ([3D structures](3d#conformers)). A structure in 2D put down grows into view from its middle, as a molecule in 3D does; it can be pressed and dragged at once.
- Several files dropped or pasted together are each read, and put down one beside the other. Where two or more of them hold molecules in 3D with the same atoms in the same order - four XYZ files of a scan, say - Meno asks every time how to read them: *Each on its own*, a molecule for each file; or *As frames of one molecule*, one molecule whose frames are the files', in their names' order (a2 before a10), each frame named by its file. As frames, each atom is the one at its place in the file's list; where the atoms of some files are bonded otherwise than the first's, the card names those files: they are a reaction's path, or the same molecule with its atoms in another order, which is to be read *Each on its own*. Press Escape, or click elsewhere, to put none of those files down. Either answer is one step to undo. One file dropped is read as before, with nothing asked.
- PDFs, and pictures in PNG or JPEG, are put on the page too.
- Texts - .txt, .csv, .tsv, .json, .log and the like, and shell and job scripts (.sh, .bash, .slurm, .pbs, .sge) - open in the column of texts on the right. A CSV or TSV table can go on the page with *Put on the page as a table*, on its right-click menu.
- A calculation's output - ORCA's, Gaussian's, xTB's and others' - is read by a plugin, cclib among them, added in Settings, *Plugins*. Where none added reads it, Meno says so in the corner, with *List the plugins online*; once the list is here, the same notice names the plugin that would read it, with a button to add it.
- A file that cannot be read is named, with why.

## Writing other formats {#export}

- Choose structures or molecules, right-click, and choose *Export…*. The *Export* card offers *MOL file*, *SD file*, *RXN file* for a reaction, *PDB file* and *XYZ file* for molecules in 3D, and *SVG picture*; then Meno asks where to save it. Pictures chosen with them are in the SVG too, where they lie. PDFs and text files placed on the page are not; Meno says so.
- A PDB entry written as a *PDB file* keeps what the entry says of its atoms: their names, residues and chains, their occupancies and temperature factors, and its helices, sheets, disulfides and recorded bonds. Hydrogens added in Meno are in their residues, by the names of the wwPDB's Chemical Component Dictionary, so another program can read the file as the protein or nucleic acid it is; those added to a ligand with *Add hydrogens to ligand…* have names of Meno's own, and the *Export* card says so. A histidine stays `HIS`, and its hydrogens say which form it has. A molecule made in Meno is written as one residue, `UNL`. Each frame of an entry of several models is written with that model's own occupancies and temperature factors. The card also says what may surprise: that an atom the entry gives in more than one place is written only in the one shown, that a second entry's chain A is written as chain B, or that a value is not known and which number stands for it. Residue names of four letters, as simulation programs write them, are read and written whole, and so are chains of two letters, such as BA. A file has room for one or the other: where a residue's name has four letters, a chain of two is written with one, and the card says which.
- *Copy as SMILES*, on the same menu, copies a drawing's SMILES.
- MOL, SD and RXN files have no quadruple bond. Meno writes one as a triple bond with a note on it, and says so. Meno opens it as a quadruple bond again if it joins two metals; another program may show a triple bond. The same applies to a structure you copy into another program.
- The bold front edge of a ring bound to a metal, as in a ferrocene, shows which side of the ring the metal is on. Where the ring's groups make the two sides different compounds, MOL, SD and RXN files carry that edge as a note, and Meno draws it again when it opens the file; another program may show the ring flat, which does not say the side. *Copy as SMILES* writes the side too.
- A molecule's atoms are written in its own order - the order *Atom order* numbers, that of the file it came from or of its making, which a calculation's output numbers its atoms by. Mapping it never changes that order. Its map numbers, *Atom map*, go where the format keeps them: the mapping column of a MOL, SD or RXN file, for a molecule in 3D as for a drawing, and a SMILES's atom class, as `[CH3:9]`; an SD file of every conformer gives each one its own. An XYZ file has no place for them. A MOL or SD file opened again in Meno gives its atoms their map numbers back. *Export reaction in 3D…*, on a mapped arrow's menu, writes in map order on purpose: the atoms in the order of their map numbers, lowest first, on both sides. In a scheme of several steps a step's numbers may skip some (those of other steps), and an RXN file or a reaction SMILES of one step carries the scheme's numbers.
- A picture's right-click menu has *Copy*, which copies it as a picture for other programs too, and *Save picture…* (*Save film…* for a film), and a PDF's has *Save as PDF…*.

A copy puts a picture beside the structure, for programs that take no drawing of their own. Where that picture is made of pixels - for a program that takes no drawing in vectors, and for molecules in 3D in any picture - Settings, *Files*, *Copied pictures* sets how sharp: *300 dpi*, *600 dpi* or *1200 dpi*. A structure too large for the resolution chosen is copied at a lower one, its size the same, and a line under *Resolution* says which.

## Which plugin reads what {#readers}

Settings, *Files*, has a table of the kinds of file Meno opens: what reads each, what else could, and what writes it. Where more than one plugin can read a kind, choose there which one does.

## Opening files with Meno {#default-app}

Settings, *Files*, under *Opening files*, lists the formats Meno can be the app for - .mol, .sdf, .rxn, .xyz, .pdb, .cube, .pdf, .md and .markdown - and which app opens each now. A .meno opens with Meno from the start.

- On a Mac, where Meno runs as an installed app, *Use Meno* makes Meno the app for that format; the system may ask first. Otherwise choose it in the Finder: *Get Info* on a file, *Open with*, then *Change All*. The app it replaced can have it back with the button named after it, as *Use Preview again*.
- Markdown texts (.md, .markdown) are Meno's only when you choose it: installing Meno does not make it the app that opens them. Meno opens one that is handed to it - dropped on it or opened from within Meno - and, once you press *Use Meno* for them, a double-click does too. Finder's *Open with* list may not show Meno for them.
- On Windows, only Windows' own Settings can choose a default. *Use Meno* offers Meno for that format and opens Settings, where you choose it. Until you have, the row has *Choose in Settings*, to open Settings there again, and *Stop offering Meno*, to take the offer back.
