import { PREFIXES, SUFFIXES } from "./groups";
import { NUMBERS } from "./numbers";
import { PARENTS, VALENCES } from "./parents";
import { CLASSES, KEPT, KEPT_ACIDS, KEPT_PREFIXES } from "./retained";
import { ATOMS, RINGS, STEMS } from "./rings";
import { STEREO } from "./stereo";

/** Every word of nomenclature Meno knows. */
export const TABLE = [...NUMBERS, ...PARENTS, ...VALENCES, ...PREFIXES, ...SUFFIXES, ...STEREO, ...ATOMS, ...STEMS, ...RINGS, ...KEPT, ...KEPT_ACIDS, ...KEPT_PREFIXES, ...CLASSES];
