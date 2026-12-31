/**
 * What a ring system has room for beside its cages' ties (./perception/stereo/ties): which way round a small ring can be joined to a bond
 * a cage holds, which joining is not known to hold, and how two sets of tied centres in one ring system may stand to each other. Asked by
 * the count of stereoisomers (./isomers), which leaves out what cannot be, and keeps and says what is not known.
 *
 * **A trans joining.** Along a bond two rings share, the bonds of one ring stand at each centre a third of a turn from the other's, so
 * where the rings are joined trans the turns of the two rings about the bond add up to some 120 degrees; joined cis, they are alike.
 * - The bond in a cage's bridge of two atoms, its other bridges of one or two atoms, or of one and three, is held with its two bridgeheads
 *   on one side of it: no turn, or a small one (norbornane's C2-C3). A ring of five atoms or fewer joined trans there would have to turn
 *   by 95 degrees or more; its two atoms beside the bond would then lie 2.9 A or more apart, by bonds of 1.54 A and angles of 95 to 110
 *   degrees, and one atom would have to join them, at an angle of 140 or more. So it is joined cis: `heldCis`.
 * - The bonds of the three-atom bridge of a bicyclo[3.1.1] (pinane's C2-C3): a ring of three has no turn of its own, so the cage's ring of
 *   six would have to give it all, its two atoms beside the bond 3.3 A apart. One of them is a bridgehead, the other is bonded to the other
 *   bridgehead, 2.2 A from the first across a ring of four: they come 3.2 A apart at the most. Cis again.
 * - A ring of three joined trans to a ring of six elsewhere is strained, and not refused. With an atom other than carbon in it
 *   (cyclohexene oxide's), or on a bridged ring of six, none is known here: `notKnownTrans`.
 */
import { elementOf } from "./elements";
import type { IdentityInput } from "./identity";
import { FORCED, mostForced, withAsked } from "./conformers3d/canBeMade";
import type { Reference } from "./conformers3d/bounds";
import { shapeOf, type Structure3d } from "./conformers3d/shape";
import { readyFor, tryAt } from "./conformers3d/tries";
import { metal } from "./perception/elements";
import { sharesThreeAtoms, smallestRings } from "./perception/rings";
import type { Tetrahedral } from "./perception/stereo/types";
import type { Tie } from "./perception/stereo/ties";

/** What is read of a structure here: its atoms' elements, charges and hydrogens, and its bonds. */
type Rings = Pick<IdentityInput, "atoms" | "bonds">;

/** The most atoms besides the shared bond's two of a ring that is joined cis alone to a cage's held bond: a ring of five. */
const CIS_MOST = 3;

/** Every atom's neighbours. */
function neighboursIn(g: Rings): number[][] {
  const around: number[][] = g.atoms.map(() => []);
  for (const b of g.bonds) {
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  return around;
}

/** The ties, as `tiesOf` writes them, of small rings joined to a bond a cage holds (`cages`, its ties): each only cis (see the header). */
export function heldCis(g: Rings, cages: readonly Tie[]): Tie[] {
  const around = neighboursIn(g);
  const out: Tie[] = [];
  const done = new Set<string>();
  /** The rings of `most` other atoms or fewer on the bond `u`-`v`, none of them the cage's: tied cis to the cage's own ring, which goes on to `pu` and `pv`. */
  const join = (u: number, v: number, pu: number, pv: number, cage: ReadonlySet<number>, most: number) => {
    const walk = (path: number[]) => {
      const at = path[path.length - 1];
      if (around[at].includes(v)) {
        const key = [u, v, path[0], at].join();
        if (!done.has(key)) out.push({ a: u, b: v, ta: [v, path[0], pu], tb: [u, at, pv] });
        done.add(key);
      }
      if (path.length < most) for (const n of around[at]) if (n !== u && n !== v && !cage.has(n) && !path.includes(n)) walk([...path, n]);
    };
    for (const n of around[u]) if (n !== v && !cage.has(n)) walk([n]);
  };
  for (const t of cages) {
    if (t.metal != null || t.ta.includes(t.b)) continue;
    // (its three bridges, each by its atoms from `a` to `b`: one, two or three)
    const bridges = t.ta.map((p, k) => {
      const q = t.tb[k];
      return p === q ? [p] : around[p].includes(q) ? [p, q] : [p, around[p].find((x) => x !== t.a && x !== t.b && around[q].includes(x)) ?? -1, q];
    });
    if (bridges.some((b) => b.includes(-1))) continue;
    const cage = new Set([t.a, t.b, ...bridges.flat()]);
    bridges.forEach((bridge, k) => {
      const [least, most] = bridges.filter((_, j) => j !== k).map((b) => b.length).sort((p, q) => p - q);
      if (bridge.length === 2 && (most <= 2 || (least === 1 && most === 3))) join(bridge[0], bridge[1], t.a, t.b, cage, CIS_MOST);
      if (bridge.length === 3 && most === 1) {
        join(bridge[0], bridge[1], t.a, bridge[2], cage, 1);
        join(bridge[1], bridge[2], bridge[0], t.b, cage, 1);
      }
    });
  }
  return out;
}

/** The rings of three joined to a ring of six whose trans joining is not known to hold (see the header), as ties: one broken is a trans joining. */
export function notKnownTrans(g: Rings): Tie[] {
  const rings = smallestRings(g.atoms.length, g.bonds.map((b) => [b.a, b.b] as const));
  const beside = (ring: readonly number[], x: number, not: number) => ring.find((y, k) => y !== not && (ring[(k + 1) % ring.length] === x || ring[(k + ring.length - 1) % ring.length] === x))!;
  return rings.flatMap((three) => {
    if (three.length !== 3) return [];
    return rings.flatMap((six): Tie[] => {
      const shared = six.length === 6 ? three.filter((x) => six.includes(x)) : [];
      if (shared.length !== 2) return [];
      const [u, v] = shared;
      const w = three.find((x) => x !== u && x !== v)!;
      if (g.atoms[w].el === "C" && !rings.some((r) => r !== six && sharesThreeAtoms(r, six))) return [];
      return [{ a: u, b: v, ta: [v, w, beside(six, u, v)], tb: [u, w, beside(six, v, u)] }];
    });
  });
}

/** Whether taking `u` and `v`, bonded, out of the ring system `system` parts it: what is joined there may be on either face of the rest, whatever else the rest holds. */
export function partedBy(g: Rings, system: readonly number[], u: number, v: number): boolean {
  const around = neighboursIn(g);
  if (!around[u].includes(v)) return false;
  const rest = new Set(system.filter((x) => x !== u && x !== v));
  const start = rest.values().next().value;
  if (start == null) return false;
  const seen = new Set([start]);
  for (const at of seen) for (const n of around[at]) if (rest.has(n)) seen.add(n);
  return seen.size < rest.size;
}

/** A set of tied centres standing one way: each centre's neighbours, and the sense it has then. */
export type Standing = ReadonlyMap<number, Tetrahedral>;

/** Whether two sets can stand to each other as they are given (`as`), and with the second turned over (`turned`): yes, no, or not known. */
export type Together = { as: "yes" | "no" | "not known"; turned: "yes" | "no" | "not known" };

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
