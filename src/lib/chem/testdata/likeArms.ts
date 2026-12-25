/**
 * An O bound to a carbon of three 3,5-di-tert-butylphenyls, as the end of a SMILES: so many arms alike, each within the next, that the
 * search for the way to write it runs out of steps - in one molecule, where no part of it is a molecule of its own to look at first.
 */
const ARM = "c1cc(C(C)(C)C)cc(C(C)(C)C)c1";
export const LIKE_ARMS = `OC(${ARM})(${ARM})${ARM}`;
