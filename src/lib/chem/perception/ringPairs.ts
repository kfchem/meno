/**
 * Two ring systems on one bond, and which of them is the principal one (GR-3.4.1): what a drawing sets at the lower left of the other
 * (GR-3.4.3). A piece of a structure whose only ring systems are two, joined by one bond from an atom of one to an atom of the other -
 * nicotine's pyridine and pyrrolidine, a phenylpiperidine's - is such a pair; one with a third ring system, or whose two are joined
 * through a chain, is not (two bonds between them would close a ring, and make them one system).
 *
 * The principal one, as the graphical rules have it for most purposes, in order: the one with more rings; then the one with the larger
 * rings, ring by ring from the largest; then the one with more multiple bonds among its own atoms (the greater unsaturation, an
 * aromatic ring by its Kekulé bonds); then the one with more heteroatoms. Where the two are alike in all four - biphenyl's two benzene
 * rings - neither is, and the pair is not given. Read from the graph alone, never a name; asked by the layout, which judges where the
 * two lie, and by its measure.
 */
import type { ChemGraph } from "./graph";
import type { Facts } from "./facts";

/** A pair of ring systems on one bond: the principal one, the other (each by its index in `Facts.ringSystems`), and the bond between. */
export type RingPair = { readonly principal: number; readonly other: number; readonly bond: number };

/** What a ring system is weighed by, in order, each more first: its rings; its ring sizes from the largest; its multiple bonds; its heteroatoms. */
function weightOf(g: ChemGraph, f: Facts, system: number): number[] {
  const s = f.ringSystems[system];
  const own = new Set(s.atoms);
  const sizes = s.rings.map((r) => f.rings[r].length).sort((p, q) => q - p);
  let multiple = 0;
  for (const b of g.bonds) if (b.order > 1 && own.has(b.a) && own.has(b.b)) multiple++;
  const hetero = s.atoms.filter((a) => g.atoms[a].el !== "C" && g.atoms[a].el !== "H").length;
  return [s.rings.length, ...sizes, multiple, hetero];
}

/** Of two ring systems, the principal one (GR-3.4.1): its index in `Facts.ringSystems`; null where they are alike in all it is judged by. */
export function principalOf(g: ChemGraph, f: Facts, p: number, q: number): number | null {
  const [u, v] = [weightOf(g, f, p), weightOf(g, f, q)];
  // (two systems with as many rings: their sizes compared ring by ring, the unsaturation and the heteroatoms after them)
  for (let k = 0; k < Math.max(u.length, v.length); k++) {
    const d = (u[k] ?? 0) - (v[k] ?? 0);
    if (d) return d > 0 ? p : q;
  }
  return null;
}

/** The pairs of ring systems on one bond in a structure, each the only two of its piece, the principal one first: none where neither is. */
export function ringPairsOf(g: ChemGraph, f: Facts): RingPair[] {
  const systemOf = new Array<number>(g.atoms.length).fill(-1);
  f.ringSystems.forEach((s, k) => s.atoms.forEach((a) => (systemOf[a] = k)));
  const out: RingPair[] = [];
  for (const piece of f.pieces) {
    const systems = [...new Set(piece.map((a) => systemOf[a]).filter((k) => k >= 0))];
    if (systems.length !== 2) continue;
    const [p, q] = systems;
    // (the bond between them, where there is one: two would have closed a ring and made them one system)
    const between = new Set<number>();
    for (const a of f.ringSystems[p].atoms) for (const i of f.bondsAt[a]) if (systemOf[g.bonds[i].a === a ? g.bonds[i].b : g.bonds[i].a] === q) between.add(i);
    if (!between.size) continue;
    const principal = principalOf(g, f, p, q);
    if (principal == null) continue;
    out.push({ principal, other: principal === p ? q : p, bond: [...between][0] });
  }
  return out;
}
