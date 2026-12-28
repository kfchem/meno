/**
 * The flat drawings remembered as *Draw as chair* turned a ring into a chair (store/types `FlatKept`; projections/flatAgain), as the
 * rest of the editor meets them: let go where a layout lays the chair flat itself, and read from a file or a copy only where whole.
 */
import { LABEL_SIDES, type LabelSide } from "../../../../lib/layout/names";
import type { Atom, Bond, FlatKept, FlatKeptBond } from "../store/types";

/**
 * `atoms` and `bonds` after a layout (document `relayout`) with each drawing let go whose ring it laid flat - a ring atom of the drawing
 * drawn with depth in `before` and with none now: Clean-up's flat drawing, or *Draw flat* where nothing could be given back, is the
 * drawing now, and the one remembered is no longer the ring's. Every atom and bond of that structure lets that drawing go. None where
 * nothing is let go.
 */
export function flatKeptLetGo(before: readonly Atom[], atoms: readonly Atom[], bonds: readonly Bond[]): { atoms: Atom[]; bonds: Bond[] } | null {
  if (!atoms.some((a) => a.flatKept?.length)) return null;
  const was = new Map(before.map((a) => [a.id, a]));
  const near = new Map<number, number[]>();
  for (const b of bonds) {
    near.set(b.a, [...(near.get(b.a) ?? []), b.b]);
    near.set(b.b, [...(near.get(b.b) ?? []), b.a]);
  }
  // (each drawing let go, by the structure it is in: its atoms, and the drawing's number)
  const goes = new Map<number, Set<number>>();
  const structureOf = new Map<number, Set<number>>();
  for (const a of atoms) {
    if (a.z != null || was.get(a.id)?.z == null) continue;
    for (const e of a.flatKept ?? []) {
      if (e.ring == null) continue;
      let ids = structureOf.get(a.id);
      if (!ids) {
        ids = new Set([a.id]);
        const queue = [a.id];
        for (let h = 0; h < queue.length; h++) {
          for (const n of near.get(queue[h]) ?? []) {
            if (ids.has(n)) continue;
            ids.add(n);
            queue.push(n);
          }
        }
        for (const id of ids) structureOf.set(id, ids);
      }
      for (const id of ids) goes.set(id, new Set([...(goes.get(id) ?? []), e.of]));
    }
  }
  if (!goes.size) return null;
  const without = <T extends { flatKept?: (FlatKept | FlatKeptBond)[] }>(o: T, of: ReadonlySet<number> | undefined): T => {
    if (!of || !o.flatKept?.some((e) => of.has(e.of))) return o;
    const kept = o.flatKept.filter((e) => !of.has(e.of));
    const { flatKept: _f, ...rest } = o;
    return (kept.length ? { ...rest, flatKept: kept } : rest) as T;
  };
  return {
    atoms: atoms.map((a) => without(a, goes.get(a.id))),
    bonds: bonds.map((b) => without(b, goes.get(b.a))),
  };
}

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isPlace = (v: unknown): v is { x: number; y: number } => !!v && typeof v === "object" && isNumber((v as { x?: unknown }).x) && isNumber((v as { y?: unknown }).y);

/** One atom's part of a drawing remembered as a file or a copy gives it (`Atom.flatKept`), where it is whole: else none. */
function atomEntry(v: unknown): FlatKept | null {
  if (!v || typeof v !== "object") return null;
  const e = v as Record<string, unknown>;
  if (!isNumber(e.of)) return null;
  const out: FlatKept = { of: e.of };
  if (e.was != null) {
    const w = e.was as Record<string, unknown>;
    if (!isPlace(e.was) || (w.z != null && !isNumber(w.z)) || (w.stereoCentre != null && typeof w.stereoCentre !== "boolean") || (w.reads != null && !LABEL_SIDES.some((s) => s === w.reads))) return null;
    out.was = { x: w.x as number, y: w.y as number, ...(w.z != null ? { z: w.z as number } : {}), ...(w.stereoCentre != null ? { stereoCentre: w.stereoCentre as boolean } : {}), ...(w.reads ? { reads: w.reads as LabelSide } : {}) };
  }
  if (e.still != null) {
    if (!isPlace(e.still)) return null;
    out.still = { x: e.still.x, y: e.still.y };
  }
  if (e.ring != null) {
    if (!Number.isInteger(e.ring) || (e.ring as number) < 0 || (e.ring as number) > 5) return null;
    out.ring = e.ring as number;
  }
  if (e.chair != null) {
    const c = e.chair as Record<string, unknown>;
    if (typeof c.structure !== "string" || ![c.atoms, c.bonds, c.x, c.y, c.scale, c.turn].every(isNumber) || !((c.scale as number) > 0)) return null;
    out.chair = { structure: c.structure, atoms: c.atoms as number, bonds: c.bonds as number, x: c.x as number, y: c.y as number, scale: c.scale as number, turn: c.turn as number };
  }
  return out;
}

/** One bond's part likewise (`Bond.flatKept`). */
function bondEntry(v: unknown): FlatKeptBond | null {
  if (!v || typeof v !== "object") return null;
  const e = v as Record<string, unknown>;
  if (!isNumber(e.of)) return null;
  if (e.stereo != null && !["up", "down", "wavy", "either", "none"].includes(e.stereo as string)) return null;
  if (e.narrow != null && e.narrow !== "a" && e.narrow !== "b") return null;
  return { of: e.of, ...(e.stereo != null ? { stereo: e.stereo as Bond["stereo"] } : {}), ...(e.narrow != null ? { narrow: e.narrow as "a" | "b" } : {}) };
}

/**
 * An atom or a bond as a file or a copy gives it, with what it holds of a drawing remembered (`flatKept`) kept only where each part of it
 * is whole: a part that is not is let go - *Draw flat* then lays that ring out as it lays out one with nothing remembered.
 */
export function flatKeptRead<T extends { flatKept?: unknown }>(o: T, kind: "atom" | "bond"): T {
  if (o.flatKept === undefined) return o;
  const read = Array.isArray(o.flatKept) ? o.flatKept.map((e) => (kind === "atom" ? atomEntry(e) : bondEntry(e))) : [];
  const kept = read.filter((e) => e != null);
  const { flatKept: _f, ...rest } = o;
  return (kept.length ? { ...rest, flatKept: kept } : rest) as T;
}
