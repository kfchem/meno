# Names

Meno reads the name of an organic compound, and writes one, by the 2013 recommendations of IUPAC (Nomenclature of Organic Chemistry), cited here and in the code by rule number. The code is `src/lib/chem/names`, pure: text in, structures out, and back.

- `table.ts`, `table/`: the one table. Every word of nomenclature is a row there, with its structure, its rule and its status (`preferred`, `general`, or `read` for an older form), and stands nowhere else.
- `rings.ts`: where the atoms that are not carbon stand in a ring, and where its double bonds go by the hydrogen given; the same rules the other way give a ring its word and its hydrogen.
- `words.ts`: the words found at every place of the text, left out vowels restored (P-16.7), numerical terms put together (P-14.2.1.2), locants.
- `grammar.ts`: every way those words stand together, as trees.
- `build.ts`: each tree made into structures, one for each way the name leaves open.
- `read.ts`: `readName(text)` gives `readings`, each a different compound (`identity`), or `stopped`: one sentence and the place in the text.
- `write.ts`: `writeName(structure)` gives `{ name, preferred }`, or `{ none }`: one sentence why there is no name.
- `table/kept.ts`: the few structures whose preferred name is a retained word that no row has.
- `table/amino.ts`: the amino acids by their own names, each drawn in its L form.
- `salts.ts`, `writeSalts.ts`, `table/ions.ts`: salts read and written, and their ions.
- `table/everyday.ts`: older and everyday words, read and never written. `derive.ts`: names whose last word says what is made from a compound.
- `writeHydrides.ts`: what a name built on one atom of silicon, germanium, tin, phosphorus or boron cannot be sure of.
- `table/others.ts`: parents and acids built on another atom than carbon. `table/centres.ts`: what joins like parents.
- `refusals.ts`: the sentences.

## What is read

Chains of any length and rings of carbon (P-21.2.1, P-22.1.1), double and triple bonds (P-31.1), benzene; alkyl groups and the other simple, compound and complex groups on them (P-29, P-35.2, P-63.2.2), one suffix of the kinds of table 3.3 from acids to imines but peroxols; esters, each group named before the acid (P-65.6.3); amines on ammonia as the parent (P-62.2.1.2); locants before the part they belong to, and before the parent as they stood in 1979; R, S, r, s, E, Z, rac, rel, and cis or trans where they can speak of one pair only.

Parents that keep a name (P-22.1.3, P-34.1, P-62.2.1.1, P-63.1.1, P-64.2.1.2): phenol, aniline, toluene, xylene, anisole, acetone and the others of `table/retained.ts`; the kept acids with their esters and acyl groups (P-65.1.1, P-65.1.7), acyl groups by the rule (`-oyl`, `-carbonyl`, `-sulfonyl`), sulfonic and sulfinic acids and their esters, the hydrogen an acid keeps in an ester; benzyl, acetoxy, anilino and the other kept groups.

Rings with heteroatoms: the kept names of P-22.2.1, the names made from the atoms and the size of the ring for three to ten members (P-22.2.2), and atoms in place of carbon in any ring or chain (P-22.2.3, P-15.4). A ring with as many double bonds as it can have gets them anew from the hydrogen its name gives: indicated ("2H-"), added for a suffix ("2(1H)-one"), and the `hydro` prefixes with or without places (P-14.7, P-31.2).

Functional class names with groups of one free valence (P-15.2): ethers, sulfides, selenides, peroxides, disulfides, sulfoxides, sulfones, ketones, alcohols, halides, azides, isocyanates.

A row also says what the rules let be put on it (`substitution`). That is for writing: a name that goes past it is read where the places are known, as such names were allowed before, and only a word without places ("mesitylene") takes nothing.

Rings fused together that have a name of their own (`table/fused.ts`): the hydrocarbons and heterocycles of tables 2.7 and 2.8 that Meno numbers (naphthalene, indene, fluorene, indole, quinoline, purine, carbazole and their kin), phenoxazine and phenothiazine, and a ring of five to seven atoms with one to three N, O, S or Se fused to benzene ("1,3-benzothiazole", P-25.2.2.4). A row has the bare skeleton only; its locants come from `fusedNumberings` in `perception/locants.ts`, the same that number the atoms on the page. Older words are read beside them (chromene, isobenzofuran, 2-naphthyl), and "benzofuran" without a place is the 1-isomer.

Two to six like rings joined in a row by single bonds (P-28): "1,1'-biphenyl", "2,2'-bipyridine", "1,1'-bi(cyclohexane)", and with the number of each ring before its own locants, written with `^`, "1^1,2^1:2^4,3^1-terphenyl"; also with primes alone ("1,1':4',1''-terphenyl"), by the group's name ("2,2'-bipyridyl") and "biphenyl" without places. Hydrogen is at the front ("1H,1'H-2,2'-bipyrrole"), and only where the bonds between the rings leave it needed (P-28.2.3). An ending stands after square brackets: "[1,1'-bi(cyclohexan)]-1-ol".

Amino acids by their own names (P-103.1.1): the twenty of proteins, ornithine, citrulline, homoserine, homocysteine, sarcosine, beta-alanine, alloisoleucine, allothreonine, and the older norvaline and norleucine; their esters ("methyl L-alaninate", P-103.2.6) and amides ("L-prolinamide", P-103.2.7). L- and D- are capitals and say how the groups of the centre stand in space, not R or S: L-cysteine and 3-chloro-L-alanine are R (P-103.1.3.1). DL- is the racemate, and is refused beside other descriptors. Without a hand the centre is not stated; threonine and isoleucine and their allo forms still say how their two centres stand to each other. The side chain is numbered by P-103.1.2, a ring beside it by its own numbers and the chain there by Greek letters; N has its number only where there is more than one (N2 and N6 of lysine, P-103.2.1). Not read: acyl groups and peptides ("alanyl"), one ester of aspartic or glutamic acid ("1-methyl L-aspartate"), a group on the N of histidine near its chain.

Salts (P-65.6.2, P-77.1): the cations, each a word, then one kind of anion. Anions of carboxylic, sulfonic and sulfinic acids, with the hydrogen or the groups an acid keeps; `olate` and `thiolate`, methoxide to butoxide, tert-butoxide, isopropoxide, phenoxide; ammonium with its groups, anilinium, `aminium`, and `ium` on the nitrogen of a ring; and the simple ions of `table/ions.ts`. The charges must cancel. Only where no number is given and there is one cation and one anion do the charges say how many ("calcium acetate"). "Hydrochloride" and its like (P-77.1.3) give the neutral base beside the acid, which is another structure than the ammonium salt. Not read: an ion alone, other metals, hydrates, two kinds of anion.

Everyday names are read, and never written; where the rules of 2013 no longer have the word, it is read as the rules of 1979 and 1993 had it:

- o-, m- and p- are places on a benzene ring with one place taken ("p-toluenesulfonyl chloride", "p-nitrobenzoic acid"), or give the second of two groups on benzene itself ("o-dichlorobenzene"). On any other ring, or with more groups on benzene, they are refused.
- N- is the nitrogen of a ring where one only has hydrogen to give ("N-methylmorpholine"); "N-methylpiperazine", where there are two, is refused.
- n- is the chain without a branch, its one group at its end ("n-butanol", "n-butyllithium").
- Anhydrides (P-65.7): of one acid, of two, and within an acid of two where the ring has five or six atoms ("succinic anhydride"); not of fumaric, adipic or citric acid.
- Oximes, hydrazones and semicarbazones of a compound with one ketone or aldehyde group (P-68.3.1); how the new double bond stands is not stated. An oxide of a phosphine, or of an alkene with one double bond ("styrene oxide"); an N-oxide of the one nitrogen that can have it.
- Hydrazines, hydrazides, carbodiimides, chloroformates, dicarbonates, orthoesters, esters of sulfuric, phosphoric and phosphorous acid, peroxy acids, phosphines and phosphonium salts, organolithium compounds, amides of metals, azides, cyanides, and the kept names of `table/everyday.ts`.

A group of carbon without a place, on a parent that has places on both carbon and nitrogen, may be on either, and both are given: "dimethylacetamide" is two compounds, "N,N-dimethylacetamide" one. So are "pyrrolidone" (2 or 3) and "dimethylhydrazine".

Parents of another atom than carbon (P-21.1, P-68): silane, germane, stannane, plumbane, phosphane, arsane, stibane and borane, with groups, endings ("trimethylsilanol") and free valences ("phosphanyl"); five bonds on phosphorus and three on iodine by the lambda form, also "lambda5-"; rows of two or three like atoms, and disiloxane, trisiloxane, disilazane and distannoxane. Older names of tin and aluminium ("tributyltin hydride", "diethylaluminium chloride") are read only with as many groups as the metal has left.

Acids of phosphorus, sulfur and boron (P-67.1, P-68.1.4): phosphonic, phosphinic, phosphonous, phosphinous, boronic and borinic acid with groups on the atom; their esters, and those of phosphoric, phosphorous, sulfuric and boric acid, with the hydrogen an acid keeps; chloridates, azidates and amidates; "phosphinic chloride", "phosphonic dichloride" and the amides; phosphono and phosphoryl as groups. An ester of phosphorothioic acid is read with its places ("O,O,O-"), not without.

Like parents joined (P-15.3): two to four of one parent about a centre of `table/centres.ts` or a chain with its free valences named, the places with primes ("4,4'-methylenedianiline", "2,2'-oxydi(ethan-1-ol)"), and a centre with an atom at each of its ends ("ethane-1,2-diylbis(oxy)"). Without places only where the parent has one place. So are esters of one acid with a group of several free valences ("ethane-1,2-diyl diacetate", P-65.6.3). None of this section's names is written yet.

## What a name leaves open

A name whose places are left out (P-14.3.4) is read every way it can be; the ways that are one compound are one reading, the others are all given and none is chosen. Three things narrow them, each only while another way stays: a chain on a chain that would have made the parent longer (P-44.3), a ketone at a chain's end (P-64.1.1), and a reading that leaves out a place or a compound group's brackets (P-16.5.1.1) beside one that does not. Hydrogen that is not said is where the rules say it is understood (pyrrole is 1H-pyrrole, P-14.7.1), else at every place it can be: pyran is 2H or 4H. A descriptor is set on the structure and worked out again from it: one that the structure cannot have stops the reading.

## What is written

The units of a name and their numberings come from `perception/locants.ts` (`namingOf`, its level 3): every parent and every numbering that the rules without a name leave. `write.ts` names each and takes the one with the most groups, the lowest locants, the lowest in the order of citation (P-45.2, P-14.4 (g)), then R before S and Z before E. Its words are the preferred rows of the table, found by their structure, so a row added there is written too.

A kept word is written only where its row is `preferred`, and with nothing on it where the row says so (`substitution`): toluene, xylene, anisole, acetylene and benzyl stand alone, and with a group more the name is made by the rules ("1-chloro-2-methylbenzene"); phenol, aniline, acetic and benzoic acid take groups.

A single ring of up to ten atoms has its kept name (P-22.2.1) or the one made from its atoms and size (P-22.2.2), by the rules it is read by; a larger one has its atoms in place of carbon (P-22.2.3). Its hydrogen is the indicated one (P-31.1.4.2.4), then what a suffix or a free valence asks for, in brackets (P-31.1.4.3.4), then `hydro` prefixes (P-31.2.2); where the first two meet, the name is not said to be the preferred one.

A fused system has its name only where a row has its skeleton. Its hydrogen goes by the same order, the lowest indicated first ("1H-isoindole-1,3(2H)-dione"), and before a free valence ("1H-inden-3-yl"); `hydro` has no places where every atom that can has its hydrogen ("decahydronaphthalene"). Not said to be preferred: more than one hydrogen added beside an indicated one (the xanthines), and a group with both indicated hydrogen and `hydro`, which the text writes in two ways.

Like rings joined in a row are one parent or one group where `perception/locants.ts` has them as an assembly: the rings all with as many double bonds as they can have, or all without any. The places they are joined by are the lowest, then the lowest in the order they are cited, before any suffix has its place (P-28.3.1); of two rings the one joined at the lower place has no primes. The name is not said to be preferred where there is another ring beside the row, for which of them is the parent is not settled here (P-44.2.2.2.7), nor where hydrogen is added for a suffix.

Amides, nitriles and aldehydes (P-66) have their suffixes and the kept names of formamide, acetamide, benzamide, oxamide, urea, acetonitrile, benzonitrile, formaldehyde, acetaldehyde and benzaldehyde; sulfonamides and sulfinamides theirs. Groups on N have N, N1 or N' before them (P-66.1.1.3.1), and no place where every hydrogen of N has the same group and nothing else can be replaced ("dimethylformamide"). Beside a senior group they are `amido` prefixes (P-66.1.1.4.3), carbamoyl and sulfamoyl, cyano and formyl, and at a chain's end "4-amino-4-oxobutanoic acid" and "4-oxobutanoic acid" (P-66.1.1.4.1.1, P-66.6.1.3). On the N of a ring the group is that ring's suffix ("piperidine-1-carboxamide", "piperidin-1-amine"); an acyl group there makes a ketone (P-66.1.3).

Written besides: acyl groups (P-65.1.7, P-65.3.2.2.2), one acid halide or sulfonyl halide (P-65.5), sulfonic and sulfinic acids and their esters, ethers, sulfides, sulfoxides and sulfones as prefixes.

A name is given only when `readName` reads it back to one structure, the one given, with its configuration. `preferred` is true only where each choice was made by a rule that is built. It is false for a structure in `table/kept.ts` and where the preferred name may be of a kind that is not built: a multiplied parent (P-45.1.1), skeletal replacement (P-51.4), rows of like heteroatoms, an acyl cyanide (P-66.5.1.3.1), an N with two acyl groups (P-66.2.1), one group on urea, groups on the N of two amides on one atom (P-66.1.1.3.1.2), an acid halide or a thio form as a prefix, a single group on a ring whose hydrogens are all alike, one group on a dialdehyde of up to four carbons (P-14.3.4.6), rings of one kind joined with a branch (P-28.6), a ring with added hydrogen that could be numbered from its other side (P-58.2), an ester of a hypohalous acid, or of nitric or nitrous acid where there are two or an acid is before it (P-67.1.3), O and S in a row in a chain (P-68.4.2), a methanediimine with one group, carbon dioxide and its sulfur kin, a choice left to the order of names (P-45.5). It is false too for steroids, terpenes with a methyl where rings meet, flavonoids, amino acids (written by the rules, "(2S)-2-aminopropanoic acid"), their amides and aldehydes, peptides, and sugars of four carbons or more: the chapter on natural products gives them names of their own and says none preferred (P-100). Such a name is right all the same.

An isocyanate, an isothiocyanate and a nitroso group are prefixes (P-61.8, P-61.5.1), and a ketene is a ketone (P-64.2.2.4). One ester of nitric or nitrous acid is named as an ester ("methyl nitrate", P-67.1.3.2), and R-N=C=N-R on methanediimine (P-62.3.1.4).

A group on the one carbon of methanamine, methanimine or methanesulfonamide has the locant 1, for the N has hydrogen too ("1-phenylmethanamine", P-14.3.4.3); on methanol and methanethiol it has none.

Of chains that differ only in configuration, like centres (RR, SS) go before unlike, then R before S (P-44.4.1.12.2). This is built for up to two centres in a chain. The name is not said to be preferred where there are more, where a stated centre would be chosen over one that is not stated, where a descriptor rests on such a difference, or where a double bond of a ring is stated E or Z and the name does not say it.

A compound with no suffix group and no nitrogen parent is named on its one atom of phosphorus, silicon, germanium, tin or boron, in that order (P-44.1.2): "trimethyl(phenyl)silane", "triphenylphosphane", with the bonding number where it is five; on another parent the atom's group is "silyl", "phosphanyl", "boranyl" (P-29.3.1). Such a name is not said to be the preferred one where the atom has a suffix group, a double bond to another atom than carbon, a halogen or cyanide on phosphorus, sulfur on phosphorus or boron, an acyl group, or where the structure has a second atom of the kind.

Not written: a fused system without a row (dibenzofuran, perimidine, names with letters in brackets), like rings joined where some are hydrogenated in part, bridged and spiro rings, ions alone, zwitterions, salts with two kinds of anion or an acid only partly ionized, radicals, isotopes, compounds built on another atom than carbon (hydrazines, hydroxylamines, arsanes, disiloxanes) but for one atom of silicon, germanium, tin, phosphorus or boron, phosphane oxides, acids of phosphorus and boron and their esters, hydrazides, amidines, carbamates and carbonates as parents, thioamides, a sulfonamide on the N of a ring, acids of phosphorus and boron, two acid halides in one structure, anhydrides, a centre on sulfur or nitrogen, and a centre whose configuration hangs on another that is not stated.

A salt is written from its ions, each named as its neutral compound with the ending changed and read back. Not said to be preferred: a base beside an acid of a halogen, a nitrogen with four groups, an `olate` made by the rule, a multiplied organic ion without a kept name, tetrafluoroborate and hexafluorophosphate.

## What is not read yet

Fused rings whose name is put together from two (furo[3,2-b]pyridine, dibenzofuran), bridged and spiro rings, rings joined by a double bond ("1,1'-bi(cyclopentylidene)"); azane and lambda forms of other atoms than phosphorus and iodine; groups with two free valences on two places of one parent ("methylenedioxy"), and R or S of a part with primes ("2'R"); annulenes; `dehydro`; thio and imide forms of acids, diacyl halides but oxalyl chloride; acetals by that name; one group named for two places ("benzoyl peroxide"); the locant alpha on anisole and toluene; anilides by that name but acetanilide, amidines, and what may be put on hydroxylamine; ions, isotopes, and names turned round as in an index.
