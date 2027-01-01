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
 * - Two rings of five can be joined trans (bicyclo[3.3.0]octane's). In a bowl of three about one atom, each joined to both others
 *   (triquinacene's), where one of the two has a double bond to hold it flat besides, none is known here: `bowlTrans`.
 */
import type { IdentityInput } from "./identity";
import { sharesThreeAtoms, smallestRings } from "./perception/rings";
import type { Tetrahedral } from "./perception/stereo/types";
import type { Tie } from "./perception/stereo/ties";

/** What is read of a structure here: its atoms' elements, charges and hydrogens, and its bonds. */
export type Rings = Pick<IdentityInput, "atoms" | "bonds">;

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

/** The joinings of a bowl of three rings of five about one atom whose trans form is not known to hold (see the header), as ties: one broken is a trans joining. */
export function bowlTrans(g: Rings): Tie[] {
  const fives = smallestRings(g.atoms.length, g.bonds.map((b) => [b.a, b.b] as const)).filter((r) => r.length === 5);
  const flat = new Set(fives.filter((r) => g.bonds.some((b) => b.order === 2 && r.includes(b.a) && r.includes(b.b))));
  const shared = (p: readonly number[], q: readonly number[]) => p.filter((x) => q.includes(x));
  const beside = (ring: readonly number[], x: number, not: number) => ring.find((y, k) => y !== not && (ring[(k + 1) % 5] === x || ring[(k + 4) % 5] === x))!;
  return fives.flatMap((p, j) =>
    fives.slice(j + 1).flatMap((q): Tie[] => {
      const on = shared(p, q);
      if (on.length !== 2 || !(flat.has(p) || flat.has(q))) return [];
      if (!fives.some((r) => r !== p && r !== q && shared(r, p).length === 2 && shared(r, q).length === 2 && shared(r, on).length === 1)) return [];
      const [u, v] = on;
      return [{ a: u, b: v, ta: [v, beside(p, u, v), beside(q, u, v)], tb: [u, beside(p, v, u), beside(q, v, u)] }];
    }),
  );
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

/** Whether two sets can stand to each other (./ringTried `together`) as they are given (`as`), and with the second turned over (`turned`): yes, no, or not known. */
export type Together = { as: "yes" | "no" | "not known"; turned: "yes" | "no" | "not known" };
