/**
 * A drawing that states some of its hands and leaves others open, as the compound it is: a bridgehead left open stands as the other bridgehead
 * makes it, where the bridges are too short for another way (camphor with one wedge); and a hand that says nothing while another place is open is
 * none (one wedge on 1,4-dimethylcyclohexane). Whether it says nothing is asked of `identity`: the structure without it is the same compound.
 * The bridgeheads of a cage drawn with hands that their bridges give them anyway say nothing either, where the compound is its own mirror
 * image about them (1-methyl-1-azabicyclo[2.2.2]octan-1-ium with a group at 4).
 */
import { cipLabels } from "../cip";
import { hydrogensFolded, identity, type IdentityInput } from "../identity";
import { TIE_BRIDGE_MOST, TIE_FUSED_MOST, tiesOf, type Tie } from "../perception/stereo/ties";

type Hand = { neighbours: readonly number[]; volume: 1 | -1 };
/** The sense of `hand` with its neighbours in the order `order`, a hydrogen or a fourth group not named there first. */
function sense(hand: Hand, order: readonly number[]): 1 | -1 {
  const at = hand.neighbours.map((n) => order.indexOf(n));
  return at.reduce((v, a, i) => at.slice(i + 1).reduce((w, b) => (b < a ? -w : w), v), hand.volume as number) as 1 | -1;
}

/**
 * The ties between its centres that say one thing only. Where a bridgehead's fourth group leads to the other one as well, as short a way as a
 * bridge (bicyclo[2.2.2]octane with -CH2-O- from 2 to 4), the three bridges can be chosen in more than one way, and two of them may make the one
 * bridgehead stand both ways to the other: such a pair says nothing by itself, and which way was found first hangs on the order of the atoms.
 */
function sureTies(m: IdentityInput): Tie[] {
  const near: number[][] = m.atoms.map(() => []);
  for (const b of m.bonds) {
    near[b.a].push(b.b);
    near[b.b].push(b.a);
  }
  return tiesOf(m).filter(({ a, b, ta, tb, metal }) => {
    if (metal != null) return false;
    if (near[a].length > 4 || near[b].length > 4) return true;
    const ways: number[][] = [];
    const from = (way: number[]) => {
      for (const y of near[way.length ? way[way.length - 1] : a]) {
        if (y === b && way.length) ways.push(way);
        else if (y !== a && y !== b && !way.includes(y) && way.length < TIE_BRIDGE_MOST) from([...way, y]);
      }
    };
    from([]);
    const fused = ta.includes(b);
    const way = (firsts: readonly number[], lasts: readonly number[]) => sense({ neighbours: near[a], volume: 1 }, firsts) * sense({ neighbours: near[b], volume: 1 }, lasts);
    const said = way(ta, tb);
    const apart = (p: readonly number[], q: readonly number[]) => !p.some((x) => q.includes(x));
    return ways.every((p, i) => ways.slice(i + 1).every((q, j) => {
      if (!apart(p, q)) return true;
      if (fused) return p.length + q.length > TIE_FUSED_MOST || way([b, p[0], q[0]], [a, p[p.length - 1], q[q.length - 1]]) === said;
      return ways.slice(i + j + 2).every((r) => !apart(p, r) || !apart(q, r) || way([p[0], q[0], r[0]], [p, q, r].map((x) => x[x.length - 1])) === said);
    }));
  });
}

/**
 * The hands at the other ends of its cages and small fused rings, each where only one end has its hand, and from there on to the next. Found
 * in rounds, each from the hands that stand before it, so that the order of the atoms has no part in it: an end that two others make one way
 * and the other stays open.
 */
function withTied(m: IdentityInput): IdentityInput {
  const near: number[][] = m.atoms.map(() => []);
  const single = m.atoms.map(() => true);
  for (const b of m.bonds) {
    near[b.a].push(b.b);
    near[b.b].push(b.a);
    if (b.order !== 1) single[b.a] = single[b.b] = false;
  }
  const grouped = new Set((m.groups ?? []).flatMap((g) => g.atoms));
  const ways = sureTies(m).flatMap((t) => [{ from: t.a, to: t.b, tf: t.ta, tt: t.tb }, { from: t.b, to: t.a, tf: t.tb, tt: t.ta }]);
  const unsure = new Set<number>();
  const open = ({ el, charge, tetra, hs }: IdentityInput["atoms"][number], i: number) => el === "C" && !charge && !tetra && !unsure.has(i) && single[i] && (hs ?? 0) < 2 && near[i].length + (hs ?? 0) === 4;
  let atoms = m.atoms;
  for (;;) {
    const found = new Map<number, Set<1 | -1>>();
    const around = (i: number) => [...near[i], ...(atoms[i].hs ? [-1] : [])];
    for (const { from, to, tf, tt } of ways) {
      const hand = atoms[from].tetra;
      if (!hand || grouped.has(from) || !open(atoms[to], to)) continue;
      found.set(to, (found.get(to) ?? new Set()).add((-sense(hand, tf) * sense({ neighbours: around(to), volume: 1 }, tt)) as 1 | -1));
    }
    if (!found.size) return atoms === m.atoms ? m : { ...m, atoms };
    for (const [to, volumes] of found) if (volumes.size > 1) unsure.add(to);
    atoms = atoms.map((atom, i) => (found.get(i)?.size === 1 ? { ...atom, tetra: { neighbours: around(i), volume: [...found.get(i)!][0] } } : atom));
  }
}

/**
 * Without the hands of bridgeheads that their cage ties to each other, where these say no more than the cage: each pair stands as its bridges
 * let it, so that all of them have two ways only, and the two are one compound.
 */
function withoutCaged(m: IdentityInput): IdentityInput {
  const ties = sureTies(m);
  const grouped = new Set((m.groups ?? []).flatMap((g) => g.atoms));
  const done = new Set<number>();
  let now = m;
  for (const { a } of ties) {
    if (done.has(a)) continue;
    const all = new Set([a]);
    for (const x of all) for (const t of ties) if (t.a === x || t.b === x) all.add(t.a).add(t.b);
    for (const x of all) done.add(x);
    const hand = (x: number) => now.atoms[x].tetra;
    const held = ties.filter((t) => all.has(t.a)).every((t) => hand(t.a) && hand(t.b) && sense(hand(t.a)!, t.ta) === -sense(hand(t.b)!, t.tb));
    if (!held || [...all].some((x) => grouped.has(x))) continue;
    const other = { ...now, atoms: now.atoms.map((atom, i) => (all.has(i) ? { ...atom, tetra: { ...atom.tetra!, volume: -atom.tetra!.volume as 1 | -1 } } : atom)) };
    if (identity(other).text === identity(now).text) now = { ...now, atoms: now.atoms.map(({ tetra, ...atom }, i) => (all.has(i) || !tetra ? atom : { ...atom, tetra })) };
  }
  return now;
}

/** Without the hands and the sides whose letters hang on an open place, where it is the same compound without them. */
function withoutIdle(m: IdentityInput): IdentityInput {
  const labels = cipLabels({ ...m, groups: undefined });
  const idle = (of: ReadonlyMap<number, object>) => new Set([...of].flatMap(([i, r]) => ("why" in r && r.why === "open" ? [i] : [])));
  const [centres, sides] = [idle(labels.centres), idle(labels.bonds)];
  if (!centres.size && !sides.size) return m;
  const bare: IdentityInput = {
    ...m,
    atoms: m.atoms.map(({ tetra, ...a }, i) => (centres.has(i) || !tetra ? a : { ...a, tetra })),
    bonds: m.bonds.map(({ stereo, ...b }, i) => (sides.has(i) || !stereo ? b : { ...b, stereo })),
  };
  return identity(bare).text === identity(m).text ? bare : m;
}

/** The structure as it is meant, or null where nothing is added to it nor left out. */
export function handsMeant(input: IdentityInput): IdentityInput | null {
  if (!input.atoms.some((a) => a.tetra) && !input.bonds.some((b) => b.stereo)) return null;
  const m = hydrogensFolded(input);
  const meant = withoutIdle(withoutCaged(withTied(m)));
  return meant === m ? null : meant;
}
