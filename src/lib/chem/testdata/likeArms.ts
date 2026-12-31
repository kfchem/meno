/**
 * An O bound to a carbon of three 3,5-di-tert-butylphenyls, as the end of a SMILES: so many arms alike, each within the next, that a
 * search trying them one by one runs out of steps - in one molecule, where no part of it is a molecule of its own to look at first.
 */
const ARM = "c1cc(C(C)(C)C)cc(C(C)(C)C)c1";
export const LIKE_ARMS = `OC(${ARM})(${ARM})${ARM}`;

/**
 * Seven cuneanes, each bound by all eight of its carbons to a metal of its own, the metals in a row. A cuneane's carbons are alike by
 * all that their neighbours say, however far, and are of three kinds in truth: each kind is a way of its own, for every way of the
 * cages before it, three times as many for each cage, and the search runs out of steps however alike atoms are told. No compound
 * anyone has made.
 */
export const CAGES_IN_A_ROW = "[U]6789%10%11%12(C12C36C47C38C29C5%10C4%11C51%12)".repeat(7);
