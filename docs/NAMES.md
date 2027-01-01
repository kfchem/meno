# Names

Meno reads the name of an organic compound by the 2013 recommendations of IUPAC (Nomenclature of Organic Chemistry), cited here and in the code by rule number. The code is `src/lib/chem/names`, pure: text in, structures out.

- `table.ts`, `table/`: the one table. Every word of nomenclature is a row there, with its structure, its rule and its status (`preferred`, `general`, or `read` for an older form), and stands nowhere else.
- `words.ts`: the words found at every place of the text, left out vowels restored (P-16.7), numerical terms put together (P-14.2.1.2), locants.
- `grammar.ts`: every way those words stand together, as trees.
- `build.ts`: each tree made into structures, one for each way the name leaves open.
- `read.ts`: `readName(text)` gives `readings`, each a different compound (`identity`), or `stopped`: one sentence and the place in the text.
- `refusals.ts`: the sentences.

## What is read

Chains of any length and rings of carbon (P-21.2.1, P-22.1.1), double and triple bonds (P-31.1), benzene; alkyl groups and the other simple, compound and complex groups on them (P-29, P-35.2, P-63.2.2), one suffix of the kinds of table 3.3 from acids to imines but sulfonic acids, hydrazides and peroxols; esters, each group named before the acid (P-65.6.3); amines on ammonia as the parent (P-62.2.1.2); locants before the part they belong to, and before the parent as they stood in 1979; R, S, r, s, E, Z, rac, rel, and cis or trans where they can speak of one pair only.

## What a name leaves open

A name whose places are left out (P-14.3.4) is read every way it can be; the ways that are one compound are one reading, the others are all given and none is chosen. Three things narrow them, each only while another way stays: a chain on a chain that would have made the parent longer (P-44.3), a ketone at a chain's end (P-64.1.1), and a reading that leaves out a place or a compound group's brackets (P-16.5.1.1) beside one that does not. A descriptor is set on the structure and worked out again from it: one that the structure cannot have stops the reading.

## What is not read yet

Retained parents but benzene (phenol, aniline, acetic acid), rings with heteroatoms, fused, bridged, spiro and joined rings, `hydro`, skeletal replacement, groups with two free valences between two parents, other functional class names (chlorides, ethers, ketones), ions, isotopes, and names turned round as in an index.
