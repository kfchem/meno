/**
 * What of a file is drawn as something near it (docs/PLUGINS.md, *A reader that gives a drawing*: an entry of `notCarried` whose `how` is
 * `nearly` and whose `on` names things of the drawing), kept on those things (store/types `NearlyRead`) and said by the one mark at the top
 * right of the structure, the words, the arrow, the shape, the relation or the handwriting (components/FigureNotes2D, NearlyNotes2D) while each thing named is as it was
 * read: one of them edited, the entry is said no more, and an undo has it said again. Moved, coloured or drawn in another style, a thing is
 * as it was read. Pure.
 */
import { structuresOf } from "../../../../lib/chem/magnified2d";
import type { Relation } from "../../../../lib/chem/relation";
import type { NearlyRead } from "../../../../lib/doc/nearly";
import type { NotCarried } from "../../../../lib/io/drawingGiven";
import type { Arrow, Atom, Bond, Caption, Drawn, Ink, Model, Shape } from "../store/types";
import { hash } from "../workflow/entries";
import { atomAs } from "./atomAs";
import { bondAs } from "./readMarks";

/** How many atoms and bonds of a structure an entry is kept on at most. */
const PARTS_MOST = 200;
/** How many entries a mark's tip names before the rest are counted. */
const NAMED = 5;

const atomNow = (a: Atom, round: readonly Bond[]): string => `${atomAs(a, round)}|${a.isotope ?? ""}|${a.radical ?? ""}`;
const bondNow = (b: Bond): string => `${bondAs(b)}|${b.query ?? ""}|${b.hydrogen ? "h" : ""}${b.coordination ? "c" : ""}${b.dative ? "d" : ""}`;
/** What words say, and how their letters are set but for colour: short, however long the words. */
export const captionNow = (c: Pick<Caption, "text" | "marks" | "grid">): string => {
  const marks = (c.marks ?? []).filter((m) => m.bold || m.italic || m.script).map((m) => [m.from, m.to, !!m.bold, !!m.italic, m.script ?? ""]);
  return `${c.text.length}|${hash(JSON.stringify([c.text, marks, !!c.grid]))}`;
};
export const arrowNow = (a: Arrow): string => [a.kind ?? "", a.heads ?? 1, a.full ? "full" : "", a.longer ?? "", a.dash ? "dash" : "", a.weight ?? "", a.corners?.length ?? 0, a.branches?.length ?? 0].join("|");
export const shapeNow = (s: Shape): string => [s.kind, s.dash ? "dash" : "", s.stroke === "none" ? "none" : "", s.fill ? "fill" : "", s.round ? "round" : "", s.radius ? "radius" : "", s.word ?? ""].join("|");

/** What handwriting is: its pen, and how much of it there is - none of it rubbed out, nor any more written in it. */
export const inkNow = (k: Pick<Ink, "pen" | "width" | "strokes">): string => [k.pen, k.width, k.strokes.length, k.strokes.reduce((n, s) => n + s.points.length / 3, 0)].join("|");
/** What a relation is, but for the ids of what it is on, which a copy has anew: one of its ends put on another thing has nothing said of it (utils/relations). Its bend and its side are where it lies. */
export const relationNow = (r: Relation): string => {
  const s = r.shape ?? {};
  const ends = r.ends.map((e) => ("atom" in e ? (e.h ? "h" : "atom") : "bond" in e ? "bond" : "gap"));
  return [r.kind, ...ends, s.half ? "half" : "", s.noPair ? "bare" : "", s.fromPair ? "pair" : "", (s.heads ?? [true, true]).map(Number).join(""), s.head ?? "", s.dash ? "dash" : ""].join("|");
};

/** One line of a mark's tip. */
const lineOf = (n: NearlyRead): string => `From ${n.from}: ${n.count ? `${n.count} ` : ""}${n.what}${n.as ? ` as ${n.as}` : ", drawn as the nearest there is"}.`;
const linesOf = (said: readonly NearlyRead[]): string[] => {
  const lines = [...new Set(said.map(lineOf))];
  return lines.length > NAMED ? [...lines.slice(0, NAMED), `And ${lines.length - NAMED} more.`] : lines;
};

/** What stands of an arrow, a shape or words: a line to each entry. */
export const nearlyOfThing = (nearly: readonly NearlyRead[] | undefined, now: () => string): string[] => {
  if (!nearly?.length) return [];
  const is = now();
  return linesOf(nearly.filter((n) => n.was === is));
};

const anyNearly = (model: Pick<Model, "atoms" | "bonds">): boolean => model.atoms.some((a) => a.nearly) || model.bonds.some((b) => b.nearly);

/** The entries still as they were read, by atom and by bond. */
function standing(model: Pick<Model, "atoms" | "bonds">): { atoms: Map<number, NearlyRead[]>; bonds: Map<number, NearlyRead[]> } {
  // (the bonds round each atom that has one only: what it is compared with)
  const round = new Map<number, Bond[]>();
  for (const a of model.atoms) if (a.nearly) round.set(a.id, []);
  const bonds = new Map<number, NearlyRead[]>();
  for (const b of model.bonds) {
    round.get(b.a)?.push(b);
    round.get(b.b)?.push(b);
    const said = b.nearly?.filter((n) => n.was === bondNow(b));
    if (said?.length) bonds.set(b.id, said);
  }
  const atoms = new Map<number, NearlyRead[]>();
  for (const a of model.atoms) {
    const now = a.nearly && atomNow(a, round.get(a.id)!);
    const said = a.nearly?.filter((n) => n.was === now);
    if (said?.length) atoms.set(a.id, said);
  }
  return { atoms, bonds };
}

/** Each structure of `model` with an entry still standing - every atom and bond of it the entry was kept on there, and as it was read -, and its lines. */
export function nearlyOfStructures(model: Pick<Model, "atoms" | "bonds">): { atoms: ReadonlySet<number>; lines: string[] }[] {
  if (!anyNearly(model)) return [];
  const { atoms, bonds } = standing(model);
  if (!atoms.size && !bonds.size) return [];
  const groups = structuresOf(model.atoms, model.bonds).map((g) => new Set(g.map((i) => model.atoms[i].id)));
  const groupOf = new Map<number, number>();
  groups.forEach((g, k) => g.forEach((id) => groupOf.set(id, k)));
  const found = groups.map(() => new Map<string, { n: NearlyRead; parts: number }>());
  const count = (id: number, said: readonly NearlyRead[] | undefined) => {
    for (const n of said ?? []) {
      const key = JSON.stringify([n.from, n.what, n.count, n.as, n.of]);
      const in1 = found[groupOf.get(id)!];
      const had = in1.get(key);
      if (had) had.parts++;
      else in1.set(key, { n, parts: 1 });
    }
  };
  for (const a of model.atoms) count(a.id, atoms.get(a.id));
  for (const b of model.bonds) count(b.a, bonds.get(b.id));
  return groups.flatMap((g, k) => {
    const lines = linesOf([...found[k].values()].flatMap(({ n, parts }) => (parts >= (n.of ?? 1) ? [n] : [])));
    return lines.length ? [{ atoms: g, lines }] : [];
  });
}

/** What `nearlyOfStructures` depends on, as a key: "" where nothing is kept; else which atoms and bonds have entries standing, and every bond's ends. */
export function nearlyKey(model: Pick<Model, "atoms" | "bonds">): string {
  if (!anyNearly(model)) return "";
  const { atoms, bonds } = standing(model);
  const said = (m: Map<number, NearlyRead[]>) => [...m].map(([id, l]) => `${id}:${l.length}`).join(",");
  return `${said(atoms)};${said(bonds)};${model.bonds.map((b) => `${b.a}:${b.b}`).join(",")}`;
}

/** `drawn`, read from the file `from`, with what of it was read nearly kept on the things it names: a name that fits nothing is let go. How many is said only where all of them are of one thing. */
export function nearlyPut(drawn: Drawn, items: readonly NotCarried[], from: string): Drawn {
  const named = items.filter((i) => i.how === "nearly" && i.on);
  if (!named.length) return drawn;
  const atomOf = new Map(drawn.atoms.map((a) => [a.id, a]));
  const bondOf = new Map(drawn.bonds.map((b) => [b.id, b]));
  const round = new Map<number, Bond[]>(drawn.atoms.map((a) => [a.id, []]));
  for (const b of drawn.bonds) for (const end of [b.a, b.b]) round.get(end)!.push(b);
  const groupOf = new Map<number, number>();
  structuresOf(drawn.atoms, drawn.bonds).forEach((g, k) => g.forEach((i) => groupOf.set(drawn.atoms[i].id, k)));
  const put = { atoms: new Map<number, NearlyRead[]>(), bonds: new Map<number, NearlyRead[]>(), captions: new Map<number, NearlyRead[]>(), arrows: new Map<number, NearlyRead[]>(), shapes: new Map<number, NearlyRead[]>(), inks: new Map<number, NearlyRead[]>(), relations: new Map<number, NearlyRead[]>() };
  const add = (to: keyof typeof put, id: number, n: NearlyRead) => void (put[to].has(id) ? put[to].get(id)!.push(n) : put[to].set(id, [n]));
  for (const { what, count, as, on } of named) {
    const parts = new Map<number, { atoms: Atom[]; bonds: Bond[] }>();
    const partsAt = (atom: number) => {
      const k = groupOf.get(atom)!;
      if (!parts.has(k)) parts.set(k, { atoms: [], bonds: [] });
      return parts.get(k)!;
    };
    for (const id of on!.atoms ?? []) if (atomOf.has(id)) partsAt(id).atoms.push(atomOf.get(id)!);
    for (const id of on!.bonds ?? []) if (bondOf.has(id)) partsAt(bondOf.get(id)!.a).bonds.push(bondOf.get(id)!);
    const there = <T extends { id: number }>(list: readonly T[] | undefined, ids: readonly number[] | undefined): T[] => (ids?.length ? (list ?? []).filter((x) => ids.includes(x.id)) : []);
    const [captions, arrows, shapes, inks, relations] = [there(drawn.captions, on!.captions), there(drawn.arrows, on!.arrows), there(drawn.shapes, on!.shapes), there(drawn.inks, on!.inks), there(drawn.relations, on!.relations)];
    const one = parts.size + captions.length + arrows.length + shapes.length + inks.length + relations.length === 1;
    const said = { from: from.slice(0, 260), what, ...(one ? { count } : {}), ...(as ? { as } : {}) };
    for (const p of parts.values()) {
      const atoms = p.atoms.slice(0, PARTS_MOST);
      const bonds = p.bonds.slice(0, PARTS_MOST - atoms.length);
      const of = atoms.length + bonds.length;
      for (const a of atoms) add("atoms", a.id, { ...said, of, was: atomNow(a, round.get(a.id)!) });
      for (const b of bonds) add("bonds", b.id, { ...said, of, was: bondNow(b) });
    }
    for (const c of captions) add("captions", c.id, { ...said, was: captionNow(c) });
    for (const a of arrows) add("arrows", a.id, { ...said, was: arrowNow(a) });
    for (const s of shapes) add("shapes", s.id, { ...said, was: shapeNow(s) });
    for (const k of inks) add("inks", k.id, { ...said, was: inkNow(k) });
    for (const r of relations) add("relations", r.id, { ...said, was: relationNow(r) });
  }
  const withIts = <T extends { id: number }>(list: readonly T[], its: ReadonlyMap<number, NearlyRead[]>): T[] => list.map((x) => (its.has(x.id) ? { ...x, nearly: its.get(x.id)! } : x));
  return {
    ...drawn,
    atoms: withIts(drawn.atoms, put.atoms),
    bonds: withIts(drawn.bonds, put.bonds),
    ...(drawn.captions ? { captions: withIts(drawn.captions, put.captions) } : {}),
    ...(drawn.arrows ? { arrows: withIts(drawn.arrows, put.arrows) } : {}),
    ...(drawn.shapes ? { shapes: withIts(drawn.shapes, put.shapes) } : {}),
    ...(drawn.inks ? { inks: withIts(drawn.inks, put.inks) } : {}),
    ...(drawn.relations ? { relations: withIts(drawn.relations, put.relations) } : {}),
  };
}

/** What a mark is of: a structure, by its atoms, or words, an arrow, a shape, a relation (`push`) or handwriting by its id. */
export type NearlyAt = { atoms: ReadonlySet<number> } | { kind: "caption" | "arrow" | "shape" | "push" | "ink"; id: number };

/** Whether anything read nearly is still said of it. */
export function nearlySaid(page: { model: Model; captions: readonly Caption[]; arrows: readonly Arrow[]; shapes: readonly Shape[]; inks: readonly Ink[]; relations: readonly Relation[] }, at: NearlyAt): boolean {
  if ("atoms" in at) return nearlyOfStructures(page.model).some((n) => [...n.atoms].some((id) => at.atoms.has(id)));
  const of = <T extends { id: number; nearly?: NearlyRead[] }>(list: readonly T[], now: (x: T) => string) => {
    const x = list.find((y) => y.id === at.id);
    return !!x && nearlyOfThing(x.nearly, () => now(x)).length > 0;
  };
  switch (at.kind) {
    case "caption":
      return of(page.captions, captionNow);
    case "arrow":
      return of(page.arrows, arrowNow);
    case "shape":
      return of(page.shapes, shapeNow);
    case "ink":
      return of(page.inks, inkNow);
    case "push":
      return of(page.relations, relationNow);
  }
}
