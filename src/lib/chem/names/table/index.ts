import { AMINO_ACIDS } from "./amino";
import { CAGES } from "./cages";
import { JOINING } from "./centres";
import { EVERYDAY } from "./everyday";
import { FUSED } from "./fused";
import { DYES } from "./dyes";
import { MACROCYCLES } from "./macrocycles";
import { PREFIXES, SUFFIXES } from "./groups";
import { CHARGED_PREFIXES, HYDROHALIDES, IONS, SIMPLE_IONS } from "./ions";
import { OTHERS } from "./others";
import { CONJUNCTIVE } from "./conjunctive";
import { BASES } from "./nucleosides";
import { NUMBERS } from "./numbers";
import { PARENTS, FREE_VALENCES } from "./parents";
import { BOTTLES } from "./bottles";
import { LIPIDS } from "./lipids";
import { PHENYL_CHAINS } from "./phenylChains";
import { PROTECTING } from "./protecting";
import { REAGENTS } from "./reagents";
import { CLASSES, KEPT, KEPT_ACIDS, KEPT_PREFIXES, NITRIC_ESTERS } from "./retained";
import { ATOMS, RINGS, STEMS } from "./rings";
import { STEREO } from "./stereo";
import { AROMATIC_NAMES } from "./aromaticNames";
import { NATURAL_NAMES } from "./naturalNames";
import { NATURAL_PARENTS } from "./naturalParents";
import { STEREOPARENTS } from "./stereoparents";

/** Every word of nomenclature Meno knows. */
export const TABLE = [...NUMBERS, ...PARENTS, ...FREE_VALENCES, ...PREFIXES, ...CHARGED_PREFIXES, ...SUFFIXES, ...CONJUNCTIVE, ...STEREO, ...STEREOPARENTS, ...NATURAL_PARENTS, ...NATURAL_NAMES, ...LIPIDS, ...AROMATIC_NAMES, ...ATOMS, ...STEMS, ...RINGS, ...FUSED, ...MACROCYCLES, ...DYES, ...BASES, ...CAGES, ...KEPT, ...KEPT_ACIDS, ...NITRIC_ESTERS, ...AMINO_ACIDS, ...KEPT_PREFIXES, ...CLASSES, ...SIMPLE_IONS, ...HYDROHALIDES, ...IONS, ...EVERYDAY, ...REAGENTS, ...BOTTLES, ...PROTECTING, ...PHENYL_CHAINS, ...OTHERS, ...JOINING];
