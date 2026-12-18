/**
 * A lone six-ring standing on its axis (rule 5): where a piece of a structure is one ring of six atoms with what hangs from it, and that
 * ring is its parent, two of its ring atoms opposite each other that both carry a group make an axis the ring is drawn standing on -
 * menthol's methyl and isopropyl, shikimic acid's carboxyl and the OH across from it, limonene's methyl and isopropenyl.
 *
 * The ring is the parent where it carries the principal characteristic group, the senior class of the piece's groups (P-41, as
 * ./locantGroups reads them), at least as many of them as hang elsewhere, or where the piece has no such group at all (a ring is senior to
 * a chain): menthol's OH, shikimic acid's COOH and a ring ketone sit on the ring; ibuprofen's acid, paracetamol's amide and capsaicin's
 * amide do not - each of those is drawn along its chain, the ring a group on it. A group sits on the ring atom its suffix is on (its `at`),
 * or, where that is an atom of its own (an amine's N), on the ring atom that atom is bonded to.
 *
 * The axis: of the ring's three pairs of opposite atoms, the one pair whose atoms both carry a group (an atom out of the ring, H not
 * counted; a ring C=O's O is one) - none where no pair or more than one does (durene's two, a sugar's ring's), the ring then drawn as any
 * ring is. Which end is on top, in order:
 * - the end that is an acyl carbon or carries one (`Facts.acyls`: an acid's carbon, an ester's, an amide's, an aldehyde's, a ring C=O),
 *   where one end does and the other not - so that its C=O stands up, as an acid's is drawn wherever it can be;
 * - else the end whose groups have fewer heavy atoms - the larger group hangs below: menthol's methyl on top, its isopropyl below;
 * - else either.
 * And the ring atom off the axis that carries the principal group, where one alone does (menthol's C-OH, carvone's C=O): drawn to the
 * right of the axis (GR-3.1.2, the principal group to the right).
 *
 * Read from the graph alone, never a name; asked by the layout, which judges which way the ring stands.
 */
import type { ChemGraph } from "./graph";
import type { Facts } from "./facts";
import { metal } from "./elements";
import { hydrogenCounts } from "./hydrogens";
import { groupsOf } from "./locantGroups";

/** A lone ring's axis: the ring's atoms in order round, the two ends of its axis, which of them is on top (null: either), and the ring atom off the axis whose group is to the right of it (null: none). */
export type RingAxis = {
  readonly ring: readonly number[];
  readonly ends: readonly [number, number];
  readonly top: number | null;
  readonly right: number | null;
};

/** The heavy atoms hanging from ring atom `end`, out of the ring: every atom reached from it without going through a ring atom. */
function hanging(g: ChemGraph, f: Facts, ring: ReadonlySet<number>, end: number): number {
  const seen = new Set<number>([end]);
  const queue = f.around[end].filter((v) => !ring.has(v) && g.atoms[v].el !== "H");
  queue.forEach((v) => seen.add(v));
  for (let k = 0; k < queue.length; k++) {
    for (const w of f.around[queue[k]]) {
      if (seen.has(w) || ring.has(w) || g.atoms[w].el === "H") continue;
      seen.add(w);
      queue.push(w);
    }
  }
  return queue.length;
}

/** The axes of the lone six-rings of a structure that are their pieces' parents, one per such piece at most. */
export function ringAxesOf(g: ChemGraph, f: Facts): RingAxis[] {
  const out: RingAxis[] = [];
  let groups: ReturnType<typeof groupsOf> | null = null;
  for (const piece of f.pieces) {
    const here = new Set(piece);
    const systems = f.ringSystems.filter((s) => here.has(s.atoms[0]));
    if (systems.length !== 1 || systems[0].rings.length !== 1) continue;
    const ring = f.rings[systems[0].rings[0]];
    if (ring.length !== 6 || piece.some((a) => metal.has(g.atoms[a].el))) continue;
    const inRing = new Set(ring);
    const carries = (a: number) => f.around[a].some((v) => !inRing.has(v) && g.atoms[v].el !== "H");
    const pairs = [0, 1, 2].filter((k) => carries(ring[k]) && carries(ring[k + 3]));
    if (pairs.length !== 1) continue;
    // (the piece's characteristic groups, as numbering reads them: each with the ring atom it sits on, or none)
    if (!groups) {
      const hs = hydrogenCounts(g.atoms, g.bonds);
      groups = groupsOf(
        g.atoms.map((a, i) => ({ el: a.el, charge: a.charge, hs: hs[i] })),
        g.bonds.map((b) => ({ a: b.a, b: b.b, order: b.order })),
        g.atoms.map((_, a) => f.ringsAt[a].length > 0),
      );
    }
    const own = groups.filter((x) => here.has(x.atoms[0]));
    const senior = Math.min(...own.map((x) => x.rank));
    const sitsOn = (x: (typeof own)[number]) => (inRing.has(x.at) ? x.at : x.atoms.includes(x.at) ? (f.around[x.at].find((v) => inRing.has(v)) ?? null) : null);
    const principal = own.filter((x) => x.rank === senior).map(sitsOn);
    const on = principal.filter((a) => a != null);
    // (the ring the parent: it carries the principal group, at least as many as hang elsewhere, or there is none)
    if (on.length < principal.length - on.length) continue;
    const ends: [number, number] = [ring[pairs[0]], ring[pairs[0] + 3]];
    const acyl = ends.map((e) => f.acyls.has(e) || f.around[e].some((v) => !inRing.has(v) && f.acyls.has(v)));
    const weight = ends.map((e) => hanging(g, f, inRing, e));
    const top = acyl[0] !== acyl[1] ? ends[acyl[0] ? 0 : 1] : weight[0] !== weight[1] ? ends[weight[0] < weight[1] ? 0 : 1] : null;
    const off = [...new Set(on.filter((a) => !ends.includes(a)))];
    out.push({ ring: [...ring], ends: top === ends[1] ? [ends[1], ends[0]] : ends, top, right: off.length === 1 ? off[0] : null });
  }
  return out;
}
