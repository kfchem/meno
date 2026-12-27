import { metal } from "../chem/perception/elements";
import { inSmallRing } from "../chem/perception/stereo/candidates";
import { readSmiles } from "../chem/smiles";
import type { LayoutBond, LayoutInput } from "./perceive";
import { openDoubleBonds } from "./drawn";

/**
 * A molecule as its SMILES gives it, for the layout engine: its bonds
 * Kekulé, each atom's H, each centre's configuration, and each end of a
 * double bond it leaves open kept straight on - all as Meno's reader reads
 * them (lib/chem/smiles `readSmiles`: its aromatic bonds given the single and
 * double bonds it finds for them, `orders`, and every atom's H, `hydrogens`),
 * never worked out a second time. A mark beside a double bond in a ring of
 * seven atoms or fewer says nothing of that bond, which its ring holds cis:
 * written for the next double bond along, a corrin's link's, it may read as
 * the other way round at a pyrrole's C=N, and no drawing could show that. A
 * double bond with both its atoms on a metal, an allyl's or an alkene's, is in
 * no such ring by that metal: there the mark says which side of the ligand a
 * group is on. Throws the reader's fault
 * where it does not read - its aromatic rings too, where they cannot be given
 * single and double bonds as written.
 */
export function smilesInput(smiles: string): LayoutInput {
  const s = readSmiles(smiles);
  const input: LayoutInput = {
    atoms: s.atoms.map((a, i) => ({
      el: a.el,
      hs: s.hydrogens[i],
      ...(a.charge ? { charge: a.charge } : {}),
      ...(a.tetra ? { tetra: a.tetra } : {}),
    })),
    bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i], ...(b.cisTrans ? { stereo: b.cisTrans } : {}) })),
    ...(s.axes ? { axes: s.axes } : {}),
    ...(s.cumulated ? { cumulated: s.cumulated } : {}),
  };
  if (input.bonds.some((b) => b.stereo)) {
    const onMetal = (a: number) => input.bonds.flatMap((b) => (b.a === a ? [b.b] : b.b === a ? [b.a] : [])).filter((v) => metal.has(input.atoms[v].el));
    const inLigands = { atoms: input.atoms, bonds: input.bonds.filter((b) => !metal.has(input.atoms[b.a].el) && !metal.has(input.atoms[b.b].el)) };
    const held = (b: LayoutBond) => {
      const byIts = onMetal(b.a).some((v) => onMetal(b.b).includes(v)) ? inLigands : input;
      return inSmallRing(byIts, byIts.bonds.indexOf(b));
    };
    input.bonds = input.bonds.map((b) => (b.stereo && held(b) ? { a: b.a, b: b.b, order: b.order } : b));
  }
  // (a double bond the SMILES leaves open with one group at each end: each end kept straight on, so that the drawing states neither cis nor
  //  trans - Brecher 2006, ST-4.4; one with an end of two groups is the drawing's to mark, with a wavy bond: drawn `openDoubleBonds`)
  const straight = new Set(openDoubleBonds(input).straight);
  return straight.size ? { ...input, atoms: input.atoms.map((a, i) => (straight.has(i) ? { ...a, linear: true } : a)) } : input;
}
