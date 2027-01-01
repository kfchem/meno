import { PREFIXES, SUFFIXES } from "./groups";
import { NUMBERS } from "./numbers";
import { PARENTS, VALENCES } from "./parents";
import { STEREO } from "./stereo";

/** Every word of nomenclature Meno knows. */
export const TABLE = [...NUMBERS, ...PARENTS, ...VALENCES, ...PREFIXES, ...SUFFIXES, ...STEREO];
