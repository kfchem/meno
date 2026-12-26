import { structuresOf } from "../../../../lib/chem/magnified2d";
import { refAtoms } from "../../../../lib/chem/reference";
import { isFree, type Relation } from "../../../../lib/chem/relation";
import { levelOf, onLevel, type Levelled } from "../../../../lib/doc/level";
import type { WorkspaceDocument } from "../document";
import { wholesOf } from "./superposition3d";
import type { Atom, Model, Thing, ThingKind } from "../store/types";

/**
 * Which of the page's things is over which (docs/EDITOR-2D.md, *Front and
 * back*). Each lies on a level - a whole number, `level`, none being 0 -
 * and on a level by its kind, from the back as in `KINDS_FROM_BACK`, and
 * within its kind as the document lists them. A page nothing was brought
 * to the front or sent to the back on has every thing on level 0. Pure.
 *
 * A structure's level is on its atoms, one for all of them; what is drawn
 * on a structure - its charges, highlights, a repeat unit's brackets and their
 * count, electron-pushing arrows - lies
 * on the structure's, unless it has one of its own: an orbital on an atom
 * or a bond too, under its structure there. One free on the page is a thing
 * by itself.
 */
export const KINDS_FROM_BACK = ["pdf", "text", "picture", "shape", "orbital", "marker", "structure", "relation", "cycle", "arrow", "plus", "caption", "pen", "molecule"] as const;
export type OrderedKind = (typeof KINDS_FROM_BACK)[number];

const RANK = Object.fromEntries(KINDS_FROM_BACK.map((k, i) => [k, i])) as Record<OrderedKind, number>;

/** A thing as it is ordered: its kind, its id (a structure's, its first atom's), its place in its list, and its level. */
export type OrderedThing = { kind: OrderedKind; id: number; index: number; level: number };

/** The things chosen, by kind: a structure by any of its atoms. */
export type ChosenThings = Partial<Record<"atoms" | "relations" | "shapes" | "captions" | "arrows" | "pluses" | "cycles" | "inks" | "pictures" | "pdfs" | "texts" | "molecules3d", Iterable<number>>>;

type Page = Pick<WorkspaceDocument, "model" | "relations" | "shapes" | "captions" | "arrows" | "pluses" | "cycles" | "inks" | "pictures" | "pdfs" | "texts" | "molecules3d">;
export type HeldThing = { id: number; level?: number; pen?: string };

/** The kind a relation is ordered as: an orbital lies under the drawing, an arrow over it. */
export const kindOfRelation = (r: Pick<Relation, "kind">): OrderedKind => (r.kind === "orbital" ? "orbital" : "relation");
/** A relation's name among the page's things (`nameOf`). */
const relationName = (r: Relation) => nameOf({ kind: kindOfRelation(r), id: r.id });

/** The highest level of some. */
const highest = (levels: readonly number[]): number => levels.reduce((a, b) => Math.max(a, b), -Infinity);

/** The page's lists of things that each have a level, and the kind of each thing in them - a structure's and a relation's apart. */
export const PAGE_LISTS: readonly (readonly [list: keyof Page & keyof ChosenThings, kindOf: (x: { pen?: string }) => OrderedKind])[] = [
  ["pdfs", () => "pdf"],
  ["texts", () => "text"],
  ["pictures", () => "picture"],
  ["shapes", () => "shape"],
  ["inks", (k) => (k.pen === "marker" ? "marker" : "pen")],
  ["cycles", () => "cycle"],
  ["arrows", () => "arrow"],
  ["pluses", () => "plus"],
  ["captions", () => "caption"],
  ["molecules3d", () => "molecule"],
];

/** A page's list `list`, as things that each have a level: empty where it has none. */
export const listed = (doc: Page, list: (typeof PAGE_LISTS)[number][0]): readonly HeldThing[] => (doc[list] ?? []) as readonly HeldThing[];

/** Whether anything in each of the page's lists has a level, by the list: asked at every frame, and a list is made anew where anything in it changes. */
const LEVELLED = new WeakMap<object, boolean>();
const hasLevel = (xs: readonly { level?: number }[] | undefined): boolean => {
  if (!xs?.length) return false;
  let has = LEVELLED.get(xs);
  if (has === undefined) LEVELLED.set(xs, (has = xs.some((x) => x.level !== undefined)));
  return has;
};

/** Things that may each have a level, as a page - or what is copied of one - lists them. */
type LevelledLists = { model: { atoms: readonly Levelled[] } } & Partial<Record<"relations" | (typeof PAGE_LISTS)[number][0], readonly Levelled[]>>;

/** Whether anything on the page lies on a level but 0: none does until something is brought to the front or sent to the back. */
export function anyLevel(doc: LevelledLists): boolean {
  return hasLevel(doc.model.atoms) || hasLevel(doc.relations) || PAGE_LISTS.some(([list]) => hasLevel(doc[list]));
}

/**
 * The drawing's structures as they lie on the page, each by its atoms' places:
 * several that one group's brackets stand round (`Atom.sgroups`), or one note
 * of a file's is on, lie as one - its brackets are drawn once, round them all.
 */
export function structuresHeld(atoms: readonly Pick<Atom, "id" | "sgroups">[], bonds: Model["bonds"]): number[][] {
  const all = structuresOf(atoms, bonds);
  if (all.length < 2 || !atoms.some((a) => a.sgroups?.length)) return all;
  const up = all.map((_, k) => k);
  const top = (k: number): number => (up[k] === k ? k : top(up[k]));
  // (the first structure each group is met on)
  const first = new Map<number, number>();
  all.forEach((s, k) => {
    for (const i of s)
      for (const g of atoms[i].sgroups ?? []) {
        const [p, q] = [top(first.get(g.id) ?? k), top(k)];
        up[Math.max(p, q)] = Math.min(p, q);
        if (!first.has(g.id)) first.set(g.id, k);
      }
  });
  const out = new Map<number, number[]>();
  all.forEach((s, k) => out.set(top(k), [...(out.get(top(k)) ?? []), ...s]));
  return [...out.values()].map((s) => s.sort((a, b) => a - b));
}

const NO_LEVELS: ReadonlyMap<number, number> = new Map();
const ATOM_LEVELS = new WeakMap<object, { bonds: object; levels: ReadonlyMap<number, number> }>();

/** The level of each atom's structure, by the atom's id: the highest any of its atoms has - none of those on 0. */
export function atomLevels(model: Page["model"]): ReadonlyMap<number, number> {
  const { atoms, bonds } = model;
  if (!hasLevel(atoms)) return NO_LEVELS;
  const known = ATOM_LEVELS.get(atoms);
  if (known?.bonds === bonds) return known.levels;
  const levels = new Map<number, number>();
  for (const s of structuresHeld(atoms, bonds)) {
    const level = highest(s.map((i) => levelOf(atoms[i])));
    if (level) for (const i of s) levels.set(atoms[i].id, level);
  }
  ATOM_LEVELS.set(atoms, { bonds, levels });
  return levels;
}

/** The page's things that have a level of their own, from no place in particular: a structure once, a relation only where it has one, or is an orbital free on the page. */
export function thingsOrdered(doc: Page): OrderedThing[] {
  const out: OrderedThing[] = [];
  for (const [list, kindOf] of PAGE_LISTS) listed(doc, list).forEach((x, index) => out.push({ kind: kindOf(x), id: x.id, index, level: levelOf(x) }));
  const { atoms, bonds } = doc.model;
  for (const s of structuresHeld(atoms, bonds)) out.push({ kind: "structure", id: atoms[s[0]].id, index: s[0], level: highest(s.map((i) => levelOf(atoms[i]))) });
  (doc.relations ?? []).forEach((r, index) => {
    if (isFree(r) || r.level !== undefined) out.push({ kind: kindOfRelation(r), id: r.id, index, level: levelOf(r) });
  });
  return out;
}

/** Whether `a` is drawn before `b`, under it where they overlap: by level, kind, and place in the list. */
export function underneath(a: OrderedThing, b: OrderedThing): number {
  return a.level - b.level || RANK[a.kind] - RANK[b.kind] || a.index - b.index;
}

/** A thing's name among the page's: its kind and id. */
export const nameOf = (t: { kind: OrderedKind; id: number }) => `${t.kind}:${t.id}`;

/**
 * Levels closed up: each thing's, by its name, as few as show the things
 * in the order they are in. Two neighbouring levels are one where, on one,
 * their kinds and places alone give the same order - shapes, whose list is
 * put in order with them (`placed`), wherever they stand in it. A structure
 * counts with what is drawn on it (`spans`): it goes over another whole. The
 * level most of the page is on, that of the things that had none, is 0.
 */
function closedUp(things: readonly OrderedThing[], spans: Spans): Map<string, number> {
  const groups: OrderedThing[][] = [];
  for (const t of [...things].sort(underneath)) {
    const last = groups[groups.length - 1];
    const top = last?.[last.length - 1];
    if (top && top.level === t.level) last.push(t);
    else groups.push([t]);
  }
  const merged: OrderedThing[][] = [];
  for (const g of groups) {
    const last = merged[merged.length - 1];
    if (last && followsOn(last, g, spans)) last.push(...g);
    else merged.push([...g]);
  }
  const zero = Math.max(0, merged.findIndex((g) => g.some((t) => t.level === 0)));
  const out = new Map<string, number>();
  merged.forEach((g, i) => g.forEach((t) => out.set(nameOf(t), i - zero)));
  return out;
}

/** From which kind to which each structure reaches with what is drawn on it, by its name: those with nothing under or over their ink left out. */
type Spans = ReadonlyMap<string, { foot: number; top: number }>;

/** The page's `Spans`: a highlight, a ring's fill or an orbital lies under a structure's ink, an arrow over it - one on a level of its own is a thing by itself. */
function spansOf(doc: Page & Pick<WorkspaceDocument, "ringFills">, things: readonly OrderedThing[]): Spans {
  const { atoms, bonds } = doc.model;
  const apart = new Set(things.map(nameOf));
  const [under, over] = [new Set<number>(), new Set<number>()];
  for (const a of atoms) if (a.highlight) under.add(a.id);
  for (const b of bonds) if (b.highlight) under.add(b.a);
  for (const key of Object.keys(doc.ringFills ?? {})) under.add(Number(key.split("-")[0]));
  for (const r of doc.relations ?? []) {
    if (apart.has(relationName(r))) continue;
    for (const end of r.ends) for (const id of refAtoms(end, { atoms, bonds, structures: [] }) ?? []) (r.kind === "orbital" ? under : over).add(id);
  }
  const out = new Map<string, { foot: number; top: number }>();
  if (!under.size && !over.size) return out;
  for (const s of structuresHeld(atoms, bonds)) {
    const [foot, top] = [s.some((i) => under.has(atoms[i].id)) ? RANK.orbital : RANK.structure, s.some((i) => over.has(atoms[i].id)) ? RANK.relation : RANK.structure];
    if (foot !== top) out.set(nameOf({ kind: "structure", id: atoms[s[0]].id }), { foot, top });
  }
  return out;
}

/** Whether all of `over` lies over all of `under` by kind and place alone. Both from the back. */
function followsOn(under: readonly OrderedThing[], over: readonly OrderedThing[], spans: Spans): boolean {
  const topOf = (t: OrderedThing) => spans.get(nameOf(t))?.top ?? RANK[t.kind];
  const footOf = (t: OrderedThing) => spans.get(nameOf(t))?.foot ?? RANK[t.kind];
  const top = highest(under.map(topOf));
  const foot = Math.min(...over.map(footOf));
  if (top !== foot) return top < foot;
  // (what is drawn on a structure, and a thing of that kind: no list says which is over which)
  if (under.some((t) => topOf(t) === top && RANK[t.kind] !== top) || over.some((t) => footOf(t) === foot && RANK[t.kind] !== foot)) return false;
  if (KINDS_FROM_BACK[top] === "shape") return true;
  const last = highest(under.filter((t) => RANK[t.kind] === top).map((t) => t.index));
  return over.every((t) => RANK[t.kind] !== foot || t.index > last);
}

/** `doc` with each thing on the level `levels` gives its name, and its shapes listed in their order: the same document where nothing changes. */
function placed<D extends Page>(doc: D, levels: ReadonlyMap<string, number>): D {
  let out = doc;
  const each = <T extends { id: number; level?: number }>(xs: readonly T[], to: (x: T) => number | undefined): readonly T[] => {
    const next = xs.map((x) => {
      const l = to(x);
      return l === undefined ? x : onLevel(x, l);
    });
    return next.every((x, i) => x === xs[i]) ? xs : next;
  };
  for (const [list, kindOf] of PAGE_LISTS) {
    const xs = listed(doc, list);
    const next = each(xs, (x) => levels.get(nameOf({ kind: kindOf(x), id: x.id })));
    if (next !== xs) out = { ...out, [list]: next };
  }
  const { atoms, bonds } = doc.model;
  const of = new Map<number, number>();
  for (const s of structuresHeld(atoms, bonds)) {
    const l = levels.get(nameOf({ kind: "structure", id: atoms[s[0]].id }));
    if (l !== undefined) for (const i of s) of.set(atoms[i].id, l);
  }
  const drawn = each(atoms, (a) => of.get(a.id));
  if (drawn !== atoms) out = { ...out, model: { ...doc.model, atoms: drawn as typeof atoms } };
  if (doc.relations?.some((r) => r.level !== undefined || levels.has(relationName(r)))) {
    // (its level said, 0 as well: none is its structure's)
    const relations = doc.relations.map((r) => {
      const l = levels.get(relationName(r));
      if (l !== undefined && isFree(r)) return onLevel(r, l);
      return l === undefined || r.level === l ? r : { ...r, level: l };
    });
    if (relations.some((r, i) => r !== doc.relations![i])) out = { ...out, relations };
  }
  return out;
}

/** The names of the things chosen: a structure by any atom of it, superposed molecules in 3D all by any one of them. */
export function chosenNames(doc: Page, chosen: ChosenThings): Set<string> {
  const out = new Set<string>();
  for (const [list, kindOf] of PAGE_LISTS) {
    const take = new Set(list === "molecules3d" ? wholesOf(doc.molecules3d ?? [], chosen[list] ?? []) : chosen[list]);
    if (take.size) for (const x of listed(doc, list)) if (take.has(x.id)) out.add(nameOf({ kind: kindOf(x), id: x.id }));
  }
  const atoms = new Set(chosen.atoms ?? []);
  if (atoms.size)
    for (const s of structuresHeld(doc.model.atoms, doc.model.bonds)) if (s.some((i) => atoms.has(doc.model.atoms[i].id))) out.add(nameOf({ kind: "structure", id: doc.model.atoms[s[0]].id }));
  const relations = new Set(chosen.relations ?? []);
  for (const r of doc.relations ?? []) if (relations.has(r.id)) out.add(relationName(r));
  return out;
}

/**
 * `doc` with the things chosen over all the others (`front`), or under
 * them, in the order they were among themselves; the same document where
 * they are there already. What is drawn on a structure goes with it where
 * it has no level of its own.
 */
export function orderedThings<D extends Page>(doc: D, chosen: ChosenThings, front: boolean): D {
  const names = chosenNames(doc, chosen);
  if (!names.size) return doc;
  const things = thingsOrdered(doc);
  // (a relation chosen with none of its own: on its structure's, from where it goes)
  const levels = atomLevels(doc.model);
  (doc.relations ?? []).forEach((r, index) => {
    if (r.level === undefined && !isFree(r) && names.has(relationName(r))) things.push({ kind: kindOfRelation(r), id: r.id, index, level: relationLevel(r, levels, doc.model) });
  });
  const taken = things.filter((t) => names.has(nameOf(t))).sort(underneath);
  const rest = things.filter((t) => !names.has(nameOf(t)));
  if (!rest.length || !taken.length) return doc;
  // (each on a level of its own, over or under every other: closed up after)
  const from = front ? highest(rest.map((t) => t.level)) + 1 : Math.min(...rest.map((t) => t.level)) - taken.length;
  // (the shapes from the back, as their list is put)
  return settledLevels(doc, [...rest, ...taken.map((t, i) => ({ ...t, level: from + i }))]);
}

/** `doc` with its things ordered as `things` says, on as few levels as show it: its shapes' list put in that order. */
function settledLevels<D extends Page>(doc: D, things: readonly OrderedThing[]): D {
  const out = placed(doc, closedUp(things, spansOf(doc, things)));
  const shapes = out.shapes;
  if (!shapes || shapes.length < 2) return out;
  const place = new Map([...things].sort(underneath).filter((t) => t.kind === "shape").map((t, i) => [t.id, i]));
  const next = [...shapes].sort((a, b) => place.get(a.id)! - place.get(b.id)!);
  return next.every((x, i) => x === shapes[i]) ? out : { ...out, shapes: next };
}

/** Whether things on both pages lie over one another otherwise on `now` than on `was`: one on another level, or its shapes listed in another order. Asked at every change of the page: only lists that changed are read. */
export function reordered(was: Page, now: Page): boolean {
  if (was.shapes !== now.shapes && was.shapes?.length && now.shapes?.length) {
    const then = new Map(was.shapes.map((s, i) => [s.id, i]));
    const places = now.shapes.flatMap((s) => then.get(s.id) ?? []);
    if (places.some((p, i) => i > 0 && p < places[i - 1])) return true;
  }
  const moved = (a: readonly { id: number; level?: number }[] | undefined, b: readonly { id: number; level?: number }[] | undefined): boolean => {
    if (a === b || !a?.length || !b?.length || (!hasLevel(a) && !hasLevel(b))) return false;
    const levels = new Map(a.map((x) => [x.id, x.level]));
    return b.some((x) => levels.has(x.id) && levels.get(x.id) !== x.level);
  };
  if (PAGE_LISTS.some(([list]) => moved(listed(was, list), listed(now, list))) || moved(was.relations, now.relations)) return true;
  if (was.model === now.model || (was.model.atoms === now.model.atoms && was.model.bonds === now.model.bonds)) return false;
  const [a, b] = [atomLevels(was.model), atomLevels(now.model)];
  if (!a.size && !b.size) return false;
  const there = new Set(was.model.atoms.map((x) => x.id));
  return now.model.atoms.some((x) => there.has(x.id) && a.get(x.id) !== b.get(x.id));
}

/** The level a relation is drawn on: its own, else the highest of the structures its ends are on. */
export function relationLevel(r: Pick<Relation, "level" | "ends">, levels: ReadonlyMap<number, number>, model: Pick<Model, "atoms" | "bonds">): number {
  if (r.level !== undefined) return levelOf(r);
  if (!levels.size) return 0;
  // (no structures asked for: only a ring's or a structure's reference reads them, and no relation's end is one)
  const page = { atoms: model.atoms, bonds: model.bonds, structures: [] };
  const on = r.ends.flatMap((end) => refAtoms(end, page) ?? []);
  return on.length ? highest(on.map((id) => levels.get(id) ?? 0)) : 0;
}

/** The level an R, S, E or Z is drawn on: its structure's. `key`: its name (chem/marks `stereoPlaces`) - "centre-" and its atom's id, or "bond-" and its bond's. */
export function markLevel(key: string, levels: ReadonlyMap<number, number>, model: Pick<Model, "bonds">): number {
  if (!levels.size) return 0;
  const id = Number(key.slice(key.indexOf("-") + 1));
  return levels.get(key.startsWith("bond-") ? (model.bonds.find((b) => b.id === id)?.a ?? -1) : id) ?? 0;
}

/** The list each kind of thing a slide's step names is in. */
const LIST_OF_THING: Readonly<Record<Exclude<ThingKind, "relation">, (typeof PAGE_LISTS)[number][0]>> = {
  molecule: "molecules3d", picture: "pictures", pdf: "pdfs", text: "texts", arrow: "arrows", plus: "pluses", caption: "captions", shape: "shapes", ink: "inks", cycle: "cycles",
};

/** The level a thing a slide's step names lies on: what is drawn on its way into another lies there (presenting/TalkMorphs). */
export function levelOfThing(doc: Page, t: Thing): number {
  if ("structure" in t) return atomLevels(doc.model).get(t.structure) ?? 0;
  if (t.thing === "relation") {
    const r = doc.relations?.find((x) => x.id === t.id);
    return r ? relationLevel(r, atomLevels(doc.model), doc.model) : 0;
  }
  return levelOf(listed(doc, LIST_OF_THING[t.thing]).find((x) => x.id === t.id));
}
