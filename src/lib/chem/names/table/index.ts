import type { Row } from "../table";
import { ACID_WORDS } from "./acidWords";
import { AMINO_ACIDS, AMINO_ACYL_GROUPS } from "./amino";
import { CAGES } from "./cages";
import { JOINING } from "./centres";
import { EVERYDAY } from "./everyday";
import { FUSED } from "./fused";
import { DYES } from "./dyes";
import { MACROCYCLES } from "./macrocycles";
import { PREFIXES, SUFFIXES } from "./groups";
import { AMIDE_GROUPS, AMIDE_KINDS } from "./amideKinds";
import { CHARGED_PREFIXES, HYDROHALIDES, IONS, SIMPLE_IONS } from "./ions";
import { OTHERS } from "./others";
import { OLDER_WORDS } from "./olderSpellings";
import { CONJUNCTIVE } from "./conjunctive";
import { BASES } from "./nucleosides";
import { NUMBERS } from "./numbers";
import { PARENTS, FREE_VALENCES } from "./parents";
import { BOTTLES } from "./bottles";
import { LIPIDS } from "./lipids";
import { PHENYL_CHAINS } from "./phenylChains";
import { PROTECTING } from "./protecting";
import { REAGENTS } from "./reagents";
import { replacedAcids } from "./replacedAcids";
import { CLASSES, KEPT, KEPT_ACIDS, KEPT_PREFIXES, NITRIC_ESTERS } from "./retained";
import { ATOMS, RINGS, STEMS } from "./rings";
import { STEREO } from "./stereo";
import { AROMATIC_NAMES } from "./aromaticNames";
import { NATURAL_NAMES } from "./naturalNames";
import { LACTAMS_AND_PROSTANES } from "./lactamsAndProstanes";
import { NATURAL_PARENTS } from "./naturalParents";
import { STEREOPARENTS } from "./stereoparents";

const LISTED: Row[] = [...NUMBERS, ...ACID_WORDS, ...PARENTS, ...FREE_VALENCES, ...PREFIXES, ...CHARGED_PREFIXES, ...SUFFIXES, ...AMIDE_KINDS, ...AMIDE_GROUPS, ...CONJUNCTIVE, ...OLDER_WORDS, ...STEREO, ...STEREOPARENTS, ...NATURAL_PARENTS, ...LACTAMS_AND_PROSTANES, ...NATURAL_NAMES, ...LIPIDS, ...AROMATIC_NAMES, ...ATOMS, ...STEMS, ...RINGS, ...FUSED, ...MACROCYCLES, ...DYES, ...BASES, ...CAGES, ...KEPT, ...KEPT_ACIDS, ...NITRIC_ESTERS, ...AMINO_ACIDS, ...AMINO_ACYL_GROUPS, ...KEPT_PREFIXES, ...CLASSES, ...SIMPLE_IONS, ...HYDROHALIDES, ...IONS, ...EVERYDAY, ...REAGENTS, ...BOTTLES, ...PROTECTING, ...PHENYL_CHAINS, ...OTHERS, ...JOINING];
/** The endings of acids with their oxygens replaced are made, where no list has them. */
const MADE = replacedAcids(LISTED);
const WORDS: ReadonlySet<string> = new Set(LISTED.map((r) => r.word));
/** The older spelling of sulfur's words, read and never written: "sulphonic acid". */
const WITH_PH = LISTED.filter((r) => /sulf/.test(r.word) && !WORDS.has(r.word.replace(/sulf/g, "sulph"))).map((r): Row => ({ ...r, word: r.word.replace(/sulf/g, "sulph"), status: "read" }));
/** Every word of nomenclature Meno knows. */
export const TABLE: Row[] = [...LISTED, ...MADE, ...WITH_PH];
