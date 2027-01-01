/**
 * Whether each group bond of a ring system drawn by its forms (cageForms) reads as what it is, drawn as the page draws it - in the
 * app's default style, by the drawing code itself (lib/chem/layout2d), its label's trim and the breaks where it passes behind a nearer
 * bond included:
 * - hashes: the stretch next to its label shows three hash marks at least, every other stretch between breaks that shows any two;
 * - a wedge: some piece of it shows 0.4 of a bond whole;
 * - a plain bond broken where it passes behind another: each piece shows 0.2 of a bond.
 * Fewer, and a mark merges into the bond it passes behind or stands alone by its label as a bar over it; a methyl two scraps either side
 * of a ring bond reads as nothing. Everything at bond length 1.
 */
import { buildAllPrimitives, type Atom, type Bond } from "../chem/layout2d";
import { DEFAULT_STYLE_CHOICE, layoutOptionsFor, styleOf } from "../chem/style";
import { NOMINAL_BOND_LENGTH } from "../chem/acs";
import type { Molecule } from "./perceive";
import type { Point } from "./geometry";
import * as ownMath from "../ownMath";

/** Hash marks the stretch of a hashed bond next to its label must show, and any other stretch of it. */
export const MARKS_BY_LABEL = 3;
export const MARKS_ELSEWHERE = 2;
/** How much of itself a wedge must show unbroken, and each piece of a plain bond either side of a break, in bond lengths. */
export const WEDGE_SEEN = 0.4;
export const PIECE_SEEN = 0.2;

const OPTIONS = layoutOptionsFor(styleOf(DEFAULT_STYLE_CHOICE), NOMINAL_BOND_LENGTH, { units: "world", minLinePx: 0 });
/**
 * A hash mark is counted where it is at least as long as the line is wide - with its round ends, a short dash; shorter, it is a dot (a
 * hashed wedge's first, at its narrow end). In bond lengths, the stroke's length between its ends.
 */
const LEAST_MARK = OPTIONS.lineWidthPx / NOMINAL_BOND_LENGTH;
/** The faults found for one bond drawn among the same atoms at the same places, kept: a drawing is measured many times as it is eased. */
const found = new Map<string, MarkFault[]>();
const FOUND_KEPT = 4000;
const ZOOM = 40;
const TAG = "#bond-asked";

export type MarkFault = { kind: string; atoms: number[] };

/**
 * The faults of the group bonds `asked` (each `[from, to]`, a mark on it where `stereo` is given, narrow at `from`), in a drawing at `pos`
 * (bond length 1) with each atom's depth `z` (null: none): each bond drawn with the bonds at its two atoms and every bond it crosses.
 */
export function markFaults(
  mol: Molecule,
  pos: ReadonlyMap<number, Point>,
  z: (a: number) => number | null,
  asked: readonly { from: number; to: number; stereo?: "up" | "down" }[],
): MarkFault[] {
  const faults: MarkFault[] = [];
  const all: [number, number][] = [];
  for (const a of pos.keys()) for (const b of mol.neighbours[a]) if (a < b && pos.has(b) && mol.el[a] !== "H" && mol.el[b] !== "H") all.push([a, b]);
  for (const { from, to, stereo } of asked) {
    const F = pos.get(from);
    const T = pos.get(to);
    if (!F || !T) continue;
    const len = ownMath.hypot(T.x - F.x, T.y - F.y);
    if (len < 1e-9) continue;
    const u = { x: (T.x - F.x) / len, y: (T.y - F.y) / len };
    // (the bonds it crosses, and where along it: those in front of it break it)
    const crossing: { bond: [number, number]; t: number; behind: boolean }[] = [];
    for (const [c, d] of all) {
      if (c === from || c === to || d === from || d === to) continue;
      const t = crossAt(F, T, pos.get(c)!, pos.get(d)!);
      if (t == null) continue;
      const zf = z(from) ?? 0;
      const zt = z(to) ?? zf;
      const zc = z(c);
      const zd = z(d);
      const here = zf + (zt - zf) * t;
      const other = zc != null && zd != null ? (zc + zd) / 2 : zc ?? zd;
      crossing.push({ bond: [c, d], t, behind: other != null && here < other });
    }
    if (!stereo && !crossing.some((c) => c.behind)) continue;
    const bonds = new Set<string>([`${Math.min(from, to)},${Math.max(from, to)}`]);
    for (const [c, d] of all) if (c === from || c === to || d === from || d === to) bonds.add(`${c},${d}`);
    for (const c of crossing) bonds.add(`${c.bond[0]},${c.bond[1]}`);
    const atomsHere = [...new Set([...bonds].flatMap((k) => k.split(",").map(Number)))];
    const key = `${from}>${to}:${stereo ?? ""}|${atomsHere.map((a) => `${a}:${pos.get(a)!.x.toFixed(4)},${pos.get(a)!.y.toFixed(4)},${z(a)?.toFixed(4) ?? ""}`).join(";")}|${[...bonds].join(";")}`;
    const before = found.get(key);
    if (before) {
      faults.push(...before);
      continue;
    }
    const here: MarkFault[] = [];
    found.set(key, here);
    if (found.size > FOUND_KEPT) found.delete(found.keys().next().value!);
    const index = new Map(atomsHere.map((a, i) => [a, i]));
    const L = NOMINAL_BOND_LENGTH;
    const atoms: Atom[] = atomsHere.map((a, i) => {
      const p = pos.get(a)!;
      const d = z(a);
      return { id: i, x: p.x * L, y: p.y * L, el: mol.el[a], ...(mol.charge?.[a] ? { charge: mol.charge[a] } : {}), ...(d != null ? { z: d } : {}) } as Atom;
    });
    const drawnBonds: Bond[] = [...bonds].map((k) => {
      const [a, b] = k.split(",").map(Number);
      const bi = mol.bondIndex.get(k);
      const order = (bi != null ? mol.bonds[bi].order : 1) as 1 | 2 | 3;
      const asked = (a === from && b === to) || (a === to && b === from);
      return {
        a1: index.get(a)!,
        a2: index.get(b)!,
        order,
        ...(asked ? { color: TAG, ...(stereo ? { stereo, narrow: index.get(from)! } : {}) } : {}),
      } as Bond;
    });
    const drawn = buildAllPrimitives(atoms, drawnBonds, OPTIONS, ZOOM);
    // (each shape of the bond as drawn, by how far along it from `from` it reaches: bond lengths)
    const along = (q: { x: number; y: number }) => ((q.x / L - F.x) * u.x + (q.y / L - F.y) * u.y) / len;
    const shapes = [
      ...drawn.lines.filter((l) => l.color === TAG).map((l) => [along({ x: l.x1, y: l.y1 }), along({ x: l.x2, y: l.y2 })]),
      ...drawn.polys.filter((p) => p.color === TAG).map((p) => p.points.map(along)),
    ].map((ts) => ({ t0: Math.min(...ts), t1: Math.max(...ts) }));
    // (a hash mark by its length across the bond: one too short to see is no mark)
    const marksAt = [
      ...drawn.lines.filter((l) => l.color === TAG && ownMath.hypot(l.x2 - l.x1, l.y2 - l.y1) / L >= LEAST_MARK).map((l) => along({ x: (l.x1 + l.x2) / 2, y: (l.y1 + l.y2) / 2 })),
      ...drawn.polys.filter((p) => p.color === TAG && reach(p.points) / L >= LEAST_MARK).map((p) => p.points.reduce((t, q) => t + along(q), 0) / p.points.length),
    ];
    const breaks = crossing.filter((c) => c.behind).map((c) => c.t).sort((p, q) => p - q);
    const where = [from, to];
    if (stereo === "down") {
      // (the hash marks in each stretch between its ends and the breaks; the stretch next to a label at its far end three at least)
      const cuts = [0, ...breaks, 1];
      for (let k = 0; k + 1 < cuts.length; k++) {
        const marks = marksAt.filter((t) => t > cuts[k] && t < cuts[k + 1]).length;
        const byLabel = k + 2 === cuts.length && mol.el[to] !== "C";
        // (a stretch with no mark in it - between the narrow end and a break, only the dots every hashed wedge starts with - shows none)
        if (!marks && !byLabel) continue;
        if (marks < (byLabel ? MARKS_BY_LABEL : MARKS_ELSEWHERE)) here.push({ kind: `hashes that do not read: ${marks} mark${marks === 1 ? "" : "s"}${byLabel ? " by its label" : ""}`, atoms: where });
      }
    } else if (stereo === "up") {
      const most = Math.max(0, ...shapes.map((s) => s.t1 - s.t0));
      if (most * len < WEDGE_SEEN) here.push({ kind: "a wedge that does not read", atoms: where });
    } else {
      for (const s of shapes) if ((s.t1 - s.t0) * len < PIECE_SEEN - 1e-9) here.push({ kind: "a piece of a broken bond too short to read", atoms: where });
    }
    faults.push(...here);
  }
  return faults;
}

/** The greatest distance between two of `points`. */
function reach(points: readonly { x: number; y: number }[]): number {
  let most = 0;
  for (const p of points) for (const q of points) most = Math.max(most, ownMath.hypot(p.x - q.x, p.y - q.y));
  return most;
}

/** Where along p-q (0 to 1) the segment r-s crosses it, strictly inside both; null where it does not. */
function crossAt(p: Point, q: Point, r: Point, s: Point): number | null {
  const d1x = q.x - p.x;
  const d1y = q.y - p.y;
  const d2x = s.x - r.x;
  const d2y = s.y - r.y;
  const den = d1x * d2y - d1y * d2x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((r.x - p.x) * d2y - (r.y - p.y) * d2x) / den;
  const v = ((r.x - p.x) * d1y - (r.y - p.y) * d1x) / den;
  return t > 1e-6 && t < 1 - 1e-6 && v > 1e-6 && v < 1 - 1e-6 ? t : null;
}
