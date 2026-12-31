/**
 * A drawing of many structures on its way from one shape to another - a
 * Clean up of the page, its undo - without being laid out again at each
 * frame: both ends are laid out, the one it leaves as it is drawn already
 * and the one it goes to once, and each line, wedge, cap and label goes
 * from its place in the one to its place in the other with the atoms it is
 * drawn by (`glideAt`: turned, turned over and settled with its structure).
 *
 * What answers to what is found by whose it is (lib/chem/layout2d `Whose`:
 * the same bond's, or the same atom's) and by where it would come to stand,
 * carried by its atoms: within `LEAP` of there it is the same one. The lines
 * of a bond that has as many at both ends go beside one another, in their
 * order; one that comes, the bond's order raised, parts from the nearest of
 * its bond, and one that goes closes onto it - or slides over to the next
 * bond, where that has a line to come (`slid`). A bond drawn as another kind
 * goes over by its shape (./bondShapes). What else has none to answer to, a
 * cap, a ring's circle, grows from its own middle, or draws in to it: ink is
 * ink all the way. Only a fill or a light under the drawing fades (`under`). A
 * colour goes over in its own time. At the start it is the drawing it leaves,
 * to the digit, and at the end the one it goes to.
 *
 * So also where no atom moves: a structure of the same atoms laid out again
 * and drawn otherwise. Where a label is another, though, its letters are the
 * new ones from the first frame, and with them, at once, how far its bonds
 * are cut back for it: no line runs through letters.
 */
import { bondKind, NOBODY, type Atom as LAtom, type Bond as LBond, type BondReach, type Circle, type Layout, type LayoutPart, type LineSeg, type Poly, type TextItem, type Under, type Vec2 } from "../../../../lib/chem/layout2d";
import type { LaidOut } from "../../../../lib/chem/layoutStructures";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { colourMix } from "../../../theme/colors";
import { extentOf, lineOf, pieceOf, shapeWay, sideBySide, strandsOf, type As, type Figure, type Piece } from "./bondShapes";
import { partsOf, type GlidePlan } from "./glide";
import { atOnce, type Steps } from "./inTurns";

/** A drawing laid out, and what it was laid out from. */
export type LaidDrawing = { atoms: readonly LAtom[]; bonds: readonly LBond[]; layout: LaidOut };

/** So many atoms and more on their way go so; fewer are laid out at each frame, each label and second line on the side it would have there. */
export const WAY_LEAST = 150;

/** As far as what is drawn may stand from where its atoms carry it and still be the same, seen at the other end. */
export const LEAP = 0.25 * NOMINAL_BOND_LENGTH;

/** What reaches along this share of its bond is one of the bond's own lines, or the shape it is drawn as: a dash, a hash and a piece of a wave are all shorter. */
const WHOLE = 0.3;

const KINDS = ["lines", "polys", "fills", "circles", "under"] as const;
type Kind = (typeof KINDS)[number];
type Mark = LineSeg | Poly | Circle | Under;

/** How an atom goes: with which structure (0, none: it stays), about its middle, and what the turn leaves it to move. */
type Goes = { part: number; x: number; y: number; rx: number; ry: number };
/** One of the things drawn: as it is at the end - or was, going - its points, by where they begin in the way's lists, and how strong it is, from and to. */
type Drawn = { mark: Mark; was?: Mark; at: number; n: number; from: number; to: number; /** Whose it is, where the end's own drawing does not say. */ of?: Of; /** From when to when it is there, and on its way: never at the very start, where the drawing is the one left. */ when?: readonly [number, number]; /** Of the start alone, as it was, or cut back for another label. */ first?: "whole" | "cut" };
type Label = { text: TextItem; was?: TextItem; atom: Goes; x0: number; y0: number; dx: number; dy: number; dx1: number; dy1: number };
/** The colours of what is given none of its own: the bonds', and the labels'. */
export type Inks = { line: string; label: string };

export type LayoutWay = {
  end: LaidOut;
  plan: GlidePlan;
  marks: Record<Kind, (Drawn | Mark)[]>;
  /** Of each point: its structure, where it stands about its middle, what it has left to move, and where it was. */
  part: Int32Array;
  about: Float64Array;
  rest: Float64Array;
  start: Float64Array;
  /** Of each point: how far its shape takes it, among its structure. */
  bend: Float64Array;
  labels: (Label | TextItem)[];
  parts: LayoutPart[];
  reach: { k: number; was: BondReach }[];
  levels: { level: number; end: Layout; parts: number[] }[] | null;
  /** The line widths at the start as the end's zoom has them. */
  wider: number;
  inks: Inks;
  /** Whether anything of it is on its way at all. */
  goes: boolean;
};

const isDrawn = (x: Drawn | Mark): x is Drawn => "mark" in x;
const isLabel = (x: Label | TextItem): x is Label => "atom" in x && typeof x.atom === "object";

/** The points of a thing drawn. */
function pointsOf(kind: Kind, m: Mark): readonly Vec2[] {
  if (kind === "lines") return [{ x: (m as LineSeg).x1, y: (m as LineSeg).y1 }, { x: (m as LineSeg).x2, y: (m as LineSeg).y2 }];
  if (kind === "fills" || kind === "circles") return [(m as Circle).c];
  return (m as Poly).points;
}

/** The name of a bond, or of an atom, by ids. */
const named = (a: number, b: number) => Math.min(a, b) * 0x4000000 + Math.max(a, b);

/** Of a drawing, whose each thing drawn is: its name, and the atoms it goes with - told (`each`) a structure a step. */
type Of = { name: number | string; a: number; b: number; as?: As };
/** Whose what is on its way out is: said nowhere in its drawing (`LayoutPart.whose` is the end's), and asked for where the drawing changes again meanwhile. */
const going = new WeakMap<Mark, Of>();

/** Of each structure of a drawing, by its place among the parts: which of its bonds, and after them of its atoms, are drawn to the digit as in the other drawing. */
type Alike = ReadonlyMap<number, Uint8Array>;

function* whoseIn(d: LaidDrawing, kind: Kind, moves: (part: LayoutPart, at: number) => boolean, alike: Alike, each: (m: Mark, of: Of, part: number, i: number) => void): Steps<void> {
  let from = 0;
  const list = (d.layout[kind] ?? []) as readonly Mark[];
  for (const [at, p] of (d.layout.parts ?? []).entries()) {
    const its = p.its ?? { atoms: [p.atom], bonds: [] };
    const told = kind === "lines" || kind === "polys" || kind === "fills" ? p.whose?.[kind] : undefined;
    if (moves(p, at)) {
      const same = told && alike.get(at);
      for (let i = from; i < p[kind]; i++) {
        if (same && (told[i - from] ?? NOBODY) !== NOBODY && same[told[i - from] < 0 ? its.bonds.length - 1 - told[i - from] : told[i - from]]) continue;
        const m = list[i];
        const who = told?.[i - from] ?? NOBODY;
        let of = going.get(m)!;
        if (of) {
          each(m, of, at, i);
          continue;
        }
        if (who < 0) {
          const id = d.atoms[its.atoms[-1 - who]].id;
          of = { name: named(id, id), a: id, b: id };
        } else if (who !== NOBODY && its.bonds[who] !== undefined) {
          const b = d.bonds[its.bonds[who]];
          const [a1, a2] = [d.atoms[b.a1].id, d.atoms[b.a2].id];
          of = { name: named(a1, a2), a: a1, b: a2 };
        } else {
          // (told of none: the atom's it is nearest to)
          const q = pointsOf(kind, m)[0];
          let near = Infinity;
          let id = d.atoms[p.atom].id;
          for (const k of its.atoms) {
            const r = (d.atoms[k].x - q.x) ** 2 + (d.atoms[k].y - q.y) ** 2;
            if (r < near) [near, id] = [r, d.atoms[k].id];
          }
          of = { name: (kind === "circles" && (m as Circle).key) || named(id, id), a: id, b: id };
        }
        each(m, of, at, i);
      }
      yield;
    }
    from = p[kind];
  }
}

/** Whether two things drawn are the same to the digit. */
function sameMark(kind: "lines" | "polys" | "fills", a: Mark, b: Mark): boolean {
  if (a === b) return true;
  if (a.color !== b.color) return false;
  if (kind === "lines") {
    const [m, n] = [a as LineSeg, b as LineSeg];
    return m.x1 === n.x1 && m.y1 === n.y1 && m.x2 === n.x2 && m.y2 === n.y2 && m.widthPx === n.widthPx;
  }
  if (kind === "fills") return (a as Circle).c.x === (b as Circle).c.x && (a as Circle).c.y === (b as Circle).c.y && (a as Circle).r === (b as Circle).r;
  const [p, q] = [(a as Poly).points, (b as Poly).points];
  return p.length === q.length && p.every((v, i) => v.x === q[i].x && v.y === q[i].y);
}

/**
 * What of the structures of `end` in `among` is drawn to the digit as in `was`: a change of one bond leaves the most of its structure so, and
 * that needs no way found. Told by whose each mark is, where both drawings have the same atoms and bonds in the same order, and never of what
 * is on its way already.
 */
function drawnAlike(was: LaidDrawing, end: LaidDrawing, among: ReadonlySet<number>): { was: Alike; end: Alike } {
  const [then, now] = [new Map<number, Uint8Array>(), new Map<number, Uint8Array>()];
  if (was.layout.zoom !== end.layout.zoom || !among.size) return { was: then, end: now };
  const first = new Map((was.layout.parts ?? []).map((p, k) => [was.atoms[p.its?.atoms[0] ?? p.atom].id, k]));
  for (const k of among) {
    const q = end.layout.parts![k];
    const j = q.its && first.get(end.atoms[q.its.atoms[0]].id);
    const p = j === undefined ? undefined : was.layout.parts![j];
    if (j === undefined || !p?.its || !q.its || p.its.atoms.length !== q.its.atoms.length || p.its.bonds.length !== q.its.bonds.length || !p.whose || !q.whose) continue;
    const { atoms, bonds } = q.its;
    if (!atoms.every((a, i) => was.atoms[p.its!.atoms[i]].id === end.atoms[a].id)) continue;
    if (!bonds.every((b, i) => { const c = was.bonds[p.its!.bonds[i]]; return was.atoms[c.a1].id === end.atoms[end.bonds[b].a1].id && was.atoms[c.a2].id === end.atoms[end.bonds[b].a2].id; })) continue;
    const n = bonds.length;
    const same = new Uint8Array(n + atoms.length).fill(1);
    const names = new Map<number | string, number>();
    const at = (who: number) => (who < 0 ? n - 1 - who : who);
    for (const kind of ["lines", "polys", "fills"] as const) {
      const [a, b] = [was.layout[kind], end.layout[kind]] as [readonly Mark[], readonly Mark[]];
      const [a0, b0] = [j ? was.layout.parts![j - 1][kind] : 0, k ? end.layout.parts![k - 1][kind] : 0];
      const [ta, tb] = [p.whose[kind], q.whose[kind]];
      const strong = was.layout.faint?.[kind];
      // (each one's own, in the order they are drawn in: the first of the one against the first of the other)
      const next = new Int32Array(n + atoms.length).fill(-1);
      const after = new Int32Array(p[kind] - a0).fill(-1);
      for (let i = p[kind] - a0 - 1; i >= 0; i--) {
        const who = ta[i] ?? NOBODY;
        const goes = going.get(a[a0 + i]);
        if (goes) {
          if (!names.size) {
            bonds.forEach((c, m) => names.set(named(end.atoms[end.bonds[c].a1].id, end.atoms[end.bonds[c].a2].id), m));
            atoms.forEach((c, m) => names.set(named(end.atoms[c].id, end.atoms[c].id), n + m));
          }
          const m = names.get(goes.name);
          if (m !== undefined) same[m] = 0;
        } else if (who !== NOBODY && at(who) < same.length) {
          if (strong && strong[i + a0] < 1) same[at(who)] = 0;
          after[i] = next[at(who)];
          next[at(who)] = i;
        }
      }
      for (let i = 0; i < q[kind] - b0; i++) {
        const who = tb[i] ?? NOBODY;
        if (who === NOBODY || at(who) >= same.length) continue;
        const o = next[at(who)];
        if (o < 0 || !sameMark(kind, a[a0 + o], b[b0 + i])) same[at(who)] = 0;
        if (o >= 0) next[at(who)] = after[o];
      }
      for (let m = 0; m < next.length; m++) if (next[m] >= 0) same[m] = 0;
    }
    then.set(j, same);
    now.set(k, same);
  }
  return { was: then, end: now };
}

/** Whether two things drawn are drawn alike but for where, and in what colour: as wide, of as many points. */
function alike(kind: Kind, a: Mark, b: Mark, wider: number): boolean {
  if (kind === "lines") {
    const k = ((a as LineSeg).widthPx * wider) / (b as LineSeg).widthPx;
    return k > 0.5 && k < 2;
  }
  if (kind === "polys" || kind === "under") return (a as Poly).points.length === (b as Poly).points.length;
  const k = (a as Circle).r / (b as Circle).r;
  // (a ring's circle still growing is that circle)
  return (kind === "circles" || (k > 0.5 && k < 2)) && !(a as Circle).arc === !(b as Circle).arc;
}

/**
 * The way from a drawing as it is drawn (`was`) to one laid out (`end`), its
 * atoms going as `plan` has them. What of the end stays where it is is taken
 * as it is.
 */
export const wayBetween = (was: LaidDrawing, end: LaidDrawing, plan: GlidePlan, inks?: Inks): LayoutWay => atOnce(wayFound(was, end, plan, inks));

const NONE_OF_THEM: ReadonlySet<number> = new Set();

/** The atoms of a structure's part of `d`, by id. */
const idsOf = (d: LaidDrawing, p: LayoutPart): number[] => (p.its?.atoms ?? [p.atom]).map((k) => d.atoms[k].id);

/** The structures of `end` laid out again since `was` was, of the atoms they were of, where those stood, by their places among its parts: not one that an atom came to, or went from, nor one put elsewhere at once (a file opened, whose atoms are numbered as those there were). */
function laidAgain(was: LaidDrawing, end: LaidDrawing): Set<number> {
  const kept = new Set((was.layout.parts ?? []).map((p) => p.whose));
  const now = new Map(end.atoms.map((a) => [a.id, a]));
  const whole = new Set<number>();
  for (const p of was.layout.parts ?? []) {
    const ids = idsOf(was, p);
    const stands = (p.its?.atoms ?? [p.atom]).every((k) => {
      const [a, b] = [was.atoms[k], now.get(was.atoms[k].id)];
      return b && Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;
    });
    if (stands) for (const id of ids) whole.add(id);
  }
  return new Set((end.layout.parts ?? []).flatMap((p, k) => ((p.whose && kept.has(p.whose)) || !idsOf(end, p).every((id) => whole.has(id)) ? [] : [k])));
}

/** All that is drawn of a bond, and whether that is whole lines alone. */
type Drew = { of: Of; lines: LineSeg[]; polys: Poly[]; fills: Circle[]; as: Map<Mark, As>; plain: boolean };

/** How far along the bond from `a` to `b` `points` reach, as a share of it. */
function along(points: readonly Vec2[], a: Vec2, b: Vec2): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const d = dx * dx + dy * dy;
  if (!(d > 0)) return 0;
  let [least, most] = [Infinity, -Infinity];
  for (const q of points) {
    const t = ((q.x - a.x) * dx + (q.y - a.y) * dy) / d;
    [least, most] = [Math.min(least, t), Math.max(most, t)];
  }
  return most - least;
}

/** What the label of an atom is, but for where it stands and in what colour. */
const writtenOf = (t: TextItem) => `${t.anchorRun ?? 0}${t.stack ?? ""}${t.centreSymbol ? "c" : ""}|${(t.runs ?? [{ text: t.text }]).map((r) => `${r.text}${"sub" in r && r.sub ? "_" : ""}${"mark" in r && r.mark ? r.mark : ""}`).join("|")}`;

/** Whether two labels are the same to the digit, of the same atom. */
function sameText(a: TextItem, b: TextItem, was: readonly LAtom[], end: readonly LAtom[]): boolean {
  if (a === b) return true;
  const of = (t: TextItem, atoms: readonly LAtom[]) => atoms[t.atom ?? t.markOf ?? t.by?.atom ?? -1]?.id;
  if (a.x !== b.x || a.y !== b.y || a.text !== b.text || a.color !== b.color || !a.beside !== !b.beside || a.by?.group !== b.by?.group || of(a, was) !== of(b, end)) return false;
  const [p, q] = [a.runs ?? [], b.runs ?? []];
  return p.length === q.length && p.every((v, i) => v.color === q[i].color) && writtenOf(a) === writtenOf(b);
}

/** `wayBetween` in steps: for a drawing whose end is made ready ahead of being gone to. */
export function* wayFound(was: LaidDrawing, end: LaidDrawing, plan: GlidePlan, inks: Inks = { line: "", label: "" }): Steps<LayoutWay> {
  // (each structure's turn, as it ends: a point about its middle turned and turned over)
  const turns = plan.parts.map((p) => ({ c: Math.cos(p.turn), s: Math.sin(p.turn), k: p.over ? -1 : 1, from: p.from, to: p.to }));
  const goes = new Map<number, Goes>();
  plan.parts.forEach((p, i) => {
    for (const id of p.ids) {
      const a = p.about.get(id)!;
      const r = p.rest.get(id)!;
      goes.set(id, { part: i + 1, x: a.x, y: a.y, rx: r.x, ry: r.y });
    }
  });
  const placeOf = new Map<number, LAtom>();
  for (const a of was.atoms) placeOf.set(a.id, a);
  const ends = new Map<number, LAtom>();
  const partOf = new Map<number, number>();
  for (const a of end.atoms) {
    ends.set(a.id, a);
    if (plan.parts.length && !goes.has(a.id)) goes.set(a.id, { part: 0, x: a.x, y: a.y, rx: 0, ry: 0 });
  }
  /** How the atom `id` goes: where none moves, told as it is asked for. */
  const goesOf = (id: number): Goes | undefined => {
    const g = goes.get(id);
    const a = g ? undefined : ends.get(id);
    if (!a) return g;
    const stays = { part: 0, x: a.x, y: a.y, rx: 0, ry: 0 };
    goes.set(id, stays);
    return stays;
  };
  (end.layout.parts ?? []).forEach((p, at) => (p.its?.atoms ?? [p.atom]).forEach((k) => partOf.set(end.atoms[k].id, at)));
  // (an atom written into a label, or taken off: gone with the nearest of its structure still there)
  const joined = was.atoms.some((a) => !ends.has(a.id)) ? partsOf(was.atoms, was.bonds.map((b) => ({ a: was.atoms[b.a1].id, b: was.atoms[b.a2].id }))) : [];
  for (const its of joined) {
    const left = its.filter((id) => ends.has(id)).map((id) => placeOf.get(id)!);
    if (left.length === its.length || !left.length) continue;
    for (const gone of its) {
      if (ends.has(gone)) continue;
      const a = placeOf.get(gone)!;
      let near = Infinity;
      let { id } = left[0];
      for (const o of left) {
        const r = (o.x - a.x) ** 2 + (o.y - a.y) ** 2;
        if (r < near) [near, id] = [r, o.id];
      }
      const g = goesOf(id)!;
      const from = g.part ? turns[g.part - 1].from : { x: 0, y: 0 };
      goes.set(a.id, { part: g.part, x: a.x - from.x, y: a.y - from.y, rx: g.rx, ry: g.ry });
      partOf.set(a.id, partOf.get(id)!);
    }
  }
  /** How a point goes that is drawn by the bond of `a` and `b`, one or both of them: with the nearer, or with each as far as it lies along it. */
  const carried = { part: 0, rx: 0, ry: 0 };
  const carry = (a: Goes, b: Goes, pa: LAtom | undefined, pb: LAtom | undefined, q: Vec2) => {
    let t = 0;
    if (a !== b && pa && pb) {
      const [dx, dy] = [pb.x - pa.x, pb.y - pa.y];
      const d = dx * dx + dy * dy;
      if (d > 0) t = Math.max(0, Math.min(1, ((q.x - pa.x) * dx + (q.y - pa.y) * dy) / d));
    }
    if (a.part !== b.part) t = t < 0.5 ? 0 : 1;
    carried.part = t === 1 ? b.part : a.part;
    carried.rx = a.rx + (b.rx - a.rx) * t;
    carried.ry = a.ry + (b.ry - a.ry) * t;
  };
  const wider = end.layout.zoom / was.layout.zoom;
  const part: number[] = [];
  const about: number[] = [];
  const rest: number[] = [];
  const start: number[] = [];
  const bend: number[] = [];
  // (only the structures laid out with one that moves, and those drawn otherwise where they stand, are gone through: the rest are drawn as the end has them)
  const moving = laidAgain(was, end);
  if (plan.parts.length) (end.layout.parts ?? []).forEach((p, at) => void ((p.its?.atoms ?? [p.atom]).some((k) => goesOf(end.atoms[k].id)!.part > 0) && moving.add(at)));
  const alikes = drawnAlike(was, end, plan.parts.length ? NONE_OF_THEM : moving);
  const endMoves = (_: LayoutPart, at: number) => moving.has(at);
  const wasMoves = (p: LayoutPart) => (p.its?.atoms ?? [p.atom]).some((k) => moving.has(partOf.get(was.atoms[k].id) ?? -1));
  const marks = {} as LayoutWay["marks"];
  // (one on its way is told from the same one there: the drawing changed again meanwhile, elsewhere, it goes on)
  const parts: LayoutPart[] = (end.layout.parts ?? []).map((p, at) => ({ ...p, ...(moving.has(at) && p.whose ? { whose: { ...p.whose } } : {}) }));
  let on = false;
  // (each label by its atom)
  const stood = new Map<string, { t: TextItem; x: number; y: number }>();
  const nameIn = (t: TextItem, atoms: readonly LAtom[]) => {
    const a = atoms[t.atom ?? t.markOf ?? t.by?.atom ?? -1];
    return a && { a, name: `${t.beside ? "mark" : t.by ? `by${t.by.group}` : "atom"}-${a.id}` };
  };
  // (where no atom moves, the most of them are to the digit what they were, each at its place among them: nothing to find)
  const [wereTexts, areTexts] = [was.layout.texts, end.layout.texts];
  const still = new Set<TextItem>();
  if (!plan.parts.length && wereTexts.length === areTexts.length) wereTexts.forEach((t, i) => sameText(t, areTexts[i], was.atoms, end.atoms) && still.add(t).add(areTexts[i]));
  for (const t of wereTexts) {
    if (still.has(t)) continue;
    const of = nameIn(t, was.atoms);
    if (of) stood.set(of.name, { t, x: t.x - of.a.x, y: t.y - of.a.y });
  }
  // (the atoms whose label is another at the end, or gone, or new: what is cut back for it is so at once, as its letters are)
  const relabelled = new Set<number>();
  if (moving.size) {
    const left = new Map(stood);
    for (const t of areTexts) {
      const of = still.has(t) ? undefined : nameIn(t, end.atoms);
      if (!of) continue;
      const then = left.get(of.name);
      left.delete(of.name);
      if (!then || (then.t !== t && writtenOf(then.t) !== writtenOf(t))) relabelled.add(of.a.id);
    }
    for (const { t } of left.values()) relabelled.add(nameIn(t, was.atoms)!.a.id);
  }
  /** What is drawn of each bond of `d`. */
  const bondsOf = function* (d: LaidDrawing, moves: (part: LayoutPart, at: number) => boolean, alike: Alike, at: ReadonlyMap<number, LAtom>): Steps<Map<number | string, Drew>> {
    const all = new Map<number | string, Drew>();
    for (const kind of ["lines", "polys", "fills"] as const)
      yield* whoseIn(d, kind, moves, alike, (mark, of) => {
        const [a, b] = [at.get(of.a), at.get(of.b)];
        if (of.a === of.b || !a || !b) return;
        let its = all.get(of.name);
        if (!its) all.set(of.name, (its = { of, lines: [], polys: [], fills: [], as: new Map(), plain: true }));
        (its[kind] as Mark[]).push(mark);
        if (of.as !== undefined) its.as.set(mark, of.as);
        its.plain &&= of.as === undefined && kind !== "polys" && (kind === "fills" || along(pointsOf(kind, mark), a, b) >= WHOLE);
      });
    return all;
  };
  const [drew, draws] = [yield* bondsOf(was, wasMoves, alikes.was, placeOf), yield* bondsOf(end, endMoves, alikes.end, ends)];
  const byLines = (name: number | string) => !!drew.get(name)?.plain && !!draws.get(name)?.plain;
  // (the ends of the lines on their way, by their bonds: where each is to be, or was, and which point it is - a cap there goes with it)
  type Tip = Vec2 & { k: number };
  const tips = { to: new Map<number | string, Tip[]>(), from: new Map<number | string, Tip[]>() };
  const tipAt = (of: Of, all: typeof tips.to, p: Vec2) => (byLines(of.name) ? all.get(of.name)?.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1e-6) : undefined);
  const put = (p: number, x: number, y: number, rx: number, ry: number, sx: number, sy: number, bx = 0, by = 0) => {
    part.push(p);
    about.push(x, y);
    rest.push(rx, ry);
    start.push(sx, sy);
    bend.push(bx, by);
  };
  /** Where `q`, drawn by the atoms of `of` as they were, goes with them: its structure, where it stands about its middle, and where it would come to stand. */
  const taken = (of: Of, q: Vec2) => {
    carry(goesOf(of.a)!, goesOf(of.b)!, placeOf.get(of.a), placeOf.get(of.b), q);
    const t = carried.part ? turns[carried.part - 1] : null;
    const [ax, ay] = t ? [q.x - t.from.x, q.y - t.from.y] : [q.x, q.y];
    return { part: carried.part, ax, ay, gx: t ? t.to.x + t.c * ax - t.s * t.k * ay + carried.rx : ax, gy: t ? t.to.y + t.s * ax + t.c * t.k * ay + carried.ry : ay };
  };
  /** A point put that is drawn by the atoms of `of`, its shape taking it from `p` to `q`, both where they would stand at the end; `sx`, `sy` where it was. */
  const putShape = (of: Of, p: Vec2, q: Vec2, s?: Vec2) => {
    carry(goesOf(of.a)!, goesOf(of.b)!, ends.get(of.a), ends.get(of.b), q);
    const t = carried.part ? turns[carried.part - 1] : null;
    // (about its middle as it was: turned back from where it ends)
    const back = (g: Vec2) => {
      if (!t) return [g.x, g.y];
      const [x, y] = [g.x - t.to.x - carried.rx, g.y - t.to.y - carried.ry];
      return [t.c * x + t.s * y, t.k * (t.c * y - t.s * x)];
    };
    const [[ax, ay], [bx, by]] = [back(p), back(q)];
    put(carried.part, ax, ay, carried.rx, carried.ry, s?.x ?? (t?.from.x ?? 0) + ax, s?.y ?? (t?.from.y ?? 0) + ay, bx - ax, by - ay);
  };
  // (the bonds drawn as another kind, or in another number of strokes, by their shapes: their marks are of the way alone, there between
  //  its first frame, which is the drawing left, and its end)
  const shaped = new Map<number | string, { its: Partial<Record<Kind, Drawn[]>>; cut?: (q: Vec2) => Vec2 }>();
  const lettered = (at: { has(name: string): boolean }, id: number) => at.has(`atom-${id}`);
  const letters = (d: LaidDrawing) => new Set(d.layout.texts.flatMap((t) => nameIn(t, d.atoms)?.name ?? []));
  let lettersOf: { was: Set<string>; end: Set<string> } | null = null;
  const kinds = (d: LaidDrawing) => new Map(d.bonds.map((b) => [named(d.atoms[b.a1].id, d.atoms[b.a2].id), bondKind(b)]));
  let kindsOf: { was: ReturnType<typeof kinds>; end: ReturnType<typeof kinds> } | null = null;
  for (const [name, to] of draws) {
    const from = drew.get(name);
    if (!from || (from.plain && to.plain) || !goesOf(to.of.a) || !goesOf(to.of.b)) continue;
    const of: Of = { name, a: to.of.a, b: to.of.b };
    const half = (px: number, zoom: number) => px / zoom / 2;
    const thin = half(to.lines[0]?.widthPx ?? from.lines[0]?.widthPx ?? 0, to.lines[0] ? end.layout.zoom : was.layout.zoom) || lineHalf(end.layout);
    // (drawn alike, each mark where it was: as any other)
    const sameMarks = (["lines", "polys"] as const).every(
      (k) =>
        from[k].length === to[k].length &&
        from[k].every((m, i) => {
          const [p, q] = [pointsOf(k, m), pointsOf(k, to[k][i])];
          const at = (j: number) => { const g = taken(of, p[j]); return { x: g.gx, y: g.gy }; };
          const close = (order: (j: number) => number) => q.every((z, j) => { const g = at(order(j)); return Math.hypot(g.x - z.x, g.y - z.y) < thin; });
          return p.length === q.length && !from.as.has(m) && (close((j) => j) || (k === "lines" && close((j) => 1 - j)));
        }),
    );
    if (sameMarks) continue;
    const [a, b] = [ends.get(of.a)!, ends.get(of.b)!];
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    if (!(long > 1e-9)) continue;
    const [ux, uy] = [(b.x - a.x) / long, (b.y - a.y) / long];
    /** A point of the page along the bond, and to its left; and back. */
    const local = (q: Vec2): Vec2 => ({ x: (q.x - a.x) * ux + (q.y - a.y) * uy, y: (q.y - a.y) * ux - (q.x - a.x) * uy });
    const page = (q: Vec2): Vec2 => ({ x: a.x + q.x * ux - q.y * uy, y: a.y + q.x * uy + q.y * ux });
    kindsOf ??= { was: kinds(was), end: kinds(end) };
    const old = (q: Vec2) => {
      const g = taken(of, q);
      return local({ x: g.gx, y: g.gy });
    };
    const f0 = figureOf(from, kindsOf.was.get(name as number), old, was.layout.zoom);
    const f1 = figureOf(to, kindsOf.end.get(name as number), local, end.layout.zoom);
    if (!f0.strands.length || !f1.strands.length) continue;
    // (where a line would run: from atom to atom, or from label to label)
    const runs = (f: Figure, at: { has(name: string): boolean }) => {
      const [x0, x1] = extentOf(f);
      return [lettered(at, of.a) ? x0 : 0, lettered(at, of.b) ? x1 : long] as const;
    };
    lettersOf ??= { was: letters(was), end: letters(end) };
    const [r0, run] = [runs(f0, lettersOf.was), runs(f1, lettersOf.end)];
    // (cut back at once for a label that is another, as every bond is)
    const [g0, g1] = [relabelled.has(of.a) ? run[0] : r0[0], relabelled.has(of.b) ? run[1] : r0[1]];
    const cut = (q: Vec2): Vec2 => ({ x: g0 + ((q.x - r0[0]) * (g1 - g0)) / (r0[1] - r0[0] || 1), y: q.y });
    const colours = { was: (from.lines[0] ?? from.polys[0])?.color, end: (to.lines[0] ?? to.polys[0])?.color };
    const out: Partial<Record<Kind, Drawn[]>> = {};
    const whole = g0 === r0[0] && g1 === r0[1];
    for (const m of shapeWay(whole ? f0 : cutFigure(f0, cut), f1, run, thin)) {
      const at = part.length;
      m.from.forEach((p, k) => putShape(of, page(p), page(m.to[k])));
      const mark = (color: string | undefined, zoom: number): Mark => {
        const ink = color === undefined ? {} : { color };
        return m.kind === "lines" ? { x1: 0, y1: 0, x2: 0, y2: 0, widthPx: 2 * thin * zoom, ...ink } : m.kind === "fills" ? { c: { x: 0, y: 0 }, r: thin, ...ink } : { points: [], ...ink };
      };
      (out[m.kind] ??= []).push({ mark: mark(colours.end, end.layout.zoom), was: mark(colours.was, was.layout.zoom), at, n: m.from.length, from: 1, to: 1, of: { ...of, as: m.as }, when: m.when });
    }
    shaped.set(name, { its: out, ...(whole ? {} : { cut: (q: Vec2) => page(cut(local(q))) }) });
    yield;
  }
  for (const kind of KINDS) {
    // (what is drawn at the start, by whose it is: its points, and where its atoms carry each)
    type Start = { mark: Mark; of: Of; points: readonly Vec2[]; part: number[]; ax: number[]; ay: number[]; gx: number[]; gy: number[]; strength: number; taken: boolean };
    const starts = new Map<number | string, Start[]>();
    const all: Start[] = [];
    yield* whoseIn(was, kind, wasMoves, alikes.was, (mark, of, _, i) => {
      const [a, b] = [goesOf(of.a), goesOf(of.b)];
      if (!a || !b) return;
      const points = pointsOf(kind, mark);
      const s: Start = { mark, of, points, part: [], ax: [], ay: [], gx: [], gy: [], strength: was.layout.faint?.[kind]?.[i] ?? 1, taken: false };
      for (const q of points) {
        const g = taken(of, q);
        s.part.push(g.part);
        s.ax.push(g.ax);
        s.ay.push(g.ay);
        // (where it would come to stand)
        s.gx.push(g.gx);
        s.gy.push(g.gy);
      }
      all.push(s);
      if (shaped.has(of.name)) return;
      const same = starts.get(of.name);
      if (same) same.push(s);
      else starts.set(of.name, [s]);
    });
    /** The point `k` of `s` put as going to `q`. */
    const goTo = (s: Start, k: number, q: Vec2) => {
      const p = s.part[k];
      const t = p ? turns[p - 1] : null;
      let [ax, ay, sx, sy] = [s.ax[k], s.ay[k], s.points[k].x, s.points[k].y];
      const [a, b] = [ends.get(s.of.a), ends.get(s.of.b)];
      // (at an atom whose label is another: cut back along its bond as at the end, from the first frame)
      if (!p && a && b && a !== b && relabelled.has((q.x - a.x) ** 2 + (q.y - a.y) ** 2 < (q.x - b.x) ** 2 + (q.y - b.y) ** 2 ? a.id : b.id)) {
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const by = ((q.x - sx) * dx + (q.y - sy) * dy) / (dx * dx + dy * dy || 1);
        [ax, ay] = [sx, sy] = [sx + dx * by, sy + dy * by];
      }
      put(p, ax, ay, t ? q.x - t.to.x - (t.c * ax - t.s * t.k * ay) : q.x - ax, t ? q.y - t.to.y - (t.s * ax + t.c * t.k * ay) : q.y - ay, sx, sy);
    };
    /** How far `s`, where its atoms carry it, is from `points`, none past `least`: its points in the order they come nearest in. */
    const apart = (s: Start, points: readonly Vec2[], least: number): { far: number; first: number; way: number } | null => {
      const n = points.length;
      if (s.points.length !== n) return null;
      let best: { far: number; first: number; way: number } | null = null;
      for (const w of n > 1 ? [1, -1] : [1]) {
        for (let f = 0; f < (n > 1 && n <= 8 ? n : 1); f++) {
          const o = w === 1 ? f : (f + n - 1) % n;
          let far = 0;
          for (let j = 0; j < n && far < least; j++) {
            const k = (((o + w * j) % n) + n) % n;
            far = Math.max(far, Math.hypot(s.gx[k] - points[j].x, s.gy[k] - points[j].y));
          }
          if (far < least) best = { far: (least = far), first: o, way: w };
        }
      }
      return best;
    };
    const nth = (n: number, m: { first: number; way: number }, j: number) => (((m.first + m.way * j) % n) + n) % n;
    // (what of the end answers to which of the start: of the same bond's or atom's, the two nearest first)
    type End = { mark: Mark; of: Of; points: readonly Vec2[]; i: number; from?: Start };
    const wanted: End[] = [];
    const byName = new Map<number | string, End[]>();
    const unseen = new Set<number>();
    yield* whoseIn(end, kind, endMoves, alikes.end, (mark, of, _, i) => {
      if (shaped.has(of.name)) return void unseen.add(i);
      const e: End = { mark, of, points: pointsOf(kind, mark), i };
      wanted.push(e);
      const same = byName.get(of.name);
      if (same) same.push(e);
      else byName.set(of.name, [e]);
    });
    const met = new Map<End, { s: Start; first: number; way: number }>();
    for (const [name, its] of byName) {
      const least = LEAP;
      // (a bond's lines, as many as there were, each beside the other all the way)
      if (kind === "lines" && byLines(name)) {
        const mine = starts.get(name)!;
        const { of } = its[0];
        const [a, b] = [ends.get(of.a)!, ends.get(of.b)!];
        const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        // (how far to its bond's side a line lies, and of two as far, the one further along it)
        const sideOf = (x: number, y: number) => {
          const [dx, dy] = [(b.x - a.x) / long, (b.y - a.y) / long];
          return Math.round((((y - a.y) * dx - (x - a.x) * dy) / long) * 1e3) + (((x - a.x) * dx + (y - a.y) * dy) / long) * 0.1;
        };
        const [from, to] = [mine.map((s) => sideOf((s.gx[0] + s.gx[1]) / 2, (s.gy[0] + s.gy[1]) / 2)), its.map((e) => sideOf((e.points[0].x + e.points[1].x) / 2, (e.points[0].y + e.points[1].y) / 2))];
        for (const [i, j] of sideBySide(from, to)) {
          const [s, e] = [mine[i], its[j]];
          const m = s.taken || met.has(e) ? null : apart(s, e.points, Infinity);
          if (!m) continue;
          s.taken = true;
          met.set(e, { s, ...m });
        }
        continue;
      }
      const pairs = (starts.get(name) ?? []).flatMap((s) =>
        its.flatMap((e) => {
          const m = alike(kind, s.mark, e.mark, wider) ? apart(s, e.points, least) : null;
          return m ? [{ s, e, ...m }] : [];
        }),
      );
      for (const { s, e, first, way } of pairs.sort((x, y) => x.far - y.far)) {
        if (s.taken || met.has(e)) continue;
        s.taken = true;
        met.set(e, { s, first, way });
      }
    }
    /** Of `all`, the nearest that is alike to `points`: which a line that has none to answer to parts from, or closes onto. */
    const nearest = <T,>(all: readonly T[], far: (one: T) => ReturnType<typeof apart>): { one: T; first: number; way: number } | null => {
      let best: { one: T; far: number; first: number; way: number } | null = null;
      for (const one of all) {
        const m = far(one);
        if (m && (!best || m.far < best.far)) best = { one, ...m };
      }
      return best;
    };
    const parting = kind === "lines";
    // (a line that goes from its bond, and the next bond has one to come: it slides over to there. Of a ring's all one way round)
    if (parting) for (const [e, s] of slid(wanted.filter((e) => !met.has(e) && byLines(e.of.name)), all.filter((s) => !s.taken && byLines(s.of.name)))) {
      const m = apart(s, e.points, Infinity)!;
      s.taken = true;
      met.set(e, { s, ...m });
    }
    const tipped = (all: typeof tips.to, of: Of, points: readonly Vec2[], at: number) => {
      if (kind !== "lines" || !byLines(of.name)) return;
      const its = all.get(of.name) ?? all.set(of.name, []).get(of.name)!;
      points.forEach((p, j) => its.push({ x: p.x, y: p.y, k: at + j }));
    };
    /** The point `k` of the way, once more. */
    const again = (k: number) => put(part[k], about[2 * k], about[2 * k + 1], rest[2 * k], rest[2 * k + 1], start[2 * k], start[2 * k + 1], bend[2 * k], bend[2 * k + 1]);
    /** The middle of `points`: where a mark that has none to answer to grows from, and draws in to. */
    const core = (points: readonly Vec2[]): Vec2 => ({ x: points.reduce((n, q) => n + q.x, 0) / points.length, y: points.reduce((n, q) => n + q.y, 0) / points.length });
    const none = (m: Mark): Mark => ("r" in m ? { ...m, r: 0 } : m);
    const lost = (of: Of) => of.a === of.b && relabelled.has(of.a) && !goesOf(of.a)!.part;
    const answered = new Map<number, Drawn>();
    for (const e of wanted) {
      const { mark, of, points, i } = e;
      const n = points.length;
      const at = part.length;
      const m = met.get(e);
      const tip = kind === "fills" ? tipAt(of, tips.to, points[0]) : undefined;
      if (tip) {
        again(tip.k);
        answered.set(i, { mark, ...(m ? { was: m.s.mark } : {}), at, n, from: m?.s.strength ?? 1, to: 1 });
        continue;
      }
      const from = m ? { one: m.s, first: m.first, way: m.way } : parting && byLines(of.name) ? nearest(starts.get(of.name) ?? [], (s) => (alike(kind, s.mark, mark, wider) ? apart(s, points, Infinity) : null)) : null;
      if (from) {
        const s = from.one;
        for (let j = 0; j < n; j++) goTo(s, nth(n, from, j), points[j]);
        // (as it was, where it was: drawn as the end has it)
        const stays = m && s.strength >= 1 && sameLook(kind, s.mark, mark, wider) && part.slice(at).every((p) => !p) && rest.slice(2 * at).every((v) => Math.abs(v) < 1e-9);
        if (stays) for (const list of [part, about, rest, start, bend]) list.length = list === part ? at : 2 * at;
        else {
          answered.set(i, { mark, was: s.mark, at, n, from: s.strength, to: 1 });
          tipped(tips.to, of, points, at);
          // (and the caps it had, where the end has none: they go with it)
          tipped(tips.from, s.of, Array.from({ length: n }, (_, j) => s.points[nth(n, from, j)]), at);
        }
        continue;
      }
      // (what is drawn at an atom whose label is another, there with its letters)
      if (lost(of)) continue;
      const fades = kind === "under";
      const g = core(points);
      for (const q of points) putShape(of, fades ? q : g, q);
      answered.set(i, fades ? { mark, at, n, from: 0, to: 1 } : { mark, was: none(mark), at, n, from: 1, to: 1 });
    }
    // (what of the start has none to answer to: after its structure's own at the end)
    const leaves = new Map<number, Drawn[]>();
    for (const s of all) {
      const shape = shaped.get(s.of.name);
      const own = !!shape;
      if (s.taken || s.strength <= 0 || (lost(s.of) && !own)) continue;
      const to = partOf.get(s.of.a) ?? partOf.get(s.of.b);
      if (to == null || !moving.has(to)) continue;
      const at = part.length;
      const n = s.points.length;
      const onto = parting && byLines(s.of.name) ? nearest(byName.get(s.of.name) ?? [], (e) => (alike(kind, s.mark, e.mark, wider) ? apart(s, e.points, Infinity) : null)) : null;
      const tip = kind === "fills" ? tipAt(s.of, tips.from, s.points[0]) : undefined;
      const fades = kind === "under";
      if (tip) again(tip.k);
      else if (onto) for (let j = 0; j < n; j++) goTo(s, nth(n, onto, j), onto.one.points[j]);
      else {
        const there = s.points.map((_, k) => ({ x: s.gx[k], y: s.gy[k] }));
        const g = core(there);
        there.forEach((q, k) => putShape(s.of, q, fades || own ? q : g, shape?.cut && !s.part[k] ? shape.cut(s.points[k]) : s.points[k]));
      }
      const alone = !onto && !tip;
      const d: Drawn = { mark: onto ? onto.one.mark : alone && !fades && !own ? none(s.mark) : s.mark, was: s.mark, at, n, from: s.strength, to: fades ? 0 : 1, of: s.of, ...(own ? { first: shape.cut ? "cut" : "whole" } : {}) };
      if (onto) tipped(tips.from, s.of, Array.from({ length: n }, (_, j) => s.points[nth(n, onto, j)]), at);
      const here = leaves.get(to);
      if (here) here.push(d);
      else leaves.set(to, [d]);
    }
    for (const [, { its }] of shaped) for (const d of its[kind] ?? []) {
      const to = partOf.get(d.of!.a) ?? partOf.get(d.of!.b)!;
      leaves.set(to, [...(leaves.get(to) ?? []), d]);
    }
    on ||= answered.size > 0 || leaves.size > 0;
    const list = (end.layout[kind] ?? []) as readonly Mark[];
    const out: (Drawn | Mark)[] = [];
    let i = 0;
    parts.forEach((p, k) => {
      // (whose each is, said again without what is not drawn on the way)
      const told = moving.has(k) && (kind === "lines" || kind === "polys" || kind === "fills") ? p.whose?.[kind] : undefined;
      const kept: number[] = [];
      for (let from = i; i < end.layout.parts![k][kind]; i++) {
        if (unseen.has(i)) continue;
        out.push(answered.get(i) ?? list[i]);
        kept.push(told?.[i - from] ?? NOBODY);
      }
      if (told && unseen.size) (p.whose as unknown as Record<string, number[]>)[kind] = kept;
      for (const d of leaves.get(k) ?? []) out.push(d);
      p[kind] = out.length;
    });
    marks[kind] = out;
  }
  // (each label from where it stood by its atom to where it stands by it - or as it is set at the end, where that is on another side - and from its colour to the one it has)
  const labels = areTexts.map((text): Label | TextItem => {
    if (still.has(text)) return text;
    const of = nameIn(text, end.atoms);
    const atom = of && goesOf(of.a.id);
    const at = of && partOf.get(of.a.id);
    if (!of || !atom || at == null || !moving.has(at)) return text;
    const [dx1, dy1] = [text.x - of.a.x, text.y - of.a.y];
    const then = stood.get(of.name);
    const near = then && Math.hypot(then.x - dx1, then.y - dy1) < LEAP && (atom.part || !relabelled.has(of.a.id)) ? then : { x: dx1, y: dy1 };
    const recoloured = then && !relabelled.has(of.a.id) && inksOf(then.t, inks.label).join() !== inksOf(text, inks.label).join();
    if (!atom.part && !recoloured && Math.hypot(near.x - dx1, near.y - dy1) < 1e-9) return text;
    on = true;
    const from = placeOf.get(of.a.id)!;
    return { text, ...(recoloured ? { was: then.t } : {}), atom, x0: from.x, y0: from.y, dx: near.x, dy: near.y, dx1, dy1 };
  });
  // (how far each bond's drawing reaches off its line, where that changes)
  let reached: Map<number, { b: LBond; r: BondReach }> | null = null;
  const reachedBy = (b: LBond, k: number) => {
    // (at the same place in both lists, the most of them)
    const then = was.bonds[k];
    if (then && was.atoms[then.a1].id === end.atoms[b.a1].id && was.atoms[then.a2].id === end.atoms[b.a2].id) return was.layout.reach[k] && { b: then, r: was.layout.reach[k] };
    if (!reached) {
      reached = new Map();
      for (const [i, c] of was.bonds.entries()) if (was.layout.reach[i]) reached.set(named(was.atoms[c.a1].id, was.atoms[c.a2].id), { b: c, r: was.layout.reach[i] });
    }
    return reached.get(named(end.atoms[b.a1].id, end.atoms[b.a2].id));
  };
  const reach: LayoutWay["reach"] = [];
  end.bonds.forEach((b, k) => {
    const to = end.layout.reach[k];
    const from = reachedBy(b, k);
    if (!to || !from || was.atoms[from.b.a1].id !== end.atoms[b.a1].id) return;
    const { r } = from;
    if (Math.abs(r.left1 - to.left1) + Math.abs(r.right1 - to.right1) + Math.abs(r.left2 - to.left2) + Math.abs(r.right2 - to.right2) > 1e-9) reach.push({ k, was: r });
  });
  const at = new Map((end.layout.parts ?? []).map((p, k) => [p.its, k]));
  const levels = end.layout.byLevel ? [...end.layout.byLevel].map(([level, l]) => ({ level, end: l, parts: (l.parts ?? []).map((p) => at.get(p.its)!) })) : null;
  return { end: end.layout, plan, marks, part: Int32Array.from(part), about: Float64Array.from(about), rest: Float64Array.from(rest), start: Float64Array.from(start), bend: Float64Array.from(bend), labels, parts, reach, levels, wider, inks, goes: on };
}

/** Half the width of a drawing's own line. */
const lineHalf = (l: Layout): number => (l.lines[0]?.widthPx ?? 0) / l.zoom / 2;

/** What is drawn of a bond, as strands along it, each point taken there by `at`: what each mark is is said by what it was made for, or by the bond's `kind`. */
function figureOf(d: Drew, kind: ReturnType<typeof bondKind> | undefined, at: (q: Vec2) => Vec2, zoom: number): Figure {
  const what = (m: Mark, own: As | undefined) => d.as.get(m) ?? own;
  const pieces: Piece[] = [];
  const wave: Vec2[] = [];
  const heads: Vec2[][] = [];
  let half = 0;
  for (const l of d.lines) {
    const [p, q] = [at({ x: l.x1, y: l.y1 }), at({ x: l.x2, y: l.y2 })];
    half = Math.max(half, l.widthPx / zoom / 2);
    if (what(l, kind === "wavy" ? "wave" : undefined) === "wave") {
      const last = wave[wave.length - 1];
      wave.push(...(last && Math.hypot(last.x - p.x, last.y - p.y) < 1e-6 ? [q] : [p, q]));
      continue;
    }
    const round = (c: { x: number; y: number }) => d.fills.some((f) => Math.hypot(f.c.x - c.x, f.c.y - c.y) < 1e-6);
    pieces.push(lineOf(p, q, l.widthPx / zoom / 2, [round({ x: l.x1, y: l.y1 }), round({ x: l.x2, y: l.y2 })]));
  }
  for (const p of d.polys) {
    const points = p.points.map(at);
    const as = what(p, kind === "dative" ? "head" : undefined);
    if (as === "head") heads.push(points);
    else pieces.push(typeof as === "number" ? { near: points.slice(0, as), far: points.slice(as) } : pieceOf(points));
  }
  if (wave.length > 1 && wave[0].x > wave[wave.length - 1].x) wave.reverse();
  return { strands: [...strandsOf(pieces, half || 1e-6), ...(wave.length > 1 ? [{ wave }] : [])], heads };
}

/** A figure with each of its points where `to` has it. */
const cutFigure = (f: Figure, to: (q: Vec2) => Vec2): Figure => ({
  strands: f.strands.map((s) => ("wave" in s ? { wave: s.wave.map(to) } : { pieces: s.pieces.map((p) => ({ near: p.near.map(to), far: p.far.map(to) })) })),
  heads: f.heads.map((h) => h.map(to)),
});

/** Which line that goes slides over to which that comes, on a bond next to its own: as many as can, each to one. */
function slid<E extends { of: Of }, S extends { of: Of }>(come: readonly E[], go: readonly S[]): Map<E, S> {
  const by = new Map<S, E>();
  const next = (e: E) => go.filter((s) => s.of.name !== e.of.name && [s.of.a, s.of.b].some((id) => id === e.of.a || id === e.of.b));
  // (each that comes finds one, those before it giving way where they have another)
  const find = (e: E, asked: Set<S>): boolean =>
    next(e).some((s) => {
      if (asked.has(s)) return false;
      asked.add(s);
      const has = by.get(s);
      if (has && !find(has, asked)) return false;
      by.set(s, e);
      return true;
    });
  for (const e of come) find(e, new Set());
  return new Map([...by].map(([s, e]) => [e, s]));
}

/** The colour of each run of a label, one after the other. */
const inksOf = (t: TextItem, own: string): string[] => (t.runs ?? [{}]).map((r) => ("color" in r && r.color) || t.color || own);

/** Whether two things alike are of one width or size, and one colour. */
function sameLook(kind: Kind, a: Mark, b: Mark, wider: number): boolean {
  if (a.color !== b.color) return false;
  if (kind === "lines") return Math.abs((a as LineSeg).widthPx * wider - (b as LineSeg).widthPx) < 1e-9;
  return !("r" in a) || a.r === (b as Circle).r;
}

/** A colour written as "#rrggbb", or "#rgb", in full: none of any other. */
const inFull = (c: string): string | null => (/^#[0-9a-f]{6}$/i.test(c) ? c : /^#[0-9a-f]{3}$/i.test(c) ? `#${[...c.slice(1)].map((d) => d + d).join("")}` : null);
/** A colour `u` of the way from `a` to `b`: the one it goes to from half way on, where either is written otherwise. */
function mixed(a: string, b: string, u: number): string {
  if (u >= 1 || a === b) return b;
  const [p, q] = [inFull(a), inFull(b)];
  return p && q ? colourMix(p, q, u) : u < 0.5 ? a : b;
}

/** The drawing `e` of the way there, 0 to 1, its colours `tint` of theirs: what is on its way each at its place there, what stays as the end has it. */
export function layoutOnWay(way: LayoutWay, e: number, tint = e): LaidOut {
  if (e >= 1) return way.end;
  const { part, about, rest, start, bend } = way;
  // (each structure as `glideAt` has it, `e` of the way)
  const n = way.plan.parts.length + 1;
  const [c, s, q, mx, my] = [new Float64Array(n).fill(1), new Float64Array(n), new Float64Array(n).fill(1), new Float64Array(n), new Float64Array(n)];
  way.plan.parts.forEach((p, i) => {
    c[i + 1] = Math.cos(p.turn * e);
    s[i + 1] = Math.sin(p.turn * e);
    q[i + 1] = p.over ? 1 - 2 * e : 1;
    mx[i + 1] = p.from.x + (p.to.x - p.from.x) * e;
    my[i + 1] = p.from.y + (p.to.y - p.from.y) * e;
  });
  const still = e <= 0;
  /** How far the shape of `d` has come. */
  const come = (d: Drawn): number => (d.when ? Math.max(0, Math.min(1, (e - d.when[0]) / (d.when[1] - d.when[0]))) : e);
  const xAt = (k: number, w: number): number => {
    if (still) return start[2 * k];
    const p = part[k];
    return mx[p] + c[p] * (about[2 * k] + bend[2 * k] * w) - s[p] * (about[2 * k + 1] + bend[2 * k + 1] * w) * q[p] + rest[2 * k] * e;
  };
  const yAt = (k: number, w: number): number => {
    if (still) return start[2 * k + 1];
    const p = part[k];
    return my[p] + s[p] * (about[2 * k] + bend[2 * k] * w) + c[p] * (about[2 * k + 1] + bend[2 * k + 1] * w) * q[p] + rest[2 * k + 1] * e;
  };
  const faint: NonNullable<Layout["faint"]> = {};
  // (what is not there at this moment is left out, and each structure told how many it has of each kind then)
  let parts = way.parts;
  const drawn = <T extends Mark>(kind: Kind, make: (d: Drawn) => T): T[] => {
    const list = way.marks[kind];
    let strengths: number[] | undefined;
    const out: T[] = [];
    const left: number[] = [];
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      if (!isDrawn(d)) {
        out.push(d as T);
        strengths?.push(1);
        continue;
      }
      if (d.first ? !still : d.when && (still || e < d.when[0] || e >= d.when[1])) {
        left.push(i);
        continue;
      }
      const now = d.first === "whole" ? (d.was as T) : make(d);
      if (d.of) going.set(now, d.of);
      const strength = d.from + (d.to - d.from) * e;
      if (strength < 1) strengths ??= new Array<number>(out.length).fill(1);
      strengths?.push(strength);
      out.push(now);
    }
    if (strengths) faint[kind] = Float32Array.from(strengths);
    if (left.length) {
      let gone = 0;
      parts = parts.map((p) => {
        while (gone < left.length && left[gone] < p[kind]) gone++;
        return gone ? { ...p, [kind]: p[kind] - gone } : p;
      });
    }
    return out;
  };
  /** Its colour, given as the end has it - none, the bonds' own - where that is what it is. */
  const inked = (d: Drawn): string | undefined => {
    const to = d.mark.color;
    if (!d.was || d.was.color === to) return to;
    const [a, b] = [d.was.color ?? way.inks.line, to ?? way.inks.line];
    const now = mixed(a, b, tint);
    return now === b ? to : now;
  };
  const circle = (d: Drawn): Circle => {
    const m = d.mark as Circle;
    const r0 = (d.was as Circle | undefined)?.r ?? m.r;
    const color = inked(d);
    const w = come(d);
    return { ...m, c: { x: xAt(d.at, w), y: yAt(d.at, w) }, r: r0 + (m.r - r0) * w, ...(color === m.color ? {} : { color }) };
  };
  const shape = (d: Drawn): Poly => {
    const points = new Array<Vec2>(d.n);
    const w = come(d);
    for (let j = 0; j < d.n; j++) points[j] = { x: xAt(d.at + j, w), y: yAt(d.at + j, w) };
    const color = inked(d);
    return color === undefined ? { points } : { points, color };
  };
  const { end, wider } = way;
  const lines = drawn("lines", (d): LineSeg => {
    const m = d.mark as LineSeg;
    const w0 = d.was ? (d.was as LineSeg).widthPx * wider : m.widthPx;
    const w = come(d);
    const out: LineSeg = { x1: xAt(d.at, w), y1: yAt(d.at, w), x2: xAt(d.at + 1, w), y2: yAt(d.at + 1, w), widthPx: w0 + (m.widthPx - w0) * w };
    const color = inked(d);
    if (color !== undefined) out.color = color;
    return out;
  });
  const polys = drawn("polys", shape);
  const fills = drawn("fills", circle);
  const circles = drawn("circles", circle);
  const under = end.under || way.marks.under.length ? drawn("under", (d) => shape(d) as Under) : undefined;
  const texts = way.labels.map((l): TextItem => {
    if (!isLabel(l)) return l;
    const a = l.atom;
    const p = a.part;
    const x = still ? l.x0 : mx[p] + c[p] * a.x - s[p] * a.y * q[p] + a.rx * e;
    const y = still ? l.y0 : my[p] + s[p] * a.x + c[p] * a.y * q[p] + a.ry * e;
    const now = { ...l.text, x: x + l.dx + (l.dx1 - l.dx) * e, y: y + l.dy + (l.dy1 - l.dy) * e };
    if (!l.was || tint >= 1) return now;
    const then = inksOf(l.was, way.inks.label);
    const ink = inksOf(l.text, way.inks.label).map((c, i) => mixed(then[i] ?? then[0], c, tint));
    return { ...now, color: ink[0], ...(l.text.runs ? { runs: l.text.runs.map((r, i) => ({ ...r, color: ink[i] })) } : {}) };
  });
  let reach = end.reach;
  if (way.reach.length) {
    reach = reach.slice();
    for (const { k, was } of way.reach) {
      const to = end.reach[k];
      const on = (a: number, b: number) => a + (b - a) * e;
      reach[k] = { left1: on(was.left1, to.left1), right1: on(was.right1, to.right1), left2: on(was.left2, to.left2), right2: on(was.right2, to.right2) };
    }
  }
  const whole: Layout = { ...end, lines, polys, fills, circles, texts, reach, parts, ...(under ? { under } : {}), ...(Object.keys(faint).length ? { faint } : {}) };
  delete (whole as LaidOut).byLevel;
  if (!way.levels) return whole;
  return { ...whole, byLevel: new Map(way.levels.map(({ level, end, parts }) => [level, levelOf(whole, end, parts)])) };
}

/** What of a drawing is on one level of the page: the structures `parts` of it, by their places among its parts. */
function levelOf(whole: Layout, end: Layout, at: readonly number[]): Layout {
  const out: Layout = { ...end };
  const parts = at.map((k) => ({ ...whole.parts![k] }));
  const faint: NonNullable<Layout["faint"]> = {};
  for (const kind of [...KINDS, "texts"] as const) {
    const list = whole[kind] as readonly unknown[] | undefined;
    if (!list) continue;
    const mine: unknown[] = [];
    const strong: number[] = [];
    const strengths = kind === "texts" ? undefined : whole.faint?.[kind];
    at.forEach((k, j) => {
      for (let i = k ? whole.parts![k - 1][kind] : 0; i < whole.parts![k][kind]; i++) {
        mine.push(list[i]);
        if (strengths) strong.push(strengths[i]);
      }
      parts[j][kind] = mine.length;
    });
    (out as Record<string, unknown>)[kind] = mine;
    if (strengths && kind !== "texts") faint[kind] = Float32Array.from(strong);
  }
  return { ...out, parts, reach: whole.reach, ...(Object.keys(faint).length ? { faint } : {}) };
}
