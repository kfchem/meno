import { fromSmiles } from "../../layout/testdata/fromSmiles";

/**
 * An O bound to a carbon of three 3,5-di-tert-butylphenyls, as the end of a SMILES: so many arms alike, each within the next, that a
 * search trying them one by one runs out of steps - in one molecule, where no part of it is a molecule of its own to look at first.
 */
const ARM = "c1cc(C(C)(C)C)cc(C(C)(C)C)c1";
export const LIKE_ARMS = `OC(${ARM})(${ARM})${ARM}`;

/**
 * `many` cuneanes, each bound by all eight of its carbons to a metal of its own, the metals in a row, and every carbon to two
 * silicons besides. A cuneane's carbons are alike by all that their neighbours say, however far, and are of three kinds in truth: each
 * kind is a way of its own, for every way of the cages before it. The two silicons, alike to the last, are bound to all the cages: no
 * cage's way is done with before they are told apart, so the ways of each cage are gone again for each of the others', three times as
 * many steps for each cage more, however alike atoms are told. Seven cages would take three times the steps the search may take. No compound
 * anyone has made.
 */
export const cagesOnTwoSilicons = (many = 7) => {
  const row = fromSmiles("[U]6789%10%11%12(C12C36C47C38C29C5%10C4%11C51%12)".repeat(many));
  const silicons = [row.atoms.length, row.atoms.length + 1];
  const carbons = row.atoms.flatMap((a, i) => (a.el === "C" ? [i] : []));
  return {
    ...row,
    atoms: [...row.atoms, ...silicons.map(() => ({ el: "Si", hs: 0 }))],
    bonds: [...row.bonds, ...carbons.flatMap((c) => silicons.map((m) => ({ a: c, b: m, order: 1 })))],
  };
};

/**
 * Seven such cages with `rings` cyclohexane rings in a row on the last of the metals, each joined to the next by a double bond: each ring's
 * carbon and each double bond is a place whose two senses are asked by writing the whole structure, again for each of the others that is
 * settled, and each writing runs out of its own steps. No compound anyone has made.
 */
export const cagesWithRings = (rings = 8) => {
  const cages = cagesOnTwoSilicons();
  const row = fromSmiles(`${"C5CCC(CC5)=C".repeat(rings)}C`);
  const from = cages.atoms.length;
  const metal = cages.atoms.map((a) => a.el).lastIndexOf("U");
  return {
    ...cages,
    atoms: [...cages.atoms, ...row.atoms.map((a, i) => (i ? a : { ...a, hs: 1 }))],
    bonds: [...cages.bonds, ...row.bonds.map((b) => ({ ...b, a: b.a + from, b: b.b + from })), { a: metal, b: from, order: 1 }],
  };
};
