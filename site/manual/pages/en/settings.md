# Settings

Where Meno's settings are, and what each part of them holds. They are Meno's on this computer, and a change is kept as you make it.

## Opening Settings {#opening}

*Settings*, the button at the top right of the window, opens them in a tab of their own, which closes like any tab. Along their top are their parts: *General*, *Drawing*, *3D*, *Chemistry*, *Files*, *Calculations*, *Conversations*, *Plugins*, *Dictionary* and *Network*.

## A workspace's own styles {#workspace}

The drawing style and the 3D styles in Settings are the ones new workspaces start with. A workspace keeps the styles it was made in, in its own file. To change them, right-click empty space on its page and choose *Styles…*; *Use Settings' styles* there takes Settings' again. Changing the drawing style changes the size of the whole scheme: gaps, arrows and text grow or shrink by the same ratio as the structures' bonds, so that it looks the same at another size. A print frame keeps its paper's size, so look whether the scheme still fits it. One undo takes the change back. When Settings' style changes while a workspace is open, Meno asks (*Settings has a new style*): *Keep its style*, or *Apply to this workspace*.

## General {#general}

- *The wheel turned upwards*: *Zooms in* or *Zooms out*.
- *Drawing resolution*: how finely the page is drawn - *2×*, *Matching the screen* or *1×*.
- *Read labels as they are meant* and *Write words on the page as they are meant*: labels and words typed in shorthand become what they mean.
- *Colours*: the palette - *Meno*, *Okabe–Ito*, or a set of your own, made with *New set*.
- *Say a workspace is large past*: the size at which Meno asks about a large workspace as it saves it.
- *A long press*, how long a press is held still before it selects a whole structure or begins a box on empty space: *Shorter*, *Normal* or *Longer*.
- *Meno's log*, with *Open log folder*, and *Licences*.

## Drawing {#drawing}

*Drawing style*: the style new workspaces are drawn in - *Meno*, *ACS 1996*, *RSC*, *Wiley*, *Nature* or *Slides* (ACS 1996 drawn heavier, with round ends and labels in IBM Plex Sans Medium, for talks), or one of your own made from them with *Save as style…*. Every part of it, from *Bond length* and *Line thickness* to labels and arrows, can be changed; *Label weight* lists the weights the typeface has, and *Bold (thickened)* where it has only one. *Find a setting* finds one, and each change can be reset. *Preview* shows the style as it is.

## 3D {#3d}

*Molecules in 3D*: the styles new workspaces show molecules in, as *Primary* and *Secondary*; how each style draws a molecule - *Atoms*, *Hydrogens on carbon*, chains, surfaces, lines and more; *Atom colours*; and, under *Every style*, the light, orbitals and densities, ribbons and turning. *Preview* shows a molecule in the style being set; double-click it to set the other of *Primary* and *Secondary*.

## Chemistry {#chemistry}

- *Point out atoms with too many bonds*: a mark, on the page only, on an atom drawn with more bonds than it takes, and on a group's label drawn with fewer, such as CHPh at the end of a chain.
- Which plugin does each thing for Meno - from *Structures from SMILES* to *Pictures and films of molecules in 3D, rendered* - and, where Meno or more than one plugin can, which of them; its options stand under it. Names are looked up at every plugin that takes them: under *A structure found by its name, in a database outside Meno* and *A structure found by its name, in a dictionary on this computer*, each plugin that looks names up is listed with the names it takes, such as *Names in Latin letters, Greek letters and digits*, and *Not added* where it is not added.
- *Keep conformers within*: when a structure is made in 3D on the page, conformers further than this above its lowest are set aside as they are made. A workflow's *Conformers* step keeps every one.

## Files {#files}

- A table of the kinds of file Meno opens, with what reads and writes each.
- *Opening files*: the formats Meno can be the app for, and *Use Meno*. While the system is asked, the row says *Waiting for the system*.
- *Copied pictures*: *Resolution*.

## Calculations {#calculations}

- The options each kind of calculation step starts with, by what runs it: each plugin added, and Meno. A step put on the page starts with these; options changed in a step are that step's alone. An option with no value of its own - an *Energy window*'s window, say - shows its guide under it and takes the value set here; a step put down without one asks for it.
- *Jobs*: *Cores for each job*, *Cores jobs may use*, *Memory jobs may use*; *Where jobs run* - *Choose…* a folder, or *Meno's own*; and *Finished jobs' files*, with *Clear*; and *Keep the computer awake while calculations run*, on by default.
- *Procedures*: the ones you saved from the page with *Save as procedure…*, with *Rename*, *Save as file…* and *Remove*.

## Conversations {#conversations}

Who talks with a model for a conversation on the page: the plugin that does it, chosen as in *Chemistry*, and the options it has. *Its key* is the key for that plugin's service: typed once, kept in the system's keychain, never shown again nor written to Meno's log - the field says whether one is *Kept* or *None kept*, and *Forget* takes it away.

## Plugins {#plugins}

Every plugin Meno offers, with *Add* and *Remove*: the manual's Plugins page says more.

## Dictionary {#dictionary}

What each label stands for - Boc, DMP, XPhos, Grubbs II - drawn.

- *Yours*: labels of your own. *Add a label* asks for the label, how else it is written, its name, and its structure as SMILES, with `*` where it is attached. Or select a group on the page and choose *Save as abbreviation…* on its menu.
- *Templates*, under them: drawings you kept with [*Save as template…*](drawing#templates), each as it was laid, with its name and formula. *Rename* gives one another name, and *Remove* takes it out. They are kept with your settings.
- Then Meno's own: *Groups*, *Reagents*, *Ligands*, *Buchwald precatalysts* and *Counter-anions*.
- *Find a label, name or SMILES* looks through them all.

## Network {#network}

- *Work offline*.
- *Keep Meno up to date*, with *Look now* ([Installing](installing#updates)).
- *Allowed*: what has been allowed to use the network, each with *Withdraw*: looking for updates, the list of plugins, the downloads that set a plugin up, a plugin's look-ups of names, a conversation's sending, and others. Look-ups and conversations are allowed for one plugin and its hosts at a time.
- *Connections since Meno started*: every connection, when, for what, where to - and through which proxy, where your computer has [one set](installing#network) - how much went each way, and how it ended. One you stopped is there as *stopped by you*.
