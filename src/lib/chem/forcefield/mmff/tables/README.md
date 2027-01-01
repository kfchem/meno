# The tables of MMFF94 and MMFF94s

`text` holds the parameters of the force fields MMFF94 and MMFF94s, one table a file, and nothing else. They are those published with

- T. A. Halgren, J. Comput. Chem. 1996, 17, 490, 520, 553 and 616; T. A. Halgren and R. B. Nachbar, J. Comput. Chem. 1996, 17, 587;
- T. A. Halgren, J. Comput. Chem. 1999, 20, 720 and 730 (MMFF94s);

and with these papers' supplementary material, written here in a form of Meno's own. The numbers are not Meno's work: Meno's licence covers the code that reads them, not the numbers.

The tables' own notices, which each file here carries at its head too:

> Copyright (c) Merck and Co., Inc., 1994, 1995, 1996. All Rights Reserved.

and, of the two tables that are MMFF94s's alone (`text/outOfPlaneStatic.ts`, `text/torsionsStatic.ts`):

> Copyright (c) Merck and Co., Inc., 1994, 1995, 1996, 1997, 1998, 1999. All Rights Reserved.

No other folder of Meno holds any of these tables. `index.ts` here, and `parameters.ts` and `rules.ts` beside this folder, are all that reads the files in `text`, but for a test that compares the rules with them.
