/**
 * What a figure's drawing of a cage says beside its wedges: which of two bonds that cross passes behind the other, by the gap it is drawn
 * with (`drawnBehind`) - so that a cage drawn in perspective is read as the page reads one (lib/chem/perception/projection/depth) - and
 * which of its corners are drawn with nothing that says how their bonds point (`bareInCage`).
 */
import { ringSystemsOf, sharesThreeAtoms, smallestRings } from "../chem/perception/rings";
import { classesIn } from "../chem/wholeMatch";
import type { Point } from "./drawn";
import type { FigureRead } from "./read";

/**
 * The bonds of a read drawn broken where another passes in front of them (`ReadBond.gaps`), by their places in `read.bonds`: each with the
 * bonds in front of it, those that cross it in the figure within a quarter of a bond of the middle of one of its gaps. A gap with no such bond - another
 * structure's line, an arrow's - says nothing.
 */
export function drawnBehind(read: Pick<FigureRead, "atoms" | "bonds" | "bond">): Map<number, number[]> {
  const { atoms, bonds, bond } = read;
  const out = new Map<number, number[]>();
  bonds.forEach((back, i) => {
    if (!back.gaps?.length) return;
    const front = bonds.flatMap((b, k) => {
      if (k === i || [b.a, b.b].some((e) => e === back.a || e === back.b)) return [];
      const at = crossingOf(atoms[back.a], atoms[back.b], atoms[b.a], atoms[b.b]);
      return at && back.gaps!.some((g) => Math.hypot(g.x - at.x, g.y - at.y) <= AT_GAP * bond) ? [k] : [];
    });
    if (front.length) out.set(i, front);
  });
  return out;
}

/** How far the place two bonds cross may lie off the middle of a gap drawn there, in bonds: about half the gap Meno leaves, and a line's width. */
const AT_GAP = 0.25;

/** Where the line from `p` to `q` crosses the one from `r` to `s`, or null where it does not. */
function crossingOf(p: Point, q: Point, r: Point, s: Point): Point | null {
  const [dx, dy, ex, ey] = [q.x - p.x, q.y - p.y, s.x - r.x, s.y - r.y];
  const den = dx * ey - dy * ex;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((r.x - p.x) * ey - (r.y - p.y) * ex) / den;
  const u = ((r.x - p.x) * dy - (r.y - p.y) * dx) / den;
  return t > 0 && t < 1 && u > 0 && u < 1 ? { x: p.x + dx * t, y: p.y + dy * t } : null;
}

/** What is said of a centre read by how its cage lies, with no wedge at it: the words its R or S has on the page. */
export const CAGE_READ = "Read from the ring as drawn in perspective.";
export const CAGE_SAID = "No wedge or hash is drawn at this corner of a cage: how its bonds point was not read.";
/** How many atoms of a cage have a wedge or a hash of their own, at the least, for one without to be said (`bareInCage`). */
const CAGE_STATED = 2;

/**
 * The carbons of a read that a cage's drawing gives no wedge or hash, though it gives `CAGE_STATED` others of the cage theirs: each with
 * no label and three single bonds, all in the cage's rings, and three neighbours that differ. A cage is a ring system with two rings that are
 * bridged (share three atoms or more), at the carbon or elsewhere in it: paeoniflorin's CH in its ring of four is on no such pair. Drawn in
 * perspective such a corner is told by how the cage lies, which is read only where the drawing says which of its bonds are in front
 * (`drawnBehind`, a bold near edge).
 */
export function bareInCage(read: Pick<FigureRead, "atoms" | "bonds">): number[] {
  const { atoms, bonds } = read;
  const states = (i: number) => bonds.some((b) => b.stereo && b.a === i);
  const rings = smallestRings(atoms.length, bonds.map((b) => [b.a, b.b] as const));
  let classes: number[] | null = null;
  return ringSystemsOf(atoms.length, rings).flatMap((system) => {
    if (system.atoms.filter(states).length < CAGE_STATED) return [];
    if (!system.rings.some((r, j) => system.rings.slice(j + 1).some((q) => sharesThreeAtoms(rings[r], rings[q])))) return [];
    const own = new Set(system.atoms);
    return system.atoms.filter((i) => {
      const at = bonds.filter((b) => b.a === i || b.b === i);
      const near = at.map((b) => (b.a === i ? b.b : b.a));
      if (atoms[i].label || (atoms[i].el && atoms[i].el !== "C") || at.length !== 3 || at.some((b) => b.order !== 1) || states(i) || !near.every((n) => own.has(n))) return false;
      classes ??= classesIn({
        kinds: atoms.map((a, k) => `${a.label ?? a.el ?? "C"} ${bonds.reduce((t, b) => (b.a === k || b.b === k ? t + b.order : t), 0)}`),
        bonds: bonds.map((b) => ({ a1: b.a, a2: b.b })),
      });
      return new Set(near.map((n) => classes![n])).size === 3;
    });
  });
}
