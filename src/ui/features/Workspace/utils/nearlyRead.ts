/**
 * What of a file is drawn as something near it (docs/PLUGINS.md, *A reader that gives a drawing*: an entry of `notCarried` whose `how` is
 * `nearly` and whose `on` names things of the drawing), kept on those things (store/types `NearlyRead`) and said by the one mark at the top
 * right of the structure, the words, the arrow or the shape (components/FigureNotes2D, NearlyNotes2D) while each thing named is as it was
 * read: one of them edited, the entry is said no more, and an undo has it said again. Moved, coloured or drawn in another style, a thing is
 * as it was read. Pure.
 */
import { structuresOf } from "../../../../lib/chem/magnified2d";
import type { NotCarried } from "../../../../lib/io/drawingGiven";
import type { Arrow, Atom, Bond, Caption, Drawn, Model, NearlyRead, Shape } from "../store/types";
import { hash } from "../workflow/entries";
import { atomAs } from "./atomAs";
import { bondAs } from "./readMarks";

/** How many atoms and bonds of a structure an entry is kept on at most, and how many entries a thing keeps. */
const PARTS_MOST = 200;
const ENTRIES_MOST = 200;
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

const isText = (v: unknown, most: number): v is string => typeof v === "string" && v.length > 0 && v.length <= most;
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;

/** What a copy or a workspace's file says of it on a thing, as far as it reads. */
export function nearlyKept(v: unknown): { nearly?: NearlyRead[] } {
  if (!Array.isArray(v)) return {};
  const nearly = v.slice(0, ENTRIES_MOST).flatMap((x): NearlyRead[] => {
    const n = x as Partial<Record<keyof NearlyRead, unknown>> | null;
    if (!n || !isText(n.from, 260) || !isText(n.what, 240) || typeof n.was !== "string" || n.was.length > 4000) return [];
    return [{ from: n.from, what: n.what, ...(isCount(n.count) ? { count: n.count } : {}), ...(isText(n.as, 240) ? { as: n.as } : {}), ...(isCount(n.of) ? { of: n.of } : {}), was: n.was }];
  });
  return nearly.length ? { nearly } : {};
}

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
  const put = { atoms: new Map<number, NearlyRead[]>(), bonds: new Map<number, NearlyRead[]>(), captions: new Map<number, NearlyRead[]>(), arrows: new Map<number, NearlyRead[]>(), shapes: new Map<number, NearlyRead[]>() };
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
    const [captions, arrows, shapes] = [there(drawn.captions, on!.captions), there(drawn.arrows, on!.arrows), there(drawn.shapes, on!.shapes)];
    const one = parts.size + captions.length + arrows.length + shapes.length === 1;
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
  }
  const withIts = <T extends { id: number }>(list: readonly T[], its: ReadonlyMap<number, NearlyRead[]>): T[] => list.map((x) => (its.has(x.id) ? { ...x, nearly: its.get(x.id)! } : x));
  return {
    ...drawn,
    atoms: withIts(drawn.atoms, put.atoms),
    bonds: withIts(drawn.bonds, put.bonds),
    ...(drawn.captions ? { captions: withIts(drawn.captions, put.captions) } : {}),
    ...(drawn.arrows ? { arrows: withIts(drawn.arrows, put.arrows) } : {}),
    ...(drawn.shapes ? { shapes: withIts(drawn.shapes, put.shapes) } : {}),
  };
}

/** What a mark is of: a structure, by its atoms, or words, an arrow or a shape by its id. */
export type NearlyAt = { atoms: ReadonlySet<number> } | { kind: "caption" | "arrow" | "shape"; id: number };

/** Whether anything read nearly is still said of it. */
export function nearlySaid(page: { model: Model; captions: readonly Caption[]; arrows: readonly Arrow[]; shapes: readonly Shape[] }, at: NearlyAt): boolean {
  if ("atoms" in at) return nearlyOfStructures(page.model).some((n) => [...n.atoms].some((id) => at.atoms.has(id)));
  const of = <T extends { id: number; nearly?: NearlyRead[] }>(list: readonly T[], now: (x: T) => string) => {
    const x = list.find((y) => y.id === at.id);
    return !!x && nearlyOfThing(x.nearly, () => now(x)).length > 0;
  };
  return at.kind === "caption" ? of(page.captions, captionNow) : at.kind === "arrow" ? of(page.arrows, arrowNow) : of(page.shapes, shapeNow);
}

/** `x` with nothing said of it. */
export function nearlyOff<T extends { nearly?: NearlyRead[] }>(x: T): T {
  if (!x.nearly) return x;
  const { nearly: _said, ...rest } = x;
  return rest as T;
}
