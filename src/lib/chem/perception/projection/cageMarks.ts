/**
 * Which atoms of a cage drawn in perspective show their configuration by a wedge or hashes on the bond out of the cage, and not by the place
 * their group is drawn at alone.
 *
 * A bond drawn plain out of a cage states a configuration by where it points, seen against the cage's solid. A chemist reads that where the
 * picture shows the ring's axis: on a ring drawn as a chair lying along the page, and at a bridgehead, whose three bonds into the cage leave one
 * place free. On a ring that looks like a flat hexagon - the one at the back of adamantane - nothing in the picture says whether a group stands
 * in front of it or behind, so the bond carries a mark there, as it does on any ring drawn flat. No more does a ring fused on a side of a cage
 * and drawn aslant, neither flat nor a chair: tetrodotoxin's, with its C=N.
 *
 * Asked of a drawing as it lies on the page, once: by the layout as it draws (lib/layout/engine) and by the reading of a cage drawn by hand
 * with no depth (./depth). An atom it names is no centre "shown by the drawing itself" (`DrawnAtom.centre`), so that a plain bond there
 * states nothing; what is found is kept with the drawing, since a ring lying one way on the page stands on its end when the page is turned.
 */
import { bridgedRings, isCage } from "../cages";
import { factsOf } from "../facts";
import type { ChemGraph } from "../graph";
import { sharesThreeAtoms } from "../rings";
import { sixRingDrawn, type SixRingDrawn } from "./recognise";

/** A ring of six through an atom of a cage: how it is drawn, and whether it is only fused on - sharing three atoms with no other ring, so no ring of the cage itself. */
export type SixThrough = { drawn: SixRingDrawn; fusedOn: boolean };

/**
 * THE choice: whether the rings of six through an atom with two bonds in the cage, as they are drawn, leave its configuration to a mark. They
 * do where one of them is drawn flat, or is fused on the cage and drawn neither flat nor as a chair (tetrodotoxin's C4), and none is drawn as
 * a lying chair, the one form a chemist reads an axis from at sight; a chair stood on its end beside a flat ring does not excuse the mark. An
 * atom on rings of the cage itself that are neither - boats seen from the side, quinine's C13 and C20 and ibogaine's C2 - keeps its plain bond.
 */
export function ringsAskForMark(rings: readonly SixThrough[]): boolean {
  return rings.some((r) => r.drawn === "flat" || (r.drawn === "other" && r.fusedOn)) && !rings.some((r) => r.drawn === "lying chair");
}

/**
 * The atoms of a drawing's cages and bridged systems whose configuration, where they have one, is shown by a mark on a bond out of the cage
 * (this file's header): each with two bonds in its ring system and rings of six that ask for one (`ringsAskForMark`), a group drawn at it or
 * not. `asked`, where given, says of which atoms' systems to ask: only the ones drawn in perspective.
 */
export function markedInCages(g: ChemGraph, at: (atom: number) => { x: number; y: number }, asked: (atom: number) => boolean = () => true): Set<number> {
  const out = new Set<number>();
  const { ringSystems, rings, around, everyRing } = factsOf(g);
  ringSystems.forEach((sys, i) => {
    if (sys.rings.length < 2 || !sys.atoms.some(asked)) return;
    if (!bridgedRings(sys.rings.map((r) => rings[r])) && !isCage({ el: g.atoms.map((a) => a.el), rings: rings.map((r) => [...r]), neighbours: around }, sys)) return;
    const inCage = new Set(sys.atoms);
    const all = everyRing(i);
    const sixes = all.flatMap((ring) => (ring.length === 6 ? [{ ring, drawn: sixRingDrawn(ring.map(at)), fusedOn: !all.some((r) => r !== ring && sharesThreeAtoms(r, ring)) }] : []));
    for (const a of sys.atoms) {
      if (!asked(a) || around[a].filter((n) => inCage.has(n)).length !== 2) continue;
      if (ringsAskForMark(sixes.filter((s) => s.ring.includes(a)))) out.add(a);
    }
  });
  return out;
}
