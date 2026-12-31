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
 * carried by its atoms: within `LEAP` of there it is the same one, within
 * `ACROSS` where it is a whole line of the same bond, whose second line goes
 * over to the other side. A bond's line that comes, its order raised, parts
 * from the nearest of its bond, and one that goes closes onto it; a wedge or
 * a bar opens from its bond's own line, and folds onto it. What else has none
 * to answer to - the strokes of a hashed bond, a ring's circle - goes with
 * its atoms and fades, out of the one or into the other (`Layout.faint`). A
 * colour goes over in its own time. At the start it is the drawing it leaves,
 * to the digit, and at the end the one it goes to.
 *
 * So also where no atom moves: a structure of the same atoms laid out again
 * and drawn otherwise. Where a label is another, though, it is the new one
 * from the first frame - what goes or comes of its letters fades where it
 * stands (utils/labelRuns) - and with it, at once, how far its bonds are cut
 * back for it: no line runs through letters.
 */
import { NOBODY, type Atom as LAtom, type Bond as LBond, type BondReach, type Circle, type Layout, type LayoutPart, type LineSeg, type Poly, type TextItem, type Under, type Vec2 } from "../../../../lib/chem/layout2d";
import type { LaidOut } from "../../../../lib/chem/layoutStructures";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { colourMix } from "../../../theme/colors";
import type { GlidePlan } from "./glide";
import { atOnce, type Steps } from "./inTurns";
import { keepsSymbol } from "./labelRuns";

/** An atom drawn elsewhere than it is, on its way: where it is drawn - and, of one that is gone, where it goes to and into which. */
export type OnWay = Vec2 & { to?: Vec2; into?: number };

/** A drawing laid out, and what it was laid out from; the atoms drawn on their way to their places, or out of the drawing, by id (`on`). */
export type LaidDrawing = { atoms: readonly LAtom[]; bonds: readonly LBond[]; layout: LaidOut; on?: ReadonlyMap<number, OnWay> };

/** How far the label of each atom of a drawing reaches, by its id. */
export type Room = ReadonlyMap<number, { x0: number; y0: number; x1: number; y1: number }>;

/** So many atoms and more on their way go so; fewer are laid out at each frame, each label and second line on the side it would have there. */
export const WAY_LEAST = 150;

/** As far as what is drawn may stand from where its atoms carry it and still be the same, seen at the other end. */
export const LEAP = 0.25 * NOMINAL_BOND_LENGTH;

/** As far as a whole line of a bond, or its cap, may go across it and still be the same: from one side of a double bond to the other. */
const ACROSS = 0.5 * NOMINAL_BOND_LENGTH;
/** What reaches along this share of its bond is one of the bond's own lines, or the shape it is drawn as: a dash, a hash and a piece of a wave are all shorter. */
const WHOLE = 0.3;

/** Over the last of its way, as much as this is of it, what is drawn back to beside letters goes: evenly in time (its root, as the way slows down by its cube - theme/motion `easeOut`). */
const SHUTS = 0.25;

const KINDS = ["lines", "polys", "fills", "circles", "under"] as const;
type Kind = (typeof KINDS)[number];
type Mark = LineSeg | Poly | Circle | Under;

/** How an atom goes: with which structure (0, none: it stays), about its middle, and what the turn leaves it to move. */
type Goes = { part: number; x: number; y: number; rx: number; ry: number };
/** One of the things drawn: as it is at the end - or was, going - its points, by where they begin in the way's lists, and how strong it is, from and to. */
type Drawn = { mark: Mark; was?: Mark; at: number; n: number; from: number; to: number; /** Going, with none to answer to: whose it is. */ of?: Of; /** It opens from its bond's line: nothing of it there at the start. */ opens?: true; /** Of a ring's circle that opens or closes with its ring: how large, from and to. */ r?: [number, number]; /** Of a label: as quick as its letters. */ quick?: true; /** Drawn back to beside letters, where no line hides the end of it: gone as it is there. */ shuts?: true };
type Label = { text: TextItem; was?: TextItem; /** How strong at the start, of what it is at the end: one coming with its atom. */ seen: number; atom: Goes; x0: number; y0: number; dx: number; dy: number; dx1: number; dy1: number };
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
  labels: (Label | TextItem)[];
  parts: LayoutPart[];
  reach: { k: number; was: BondReach }[];
  levels: { level: number; end: Layout; parts: number[] }[] | null;
  /** The line widths at the start as the end's zoom has them. */
  wider: number;
  inks: Inks;
  /** The atoms that come out of another, and those that go into one. */
  hung: Map<number, { from: Vec2; to: Vec2; into?: number }>;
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

/** `v` put to those that `all` has by `k`. */
const putBy = <K, V>(all: Map<K, V[]>, k: K, v: V) => void (all.get(k)?.push(v) ?? all.set(k, [v]));

/** The atoms of a structure of a drawing, by their places in it. */
const atomsOf = (p: LayoutPart): readonly number[] => p.its?.atoms ?? [p.atom];

/** Whose a thing drawn is: its name, and the atoms it goes with. */
type Name = number | string;
type Of = { name: Name; a: number; b: number };
/** The name of a sign beside the label of an atom: a charge's, a radical's dots. */
const signOf = (id: number) => `sign-${id}`;
/** Whose what is on its way out is: said nowhere in its drawing (`LayoutPart.whose` is the end's), and asked for where the drawing changes again meanwhile. */
const going = new WeakMap<Mark, Of>();

/** A thing drawn, whose it is, and where it is in its drawing's list. */
type Thing = { mark: Mark; of: Of; i: number };
/** The things of a kind drawn of the structures `moves`, in the drawing's order, a structure a step: those by an atom of `by`, or `without` one to answer to in the other drawing, or `weak` - all, told none of these. Nothing is made of the rest, thousands in a large one. */
function* thingsOf(d: LaidDrawing, kind: Kind, moves: ReadonlySet<number>, by: ReadonlySet<number> | null, without?: Int32Array, weak?: Float32Array): Steps<Thing[]> {
  const out: Thing[] = [];
  const list = (d.layout[kind] ?? []) as readonly Mark[];
  let [from, n] = [0, 0];
  for (const [k, p] of (d.layout.parts ?? []).entries()) {
    if (moves.has(k)) {
      const its = atomsOf(p);
      const told = kind === "lines" || kind === "polys" || kind === "fills" ? p.whose?.[kind] : undefined;
      for (let i = from; i < p[kind]; i++) {
        if (without && without[n++] >= 0 && !(weak && weak[i] < 1)) continue;
        const who = told?.[i - from] ?? NOBODY;
        const bond = who >= 0 && who < NOBODY ? d.bonds[p.its?.bonds[who] ?? -1] : undefined;
        const one = bond ? bond.a1 : who < 0 ? its[-1 - who] : who > NOBODY ? its[who - NOBODY - 1] : undefined;
        if (by && one !== undefined && !by.has(d.atoms[one].id) && !by.has(d.atoms[bond?.a2 ?? one].id)) continue;
        const mark = list[i];
        const at = one ?? nearestOf(d.atoms, its, pointsOf(kind, mark)[0]);
        const [a, b] = [d.atoms[at].id, d.atoms[bond?.a2 ?? at].id];
        out.push({ mark, i, of: (one === undefined && going.get(mark)) || { name: who > NOBODY ? signOf(a) : (kind === "circles" && (mark as Circle).key) || named(a, b), a, b } });
      }
      yield;
    }
    from = p[kind];
  }
  return out;
}
/** Of `atoms`, the one of `its` that is nearest to `q`. */
function nearestOf(atoms: readonly LAtom[], its: readonly number[], q: Vec2): number {
  let [near, one] = [Infinity, its[0]];
  for (const k of its) {
    const r = (atoms[k].x - q.x) ** 2 + (atoms[k].y - q.y) ** 2;
    if (r < near) [near, one] = [r, k];
  }
  return one;
}

const near0 = (a: number, b: number) => Math.abs(a - b) < 1e-9;
/** Whether two things drawn are the same, where they are and as they look. */
function same(kind: Kind, a: Mark, b: Mark): boolean {
  if (a === b) return true;
  if (!sameLook(kind, a, b, 1)) return false;
  if (kind === "lines") return "x1" in a && "x1" in b && Math.abs(a.x1 - b.x1) + Math.abs(a.y1 - b.y1) + Math.abs(a.x2 - b.x2) + Math.abs(a.y2 - b.y2) < 1e-9;
  if (kind === "fills" || kind === "circles") return "c" in a && "c" in b && Math.abs(a.c.x - b.c.x) + Math.abs(a.c.y - b.c.y) < 1e-9 && !a.arc === !b.arc;
  const [p, q] = [(a as Poly).points, (b as Poly).points];
  return p.length === q.length && p.every((v, k) => near0(v.x, q[k].x) && near0(v.y, q[k].y));
}

/** So many more as one of two lists has at a place are gone past there, to where they go on alike. */
const PAST = 8;
/** Which of `then` and of `now` answer to each other, the first that is alike to the first: of each its place in the other, -1 none. They are gone along side by side, and only what that leaves is looked up, the same one. */
function answering<T>(then: readonly T[], now: readonly T[], alike: (a: T, b: T) => boolean = Object.is): [Int32Array, Int32Array] {
  const [back, out] = [new Int32Array(then.length).fill(-1), new Int32Array(now.length).fill(-1)];
  const at = (i: number, j: number) => i < then.length && j < now.length && alike(then[i], now[j]);
  let [i, j] = [0, 0];
  while (i < then.length && j < now.length) {
    if (alike(then[i], now[j])) {
      back[i] = j;
      out[j++] = i++;
      continue;
    }
    let k = 1;
    while (k < PAST && !at(i + k, j) && !at(i, j + k)) k++;
    const [more, over] = [at(i + k, j), at(i, j + k)];
    if (more || !over) i += more ? k : 1;
    if (!more) j += over ? k : 1;
  }
  const left = new Map<T, number>();
  for (let n = back.indexOf(-1); n >= 0; n = back.indexOf(-1, n + 1)) left.set(then[n], n);
  for (let n = out.indexOf(-1); n >= 0; n = out.indexOf(-1, n + 1)) {
    out[n] = left.get(now[n]) ?? -1;
    if (out[n] >= 0) back[out[n]] = n;
  }
  return [back, out];
}

/**
 * The atoms by which anything drawn is another in `end` than in `was`, or
 * faint there, and those `off`, that come or go: what is drawn by the rest is
 * as the end has it, whatever goes on elsewhere in their structure - of a
 * large one all but a few, found without an object for each.
 */
function* changedIn(was: LaidDrawing, wasMoves: ReadonlySet<number>, end: LaidDrawing, endMoves: ReadonlySet<number>, off: readonly number[]): Steps<Set<number>> {
  const out = new Set(off);
  const marksOf = (d: LaidDrawing, kind: Kind, moves: ReadonlySet<number>): Mark[] =>
    ([] as Mark[]).concat(...(d.layout.parts ?? []).map((p, k) => (moves.has(k) ? ((d.layout[kind] ?? []) as Mark[]).slice(d.layout.parts![k - 1]?.[kind] ?? 0, p[kind]) : [])));
  for (const kind of KINDS) {
    const [lost, found] = answering(marksOf(was, kind, wasMoves), marksOf(end, kind, endMoves), (a, b) => same(kind, a, b));
    const others = [yield* thingsOf(was, kind, wasMoves, null, lost, was.layout.faint?.[kind]), yield* thingsOf(end, kind, endMoves, null, found)];
    for (const { of } of others.flat()) out.add(of.a).add(of.b);
  }
  return out;
}

/** Whether two things drawn are drawn alike but for where, and in what colour: as wide, of as many points. */
function alike(kind: Kind, a: Mark, b: Mark, wider: number): boolean {
  if (kind === "lines") {
    const k = ((a as LineSeg).widthPx * wider) / (b as LineSeg).widthPx;
    return k > 0.5 && k < 2;
  }
  if (kind === "polys" || kind === "under") return (a as Poly).points.length === (b as Poly).points.length;
  // (a ring's own circle, by its key, is that however far its ring has opened)
  const k = (a as Circle).key && (a as Circle).key === (b as Circle).key ? 1 : (a as Circle).r / (b as Circle).r;
  return k > 0.5 && k < 2 && !(a as Circle).arc === !(b as Circle).arc;
}

/**
 * The way from a drawing as it is drawn (`was`) to one laid out (`end`), its
 * atoms going as `plan` has them. What of the end stays where it is is taken
 * as it is.
 */
export const wayBetween = (was: LaidDrawing, end: LaidDrawing, plan: GlidePlan, inks?: Inks, room?: () => Room): LayoutWay => atOnce(wayFound(was, end, plan, inks, room));

/**
 * `was` with the atoms a stroke of the pointer laid down (`id` below 0) as
 * those the document has made of them, let go: each the new one it is drawn
 * nearest to, and drawn where it is.
 */
export function strokeMade(was: LaidDrawing, end: LaidDrawing): LaidDrawing {
  if (!was.atoms.some((a) => a.id < 0)) return was;
  const had = new Set(was.atoms.map((a) => a.id));
  const made = end.atoms.filter((a) => !had.has(a.id));
  const on = new Map(was.on ?? []);
  const atoms = was.atoms.map((a) => {
    if (a.id >= 0) return a;
    let best = -1;
    let near = 1.5 * NOMINAL_BOND_LENGTH;
    made.forEach((m, i) => {
      const d = Math.hypot(m.x - a.x, m.y - a.y);
      if (d < near) [best, near] = [i, d];
    });
    if (best < 0) return a;
    const [m] = made.splice(best, 1);
    if (near > 1e-6) on.set(m.id, { x: a.x, y: a.y });
    return { ...a, id: m.id, x: m.x, y: m.y };
  });
  return { ...was, atoms, on };
}

/**
 * The structures of `end` laid out again since `was` was, by their places
 * among its parts: each of atoms that were there, where those stood, and of
 * what came to them. Not one put elsewhere at once (a file opened, whose
 * atoms are numbered as those there were), nor one none of which was there.
 * `then`: the atoms of `was`, by their ids.
 */
function laidAgain(was: LaidDrawing, end: LaidDrawing, then: ReadonlyMap<number, LAtom>): Set<number> {
  const kept = new Set((was.layout.parts ?? []).map((p) => p.whose));
  const out = new Set<number>();
  for (const [at, p] of (end.layout.parts ?? []).entries()) {
    if (p.whose && kept.has(p.whose)) continue;
    let stood = false;
    const stands = atomsOf(p).every((k) => {
      const b = end.atoms[k];
      const a = then.get(b.id);
      if (!a) return true;
      stood = true;
      return Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;
    });
    if (stands && stood) out.add(at);
  }
  return out;
}

/** A bond that an atom hangs on: from which, over which way, how far; and how far the bond is cut back at either end, for letters. */
type Stem = { into: number; dx: number; dy: number; cut: number; cutOut: number };
/** How far along each bond its drawing reaches, from its atom `a`: least and most, as shares of it. */
type Span = { a: number; least: number; most: number };
type Spans = { get(a: number, b: number): Span | undefined };

/** The bond from the atom `into` to the atom `id`, as that hangs on it. */
function stemTo(into: number, id: number, at: ReadonlyMap<number, Vec2>, spans: Spans): Stem {
  const [a, b] = [at.get(into)!, at.get(id)!];
  const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const s = spans.get(into, id);
  const [near, far] = !s ? [0, 1] : s.a === into ? [s.least, s.most] : [1 - s.most, 1 - s.least];
  return { into, dx: (b.x - a.x) / long, dy: (b.y - a.y) / long, cut: Math.max(0, near) * long, cutOut: Math.max(0, 1 - far) * long };
}

/**
 * The atoms of `d` that are `off`, each by the bond it hangs on: found along
 * the bonds from those that are not, the nearest first. One that hangs on
 * none is not told of. And what the whole part of each hangs on (`holdsOf`).
 */
function stemsOf(d: LaidDrawing, off: ReadonlySet<number>, at: ReadonlyMap<number, Vec2>, spans: Spans): [Map<number, Stem>, Map<number, Hold>] {
  const out = new Map<number, Stem>();
  if (!off.size) return [out, new Map()];
  const beside = new Map<number, number[]>();
  for (const b of d.bonds) {
    const p = d.atoms[b.a1].id;
    const q = d.atoms[b.a2].id;
    if (!off.has(p) && !off.has(q)) continue;
    putBy(beside, p, q);
    putBy(beside, q, p);
  }
  const queue = [...beside.keys()].filter((id) => !off.has(id));
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    for (const to of beside.get(id) ?? []) {
      if (!off.has(to) || out.has(to)) continue;
      out.set(to, stemTo(id, to, at, spans));
      queue.push(to);
    }
  }
  return [out, holdsOf(d, beside, out, at, spans)];
}

/** What a part come, or gone, hangs on: one atom that stays, or the two furthest apart; and whether a bond is between those, that it lies on while it is flat - on as much of it, from `least` to `most`, as letters at its ends leave drawn. */
type Hold = { a: number; b: number; over: boolean; least: number; most: number };

/**
 * Of each atom that hangs on another (`stems`), told what is `beside` it: what
 * its whole part hangs on. An atom alone between others that no bond is
 * between is told of none: its bonds each grow out of their own.
 */
function holdsOf(d: LaidDrawing, beside: ReadonlyMap<number, readonly number[]>, stems: ReadonlyMap<number, Stem>, at: ReadonlyMap<number, Vec2>, spans: Spans): Map<number, Hold> {
  const out = new Map<number, Hold>();
  const seen = new Set<number>();
  for (const id of stems.keys()) {
    if (seen.has(id)) continue;
    const part = [id];
    const on = new Set<number>();
    seen.add(id);
    for (let i = 0; i < part.length; i++) {
      for (const to of beside.get(part[i]) ?? []) {
        if (!stems.has(to)) on.add(to);
        else if (!seen.has(to)) {
          seen.add(to);
          part.push(to);
        }
      }
    }
    const its = [...on].filter((k) => at.has(k));
    let [a, b, far] = [its[0], its[0], -1];
    for (const p of its) {
      for (const q of its) {
        const r = Math.hypot(at.get(p)!.x - at.get(q)!.x, at.get(p)!.y - at.get(q)!.y);
        if (p < q && r > far) [a, b, far] = [p, q, r];
      }
    }
    if (a == null) continue;
    const over = a === b || d.bonds.some((x) => named(d.atoms[x.a1].id, d.atoms[x.a2].id) === named(a, b));
    if (part.length < 2 && !over) continue;
    const { cut, cutOut } = stemTo(a, b, at, spans);
    const hold = { a, b, over, least: far > 0 ? cut / far : 0, most: far > 0 ? 1 - cutOut / far : 1 };
    for (const k of part) out.set(k, hold);
  }
  return out;
}

/** Where `q` lies on the line through what a part hangs on, within it, those standing at `at`: put there as they stand at `to`. */
function flatAt({ a, b, least, most }: Hold, q: Vec2, at: ReadonlyMap<number, Vec2>, to: (id: number) => Vec2): Vec2 {
  const [p, d0] = [at.get(a)!, to(a)];
  if (a === b) return { x: d0.x, y: d0.y };
  const [e, d1] = [at.get(b)!, to(b)];
  const [dx, dy] = [e.x - p.x, e.y - p.y];
  const t = Math.max(least, Math.min(most, ((q.x - p.x) * dx + (q.y - p.y) * dy) / (dx * dx + dy * dy || 1)));
  return { x: d0.x + (d1.x - d0.x) * t, y: d0.y + (d1.y - d0.y) * t };
}

/** How far it is from `p`, along (dx, dy), out of a label that reaches over `f`. */
function outOf(f: { x0: number; y0: number; x1: number; y1: number }, p: Vec2, dx: number, dy: number): number {
  const over = (d: number, least: number, most: number) => (Math.abs(d) < 1e-9 ? Infinity : (d > 0 ? most : least) / d);
  return Math.max(0, Math.min(over(dx, f.x0 - p.x, f.x1 - p.x), over(dy, f.y0 - p.y, f.y1 - p.y)));
}

/** How each bond of the structures gone through is drawn, by its name: by whole lines alone, or by one shape all along it - not said of any other. */
type Look = Map<Name, "lines" | "shape" | "strokes">;

/** From where to where along the bond from `a` to `b` `points` reach, as shares of it. */
function along(points: readonly Vec2[], a: Vec2, b: Vec2): [number, number] {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const d = dx * dx + dy * dy;
  if (!(d > 0)) return [0, 0];
  let [least, most] = [Infinity, -Infinity];
  for (const q of points) {
    const t = ((q.x - a.x) * dx + (q.y - a.y) * dy) / d;
    [least, most] = [Math.min(least, t), Math.max(most, t)];
  }
  return [least, most];
}

/** Whether two labels are one, but for where they stand and in what colour. */
function writtenAlike(a: TextItem, b: TextItem): boolean {
  const [p, q]: (readonly { text: string; sub?: unknown; mark?: unknown }[])[] = [a.runs ?? [{ text: a.text }], b.runs ?? [{ text: b.text }]];
  if ((a.anchorRun ?? 0) !== (b.anchorRun ?? 0) || a.stack !== b.stack || !a.centreSymbol !== !b.centreSymbol || p.length !== q.length) return false;
  return p.every((r, k) => r.text === q[k].text && !r.sub === !q[k].sub && (r.mark || "") === (q[k].mark || ""));
}

/** `wayBetween` in steps: for a drawing whose end is made ready ahead of being gone to. */
export function* wayFound(was: LaidDrawing, end: LaidDrawing, plan: GlidePlan, inks: Inks = { line: "", label: "" }, room?: () => Room): Steps<LayoutWay> {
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
  // (each atom where it is drawn at the start; the structures laid out with one that moves, and those drawn otherwise where they stand, alone are
  //  gone through: the rest are drawn as the end has them)
  const placeOf = new Map<number, LAtom>();
  for (const a of was.atoms) placeOf.set(a.id, a);
  const moving = laidAgain(was, end, placeOf);
  for (const [id, { x, y }] of was.on ?? []) if (placeOf.has(id)) placeOf.set(id, { ...placeOf.get(id)!, x, y });
  const ends = new Map<number, LAtom>();
  for (const a of end.atoms) ends.set(a.id, a);
  const partOf = new Map<number, number>();
  (end.layout.parts ?? []).forEach((p, at) => {
    for (const k of atomsOf(p)) {
      const { id } = end.atoms[k];
      partOf.set(id, at);
      if (goes.size && goes.get(id)?.part) moving.add(at);
    }
  });
  const wasMoving = new Set<number>();
  (was.layout.parts ?? []).forEach((p, at) => void (atomsOf(p).some((k) => moving.has(partOf.get(was.atoms[k].id) ?? -1)) && wasMoving.add(at)));
  const came = new Set(end.atoms.filter(({ id }) => !placeOf.has(id) && moving.has(partOf.get(id)!)).map((a) => a.id));
  const went = new Set(was.atoms.filter(({ id }) => !ends.has(id)).map((a) => a.id));
  /** How the atom `id` goes: one that the plan does not lead stays, told of as it is asked for. */
  const goesOf = (id: number): Goes | undefined => {
    const a = goes.has(id) ? undefined : ends.get(id);
    if (a) goes.set(id, { part: 0, x: a.x, y: a.y, rx: 0, ry: 0 });
    return goes.get(id);
  };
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
  const marks = {} as LayoutWay["marks"];
  // (one on its way is told from the same one there: the drawing changed again meanwhile, elsewhere, it goes on)
  const parts: LayoutPart[] = (end.layout.parts ?? []).map((p, at) => ({ ...p, ...(moving.has(at) && p.whose ? { whose: { ...p.whose } } : {}) }));
  let on = false;
  // (each label by its atom, and which of those there were it is)
  const atomIn = (t: TextItem, atoms: readonly LAtom[]): LAtom | undefined => atoms[t.atom ?? t.markOf ?? t.by?.atom ?? -1];
  const namesIn = (d: LaidDrawing) => d.layout.texts.map((t) => `${t.beside ? "mark" : t.by ? `by${t.by.group}` : "atom"}-${atomIn(t, d.atoms)?.id}`);
  const [kept, stood] = answering(namesIn(was), namesIn(end));
  // (the atoms whose label is another at the end, or gone, or new: what is cut back for it is so at once, as its letters are)
  const relabelled = new Set<number>();
  // (and of those the ones whose symbol is not the one there was: all of the label is there at once, or gone)
  const renamed = new Set<number>();
  if (moving.size) {
    end.layout.texts.forEach((t, j) => {
      const a = atomIn(t, end.atoms);
      const then = was.layout.texts[stood[j]];
      if (!a || (then && (then === t || writtenAlike(then, t)))) return;
      relabelled.add(a.id);
      // (letters of it go or come, whatever its bonds do: components/Labels2D)
      if (then && keepsSymbol(then, t)) on = true;
      else if (!t.beside) renamed.add(a.id);
    });
    was.layout.texts.forEach((t, i) => {
      const a = kept[i] < 0 ? atomIn(t, was.atoms) : undefined;
      if (!a) return;
      relabelled.add(a.id);
      if (!t.beside) renamed.add(a.id);
    });
  }
  // (by which atoms anything drawn is another - where the structures move, by all -, and each thing drawn by those, then and now)
  const changed = plan.parts.length || !near0(wider, 1) ? null : yield* changedIn(was, wasMoving, end, moving, [...came, ...went]);
  const isChanged = (id: number) => !changed || changed.has(id);
  const toldOf = function* (d: LaidDrawing, moves: ReadonlySet<number>): Steps<Record<Kind, Thing[]>> {
    const out = {} as Record<Kind, Thing[]>;
    for (const kind of KINDS) out[kind] = yield* thingsOf(d, kind, moves, changed);
    return out;
  };
  const [toldWas, toldEnd] = [yield* toldOf(was, wasMoving), yield* toldOf(end, moving)];
  /** How the bonds of a drawing are drawn, those by the atoms gone through; and how far along each its drawing reaches - of any other, as it is asked for. */
  const looksOf = (told: Record<Kind, Thing[]>, d: LaidDrawing, moves: ReadonlySet<number>, at: ReadonlyMap<number, LAtom>): [Look, Spans] => {
    const looks: Look = new Map();
    const spans = new Map<Name, Span | undefined>();
    const see = (kind: "lines" | "polys", { mark, of }: { mark: Mark; of: Of }) => {
      const [a, b] = [at.get(of.a), at.get(of.b)];
      if (of.a === of.b || !a || !b) return;
      const [least, most] = along(pointsOf(kind, mark), a, b);
      const s = spans.get(of.name);
      spans.set(of.name, { a: of.a, least: Math.min(least, s?.least ?? 1), most: Math.max(most, s?.most ?? 0) });
      if (most - least < WHOLE) looks.set(of.name, "strokes");
      else if (looks.get(of.name) !== "strokes") looks.set(of.name, kind === "lines" ? "lines" : "shape");
    };
    for (const kind of ["lines", "polys"] as const) for (const t of told[kind]) see(kind, t);
    const get = (a: number, b: number) => {
      const name = named(a, b);
      if (changed && !spans.has(name)) {
        spans.set(name, undefined);
        for (const kind of ["lines", "polys"] as const) for (const t of atOnce(thingsOf(d, kind, moves, new Set([a])))) if (t.of.name === name) see(kind, t);
      }
      return spans.get(name);
    };
    return [looks, { get }];
  };
  const [[looked, spanned], [looks, spans]] = [looksOf(toldWas, was, wasMoving, placeOf), looksOf(toldEnd, end, moving, ends)];
  // (what hangs on two atoms or more - a ring fused on a bond, a bridge - opens evenly out of the line through them, flat at first: each atom
  //  from its own place along it. What hangs on one:
  //  an atom that came grows out of the one it hangs on, its bond from no length, as far from it as letters at either end need; one that went
  //  goes back into the one it hung on, the same way. `hung`: from where to where. Of a structure that moves meanwhile, one that came is there,
  //  coming into view, and one that went goes with it, out of view)
  const hung: LayoutWay["hung"] = new Map();
  const [comes, holds] = stemsOf(end, came, ends, spans);
  const isFlat = (h: Hold | undefined): h is Hold => !!h && h.a !== h.b;
  const wasAt = (id: number): Vec2 => placeOf.get(id)!;
  for (const [id, stem] of [...comes]) {
    const a = ends.get(id)!;
    const hold = holds.get(id);
    if (isFlat(hold) && [hold.a, hold.b].every((k) => placeOf.has(k) && !goesOf(k)!.part)) {
      hung.set(id, { from: was.on?.get(id) ?? flatAt(hold, a, ends, wasAt), to: a });
      continue;
    }
    if (isFlat(hold)) holds.delete(id);
    const on = was.on?.get(id);
    const root = hung.get(stem.into)?.from ?? placeOf.get(stem.into);
    if (!root || goesOf(stem.into)!.part || (comes.has(stem.into) && !hung.has(stem.into))) {
      comes.delete(id);
      holds.delete(id);
      continue;
    }
    const far = stem.cut + stem.cutOut;
    const from = on ?? { x: root.x + stem.dx * far, y: root.y + stem.dy * far };
    hung.set(id, { from, to: a });
  }
  for (const [id, on] of was.on ?? []) if (ends.has(id) && placeOf.has(id) && !goesOf(id)!.part) hung.set(id, { from: on, to: ends.get(id)! });
  const [leavers, held] = stemsOf(was, went, placeOf, spanned);
  const staysAt = (id: number): Vec2 => hung.get(id)?.to ?? ends.get(id)!;
  const rooms = leavers.size && relabelled.size ? room?.() : undefined;
  /** `stem`, of a bond that goes, cut back for the letters there are at the end where it hung. */
  const cleared = (stem: Stem): Stem => {
    const f = relabelled.has(stem.into) ? rooms?.get(stem.into) : undefined;
    return f ? { ...stem, cut: Math.max(stem.cut, outOf(f, ends.get(stem.into)!, stem.dx, stem.dy)) } : stem;
  };
  for (const [id, hangsOn] of [...leavers]) {
    const stem = cleared(hangsOn);
    leavers.set(id, stem);
    const a = placeOf.get(id)!;
    const g = goesOf(stem.into);
    partOf.set(id, partOf.get(stem.into)!);
    const hold = held.get(id);
    if (isFlat(hold) && !goesOf(hold.a)!.part && !goesOf(hold.b)!.part) {
      hung.set(id, { from: a, to: flatAt(hold, a, placeOf, staysAt), into: hold.a });
      continue;
    }
    if (g?.part || isFlat(hold)) held.delete(id);
    if (g?.part) {
      const { from } = turns[g.part - 1];
      goes.set(id, { part: g.part, x: a.x - from.x, y: a.y - from.y, rx: g.rx, ry: g.ry });
      continue;
    }
    const root = hung.get(stem.into)?.to ?? ends.get(stem.into)!;
    const far = stem.cut + stem.cutOut;
    hung.set(id, { from: a, to: { x: root.x + stem.dx * far, y: root.y + stem.dy * far }, into: stem.into });
  }
  // (and one that went before, still on its way as the drawing changes again)
  for (const [id, on] of was.on ?? []) {
    if (ends.has(id) || placeOf.has(id) || on.into == null || !partOf.has(on.into)) continue;
    hung.set(id, { from: on, to: hung.get(on.into)?.to ?? on.to!, into: on.into });
    partOf.set(id, partOf.get(on.into)!);
  }
  for (const [id, h] of hung) goes.set(id, { part: 0, x: h.from.x, y: h.from.y, rx: h.to.x - h.from.x, ry: h.to.y - h.from.y });
  const hangs = (of: Of) => hung.has(of.a) || hung.has(of.b);
  /** The bond of `of` as the one of its atoms that comes or goes hangs on the other: the one that stays, or the one it is found from. */
  const stemOf = (of: Of, at: ReadonlyMap<number, Vec2>, stems: ReadonlyMap<number, Stem>): Stem | null => {
    if (stems.get(of.b)?.into === of.a) return stems.get(of.b)!;
    if (stems.get(of.a)?.into === of.b) return stems.get(of.a)!;
    const [a, b] = [hung.has(of.a), hung.has(of.b)];
    if (a === b || !at.has(of.a) || !at.has(of.b)) return null;
    const stem = stemTo(a ? of.b : of.a, a ? of.a : of.b, at, stems === leavers ? spanned : spans);
    return stems === leavers ? cleared(stem) : stem;
  };
  /** A bond of a part that opens flat, its atoms standing at `at`: how each point of it lies on its line as they are all at `to` - cut back at either end as it is, for letters. */
  const flatIn = (of: Of, at: ReadonlyMap<number, Vec2>, to: (id: number) => Vec2, leaves: boolean): ((q: Vec2) => Vec2) => {
    const [p, r] = hung.has(of.a) && !hung.has(of.b) ? [of.b, of.a] : [of.a, of.b];
    const own = stemTo(p, r, at, leaves ? spanned : spans);
    const { dx, dy, cut, cutOut } = leaves ? cleared(own) : own;
    const [a, b, a0, b0] = [at.get(p)!, at.get(r)!, to(p), to(r)];
    const long = Math.hypot(b0.x - a0.x, b0.y - a0.y);
    const [ex, ey] = long > 1e-6 ? [(b0.x - a0.x) / long, (b0.y - a0.y) / long] : [dx, dy];
    const k = Math.max(0, long - cut - cutOut) / Math.max(1e-6, Math.hypot(b.x - a.x, b.y - a.y) - cut - cutOut);
    return (q) => {
      const s = cut + Math.max(0, (q.x - a.x) * dx + (q.y - a.y) * dy - cut) * k;
      return { x: a0.x + ex * s, y: a0.y + ey * s };
    };
  };
  // (not a bond to an atom that went before, and is on its way still: that closes into the one it hung on)
  const flatOf = (of: Of, all: ReadonlyMap<number, Hold>, at: ReadonlyMap<number, LAtom>): Hold | undefined => (at.has(of.a) && at.has(of.b) ? [all.get(of.a), all.get(of.b)].find(isFlat) : undefined);
  /** Of a ring's circle, or its fill: what the part hangs on that it is a ring of - it opens and closes with that, from nothing. */
  const ringOf = (kind: Kind, m: Mark, all: ReadonlyMap<number, Hold>, at: ReadonlyMap<number, Vec2>): Hold | undefined => {
    if (!all.size || (kind !== "circles" && kind !== "under")) return undefined;
    const near = (kind === "circles" ? 1.2 : 0.3) * NOMINAL_BOND_LENGTH;
    const points = pointsOf(kind, m);
    for (const [id, hold] of all) if (points.some((q) => Math.hypot(q.x - at.get(id)!.x, q.y - at.get(id)!.y) < near)) return hold;
    return undefined;
  };
  /** Where a point `q` of what is drawn by `of`, its atoms standing at `at`, is as they are all at `to`: of a bond that an atom hangs on (`stem`), where that bond has no length. */
  const drawnIn = (of: Of, q: Vec2, at: ReadonlyMap<number, Vec2>, to: (id: number) => Vec2, stem: Stem | null): Vec2 => {
    const [a, a0] = [at.get(of.a) ?? hung.get(of.a)!.from, to(of.a)];
    if (of.a === of.b) return { x: q.x - a.x + a0.x, y: q.y - a.y + a0.y };
    const [b, b0] = [at.get(of.b) ?? hung.get(of.b)!.from, to(of.b)];
    if (stem) {
      const root = to(stem.into);
      return { x: root.x + stem.dx * stem.cut, y: root.y + stem.dy * stem.cut };
    }
    const [dx, dy, ex, ey] = [b.x - a.x, b.y - a.y, b0.x - a0.x, b0.y - a0.y];
    const d = dx * dx + dy * dy || 1;
    const [t, o] = [((q.x - a.x) * dx + (q.y - a.y) * dy) / d, ((q.y - a.y) * dx - (q.x - a.x) * dy) / d];
    return { x: a0.x + ex * t - ey * o, y: a0.y + ey * t + ex * o };
  };
  const startOf = (id: number): Vec2 => hung.get(id)?.from ?? placeOf.get(id) ?? ends.get(id)!;
  const endOf = (id: number): Vec2 => hung.get(id)?.to ?? ends.get(id) ?? placeOf.get(id)!;
  /** Whether a bond hangs on no atom, and has a length where it comes from, or goes to: it closes a ring between two that stay. */
  const spansGap = (of: Of, stem: Stem | null, to: (id: number) => Vec2) => !stem && of.a !== of.b && Math.hypot(to(of.a).x - to(of.b).x, to(of.a).y - to(of.b).y) > 1e-6;
  /** Whether what is drawn is of a bond, or a join of its atom's: it is there as long as its line is. Else it comes and goes in strength. */
  const ofLine = (kind: Kind, m: Mark, of: Of, at: ReadonlyMap<number, Vec2>) => {
    if (kind === "circles" || kind === "under") return false;
    if (of.a !== of.b) return true;
    const a = at.get(of.a);
    return kind === "fills" && !!a && Math.hypot((m as Circle).c.x - a.x, (m as Circle).c.y - a.y) < 1e-6;
  };
  /** Whether what is drawn by `of` goes back into an atom that has letters, or into one that does. */
  const besideLetters = (of: Of): boolean => {
    let stem = leavers.get(of.b) ?? leavers.get(of.a);
    while (stem && leavers.has(stem.into)) stem = leavers.get(stem.into);
    return !!stem && stem.cut > 1e-6;
  };
  const byLines = (name: Name) => looked.get(name) === "lines" && looks.get(name) === "lines";
  // (the ends of the lines on their way, by their bonds: where each is to be, or was, and which point it is - a cap there goes with it)
  type Tip = Vec2 & { k: number };
  const tips = { to: new Map<Name, Tip[]>(), from: new Map<Name, Tip[]>() };
  const tipAt = (of: Of, all: typeof tips.to, p: Vec2) => (byLines(of.name) ? all.get(of.name)?.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1e-6) : undefined);
  for (const kind of KINDS) {
    // (what is drawn at the start, by whose it is: its points, and where its atoms carry each)
    type Start = { mark: Mark; of: Of; points: readonly Vec2[]; part: number[]; ax: number[]; ay: number[]; gx: number[]; gy: number[]; strength: number; taken: boolean };
    const starts = new Map<Name, Start[]>();
    const all: Start[] = [];
    yield;
    for (const { mark, of, i } of toldWas[kind]) {
      const [a, b] = [goesOf(of.a), goesOf(of.b)];
      if (!a || !b) continue;
      const points = pointsOf(kind, mark);
      const s: Start = { mark, of, points, part: [], ax: [], ay: [], gx: [], gy: [], strength: was.layout.faint?.[kind]?.[i] ?? 1, taken: false };
      for (const q of points) {
        carry(a, b, placeOf.get(of.a), placeOf.get(of.b), q);
        const t = carried.part ? turns[carried.part - 1] : null;
        const [ax, ay] = t ? [q.x - t.from.x, q.y - t.from.y] : [q.x, q.y];
        s.part.push(carried.part);
        s.ax.push(ax);
        s.ay.push(ay);
        // (where it would come to stand)
        s.gx.push(t ? t.to.x + t.c * ax - t.s * t.k * ay + carried.rx : ax);
        s.gy.push(t ? t.to.y + t.s * ax + t.c * t.k * ay + carried.ry : ay);
      }
      all.push(s);
      putBy(starts, of.name, s);
    }
    const put = (p: number, x: number, y: number, rx: number, ry: number, sx: number, sy: number) => {
      part.push(p);
      about.push(x, y);
      rest.push(rx, ry);
      start.push(sx, sy);
    };
    /** The point `k` of `s` put as going to `q`. */
    const goTo = (s: Start, k: number, q: Vec2) => {
      const p = s.part[k];
      const t = p ? turns[p - 1] : null;
      let [ax, ay, sx, sy] = [s.ax[k], s.ay[k], s.points[k].x, s.points[k].y];
      const [a, b] = [ends.get(s.of.a), ends.get(s.of.b)];
      // (at an atom whose label is another: cut back along its bond as at the end, from the first frame)
      if (!p && a && b && a !== b && !hangs(s.of) && relabelled.has((q.x - a.x) ** 2 + (q.y - a.y) ** 2 < (q.x - b.x) ** 2 + (q.y - b.y) ** 2 ? a.id : b.id)) {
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
    const byName = new Map<Name, End[]>();
    yield;
    for (const { mark, of, i } of toldEnd[kind]) {
      const e: End = { mark, of, points: pointsOf(kind, mark), i };
      wanted.push(e);
      putBy(byName, of.name, e);
    }
    const met = new Map<End, { s: Start; first: number; way: number }>();
    for (const [name, its] of byName) {
      // (of a bond on its way in already: its own, however far it has come)
      const least = hangs(its[0].of) || typeof name === "string" && kind === "circles" ? Infinity : byLines(name) ? ACROSS : LEAP;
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
    const tipped = (all: typeof tips.to, of: Of, points: readonly Vec2[], at: number) => {
      if (kind !== "lines" || !byLines(of.name)) return;
      points.forEach((p, j) => putBy(all, of.name, { x: p.x, y: p.y, k: at + j }));
    };
    /** The point `k` of the way, once more. */
    const again = (k: number) => put(part[k], about[2 * k], about[2 * k + 1], rest[2 * k], rest[2 * k + 1], start[2 * k], start[2 * k + 1]);
    /** Whether a shape is its bond's own, and what the other drawing has for that bond a line or a shape all along it too: it folds onto it. */
    const folds = (own: Look, other: Look, { name }: Of) => kind === "polys" && own.get(name) === "shape" && (other.get(name) ?? "strokes") !== "strokes";
    /** Where `q` lies on the line of the bond of `of`. */
    const onBond = (of: Of, at: ReadonlyMap<number, LAtom>, q: Vec2): Vec2 => {
      const [a, b] = [at.get(of.a)!, at.get(of.b)!];
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const t = ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1);
      return { x: a.x + dx * t, y: a.y + dy * t };
    };
    // (a sign - a charge's, a radical's dots - goes and comes as the letters it is by do: faded where they are, as quick)
    const quick = (of: Of) => of.name === signOf(of.a) && relabelled.has(of.a) && !renamed.has(of.a);
    const lost = (of: Of) => of.a === of.b && relabelled.has(of.a) && !quick(of) && !hung.has(of.a) && !goesOf(of.a)!.part;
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
        if (stays) for (const list of [part, about, rest, start]) list.length = list === part ? at : 2 * at;
        else {
          answered.set(i, { mark, was: s.mark, at, n, from: s.strength, to: 1 });
          tipped(tips.to, of, points, at);
        }
        continue;
      }
      const ring = ringOf(kind, mark, holds, ends);
      if (ring) {
        for (const q of points) {
          const g = flatAt(ring, q, ends, startOf);
          put(0, g.x, g.y, q.x - g.x, q.y - g.y, g.x, g.y);
        }
        answered.set(i, { mark, at, n, from: 0, to: 1, ...(kind === "circles" ? { r: [0, (mark as Circle).r] } : {}) });
        continue;
      }
      // (what is drawn at an atom whose label is another, there with its letters)
      if (lost(of)) continue;
      if (hangs(of)) {
        const flat = flatOf(of, holds, ends);
        const stem = flat ? null : stemOf(of, ends, comes);
        const onLine = flat && of.a !== of.b ? flatIn(of, ends, startOf, false) : null;
        for (const q of points) {
          const g = onLine ? onLine(q) : drawnIn(of, q, ends, startOf, stem);
          put(0, g.x, g.y, q.x - g.x, q.y - g.y, g.x, g.y);
        }
        const line = ofLine(kind, mark, of, ends) && (flat ? flat.over : !spansGap(of, stem, startOf));
        answered.set(i, { mark, at, n, from: line ? 1 : 0, to: 1, ...(line ? { opens: true } : {}) });
        continue;
      }
      const opens = folds(looks, looked, of);
      const [a, b] = [goesOf(of.a)!, goesOf(of.b)!];
      for (const q of points) {
        const g = opens ? onBond(of, ends, q) : q;
        carry(a, b, ends.get(of.a), ends.get(of.b), q);
        const t = carried.part ? turns[carried.part - 1] : null;
        // (about its middle as it was: turned back from where it ends)
        const [x, y] = t ? [g.x - t.to.x - carried.rx, g.y - t.to.y - carried.ry] : [g.x, g.y];
        const [ax, ay] = t ? [t.c * x + t.s * y, t.k * (t.c * y - t.s * x)] : [x, y];
        put(carried.part, ax, ay, carried.rx + q.x - g.x, carried.ry + q.y - g.y, (t?.from.x ?? 0) + ax, (t?.from.y ?? 0) + ay);
      }
      answered.set(i, { mark, at, n, from: opens ? 1 : 0, to: 1, ...(opens ? { opens } : {}), ...(quick(of) ? { quick: true } : {}) });
    }
    // (what of the start has none to answer to: after its structure's own at the end)
    const leaves = new Map<number, Drawn[]>();
    for (const s of all) {
      if (s.taken || s.strength <= 0 || lost(s.of)) continue;
      const to = partOf.get(s.of.a) ?? partOf.get(s.of.b);
      if (to == null || !moving.has(to)) continue;
      const [a, b] = [goesOf(s.of.a)!, goesOf(s.of.b)!];
      const at = part.length;
      const n = s.points.length;
      const ring = ringOf(kind, s.mark, held, placeOf);
      if (ring || (hangs(s.of) && !byName.has(s.of.name))) {
        const flat = ring ?? flatOf(s.of, held, placeOf);
        const stem = flat ? null : stemOf(s.of, placeOf, leavers);
        const onLine = ring ? (q: Vec2) => flatAt(ring, q, placeOf, endOf) : flat && s.of.a !== s.of.b ? flatIn(s.of, placeOf, endOf, true) : null;
        for (const q of s.points) {
          const g = onLine ? onLine(q) : drawnIn(s.of, q, placeOf, endOf, stem);
          // (not in the letters that are there at once where it was: from beside them)
          const r = stem && relabelled.has(stem.into) ? startOf(stem.into) : null;
          const short = r ? Math.max(0, stem!.cut - (q.x - r.x) * stem!.dx - (q.y - r.y) * stem!.dy) : 0;
          const [x, y] = [q.x + short * (stem?.dx ?? 0), q.y + short * (stem?.dy ?? 0)];
          put(0, x, y, g.x - x, g.y - y, x, y);
        }
        const d: Drawn = { mark: s.mark, was: s.mark, at, n, from: s.strength, to: ofLine(kind, s.mark, s.of, placeOf) && (flat ? flat.over : !spansGap(s.of, stem, endOf)) ? 1 : 0, of: s.of, ...(!flat && besideLetters(s.of) ? { shuts: true } : {}), ...(ring && kind === "circles" ? { r: [(s.mark as Circle).r, 0] } : {}) };
        putBy(leaves, to, d);
        continue;
      }
      const onto = parting && byLines(s.of.name) ? nearest(byName.get(s.of.name) ?? [], (e) => (alike(kind, s.mark, e.mark, wider) ? apart(s, e.points, Infinity) : null)) : null;
      const closes = !onto && folds(looked, looks, s.of);
      const tip = kind === "fills" ? tipAt(s.of, tips.from, s.points[0]) : undefined;
      if (tip) again(tip.k);
      else if (onto) for (let j = 0; j < n; j++) goTo(s, nth(n, onto, j), onto.one.points[j]);
      else
        s.points.forEach((q, k) => {
          const g = closes ? onBond(s.of, ends, { x: s.gx[k], y: s.gy[k] }) : null;
          if (g) return goTo(s, k, g);
          carry(a, b, placeOf.get(s.of.a), placeOf.get(s.of.b), q);
          put(s.part[k], s.ax[k], s.ay[k], carried.rx, carried.ry, q.x, q.y);
        });
      const d: Drawn = { mark: onto ? onto.one.mark : s.mark, was: s.mark, at, n, from: s.strength, to: onto || closes || tip ? 1 : 0, of: s.of, ...(quick(s.of) ? { quick: true } : {}) };
      if (onto) tipped(tips.from, s.of, Array.from({ length: n }, (_, j) => s.points[nth(n, onto, j)]), at);
      putBy(leaves, to, d);
    }
    on ||= answered.size > 0 || leaves.size > 0;
    const list = (end.layout[kind] ?? []) as readonly Mark[];
    if (!answered.size && !leaves.size) {
      marks[kind] = list as Mark[];
      continue;
    }
    const own: (Drawn | Mark)[] = list.slice();
    for (const [i, d] of answered) own[i] = d;
    let [out, from]: [(Drawn | Mark)[], number] = [[], 0];
    parts.forEach((p, k) => {
      const [to, its] = [p[kind], leaves.get(k)];
      if (its) [out, from] = [out.concat(own.slice(from, to), its), to];
      p[kind] = out.length + to - from;
    });
    marks[kind] = out.concat(own.slice(from));
  }
  // (each label from where it stood by its atom to where it stands by it - or as it is set at the end, where that is on another side - and from its colour to the one it has)
  const labels = end.layout.texts.map((text, j): Label | TextItem => {
    const a = atomIn(text, end.atoms);
    if (!a || !moving.has(partOf.get(a.id) ?? -1)) return text;
    const then = was.layout.texts[stood[j]];
    const leads = !!goes.get(a.id)?.part;
    const [p, dx1, dy1] = [placeOf.get(a.id), text.x - a.x, text.y - a.y];
    let [dx, dy] = then && p ? [then.x - p.x, then.y - p.y] : [dx1, dy1];
    if (Math.hypot(dx - dx1, dy - dy1) >= LEAP || (!leads && relabelled.has(a.id))) [dx, dy] = [dx1, dy1];
    const recoloured = then && !relabelled.has(a.id) && (then.runs ?? [then]).some((_, k) => inkOf(then, k, inks.label) !== inkOf(text, k, inks.label));
    // (one of an atom that comes, or is on its way still, comes with it)
    const seen = then ? Math.min(1, (then.opacity ?? 1) / (text.opacity || 1)) : comes.has(a.id) ? 0 : 1;
    if (!leads && !recoloured && !hung.has(a.id) && seen >= 1 && Math.hypot(dx - dx1, dy - dy1) < 1e-9) return text;
    on = true;
    const from = startOf(a.id);
    return { text, ...(recoloured ? { was: then } : {}), seen, atom: goesOf(a.id)!, x0: from.x, y0: from.y, dx, dy, dx1, dy1 };
  });
  // (how far each bond's drawing reaches off its line, where that changes)
  const reached = new Map<Name, number>();
  was.bonds.forEach((b, k) => void (isChanged(was.atoms[b.a1].id) && reached.set(named(was.atoms[b.a1].id, was.atoms[b.a2].id), k)));
  const reach: LayoutWay["reach"] = [];
  end.bonds.forEach((b, k) => {
    const { id } = end.atoms[b.a1];
    const i = isChanged(id) ? reached.get(named(id, end.atoms[b.a2].id)) : undefined;
    if (i === undefined || was.atoms[was.bonds[i].a1].id !== id) return;
    const [r, to] = [was.layout.reach[i], end.layout.reach[k]];
    if (r && to && Math.abs(r.left1 - to.left1) + Math.abs(r.right1 - to.right1) + Math.abs(r.left2 - to.left2) + Math.abs(r.right2 - to.right2) > 1e-9) reach.push({ k, was: r });
  });
  const at = new Map((end.layout.parts ?? []).map((p, k) => [p.its, k]));
  const levels = end.layout.byLevel ? [...end.layout.byLevel].map(([level, l]) => ({ level, end: l, parts: (l.parts ?? []).map((p) => at.get(p.its)!) })) : null;
  return { end: end.layout, plan, marks, part: Int32Array.from(part), about: Float64Array.from(about), rest: Float64Array.from(rest), start: Float64Array.from(start), labels, parts, reach, levels, wider, inks, hung, goes: on };
}

/** The colour of each run of a label, one after the other. */
const inkOf = (t: TextItem, k: number, own: string): string => t.runs?.[k]?.color || t.color || own;
const inksOf = (t: TextItem, own: string): string[] => (t.runs ?? [t]).map((_, k) => inkOf(t, k, own));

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
  const { part, about, rest, start } = way;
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
  const xAt = (k: number): number => {
    if (still) return start[2 * k];
    const p = part[k];
    return mx[p] + c[p] * about[2 * k] - s[p] * about[2 * k + 1] * q[p] + rest[2 * k] * e;
  };
  const yAt = (k: number): number => {
    if (still) return start[2 * k + 1];
    const p = part[k];
    return my[p] + s[p] * about[2 * k] + c[p] * about[2 * k + 1] * q[p] + rest[2 * k + 1] * e;
  };
  const faint: NonNullable<Layout["faint"]> = {};
  const drawn = <T extends Mark>(kind: Kind, make: (d: Drawn) => T): T[] => {
    const list = way.marks[kind];
    let strengths: Float32Array | undefined;
    const out = new Array<T>(list.length);
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      if (!isDrawn(d)) {
        out[i] = d as T;
        continue;
      }
      out[i] = make(d);
      if (d.of) going.set(out[i], d.of);
      const strength = still && d.opens ? 0 : (d.from + (d.to - d.from) * (d.quick ? tint : e)) * (d.shuts ? Math.min(1, Math.cbrt((1 - e) / SHUTS)) : 1);
      if (strength < 1) (strengths ??= new Float32Array(list.length).fill(1))[i] = strength;
    }
    if (strengths) faint[kind] = strengths;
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
    const [r0, r1] = d.r ?? [(d.was as Circle | undefined)?.r ?? m.r, m.r];
    const color = inked(d);
    return { ...m, c: { x: xAt(d.at), y: yAt(d.at) }, r: r0 + (r1 - r0) * e, ...(color === m.color ? {} : { color }) };
  };
  const shape = (d: Drawn): Poly => {
    const points = new Array<Vec2>(d.n);
    for (let j = 0; j < d.n; j++) points[j] = { x: xAt(d.at + j), y: yAt(d.at + j) };
    const color = inked(d);
    return color === undefined ? { points } : { points, color };
  };
  const { end, wider } = way;
  const lines = drawn("lines", (d): LineSeg => {
    const m = d.mark as LineSeg;
    const w0 = d.was ? (d.was as LineSeg).widthPx * wider : m.widthPx;
    const w1 = d.to === 0 ? w0 : m.widthPx;
    const out: LineSeg = { x1: xAt(d.at), y1: yAt(d.at), x2: xAt(d.at + 1), y2: yAt(d.at + 1), widthPx: w0 + (w1 - w0) * e };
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
    const now: TextItem = { ...l.text, x: x + l.dx + (l.dx1 - l.dx) * e, y: y + l.dy + (l.dy1 - l.dy) * e };
    if (l.seen < 1) now.opacity = (l.text.opacity ?? 1) * (l.seen + (1 - l.seen) * e);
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
  const whole: Layout = { ...end, lines, polys, fills, circles, texts, reach, parts: way.parts, ...(under ? { under } : {}), ...(Object.keys(faint).length ? { faint } : {}) };
  delete (whole as LaidOut).byLevel;
  if (!way.levels) return whole;
  return { ...whole, byLevel: new Map(way.levels.map(({ level, end, parts }) => [level, levelOf(whole, end, parts)])) };
}

/** Where the atoms that come and go are drawn `e` of the way there: none, at its end. */
export function atomsOnWay(way: LayoutWay, e: number): ReadonlyMap<number, OnWay> | undefined {
  if (e >= 1 || !way.hung.size) return undefined;
  return new Map([...way.hung].map(([id, { from, to, into }]) => [id, { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, ...(into != null ? { to, into } : {}) }]));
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
