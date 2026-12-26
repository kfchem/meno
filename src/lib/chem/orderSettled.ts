/**
 * Whether orders estimated from a molecule's shape (./ordersFromGeometry) are settled by it, where the file has all its hydrogens
 * (docs/WORKSPACE.md, *A drawing of a molecule in 3D*): each atom's valence is then known, and what is left open is two electrons more or
 * fewer, a quinone or its hydroquinone's dianion, and a pair of charges the same atoms do without. One that the lengths do not bear out is
 * not a reading: said, never chosen. (Where the file leaves the carbons' hydrogens out: ./orderRivals.) Pure.
 */
import { factsOf } from "./perception/facts";
import { aromaticIn } from "./perception/flatRings";
import { smallestRings } from "./perception/rings";

type Atom = { el: string };
type Bond = { a: number; b: number };

/** What takes a bond more in place of its negative charge, and what gives one up with its positive one. */
const TAKES = new Set(["C", "N", "O", "S", "Se"]);
const GIVES = new Set(["N", "O", "S", "Se"]);

/**
 * `orders` and `charges` with no pair of charges that the same atoms and hydrogens do without: an amide written C(-O-)=N+ is C(=O)-N, the
 * same compound, single and double bonds changing places along the way between the two; and a nitro group as it is written. `open`, the atoms of two charges of one sign that go the
 * same way - another compound, two electrons more or fewer, with the same hydrogens - but where each is in an aromatic ring of its own,
 * as a viologen's two are. A charge the file states (`stated`) stays.
 */
export function chargesPaired(atoms: readonly Atom[], bonds: readonly Bond[], orders: readonly number[], charges: readonly number[], stated: readonly number[]) {
  const [o, c] = [[...orders], [...charges]];
  const around: [to: number, bond: number][][] = atoms.map(() => []);
  bonds.forEach((b, k) => { around[b.a].push([b.b, k]); around[b.b].push([b.a, k]); });
  const takes = (i: number) => c[i] < 0 && !stated[i] && TAKES.has(atoms[i].el);
  const gives = (i: number) => c[i] > 0 && !stated[i] && GIVES.has(atoms[i].el);
  /** The bonds from `s` to an atom `end` accepts, single and double in turn, the first of order `first` and the last of order `last`; the shortest such way, no atom twice. */
  const way = (s: number, first: 1 | 2, last: 1 | 2, end: (i: number) => boolean): { bonds: number[]; atoms: number[] } | null => {
    // (an atom and the order of the bond next to go: each met once)
    const from = new Map<string, { at: number; next: 1 | 2; by: number; before: string | null }>([[`${s} ${first}`, { at: s, next: first, by: -1, before: null }]]);
    for (const [key, { at, next }] of from) {
      for (const [to, k] of around[at]) {
        if (o[k] !== next || to === s) continue;
        const then = next === 1 ? 2 : 1;
        if (from.has(`${to} ${then}`)) continue;
        from.set(`${to} ${then}`, { at: to, next: then, by: k, before: key });
        if (next !== last || !end(to)) continue;
        const out = { bonds: [] as number[], atoms: [] as number[] };
        for (let x: string | null = `${to} ${then}`; x; x = from.get(x)!.before) { out.atoms.push(from.get(x)!.at); if (from.get(x)!.by >= 0) out.bonds.push(from.get(x)!.by); }
        if (new Set(out.atoms).size === out.atoms.length) return out;
      }
    }
    return null;
  };
  // (an N's two O's with a charge each and none on it: a nitro group, whose two bonds were read long)
  atoms.forEach((a, n) => {
    const on = a.el === "N" && !c[n] && !stated[n] ? around[n].filter(([to]) => atoms[to].el === "O" && around[to].length === 1 && takes(to)) : [];
    if (on.length !== 2) return;
    o[on[0][1]] = 2;
    c[on[0][0]] = 0;
    c[n] = 1;
  });
  atoms.forEach((_, s) => {
    if (!takes(s)) return;
    const w = way(s, 1, 2, gives);
    if (!w) return;
    w.bonds.forEach((k) => (o[k] = o[k] === 1 ? 2 : 1));
    c[s]++;
    c[w.atoms[0]]--;
  });
  /** Whether two atoms are each in an aromatic ring the other is not in, one double bond at each. */
  const ringEach = (i: number, j: number) => {
    if ([i, j].some((x) => around[x].filter(([, k]) => o[k] === 2).length !== 1)) return false;
    const now = bonds.map((b, k) => ({ ...b, order: o[k] }));
    const { rings } = factsOf({ atoms: atoms.map((a) => ({ ...a })), bonds: now });
    const aromatic = aromaticIn(atoms.map((a, k) => ({ el: a.el, charge: c[k] })), now, rings);
    const own = (x: number, y: number) => rings.some((ring) => ring.includes(x) && !ring.includes(y) && ring.every((a) => aromatic.has(a)));
    return own(i, j) && own(j, i);
  };
  const open = atoms.flatMap((_, s) => {
    const w = takes(s) ? way(s, 1, 1, (i) => i !== s && takes(i)) : gives(s) ? way(s, 2, 2, (i) => i !== s && gives(i)) : null;
    return w && !ringEach(s, w.atoms[0]) ? [s] : [];
  });
  return { orders: o, charges: c, open };
}

type Usual = { oxo: number; link: number; single: number; double: number };
/** The usual lengths, in angstroms, of an oxygen's double bond to carbon, of the bond between two carbons that both have one, and of the others between the two, as the compound's and as its dianion's. */
const OXO: Usual = { oxo: 1.22, link: 1.54, single: 1.48, double: 1.34 };
const DIANION: Usual = { oxo: 1.31, link: 1.38, single: 1.4, double: 1.4 };
/** The same, of a ring whose every carbon has an oxygen (squarate, croconate, rhodizonate), which shares the two charges among them all. */
const RING_OXO: Usual = { ...OXO, oxo: 1.205 };
const RING_DIANION: Usual = { ...DIANION, oxo: 1.255, link: 1.46 };
/** How much of the way from the one's lengths to the other's is no longer the first's for certain; and how much, no longer the first's. */
const TOWARDS = 0.4;
const NEARER = 0.7;

/**
 * How far a molecule read with two oxygens each doubly bonded to a carbon, single and double bonds in turn between the two - a diketone, a
 * quinone, a ring of nothing but C=O - may as well be its dianion, two electrons more with the same hydrogens, by the lengths of those
 * bonds: a valence is right in either, and nothing but the lengths tells them apart. `open`, the atoms where they are not that compound's - in such
 * a ring, not for certain; `doubtful`, the atoms between two such oxygens where they are not for certain.
 */
export function dianionNear(atoms: readonly { el: string; x: number; y: number; z: number }[], bonds: readonly (Bond & { order: number })[], charges: readonly number[]): { open: number[]; doubtful: number[] } {
  const around: [to: number, bond: number][][] = atoms.map(() => []);
  bonds.forEach((b, k) => { around[b.a].push([b.b, k]); around[b.b].push([b.a, k]); });
  const oxygen = (i: number) => atoms[i].el === "O" && !charges[i] && around[i].length === 1 && bonds[around[i][0][1]].order === 2 && atoms[around[i][0][0]].el === "C";
  if (atoms.filter((_, i) => oxygen(i)).length < 2) return { open: [], doubtful: [] };
  const oxo = (i: number) => around[i].some(([to]) => oxygen(to));
  /** The way from the usual lengths `of` the one to the other's that the bonds `among` have gone: 0, as the first; 1, as the second. */
  const gone = (among: Iterable<number>, of: Usual, to: Usual) => {
    let [along, whole] = [0, 0];
    for (const k of among) {
      const { a, b, order } = bonds[k];
      const kind = oxygen(a) || oxygen(b) ? "oxo" : order === 2 ? "double" : oxo(a) && oxo(b) ? "link" : "single";
      const step = to[kind] - of[kind];
      along += (Math.hypot(atoms[a].x - atoms[b].x, atoms[a].y - atoms[b].y, atoms[a].z - atoms[b].z) - of[kind]) * step;
      whole += step * step;
    }
    return along / whole;
  };
  const rings = smallestRings(atoms.length, bonds.map((b) => [b.a, b.b] as const)).filter((r) => r.every((i) => atoms[i].el === "C" && oxo(i)));
  const ringed = new Set(rings.flat());
  const spent = rings.filter((r) => gone(new Set(r.flatMap((i) => around[i].flatMap(([to, k]) => (r.includes(to) || oxygen(to) ? [k] : [])))), RING_OXO, RING_DIANION) > TOWARDS).flat();
  // (the bonds between two such oxygens, every way of three or five of them)
  const between = new Map<string, Set<number>>();
  const walk = (at: number[], on: number[]) => {
    const here = at[at.length - 1];
    for (const [to, k] of around[here]) {
      if (bonds[k].order !== (on.length % 2 ? 1 : 2) || at.includes(to)) continue;
      if (on.length % 2 === 0 && on.length && oxygen(to)) {
        const key = [at[0], to].sort((p, q) => p - q).join(" ");
        between.set(key, new Set([...(between.get(key) ?? []), ...on, k]));
      } else if (atoms[to].el === "C" && on.length < 4 && !ringed.has(to)) walk([...at, to], [...on, k]);
    }
  };
  atoms.forEach((_, i) => oxygen(i) && walk([i], []));
  const far = [...between.values()].map((among) => ({ among: [...among], gone: gone(among, OXO, DIANION) })).filter((x) => x.gone > TOWARDS);
  const ends = (of: typeof far) => [...new Set(of.flatMap((x) => x.among.flatMap((k) => [bonds[k].a, bonds[k].b])))];
  return { open: [...spent, ...ends(far.filter((x) => x.gone > NEARER))], doubtful: ends(far) };
}
