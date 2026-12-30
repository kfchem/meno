/**
 * The motions of a molecule's frames, each frame's its own: a conformer
 * keeps the vibrations its own calculation found (lib/entry's properties
 * `vibrations`, their frequencies, and `modes`, each atom's displacements),
 * and *Vibrations* lists those of the frame in sight. Pure.
 */
import { resultKey, resultsOn, type ListResult } from "../../../../lib/calc/results";
import type { Property } from "../../../../lib/entry";
import type { Molecule3D } from "../store/types";

/** How much a set's motions may add to its file, in bytes: more, and it keeps its lowest conformer's alone. */
export const MOTIONS_MOST = 20_000_000;

/** Each displacement kept in thousandths of its vibration's largest. */
const PARTS = 1000;

/**
 * Vibrations' displacements as a conformer keeps them: each vibration scaled
 * so that its largest number is 1, and written with three decimals. Nothing
 * reads how long a vibration is, only how far its atoms go beside one another
 * (utils/vibration3d, lib/steps/vibrations), and programs scale theirs each
 * in its own way: scaled first, three decimals are as fine for each. Kept
 * again, they are the same numbers.
 */
export function motionsKept(modes: readonly (readonly number[])[]): number[][] {
  return modes.map((mode) => {
    let most = 0;
    for (const v of mode) most = Math.max(most, Math.abs(v));
    // (+ 0: never a zero with a minus sign, which a file does not keep)
    return mode.map((v) => (most > 0 ? Math.round((v / most) * PARTS) / PARTS + 0 : 0));
  });
}

/** A property of displacements as a conformer keeps it (`motionsKept`). */
export const motionsProperty = (p: Property): Property => (modesOf(p) ? { ...p, value: { modes: motionsKept(modesOf(p)!) } } : p);

/** The displacements a property holds, where it holds some that were worked out. */
const modesOf = (p: Property | undefined): number[][] | undefined =>
  p?.status === "computed" && typeof p.value === "object" && "modes" in p.value ? p.value.modes : undefined;

/** How many bytes displacements kept (`motionsKept`) take in a file: each number as it is written, and what parts it from the next. */
export function motionsBytes(p: Property | undefined): number {
  let bytes = 0;
  for (const mode of modesOf(p) ?? []) {
    bytes += 2;
    for (const v of mode) {
      const k = Math.abs(Math.round(v * PARTS));
      bytes += (v < 0 ? 2 : 1) + (k % PARTS === 0 ? 1 : k % 10 ? 5 : k % 100 ? 4 : 3);
    }
  }
  return bytes;
}

/** Displacements as a few characters, for a step's key (workflow/flow): the same for the same ones, worked out once for each. */
const keys = new WeakMap<readonly (readonly number[])[], string>();
export function motionsKey(modes: readonly (readonly number[])[]): string {
  let key = keys.get(modes);
  if (key == null) {
    // (FNV-1a over each number in thousandths of a thousandth)
    let h = 0x811c9dc5;
    for (const mode of modes) for (const v of mode) h = Math.imul(h ^ Math.round(v * 1e6), 0x01000193);
    keys.set(modes, (key = `${modes.length}:${(h >>> 0).toString(36)}`));
  }
  return key;
}

type Kept = Pick<Molecule3D, "energies" | "failed" | "properties">;

/**
 * The molecules of one set, their motions as many as a file takes: all, or -
 * where they would add more than `most` bytes to it - each molecule's lowest
 * conformer's alone (of those that have some; the first, where no energy
 * tells). The others keep their frequencies.
 */
export function motionsFitting<M extends Kept>(ms: readonly M[], most = MOTIONS_MOST): M[] {
  let bytes = 0;
  for (const m of ms) for (const p of m.properties ?? []) bytes += motionsBytes(p.modes);
  if (bytes <= most) return [...ms];
  return ms.map((m) => {
    if (!m.properties) return m;
    const energy = (f: number) => (m.failed?.[f] ? Infinity : (m.energies?.[f] ?? Infinity));
    const lowest = m.properties.reduce((lo, p, f) => (p.modes && (lo < 0 || energy(f) < energy(lo)) ? f : lo), -1);
    return {
      ...m,
      properties: m.properties.map((p, f) => {
        if (f === lowest || !p.modes) return p;
        const { modes: _modes, ...left } = p;
        return left;
      }),
    };
  });
}

/**
 * What a set's mark says where only some of its conformers have their motions
 * and others have their frequencies alone: whose were kept - so that a
 * vibration that moves one and not the next is no puzzle. None where all have
 * theirs, or none has.
 */
export function motionsSaid(m: Pick<Molecule3D, "properties" | "numbers">): string[] {
  const own = (m.properties ?? []).flatMap((p, f) => (p.vibrations ? [{ n: m.numbers?.[f] ?? f + 1, moves: !!p.modes }] : []));
  const moving = own.filter((x) => x.moves);
  if (!moving.length || moving.length === own.length) return [];
  return [moving.length === 1 ? `Motions kept for conformer ${moving[0].n} only` : `Motions kept for ${moving.length} of ${own.length} conformers`];
}

/** Each frame's own vibrations as a list: made once for what the frame holds, so that the motion shown is the same one till another is chosen. */
const made = new WeakMap<Property, { modes: Property | undefined; list: ListResult | null }>();

function ownVibrations(properties: Record<string, Property> | undefined, atoms: number): ListResult | null {
  const { vibrations, modes } = properties ?? {};
  if (!vibrations) return null;
  const known = made.get(vibrations);
  if (known && known.modes === modes) return known.list;
  const list = listOf(vibrations, modes, atoms);
  made.set(vibrations, { modes, list });
  return list;
}

function listOf(vibrations: Property, modes: Property | undefined, atoms: number): ListResult | null {
  const v = vibrations.value;
  if (vibrations.status !== "computed" || typeof v !== "object" || !("table" in v) || !v.table.rows.length) return null;
  const moves = modesOf(modes);
  const whole = moves?.length === v.table.rows.length && moves.every((mode) => mode.length === 3 * atoms) ? moves : undefined;
  return {
    on: "list",
    id: VIBRATIONS,
    group: "Vibrations",
    label: "Vibrations",
    columns: [{ label: "Frequency", quantity: "wavenumber" }],
    rows: v.table.rows.map(([f], i) => ({ cells: [typeof f === "number" ? f : null], ...(whole ? { move: whole[i] } : {}) })),
  };
}

/** How many rows a molecule's list named `key` has: of its frames' own, the most any has - a frame passed that has none, or fewer, does not shut it. None where it has no such list. */
export const rowsOfList = (m: Pick<Molecule3D, "atoms" | "calc" | "properties">, key: string): number =>
  Math.max(0, ...Array.from({ length: Math.max(1, m.properties?.length ?? 0) }, (_, f) => listsAt(m, f).find((l) => resultKey(l) === key)?.rows.length ?? 0));

/** What a reader calls a calculation's vibrations among its results. */
const VIBRATIONS = "vibrations";

/**
 * The lists a molecule's menu names and opens, frame `f` of it in sight: its
 * calculation's, and - where they hold no vibrations - those the frame has of
 * its own. A frame that none were worked out for has none.
 */
export function listsAt(m: Pick<Molecule3D, "atoms" | "calc" | "properties">, f: number): ListResult[] {
  const given = resultsOn(m.calc?.results, "list");
  const own = given.some((l) => l.id === VIBRATIONS) ? null : ownVibrations(m.properties?.[f], m.atoms.length);
  return own ? [...given, own] : given;
}
