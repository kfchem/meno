import { PREFIXES, SUFFIXES } from "./groups";
import { NUMBERS } from "./numbers";
import { PARENTS, FREE_VALENCES } from "./parents";
import { STEREO } from "./stereo";

/** Every word of nomenclature Meno knows. */
export const TABLE = [...NUMBERS, ...PARENTS, ...FREE_VALENCES, ...PREFIXES, ...SUFFIXES, ...STEREO];
