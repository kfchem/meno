import { smallestRings } from "../../../../lib/layout/rings";
import { ringCircles, type Atom as LAtom, type Bond as LBond, type Circle, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { ringStands } from "../../../../lib/chem/reference";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import type { EditorState, Model, RingCircles, RingFills } from "../store/types";

/**
 * The rings of what is drawn, as a colour fills them (docs/EDITOR-2D.md,
 * *Colour*): each by its key - its atoms' ids, ascending, joined by "-", as
 * an aromatic circle's is - so that a fill goes where its atoms go.
 */

type P = { x: number; y: number };

/** A ring's key: its atoms' ids, ascending, joined by "-". */
export function ringKeyOf(ids: readonly number[]): string {
  return [...ids].sort((a, b) => a - b).join("-");
}

/** The drawing's rings - the smallest set of smallest rings - each its atoms' ids in order round it, and its key. */
export function ringsOf(model: Model): { key: string; ids: number[] }[] {
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const edges = model.bonds.flatMap((b): [number, number][] => {
    const i = index.get(b.a);
    const j = index.get(b.b);
    return i != null && j != null && i !== j && !b.endpoints?.length ? [[i, j]] : [];
  });
  return smallestRings(model.atoms.length, edges).map((ring) => {
    const ids = ring.map((i) => model.atoms[i].id);
    return { key: ringKeyOf(ids), ids };
  });
}

/** Twice the area a ring's outline encloses (any sign). */
function area2(pts: readonly P[]): number {
  let s = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    s += p.x * q.y - q.x * p.y;
  });
  return Math.abs(s);
}

/** Whether `p` is inside the outline `pts`. */
function inside(pts: readonly P[], p: P): boolean {
  let within = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) within = !within;
  }
  return within;
}

/** The smallest ring of the drawing whose outline holds `p`, by its key; null, where none does. */
export function ringAt(model: Model, p: P): string | null {
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  let best: { key: string; size: number } | null = null;
  for (const r of ringsOf(model)) {
    const pts = r.ids.map((id) => at.get(id)!);
    if (!inside(pts, p)) continue;
    const size = area2(pts);
    if (!best || size < best.size) best = { key: r.key, size };
  }
  return best?.key ?? null;
}

/**
 * Whether the ring a key names is still in the drawing: its atoms there,
 * and a ring among them - not undone away, its closing bond not broken.
 * Worked out on those atoms alone, so it costs nothing on a large drawing:
 * the rule a reference to a ring is kept by (lib/chem/reference `ringStands`).
 */
export function ringThere(model: Model, key: string): boolean {
  return ringStands(key.split("-").map(Number), model);
}

/** The rings all of whose atoms are among `ids`, by key. */
export function ringsAmong(model: Model, ids: ReadonlySet<number>): string[] {
  return ringsOf(model)
    .filter((r) => r.ids.every((id) => ids.has(id)))
    .map((r) => r.key);
}

/**
 * What is kept of each ring whose atoms are all among `ids`, by key - its
 * fill, whether its circle is drawn: what a copy of them carries, and what
 * a workspace saves of rings still drawn.
 */
export function fillsAmong<T = RingFills[string]>(fills: Readonly<Record<string, T>> | undefined, ids: ReadonlySet<number>): Record<string, T> {
  return Object.fromEntries(Object.entries(fills ?? {}).filter(([key]) => key.split("-").every((id) => ids.has(Number(id)))));
}

/** Of `rings` - each said to have its circle or not - those that have one. */
export function circlesOn(rings: Readonly<Record<string, boolean>> | undefined): RingCircles {
  return Object.fromEntries(Object.entries(rings ?? {}).flatMap(([key, on]) => (on ? [[key, true as const]] : [])));
}

/**
 * The circles a drawing's aromatic rings can be given, one ring at a time, each with its ring's key (layout2d `ringCircles`; `opts` as
 * the canvas lays it out): not a ring bound to a metal through all its atoms, whose circle is its bonds' and always there.
 */
export function circlesToGive(atoms: LAtom[], bonds: LBond[], opts: LayoutOptions): (Circle & { key: string })[] {
  const { circles } = ringCircles(atoms, bonds, { ...opts, aromaticCircle: true });
  const always = circles.filter((c) => !c.key);
  return circles.filter((c): c is Circle & { key: string } => !!c.key && !always.some((b) => Math.hypot(b.c.x - c.c.x, b.c.y - c.c.y) < 1e-6));
}

/**
 * The aromatic rings a page draws with a circle, by key: each given one - or, on a page that gives every aromatic ring one
 * (`aromaticEnabled`, as a saved workspace can say), all of them, each named, so that a copy has its own wherever it goes.
 */
export function circlesOf(state: Pick<EditorState, "model"> & Partial<Pick<EditorState, "fullModel" | "aromaticEnabled" | "aromaticRings">>): RingCircles {
  const on = circlesOn(state.aromaticRings);
  if (!state.aromaticEnabled || Object.keys(on).length) return on;
  const { atoms, bonds } = state.fullModel ?? state.model;
  // (which rings, whatever the style)
  const all = circlesToGive(atoms.map((a) => layoutAtomOf(a)), layoutBonds(bonds, new Map(atoms.map((a, i) => [a.id, i]))), editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)));
  return Object.fromEntries(all.map((c) => [c.key, true as const]));
}

/** What is kept of rings by key, on their atoms' new ids (`idOf`): a ring not all of whose atoms have one, or two of them one, left out. */
export function ringsRenumbered<T>(rings: Readonly<Record<string, T>> | undefined, idOf: (id: number) => number | undefined): Record<string, T> {
  return Object.fromEntries(
    Object.entries(rings ?? {}).flatMap(([key, kept]) => {
      const ids = key.split("-").map((id) => idOf(Number(id)));
      return ids.every((id): id is number => id != null) && new Set(ids).size === ids.length ? [[ringKeyOf(ids), kept] as const] : [];
    }),
  );
}

/** Whether a ring's key reads, as a file gives it: three atoms or more, each one of `ids`. */
export const ringKeyReads = (key: string, ids: ReadonlySet<unknown>): boolean => /^\d+(-\d+){2,}$/.test(key) && key.split("-").every((id) => ids.has(Number(id)));

/**
 * Of what is kept of each ring (`fills`: its fill, whether its circle is drawn), that of the rings that are no more once the atoms
 * `atoms` and the bonds `bonds` are gone, by key: a ring goes with any one of its atoms or bonds.
 */
export function fillsBroken<T = RingFills[string]>(fills: Readonly<Record<string, T>> | undefined, atoms: ReadonlySet<number>, bonds: readonly { a: number; b: number }[]): Record<string, T> {
  return Object.fromEntries(
    Object.entries(fills ?? {}).filter(([key, kept]) => {
      const ring = new Set(key.split("-").map(Number));
      return kept && ([...ring].some((id) => atoms.has(id)) || bonds.some((b) => ring.has(b.a) && ring.has(b.b)));
    }),
  );
}
