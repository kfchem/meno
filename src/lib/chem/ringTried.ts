/**
 * How two sets of tied centres in one ring system may stand to each other, tried in space: for the count of stereoisomers (./isomers).
 * With it comes all that makes a structure in 3D, and a try takes its time, so the page asks no such thing on its own thread.
 */
import { elementOf } from "./elements";
import { FORCED, mostForced, withAsked } from "./conformers3d/canBeMade";
import type { Reference } from "./conformers3d/bounds";
import { shapeOf, type Structure3d } from "./conformers3d/shape";
import { readyFor, tryAt } from "./conformers3d/tries";
import { metal } from "./perception/elements";
import type { Tetrahedral } from "./perception/stereo/types";
import type { Rings, Standing, Together } from "./ringRoom";

/** The most atoms of a ring system tried in space here: of a larger one it is not known. */
const TRIED_MOST = 40;
/** The most tries of each way, each of six starts: a cage that can be made comes out of six starts in ten or more (./conformers3d/canBeMade). */
const TRIES = 4;

/** What `together` found, by what it was asked: the last of them kept. */
const found = new Map<string, Together>();
const FOUND_KEPT = 200;

/**
 * How two sets of tied centres of the ring system `system` may stand to each other: the ring system alone, its groups as hydrogens, tried
 * in space both ways (./conformers3d/tries), by the radii and angles every textbook gives its atoms, and judged as ./conformers3d/canBeMade
 * judges one: possible, where it comes out with no angle forced far (`FORCED`); not, where it never comes out though the ring system does
 * with nothing asked of it; else not known.
 */
export function together(g: Rings, system: readonly number[], one: Standing, other: Standing): Together {
  if (system.length > TRIED_MOST || system.some((x) => metal.has(elementAt(g, x)))) return { as: "not known", turned: "not known" };
  const inside = new Set(system);
  const key = JSON.stringify([system.map((x) => [x, elementAt(g, x), g.atoms[x].hs ?? 0, g.atoms[x].charge ?? 0]), g.bonds.filter((b) => inside.has(b.a) || inside.has(b.b)).map((b) => [b.a, b.b, b.order]), [...one], [...other]]);
  const known = found.get(key);
  if (known) return known;
  const { structure, at } = ringsAlone(g, system);
  const reference = plainAngles(structure);
  const { around } = shapeOf(structure);
  /** The least any of its tries was forced, in degrees; null where none came out. */
  const forced = (s: Structure3d): number | null => {
    const ready = readyFor(s, reference);
    if ("refused" in ready) return null;
    let least: number | null = null;
    for (let index = 0; index < TRIES && !(least != null && least <= FORCED); index++) {
      const { places } = tryAt(ready, 1, 0, index);
      if (places) least = Math.min(least ?? Infinity, mostForced(s, around, reference, places).off);
    }
    return least;
  };
  let comesOut: boolean | undefined;
  const asked = (turned: boolean): Together["as"] => {
    const centres = new Map<number, Tetrahedral>();
    for (const [set, over] of [[one, false], [other, turned]] as const)
      for (const [x, t] of set) {
        const c = at(x, t);
        if (!c) return "not known";
        centres.set(c.atom, { neighbours: c.neighbours, volume: over ? (t.volume > 0 ? -1 : 1) : t.volume });
      }
    const off = forced(withAsked(structure, { centres }));
    if (off != null) return off <= FORCED ? "yes" : "not known";
    comesOut ??= forced(structure) != null;
    return comesOut ? "no" : "not known";
  };
  const answer: Together = { as: asked(false), turned: asked(true) };
  if (found.size >= FOUND_KEPT) found.delete(found.keys().next().value!);
  found.set(key, answer);
  return answer;
}

/** An atom's element, told as identity's form writes it (a mark after its symbol). */
const elementAt = (g: Rings, x: number) => g.atoms[x].el.replace(/[\^.].*$/, "");

/** The ring system `system` of `g` alone, what it bears as hydrogens - an atom double-bonded to it as itself - and where a centre of `g` is in it (`at`). */
function ringsAlone(g: Rings, system: readonly number[]): { structure: Structure3d; at: (x: number, t: Tetrahedral) => { atom: number; neighbours: number[] } | null } {
  const place = new Map(system.map((x, k) => [x, k]));
  const atoms: { el: string; charge?: number }[] = system.map((x) => ({ el: elementAt(g, x), ...(g.atoms[x].charge ? { charge: g.atoms[x].charge } : {}) }));
  const bonds: { a: number; b: number; order: number }[] = [];
  // (each ring atom's groups, by the atom of `g` each stands for: -1 its counted hydrogen)
  const borne = new Map<string, number>();
  const bear = (x: number, n: number, el: string, order: number) => {
    borne.set(`${x},${n}`, atoms.length);
    bonds.push({ a: place.get(x)!, b: atoms.length, order });
    atoms.push({ el });
  };
  for (const b of g.bonds) {
    if (place.has(b.a) && place.has(b.b)) bonds.push({ a: place.get(b.a)!, b: place.get(b.b)!, order: b.order });
    else for (const [x, n] of [[b.a, b.b], [b.b, b.a]]) if (place.has(x)) bear(x, n, b.order === 2 ? elementAt(g, n) : "H", b.order === 2 ? 2 : 1);
  }
  for (const x of system) for (let k = g.atoms[x].hs ?? 0; k > 0; k--) bear(x, -k, "H", 1);
  return {
    structure: { atoms, bonds },
    at: (x, t) => {
      const neighbours = t.neighbours.map((n) => place.get(n) ?? borne.get(`${x},${n}`) ?? -1);
      return place.has(x) && !neighbours.includes(-1) ? { atom: place.get(x)!, neighbours } : null;
    },
  };
}

/** The angles about an atom of four in a ring of three, four or five, in degrees: the ring's own, and one of its bonds' to a group out of it. */
const SMALL_ANGLES: Record<number, readonly [number, number]> = { 3: [60, 118], 4: [89, 115], 5: [104, 111] };

/** The lengths and angles `structure` is tried by: covalent radii (./elements), and a tetrahedron's angles or a flat atom's, less in a small ring. */
function plainAngles({ atoms, bonds }: Structure3d): Reference {
  const { around, flat } = shapeOf({ atoms, bonds });
  const order = new Map(bonds.flatMap(({ a, b, order: o }) => [[`${a},${b}`, o], [`${b},${a}`, o]] as const));
  const ringOf = (a: number, b: number, c: number) => {
    let reached = new Set([a]);
    for (let size = 3; size < 6; size++) {
      reached = new Set([...reached].flatMap((x) => around[x]).filter((x) => x !== b));
      if (reached.has(c)) return size;
    }
    return 6;
  };
  const RADIANS = Math.PI / 180;
  return {
    slack: 0.02,
    length: (a, b) => {
      const k = Math.min(3, Math.max(1, Math.round(order.get(`${a},${b}`) ?? 1))) - 1;
      const [r, s] = [elementOf(atoms[a].el)?.radii ?? [76], elementOf(atoms[b].el)?.radii ?? [76]];
      return ((r[k] ?? r[0]!) + (s[k] ?? s[0]!)) / 100;
    },
    angle: (a, b, c) => {
      if (around[b].length > 4) return null;
      const size = ringOf(a, b, c);
      if (flat.includes(b)) return (size < 6 ? [60, 90, 108][size - 3] : 120) * RADIANS;
      if (size < 6) return SMALL_ANGLES[size][0] * RADIANS;
      const beside = Math.min(6, ...around[b].flatMap((x) => (x === a || x === c ? [] : [ringOf(a, b, x), ringOf(c, b, x)])));
      return (beside < 6 ? SMALL_ANGLES[beside][1] : 109.47) * RADIANS;
    },
  };
}
