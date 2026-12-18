# Drawing

How to draw structures on the page with the pointer: bonds out of atoms, chains and rings led round, labels typed where they stand - or a structure put down by its SMILES or its name.

## Moving round the page {#view}

- Drag empty space to move the page; a middle drag moves it from anywhere, and a right drag from anywhere but an atom, its charge or a bond, where it draws an [arrow for electrons](#electron-arrows). On a trackpad, two fingers move it.
- Turn the wheel, or pinch, to zoom in and out.
- *Fit to content*, on the right-click menu of empty space (⌘1 on a Mac, Ctrl+1 on Windows), brings everything on the page into view.

## Starting on empty space {#quick-add}

Double-click empty space. A row of icons opens there, one for each thing that can be put on the page, and each says its name as the pointer rests on it. Choose one, and it is put down where you double-clicked. Escape, or a click anywhere else, closes the row.

- *Bond*, *Chain*, *SMILES*, *Text* and *Arrow*.
- *Scheme* opens a second row: *Plus*, *Electron-pushing arrow*, *Catalytic cycle* and *Slide*.
- *Marks on the page* opens *Rectangle*, *Ellipse*, *Line* and *Pen*, which draw on the page and say nothing chemical.
- *Projections* opens *Chair*, *Haworth ring* and *Newman projection* ([below](#projections)).
- *Conversation* puts down a conversation with an assistant.
- *Calculations*, after a thin line, opens the steps of a [workflow](workflows#steps).

Or just type a SMILES: the first key opens the SMILES field with it, the rest goes in after it, and Enter draws it. Meno reads the SMILES itself, at once; one it cannot read is not drawn, and Meno says why under the field and selects the characters at fault, ready to be typed over. A label Meno's dictionary knows - DMF, THF, Et3N - is drawn from the dictionary, its name and formula shown under the field as you type. Where the text could be read two ways, each is offered there - *SMILES* and a formula for the letters read as a SMILES, or the dictionary's name and its formula: click one, or choose it with the up and down arrows, then press Enter.

The same field opens by itself in the middle of the view when you press Space twice, quickly, while nothing else has the keys - no field with the caret, no menu open. Type a SMILES or a name there, as in the row's field, and press Enter: the structure is put in the middle of the view. Escape closes the field, and nothing is put down.

The field also takes a group, and puts it on what is selected. Type a label - Ph, OMe, Boc, CO2Et - a ring's size as a number from 3 to 20, or a SMILES with one `*` where the group is attached, such as `*C(=O)C`. Before you press Enter, the group's name and formula are shown under the field: *phenyl · C6H5*. With an atom selected, Enter joins the group to that atom by a new bond; an element's symbol, such as Cl, is joined the same way. With a bond selected, a ring's size fuses that ring on the bond. With nothing selected, the atom or bond under the pointer is taken instead; with nothing there either, the group is put down on its own, with a hydrogen where it would be attached - Ph gives benzene - where you double-clicked, or at the pointer. The group is drawn out as atoms and bonds, not kept as a label. Where it cannot go - on a bond only a ring is fused, and an atom with no room takes nothing more - the field says why under it, and Enter draws nothing. One undo takes the group away.

A structure put down from the field never lies over what is already on the page. Where something is in the way, it goes in the nearest free room, and the view follows it if it lands out of sight. It never goes into a conversation's frame by itself: drag it in when you want the conversation to see it. One undo takes the structure away.

## A structure by its name {#by-name}

A name is looked up in online databases, through plugins that do it: add them in Settings, *Plugins*, or from *Look it up as a name…*, as told below. Once one is added, the *SMILES* icon is called *SMILES or name*. Each plugin says which names it takes - one English names, another Japanese names, say - and a name is looked up at every plugin that takes it, together.

1. Double-click empty space and type the name - aspirin, say.
2. Under the field, the last row reads *Look up “aspirin” at*, then the names of the plugins that take it. Nothing leaves the computer while you type: the name goes out only when you choose that row, with a click or with Enter.
3. The first time, Meno asks whether names may go there, for each plugin in turn: the question names the place and the plugin, and says that each name you choose to look up goes there and nothing else does. *Allow* lets it; *Not now* sends nothing there, and says so. Settings, *Network*, lists what you allowed under *Allowed*; *Withdraw* takes it back.
4. While the name is looked up, the row says *Looking up…*. Meno waits for every plugin asked.

One compound found among all the answers is drawn at once, as a typed SMILES is, and one undo takes it away. Several are listed, none chosen for you: under each database's name where more than one found any, each in that database's own order, by its name, formula and number in the database, with what is not plain about it, such as *1 of 3 stereocentres not defined*. Click one, or choose it with the arrows and press Enter. The databases where nothing has that name are said under the field.

Before anything is drawn, Meno checks the structure it reads against the formula and charge the database gives. Where they differ, nothing is drawn, and the field says both formulas. Some databases give the structure alone: then the formula and the rest are Meno's own reading of that structure. A stereocentre or a double bond the database leaves undefined is drawn open, and Meno says so.

- Offline, the row is dimmed and says the plugins need the network.
- Settings, *Chemistry*, lists the plugins that look names up and which names each takes.
- With no plugin added that takes the text, text that reads as no structure is answered under the field by what went wrong, and *Look it up as a name…*. Choose it for the plugins online that look names up, each offered as *Add* and its name (*List the plugins online* first, where they are not listed yet). Once one is added, press Enter to look the name up.
- Nothing is kept: the same name looked up twice goes out twice.

## Bonds and atoms {#bonds}

Point at an atom, and it lights up: what comes next is done to it.

- Double-click an atom to draw one bond out of it, where there is room.
- Double-click and drag to lead the bond where you want it. It snaps to the usual angles; pause while dragging, and it goes exactly where the pointer is.
- Drag an atom to move it. Dropped on another atom, it becomes that atom.
- Drag a bond to move it with its two atoms. It keeps its length and direction and snaps to where the bonds to its neighbours take the usual lengths and angles; a ring's bond pulled a little stays in the ring. Pulled straight out of its ring, it goes out one bond length at a time, unless one of its two atoms carries another bond out of the ring. It never lands on another atom. Hold Shift to keep it straight across or straight up and down; hold ⌘ (Alt on Windows), or pause while dragging, and it goes exactly where the pointer is. Escape before you let go puts it back; ⌘Z (Ctrl+Z) takes the move back. A bond that is chosen moves what is chosen.
- Lead a bond onto an atom already there, and it closes the ring.
- Point at a bond and press 1, 2 or 3 to make it single, double or triple. Press 1 again on a single bond for a wedge, again for a hashed wedge, and again for a plain bond; the next wedge then has its narrow end at the other atom. Press 2 again on a double bond to move its second line. A key changes only the bond under the pointer.
- Double-click a bond to make it double; triple-click it to make it triple. Double-click a double bond to move its second line.
- Click a bond to choose it, and click it again to turn it: a double or triple bond becomes single; a single bond goes round wedge, hashed wedge, and plain with its other end narrow. Each click after that turns it again.
- Where two bonds of a structure cross, right-click one of them near the crossing, click *Crossing* and choose *In front* or *Behind*. The bond behind is drawn with a gap where it passes the other. *No gap* takes the gap away.

## Chains and rings {#chains}

Double-click empty space and choose *Chain* from the icons, or choose *Chain from here* on an atom's right-click menu. Then move the pointer without pressing the button: the chain follows it a bond at a time, along a honeycomb of the drawing's own lengths and angles. Lead it back, and it takes bonds back. Click to end it; Escape lets it go.

- Lead it round a hexagon, back to where it went through, and it closes a six-membered ring.
- Lead it on round the next hexagon, over the bond the two share, and it closes that ring too: fused rings - naphthalene, phenanthrene - come in one stroke.
- Rings of other sizes, such as a cyclopentane, are drawn bond by bond, or typed by their size in the field ([above](#quick-add)).

## A chair {#projections}

Double-click empty space and open *Projections*, then choose *Chair*: a cyclohexane chair is put down where you double-clicked, drawn as a chair is drawn, seen from above and from the right, every bond plain.

- For the view from the other side, double-click on the chair you just put down, before doing anything else, and choose *Chair* again; again, and it comes back. Each is one step to undo. Opened anywhere else, *Chair* puts down another chair there.

- Double-click an atom of the chair and drag out a bond: it goes to one of the atom's two places, axial or equatorial, whichever is nearer the pointer, and says which. It cannot be left between the two. Where a group makes a stereocentre, right-click it and choose *Show R/S* to see its R or S.
- Press and hold the chair to choose it whole, and right-click it for *Flip chair* - the ring flips, each group stays on its own face, and the compound is the same - and *Draw flat*, which lays the structure out flat with wedges. *Clean up this structure* keeps the chair as it is drawn and tidies the groups on it.
- Right-click a bond of the chair's ring for a second chair fused on it: *Fuse a chair, trans*, *Fuse a chair, cis on the upper face* or *Fuse a chair, cis on the lower face*. Once the ring carries a group the two cis fusions are different compounds, so both are offered. Undo takes the new ring away.
- A chair states the configuration of every centre in it. To leave one open, make its bond wavy.
- A 3D structure made from a chair takes the drawing's configuration, not the conformation it is drawn in.
- A cyclohexane ring already drawn flat, with its wedges: right-click inside the ring for *Draw as chair*. Each group goes to the place that keeps its configuration, the chair with fewer groups axial; *Flip chair* gives the other, *Draw flat* takes it back. A centre left open stays open, on a wavy bond. Where the drawing gives no configuration at all, the item says so instead: a chair would state one. Which chair is drawn is a convention, not a statement of the favoured conformer: 1-methyl-1-phenylcyclohexane comes out with its phenyl equatorial, and a few pyranoses (alpha-D-idopyranose, alpha-D-altropyranose) in their other chair, since a CH2OH counts as one group like an OH. *Flip chair* gives the other.

Beside *Chair*, *Projections* has a Haworth ring of six atoms (a pyranose); double-click on the ring you just put down, before doing anything else, and choose it again for one of five (a furanose). It is seen from slightly above with the ring oxygen behind, its front bond bold and the two bonds beside it wedge-shaped. A bond led out of a ring atom goes straight up or straight down the page, and the tip says which. The next bond out of that group turns aside, so a CH2OH reads as CH2 and OH; make that bond triple and it straightens, as a nitrile is drawn. A group pointing into the ring - such as a CH2OH on C-5 pointing down - has room for one label: type CH2OH on its atom.

*Projections* also has a Newman projection: two carbons seen end-on, drawn at one place with a circle round them. The front carbon's bonds meet at the circle's centre; the back carbon's start at its rim. A bond led out of either carbon goes to one of its three places, and the tip says *front* or *back*. Drag a bond's end round the circle to turn all three groups of its carbon together; the compound is the same. Neither carbon can be given a label.

## Labels {#labels}

Point at an atom and type: O, NH2, OMe, Ph. The label is written where it stands, and kept when the pointer moves on. To change a label, click the atom to choose it, then click it again: the atom pulses, and a moment later its label opens with its text selected, so what you type replaces it; a carbon drawn as a corner opens empty. Press Enter to keep it, or Escape to leave it as it was; kept unchanged, it adds no step to undo. A second click within that moment draws a bond instead, and a key pressed then does what it always does. *Edit label* on the atom's right-click menu opens it too.

With several atoms chosen, point at one of them or at empty space and just type: the label goes to every chosen atom, and a small count says how many. Press Enter to keep it, Escape to let it go. One atom chosen takes the label the same way. Pointing at an atom that is not chosen, that atom alone takes the label, whatever is chosen. With a whole molecule chosen, only the atom you point at takes the label; pointing at empty space, typing does nothing.

A label is read as a chemist means it: typed small, tbscl becomes TBSCl, and the name of a reagent or a ligand is read before a metal's symbol. Where Meno keeps something other than what you typed, the atom's right-click menu has *As typed:* and your text, to keep it as you typed it.

- *Label side*, on the menu of a label such as OH, NH or OMe, sets the side the label runs to: *Left* writes HO or MeO, *Right* OH or OMe, and for a label with H, *Above* and *Below* put the H over or under the symbol. *Automatic* lets Meno choose again. Only the sides no bond of the atom points to are offered, so the H or the group never sits on a bond. With atoms chosen, it sets each of them that can take that side. If an edit later leaves the side on a bond, or the label can no longer take it (retyped, or its H gone), the side goes back to *Automatic* with that edit, and Undo brings both back. The side stays when you move the atom, clean up the structure, or copy it; when you rotate the structure or turn it over, the side turns with it, so an OH set to *Right* reads HO after *Turn over left to right*.
- *Expand abbreviation*, on the menu of a label such as OTBS, draws the group out.
- To keep a group of your own as a label, draw a box round its atoms and choose *Save as abbreviation…* on the right-click menu. It is kept in Settings, [*Dictionary*](settings#dictionary).
- Words on the page that are one atom's label, such as PF6- written as text beside a cation, become that label with *Make atom label* on the words' right-click menu. The words give way, where they stand, to one atom carrying the label: a structure of its own, counted in the formula and the SMILES as any label is. Undo brings the words back. Where the words are not an element, a group or a formula Meno reads, such as "cat." or "rt", the row is grey; point at it to see why.

## Right-click: what an atom or a bond can be {#menus}

Right-click an atom or a bond for what can be done to it: a row of icons, each saying its name as the pointer rests on it, then a list. A menu holds only what acts on what its first line names. A right-click chooses what it is on; the first line says *This atom*, or *3 atoms* when you right-click one of several atoms chosen - the menu is then an atom's, and acts on each of them; several bonds chosen give a bond's menu the same way (*2 bonds*). Atoms and bonds of a structure chosen together - *1 atom, 2 bonds* - give one menu with what acts on all of them: *Charge one up*, *Charge one down*, the bonds' kinds, *Clean up this part*, *Colour…*, *Delete*, *Unpaired electron* and *Magnification*. Where the whole structure is chosen, its menu is the structure's: *This structure*, or *3 structures*. A choice of other kinds together - *3 atoms, 2 arrows* - has a menu of its own. Where a menu offers one of several, such as *Label side*, it is one row saying the one chosen now: click it and the others open under it; click one and the row closes on it. Cut and copy with ⌘X and ⌘C (Ctrl+X and Ctrl+C on Windows), or on the menu of what is chosen.

- An atom: the icons are *Charge one up*, *Charge one down*, *Electron-pushing arrow*, *Fishhook arrow*, *Arrow between atoms*, *Colour…* and *Delete atom*. The list holds *Edit label*, *Label side* (where the label has a side to choose), *Chain from here* (where the atom has room for another bond), *Unpaired electron*, and *Show R/S* where it can be a stereocentre.
- A bond: the icons are its kinds - *Single bond*, *Double bond*, *Triple bond*, *Wedge*, *Hashed wedge* - then *More kinds of bond*. The icon of the bond's own kind is drawn as the bond lies; press it again to turn a wedge's narrow end to the other atom, or to move a double bond's second line. With several bonds chosen, a kind is set on all of them. *More kinds of bond* opens a second row: *Wavy bond*, *Bold bond*, *Bold dashed bond*, *Dashed bond* and *Dative bond*. *Colour…* and *Delete bond* are last. The list holds *Electron-pushing arrow*, *Fishhook arrow* and *Arrow between atoms*, and *Crossing* - *In front*, *Behind* or *No gap* - where it crosses another bond.
- Inside a ring: *Colour…*, and *Draw as chair* where the ring can be drawn as one, *Flip chair* on a chair and *Draw flat* on a ring drawn in depth - each on that ring alone, every other ring keeping its form ([A chair](#projections)).
- A structure chosen whole - press and hold it, or draw a box round it: the icons are *Clean up this structure*, *3D structure*, *Colour…*, *Cut*, *Copy* and *Delete structure*. The list holds *Clean up with options* ([Tidying a drawing](#clean-up)), *Add text*, *Magnification*, *Copy as SMILES*, *Export…*, *Turn over left to right*, *Turn over top to bottom*, *Slide around this*, *Box around this* and *Save as abbreviation…*, and what the structure has besides, such as *Flip chair*. Right-click empty space beside it for the same menu, with *Paste* first.

## Arrows for electrons {#electron-arrows}

A curved arrow shows where electrons go: with a full head for a pair, with a half head - a fishhook - for one.

The quickest way is a right drag: press the right button on the atom or the bond the electrons leave (or on the atom's charge, its radical dot, or the lone-pair dots at the tail of an arrow already leaving it), drag to the atom or the bond they go to, or to the gap between two atoms where a bond forms, and let go there. On a trackpad, press with two fingers and drag; on a Mac, a drag with Ctrl held does the same. An arrow from an atom with an unpaired electron is a fishhook; from any other atom, or from a bond, it has a full head. Let go on nothing, or press Escape, and nothing is put down. Each arrow is one ⌘Z (Ctrl+Z on Windows). A right-click without a drag opens the menu as the button comes up (on a Mac, a Ctrl-click does the same).

An arrow begun from empty space is put down with a full head; *Fishhook (half head)*, on its right-click menu, makes it a fishhook.

1. Double-click empty space, open *Scheme*, and choose *Electron-pushing arrow*.
2. Click the atom or the bond the electrons leave.
3. Move the pointer with the button up: the arrow follows it to the atom or the bond under it, or to the gap between two atoms where a bond forms.
4. Click there to put it down. Or, at step 2, press on the atom or bond and drag to where the arrow goes, and let go there.

A click on nothing, or Escape, lets it go. The arrow stays with its atoms as they are moved or cleaned up. Drag its line to bend it; right-click it for *Full head*, *Fishhook (half head)*, *Colour…* and *Delete arrow*, and, where it was bent by hand, *Bend as Meno does*. An arrow from a negative charge has *From*: *The charge* or *A lone pair*. Reaction arrows are on the page on [slides](slides#arrows).

## Choosing what to work on {#selecting}

- Click once to choose, and again to change. A click on an atom or a bond chooses it alone, without anything else; a click on one atom or bond of several chosen chooses it alone. A click again on what is chosen alone changes it: a bond turns, and an atom's label opens. Hold ⌘ (Ctrl on Windows) and click to add or take out an atom or a bond, or hold Shift and click to take everything along the bonds from the last atom chosen to this one. A bond is also chosen with a right-click, a box or a lasso.
- Press and hold on an atom or a bond to choose its whole structure; drag from there to move it.
- Press and hold anything else on the page to choose it with what belongs to it, then drag from there to move all of it: a reaction arrow with the words over and under it; words over an arrow with that arrow and all its words; a compound number with its structure; a catalytic cycle with what lies on it; a set with what it holds; a workflow step with every step wired to it and the wires between them; a conversation's card with what lies in its frame. Where all of that is chosen already, along with more, a long press - on an atom or a bond too - keeps what is chosen, and the drag moves all of it. While you hold, the colour of what is chosen spreads over what it will take. Holding ⌘, Shift or Option (Ctrl, Shift or Alt on Windows) makes no long press. A click on an arrow still chooses the arrow alone, so moving or deleting it leaves its words where they are.
- Hold Option (Ctrl on Windows) and drag from something to drag a copy of it: from an atom or a bond, a copy of its whole structure; from what is chosen, a copy of all of it. The original stays where it is; the copy is chosen when you let go. ⌘Z (Ctrl+Z) takes the copy away; Escape before you let go puts nothing down. You can also press Option (Ctrl) while you are already moving something: the copy appears under the pointer and the original slides back to where it started. Let go of the key and it is a move again. Shift, too, works from the moment you press it or let go of it during a drag. This holds for arrows, words and 3D views dragged on their own as well, but not for a single atom or bond pulled out of its structure.
- Hold Shift and drag to keep a move straight across or straight up and down. While anything is moved, hold ⌘ (Alt on Windows) to move it without the guide lines.
- ←, →, ↑ and ↓ move what is chosen - a structure or part of one, arrows, words, pictures, 3D views, PDFs, workflow steps, conversations, anything on the page; atoms chosen in a 3D view move the whole view - by one pixel of the screen at any zoom, or by ten with Shift held. Hold a key to keep it moving; one press, or one hold until every key is let go, is one ⌘Z (Ctrl+Z). When you let go, things settle as they do when you let go of a drag: a set's frame fits what it holds, and what you left across a frame's edge or on a conversation's card moves off it - in the same ⌘Z. In a text field or an open menu the keys are the field's or the menu's, and with the pointer over a PDF that is not chosen, ← and → turn its pages.
- Press and hold on empty space, then drag, to choose what a box holds - with Option (Alt on Windows) held, what a lasso encloses.
- ⌘A (Ctrl+A) chooses everything; a click on empty space, or Escape, nothing.
- An electron arrow, a charge, an R or S, an E or Z, and a workflow's wire are chosen the same way: a click chooses one alone, ⌘ (Ctrl) and a click adds it or takes it out, pressing and holding chooses it, and a box or a lasso takes an arrow when both its ends and the top of its curve are inside, a wire when both its ends are taken. ⌘A (Ctrl+A) takes them all. Delete takes the arrows and wires chosen away, and puts a charge, an R or S, or an E or Z chosen back where Meno puts it. A chosen arrow still bends when you drag it, and a drag from a wire moves the page; the arrow keys move neither. A chosen charge moves with what is chosen. Right-click one to choose it alone, unless it is chosen already.
- Drag a charge, an R or S, or an E or Z to put it where you want it. It snaps onto the place Meno puts it, and level with or straight above or below its atom and the marks of its neighbours; hold ⌘ (Alt on Windows) to move it freely. Double-click it to put it back.
- A workflow's step, a set and a conversation are chosen by a click as well: a step by its card, a set by its tab, a conversation by its card or its tab. Click a step again, when it alone is chosen, to open its options; Enter does the same. Double-click a conversation's tab or card to read it in the column on the right ([Workflows](workflows#steps), [Conversations](conversations#frame)).

Right-click what is chosen for what acts on all of it: a structure chosen whole, or several, to clean it up, make it in 3D, colour, cut, copy or delete it; several atoms, or several arrows, for what one's menu does, on each. Empty space beside what is chosen gives the same menu, with *Paste* first; for the page's own menu - *New text*, *Fit to content*, *Styles…* - click empty space first, so that nothing is chosen, then right-click it.

## Tidying a drawing {#clean-up}

Press and hold a structure to choose it whole, right-click it and choose *Clean up this structure* - or, for several chosen, *Clean up these structures*. Meno lays it out again as such structures are drawn in papers, and you can go on from there.

A pyranose, or a chain of them such as lactose, is drawn as chairs where it is clear which chair each ring takes: every centre of the ring given, and one chair clearly preferred. Every bond of a chair stands exactly axial or equatorial, so its position can be told from the drawing; a ring whose link to the next would otherwise run straight through the O between them, or fold back, is drawn turned over, seen from its other side. So too the sugars of a glycoside, such as phenyl beta-D-glucopyranoside or a steroid's 3-O-glucoside: the rest of the structure is drawn as it would be with the sugars flat, only the atom the sugar hangs from turned a little where the chair's bond needs it, and the chairs hang from it, provided nothing then lies on anything else. Any other sugar is drawn flat, with wedges. To have one tidy draw every sugar flat, use *Clean up with options*, below.

To tidy a structure once in a way other than the usual, right-click it, chosen whole, and choose *Clean up with options*, first in the list. It opens under itself, with a row for each option that can change something for that structure and *Clean up* last. Click an option's row for its choices and choose one; the row closes on it, and nothing on the page moves yet. *Clean up* tidies the structure as you chose, one step for ⌘Z (Ctrl+Z on Windows). Escape, or a click anywhere else, closes it and changes nothing. Each time it opens, every option is back at its first choice - what *Clean up this structure* does - and nothing of what you chose is kept.

- *Labels*: *Auto* writes groups such as OAc, OBz or PPh3 by name, as *Clean up this structure* does, and an ion on its own such as PF6- as its formula. A label already on the page, whoever typed it, is judged the same way: an OTBS on an oxygen stays as it is, but a Ph typed on a carbon is drawn out, since Meno writes Ph by name only on an atom other than carbon. *Written by name* writes every group Meno has a name for, Me and Et included, largest first, as long as at least two atoms stay drawn. *Written by name, alkyls drawn* does the same, except that an alkyl on a carbon, such as methyl, ethyl, isopropyl or tert-butyl, stays drawn as lines, and a group with a ring, such as Ph, is written only where the structure has another ring (a protecting group such as Ts on an oxygen or a nitrogen is written in any case). So anisole gets OMe with its ring drawn, trifluorotoluene gets CF3, and toluene stays as drawn. *Drawn out* draws every group out, labels already on the page too, as a structure put down from a SMILES is drawn. *Kept as written* keeps every label on the page as it is and writes no other. A label Meno cannot draw out, such as R, stays as it is whichever you choose.
- *Way round*: *Standard* turns the structure the way it is usually drawn, as *Clean up this structure* does, however it lay; *As it lies* tidies it and then turns it, by a step of 30 degrees, to lie as near as it can to how it lay - a steroid you turned a quarter turn comes back a quarter turn round. Right-click a bond of the structure for two more: *This bond level* and *This bond upright* turn the tidied structure until that bond lies exactly level, or upright, by the smaller of the two turns. The structure is only turned, never mirrored or made larger or smaller, and no R or S appears. Not offered for a structure with a chair, a cage or another ring drawn in perspective, which is never turned.
- *Chairs*, for a structure with a sugar: *Auto* draws a sugar ring as a chair where it is clear which chair it takes, as above; *Flat* draws every sugar ring flat with wedges, and lays a chair or a Haworth ring you drew flat too.

A steroid is drawn as steroids are always drawn: rings A and B in a level row with C and D above and to the right, so that C-3 is at the lower left and C-17 at the upper right, and the methyls C-18 and C-19 stand straight up. This holds whatever hangs from it: a sugar on C-3 is drawn beside the steroid, never the steroid turned round to suit the sugar, and where a group crowds one of the methyls, the group is moved, not the methyl.

Three or more rings fused in a row, as in abietic acid or a steroid, lie level or rise to the right; they never fall to the right. Abietic acid is drawn with its acid ring at the lower left. Where a molecule's only two ring systems are joined by one bond and the main one is a single ring, the main one is drawn at the lower left of the other: nicotine's pyridine ring sits at the lower left of its pyrrolidine ring. The main one is the one with the larger ring, then the one with more double bonds, then the one with more heteroatoms.

A macrocyclic lactone - a ring of twelve or more atoms with an ester in it, such as erythromycin - is drawn with its lactone at the lower left, the ring numbered counterclockwise from the ester's carbonyl carbon. Sirolimus, tacrolimus and amphotericin B are drawn so too. This decides only how the whole ring is turned and whether it is mirrored; the ring's shape is chosen as before. A ring that is a cyclic peptide's, such as valinomycin's, is drawn by its amino acids instead, and one that carries rings fused or spiro-joined to each other, such as ivermectin's, lies as those rings set it.

A nucleoside is drawn as nucleosides are always drawn: the ring O of its five-membered sugar ring at the top, C-1' on the right with the base to its right, and C-5' up and to the left of C-4', so that the phosphates of a nucleotide such as ATP run off to the left. Adenosine, guanosine, uridine, thymidine and cyclic AMP are drawn so, and a nucleoside within a larger molecule as on its own. NAD+ is drawn with its two nucleosides one above the other, each drawn as above, and the diphosphate upright on the left between them.

A single group on an atom of a ring drawn flat stands out from the ring, within 30 degrees of the line straight out (24 on a five-membered ring), wherever there is room for it. Where a group beside it is in the way, that group is turned aside or drawn a little longer instead: ouabain's 1-OH stands out from ring A, and the CH2OH on C-19 beside it is moved.

An amino acid is drawn as amino acids are always drawn: the backbone level, the side chain on the left, the COOH on the right with its C=O straight up and the NH2 straight down. A ring on the side chain, such as tryptophan's indole, is turned to fit the backbone, never the backbone to suit the ring; proline lies with its ring on the left and the ring's NH low. A peptide's main chain is a level zigzag from the N end at the left to the C end at the right, through every alpha carbon, and each side chain hangs from it, however long: in aspartame the NH2 is the chain's left end and the CH2COOH hangs below it. Glutathione's chain runs through its glutamate's side chain, which joins the cysteine.

A fatty acid lies level with its COOH at the right and its C=O straight up, and each cis double bond is a step in the level chain, as in oleic acid. A fatty acid with three or more cis double bonds in a row, such as arachidonic acid, is drawn folded back on itself, its COOH end above its tail. A lipid's acyl chains lie level from their carbonyls, each C=O up, and run straight to their ends: POPC's two chains lie side by side to the left of its glycerol. In a triglyceride such as triolein, two chains lie side by side to the left and the third runs to the right. An acyl chain of this kind on another structure, such as the octadienoyl on bryostatin 1's ring, lies level from its carbonyl in the same way.

To tidy only part of a structure - a chain or a ring that has come out of shape - choose its atoms and press ⇧⌘K (Ctrl+Shift+K on Windows), or right-click and choose *Clean up this part*. That part is drawn again and the rest of the structure stays exactly where it is. Where the part cannot be tidied on its own, for example when it is joined to the rest by a double bond, nothing moves and Meno says why. To have one of its bonds lie level or upright as well, right-click that bond and choose *Clean up with options*, first in the list, then *Way round*: the whole structure is turned as one until the bond lies so, and the part is tidied.

Where a centre's wedges say no configuration - a wedge and hashes drawn crossed, two of its bonds in a line, a wedge at an amine's N or at a metal - the structure is tidied all the same, and that centre is left without a wedge, ringed, dashed, with a small mark at the structure's top right. Point at the ring, or at the mark, to read why. One ⌘Z (Ctrl+Z on Windows) brings the drawing back as it was, wedges and all; wedge the centre again and its ring goes.

Now and then a structure put down from a SMILES or a name cannot be laid out without an atom lying on another atom or on a bond. It is put down all the same, each such atom ringed, dashed, with a small mark at the structure's top right saying how many. Move a ringed atom clear and its ring goes. A structure put down as it came, because it could not be laid out, is tidied from what was read with it, until you change it.

## Undo {#undo}

⌘Z (Ctrl+Z on Windows) takes back the last thing done. In the middle of a stroke - a chain, an arrow, a box being drawn - it lets that stroke go and nothing more.

The arrow curving back, at the top right by Settings, does the same with a click - while you are typing a label or a text, or in a field, it takes back what you typed there, and you go on typing. Hold it, or right-click it, for the history: the steps you can go back to, newest at the top. Choose one to go straight back to it, or choose a faint step above *Now* to do it again. Where going back would take away a step that is still running, you are asked first, as when you delete it.

## Into Word and PowerPoint {#office}

Copy what is chosen (⌘C, or Ctrl+C) and paste it into a Word document or a PowerPoint slide. It goes in as a drawing that keeps Meno's own record of it.

- On a Mac: to change it, copy it in Word or PowerPoint - or drag it - back onto Meno's page. It comes back as the structure it was; change it, and copy it over again.
- On Windows: double-click it in Word or PowerPoint, and Meno opens it. What you change there goes back into the document.
- The labels are set in IBM Plex Sans, Meno's label font. Meno installs it for you - on Windows when Meno is installed, on a Mac when Meno first starts - and Settings, *Copied pictures*, says whether it is installed. To send a presentation to someone who does not have it, turn on PowerPoint's *Embed fonts in the file* (in *Options*, *Save*) before saving, and the labels look the same on their computer.
