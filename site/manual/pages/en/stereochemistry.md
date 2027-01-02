# Stereochemistry

How a drawing states a configuration with wedges, how Meno shows R and S, E and Z on it, what it says where none can be given, and what it asks before making a drawing in 3D that leaves a configuration open.

## Wedges and hashed wedges {#wedges}

A wedge says that the bond comes towards you from the atom at its narrow end; a hashed wedge, that it goes away from you. Each states the configuration of the atom at its narrow end, and only where that atom can be a stereocentre. A plain bond lies in the page and states nothing. A hashed wedge drawn the other way round - narrow at an end group such as a methyl or an OH, wide at the stereocentre - is read at the stereocentre, as going away; a wedge drawn so states nothing.

- Point at a single bond and press 1 again and again: wedge, hashed wedge, plain, and the next wedge narrow at the other atom. Clicks on the bond go round the same way: the first chooses it, and each click after that turns it ([Drawing](drawing#bonds)).
- A bond's right-click menu - unless whole structures are selected, when the menu is theirs - has, among the icons at its top, a wedge and a hashed wedge (their tips: *Wedge*, *Hashed wedge*); pressed again, the icon turns the narrow end to the other atom ([Drawing](drawing#menus)).
- A wedge you give a bond is narrow at its stereocentre. Where neither end is one, it is narrow at the ring's or the chain's atom, never at the centre of a group such as a tert-butyl's carbon: on tert-butylcyclohexane, at the ring's carbon.
- A wedge keeps its narrow end at its atom while you draw on: bonds added at either end do not move it.
- An H drawn at a stereocentre goes with the atom it is on, whether its bond is a wedge or plain, and so does a deuterium there. Choose part of a structure without such an H, and it is still copied, cut, moved, turned and deleted with its atom, so that the configuration comes along. At any other atom, an H on a wedge goes along too, but an H on a plain bond, a deuterium and an H with a charge go only where you choose them too.
- *Wavy bond*, under *More kinds of bond*, says the configuration at that atom is not known.
- A bold bond in a flat ring of five or six, as for a bond made in a step, is only bold: it states no configuration. Where an atom of the ring has a wedge or a hashed wedge out of it, the ring is read as a flat drawing, never as a Haworth ring; the groups of a Haworth ring stand straight up and down on plain bonds.
- A structure drawn as a Fischer projection - each stereocentre a cross of plain bonds, one above another - states nothing as drawn. Chosen whole - press and hold it - its right-click menu offers *Read as Fischer projection*: the level bonds at each cross become wedges, and the configuration is then the drawing's. One undo takes it back.
- A bridged ring system drawn in perspective, such as adamantane or tetrodotoxin, shows the configuration at most of its atoms by the way their bonds point, and those bonds are plain. A bond you draw out of one of these atoms yourself counts the same way where the tip under the pointer says *axial* or *equatorial*. Where no tip appears, a plain bond says nothing, and Meno rings the atom, dashed: make the bond a wedge or a hashed wedge to say which way round it is. Where a group is on a ring that looks flat, such as the one at the back of adamantane, its bond is a wedge or a hashed wedge, as on any flat ring: a plain one would not say whether the group is in front of the ring or behind it. A workspace saved before Meno drew these wedges gets them as it opens, or with *Clean up this structure*; the compound is the same. An atom is ringed in the same way where the bonds at a stereocentre, as you have moved them, no longer say which way round it is. Point at the ring to read why.

Where a wedge states its configuration only by how its bonds happen to fall - two of them in a line, say - or a double bond has a group almost in line with it, or both groups of one end on the same side of it, Meno rings the atom or the bond, dashed. Point at the ring: "This stereocentre can be read either way as drawn.", or "This double bond can be read as cis or trans as drawn." Move an atom until the ring goes. A double bond ringed so is neither E nor Z: where one of its ends has two groups, lead both across to draw the other isomer.

A metal of five or six groups, and an atom such as the P of PF3Cl2, can be drawn with wedges too, every narrow end at the metal. Meno reads an octahedron (a plain upright line, two hashed wedges and two wedges beside it), a trigonal bipyramid (a plain upright line, one plain bond to the side, a wedge and a hashed wedge on the other) and a square pyramid (one plain upright bond, two wedges and two hashed wedges). The two mirror images of tris(ethylenediamine)cobalt drawn so are two compounds wherever Meno compares structures. Plain bonds alone do not say which mirror image it is. To see what a drawing says, right-click the metal: a grey line reads, for example, *Octahedron; mirror image not stated*. *Clean up this structure* keeps the arrangement you drew, and draws one with rings through the metal, a bipyramid or a pyramid in the form above. Where it cannot, it leaves the drawing as it was and says so. A SMILES that states the arrangement, with `@OH` or `@TB`, is put on the page with these wedges, and *Copy as SMILES* writes it back, as `@SP` for a square-planar metal. SMILES has no mark for a square pyramid, and what a drawing leaves open is not written.

A group on the end carbon of an allyl on a metal is **syn**, on the side of the middle carbon's hydrogen, or **anti**, on the other end's side, as you draw it. The two are two compounds, in *Remove duplicates* and wherever structures are compared, and *Clean up* keeps the side. To leave the side open, make the group's bond a *Wavy bond*, or draw the group straight on from the end's bond; *Clean up* draws either with a wavy bond, or straight on where a wavy bond would leave a stereocentre or a double bond beside it open too. A SMILES that leaves it open says "1 allyl end not specified", and *Check structures* counts it, as *1 with an allyl's syn or anti not given*. A structure drawn from a molecule in 3D has the side its atoms show. In a SMILES the double bond of the allyl gives the side of a group on its own end, by `/` and `\`; for a group on the other end a SMILES has no mark, and *Copy as SMILES* says so.

## R and S, E and Z {#labels}

Meno works out R and S, E and Z itself, from the drawing, with no plugin. They are hidden until you ask for them, on every drawing: a chair, a Haworth ring and a Newman projection too ([Chairs, Haworth rings and Newman projections](projections)).

- Right-click an atom that can be a stereocentre and choose *Show R/S*; a double bond that can be cis or trans, *Show E/Z*. Right-click a selection, or a molecule in 3D, for *Show R/S and E/Z*. The same item says *Hide* where all of it is shown. Only atoms and bonds where a configuration can be are offered it.
- The letters are in italics. R or S stands by its atom, opposite its wedge or in the widest gap between its bonds; E or Z beside the middle of its bond. A pseudo-asymmetric centre is r or s; a chiral axis, as of an allene or a biaryl, Ra or Sa.
- As you edit, the letters glide to their new places, and one that changes - S to R as a wedge becomes hashed - fades into the other.
- Drag a letter to put it where you want it; two clicks on it put it back.
- What you show is kept with the drawing, saved and copied with it, and drawn in pictures of it.
- How they are written - *R* or *(R)* - and how far R or S stands from its atom are part of the drawing style: Settings, *Drawing style*, under *Labels*: *R, S, E and Z* and *R and S: distance from the atom* ([Settings](settings#drawing)).

## Where no letter can be given {#none}

An atom or a double bond whose R, S, E or Z you asked for, and which has none, shows nothing. Rest the pointer on it, and the reason is said under it:

- "No R or S: no configuration is drawn here." - for a double bond, "No E or Z: none is drawn here."
- "No R or S: two of its groups are the same." - for a double bond, "No E or Z: the two groups at one of its ends are the same."
- "No R or S until every configuration it depends on is drawn." - its letter depends on another centre or double bond that the drawing leaves open; the same for E or Z.
- "No R or S: a group it depends on cannot be told from the drawing."
- "No R or S: this N does not keep a configuration."
- "No R or S: drawn the way round its rings cannot take (in,out, or joined trans)."
- "No R or S: the structure is too large to work it out."
- "No R or S: it was not worked out in time." - a change to the structure has it worked out again.

A structure put down by its name, or read from a SMILES, typed or pasted, that leaves a configuration open says so in a notice once it is on the page, as "1 stereocentre not specified"; of a list you pasted it names the structures, or gives their places in the set. The notice goes when you undo, delete or change the structure. For a very large one the notice may be "Whether it leaves any stereochemistry open was not worked out.": check its centres yourself.

Where an E or Z turns into the other in the mirror image, resting the pointer on it says so: "This Z becomes E in the mirror image: the two groups at one of its ends are mirror images of each other."

## When an edit changes a configuration {#changes}

After each edit, Meno reads the structures it touched again. Where the edit turned a configuration the drawing stated, or lost it, a small mark comes at the structure's top right. Rest the pointer on it to read what changed, a line for each change. A line names the atom by its element and number, as *Renumber atoms* numbers the molecule:

- "C2: S, now R" - an atom dragged across to the other side of its centre;
- "C2: S, now unspecified" - its wedges now state nothing;
- "C2: S, now marked unknown" - the drawing now says it is not known;
- "C2: S, now unclear: " and why - its wedges are there, but say nothing that can be read;
- "C2: now R" - stated again;
- "Every stereocentre inverted: the mirror image" - every one of a structure at once;
- "This ring is now read as drawn in perspective: 3 stereocentres are given by it." - a chair or a Haworth ring you drew by hand, or read from a scan, that lay aslant and gave no configuration there: turned level, it gives one. If you did not mean that, ⌘Z (Ctrl+Z on Windows) takes the turn back; turning the ring back by hand does not, as it keeps what it was read as.

A double bond is named by its two atoms, as "C4=C5", with E and Z in the same words. There is no mark for what you changed by hand on the bond itself - a wedge made hashed, made plain, turned about: its letter changes, and that is all. The mark asks nothing: the drawing stays as you made it. The mark stays until you edit that structure again; ⌘Z (Ctrl+Z on Windows) gives back the configuration, and the mark goes with the change. A structure that has a mark already keeps one, which lists the changes first.

Meno's own moves - *Clean up this structure*, turning over - keep every configuration. If one ever did not, the mark says which move: "changed by Clean-up: C3: R, now S".

## Turning a drawing over {#turn-over}

Turning over is looking at the molecule from its other side: the same compound, not its mirror image.

1. Choose the structures: press and hold one to choose it whole.
2. Right-click it and choose *Turn over left to right* or *Turn over top to bottom*.

The drawing is mirrored, and every wedge becomes hashed and every hashed wedge a wedge, so each stereocentre keeps its configuration, and R stays R. With one atom or one bond chosen, right-click empty space beside it: the whole structure it is in turns over. Turned over in part, a centre keeps its configuration too, where its wedges can say it; where they cannot, or for a double bond turned in part, the mark at the structure's top right says what changed. A part that a label's group keeps from being turned over stays as it is, and a notice names the label: *Expand abbreviation* on it draws the group out, and the part can then be turned over. A part dragged or turned to such a place stops before it, with the same notice when you let go.

## Making 3D from an open drawing {#which-stereoisomer}

On the right-click menu of a structure chosen whole - press and hold it - the icon marked 3D, its tip *3D structure*, makes the drawing in 3D ([3D structures](3d#making)). A drawing that stands for one stereoisomer is made at once. Where it leaves a stereocentre, a double bond or a chiral axis open, and the choice changes the compound, Meno asks first, in a card above the page: *Which stereoisomer?* It rings those places on the drawing, and says how many there are and how many stereoisomers the structure can be - "1 stereocentre is drawn without a configuration, so this structure can be either of 2 stereoisomers."

- *Make all 4* - the button says how many - makes each of them, each as a molecule in 3D of its own. Each shows R and S at the places the drawing left open, to tell them apart. Of two enantiomers, one is made as the other's mirror image, with the same conformers and energies. Where there are more than 32, only *Make one* is offered.
- *Make one* makes one of them.
- *Cancel*, or Escape, makes none: draw the configuration you mean, and make it again.

A place whose two ways give one compound is not counted: the CH of methylcyclohexane is no stereocentre. Places that decide only together are: the two ring CH of 1,4-dimethylcyclohexane, cis or trans. Bridgeheads that a cage holds to each other count together: camphor drawn with no wedge stands for two stereoisomers, not four.

## Racemic and relative drawings {#groups}

A structure read from a MOL file, or put down by the name of a racemate or one that gives only a relative configuration, can carry its centres in groups: "and1" - the configuration as drawn and its mirror image together, a racemate - or "or1" - one of the two, not known which. Meno writes the group by each centre, as "and1" or "or1", or, where every centre of a structure is in the one group, once beneath it: "and enantiomer" or "or enantiomer".

Made in 3D, such a structure is asked about first, as a drawing left open is, the card saying, for instance, "and1 stands for both of its forms". *Make all 2* - the number is how many forms - makes each form as a molecule in 3D of its own, the form as drawn first, each saying which it is: "and1 as drawn", "and1 turned over". *Make one* makes the form as drawn.
