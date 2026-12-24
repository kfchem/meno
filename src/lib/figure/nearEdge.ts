/**
 * The near edge of a ring drawn in perspective, a Haworth ring's above all: its front bond bold, and the two ring bonds that run to it
 * wedge-shaped, broad where they meet it, as Meno draws its own. They show which side of the ring is the
 * nearer and state no configuration at their narrow ends, as a wedge does: taken for wedges, they hid what the ring's own depth says of its
 * groups, up or down. Pure.
 */
type Bond = { a: number; b: number; order: number; stereo?: string; bold?: boolean };

/**
 * The bonds, by index, that are the wedge-shaped sides of a ring's near edge: two solid wedges, each narrow at its `a`, whose broad ends are the
 * two ends of one bold single bond, all three bonds of one ring of five or six. Any other wedge - one alone at a bold bond, or one out of the
 * ring - is the wedge it is drawn as.
 */
export function nearEdgeSides(bonds: readonly Bond[]): Set<number> {
  const out = new Set<number>();
  const beside = new Map<number, Set<number>>();
  for (const b of bonds) for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) beside.set(p, (beside.get(p) ?? new Set()).add(q));
  const joined = (p: number, q: number) => beside.get(p)!.has(q);
  for (const front of bonds) {
    if (!front.bold || front.order !== 1 || front.stereo) continue;
    const onto = (end: number) => bonds.flatMap((b, i) => (b.stereo === "up" && b.order === 1 && b.b === end ? [i] : []));
    for (const i of onto(front.a))
      for (const j of onto(front.b)) {
        const [p, q] = [bonds[i].a, bonds[j].a];
        const edge = [p, q, front.a, front.b];
        if (new Set(edge).size < 4) continue;
        // (round the back from one narrow end to the other: by one atom, a ring of five, or by two, a ring of six)
        const back = (n: number) => [...beside.get(n)!].filter((r) => !edge.includes(r));
        if (back(p).some((r) => joined(r, q) || back(q).some((s) => s !== r && joined(r, s)))) for (const k of [i, j]) out.add(k);
      }
  }
  return out;
}
