/**
 * One structure drawn becoming another (docs/PRESENTING.md, *One thing becoming another*; docs/WORKSPACE.md, *Stacks of drawings*):
 * which atom of the one is which of the other, and the drawing at every moment between the two. What the two share is there all the
 * way and moves, turned as one. What only the first has goes first; then the letters that differ change; then what only the second has
 * comes: so no moment shows more bonds at an atom than one of the two has there, nor an O with its H and a new bond both. A double bond's
 * second line shrinks as what goes, and grows as what comes.
 *
 * Both are laid out once, where they stand, and their ink carried from there with their atoms: at the beginning the drawing is the
 * first, at the end the second, line for line. Pure: no clock, no page.
 */
import { COLORS } from "../../../theme/colors";
import { readAs } from "../chem/drawing";
import { circlePoints, labelSetOf, placeLabel, runsPlaces, type Atom as LAtom, type Bond as LBond, type Circle, type Layout, type LayoutOptions, type LineSeg, type Poly, type TextItem, type TextRun, type Under, type Vec2 } from "../../../../lib/chem/layout2d";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { aromaticForm } from "../../../../lib/chem/identity";
import { changesOf, commonAtoms, CORE_LEAST_SHARE, CORE_MOST_STEPS, fitOnto, fitted, lessChanged, matchedAtoms, morphAt, sameAtoms, unfitted, type Fit, type MatchDrawing } from "../../../../lib/layout/morph";
import { layoutAtomOf, layoutBonds } from "../layoutOptions";
import type { Atom, Bond } from "../store/types";

/** A structure, or a few, as they are drawn. */
export type Part = { atoms: readonly Atom[]; bonds: readonly Bond[] };

const drawing = (p: Part): MatchDrawing => {
  const at = new Map(p.atoms.map((a, i) => [a.id, i]));
  return {
    atoms: p.atoms.map((a) => ({ el: readAs(a), ...(a.charge ? { charge: a.charge } : {}), x: a.x, y: a.y })),
    bonds: p.bonds.flatMap((b) => (at.has(b.a) && at.has(b.b) ? [{ a: at.get(b.a)!, b: at.get(b.b)!, order: b.order }] : [])),
  };
};

/** A drawing with every bond single: which atoms are joined, and by how much not said. */
const single = (d: MatchDrawing): MatchDrawing => ({ ...d, bonds: d.bonds.map((b) => ({ ...b, order: 1 })) });

const neighbours = (d: MatchDrawing) => {
  const near: number[][] = d.atoms.map(() => []);
  for (const b of d.bonds) {
    near[b.a].push(b.b);
    near[b.b].push(b.a);
  }
  return near;
};

/** The fit of the second's atoms onto their atoms in the first. */
const fitOf = (a: MatchDrawing, b: MatchDrawing, of: readonly number[]): Fit => {
  const pairs = of.flatMap((i, j) => (i >= 0 ? [[i, j] as const] : []));
  return fitOnto(
    pairs.map(([, j]) => b.atoms[j]),
    pairs.map(([i]) => a.atoms[i]),
  );
};

/** Every bond of a drawing by its two atoms, either first: its order, one of a ring whose double bonds are drawn either way as such (lib/chem/identity `aromaticForm`). */
function ordersOf(d: MatchDrawing): Map<string, number> {
  const form = aromaticForm(d);
  return new Map(form.bonds.flatMap((b) => [[`${b.a} ${b.b}`, b.order] as const, [`${b.b} ${b.a}`, b.order] as const]));
}

/** How far from each other two atoms may lie and still be in one place, in bonds; and how many ways of laying the one drawing on the other are looked at. */
const ONE_PLACE = 0.1;
const LAID_WAYS = 8;

/**
 * Which atom of `p` each atom of `q` is as the two lie: those in one place - the one drawing moved whole, not turned, to where most are
 * - of one element, and bonded alike to another such. So a copy that was edited keeps all that was left as it was, whatever became of a
 * bond in the middle of it, and however long a chain it is. Of ways as good, the one that moves the least.
 */
function asTheyLie(p: MatchDrawing, q: MatchDrawing): number[] | null {
  const long = p.bonds.map((b) => Math.hypot(p.atoms[b.a].x - p.atoms[b.b].x, p.atoms[b.a].y - p.atoms[b.b].y)).sort((x, y) => x - y)[p.bonds.length >> 1];
  if (!long) return null;
  const off = ONE_PLACE * long;
  const ways = new Map<string, { n: number; x: number; y: number }>();
  for (const v of q.atoms)
    for (const u of p.atoms) {
      if (u.el !== v.el || u.el === "H") continue;
      const [x, y] = [v.x - u.x, v.y - u.y];
      const key = `${Math.round(x / off)} ${Math.round(y / off)}`;
      const way = ways.get(key);
      if (way) way.n++;
      else ways.set(key, { n: 1, x, y });
    }
  const far = (w: { x: number; y: number }) => Math.hypot(w.x, w.y);
  const [had, has] = [ordersOf(p), ordersOf(q)];
  const near = neighbours(q);
  let best: { of: number[]; n: number; far: number } | null = null;
  for (const w of [...ways.values()].sort((x, y) => y.n - x.n || far(x) - far(y)).slice(0, LAID_WAYS)) {
    const under = q.atoms.map((v) => p.atoms.findIndex((u) => u.el === v.el && Math.hypot(u.x + w.x - v.x, u.y + w.y - v.y) < off));
    const of = under.map((i, j) => (i >= 0 && near[j].some((k) => under[k] >= 0 && had.get(`${i} ${under[k]}`) === has.get(`${j} ${k}`)) && under.indexOf(i) === j ? i : -1));
    const n = of.filter((i) => i >= 0).length;
    if (!best || n > best.n || (n === best.n && far(w) < best.far - 1e-9)) best = { of, n, far: far(w) };
  }
  return best && best.of;
}

/**
 * Which atom of `a` each atom of `b` is, by their places in the two lists, -1 for one that `a` has none for; null where the two share
 * too little (lib/layout/morph `CORE_LEAST_SHARE` of the smaller) to become one another atom for atom. What the chemist said of them
 * comes first (`said`: the atom of `a` an atom of `b` is, by id - an atom map between the two); else Meno's match (lib/layout/morph
 * `matchedAtoms`; where that is too little, all of them, the same atoms joined alike but by other bonds - an alkyne and its alkene), or
 * what lies in one place in both (`asTheyLie`) where that is as much and changes no more bonds, nothing of it moving. And from either an atom
 * on: beside two that are one, two of one element left over are one too - the O of a C=O and of the C-OH it becomes -, those nearest one
 * another first. And where a bond is broken, or made, between two atoms both have, it is the one the reaction breaks (`asReacts`).
 */
export function atomsShared(a: Part, b: Part, said?: ReadonlyMap<number, number> | null): number[] | null {
  const [p, q] = [drawing(a), drawing(b)];
  const heavy = (d: MatchDrawing) => d.atoms.filter((x) => x.el !== "H").length;
  const least = Math.max(2, CORE_LEAST_SHARE * Math.min(heavy(p), heavy(q)));
  const enough = (of: number[] | null) => (of && of.filter((i) => i >= 0 && p.atoms[i].el !== "H").length >= least ? of : null);
  if (said?.size) {
    const at = new Map(a.atoms.map((x, i) => [x.id, i]));
    const taken = new Set<number>();
    const told = enough(
      b.atoms.map((x) => {
        const i = at.get(said.get(x.id) ?? NaN) ?? -1;
        if (i < 0 || taken.has(i)) return -1;
        taken.add(i);
        return i;
      }),
    );
    if (told) return asReacts(p, q, withLeftOver(p, q, told), told);
  }
  const many = (of: number[] | null) => of?.filter((i) => i >= 0).length ?? 0;
  const whole = (of: readonly number[]) => asReacts(p, q, withLeftOver(p, q, of));
  const changes = changesOf(p, q);
  const ofWhole = (of: readonly number[]) => changes(whole(of));
  const lying = enough(asTheyLie(p, q));
  const still = lying && whole(lying);
  if (still && many(still) === Math.min(p.atoms.length, q.atoms.length) && !changes(still)[0]) return still;
  const matched = matchedAtoms(p, q, CORE_MOST_STEPS, ofWhole);
  let moved = matched && whole(matched);
  // (joined alike but by other bonds: all of them, where they share too little else; or as many as so, where fewer bonds change - a diene
  //  in the ring it is closed into, whose double bond is between the two it had)
  if (!moved || changes(moved)[0]) {
    const [one, other] = [single(p), single(q)];
    const joined = moved ? commonAtoms(one, other, CORE_MOST_STEPS, ofWhole) : sameAtoms(one, other);
    const all = joined && whole(joined);
    if (all && (!moved || (many(all) === many(moved) && lessChanged(changes(all), changes(moved)) < 0))) moved = all;
  }
  if (!still || !moved) return still ?? moved;
  if (many(still) !== many(moved)) return many(still) > many(moved) ? still : moved;
  // (what lies still gives way only where fewer bonds change, or its atoms keep more of what they had)
  const [[a0, a1, a2], [b0, b1, b2]] = [changes(still), changes(moved)];
  return lessChanged([b0, b1, b2, 0], [a0, a1, a2, 0]) < 0 ? moved : still;
}

/** And what is left over beside those `of` that are one, of one element. */
function withLeftOver(p: MatchDrawing, q: MatchDrawing, of: readonly number[]): number[] {
  const out = [...of];
  const [nearA, nearB] = [neighbours(p), neighbours(q)];
  const fit = fitOf(p, q, out);
  const taken = new Set(out.filter((i) => i >= 0));
  for (let more = true; more; ) {
    more = false;
    const pairs: { i: number; j: number; off: number }[] = [];
    out.forEach((i0, j0) => {
      if (i0 < 0) return;
      for (const j of nearB[j0]) {
        if (out[j] >= 0) continue;
        const at = fitted(fit, q.atoms[j]);
        for (const i of nearA[i0]) if (!taken.has(i) && p.atoms[i].el === q.atoms[j].el) pairs.push({ i, j, off: Math.hypot(at.x - p.atoms[i].x, at.y - p.atoms[i].y) });
      }
    });
    for (const { i, j } of pairs.sort((x, y) => x.off - y.off)) {
      if (out[j] >= 0 || taken.has(i)) continue;
      out[j] = i;
      taken.add(i);
      more = true;
    }
  }
  return out;
}

/** The elements that part from a carbon, or join one, as another of their kind comes to it or leaves it. */
const PARTING: ReadonlySet<string> = new Set(["O", "S", "Se", "Te", "N"]);

/** Each atom's place in the first's `count`, by its place in the second (`of`), the other way round. */
const turned = (of: readonly number[], count: number): number[] => {
  const back = Array<number>(count).fill(-1);
  of.forEach((i, j) => {
    if (i >= 0) back[i] = j;
  });
  return back;
};

/**
 * `of` with each O, S or N that joined two atoms of `p`, apart in `q` with one of its element at each, as the one the reaction leaves it:
 * where most of what it was bonded to still is; else away from an acyl carbon, whose bond a nucleophile breaks - a lactone's O stays with
 * its alkyl carbon, an amide's N with the amine -; else, of two alike in that - an anhydride's, an epoxide's -, the one with nothing new
 * on it, for the other came with the nucleophile. Not one that was said (`told`), nor to one that is an atom of `p` already.
 */
function parted(p: MatchDrawing, q: MatchDrawing, of: readonly number[], told: ReadonlySet<number>): number[] {
  const out = [...of];
  const [nearA, nearB] = [neighbours(p), neighbours(q)];
  const acyl = (c: number) => p.atoms[c].el === "C" && p.bonds.some((b) => b.order === 2 && (b.a === c || b.b === c) && ["O", "S"].includes(p.atoms[b.a === c ? b.b : b.a].el));
  p.atoms.forEach((x, i) => {
    const j = out.indexOf(i);
    if (j < 0 || told.has(i) || !PARTING.has(x.el)) return;
    const ends = nearA[i].flatMap((c) => (out.includes(c) ? [{ c, near: nearB[out.indexOf(c)] }] : []));
    const stand = (k: number) => {
      const kept = ends.filter((e) => e.near.includes(k));
      return [-kept.length, kept.filter((e) => acyl(e.c)).length, nearB[k].filter((n) => out[n] < 0 && q.atoms[n].el !== "H").length];
    };
    let best = { k: j, at: stand(j) };
    for (const k of new Set(ends.flatMap((e) => e.near))) {
      if (out[k] >= 0 || q.atoms[k].el !== x.el) continue;
      const at = stand(k);
      const first = at.findIndex((n, r) => n !== best.at[r]);
      if (first >= 0 && at[first] < best.at[first]) best = { k, at };
    }
    out[j] = -1;
    out[best.k] = i;
  });
  return out;
}

/** `of` as the reaction between the two has it, whichever way it is written (`parted`), and what is left over then beside those that are one; `told`: as it was said, which stays. */
function asReacts(p: MatchDrawing, q: MatchDrawing, of: readonly number[], told: readonly number[] = []): number[] {
  const saidOf = (all: readonly number[]) => new Set(all.filter((i) => i >= 0));
  const there = parted(p, q, of, saidOf(told));
  const back = parted(q, p, turned(there, p.atoms.length), saidOf(turned(told, p.atoms.length).filter((j) => j >= 0)));
  return withLeftOver(p, q, turned(back, q.atoms.length));
}

/**
 * How a piece of the drawing is there on the way: all of it `stays`; the first's own `goes`, the second's `comes`; letters changed as
 * those go and before these come (`unwritten`, `written`); a double bond's second line that `shrinks` or `grows`; one drawn another way
 * in the second, `over` it as it is there and `under` it until then - never less than whole together; a ring's second lines that only
 * stand at its other bonds, as many always (`from`, `to`); and, of two that share too little, the one that `leaves` and the one that
 * `arrives`.
 */
type Way = "stays" | "goes" | "comes" | "unwritten" | "written" | "shrinks" | "grows" | "under" | "over" | "from" | "to" | "leaves" | "arrives";

/** The times of the way, as shares of it: what goes has gone, and what comes begins to. Between them the letters change. */
export const GONE = 0.4;
export const COMING = 0.6;
const HALF = (GONE + COMING) / 2;

const ramp = (t: number, from: number, to: number) => {
  const u = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return u * u * (3 - 2 * u);
};

function strength(way: Way, t: number): number {
  switch (way) {
    case "goes":
    case "shrinks":
      return 1 - ramp(t, 0, GONE);
    case "comes":
    case "grows":
      return ramp(t, COMING, 1);
    case "unwritten":
      return 1 - ramp(t, GONE, HALF);
    case "written":
      return ramp(t, HALF, COMING);
    case "over":
      return ramp(t, GONE, HALF);
    case "under":
      return 1 - ramp(t, HALF, COMING);
    case "from":
      return 1 - ramp(t, GONE, COMING);
    case "to":
      return ramp(t, GONE, COMING);
    case "leaves":
      return 1 - ramp(t, 0, 0.55);
    case "arrives":
      return ramp(t, 0.45, 1);
    default:
      return 1;
  }
}

/** Whose a piece is, by its places in its own drawing's lists: a bond's, an atom's (its label and its marks), of the join at an atom, or a ring's. */
type Owner = { bond: number } | { atom: number } | { join: number } | { ring: readonly number[] };

type Ink = { line: LineSeg } | { poly: Poly } | { cap: Circle } | { text: TextItem } | { fill: Under };
type Kind = "line" | "poly" | "cap" | "text" | "fill";
const kindOf = (x: Ink): Kind => Object.keys(x)[0] as Kind;

/** Something drawn, in the first (`a`), in the second (`b`) or, the same in both, in each; of a double bond's second line, the caps at its ends go with it (`of`). */
type Piece = { way: Way; a?: Side; b?: Side; ends?: { line: Piece; end: 0 | 1 } };
type Side = { ink: Ink; owner: Owner };

/** A drawing laid out where it stands, and its atoms and bonds as the layout took them. */
type Laid = { atoms: LAtom[]; bonds: LBond[]; pieces: Side[]; near: number[][] };

const ofColor = (c: string | undefined): Owner | null => {
  const m = /^of([ab])(\d+)$/.exec(c ?? "");
  return m ? (m[1] === "a" ? { atom: Number(m[2]) } : { bond: Number(m[2]) }) : null;
};

/** `part` laid out, each piece with whose it is: told by a colour of its own given to each bond and atom, and put back. */
function laidOut(part: Part, opts: LayoutOptions, zoom: number): Laid {
  const atoms = part.atoms.map((a) => layoutAtomOf(a));
  const index = new Map(atoms.map((a, i) => [a.id, i]));
  const bonds = layoutBonds(part.bonds, index);
  const layout = layoutByStructure(
    atoms.map((a, i) => ({ ...a, color: `ofa${i}` })),
    bonds.map((b, k) => ({ ...b, color: `ofb${k}` })),
    opts,
    zoom,
    structureLayouts(),
  );
  const at = new Map(atoms.map((a, i) => [`${a.x},${a.y}`, i]));
  const nearest = (p: Vec2) => {
    let best = Infinity;
    let i = 0;
    atoms.forEach((a, k) => {
      const d = Math.hypot(a.x - p.x, a.y - p.y);
      if (d < best) [best, i] = [d, k];
    });
    return i;
  };
  const near: number[][] = atoms.map(() => []);
  bonds.forEach((b) => {
    near[b.a1].push(b.a2);
    near[b.a2].push(b.a1);
  });
  // (a join is drawn in the colour its bonds share, where they share one)
  const joined = (i: number) => {
    const of = bonds.filter((b) => b.a1 === i || b.a2 === i);
    return of.length && of.every((b) => b.color === of[0].color) ? of[0].color : undefined;
  };
  const colour = (o: Owner) => ("bond" in o ? bonds[o.bond].color : "atom" in o ? atoms[o.atom].color : "join" in o ? joined(o.join) : undefined);
  const own = <T extends { color?: string }>(x: T, else_: () => Owner): [T, Owner] => {
    const o = ofColor(x.color) ?? else_();
    const { color: _, ...rest } = x;
    const c = ofColor(x.color) || !x.color ? colour(o) : x.color;
    return [{ ...rest, ...(c ? { color: c } : {}) } as T, o];
  };
  const pieces: Side[] = [];
  for (const f of layout.under ?? []) pieces.push({ ink: { fill: f }, owner: { atom: nearest(f.points[0]) } });
  for (const x of layout.lines) {
    const [line, owner] = own(x, () => ({ atom: nearest({ x: (x.x1 + x.x2) / 2, y: (x.y1 + x.y2) / 2 }) }));
    pieces.push({ ink: { line }, owner });
  }
  for (const c of layout.circles) {
    // (a ring's circle, drawn in short lines)
    const ring = (c.key ?? "").split("-").flatMap((id) => (index.has(Number(id)) ? [index.get(Number(id))!] : []));
    const owner: Owner = ring.length ? { ring } : { atom: nearest(c.c) };
    const color = "ring" in owner ? c.color && colour({ bond: bonds.findIndex((b) => ring.includes(b.a1) && ring.includes(b.a2)) }) : c.color;
    const widthPx = opts.units === "world" ? opts.lineWidthPx * zoom : opts.lineWidthPx;
    const on = circlePoints(c, ROUND);
    for (let k = 0; k < ROUND; k++) {
      const [p, q] = [on[k], on[k + 1]];
      pieces.push({ ink: { line: { x1: p.x, y1: p.y, x2: q.x, y2: q.y, widthPx, ...(color ? { color } : {}) } }, owner });
    }
  }
  for (const x of layout.polys) {
    const [poly, owner] = own(x, () => ({ join: at.get(`${x.points[0].x},${x.points[0].y}`) ?? nearest(x.points[0]) }));
    pieces.push({ ink: { poly }, owner });
  }
  for (const x of layout.fills) {
    const [cap, owner] = own(x, () => ({ join: at.get(`${x.c.x},${x.c.y}`) ?? nearest(x.c) }));
    pieces.push({ ink: { cap }, owner });
  }
  for (const x of layout.texts) {
    const [text, owner] = own(x, () => ({ atom: nearest(x) }));
    // (its atom's place among the first's atoms or the second's says nothing of the two together)
    const { atom: _atom, markOf: _markOf, ...rest } = text;
    pieces.push({ ink: { text: rest }, owner });
  }
  return { atoms, bonds, pieces, near };
}

/** How many short lines a ring's circle is drawn in. */
const ROUND = 60;

/** One structure on its way to being another: `becomingOf`. */
export type Becoming = {
  /** The atom of the first each of the second's is, by their places; null, where the two share too little and go over whole. */
  of: number[] | null;
  a: Laid;
  b: Laid;
  fit: Fit;
  /** The first's atoms' in the second (`of`, the other way round). */
  back: number[];
  pieces: Piece[];
  /** Whether nothing of it changes on the way: the two are one drawing, in one place. */
  still: boolean;
  zoom: number;
  opts: LayoutOptions;
};

/** Whether two things drawn are the same to the eye: their numbers to a millionth, everything else as it is. */
function alikeInk(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 1e-6;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return a === b;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => alikeInk(x[k], y[k]));
}

/** `a` becoming `b`, each drawn with `opts` as the page is laid out at `zoom`; `said`, as `atomsShared` takes it. */
export function becomingOf(a: Part, b: Part, opts: LayoutOptions, zoom: number, said?: ReadonlyMap<number, number> | null): Becoming {
  const of = atomsShared(a, b, said);
  const [A, B] = [laidOut(a, opts, zoom), laidOut(b, opts, zoom)];
  const middle = (l: Laid) => {
    const [xs, ys] = [l.atoms.map((p) => p.x), l.atoms.map((p) => p.y)];
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  };
  const fit = of ? fitOf(drawing(a), drawing(b), of) : fitOnto([middle(B)], [middle(A)]);
  const back = A.atoms.map(() => -1);
  of?.forEach((i, j) => i >= 0 && (back[i] = j));
  const w: Becoming = { of, a: A, b: B, fit, back, pieces: [], still: false, zoom, opts };
  w.pieces = of ? paired(w, aromaticBonds(a), aromaticBonds(b)) : [...A.pieces.map((x): Piece => ({ way: "leaves", a: x })), ...B.pieces.map((x): Piece => ({ way: "arrives", b: x }))];
  w.still = A.pieces.length === B.pieces.length && A.pieces.every((x, k) => alikeInk(x.ink, B.pieces[k].ink));
  return w;
}

/** A structure's bonds that are of a ring whose double bonds are drawn either way (`ordersOf`), by their atoms' places. */
function aromaticBonds(p: Part): (a: number, b: number) => boolean {
  const d = drawing(p);
  const orders = ordersOf(d);
  const key = (a: number, b: number) => `${Math.min(a, b)} ${Math.max(a, b)}`;
  const its = new Set(d.bonds.flatMap((b) => (orders.get(`${b.a} ${b.b}`) !== b.order ? [key(b.a, b.b)] : [])));
  return (a, b) => its.has(key(a, b));
}

/** Where each atom of each of the two stands at `u` of the way (0 to 1). */
function placesAt(w: Becoming, u: number): { a: Vec2[]; b: Vec2[] } {
  const b = w.b.atoms.map((q, j) => {
    const i = w.of?.[j] ?? -1;
    return morphAt(w.fit, i >= 0 ? w.a.atoms[i] : fitted(w.fit, q), q, u);
  });
  const a = w.a.atoms.map((p, i) => (w.back[i] >= 0 ? b[w.back[i]] : morphAt(w.fit, p, unfitted(w.fit, p), u)));
  return { a, b };
}

/** What takes a point drawn for `owner` from where its drawing stands to where it is at `u`. */
function carrier(l: Laid, to: readonly Vec2[], turn: number): (o: Owner, p: Vec2) => Vec2 {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return (o, p) => {
    if ("bond" in o) {
      // (along the bond as it is longer or shorter; across it, as far as it was)
      const b = l.bonds[o.bond];
      const [p1, p2, q1, q2] = [l.atoms[b.a1], l.atoms[b.a2], to[b.a1], to[b.a2]];
      const [dx, dy, ex, ey] = [p2.x - p1.x, p2.y - p1.y, q2.x - q1.x, q2.y - q1.y];
      const [L, M] = [Math.hypot(dx, dy), Math.hypot(ex, ey)];
      if (L < 1e-9 || M < 1e-9) return { x: q1.x + p.x - p1.x, y: q1.y + p.y - p1.y };
      const along = ((p.x - p1.x) * dx + (p.y - p1.y) * dy) / (L * L);
      const across = ((p.y - p1.y) * dx - (p.x - p1.x) * dy) / L;
      return { x: q1.x + along * ex - (across * ey) / M, y: q1.y + along * ey + (across * ex) / M };
    }
    if ("ring" in o) {
      const n = o.ring.length;
      const mid = (v: readonly Vec2[]) => ({ x: o.ring.reduce((s, i) => s + v[i].x, 0) / n, y: o.ring.reduce((s, i) => s + v[i].y, 0) / n });
      const [m, q] = [mid(l.atoms), mid(to)];
      const [x, y] = [p.x - m.x, p.y - m.y];
      return { x: q.x + cos * x - sin * y, y: q.y + sin * x + cos * y };
    }
    const i = "join" in o ? o.join : o.atom;
    const [x, y] = [p.x - l.atoms[i].x, p.y - l.atoms[i].y];
    // (letters, and the marks beside them, are upright at every moment; a join turns with its bonds)
    return "join" in o ? { x: to[i].x + cos * x - sin * y, y: to[i].y + sin * x + cos * y } : { x: to[i].x + x, y: to[i].y + y };
  };
}

/**
 * What stands on atoms of the first (`a`) or of the second (`b`) and is none of its drawing - an arrow's end, an orbital - goes along
 * with them: where a point that stands on `atoms`, by their ids, is at `u` of the way, and how far it is turned by then - on one atom as
 * the whole is, on two as the line between them. Null, where they are not all of that one.
 */
export function standsAt(w: Becoming, side: "a" | "b", u: number): (atoms: readonly number[], p: Vec2) => { at: Vec2; turn: number } | null {
  const [l, to] = [w[side], placesAt(w, u)[side]];
  const whole = side === "a" ? -angleOf(w.fit) * u : angleOf(w.fit) * (1 - u);
  return (atoms, p) => {
    const its = atoms.map((id) => l.atoms.findIndex((x) => x.id === id));
    if (!its.length || its.includes(-1)) return null;
    const mid = (v: readonly Vec2[]) => ({ x: its.reduce((s, i) => s + v[i].x, 0) / its.length, y: its.reduce((s, i) => s + v[i].y, 0) / its.length });
    const line = (v: readonly Vec2[]) => Math.atan2(v[its[1]].y - v[its[0]].y, v[its[1]].x - v[its[0]].x);
    const turn = its.length > 1 ? line(to) - line(l.atoms) : whole;
    const [m, q, cos, sin] = [mid(l.atoms), mid(to), Math.cos(turn), Math.sin(turn)];
    const [x, y] = [p.x - m.x, p.y - m.y];
    return { at: { x: q.x + cos * x - sin * y, y: q.y + sin * x + cos * y }, turn };
  };
}

/** How strong what stands on the one of the two is at `t` of the way: as what that one alone has. */
export const standsStrong = (w: Becoming, side: "a" | "b", t: number): number => strength(w.of ? (side === "a" ? "goes" : "comes") : side === "a" ? "leaves" : "arrives", t);

function carried(s: Side, at: (o: Owner, p: Vec2) => Vec2, turned: (p: Vec2) => Vec2): Ink {
  const { ink, owner } = s;
  if ("line" in ink) {
    const [p, q] = [at(owner, { x: ink.line.x1, y: ink.line.y1 }), at(owner, { x: ink.line.x2, y: ink.line.y2 })];
    return { line: { ...ink.line, x1: p.x, y1: p.y, x2: q.x, y2: q.y } };
  }
  if ("poly" in ink) return { poly: { ...ink.poly, points: ink.poly.points.map((p) => at(owner, p)) } };
  if ("cap" in ink) return { cap: { ...ink.cap, c: at(owner, ink.cap.c) } };
  if ("text" in ink) return { text: { ...ink.text, ...at(owner, ink.text) } };
  return { fill: { ...ink.fill, points: ink.fill.points.map(turned) } };
}

const lerp = (a: number, b: number, s: number) => a + (b - a) * s;
const between = (a: Vec2, b: Vec2, s: number): Vec2 => ({ x: lerp(a.x, b.x, s), y: lerp(a.y, b.y, s) });

/** A colour (#rrggbb) `s` of the way from `a` to `b`: one of the two at the ends, or where either is another kind of name. */
export function colourBetween(a: string, b: string, s: number): string {
  if (a === b || s <= 0) return a;
  if (s >= 1) return b;
  const read = (c: string) => /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c === "black" ? COLORS.bond : c === "white" ? COLORS.background : c)?.slice(1).map((x) => parseInt(x, 16));
  const [p, q] = [read(a), read(b)];
  if (!p || !q) return s < 0.5 ? a : b;
  return `#${p.map((v, i) => Math.round(lerp(v, q[i], s)).toString(16).padStart(2, "0")).join("")}`;
}

/** What is drawn alike in both, `s` of the way from how it is in the one to how it is in the other. `plain`, the colour of one that has none of its own. */
function inkBetween(a: Ink, b: Ink, s: number, plain: string): Ink {
  const colour = (p: string | undefined, q: string | undefined) => (p === q ? (p ? { color: p } : {}) : { color: colourBetween(p ?? plain, q ?? plain, s) });
  if ("line" in a && "line" in b) {
    const [p, q] = [a.line, b.line];
    return { line: { x1: lerp(p.x1, q.x1, s), y1: lerp(p.y1, q.y1, s), x2: lerp(p.x2, q.x2, s), y2: lerp(p.y2, q.y2, s), widthPx: lerp(p.widthPx, q.widthPx, s), ...colour(p.color, q.color) } };
  }
  if ("poly" in a && "poly" in b) return { poly: { points: a.poly.points.map((p, i) => between(p, b.poly.points[i], s)), ...colour(a.poly.color, b.poly.color) } };
  if ("cap" in a && "cap" in b) return { cap: { ...a.cap, c: between(a.cap.c, b.cap.c, s), r: lerp(a.cap.r, b.cap.r, s), ...colour(a.cap.color, b.cap.color) } };
  if ("text" in a && "text" in b) return { text: { ...a.text, ...between(a.text, b.text, s), fontPx: lerp(a.text.fontPx, b.text.fontPx, s), ...colour(a.text.color, b.text.color) } };
  if ("fill" in a && "fill" in b) return { fill: { points: a.fill.points.map((p, i) => between(p, b.fill.points[i], s)), color: colourBetween(a.fill.color, b.fill.color, s) } };
  return s < 0.5 ? a : b;
}

const spots = (x: Ink): Vec2[] => {
  if ("line" in x) return [{ x: x.line.x1, y: x.line.y1 }, { x: x.line.x2, y: x.line.y2 }];
  if ("poly" in x) return x.poly.points;
  if ("fill" in x) return x.fill.points;
  return ["cap" in x ? x.cap.c : x.text];
};
/** How far apart two pieces drawn alike are: the farthest of their points; of two not drawn alike, no end. */
const apart = (a: Ink, b: Ink): number => {
  const [p, q] = [spots(a), spots(b)];
  return p.length === q.length ? Math.max(...p.map((x, i) => Math.hypot(x.x - q[i].x, x.y - q[i].y))) : Infinity;
};
/** A line the other way along. */
const about = (s: Side): Side => ("line" in s.ink ? { ...s, ink: { line: { ...s.ink.line, x1: s.ink.line.x2, y1: s.ink.line.y2, x2: s.ink.line.x1, y2: s.ink.line.y1 } } } : s);

/** What says how a bond is drawn, but for its order and its colour. */
const drawnAs = (b: LBond) => [b.stereo ?? "none", b.display ?? "plain", !!b.dative, !!b.hydrogen, !!b.coordination].join(" ");
const PLAIN = "none plain false false false";

/** Each piece of the two drawings by how it is there on the way, those that are the same in both paired. */
function paired(w: Becoming, inA: (a: number, b: number) => boolean, inB: (a: number, b: number) => boolean): Piece[] {
  const { a: A, b: B, back } = w;
  const of = w.of!;
  const out: Piece[] = [];
  const end = placesAt(w, 1);
  // (compared as the second stands: the first's pieces carried there)
  const turn = -angleOf(w.fit);
  const at = carrier(A, end.a, turn);
  const there = (s: Side) => carried(s, at, (p) => rigid(w, p, 1));
  const group = (l: Laid) => {
    const g = new Map<string, Side[]>();
    for (const s of l.pieces) {
      const k = JSON.stringify(s.owner);
      g.set(k, [...(g.get(k) ?? []), s]);
    }
    return g;
  };
  const [gA, gB] = [group(A), group(B)];
  const take = (g: Map<string, Side[]>, o: Owner) => {
    const k = JSON.stringify(o);
    const its = g.get(k) ?? [];
    g.delete(k);
    return its;
  };
  const only = (its: readonly Side[], side: "a" | "b", way: Way) => its.forEach((x) => out.push(side === "a" ? { way, a: x } : { way, b: x }));
  /** Of two lists, those drawn alike and no farther apart than `most`, nearest first, paired as they stay; the rest, each its way. */
  const pairUp = (p: readonly Side[], q: readonly Side[], most: number, wayA: Way, wayB: Way) => {
    const all = p
      .flatMap((x, i) => q.flatMap((y, j) => (kindOf(x.ink) !== kindOf(y.ink) ? [] : [x, about(x)].map((v) => ({ i, j, x: v, off: apart(there(v), y.ink) })))))
      .filter((c) => c.off <= most)
      .sort((c, d) => c.off - d.off);
    const [seenA, seenB] = [new Set<number>(), new Set<number>()];
    for (const c of all) {
      if (seenA.has(c.i) || seenB.has(c.j)) continue;
      seenA.add(c.i);
      seenB.add(c.j);
      out.push({ way: "stays", a: c.x, b: q[c.j] });
    }
    only(p.filter((_, i) => !seenA.has(i)), "a", wayA);
    only(q.filter((_, j) => !seenB.has(j)), "b", wayB);
  };
  const em = w.opts.units === "world" ? w.opts.fontPx : w.opts.fontPx / w.zoom;
  const line = (w.opts.units === "world" ? w.opts.lineWidthPx : w.opts.lineWidthPx / w.zoom) / 2;

  // the bonds
  const bondsB = new Map(B.bonds.map((b, k) => [`${Math.min(b.a1, b.a2)} ${Math.max(b.a1, b.a2)}`, k]));
  A.bonds.forEach((ba, k) => {
    const [p, q] = [back[ba.a1], back[ba.a2]];
    const its = take(gA, { bond: k });
    const m = p >= 0 && q >= 0 ? bondsB.get(`${Math.min(p, q)} ${Math.max(p, q)}`) : undefined;
    if (m === undefined) return only(its, "a", "goes");
    const theirs = take(gB, { bond: m });
    const bb = B.bonds[m];
    const kind = (l: readonly Side[], x: Kind) => l.filter((s) => kindOf(s.ink) === x);
    const [la, lb] = [kind(its, "line"), kind(theirs, "line")];
    const plain = drawnAs(ba) === PLAIN && drawnAs(bb) === PLAIN && la.length === Math.max(1, ba.order) && lb.length === Math.max(1, bb.order);
    if (!plain) {
      // (drawn the same way and of as many pieces, each stays; else the one way over the other)
      const same = drawnAs(ba) === drawnAs(bb) && its.length === theirs.length;
      return pairUp(its, theirs, same ? 0.5 * Math.hypot(B.atoms[bb.a1].x - B.atoms[bb.a2].x, B.atoms[bb.a1].y - B.atoms[bb.a2].y) : -1, "under", "over");
    }
    // the lines both have, nearest first; a line more than the other has shrinks to its middle, or grows from it - but
    // in a ring drawn with its double bonds at its other bonds, goes as another comes
    const turns = ba.order !== bb.order && inA(ba.a1, ba.a2) && inB(bb.a1, bb.a2);
    const from = out.length;
    pairUp(la, lb, Infinity, turns ? "from" : "shrinks", turns ? "to" : "grows");
    const drawn = out.slice(from);
    // the caps at their ends go with them; any other, over the one the other has
    const capped = (l: readonly Side[], side: "a" | "b") => {
      const loose: Side[] = [];
      for (const c of kind(l, "cap")) {
        const spot = spots(c.ink)[0];
        const on = drawn.flatMap((d) => {
          const s = d[side];
          return s ? spots(s.ink).map((e, i) => ({ d, end: i as 0 | 1, off: Math.hypot(e.x - spot.x, e.y - spot.y) })) : [];
        }).sort((x, y) => x.off - y.off)[0];
        if (on && on.off < line * 0.01) out.push({ way: side === "a" ? "under" : "over", [side]: c, ends: { line: on.d, end: on.end } });
        else loose.push(c);
      }
      return loose;
    };
    pairUp([...capped(its, "a"), ...kind(its, "poly")], [...capped(theirs, "b"), ...kind(theirs, "poly")], line * 2, "under", "over");
  });
  // the joins, the labels and the marks at each atom
  A.atoms.forEach((_, i) => {
    const j = back[i];
    const [ja, la] = [take(gA, { join: i }), take(gA, { atom: i })];
    if (j < 0) {
      only(ja, "a", "goes");
      only(la, "a", "goes");
      return;
    }
    const jb = take(gB, { join: j });
    const alike = A.near[i].length === B.near[j].length && A.near[i].every((x) => back[x] >= 0 && B.near[j].includes(back[x]));
    pairUp(ja, jb, alike || ja.every((x) => kindOf(x.ink) === "cap") ? line * 4 : -1, "under", "over");
    const lb = take(gB, { atom: j });
    const fills = (l: readonly Side[]) => l.filter((s) => "fill" in s.ink);
    pairUp(fills(la), fills(lb), em, "under", "over");
    const rest = (l: readonly Side[]) => l.filter((s) => !("fill" in s.ink));
    const whole = (s: Side) => ("text" in s.ink ? JSON.stringify([s.ink.text.runs ?? s.ink.text.text, s.ink.text.anchorRun ?? 0, s.ink.text.stack, s.ink.text.centreSymbol, s.ink.text.beside]) : "");
    const [ta, tb] = [rest(la), rest(lb)];
    // (written alike in both, whole; else letter by letter, those both have staying)
    const [ka, kb] = [new Set(ta.map(whole)), new Set(tb.map(whole))];
    const asOne = [...ka].every((x) => kb.has(x)) && ka.size === kb.size;
    pairUp(asOne ? ta : ta.flatMap((s) => lettersOf(s, w.opts)), asOne ? tb : tb.flatMap((s) => lettersOf(s, w.opts)), 0.6 * em, "unwritten", "written");
  });
  // (a ring's circle, of a ring both have: the one over the other)
  const rings = (g: Map<string, Side[]>) => [...g.values()].flatMap((l) => l.filter((s) => "ring" in s.owner));
  const has = (l: readonly Side[], ring: readonly number[]) => l.some((s) => "ring" in s.owner && s.owner.ring.length === ring.length && s.owner.ring.every((x) => ring.includes(x)));
  const [ra, rb] = [rings(gA), rings(gB)];
  for (const s of ra) out.push({ way: has(rb, (s.owner as { ring: number[] }).ring.map((i) => back[i])) ? "under" : "goes", a: s });
  for (const s of rb) out.push({ way: has(ra, (s.owner as { ring: number[] }).ring.map((j) => of[j])) ? "over" : "comes", b: s });
  // what only the second has
  for (const l of gB.values()) only(l.filter((s) => !("ring" in s.owner)), "b", "comes");
  return out;
}

const angleOf = (f: Fit) => Math.atan2(f.sin, f.cos);

/** Where a point of the first's drawing that is no atom's is, `u` of the way, turned and moved with the whole. */
const rigid = (w: Becoming, p: Vec2, u: number) => morphAt(w.fit, p, unfitted(w.fit, p), u);

/** A label's letters, each a text of its own where it is set in the label; what is drawn of it, not set in type (a charge in its circle), none. */
function lettersOf(s: Side, opts: LayoutOptions): Side[] {
  if (!("text" in s.ink)) return [s];
  const t = s.ink.text;
  if (t.beside) return [s];
  const set = labelSetOf(opts);
  const { runs: _runs, anchorRun: _anchor, stack: _stack, centreSymbol: _centre, ...bare } = t;
  const runs: TextRun[] = t.runs ?? [{ text: t.text }];
  return placeLabel(t, t.fontPx, set).flatMap((placed, k) => {
    if (placed.mark) return [];
    const run = runs[k];
    const starts = runsPlaces([run], t.fontPx, set);
    let i = 0;
    return [...run.text].map((ch) => {
      const x = placed.x + starts[i];
      i += ch.length;
      const own: TextItem = { ...bare, x: 0, y: 0, text: ch, runs: [{ ...run, text: ch }] };
      const [zero] = placeLabel(own, t.fontPx, set);
      return { ...s, ink: { text: { ...own, x: x - zero.x, y: placed.y - zero.y } } };
    });
  });
}

/** A piece of the drawing as it is at a moment: how strong it is, and how it is there. Its bond or its atom, in the first and in the second. */
export type Drawn = { ink: Ink; strength: number; way: Way; a?: Owner; b?: Owner };

/**
 * The drawing at `t` of its way (0, the first; 1, the second), piece by piece, in one order all the way; `u`, how far its atoms have
 * come by then, as they set out and arrive gently (the caller's easing of `t`).
 */
export function drawnAt(w: Becoming, t: number, u: number): Drawn[] {
  const to = placesAt(w, u);
  const turn = angleOf(w.fit);
  const [atA, atB] = [carrier(w.a, to.a, -turn * u), carrier(w.b, to.b, turn * (1 - u))];
  const plain = w.opts.bondColor ?? COLORS.bond;
  const now = new Map<Piece, Ink>();
  const inkOf = (p: Piece): Ink => {
    const kept = now.get(p);
    if (kept) return kept;
    const a = p.a && carried(p.a, atA, (x) => rigid(w, x, u));
    const b = p.b && carried(p.b, atB, (x) => morphAt(w.fit, fitted(w.fit, x), x, u));
    let ink = a && b ? inkBetween(a, b, u, "text" in a ? (w.opts.labelColor ?? COLORS.label) : plain) : (a ?? b)!;
    if ((p.way === "shrinks" || p.way === "grows") && "line" in ink) {
      const l = ink.line;
      const [mx, my, k] = [(l.x1 + l.x2) / 2, (l.y1 + l.y2) / 2, strength(p.way, t)];
      ink = { line: { ...l, x1: lerp(mx, l.x1, k), y1: lerp(my, l.y1, k), x2: lerp(mx, l.x2, k), y2: lerp(my, l.y2, k) } };
    }
    now.set(p, ink);
    return ink;
  };
  return w.pieces.map((p) => {
    let ink = inkOf(p);
    let s = strength(p.way, t);
    if (p.ends && "cap" in ink) {
      // (at the end of its line, wherever that is, and as strong as that is)
      const l = p.ends.line;
      ink = { cap: { ...ink.cap, c: spots(inkOf(l))[p.ends.end] } };
      if (l.way !== "stays") s = strength(l.way, t);
      if (l.way === "shrinks" || l.way === "grows") s = s > 0 ? 1 : 0;
    } else if (p.way === "shrinks" || p.way === "grows") s = s > 0 ? 1 : 0;
    return { ink, strength: s, way: p.way, ...(p.a ? { a: p.a.owner } : {}), ...(p.b ? { b: p.b.owner } : {}) };
  });
}

/**
 * The drawing at a moment as the layers of the page draw it (components/Becoming2D): what is `whole`, and over nothing of it, under it,
 * what is `faint`, as strong as `growing` says of each of its parts (components/structureStrength) - every letter there is on the way in
 * `texts`, in one order always, each as strong as `strengths` has it. A fill behind the drawing is as much of its colour as it is there,
 * over `page`, the page's own. `much`, how strong all of it is.
 */
export type BecomingInk = { whole: Layout; faint: Layout; atoms: LAtom[]; growing: ReadonlyMap<number, number>; texts: TextItem[]; strengths: number[] };

export function inkAt(w: Becoming, t: number, u: number, page: string, much = 1): BecomingInk {
  const none = (): Layout => ({ lines: [], polys: [], fills: [], texts: [], circles: [], under: [], bounds: { min: { x: 0, y: 0 }, max: { x: 0, y: 0 } }, zoom: w.zoom, reach: [] });
  const whole = none();
  const byStrength = new Map<number, Layout>();
  const fills: { ink: Under; strength: number }[] = [];
  const texts: TextItem[] = [];
  const strengths: number[] = [];
  for (const { ink, strength: own } of drawnAt(w, t, u)) {
    const s = own * much;
    if ("text" in ink) {
      texts.push(ink.text);
      strengths.push(s);
      continue;
    }
    if (s <= UNSEEN) continue;
    if ("fill" in ink) {
      fills.push({ ink: ink.fill, strength: s });
      continue;
    }
    let to = whole;
    if (s < 1) {
      const k = Math.round(s * 1000) / 1000;
      if (!byStrength.has(k)) byStrength.set(k, none());
      to = byStrength.get(k)!;
    }
    if ("line" in ink) to.lines.push(ink.line);
    else if ("poly" in ink) to.polys.push(ink.poly);
    else to.fills.push(ink.cap);
  }
  whole.under = fills.sort((a, b) => a.strength - b.strength).map(({ ink, strength: s }) => ({ ...ink, color: colourBetween(page, ink.color, s) }));
  // (the strongest first: where two meet, the ink painted first is the one seen - components/structureStrength `inkOnceWhileFaint`)
  const faint = none();
  const parts: NonNullable<Layout["parts"]> = [];
  const atoms: LAtom[] = [];
  const growing = new Map<number, number>();
  for (const [s, l] of [...byStrength].sort(([a], [b]) => b - a)) {
    faint.lines.push(...l.lines);
    faint.polys.push(...l.polys);
    faint.fills.push(...l.fills);
    growing.set(atoms.length, s);
    parts.push({ atom: atoms.length, lines: faint.lines.length, polys: faint.polys.length, fills: faint.fills.length, texts: 0, under: 0, circles: 0 });
    atoms.push({ id: atoms.length, x: 0, y: 0, el: "C" } as LAtom);
  }
  faint.parts = parts;
  return { whole, faint, atoms, growing, texts, strengths };
}

/** A strength too small to be seen. */
const UNSEEN = 1 / 512;
