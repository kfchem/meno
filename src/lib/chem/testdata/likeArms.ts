/**
 * An O bound to a carbon of three 3,5-di-tert-butylphenyls, as the end of a SMILES: so many arms alike, each within the next, that a
 * search trying them one by one runs out of steps - in one molecule, where no part of it is a molecule of its own to look at first.
 */
const ARM = "c1cc(C(C)(C)C)cc(C(C)(C)C)c1";
export const LIKE_ARMS = `OC(${ARM})(${ARM})${ARM}`;

const PHOSPHANYL = "P(C(C)(C)C)C(C)(C)C";
/**
 * A cage of twelve CH-like carbons, each bound to three others and to one di-tert-butylphosphanyl: every carbon alike to the next by
 * all that its neighbours say, however far, and no two alike in truth (its bonds are the Frucht graph's, which has no symmetry). So each
 * is tried with every way of its arms, and the search runs out of steps however alike atoms are told. No compound anyone has made.
 */
export const CAGE_OF_ARMS = `C12(${PHOSPHANYL})C3(${PHOSPHANYL})C4(${PHOSPHANYL})C5(${PHOSPHANYL})C6(${PHOSPHANYL})C5(${PHOSPHANYL})C7(${PHOSPHANYL})C2(${PHOSPHANYL})C7(${PHOSPHANYL})C6(${PHOSPHANYL})C4(${PHOSPHANYL})C13${PHOSPHANYL}`;
