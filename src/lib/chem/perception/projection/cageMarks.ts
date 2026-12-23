/**
 * Which atoms of a cage drawn in perspective show their configuration by a wedge or hashes on the bond out of the cage, and not by the place
 * their group is drawn at alone.
 *
 * A bond drawn plain out of a cage states a configuration by where it points, seen against the cage's solid. A chemist reads that where the
 * picture shows the ring's axis: on a ring drawn as a chair lying along the page, and at a bridgehead, whose three bonds into the cage leave one
 * place free. On a ring that looks like a flat hexagon - the one at the back of adamantane - nothing in the picture says whether a group stands
 * in front of it or behind, so the bond carries a mark there, as it does on any ring drawn flat.
 *
 * A ring drawn aslant, neither flat nor a chair, asks for none, one only fused on a side of the cage no more than the cage's own: its depth is
 * in the picture. Tetrodotoxin's C4, at the front of the ring with its C=N, has its OH and its H both toward the viewer, and a wedge on the OH
 * would say the H goes back.
 *
 * Asked of a drawing as it lies on the page, once: by the layout as it draws (lib/layout/engine) and by the reading of a cage drawn by hand
 * with no depth (./depth). An atom it names is no centre "shown by the drawing itself" (`DrawnAtom.centre`), so that a plain bond there
 * states nothing; what is found is kept with the drawing, since a ring lying one way on the page stands on its end when the page is turned.
 */
import { bridgedRings, isCage } from "../cages";
import { factsOf } from "../facts";
import type { ChemGraph } from "../graph";
import { sixRingDrawn, type SixRingDrawn } from "./recognise";

/**
 * THE choice: whether the rings of six through an atom with two bonds in the cage, as they are drawn, leave its configuration to a mark. They
 * do where one of them is drawn flat and none as a lying chair, the one form a chemist reads an axis from at sight; a chair stood on its end
 * beside the flat ring does not excuse the mark. An atom whose rings are neither - boats seen from the side, quinine's C13 and C20 and
 * ibogaine's C2, or a ring drawn aslant on the side of the cage, tetrodotoxin's C4 - keeps its plain bond.
 */
export function ringsAskForMark(drawn: readonly SixRingDrawn[]): boolean {
  return drawn.includes("flat") && !drawn.includes("lying chair");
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
    const sixes = everyRing(i).flatMap((ring) => (ring.length === 6 ? [{ ring, drawn: sixRingDrawn(ring.map(at)) }] : []));
    for (const a of sys.atoms) {
      if (!asked(a) || around[a].filter((n) => inCage.has(n)).length !== 2) continue;
      if (ringsAskForMark(sixes.filter((s) => s.ring.includes(a)).map((s) => s.drawn))) out.add(a);
    }
  });
  return out;
}
