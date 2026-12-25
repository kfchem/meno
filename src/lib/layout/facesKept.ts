/**
 * A ring bound face-on laid with its metal on the face it is on (docs/LAYOUT-2D.md, section 7, *Which face the metal is on*). Such a ring
 * is drawn seen from a little above, whichever way round it lies, so which face its metal is on is the order of its groups on the page:
 * laid out by its groups alone it may be the mirror image of the one asked for. It is then laid mirrored: the ring and what hangs from it
 * turned left for right about the line to its metal; or the whole drawing so; or, where the ring holds on to another metal's as well, the
 * metal and all beyond it put on the ring's other side. Whichever makes the drawing least worse, all of them right.
 */
import { senseInOrder, senseSeen, type FaceHand } from "../chem/perception/faceHands";
import * as ownMath from "../ownMath";
import type { EtaRing, Molecule } from "./perceive";

type Point = { x: number; y: number };
type Placed = Map<number, Point>;

/** `faces` as the rings `mol` has them bound face-on: each ring with its metal, and which way its own order runs seen from it. */
export function facesOf(mol: Pick<Molecule, "eta">, faces: readonly FaceHand[]): { eta: EtaRing; sense: 1 | -1 }[] {
  return faces.flatMap((f) => {
    const eta = mol.eta.find((e) => e.metal === f.metal && e.ring.length === f.ring.length && f.ring.every((a) => e.ring.includes(a)));
    return eta ? [{ eta, sense: senseInOrder(f, eta.ring) }] : [];
  });
}

/** The sense a ring lies with where `pos` puts it: the half lower on the page the nearer, whichever side its metal is (the engine draws it so). */
export function senseLaid(eta: EtaRing, pos: ReadonlyMap<number, Point>): 1 | -1 | null {
  const [s, m] = [pos.get(eta.star)!, pos.get(eta.metal)!];
  const level = Math.abs(m.y - s.y) < 1e-6 * ownMath.hypot(m.x - s.x, m.y - s.y);
  return senseSeen(eta.ring, eta.metal, (a) => pos.get(a)!, level ? { x: m.x - s.x, y: 0 } : { x: 0, y: -1 });
}

/** `pos` with every ring of `faces` lying as asked, by the way that `flaws` finds least at fault; `pos` itself where each does, or none can. */
export function facesKept(mol: Molecule, piece: readonly number[], pos: Placed, faces: readonly { eta: EtaRing; sense: 1 | -1 }[], flaws: (pos: Placed) => readonly number[]): Placed {
  const here = new Set(piece);
  const mine = faces.filter((f) => here.has(f.eta.star));
  const wrong = (at: Placed) => mine.filter((f) => senseLaid(f.eta, at) !== f.sense);
  if (!wrong(pos).length) return pos;
  /** What is joined to `from` other than by the bond to `past`. */
  const side = (from: number, past: number): Set<number> => {
    const seen = new Set([from]);
    for (const todo = [from]; todo.length; ) {
      const a = todo.pop()!;
      for (const b of mol.linked[a]) {
        if (seen.has(b) || (a === from && b === past) || (a === past && b === from)) continue;
        seen.add(b);
        todo.push(b);
      }
    }
    return seen;
  };
  const mirrored = (at: Placed, atoms: Iterable<number>, on: Point, along: Point): Placed => {
    const l = ownMath.hypot(along.x, along.y);
    const u = { x: along.x / l, y: along.y / l };
    const out = new Map(at);
    for (const a of atoms) {
      const p = { x: at.get(a)!.x - on.x, y: at.get(a)!.y - on.y };
      const d = 2 * (p.x * u.x + p.y * u.y);
      out.set(a, { x: on.x + d * u.x - p.x, y: on.y + d * u.y - p.y });
    }
    return out;
  };
  // (each ring still wrong put right in turn, what one turns with it looked at again)
  const each = (from: Placed, how: (at: Placed, eta: EtaRing) => Placed | null): Placed | null => {
    let at = from;
    for (let k = 0; k <= mine.length; k++) {
      const next = wrong(at)[0];
      if (!next) return at;
      const turned = how(at, next.eta);
      if (!turned) return null;
      at = turned;
    }
    return null;
  };
  const ringOver = (at: Placed, { star, metal }: EtaRing): Placed | null => {
    const own = side(star, metal);
    const [s, m] = [at.get(star)!, at.get(metal)!];
    return own.has(metal) ? null : mirrored(at, own, s, { x: s.x - m.x, y: s.y - m.y });
  };
  const metalOver = (at: Placed, { star, metal }: EtaRing): Placed | null => {
    const own = side(metal, star);
    const [s, m] = [at.get(star)!, at.get(metal)!];
    return own.has(star) ? null : mirrored(at, own, s, { x: s.y - m.y, y: m.x - s.x });
  };
  const over = mirrored(pos, piece, pos.get(mine[0].eta.star)!, { x: 0, y: 1 });
  let best: { at: Placed; flaws: readonly number[] } | null = null;
  for (const [from, how] of [[pos, ringOver], [over, ringOver], [pos, metalOver], [over, metalOver]] as const) {
    const at = each(from, how);
    if (!at) continue;
    const f = flaws(at);
    const k = best ? f.findIndex((v, i) => Math.abs(v - best!.flaws[i]) > 1e-6) : 0;
    if (!best || (k >= 0 && f[k] < best.flaws[k])) best = { at, flaws: f };
  }
  return best?.at ?? pos;
}
