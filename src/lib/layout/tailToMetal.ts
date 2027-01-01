/**
 * A donor that a tetrapyrrole's own chain carries round to its metal - vitamin B12's benzimidazole on its nucleotide, a tailed haem's
 * imidazole - brought to where one long bond reaches it (metalInSquare.ts; docs/LAYOUT-2D.md, *Rings of rings*).
 *
 * The ring and all on it are laid without the metal, the chain hanging where it hangs in the free compound. It is then folded as a chemist
 * folds a chain on paper: turned half round about its single bonds, all beyond such a bond going over to its other side, every length and
 * angle as it was; two groups of an atom with four and no hand, a phosphate's P, changing places; and, where that is not enough, each angle
 * along it opened or closed alike by a few degrees. Of the ways it can lie so, the one is taken whose donor the metal's bond reaches by
 * crossing the ring once, between a link and the carbon beside it, and nothing else, the chain clear of all the rest; another group that hangs
 * in the way is turned about its bonds as well. Where there is none the chain stays as it hangs.
 */
import type { Layout2D } from "./engine";
import { dist, segmentsCross, sub, type Point } from "./geometry";
import { pointToSegment } from "./metrics";
import type { LayoutInput } from "./perceive";
import * as ownMath from "../ownMath";

/** How many of the chain's bonds, the last before the donor, and of another group's, the first from the ring, are turned. */
const TURNED_MOST = 11;
const OTHERS_TURNED = 5;
/** By how many degrees each angle along the chain is opened or closed, the least first. */
const CURLS = [0, 2, 4, 6];
/** How near, in bond lengths, the metal's bond may pass an atom, and how near two atoms not bound to each other may come. */
const PASSES = 0.3;
const APART = 0.95;
/** How far, in degrees, the bond may leave the donor off the way its own two bonds leave free (off 120 degrees from its one). */
const LEANS = 40;
/** What counts for as much as a bond length of the long bond: so many degrees of that; a degree of curl; leaving the ring other than below. */
const LEAN = 20;
const CURLED = 0.25;
const NOT_BELOW = 4;
/** How many ways of the chain are asked whether they lie clear, the best first. */
const ASKED = 300;

/** A bond a group is turned about: its end toward the ring, its other, and all beyond. */
type Bond = { from: number; to: number; beyond: readonly number[] };
/** What is done at it: turned over about it; put where another group of its atom is, that one in its place; swung about its atom by an angle. */
type Fold = { over: boolean; swap: Bond | null; swing: number };

/** A movement of the page: (x, y) to (a x + b y + e, c x + d y + f). */
type Move = readonly [a: number, b: number, c: number, d: number, e: number, f: number];
const STAY: Move = [1, 0, 0, 1, 0, 0];
const moved = ([a, b, c, d, e, f]: Move, p: Point): Point => ({ x: a * p.x + b * p.y + e, y: c * p.x + d * p.y + f });
/** `q` done first, then `p`. */
const after = (p: Move, q: Move): Move => [p[0] * q[0] + p[1] * q[2], p[0] * q[1] + p[1] * q[3], p[2] * q[0] + p[3] * q[2], p[2] * q[1] + p[3] * q[3], p[0] * q[4] + p[1] * q[5] + p[4], p[2] * q[4] + p[3] * q[5] + p[5]];
const about = (o: Point, [a, b, c, d]: readonly [number, number, number, number]): Move => [a, b, c, d, o.x - a * o.x - b * o.y, o.y - c * o.x - d * o.y];
const swung = (o: Point, angle: number): Move => {
  const [c, s] = [ownMath.cos(angle), ownMath.sin(angle)];
  return about(o, [c, -s, s, c]);
};
const mirrored = (o: Point, way: number): Move => {
  const [c, s] = [ownMath.cos(2 * way), ownMath.sin(2 * way)];
  return about(o, [c, s, s, -c]);
};
const wayOf = (from: Point, to: Point) => ownMath.atan2(to.y - from.y, to.x - from.x);

/**
 * `laid`, all of a structure but the metal's other ligands, its metal at the middle of the square, with its `donor`'s chain brought to it, or
 * null where there is no way. `ring`: the atoms of the ring and its pyrroles; `here`: all that is laid, the metal too. `touches`: each label a
 * drawing has on a line or another label, as the engine names them.
 */
export function tailToMetal(
  input: LayoutInput,
  near: readonly (readonly number[])[],
  metal: number,
  donor: number,
  ring: ReadonlySet<number>,
  laid: Layout2D,
  here: readonly number[],
  touches: (out: Layout2D) => Iterable<string>,
): Layout2D | null {
  if (input.axes?.length || input.cumulated?.length) return null;
  // (each atom's place, and each H drawn on a centre after them)
  const n = laid.x.length;
  const at: Point[] = [...laid.x.map((x, a) => ({ x, y: laid.y[a] })), ...laid.hydrogens.map((h) => h.at)];
  const withH = (atoms: readonly number[]) => [...atoms, ...laid.hydrogens.flatMap((h, i) => (atoms.includes(h.on) ? [n + i] : []))];
  const middle = at[metal];
  const present = new Set(here);
  const lines = input.bonds.filter((b) => b.a !== metal && b.b !== metal && present.has(b.a) && present.has(b.b));
  const single = new Set(lines.filter((b) => b.order === 1).flatMap((b) => [`${b.a}-${b.b}`, `${b.b}-${b.a}`]));

  /** All beyond the bond from `from` to `to`, or null where they are joined otherwise as well. */
  const beyondOf = (from: number, to: number): number[] | null => {
    const seen = new Set([to]);
    for (const a of seen)
      for (const b of near[a]) {
        if (b === metal || (a === to && b === from)) continue;
        if (b === from) return null;
        seen.add(b);
      }
    return [...seen];
  };
  /** The bond as one a group is turned about: a single one, nothing beyond it seen in depth. */
  const bondAt = (from: number, to: number): Bond | null => {
    if (!single.has(`${from}-${to}`)) return null;
    const beyond = beyondOf(from, to);
    return beyond && beyond.length > 1 && beyond.every((a) => laid.depth[a] == null) ? { from, to, beyond: withH(beyond) } : null;
  };

  // the group of the ring that carries the donor, and each other one
  const hung = [...ring].flatMap((from) =>
    near[from].flatMap((to) => {
      const beyond = to === metal || ring.has(to) ? null : beyondOf(from, to);
      return beyond ? [{ from, beyond }] : [];
    }),
  );
  const tail = hung.find((g) => g.beyond.includes(donor));
  if (!tail) return null;
  type Group = (typeof hung)[number];
  const others = hung.filter((g) => g !== tail);

  // the way along the tail to the donor, and its bonds
  const back = new Map<number, number>([[tail.beyond[0], tail.from]]);
  for (const a of back.keys()) for (const b of near[a]) if (b !== metal && b !== tail.from && !back.has(b)) back.set(b, a);
  const bonds: Bond[] = [];
  for (let to = donor; to !== tail.from; to = back.get(to)!) {
    const bond = bondAt(back.get(to)!, to);
    if (bond) bonds.unshift(bond);
  }
  bonds.splice(0, bonds.length - TURNED_MOST);
  // (at an atom with four and no hand given, each other group of its own that may change places with the chain)
  const swaps = bonds.map(({ from, to }): (Bond | null)[] => {
    if (near[from].length !== 4 || input.atoms[from].tetra || ring.has(from)) return [null];
    return [null, ...near[from].flatMap((s) => (s === to || s === back.get(from) || s === metal ? [] : [beyondOf(from, s)].flatMap((beyond) => (beyond ? [{ from, to: s, beyond: withH(beyond) }] : []))))];
  });

  /** Where a fold takes what is beyond its bond. */
  const moveOf = ({ from, to }: Bond, { over, swap, swing }: Fold): Move => {
    const o = at[from];
    const way = wayOf(o, at[to]);
    return after(swung(o, swing + (swap ? wayOf(o, at[swap.to]) - way : 0)), over ? mirrored(o, way) : STAY);
  };
  /** `from` with each fold made, the bonds from the ring outward: the last first, each then taking what is beyond it as it lies. */
  const folded = (from: readonly Point[], all: readonly Bond[], folds: readonly Fold[]): Point[] => {
    const out = [...from];
    for (let k = all.length - 1; k >= 0; k--) {
      const { swap } = folds[k];
      const move = moveOf(all[k], folds[k]);
      for (const a of all[k].beyond) out[a] = moved(move, out[a]);
      if (!swap) continue;
      const back = swung(at[swap.from], wayOf(at[swap.from], at[all[k].to]) - wayOf(at[swap.from], at[swap.to]));
      for (const a of swap.beyond) out[a] = moved(back, out[a]);
    }
    return out;
  };
  const degrees = (r: number) => (Math.abs(ownMath.atan2(ownMath.sin(r), ownMath.cos(r))) * 180) / Math.PI;

  const inRing = lines.filter((b) => ring.has(b.a) && ring.has(b.b));
  /** What the metal's bond to `d` costs by the ring alone, its donor's own neighbours at `beside`; null where it does not pass. */
  const reaches = (d: Point, beside: readonly Point[]): number | null => {
    const length = dist(middle, d);
    const [down, side] = [(middle.y - d.y) / length, Math.abs(d.x - middle.x) / length];
    const way = wayOf(d, middle);
    const out = beside.map((p) => sub(d, p));
    const lean = beside.length > 1 ? degrees(way - ownMath.atan2(out.reduce((s, p) => s + p.y, 0), out.reduce((s, p) => s + p.x, 0))) : beside.length ? Math.abs(120 - degrees(way - wayOf(d, beside[0]))) : 0;
    if (lean > LEANS) return null;
    for (const a of ring) if (pointToSegment(at[a].x, at[a].y, middle.x, middle.y, d.x, d.y) < PASSES) return null;
    if (inRing.filter((b) => segmentsCross(middle, d, at[b.a], at[b.b])).length !== 1) return null;
    return length + lean / LEAN + (down > side ? 0 : NOT_BELOW);
  };

  const beside = near[donor].filter((a) => a !== metal);
  type Way = { folds: Fold[]; cost: number };
  const ways: Way[] = [];
  const degree = Math.PI / 180;
  for (const curl of CURLS.flatMap((c) => (c ? [c, -c] : [0]))) {
    /** Every way of the bonds from the k-th on, those before it folded as `folds`, which take what is beyond them as `move`. */
    const from = (k: number, folds: readonly Fold[], move: Move, sense: number): void => {
      if (k === bonds.length) {
        const by = reaches(moved(move, at[donor]), beside.map((a) => moved(move, at[a])));
        // (as near as makes no difference: of two that cost the same, the first told)
        if (by != null) ways.push({ folds: [...folds], cost: Math.round((by + CURLED * Math.abs(curl)) * 1e6) / 1e6 });
        return;
      }
      for (const swap of swaps[k])
        for (const over of [false, true]) {
          // (all the angles opened or closed the one way round on the page, whatever is turned over before)
          const fold: Fold = { over, swap, swing: sense * curl * degree };
          from(k + 1, [...folds, fold], after(move, moveOf(bonds[k], fold)), over ? -sense : sense);
        }
    };
    from(0, [], STAY, 1);
  }
  ways.sort((p, q) => p.cost - q.cost);

  const joined = (a: number, b: number) => near[a].includes(b) || near[a].some((c) => c !== metal && near[c].includes(b));
  /** Whether a group so placed lies clear of the atoms `rest`: none nearer than two atoms may come unless it was as near before. (So no two bonds cross: of two that do, each a bond long, two ends are within 0.71.) */
  const clear = (p: readonly Point[], group: readonly number[], rest: readonly number[]): boolean =>
    !group.some((a) => rest.some((b) => a !== b && dist(p[a], p[b]) < Math.min(APART, dist(at[a], at[b]) - 1e-6) && !joined(a, b)));
  /** Whether the metal's bond passes a group's atoms and bonds. */
  const passed = (p: readonly Point[], group: readonly number[]): boolean =>
    group.every((a) => a === donor || pointToSegment(p[a].x, p[a].y, middle.x, middle.y, p[donor].x, p[donor].y) >= PASSES) &&
    !lines.some((l) => l.a !== donor && l.b !== donor && (group.includes(l.a) || group.includes(l.b)) && segmentsCross(middle, p[donor], p[l.a], p[l.b]));

  /** What folds show from behind: each atom beyond an odd number of bonds it is turned over about. */
  const behind = (all: readonly Bond[], folds: readonly Fold[]): number[] => {
    const odd = new Set<number>();
    all.forEach((b, k) => {
      if (folds[k].over) for (const a of b.beyond) if (!odd.delete(a)) odd.add(a);
    });
    return [...odd];
  };
  const drawn = (p: readonly Point[], over: ReadonlySet<number>): Layout2D => ({
    ...laid,
    x: p.slice(0, n).map((q) => q.x),
    y: p.slice(0, n).map((q) => q.y),
    wedges: laid.wedges.map((w) => (over.has(w.from) ? { ...w, stereo: w.stereo === "up" ? "down" : "up" } : w)),
    hydrogens: laid.hydrogens.map((h, i) => ({ on: h.on, at: p[n + i] })),
    ...(laid.reads ? { reads: laid.reads.map((r, a) => (dist(p[a], at[a]) > 1e-9 ? undefined : r)) } : {}),
  });
  // (of what is here alone: the metal's other ligands have no place yet)
  const touching = (out: Layout2D) => [...touches(out)].filter((k) => k.match(/\d+/g)!.every((a) => present.has(+a)));
  const long = new Set([`${metal}-${donor}`, `${donor}-${metal}`]);
  const allowed = new Set(touching(laid).filter((k) => !long.has(k.split("/")[1] ?? "")));

  /** Each other group's bonds from the ring outward, and every way of turning it over about them, the fewest first. */
  const waysOf = new Map(
    others.map((g) => {
      const own = g.beyond.flatMap((to) => near[to].flatMap((a) => (a === g.from || g.beyond.includes(a) ? [bondAt(a, to)] : [])).filter((b): b is Bond => !!b && !b.beyond.includes(g.from))).slice(0, OTHERS_TURNED);
      const all = Array.from({ length: 1 << own.length }, (_, which) => own.map((_, k): Fold => ({ over: !!(which & (1 << k)), swap: null, swing: 0 })));
      const count = (folds: readonly Fold[]) => folds.filter((f) => f.over).length;
      return [g, { own, all: all.sort((p, q) => count(p) - count(q)) }] as const;
    }),
  );
  for (const { folds } of ways.slice(0, ASKED)) {
    const hangs = folded(at, bonds, folds);
    if (!clear(hangs, tail.beyond, [...ring, ...tail.beyond]) || !passed(hangs, tail.beyond)) continue;
    const turned = new Map<Group, readonly Fold[]>();
    const place = () => others.reduce((p, g) => (turned.has(g) ? folded(p, waysOf.get(g)!.own, turned.get(g)!) : p), hangs);
    const all = () => drawn(place(), new Set([...behind(bonds, folds), ...others.flatMap((g) => (turned.has(g) ? behind(waysOf.get(g)!.own, turned.get(g)!) : []))]));
    // (each other group in the way turned the fewest times that clear it, of the ring, the chain and those that stay or are turned before)
    const free = (g: Group) => clear(hangs, g.beyond, tail.beyond) && passed(hangs, g.beyond);
    const placed = new Set<Group>(others.filter(free));
    const fits = (g: Group, q: readonly Point[]) => clear(q, g.beyond, [...ring, ...tail.beyond, ...[...placed].flatMap((h) => h.beyond)]) && passed(q, g.beyond);
    /** Turns a group the fewest times that make it fit and `also` holds. */
    const put = (g: Group, also: () => boolean): boolean => {
      const { own, all } = waysOf.get(g)!;
      placed.delete(g);
      turned.delete(g);
      const from = place();
      for (const folds of all) {
        if (!fits(g, folded(from, own, folds))) continue;
        turned.set(g, folds);
        if (also()) {
          placed.add(g);
          return true;
        }
      }
      return false;
    };
    let good = others.every((g) => placed.has(g) || put(g, () => true));
    // (and one whose label is in the way: an amide's NH2 beside the bond, its O there instead)
    const inTheWay = (g?: Group) => touching(all()).some((k) => !allowed.has(k) && (!g || k.match(/\d+/g)!.some((a) => g.beyond.includes(+a))));
    for (const g of good ? others : []) if (good && inTheWay(g)) good = put(g, () => !inTheWay(g));
    if (good && !inTheWay()) return all();
  }
  return null;
}
