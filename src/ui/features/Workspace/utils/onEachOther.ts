/**
 * Atoms that lie on each other, or on a bond, in a drawing: what no layout is taken with where the drawing had none (chem/engineLayout
 * `overlapsMade`), and what the mark of an atom put down so stays while (utils/layoutNotes). Pure.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import * as ownMath from "../../../../lib/ownMath";
import type { Model } from "../store/types";

/**
 * How near, as a share of a drawing's bond, two atoms are taken to be on
 * each other, or an atom on a bond. Atoms not bonded sit half a bond and
 * more apart in any drawing the engine makes - a ring's across, a crowded
 * branch's - so a tenth of a bond is no drawing's spacing, only atoms laid
 * on each other (as the engine's first placement of a bridged ring system
 * with a large ring could leave them, 2026-10-27).
 */
export const ON_EACH_OTHER = 0.1;

/** A drawing's own middle bond, by length: what how near its atoms lie is a share of. */
export function middleBond(at: Map<number, { x: number; y: number }>, bonds: readonly (readonly [number, number])[]): number {
  const lengths = bonds
    .map(([a, b]) => (at.has(a) && at.has(b) ? ownMath.hypot(at.get(a)!.x - at.get(b)!.x, at.get(a)!.y - at.get(b)!.y) : 0))
    .filter((l) => l > 0)
    .sort((p, q) => p - q);
  return lengths[lengths.length >> 1] || NOMINAL_BOND_LENGTH;
}

/**
 * Atoms on each other, and atoms on bonds, in a drawing (chem/engineLayout `overlapsMade`): within ON_EACH_OTHER of its own middle
 * bond - each two atoms so close ("a|b", the smaller id first), and each atom so close to a bond it is not an end of, along its middle
 * ("a@b-c").
 */
export function onEachOther(at: Map<number, { x: number; y: number }>, bonds: readonly (readonly [number, number])[]): string[] {
  const bond = middleBond(at, bonds);
  const near = ON_EACH_OTHER * bond;
  // (atoms by cells a bond wide: each looked for only near where it is)
  const cell = (v: number) => Math.floor(v / bond);
  const grid = new Map<string, number[]>();
  for (const [id, p] of at) {
    const key = `${cell(p.x)},${cell(p.y)}`;
    const here = grid.get(key);
    if (here) here.push(id);
    else grid.set(key, [id]);
  }
  const within = (x0: number, y0: number, x1: number, y1: number) => {
    const found: number[] = [];
    for (let cx = cell(x0); cx <= cell(x1); cx++) for (let cy = cell(y0); cy <= cell(y1); cy++) found.push(...(grid.get(`${cx},${cy}`) ?? []));
    return found;
  };
  const out: string[] = [];
  for (const [id, p] of at)
    for (const other of within(p.x - near, p.y - near, p.x + near, p.y + near)) {
      if (other <= id) continue;
      const q = at.get(other)!;
      if (ownMath.hypot(p.x - q.x, p.y - q.y) < near) out.push(`${id}|${other}`);
    }
  for (const [a, b] of bonds) {
    const p = at.get(a);
    const q = at.get(b);
    if (!p || !q) continue;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const len = ownMath.hypot(dx, dy);
    if (!(len > 0)) continue;
    for (const id of within(Math.min(p.x, q.x) - near, Math.min(p.y, q.y) - near, Math.max(p.x, q.x) + near, Math.max(p.y, q.y) + near)) {
      if (id === a || id === b) continue;
      const r = at.get(id)!;
      const along = ((r.x - p.x) * dx + (r.y - p.y) * dy) / len;
      if (along < near || len - along < near) continue;
      if (Math.abs((r.x - p.x) * dy - (r.y - p.y) * dx) / len < near) out.push(`${id}@${Math.min(a, b)}-${Math.max(a, b)}`);
    }
  }
  return out;
}

/**
 * The atoms of `model` that lie on another atom or on a bond (`onEachOther`), by id - stars of haptic bonds, and haptic bonds, left
 * out: they lie over their pi systems by design.
 */
export function lyingOnAnother(model: Pick<Model, "atoms" | "bonds">): Set<number> {
  const star = new Set(model.atoms.filter((a) => a.el === "*").map((a) => a.id));
  const at = new Map(model.atoms.filter((a) => !star.has(a.id)).map((a) => [a.id, { x: a.x, y: a.y }]));
  const bonds = model.bonds.filter((b) => !b.endpoints?.length && !star.has(b.a) && !star.has(b.b)).map((b) => [b.a, b.b] as const);
  return new Set(onEachOther(at, bonds).flatMap(lying));
}

/** The atoms an overlap of `onEachOther` says lie on another: both of two on each other, the one on a bond - not the bond's ends. */
export function lying(overlap: string): number[] {
  const on = overlap.indexOf("@");
  return on >= 0 ? [Number(overlap.slice(0, on))] : overlap.split("|").map(Number);
}
