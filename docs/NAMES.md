# Names

Meno reads the name of an organic compound, and writes one, by the 2013 recommendations of IUPAC (Nomenclature of Organic Chemistry), cited here and in the code by rule number. The code is `src/lib/chem/names`, pure: text in, structures out, and back.

- `table.ts`, `table/`: the one table. Every word of nomenclature is a row there, with its structure, its rule and its status (`preferred`, `general`, or `read` for an older form), and stands nowhere else.
- `words.ts`: the words found at every place of the text, left out vowels restored (P-16.7), numerical terms put together (P-14.2.1.2), locants.
- `grammar.ts`: every way those words stand together, as trees.
- `build.ts`: each tree made into structures, one for each way the name leaves open.
- `read.ts`: `readName(text)` gives `readings`, each a different compound (`identity`), or `stopped`: one sentence and the place in the text.
- `write.ts`: `writeName(structure)` gives `{ name, preferred }`, or `{ none }`: one sentence why there is no name.
- `table/kept.ts`: structures whose preferred name is a retained word the table does not have yet.
- `refusals.ts`: the sentences.

## What is read

Chains of any length and rings of carbon (P-21.2.1, P-22.1.1), double and triple bonds (P-31.1), benzene; alkyl groups and the other simple, compound and complex groups on them (P-29, P-35.2, P-63.2.2), one suffix of the kinds of table 3.3 from acids to imines but sulfonic acids, hydrazides and peroxols; esters, each group named before the acid (P-65.6.3); amines on ammonia as the parent (P-62.2.1.2); locants before the part they belong to, and before the parent as they stood in 1979; R, S, r, s, E, Z, rac, rel, and cis or trans where they can speak of one pair only.

## What a name leaves open

A name whose places are left out (P-14.3.4) is read every way it can be; the ways that are one compound are one reading, the others are all given and none is chosen. Three things narrow them, each only while another way stays: a chain on a chain that would have made the parent longer (P-44.3), a ketone at a chain's end (P-64.1.1), and a reading that leaves out a place or a compound group's brackets (P-16.5.1.1) beside one that does not. A descriptor is set on the structure and worked out again from it: one that the structure cannot have stops the reading.

## What is written

The units of a name and their numberings come from `perception/locants.ts` (`namingOf`, its level 3): every parent and every numbering that the rules without a name leave. `write.ts` names each and takes the one with the most groups, the lowest locants, the lowest in the order of citation (P-45.2, P-14.4 (g)), then R before S and Z before E. Its words are the preferred rows of the table, found by their structure, so a row added there is written too.

A name is given only when `readName` reads it back to one structure, the one given, with its configuration. `preferred` is true only where each choice was made by a rule that is built. It is false for a structure in `table/kept.ts` and where the preferred name may be of a kind that is not built: a multiplied parent (P-45.1.1), skeletal replacement (P-51.4), rows of like heteroatoms, acyl groups named as chains, a choice left to the order of names (P-45.5). Such a name is right all the same.

Not written: any ring but a single one of carbon atoms, ions, salts, radicals, isotopes, compounds built on another atom than carbon, acids other than carboxylic ones, acid halides, anhydrides, and a centre whose configuration hangs on another that is not stated.

## What is not read yet

Retained parents but benzene (phenol, aniline, acetic acid), rings with heteroatoms, fused, bridged, spiro and joined rings, `hydro`, skeletal replacement, groups with two free valences between two parents, other functional class names (chlorides, ethers, ketones), ions, isotopes, and names turned round as in an index.
