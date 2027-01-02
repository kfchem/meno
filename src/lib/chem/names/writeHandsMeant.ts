/**
 * A drawing that states some of its hands and leaves others open, as the compound it is: a bridgehead left open stands as the other bridgehead
 * makes it, where the bridges are too short for another way (camphor with one wedge); and a hand that says nothing while another place is open is
 * none (one wedge on 1,4-dimethylcyclohexane). Whether it says nothing is asked of `identity`: the structure without it is the same compound.
 */
import { cipLabels } from "../cip";
import { hydrogensFolded, identity, type IdentityInput } from "../identity";
import { tiesOf } from "../perception/stereo/ties";

type Hand = { neighbours: readonly number[]; volume: 1 | -1 };
/** The sense of `hand` with its neighbours in the order `order`, a hydrogen or a fourth group not named there first. */
function sense(hand: Hand, order: readonly number[]): 1 | -1 {
  const at = hand.neighbours.map((n) => order.indexOf(n));
  return at.reduce((v, a, i) => at.slice(i + 1).reduce((w, b) => (b < a ? -w : w), v), hand.volume as number) as 1 | -1;
}

/**
 * The hands at the other ends of its cages and small fused rings, each where only one end has its hand: `m` itself where none is added. The two
 * are one compound to `identity`, so a name with one letter would read back as well: the name is written from this one, with both.
 */
export function withTied(m: IdentityInput): IdentityInput {
  const atoms = m.atoms.slice();
  const near: number[][] = atoms.map(() => []);
  const single = atoms.map(() => true);
  for (const b of m.bonds) {
    near[b.a].push(b.b);
    near[b.b].push(b.a);
    if (b.order !== 1) single[b.a] = single[b.b] = false;
  }
  const grouped = new Set((m.groups ?? []).flatMap((g) => g.atoms));
  const open = (i: number) => atoms[i].el === "C" && !atoms[i].charge && !atoms[i].tetra && single[i] && (atoms[i].hs ?? 0) < 2 && near[i].length + (atoms[i].hs ?? 0) === 4;
  for (const t of tiesOf(m)) {
    if (t.metal != null) continue;
    for (const [a, b, ta, tb] of [[t.a, t.b, t.ta, t.tb], [t.b, t.a, t.tb, t.ta]] as const) {
      const hand = atoms[a].tetra;
      if (!hand || grouped.has(a) || !open(b)) continue;
      const neighbours = [...near[b], ...(atoms[b].hs ? [-1] : [])];
      atoms[b] = { ...atoms[b], tetra: { neighbours, volume: (-sense(hand, ta) * sense({ neighbours, volume: 1 }, tb)) as 1 | -1 } };
    }
  }
  return atoms.some((a, i) => a !== m.atoms[i]) ? { ...m, atoms } : m;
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
  const meant = withoutIdle(withTied(m));
  return meant === m ? null : meant;
}
