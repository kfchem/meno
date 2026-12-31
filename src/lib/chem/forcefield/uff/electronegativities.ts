/**
 * The electronegativities the bond lengths of the Universal Force Field are corrected by (eV): the generalized Mulliken-Pauling ones. The
 * field's own paper names them and does not print them; those published are the ones here, for sixteen elements: A. K. Rappe, W. A.
 * Goddard III, J. Phys. Chem. 1991, 95, 3358-3363. A bond of any other element to a different one has no published length.
 *
 * TO BE CHECKED: these have not yet been read off that paper's page. What the field's own paper prints agrees with them
 * (./parameters.test): the correction of Si-O, the force constant of an amide's C-N.
 */
export const ELECTRONEGATIVITY: Readonly<Record<string, number>> = {
  H: 4.528, Li: 3.006, C: 5.343, N: 6.899, O: 8.741, F: 10.874, Na: 2.843, Si: 4.168, P: 5.463, S: 6.928, Cl: 8.564, K: 2.421, Br: 7.79, Rb: 2.331, I: 6.822, Cs: 2.183,
};
