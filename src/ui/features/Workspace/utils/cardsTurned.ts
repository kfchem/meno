/**
 * What of a structure lies the other way over in the one it becomes, and turns over on the way there as a card does (utils/becoming;
 * docs/PRESENTING.md, *One thing becoming another*): a group whose ends change sides turns about the bond it hangs by, a structure that
 * lies mirrored as a whole about its own long line. Told by where the atoms lie alone, never by what they are.
 *
 * What the two share is cut at its single bonds of no ring into parts that are drawn in one piece - a ring, a double bond and what is on
 * it, an atom of a chain -, each with the atoms at the other ends of the bonds it is cut at. Each part lies in the second as it lies in
 * the first, turned and moved in the plane, or as its mirror image, or as neither. Where one that lies mirrored hangs on one that does
 * not, all past the bond between them turns over about that bond, in one piece; where one that does not hangs on one that does, it turns
 * back about its own while the other turns. So nothing turns about a bond of a ring or a double bond, and a ring's atoms stay in it.
 *
 * Each card turns in space, seen from above: at half way it is on its edge. Pure: no clock, no page.
 */
import { fitOnto, fitted, morphAt, unfitted, type Fit } from "../../../../lib/layout/morph";

type P = { x: number; y: number };
type V = readonly [number, number, number];

/** A drawing as this reads it: where its atoms stand, its bonds by their places in that list, and what each atom is joined to. */
type Drawing = { atoms: readonly P[]; bonds: readonly { a1: number; a2: number; order: number; hydrogen?: boolean }[]; near: readonly (readonly number[])[] };

/** A line in the plane: a point of it, and its direction, one long. */
type Line = { at: P; along: P };

/** One card: what it hangs on - another card, or the whole of its structure (`on` -1, by the fit `fit`) -, and the line it turns about. */
type Card = {
  on: number;
  fit: number;
  /** How it lies in the second: mirrored (-1), or, hanging on one that does, not (1). */
  lies: 1 | -1;
  /** Which way round it turns: one on another card the other way than that, the least it can in all. */
  round: 1 | -1;
  /** The line, in the first and in the second. */
  a: Line;
  b: Line;
  /** The line's angle in the plane of what it hangs on, in the first, and how much more it is in the second. */
  angle: number;
  more: number;
};

/** The cards of the two, those hanging on others after them, and on which each atom is (-1: on none), of the first and of the second. */
export type Cards = { list: readonly Card[]; a: readonly number[]; b: readonly number[] };

/**
 * How far from where the mirror image has it an atom of a part may lie, in bonds, for the part to lie so - and as far, for it to lie as
 * it did. An atom of a chain, its two bonds 120 degrees apart, lies 0.67 from the one where it is the other. Of the parts of the
 * reactions in the tests of utils/becoming as Meno draws them, one that lies one way or the other is off by 0.02 at most where it is
 * drawn alike, and by 0.28 where a C=O becomes the C-OH with one more on it (its bonds 120 degrees apart, then 90); the other way it is
 * off by 0.67 or more. So far off, a bend of 150 degrees is as good as straight.
 */
export const LIES_WITHIN = 0.35;

/** How far from where another lies an atom of a group turned over may lie, in bonds, for the group to look the same so. */
const SAME_WITHIN = 0.1;

/** A structure as wide as it is long, to this share, has no long line of its own: it turns over about the one that leaves it unturned in the plane. */
const ROUND_WITHIN = 0.05;

const key = (a: number, b: number) => `${Math.min(a, b)} ${Math.max(a, b)}`;
const far = (p: P, q: P) => Math.hypot(p.x - q.x, p.y - q.y);

/** The bonds of a drawing that are of no ring, by their atoms' places. */
function ofNoRing(near: Drawing["near"]): Set<string> {
  const out = new Set<string>();
  const [seen, low] = [near.map(() => -1), near.map(() => 0)];
  let n = 0;
  near.forEach((_, start) => {
    if (seen[start] >= 0) return;
    // (depth first, by a list of its own: a chain may be longer than calls go deep)
    const path = [{ i: start, from: -1, next: 0 }];
    seen[start] = low[start] = n++;
    while (path.length) {
      const at = path[path.length - 1];
      const j = near[at.i][at.next++];
      if (j === undefined) {
        path.pop();
        if (at.from < 0) continue;
        low[at.from] = Math.min(low[at.from], low[at.i]);
        if (low[at.i] > seen[at.from]) out.add(key(at.from, at.i));
      } else if (seen[j] < 0) {
        seen[j] = low[j] = n++;
        path.push({ i: j, from: at.i, next: 0 });
      } else if (j !== at.from) low[at.i] = Math.min(low[at.i], seen[j]);
    }
  });
  return out;
}

/** A drawing's usual bond length: the middle one. */
const longOf = (d: Drawing): number => d.bonds.map((b) => far(d.atoms[b.a1], d.atoms[b.a2])).sort((x, y) => x - y)[d.bonds.length >> 1] || 1;

const lineOf = (p: P, q: P): Line => {
  const l = far(p, q) || 1;
  return { at: q, along: { x: (q.x - p.x) / l, y: (q.y - p.y) / l } };
};
/** Where `p` is by a line: along it from its point, and off it, to its left. */
const byLine = ({ at, along }: Line, p: P): P => {
  const [x, y] = [p.x - at.x, p.y - at.y];
  return { x: x * along.x + y * along.y, y: y * along.x - x * along.y };
};
const mirroredIn = (l: Line, p: P): P => {
  const { x, y } = byLine(l, p);
  return { x: l.at.x + x * l.along.x + y * l.along.y, y: l.at.y + x * l.along.y - y * l.along.x };
};

/** Points as they lie on others, pair for pair: how far off the farthest is with them turned and moved in the plane, and how far with them mirrored. */
function offs(p: readonly P[], q: readonly P[]): { plain: number; mirrored: number } {
  const off = (v: readonly P[]) => {
    const f = fitOnto(v, q);
    return Math.max(...v.map((x, i) => far(fitted(f, x), q[i])));
  };
  return { plain: off(p), mirrored: off(p.map((x) => ({ x: -x.x, y: x.y }))) };
}

/** The line a structure that lies mirrored turns over about: through the middle of its atoms `p`, the way they are longest; `q`, the same in the second. */
function longLine(p: readonly P[], q: readonly P[]): Line {
  const at = { x: p.reduce((s, v) => s + v.x, 0) / p.length, y: p.reduce((s, v) => s + v.y, 0) / p.length };
  let [xx, yy, xy] = [0, 0, 0];
  for (const v of p) {
    xx += (v.x - at.x) ** 2;
    yy += (v.y - at.y) ** 2;
    xy += (v.x - at.x) * (v.y - at.y);
  }
  let angle = Math.atan2(2 * xy, xx - yy) / 2;
  if (Math.hypot(2 * xy, xx - yy) < ROUND_WITHIN * (xx + yy)) {
    const f = fitOnto(q.map((v) => ({ x: -v.x, y: v.y })), p);
    angle = (Math.PI + Math.atan2(f.sin, f.cos)) / 2;
  }
  return { at, along: { x: Math.cos(angle), y: Math.sin(angle) } };
}

/** `on`, of each atom the card it is on, with those not told (null) as what they are joined to, the nearest. */
function withBeside(on: (number | null)[], near: Drawing["near"]): number[] {
  const out = [...on];
  let from = out.flatMap((k, j) => (k === null ? [] : [j]));
  while (from.length) from = from.flatMap((j) => near[j].flatMap((i) => (out[i] === null ? ((out[i] = out[j]), [i]) : [])));
  return out.map((k) => k ?? -1);
}

/** The atoms that are drawn in one piece, how they lie in the second (0: as well either way, or neither), whether that is neither, and the bonds to those beside. */
type Part = { its: number[]; lies: 1 | -1 | 0; neither: boolean; beside: { from: number; to: number; part: number }[] };

/** What the two share, cut into its parts. */
function partsOf(A: Drawing, B: Drawing, of: readonly number[]): Part[] {
  const orders = (d: Drawing) => new Map(d.bonds.map((b) => [key(b.a1, b.a2), b.hydrogen ? 0 : b.order]));
  const [had, has, looseA, looseB] = [orders(A), orders(B), ofNoRing(A.near), ofNoRing(B.near)];
  const cut: [number, number][] = [];
  const joined: number[][] = B.atoms.map(() => []);
  for (const [i, j] of B.bonds.map((b) => [b.a1, b.a2])) {
    const [was, is] = [key(of[i], of[j]), key(i, j)];
    if (of[i] < 0 || of[j] < 0 || !had.has(was)) continue;
    if (had.get(was) === 1 && has.get(is) === 1 && looseA.has(was) && looseB.has(is)) cut.push([i, j]);
    else {
      joined[i].push(j);
      joined[j].push(i);
    }
  }
  const partOf = B.atoms.map(() => -1);
  const parts: Part[] = [];
  of.forEach((i, j) => {
    if (i < 0 || partOf[j] >= 0) return;
    const its = [j];
    partOf[j] = parts.length;
    for (const k of its) for (const l of joined[k]) if (partOf[l] < 0) {
      partOf[l] = parts.length;
      its.push(l);
    }
    parts.push({ its, lies: 0, neither: false, beside: [] });
  });
  for (const [i, j] of cut) {
    parts[partOf[i]].beside.push({ from: i, to: j, part: partOf[j] });
    parts[partOf[j]].beside.push({ from: j, to: i, part: partOf[i] });
  }
  const [la, lb] = [longOf(A), longOf(B)];
  for (const part of parts) {
    const all = [...part.its, ...part.beside.map((x) => x.to)];
    if (all.length < 3) continue;
    const { plain, mirrored } = offs(
      all.map((j) => ({ x: B.atoms[j].x / lb, y: B.atoms[j].y / lb })),
      all.map((j) => ({ x: A.atoms[of[j]].x / la, y: A.atoms[of[j]].y / la })),
    );
    const [as, over] = [plain <= LIES_WITHIN, mirrored <= LIES_WITHIN];
    part.lies = as === over ? 0 : as ? 1 : -1;
    part.neither = !as && !over;
  }
  return parts;
}

/** What two atoms, or two bonds, of one drawing are to be told apart by, but for where they stand: what each is, and how it is drawn. */
export type Told = { atom: (i: number) => string; bond: (i: number, j: number) => string };

/**
 * A part and what hangs past it, seen from the bond `from`-`to` it hangs by, where it looks the same turned over about that bond - a phenyl,
 * an isopropyl, a CF3: which of its atoms lies where the other does then. Null, where it does not. What hangs on it in that bond's own line
 * is not asked, and stays as it is.
 */
function sameOver(parts: readonly Part[], part: number, from: number, to: number, A: Drawing, B: Drawing, of: readonly number[], a: Told, b: Told): Map<number, number> | null {
  const [l, within] = [lineOf(B.atoms[from], B.atoms[to]), SAME_WITHIN * far(B.atoms[from], B.atoms[to])];
  const out = new Map<number, number>();
  const under = (j: number, its: readonly number[]) => {
    const at = mirroredIn(l, B.atoms[j]);
    return its.find((k) => far(B.atoms[k], at) < within);
  };
  /** The parts from `p` on, away from `back`. */
  const past = (p: number, back: number): number[] => parts[p].beside.flatMap((x) => (x.part === back ? [] : [x.part, ...past(x.part, p)]));
  const alike = (its: readonly number[], theirs: readonly number[]) =>
    its.every((j) => {
      const k = under(j, theirs);
      if (k === undefined) return false;
      out.set(j, k);
      return true;
    });
  if (!alike(parts[part].its, parts[part].its)) return null;
  const beyond = parts[part].beside.filter((x) => x.to !== from);
  for (const x of beyond) {
    const other = beyond.find((y) => y.to === under(x.to, [y.to]));
    if (!other) return null;
    if (other === x) continue;
    const its = (y: typeof x) => [y.part, ...past(y.part, part)].flatMap((p) => parts[p].its);
    if (its(x).length !== its(other).length || !alike(its(x), its(other))) return null;
  }
  const stands = (j: number) => out.get(j) ?? j;
  const told = new Set([...out.values()]).size === out.size && [...out].every(([j, k]) => {
    if (j === k) return true;
    const alone = [...A.near[of[j]], ...A.near[of[k]]].every((i) => of.includes(i)) && B.near[j].every((i) => of[i] >= 0);
    return alone && b.atom(j) === b.atom(k) && a.atom(of[j]) === a.atom(of[k]) && B.near[j].every((i) => b.bond(j, i) === b.bond(k, stands(i)) && a.bond(of[j], of[i]) === a.bond(of[k], of[stands(i)]));
  });
  return told ? out : null;
}

/** One way to read what the two share, from the part that stays in the plane: its cards, on which each atom is, and which atom is which by then; whether that part lies in the second as it lay, not even turned; and how far the cards take the atoms, in bonds off the lines they turn about. */
type Read = { list: Card[]; on: Map<number, number>; of: number[]; still: boolean; off: number };

/** What a card more counts for, in bonds the atoms go: ibuprofen mirrored turns over as one, not each of its two groups by itself about a ring that looks the same. */
const CARD_COUNTS = 2;
/** How far a part may be turned in the plane and still lie as it lay, in radians. */
const AS_IT_LAY = 0.03;

/**
 * Which atom of `A` each of `B` is (`of`), what of the one turns over to become the other, and how the second lies on the first with that
 * turned over (`fitsOf`, given which atom is which and where the first's stand then). `each`, whose of several structures each of the
 * first's atoms is; `a` and `b`, what their atoms and bonds are told apart by. Null, where nothing lies the other way over. A group that
 * looks the same turned over does not turn: those of its atoms that are each other's likes change places in `of` instead. Of the ways to
 * read it - which part of a structure stays in the plane, or, all of it lying mirrored, that none does -, one where that part lies just as
 * it lay; then the one that takes the atoms the least way by the fewest cards.
 */
export function cardsOf(A: Drawing, B: Drawing, of: readonly number[], each: readonly number[] | undefined, a: Told, b: Told, fitsOf: (of: number[], a: readonly P[]) => Fit[]): { of: number[]; cards: Cards | null; fits: Fit[] } | null {
  const parts = partsOf(A, B, of);
  if (!parts.some((p) => p.lies < 0)) return null;
  const whose = (j: number) => each?.[of[j]] ?? 0;
  const many = new Map<number, number>();
  of.forEach((i, j) => i >= 0 && many.set(whose(j), (many.get(whose(j)) ?? 0) + 1));
  const now = [...of];
  const list: Card[] = [];
  const onB: (number | null)[] = of.map((i) => (i >= 0 ? -1 : null));
  const done = new Set<number>();
  for (let start = 0; start < parts.length; start++) {
    if (done.has(start)) continue;
    const whole = [start];
    done.add(start);
    for (const p of whole) for (const { part } of parts[p].beside) if (!done.has(part)) {
      done.add(part);
      whole.push(part);
    }
    if (!whole.some((p) => parts[p].lies < 0)) continue;
    const best = readBest(whole, parts, A, B, of, a, b, whose, many);
    if (!best) continue;
    const first = list.length;
    list.push(...best.list.map((c) => ({ ...c, on: c.on < 0 ? -1 : c.on + first })));
    best.on.forEach((c, j) => {
      onB[j] = c < 0 ? -1 : c + first;
      now[j] = best.of[j];
    });
  }
  const onA: (number | null)[] = A.atoms.map(() => null);
  now.forEach((i, j) => i >= 0 && (onA[i] = onB[j]));
  const cards = { list, a: withBeside(onA, A.near), b: withBeside(onB, B.near) };
  const fits = fitsOf(now, A.atoms.map((p, i) => laidOver(list, cards.a[i], p)));
  for (const c of list) hung(c, list[c.on], fits[c.fit]);
  return { of: now, cards: list.length ? cards : null, fits };
}

/** The best way to read one structure's parts joined to each other, `whole`; null, where none stays in the plane and they are not most of their structure. */
function readBest(whole: readonly number[], parts: readonly Part[], A: Drawing, B: Drawing, of: readonly number[], a: Told, b: Told, whose: (j: number) => number, many: ReadonlyMap<number, number>): Read | null {
  const atoms = whole.flatMap((p) => parts[p].its);
  const fit = whose(atoms[0]);
  const long = longOf(A);
  /** Read from `root`, which stays in the plane - lying mirrored, with its likes in each other's place (`likes`) - or, `over`, turns over with the whole. */
  const read = (root: number, over: boolean, likes: ReadonlyMap<number, number> | null): Read & { same: number[] } => {
    const mine = [...of];
    const lie = parts.map((p) => p.lies);
    const swapped = (its: ReadonlyMap<number, number>, part: number) => {
      // (what hangs on those that change places goes with them)
      const was = [...mine];
      for (const [j, k] of its) mine[k] = was[j];
      parts.forEach((p, k) => k !== part && its.has(p.its[0]) && (lie[k] = -lie[k] as Part["lies"]));
      lie[part] = -lie[part] as Part["lies"];
    };
    if (likes) swapped(likes, root);
    const list: Card[] = [];
    const put = (on: number, lies: 1 | -1, la: Line, lb: Line) => {
      const above = list[on];
      const round = above && above.a.along.x * la.along.x + above.a.along.y * la.along.y >= 0 ? (-above.round as 1 | -1) : (above?.round ?? 1);
      return list.push({ on, fit, lies, round, a: la, b: lb, angle: 0, more: 0 }) - 1;
    };
    const its = longLine(atoms.map((j) => A.atoms[of[j]]), atoms.map((j) => B.atoms[j]));
    const all = over ? put(-1, -1, its, its) : -1;
    const way: { part: number; back: number; lies: 1 | -1; card: number }[] = [{ part: root, back: -1, lies: over ? -1 : 1, card: all }];
    const on = new Map<number, number>();
    for (const { part, back, lies, card } of way) {
      for (const j of parts[part].its) on.set(j, card);
      for (const x of parts[part].beside) {
        if (x.part === back) continue;
        const alike = lie[x.part] && lie[x.part] !== lies ? sameOver(parts, x.part, x.from, x.to, A, B, mine, a, b) : null;
        if (alike) swapped(alike, x.part);
        const is = lie[x.part] || lies;
        way.push({ part: x.part, back: part, lies: is, card: is === lies ? card : put(card, is, lineOf(A.atoms[mine[x.from]], A.atoms[mine[x.to]]), lineOf(B.atoms[x.from], B.atoms[x.to])) });
      }
    }
    let off = 0;
    for (const [j, c] of on) for (let k = list[c]; k; k = list[k.on]) off += Math.abs(byLine(k.a, A.atoms[mine[j]]).y) / long;
    const ends = [...parts[root].its, ...parts[root].beside.map((x) => x.to)];
    const turned = fitOnto(ends.map((j) => B.atoms[j]), ends.map((j) => A.atoms[mine[j]]));
    return { list, on, of: mine, off, still: !over && lie[root] > 0 && Math.abs(Math.atan2(turned.sin, turned.cos)) < AS_IT_LAY, same: way.flatMap((x) => (x.card === all && parts[x.part].lies ? [x.part] : [])) };
  };
  const most = 2 * atoms.length > many.get(fit)!;
  // (another part of the same card reads as the first of it does)
  const [flat, over] = [new Set<number>(), new Set<number>()];
  let best: Read | null = null;
  const better = (x: Read, y: Read) => (x.still !== y.still ? x.still : x.off + CARD_COUNTS * x.list.length < y.off + CARD_COUNTS * y.list.length - 1e-6);
  const look = (root: number, as: Set<number>, likes: ReadonlyMap<number, number> | null) => {
    if (as.has(root)) return;
    const r = read(root, as === over, likes);
    r.same.forEach((p) => as.add(p));
    if (!best || better(r, best)) best = r;
  };
  for (const root of [...whole].sort((p, q) => parts[q].its.length - parts[p].its.length || p - q)) {
    const { lies, neither, beside } = parts[root];
    // (what lies as it did, or neither way, may be what stays in the plane, and what looks the same turned over; with one that lies mirrored
    // the whole turns over, where it is most of its structure; what lies as well either way - an end, a straight chain - says nothing)
    if (lies > 0 || neither) look(root, flat, null);
    if (lies >= 0) continue;
    if (!flat.has(root)) {
      const likes = beside.reduce<ReadonlyMap<number, number> | null>((is, x) => is ?? sameOver(parts, root, x.to, x.from, A, B, of, a, b), null);
      if (likes) look(root, flat, likes);
    }
    if (most) look(root, over, null);
  }
  return best;
}

/** Where a point of the first is with the cards turned over, on the card `on`. */
function laidOver(list: readonly Card[], on: number, p: P): P {
  let at = p;
  for (let c = list[on]; c; c = list[c.on]) at = mirroredIn(c.a, at);
  return at;
}

/** A card's line by what it hangs on: in its plane, as it is in the first and in the second. */
function hung(c: Card, on: Card | undefined, f: Fit): void {
  if (!on && c.b === c.a) {
    // (the whole's own long line lies in the second where the fit has it)
    const { x, y } = c.a.along;
    c.b = { at: unfitted(f, c.a.at), along: { x: f.cos * x + f.sin * y, y: f.cos * y - f.sin * x } };
  }
  const inPlane = (side: "a" | "b") => {
    const v = c[side].along;
    if (on) {
      const p = byLine({ ...on[side], at: { x: 0, y: 0 } }, v);
      return Math.atan2(side === "b" ? on.lies * p.y : p.y, p.x);
    }
    return side === "a" ? Math.atan2(v.y, v.x) : Math.atan2(f.sin * v.x + f.cos * v.y, f.cos * v.x - f.sin * v.y);
  };
  c.angle = inPlane("a");
  const more = inPlane("b") - c.angle;
  c.more = more - 2 * Math.PI * Math.round(more / (2 * Math.PI));
}

/** A card, or the whole of a structure, at a moment: where its line's point is, and the ways along it, across it on the card, and out of the card. */
export type Held = { at: V; along: V; across: V; out: V };

/** `p` of the one way and `q` of the other. */
const mixed = (p: number, v: V, q: number, w: V): V => [p * v[0] + q * w[0], p * v[1] + q * w[1], p * v[2] + q * w[2]];

/** Every card `u` of the way (0 to 1). */
export function heldAt({ list }: Pick<Cards, "list">, fits: readonly Fit[], u: number): Held[] {
  const out: Held[] = [];
  const [cos, sin] = [Math.cos(Math.PI * u), Math.sin(Math.PI * u)];
  for (const c of list) {
    const f = fits[c.fit];
    const turn = -Math.atan2(f.sin, f.cos) * u;
    const on: Held = out[c.on] ?? { at: [0, 0, 0], along: [Math.cos(turn), Math.sin(turn), 0], across: [-Math.sin(turn), Math.cos(turn), 0], out: [0, 0, 1] };
    const { x, y, z } = placeOn(c.on, { list }, out, f, c.a.at, c.b.at, u);
    const [p, q] = [Math.cos(c.angle + c.more * u), Math.sin(c.angle + c.more * u)];
    const [along, flat] = [mixed(p, on.along, q, on.across), mixed(-q, on.along, p, on.across)];
    out.push({ at: [x, y, z], along, across: mixed(cos, flat, c.round * sin, on.out), out: mixed(cos, on.out, -c.round * sin, flat) });
  }
  return out;
}

/** Where what stands at `p` in the first and at `q` in the second - one of them, where only that has it - is `u` of the way on the card `on`, or, on none, with the whole of its structure, by its fit `f`. */
export function placeOn(on: number, { list }: Pick<Cards, "list">, held: readonly Held[], f: Fit, p: P | null, q: P | null, u: number): P & { z: number } {
  const c = list[on];
  if (!c) return { ...morphAt(f, p ?? fitted(f, q!), q ?? unfitted(f, p!), u), z: 0 };
  const a = p ? byLine(c.a, p) : turnedTo(c, byLine(c.b, q!));
  const b = q ? turnedTo(c, byLine(c.b, q)) : a;
  const [x, y] = [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u];
  const { at, along, across } = held[on];
  return { x: at[0] + x * along[0] + y * across[0], y: at[1] + x * along[1] + y * across[1], z: at[2] + x * along[2] + y * across[2] };
}
/** On the card itself, where what is so by its line in the second is. */
const turnedTo = (c: Card, p: P): P => ({ x: p.x, y: c.lies * p.y });

/** What `v`, a way in the plane of the first (`side` a) or of the second, is to the eye by then, on the card `on`. */
export function seenOn(on: number, { list }: Cards, held: readonly Held[], side: "a" | "b", v: P): P {
  const c = list[on];
  const p = byLine({ ...c[side], at: { x: 0, y: 0 } }, v);
  const { x, y } = side === "b" ? turnedTo(c, p) : p;
  const { along, across } = held[on];
  return { x: x * along[0] + y * across[0], y: x * along[1] + y * across[1] };
}
