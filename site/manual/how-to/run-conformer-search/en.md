# Run a conformer search on several molecules at once

Put two structures on the page, make them one set, and send the whole set through a conformer search and an energy window in one go.

1. {#open-quick-add} Double-click an empty spot high on the left of the page. A row of icons opens.
2. {#smiles} Choose *SMILES*. A field opens.
3. {#type-first} Type `CCCC` and press Enter. Butane is put down.
4. {#open-quick-add-again} Double-click an empty spot below it. The row of icons opens again.
5. {#smiles-again} Choose *SMILES* again.
6. {#type-second} Type `CCCCC` and press Enter. Pentane is put down under butane.
7. {#choose-both} Press ⌘A (Ctrl+A on Windows). Both structures are chosen.
8. {#right-click} Right-click one of them.
9. {#use-as-input} Choose *Use as input*. The two become one set, in a thin frame named *Input*, with a port, a small ring, on its right edge.
10. {#wire-out} Drag a wire out of the port and let go on empty space to the right. The steps that can take the set are listed there.
11. {#rdkit-group} Choose *RDKit* in the list. Its steps open under it.
12. {#conformers} Choose *Conformers*. The step's card is put down, wired to the set, with a frame for its results to the right. The card is open at its options and asks for a window, in kcal/mol, for new conformers.
13. {#window} Click the field *New conformers within* and type `3`. The window is a choice of yours: Meno sets none.
14. {#close-options} Press Escape. The options close, and the card says *Ready*.
15. {#wire-on} Drag a wire out of the port on the card's right edge and let go on empty space, lower and to the right. The steps that can follow are listed there.
16. {#meno-group} Choose *Meno* in the list. Its steps open under it.
17. {#energy-window} Choose *Energy window*. Its card is put down, wired after the search, and is open at its options.
18. {#energy-within} Click the field *Within* and type `3`.
19. {#close-energy-options} Press Escape. The options close.
20. {#run-menu} Right-click an empty spot on the page.
21. {#run-all} Choose *Run all*. The search runs, then the energy window, each card saying how far it has got.
22. {#fit} When both cards show a tick, press ⌘1 (Ctrl+1 on Windows), *Fit to content*. The page is fitted to the window. Each card says how many conformers it found or kept, and the frames to the right hold them: one for the conformers *Within 3 kcal/mol* of the lowest of each compound, one for those *Outside it*. The counts you see may differ from these.
23. {#let-go} Click an empty spot on the page.
