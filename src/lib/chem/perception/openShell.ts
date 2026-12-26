/**
 * An unpaired electron in a pi system, as identity compares it (docs/WORKFLOWS-FOUNDATION.md, *Identity*): it belongs to the system,
 * wherever it is drawn, and with it the system's charges. The radical cation of N,N-dimethyl-p-phenylenediamine is drawn with its mark at
 * either nitrogen or in the ring, a nitroxide N-O(.) and N(+.)-O(-), a benzyl radical at its CH2 or on a ring carbon: each is one compound.
 *
 * - The system (`openShellShared`): the atoms reached from the one the electron is drawn on over bonds between atoms with an orbital to give
 *   it - a C, N, P or B of three neighbours at most, an O or S of two, its hydrogens counted, whatever bonds and charges it is drawn with, so
 *   that the system is the compound's and not the drawing's. Never through an atom with four single bonds: a charge beyond one is another
 *   part's (a distonic ion's). Never a metal, nor an atom bound to one face-on: whether the metal or its ligand has the electron is a
 *   statement, and stays as drawn.
 * - Written: its bonds of one kind (`AROMATIC`), its atoms with no charge and no mark, each with how many unpaired electrons the system is
 *   drawn with and its charge. Hydrogens stay on their atoms, so tautomers are two; a cis or trans stated on a bond of it stands, and one
 *   not stated is another than one stated, as everywhere. One with an allene in it whose hand is stated is left as drawn.
 * - An electron or a charge in the plane of an atom's own double bond is none of the system's, and stays at its atom: a phenyl's, a vinyl's,
 *   an acyl's, an iminyl's. Beside an atom with two pi bonds to share it with it is one: a propargyl radical drawn as an allenyl. So is a
 *   hole at a heteroatom (N+, O+, S+): which of its molecule's electrons is gone a drawing does not say.
 * - A pair of electrons marked on one atom, a carbene's or a nitrene's, singlet or triplet, stays at that atom: it is drawn nowhere else.
 *
 * A structure with no unpaired electron is `form` itself.
 */
import { AROMATIC } from "./aromatic";
import { elementOf } from "./chalcogenEnds";
import type { ChemAtom, ChemBond } from "./graph";
import type { SymmetryInput } from "./symmetry";

/** The elements an unpaired electron is shared over, by the most neighbours, hydrogens counted, one has with an orbital left for it. */
const NEIGHBOURS_MOST: ReadonlyMap<string, number> = new Map([
  ["B", 3],
  ["C", 3],
  ["N", 3],
  ["P", 3],
  ["O", 2],
  ["S", 2],
]);
/** One unpaired electron, as identity writes it in an atom's symbol (lib/chem/identity `compared`). */
const UNPAIRED = ".doublet";

type Graph = Pick<SymmetryInput, "atoms" | "bonds" | "axes" | "cumulated">;
type Formed = { atoms: readonly ChemAtom[]; bonds: readonly ChemBond[] };

/**
 * `form` - `g`, or its aromatic form, atom for atom and bond for bond - with each pi system that holds an unpaired electron written as the
 * file's header says; `form` itself where there is none. `g` has its bonds as drawn, single, double and triple.
 */
export function openShellShared<F extends Formed>(g: Graph, form: F): F {
  if (!g.atoms.some((a) => a.el.includes(UNPAIRED))) return form;
  const near: { to: number; order: number }[][] = g.atoms.map(() => []);
  for (const b of g.bonds) {
    near[b.a].push({ to: b.b, order: b.order });
    near[b.b].push({ to: b.a, order: b.order });
  }
  const neighbours = (i: number) => near[i].length + (g.atoms[i].hs ?? 0);
  const pi = (i: number) => near[i].reduce((n, e) => n + (e.order - 1), 0);
  const faceOn = new Set(g.atoms.flatMap((a) => a.pi ?? []));
  const takes = g.atoms.map((a, i) => neighbours(i) <= (NEIGHBOURS_MOST.get(elementOf(a.el)) ?? -1) && !faceOn.has(i));
  // (an atom with two pi bonds, one of them to another atom than `i`: an alkyne's, a nitrile's, a cumulene's)
  const across = (i: number) => near[i].some(({ to }) => takes[to] && neighbours(to) === 2 && pi(to) > 1 && near[to].some((e) => e.to !== i && e.order > 1));
  const inPlane = (i: number) => {
    const el = elementOf(g.atoms[i].el);
    return pi(i) > 0 && (el === "C" || (el === "N" && (g.atoms[i].charge ?? 0) <= 0)) && !across(i);
  };
  const held = (i: number) => g.atoms[i].el.includes(UNPAIRED) && !inPlane(i);

  // (the ends of a run of double bonds whose hand, or whose cis or trans, is stated: no other drawing of it can state that)
  const runs = [...(g.axes ?? []), ...(g.cumulated ?? [])].map((x) => x.atoms).filter(([p, q]) => !near[p].some((e) => e.to === q));

  const system = new Map<number, string>();
  g.atoms.forEach((_, from) => {
    if (!takes[from] || !held(from) || system.has(from)) return;
    const own = new Set([from]);
    for (const i of own) for (const { to } of near[i]) if (takes[to]) own.add(to);
    if (own.size < 2 || runs.some(([p, q]) => own.has(p) && own.has(q))) return;
    const electrons = [...own].filter(held).length;
    const charge = [...own].reduce((q, i) => q + (inPlane(i) ? 0 : (g.atoms[i].charge ?? 0)), 0);
    for (const i of own) system.set(i, `~e${electrons}q${charge}`);
  });
  if (!system.size) return form;
  return {
    ...form,
    atoms: form.atoms.map((a, i) => (!system.has(i) ? a : { ...a, el: (held(i) ? a.el.replace(UNPAIRED, "") : a.el) + system.get(i), ...(inPlane(i) ? {} : { charge: 0 }) })),
    bonds: form.bonds.map((b) => (system.has(b.a) && system.has(b.b) ? { ...b, order: AROMATIC } : b)),
  };
}
