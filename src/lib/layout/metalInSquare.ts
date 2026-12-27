/**
 * A metal bound to the four N of a tetrapyrrole - a zinc porphyrin's, a haem's, a chlorophyll's, a copper phthalocyanine's - drawn as a
 * journal draws one (docs/LAYOUT-2D.md, *Rings of rings*): the ring is the square its free ring is (./tetrapyrrole), the metal at its
 * middle, its bonds to the N along the diagonals. The ring is laid out as though the metal were not there, however its bonds are drawn;
 * and what else the metal holds is laid out on its own and set on it:
 *
 * - straight up from the metal, or down, inside the square, where it has the room there: a Cl, an oxide's O, an OH;
 * - else outside the square, on a long bond that crosses the ring once, between a pyrrole and the link beside it, where it lies on nothing.
 *
 * Pure: the layout and the page's reading of the labels are the engine's, handed in.
 */
import type { Layout2D } from "./engine";
import { dir, dist, rotate, segmentsCross, sub, type Point } from "./geometry";
import { pointToSegment } from "./metrics";
import { partInput } from "./partInput";
import { METAL_BOND, perceive, type LayoutInput } from "./perceive";
import { metalOfTetrapyrrole, nsMiddle } from "./tetrapyrrole";
import * as ownMath from "../ownMath";

/** The sides of the square, by angle, in the order a ligand takes them: up, down, left and right. */
const SIDES = [90, 270, 180, 0].map((d) => (d * Math.PI) / 180);

/**
 * How far a long bond stands off the way to the link of the side it leaves by, in degrees, the first first where they serve alike: at 11.4 it
 * crosses the bond from the link to the pyrrole at its middle, at 16 it passes a phenyl on the link and the pyrrole's carbon alike.
 */
const OFF_LINK = [11.4, 16];

/** How far what stands on that link - a phenyl, a mesityl - is turned aside about it, in degrees, where the bond would pass it nearer than `PASSES`. */
const TURNED_ASIDE = 2;

/** How long a long bond may be, from the least that clears the ring, and the steps it is tried in. */
const [SHORTEST, LONGEST, STEP] = [2.6, 14, 0.1];

/** How far an atom of a ligand outside the square is kept from the rest, and how far a long bond from an atom it passes, in bond lengths. */
const APART = 1.1;
const PASSES = 0.3;

/** What counts for as much as so many bond lengths of a long bond: the ligand not across from the other. */
const NOT_ACROSS = 5;

/** A ligand of the metal but its ring: its atoms, those bound to the metal, it laid out alone with the metal, and whether it holds a square of its own (an oxide between two irons, each in its porphyrin). */
type Ligand = { atoms: number[]; donors: number[]; alone: Layout2D; square: boolean };

/** Where a ligand goes: the way of its bond and its length, and the way it lies as though its bond went there. */
type Pose = { way: number; length: number; lies: number };

const offLine = (p: Point, a: Point, b: Point): number => pointToSegment(p.x, p.y, a.x, a.y, b.x, b.y);

/** The atoms joined to `from` by bonds, none of them by a bond that `cut` says. */
function reached(near: readonly (readonly number[])[], from: number, cut: (a: number, b: number) => boolean): number[] {
  const seen = new Set([from]);
  for (const a of seen) for (const b of near[a]) if (!cut(a, b)) seen.add(b);
  return [...seen].sort((p, q) => p - q);
}

/** Drawings of parts of a structure of `n` atoms put together: each part's atoms, and where each of its points goes. */
function together(n: number, parts: readonly { out: Layout2D; atoms: readonly number[]; to: (p: Point, a: number) => Point }[]): Layout2D {
  const all: Layout2D = {
    x: new Array<number>(n).fill(0),
    y: new Array<number>(n).fill(0),
    depth: new Array<number | null>(n).fill(null),
    solid: new Array<boolean>(n).fill(false),
    bold: [],
    toward: [],
    dashed: [],
    wedges: [],
    hydrogens: [],
  };
  for (const { out, atoms, to } of parts) {
    const own = (a: number) => (a < 0 ? a : atoms[a]);
    const pair = ([a, b]: [number, number]): [number, number] => [own(a), own(b)];
    atoms.forEach((a, i) => {
      ({ x: all.x[a], y: all.y[a] } = to({ x: out.x[i], y: out.y[i] }, a));
      [all.depth[a], all.solid[a]] = [out.depth[i], out.solid[i]];
      if (out.marked?.[i]) (all.marked ??= new Array<boolean>(n).fill(false))[a] = true;
      if (out.reads?.[i]) (all.reads ??= new Array(n).fill(undefined))[a] = out.reads[i];
    });
    all.bold.push(...out.bold.map(pair));
    all.toward.push(...out.toward.map(pair));
    all.dashed.push(...out.dashed.map(pair));
    if (out.wavy) (all.wavy ??= []).push(...out.wavy.map(pair));
    all.wedges.push(...out.wedges.map((w) => ({ ...w, from: own(w.from), to: own(w.to) })));
    all.hydrogens.push(...out.hydrogens.map((h) => ({ on: own(h.on), at: to(h.at, own(h.on)) })));
    if (out.notFlat) all.notFlat ??= out.notFlat;
  }
  return all;
}

/**
 * `input` laid out with a tetrapyrrole's metal at the middle of its square, or null where it has none so bound. `layOut` lays out a
 * structure (engine `layout2D`); `touching` says which labels of a drawing the page would draw on a line or on another label, a place
 * each - by the atoms' places in the input.
 */
export function metalInSquare(input: LayoutInput, layOut: (part: LayoutInput) => Layout2D, touching: (out: Layout2D) => Iterable<string>): Layout2D | null {
  const found = metalOfTetrapyrrole(input);
  if (!found) return null;
  const { metal, ns, links } = found;
  const n = input.atoms.length;
  const near = input.atoms.map(() => [] as number[]);
  for (const { a, b } of input.bonds) {
    near[a].push(b);
    near[b].push(a);
  }
  const past = (a: number, b: number) => a === metal || b === metal;
  // (every other thing the metal holds, each apart; one the ring itself holds as well - a strap's donor - stays where the ring's drawing has it)
  const bound = near[metal].filter((a) => !ns.includes(a));
  const ofRing = new Set(reached(near, ns[0], past));
  const ligands: Ligand[] = [];
  const taken = new Set([metal]);
  for (const donor of bound) {
    if (ofRing.has(donor) || taken.has(donor)) continue;
    const atoms = reached(near, donor, past);
    atoms.forEach((a) => taken.add(a));
    const part = partInput(input, [metal, ...atoms]);
    ligands.push({ atoms, donors: bound.filter((a) => atoms.includes(a)), alone: layOut(part), square: !!metalOfTetrapyrrole(part) });
  }
  // the lighter first, above; of two as light, the one listed first
  ligands.sort((p, q) => p.atoms.length - q.atoms.length || p.atoms[0] - q.atoms[0]);
  const rest = input.atoms.flatMap((_, a) => (taken.has(a) ? [] : [a]));
  const without = layOut(partInput(input, rest));
  const base = together(n, [{ out: without, atoms: rest, to: (p) => p }]);
  const at = (out: Layout2D) => (a: number): Point => ({ x: out.x[a], y: out.y[a] });
  const middle = nsMiddle(ns, at(base));
  const wayTo = (p: Point) => ownMath.atan2(p.y - middle.y, p.x - middle.x);
  const off = (p: number, q: number) => Math.abs(ownMath.atan2(ownMath.sin(p - q), ownMath.cos(p - q)));
  // (each side by the link on it, nearest that way: a ring that stands a little turned has its sides turned with it)
  const sides = SIDES.map((way) => links.map((link) => ({ link, way: wayTo(at(base)(link)) })).sort((p, q) => off(p.way, way) - off(q.way, way))[0]);
  // (and what stands on each link and on nothing else of the ring: a phenyl)
  const onLink = new Map(
    links.map((link) => {
      const own = near[link].flatMap((a) => {
        const atoms = reached(near, a, (p, q) => past(p, q) || (p === a && q === link));
        return atoms.includes(link) ? [] : atoms;
      });
      return [link, new Set(own)] as const;
    }),
  );

  /** What is turned aside about its link, by how much. */
  const aside = new Map<number, number>();
  const ringTo = (turns: ReadonlyMap<number, number>) => (p: Point, a: number): Point => {
    for (const [link, turn] of turns) {
      if (!onLink.get(link)!.has(a)) continue;
      const pivot = at(base)(link);
      const q = rotate(sub(p, pivot), turn);
      return { x: pivot.x + q.x, y: pivot.y + q.y };
    }
    return p;
  };
  /** Where each point of a ligand's own drawing goes, posed so. */
  const posed = ({ atoms, donors, alone }: Ligand, { way, length, lies }: Pose) => {
    const from = { x: alone.x[0], y: alone.y[0] };
    const places = donors.map((d) => sub({ x: alone.x[atoms.indexOf(d) + 1], y: alone.y[atoms.indexOf(d) + 1] }, from));
    const toward = { x: places.reduce((s, p) => s + p.x, 0) / places.length, y: places.reduce((s, p) => s + p.y, 0) / places.length };
    const own = ownMath.atan2(toward.y, toward.x);
    const far = ownMath.hypot(toward.x, toward.y);
    const [u, v] = [dir(way), dir(lies)];
    return (p: Point): Point => {
      const r = rotate(sub(p, from), lies - own);
      return { x: middle.x + r.x + length * u.x - far * v.x, y: middle.y + r.y + length * u.y - far * v.y };
    };
  };
  const drawnWith = (set: readonly { ligand: Ligand; pose: Pose }[]): Layout2D => {
    const all = together(n, [
      { out: without, atoms: rest, to: ringTo(aside) },
      ...set.map(({ ligand, pose }) => ({ out: ligand.alone, atoms: [metal, ...ligand.atoms], to: posed(ligand, pose) })),
    ]);
    [all.x[metal], all.y[metal], all.depth[metal], all.solid[metal]] = [middle.x, middle.y, null, false];
    return all;
  };

  const ringAtoms = [...ofRing].filter((a) => !taken.has(a));
  const set: { ligand: Ligand; pose: Pose }[] = [];
  const bare = new Set(touching(drawnWith([])));
  const place = (ligand: Ligand, where: "inside" | "outside"): Pose | null => {
    const other = set[0]?.pose;
    const across = (way: number) => !other || off(way, other.way) > (150 * Math.PI) / 180;
    // what it must lie clear of: the ring and all on it, and the ligand set before it
    const others = [...ringAtoms, ...set.flatMap((s) => s.ligand.atoms)];
    const theirs = new Set(others);
    const lines = input.bonds.filter((b) => theirs.has(b.a) && theirs.has(b.b));
    const mine = new Set(ligand.atoms);
    const ownLines = input.bonds.filter((b) => mine.has(b.a) && mine.has(b.b));
    const there = at(drawnWith(set));
    /** Posed so, its atoms and bonds kept `apart` from the rest `placed`: how near its bonds to the metal pass an atom of the rest. Null where it has not the room. */
    const room = (pose: Pose, apart: number, placed: (a: number) => Point) => {
      const to = posed(ligand, pose);
      const p = new Map(ligand.atoms.map((a, i) => [a, to({ x: ligand.alone.x[i + 1], y: ligand.alone.y[i + 1] })]));
      const near = (d: number) => d < apart;
      for (const q of p.values()) if (others.some((b) => near(dist(q, placed(b)))) || lines.some((l) => near(offLine(q, placed(l.a), placed(l.b))))) return null;
      for (const l of ownLines) {
        const [a, b] = [p.get(l.a)!, p.get(l.b)!];
        if (others.some((o) => near(offLine(placed(o), a, b))) || lines.some((m) => segmentsCross(a, b, placed(m.a), placed(m.b)))) return null;
      }
      return Math.min(Infinity, ...ligand.donors.flatMap((d) => others.map((b) => offLine(placed(b), middle, p.get(d)!))));
    };
    if (where === "inside") {
      // (up, or down where another stands above, and its label on nothing: an H2O's or an H3N's would lie at a pyrrole's N)
      const poses = sides.slice(0, 2).map(({ way }): Pose => ({ way, length: METAL_BOND, lies: way }));
      return poses.find((pose) => room(pose, 0.5, there) !== null && [...touching(drawnWith([...set, { ligand, pose }]))].every((k) => bare.has(k))) ?? null;
    }
    // (a ligand straight on from its bond - a CO, a nitrile - goes on straight; one with a square of its own stands as upright as it does
    //  alone; any other lies as though its bond left square to the side)
    const alone = (a: number) => (a === metal ? { x: ligand.alone.x[0], y: ligand.alone.y[0] } : { x: ligand.alone.x[ligand.atoms.indexOf(a) + 1], y: ligand.alone.y[ligand.atoms.indexOf(a) + 1] });
    const donor = ligand.donors[0];
    const on = near[donor].filter((a) => a !== metal);
    const [w0, w1] = [sub(alone(donor), alone(metal)), on.length ? sub(alone(on[0]), alone(donor)) : { x: 0, y: 0 }];
    const own = ownMath.atan2(w0.y, w0.x);
    const straight = ligand.donors.length === 1 && (!on.length || (on.length === 1 && off(own, ownMath.atan2(w1.y, w1.x)) < 0.1));
    const lying = (way: number, side: number) => (ligand.square ? SIDES.map((turn) => own + turn) : [straight ? way : side]);
    let best: { pose: Pose; cost: number; turned: readonly [number, number] | null } | null = null;
    for (const { link, way: side } of sides) {
      OFF_LINK.forEach((by, k) => {
        for (const sign of [-1, 1]) {
          const way = side + (sign * by * Math.PI) / 180;
          // (what is on the link as it stands, or turned aside, away from the bond)
          const turned = onLink.get(link)!.size && !aside.has(link) ? ([link, (-sign * TURNED_ASIDE * Math.PI) / 180] as const) : null;
          const turns = turned && ringTo(new Map([turned]));
          const ways = [{ turned: null, placed: there }, ...(turns ? [{ turned, placed: (a: number) => turns(there(a), a) }] : [])];
          for (const { turned, placed } of ways) {
            const least = (across(way) ? 0 : NOT_ACROSS) + 0.01 * k;
            for (const lies of lying(way, side)) {
              for (let length = SHORTEST; length <= LONGEST && (!best || length + least < best.cost); length += STEP) {
                const pose = { way, length, lies };
                const passes = room(pose, APART, placed);
                if (passes === null) continue;
                const cost = length + least + 20 * Math.max(0, PASSES - passes);
                if (!best || cost < best.cost - 1e-9) best = { pose, cost, turned };
              }
            }
          }
        }
      });
    }
    const chosen = best as { pose: Pose; turned: readonly [number, number] | null } | null;
    if (chosen?.turned) aside.set(...chosen.turned);
    return chosen?.pose ?? { way: sides[0].way, length: LONGEST, lies: sides[0].way };
  };
  // (those with the room inside before the rest, which go across from them)
  for (const where of ["inside", "outside"] as const) {
    for (const ligand of ligands) {
      const pose = set.some((s) => s.ligand === ligand) ? null : place(ligand, where);
      if (pose) set.push({ ligand, pose });
    }
  }
  return besideEachOther(input, drawnWith(set), without, rest, new Set([...ringAtoms, ...taken]));
}

/** `all`, the ring, its metal and its ligands (`whole`) moved as one so that its middle is level with the other pieces', and those moved aside by as much as it now reaches further than its ring (`without`, of the atoms `rest`) did. */
function besideEachOther(input: LayoutInput, all: Layout2D, without: Layout2D, rest: readonly number[], whole: ReadonlySet<number>): Layout2D {
  const span = (v: readonly number[]) => [Math.min(...v), Math.max(...v)];
  const mine = [...whole];
  const [left, right] = span(mine.map((a) => all.x[a]));
  const [low, high] = span(mine.map((a) => all.y[a]));
  const [wasLeft, wasRight] = span(rest.flatMap((a, i) => (whole.has(a) ? [without.x[i]] : [])));
  const shift = new Array<Point>(all.x.length);
  for (const piece of perceive(input).pieces) {
    const x0 = Math.min(...piece.map((a) => all.x[a]));
    const by = piece.some((a) => whole.has(a)) ? { x: wasLeft - left, y: -(low + high) / 2 } : { x: x0 > wasRight ? right - left - (wasRight - wasLeft) : 0, y: 0 };
    for (const a of piece) shift[a] = by;
  }
  return {
    ...all,
    x: all.x.map((v, a) => v + shift[a].x),
    y: all.y.map((v, a) => v + shift[a].y),
    hydrogens: all.hydrogens.map((h) => ({ on: h.on, at: { x: h.at.x + shift[h.on].x, y: h.at.y + shift[h.on].y } })),
  };
}
