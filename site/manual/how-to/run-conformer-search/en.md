# Run a conformer search on several molecules at once

Put two structures on the page, make them one set, and send the whole set through a conformer search, *Remove duplicates* and an energy window in one go.

1. {#open-quick-add} Double-click an empty spot high on the left of the page. A row of icons opens.
2. {#smiles} Choose *SMILES*. A field opens.
3. {#type-first} Type `CCCC` and press Enter. Butane is put down.
4. {#open-quick-add-again} Double-click an empty spot below it. The row of icons opens again.
5. {#smiles-again} Choose *SMILES* again.
6. {#type-second} Type `CCCCC` and press Enter. Pentane is put down under butane.
7. {#choose-both} Press ⌘A (Ctrl+A on Windows). Both structures are chosen.
8. {#right-click} Right-click one of them.
9. {#use-as-input} Choose *Use as input*. The two become one set, in a thin frame named *Input*, with a port, a small ring, on its right edge.
10. {#wire-out} Press on the port and drag: a line, a wire, comes out of it. Let go on empty space to the right. The steps that can take the set are listed there.
11. {#rdkit-group} Choose *RDKit* in the list. Its steps open under it.
12. {#conformers} Choose *Conformers*. The step's card is put down, wired to the set, with a frame for its results, *Conformers*, to the right. It can run with its options as they are, and says *Ready*.
13. {#window} Click the card to choose it, and click it again to open its options. Double-click the `5` in the field *New conformers within* and type `3`. The search ends once a round of it brings no new conformer within 3 kcal/mol of the lowest. The 5 is Meno's choice, and yours to change.
14. {#close-options} Press Escape. The options close, and the card still says *Ready*.
15. {#wire-duplicates} Drag a wire out of the upper port on the search card's right edge, the one that leads to the frame *Conformers*, and let go on empty space lower and to the right. The steps that can follow are listed there.
16. {#meno-group} Choose *Meno* in the list. Its steps open under it.
17. {#duplicates} Choose *Remove duplicates*. Its card takes the place of the frame *Conformers*, wired after the search. It can run with its options as they are, and says *Ready*. It has two exits on its right edge: the upper one leads to a new frame, *Unlike*, and the lower one is named *Alike*.
18. {#wire-on} Drag a wire out of the upper port on the right edge of the *Remove duplicates* card, the one that leads to the frame *Unlike*, and let go on empty space, lower and to the right. The steps that can follow are listed there.
19. {#energy-window} Choose *Energy window*. Its card takes the place of the frame *Unlike*: what *Remove duplicates* keeps now goes on to it, along the wire named *Unlike*. The card is open at its options.
20. {#energy-within} Click the field *Within* and type `3`. A conformer is kept where it lies within this of the lowest of its compound. It is a value of its own, apart from the one in step 13.
21. {#close-energy-options} Press Escape. The options close.
22. {#run-menu} Right-click an empty spot on the page.
23. {#run-all} Choose *Run all*. The search runs, then *Remove duplicates*, then the energy window, each card saying how far it has got.
24. {#fit} When all three cards show a tick, press ⌘1 (Ctrl+1 on Windows), *Fit to content*. The page is fitted to the window. The search card gives all the conformers it reached, for these two structures 200. *Remove duplicates* keeps the 10 that are unlike each other, and puts the 190 that repeat one of them in the frame *Alike*. *Energy window* keeps those of the 10 within 3 kcal/mol of the lowest of each compound, 8 of them, in the frame *Within 3 kcal/mol*, and puts the other 2 in the frame *Outside it*. The counts you see may differ from these.
25. {#let-go} Click an empty spot on the page. The workflow stands whole on the page: the set, its three steps, and the frames with what each of them made.
