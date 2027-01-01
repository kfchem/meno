import type { Layout2D } from "../engine";
import { labelsCrossed } from "../labelsRead";
import type { LayoutInput } from "../perceive";

/**
 * What the measuring tools of the layout bench (scripts/layout/drawings.ts,
 * timing.ts) make of a drawing and of a run of times: a drawing written
 * down exactly enough to tell two checkouts' apart, the two compared, and
 * the ordinary statistics of the times. Pure: the scripts read and write
 * the files.
 */

/** Every number of a drawing is kept to this: a move smaller than half of it is no move. */
export const DRAWN_TO = 1e-6;

const kept = (v: number) => {
  const r = Math.round(v / DRAWN_TO) * DRAWN_TO;
  // (to the six places written, and never a -0)
  return Number(r.toFixed(6)) + 0;
};

/** An atom as drawn: where it is, in bond lengths; how near, for a ring in perspective (none elsewhere); whether its cage is drawn as a solid. */
export type DrawnAtomRecord = { el: string; x: number; y: number; depth: number | null; solid: boolean };

/** A drawing as the engine made it, its atoms in the order given; or what the engine threw. */
export type DrawingRecord =
  | {
      atoms: DrawnAtomRecord[];
      /** Each H the engine draws, on its atom. */
      hydrogens: { on: number; x: number; y: number }[];
      /** Each wedge, from its narrow end (`to` -1: the H drawn on `from`). */
      wedges: { from: number; to: number; stereo: string }[];
      /** Each label put to read a way of the layout's (`Layout2D.reads`), `a:left` - HO for OH, NH or HN: the page draws it so. */
      reads?: string[];
      /** Each bond run through a label as the page draws it (lib/layout/labelsRead `labelsCrossed`): `a/b-c`, b-c through a's label. */
      crossed?: string[];
    }
  | { error: string };

/** The engine's drawing of `input`, written down. */
export function drawingRecord(input: LayoutInput, out: Layout2D): DrawingRecord {
  return {
    atoms: input.atoms.map((a, i) => ({
      el: a.el,
      x: kept(out.x[i]),
      y: kept(out.y[i]),
      depth: out.depth[i] == null ? null : kept(out.depth[i]!),
      solid: !!out.solid[i],
    })),
    hydrogens: out.hydrogens.map((h) => ({ on: h.on, x: kept(h.at.x), y: kept(h.at.y) })),
    wedges: out.wedges.map((w) => ({ from: w.from, to: w.to, stereo: w.stereo })),
    reads: (out.reads ?? []).flatMap((r, a) => (r ? [`${a}:${r}`] : [])),
    crossed: labelsCrossed(
      input.atoms.map((a) => ({ el: a.el, hs: a.hs, charge: a.charge, labelSide: a.labelSide })),
      input.bonds.map((b) => ({ a: b.a, b: b.b, order: b.order })),
      (i) => ({ x: out.x[i], y: out.y[i] }),
      { wedges: out.wedges, hydrogens: out.hydrogens },
      out.reads,
    ),
  };
}

/** A structure placed as a label stands for it (lib/chem/abbreviationPlace), at a bond length of 1: its H's are atoms of its own, its wedges on its bonds. */
export type PlacedLike = {
  atoms: readonly { el: string; x: number; y: number; z?: number; stereoCentre?: boolean }[];
  bonds: readonly { a1: number; a2: number; stereo?: string; narrow?: number }[];
};

/** A complex's drawing, as its label places it, written down. */
export function placedRecord(s: PlacedLike): DrawingRecord {
  return {
    atoms: s.atoms.map((a) => ({ el: a.el, x: kept(a.x), y: kept(a.y), depth: a.z == null ? null : kept(a.z), solid: !!a.stereoCentre })),
    hydrogens: [],
    wedges: s.bonds.flatMap((b) => {
      if (b.stereo !== "up" && b.stereo !== "down") return [];
      const from = b.narrow ?? b.a1;
      return [{ from, to: from === b.a1 ? b.a2 : b.a1, stereo: b.stereo }];
    }),
  };
}

/** How one molecule's drawing in one file differs from its drawing in another. */
export type DrawingDifference = {
  list: string;
  name: string;
  /** Drawn in this file only, or in the other only. */
  onlyIn?: "this" | "other";
  /** The largest move of an atom, in bond lengths (none where the atoms are not the same in number). */
  move?: number;
  changed: ("atoms" | "elements" | "depth" | "solid" | "wedge" | "H" | "reads" | "crossed" | "error")[];
  /** Where the bonds run through a label differ: here, and in the other file. */
  crossed?: { here: string[]; there: string[] };
};

/** Drawings by list, then by molecule. */
export type Drawings = Record<string, Record<string, DrawingRecord>>;

const sameText = <T>(p: readonly T[], q: readonly T[], key: (t: T) => string) => {
  const a = p.map(key).sort();
  const b = q.map(key).sort();
  return a.length === b.length && a.every((s, i) => s === b[i]);
};

/** How the drawing `b` differs from `a`; null where they are the same. */
export function drawingDifference(a: DrawingRecord, b: DrawingRecord): Omit<DrawingDifference, "list" | "name"> | null {
  if ("error" in a || "error" in b) {
    if ("error" in a && "error" in b && a.error === b.error) return null;
    return { changed: ["error"] };
  }
  const changed: DrawingDifference["changed"] = [];
  let move: number | undefined;
  if (a.atoms.length !== b.atoms.length) changed.push("atoms");
  else {
    move = 0;
    a.atoms.forEach((p, i) => {
      const q = b.atoms[i];
      move = Math.max(move!, Math.hypot(q.x - p.x, q.y - p.y));
      if (p.el !== q.el && !changed.includes("elements")) changed.push("elements");
      if (p.depth !== q.depth && !changed.includes("depth")) changed.push("depth");
      if (p.solid !== q.solid && !changed.includes("solid")) changed.push("solid");
    });
  }
  if (!sameText(a.wedges, b.wedges, (w) => `${w.from}>${w.to}:${w.stereo}`)) changed.push("wedge");
  if (!sameText(a.hydrogens, b.hydrogens, (h) => `${h.on}@${h.x},${h.y}`)) changed.push("H");
  // (the readings and the bonds through a label, where both files have them: a file written before they were kept has none)
  if (a.reads && b.reads && !sameText(a.reads, b.reads, String)) changed.push("reads");
  const crossed = a.crossed && b.crossed && !sameText(a.crossed, b.crossed, String) ? { here: a.crossed, there: b.crossed } : undefined;
  if (crossed) changed.push("crossed");
  // (a move below what is kept is no move: the numbers are each a multiple of it)
  const moved = move != null && move > DRAWN_TO / 2;
  if (!moved && !changed.length) return null;
  return { ...(move != null ? { move: kept(move) } : {}), changed, ...(crossed ? { crossed } : {}) };
}

/** Every drawing with a bond run through a label (`DrawingRecord.crossed`), list by list: where, by atom. */
export function drawingsCrossed(drawings: Drawings): { list: string; name: string; crossed: string[] }[] {
  return Object.entries(drawings).flatMap(([list, drawn]) =>
    Object.entries(drawn).flatMap(([name, r]) => ("error" in r || !r.crossed?.length ? [] : [{ list, name, crossed: r.crossed }])),
  );
}

/** Every molecule drawn differently in `other` than in `own`, list by list, and every one drawn in one of them only. */
export function drawingDifferences(own: Drawings, other: Drawings): DrawingDifference[] {
  const out: DrawingDifference[] = [];
  const lists = [...new Set([...Object.keys(own), ...Object.keys(other)])];
  for (const list of lists) {
    const a = own[list] ?? {};
    const b = other[list] ?? {};
    for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(name in b)) out.push({ list, name, onlyIn: "this", changed: [] });
      else if (!(name in a)) out.push({ list, name, onlyIn: "other", changed: [] });
      else {
        const d = drawingDifference(a[name], b[name]);
        if (d) out.push({ list, name, ...d });
      }
    }
  }
  return out;
}

/** The difference said in a line. */
export function saidDifference(d: DrawingDifference): string {
  const who = `${d.name} (${d.list})`;
  if (d.onlyIn) return `${who}: drawn in ${d.onlyIn === "this" ? "this file" : "the other file"} only`;
  const parts = [...(d.move ? [`largest move ${d.move.toFixed(6)}`] : []), ...(d.changed.length ? [`${d.changed.join(", ")} changed`] : [])];
  const said = (keys: string[]) => (keys.length ? keys.join(" ") : "none");
  if (d.crossed) parts.push(`bonds through a label ${said(d.crossed.here)} here, ${said(d.crossed.there)} there`);
  return `${who}: ${parts.join("; ")}`;
}

/** The middle value (of an even number, the mean of the two in the middle). */
export function median(values: readonly number[]): number {
  if (!values.length) return NaN;
  const s = [...values].sort((p, q) => p - q);
  const h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
}

/** The 90th percentile: the value at rank ceil(0.9 n), counting from 1, of the values in ascending order. */
export function percentile90(values: readonly number[]): number {
  if (!values.length) return NaN;
  const s = [...values].sort((p, q) => p - q);
  return s[Math.max(1, Math.ceil(0.9 * s.length)) - 1];
}

/** The median absolute deviation: the median of the distances from the median. */
export function medianAbsoluteDeviation(values: readonly number[]): number {
  const m = median(values);
  return median(values.map((v) => Math.abs(v - m)));
}

export const sum = (values: readonly number[]) => values.reduce((s, v) => s + v, 0);

/** A list's times summed up: the median over its molecules, the 90th percentile, the sum. */
export type ListTimes = { n: number; median: number; p90: number; sum: number };

export function listTimes(values: readonly number[]): ListTimes {
  return { n: values.length, median: median(values), p90: percentile90(values), sum: sum(values) };
}

/** Calls made to time a call: one before, not timed; then these, timed. */
export const TIMED_CALLS = 5;

/**
 * The times of `call`, in milliseconds: one call first, not timed, then
 * `TIMED_CALLS` timed - `forget` called before every call (the first too),
 * outside the time, where one is given.
 */
export function timesOf(call: () => unknown, forget: (() => void) | null, clock: () => number = () => performance.now()): number[] {
  forget?.();
  call();
  const times: number[] = [];
  for (let k = 0; k < TIMED_CALLS; k++) {
    forget?.();
    const t = clock();
    call();
    times.push(clock() - t);
  }
  return times;
}
