/**
 * What an arrow on the atoms drawn to a place ends on, and the side its arc stands on for a place its line passes: one rule, for a
 * person's pointer (the page's PushDraw2D, PushArrows2D) and for an arrow a file draws (lib/io/curvesTied). Pure: no DOM, no Tauri,
 * no network.
 */
import type { Ref } from "./reference";

type P = { x: number; y: number };
type AtomAt = { id: number; x: number; y: number };
type BondAt = { id: number; a: number; b: number };

/** The atom at `p`: the nearest within 0.35 of a bond of it; none, else. */
export function atomNear(p: P, atoms: readonly AtomAt[], bondLength: number): number | null {
  let best: { id: number; d: number } | null = null;
  for (const a of atoms) {
    const d = Math.hypot(a.x - p.x, a.y - p.y);
    if (d < 0.35 * bondLength && (!best || d < best.d)) best = { id: a.id, d };
  }
  return best?.id ?? null;
}

/** The atom at `p` (`atomNear`), or else the bond, within a quarter of one of its line; none, else. */
export function partAt(p: P, atoms: readonly AtomAt[], bonds: readonly BondAt[], bondLength: number): Ref | null {
  const L = bondLength;
  const atom = atomNear(p, atoms, L);
  if (atom != null) return { atom };
  const at = new Map(atoms.map((a) => [a.id, a]));
  let bond: { id: number; d: number } | null = null;
  for (const b of bonds) {
    const u = at.get(b.a);
    const v = at.get(b.b);
    if (!u || !v) continue;
    const dx = v.x - u.x;
    const dy = v.y - u.y;
    const t = Math.max(0, Math.min(1, ((p.x - u.x) * dx + (p.y - u.y) * dy) / Math.max(dx * dx + dy * dy, 1e-12)));
    const d = Math.hypot(u.x + t * dx - p.x, u.y + t * dy - p.y);
    if (d < 0.25 * L && (!bond || d < bond.d)) bond = { id: b.id, d };
  }
  return bond ? { bond: bond.id } : null;
}

/** Where an electron-pushing arrow drawn to `p` ends: the atom or the bond under the pointer, else the gap between two atoms not bonded whose middle `p` is near - where a bond forms - else nowhere. */
export function pushTargetAt(
  p: P,
  hovered: { atomId: number | null; bondId: number | null },
  atoms: readonly AtomAt[],
  bonds: readonly BondAt[],
  bondLength: number,
): Ref | null {
  if (hovered.atomId != null) return { atom: hovered.atomId };
  if (hovered.bondId != null) return { bond: hovered.bondId };
  const L = bondLength;
  // (an atom or a bond at the pointer, where none is lit yet: the pointer came straight onto it)
  const part = partAt(p, atoms, bonds, L);
  if (part) return part;
  const near = atoms.filter((a) => Math.hypot(a.x - p.x, a.y - p.y) < 2.2 * L);
  if (near.some((a) => Math.hypot(a.x - p.x, a.y - p.y) < 0.45 * L)) return null;
  const bonded = new Set(bonds.map((b) => (b.a < b.b ? `${b.a}-${b.b}` : `${b.b}-${b.a}`)));
  let best: { gap: [number, number]; d: number } | null = null;
  for (let i = 0; i < near.length; i++)
    for (let j = i + 1; j < near.length; j++) {
      const a = near[i];
      const b = near[j];
      const apart = Math.hypot(a.x - b.x, a.y - b.y);
      if (apart < 0.6 * L || apart > 3.2 * L || bonded.has(a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`)) continue;
      const d = Math.hypot((a.x + b.x) / 2 - p.x, (a.y + b.y) / 2 - p.y);
      if (d < 0.4 * L && (!best || d < best.d)) best = { gap: [a.id, b.id], d };
    }
  return best ? { gap: best.gap } : null;
}

/** The side of the line from `a` to `b` that `p` is on, as an arrow between atoms keeps it (`RelationShape.side`): 1 its left, -1 its right. */
export function sideOf(a: P, b: P, p: P): 1 | -1 {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) >= 0 ? 1 : -1;
}
