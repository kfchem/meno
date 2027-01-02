/**
 * The cation of a guanidine or an amidine: its charge is drawn on one N of the carbon and belongs to all of them, so each drawing
 * is the same ion and has one name (P-73.1.2.1, "N,N-dimethylguanidinium"). So it is where the carbon is between two N of one ring, as in an
 * imidazolium ion or, over more of its double bonds, a pyrazolium ion, and where an N on a carbon outside rings is in a ring. Where an N of a ring and one on that ring share the charge, over one
 * carbon or over more of the ring's double bonds ("4-amino-1-methylpyridin-1-ium"), it is written on the N of the ring: no rule was found that
 * says which, and neither name is said to be the preferred one. So it is along a chain of double bonds and across rings joined or fused to one another, as in the cations of dyes: every
 * drawing of the ion is found (`moved`), and the name is taken from the one or the few that one rule picks (`plainest`).
 */
import { canonicalPlaces, hydrogensFolded, identity, type IdentityInput } from "../identity";
import { PARENT_ELEMENTS, ringFactsOf } from "../perception/locants";
import { mostPairs } from "../perception/matching";
import { smallestRings } from "../perception/rings";

const CHALCOGEN = /^(?:O|S|Se|Te)$/;
const other = (b: { a: number; b: number }, x: number) => (b.a === x ? b.b : b.a);

/** The carbon that holds the N `n` by a double bond, and the other N on it, `free` where the charge of `n` can stand there too: null where there are none, or the sides of that bond are stated. */
export function amidiniumAt(m: IdentityInput, n: number, ringed: readonly boolean[], rings = false): { c: number; twice: number; others: readonly { n: number; bond: number; free: boolean }[] } | null {
  const on = (x: number) => m.bonds.flatMap((b, bond) => (b.a === x || b.b === x ? [{ to: other(b, x), order: b.order, stereo: b.stereo, bond }] : []));
  if (m.atoms[n].el !== "N" || (ringed[n] && !rings)) return null;
  const two = on(n).filter((b) => b.order === 2);
  if (two.length !== 1 || two[0].stereo || m.atoms[two[0].to].el !== "C" || (ringed[two[0].to] && !(rings && inRing(m, two[0].bond)))) return null;
  const c = two[0].to;
  // (from a ring's N to the other N of the same ring only, and from outside rings to any)
  const fits = (b: { to: number; bond: number }) => (ringed[c] ? inRing(m, b.bond) : rings || !ringed[b.to]);
  const others = on(c).filter((b) => b.to !== n && b.order === 1 && m.atoms[b.to].el === "N").map((b) => {
    const bonds = on(b.to);
    return { n: b.to, bond: b.bond, free: fits(b) && !m.atoms[b.to].charge && bonds.every((x) => x.order === 1 && !m.atoms[x.to].charge) && bonds.length + (m.atoms[b.to].hs ?? 0) === 3 };
  });
  return others.length ? { c, twice: two[0].bond, others } : null;
}

/** Whether a bond is in a ring. */
function inRing(m: IdentityInput, bond: number): boolean {
  const seen = new Set([m.bonds[bond].a]);
  for (const x of seen) m.bonds.forEach((b, i) => { if (i !== bond && (b.a === x || b.b === x)) seen.add(other(b, x)); });
  return seen.has(m.bonds[bond].b);
}

/** The atoms that are in a ring. */
export const ringedOf = (m: IdentityInput): boolean[] => {
  const around = (x: number, not: number) => m.bonds.flatMap((b, i) => (i === not ? [] : b.a === x ? [b.b] : b.b === x ? [b.a] : []));
  const out = m.atoms.map(() => false);
  m.bonds.forEach((b, i) => {
    const seen = new Set([b.a]);
    for (const x of seen) for (const y of around(x, i)) seen.add(y);
    if (seen.has(b.b)) out[b.a] = out[b.b] = true;
  });
  return out;
};

/** The same ion with the charge of `n` on each N that can have it, as it is drawn first. */
export function chargeWays(m: IdentityInput, n: number, ringed: readonly boolean[] = ringedOf(m), rings = false): IdentityInput[] {
  const at = m.atoms[n].charge === 1 ? amidiniumAt(m, n, ringed, rings) : null;
  return [m, ...(at?.others ?? []).filter((o) => o.free).map((o) => ({
    ...m,
    atoms: m.atoms.map((a, i) => (i === n ? { ...a, charge: 0 } : i === o.n ? { ...a, charge: 1 } : a)),
    bonds: m.bonds.map((b, i) => (i === at!.twice ? { ...b, order: 1 } : i === o.bond ? { ...b, order: 2 } : b)),
  }))];
}

/** Where the charge of an atom can go: to each of these, and how the atoms with double bonds are paired then. */
type Shared = { to: number; pairs: ReadonlyMap<number, number> }[];
/**
 * The atoms with a lone pair, or a charge of the other sign, that the charge of `n` can go to over the double bonds that run on from it: those with which,
 * and without `n`, all that hold a double bond there can be paired again. `over`: the bonds on the way.
 */
function sharedWith(m: IdentityInput, n: number, pair: (atom: number, by: number) => boolean, over: (bond: number) => boolean = () => true): Shared {
  const on: { to: number; bond: number }[][] = m.atoms.map(() => []);
  m.bonds.forEach((b, bond) => { on[b.a].push({ to: b.b, bond }); on[b.b].push({ to: b.a, bond }); });
  const twice = (x: number, all = true) => on[x].some((b) => m.bonds[b.bond].order > 1 && (all || over(b.bond)));
  // (a carbon with the charge has no double bond, and has to have one where the charge has gone)
  const open = m.atoms[n].el === "C" && !twice(n);
  if (!twice(n) && !open) return [];
  const lonePair = (x: number) => (m.atoms[x].charge ?? 0) <= 0 && !twice(x) && on[x].every((b) => b.to === n || !m.atoms[b.to].charge) && on[x].length + (m.atoms[x].hs ?? 0) - (m.atoms[x].charge ?? 0) === (/^(?:N|P|As)$/.test(m.atoms[x].el) ? 3 : /^(?:O|S|Se|Te)$/.test(m.atoms[x].el) ? 2 : -1);
  const held = new Set([n]), ends = new Set<number>();
  for (const x of held) for (const b of on[x]) {
    // (an atom whose double bond is none of these keeps it)
    if (over(b.bond) && twice(b.to, false)) held.add(b.to);
    else if ((x !== n || open) && lonePair(b.to) && pair(b.to, b.bond)) ends.add(b.to);
  }
  if (!open) held.delete(n);
  return [...ends].flatMap((to) => {
    const all = new Set([...held, to]);
    const pairs = mostPairs(all, m.bonds.filter((b, i) => all.has(b.a) && all.has(b.b) && (over(i) || b.a === to || b.b === to)));
    return pairs.size === all.size ? [{ to, pairs }] : [];
  });
}
/**
 * Whether a charge of an ion, in these drawings of it, could as well be on an atom that is no less senior (P-73.7 (c)) and has it in none of them, in the
 * same ring, on it, in another or in a chain, or meet the charge of an anion there, which leaves none: the rules choose only between the places of one name (P-73.1.2.1), and which has the preferred name is not known.
 */
export function chargeElsewhereToo(drawings: readonly IdentityInput[]): boolean {
  const [m] = drawings, ringed = ringedOf(m), rank = (x: number) => PARENT_ELEMENTS.indexOf(m.atoms[x].el);
  const charged = (w: IdentityInput) => w.atoms.flatMap((a, i) => (a.charge === 1 ? [i] : []));
  // (of like N only one drawing is there)
  const there = new Set(drawings.map((w) => identity(w).text));
  const named = new Set(drawings.flatMap((w) => charged(w).flatMap((n) => chargeWays(w, n, ringed, true).filter((o) => there.has(identity(o).text)).flatMap(charged))));
  return charged(m).some((n) => rank(n) >= 0 && !m.bonds.some((b) => (b.a === n || b.b === n) && (m.atoms[other(b, n)].charge ?? 0) < 0)
    && sharedWith(m, n, (x) => !!m.atoms[x].charge || (rank(x) >= 0 && rank(x) <= rank(n) && !named.has(x))).length > 0);
}
/**
 * Whether the charge of an anion could as well be on an atom that is no less senior (P-72.7 (d)), over the double bonds that run on from it, and make a drawing that is
 * another structure: "N-phenylpyridin-2-aminide" and "2-(phenylimino)-1,2-dihydropyridin-1-ide". The rules name each as it is drawn (P-72.2.2.2.4 an azanide, P-72.2.2.2.1.1 an imidate)
 * and say of none that it is the one of the ion. The O and S of one thio acid are no two places: its name has neither (P-72.2.2.2.1.1).
 */
export function anionElsewhereToo(m: IdentityInput): boolean {
  const on: { to: number; bond: number }[][] = m.atoms.map(() => []);
  m.bonds.forEach((b, bond) => { on[b.a].push({ to: b.b, bond }); on[b.b].push({ to: b.a, bond }); });
  const rank = (x: number) => PARENT_ELEMENTS.indexOf(m.atoms[x].el);
  const chalcogen = (x: number) => /^(?:O|S|Se|Te)$/.test(m.atoms[x].el);
  const same = identity(m).text;
  return m.atoms.some((a, n) => {
    if (a.charge !== -1 || rank(n) < 0 || on[n].some((b) => (m.atoms[b.to].charge ?? 0) > 0)) return false;
    // (from an atom with the charge over a single bond and a multiple one to the next that can have it: the shortest way to each)
    const way = new Map<number, { from: number; over: number; once: number; twice: number }>();
    const reached = new Set([n]);
    for (const x of reached) for (const once of on[x]) if (m.bonds[once.bond].order === 1) for (const twice of on[once.to]) {
      if (m.bonds[twice.bond].order < 2 || m.atoms[twice.to].charge || reached.has(twice.to)) continue;
      reached.add(twice.to);
      way.set(twice.to, { from: x, over: once.to, once: once.bond, twice: twice.bond });
    }
    return [...way].some(([to, { from, over }]) => {
      if (rank(to) < 0 || rank(to) > rank(n) || (from === n && m.atoms[over].el === "C" && chalcogen(n) && chalcogen(to))) return false;
      const more = new Map<number, number>();
      for (let x = to; x !== n; x = way.get(x)!.from) { const { once, twice } = way.get(x)!; more.set(once, 1).set(twice, -1); }
      return identity({ ...m, atoms: m.atoms.map((q, i) => (i === n ? { ...q, charge: 0 } : i === to ? { ...q, charge: -1 } : q)), bonds: m.bonds.map((b, i) => (more.has(i) ? { ...b, order: b.order + more.get(i)! } : b)) }).text !== same;
    });
  });
}
/** Whether a charge drawn on `i` is one that its double bonds can share: an N with one, O or S with one in its ring, or a carbon with three single bonds (drawn so, a dye's). */
function mobile(m: IdentityInput, i: number, within: readonly boolean[]): boolean {
  const on = m.bonds.flatMap((b, k) => (b.a === i || b.b === i ? [k] : [])), twice = on.filter((k) => m.bonds[k].order > 1);
  // (the N of a nitro group, an N-oxide or a nitrone has the O- it stands beside: one neutral group)
  if (m.atoms[i].charge !== 1 || on.some((k) => (m.atoms[other(m.bonds[k], i)].charge ?? 0) < 0)) return false;
  if (m.atoms[i].el === "C") return !twice.length && on.length + (m.atoms[i].hs ?? 0) === 3;
  return twice.length === 1 && m.bonds[twice[0]].order === 2 && (m.atoms[i].el === "N" || (CHALCOGEN.test(m.atoms[i].el) && within[twice[0]]));
}
/** The same ion with the charge of `n` on each other N, and on each O or S of a ring, that can have it: only the double bonds on the way from the one to the other change. */
function moved(m: IdentityInput, n: number, within: readonly boolean[]): IdentityInput[] {
  // (an atom with a triple bond or two double ones keeps them, and so does a nitro group; a double bond with stated sides is another compound without them)
  const order = m.atoms.map(() => 0), fixed = new Set<number>();
  for (const b of m.bonds) for (const x of [b.a, b.b]) { if (b.order > 1) order[x] += b.order; if (order[x] > 2 || (x !== n && (m.atoms[x].charge ?? 0) * (m.atoms[other(b, x)].charge ?? 0) < 0)) fixed.add(x); }
  const over = m.bonds.map((b) => !b.stereo && !fixed.has(b.a) && !fixed.has(b.b));
  const may = (x: number, by: number) => !m.atoms[x].charge && over[by] && (m.atoms[x].el === "N" || (CHALCOGEN.test(m.atoms[x].el) && within[by]));
  return sharedWith(m, n, may, (i) => over[i]).map(({ to, pairs }) => {
    const change = new Set<number>();
    for (let x = to; x !== n;) {
      const y = pairs.get(x)!;
      change.add(m.bonds.findIndex((b) => (b.a === x && b.b === y) || (b.a === y && b.b === x)));
      if (y === n) break;
      const before = m.bonds.findIndex((b) => b.order === 2 && (b.a === y || b.b === y));
      change.add(before);
      x = other(m.bonds[before], y);
    }
    return { ...m, atoms: m.atoms.map((a, i) => (i === n ? { ...a, charge: 0 } : i === to ? { ...a, charge: 1 } : a)), bonds: m.bonds.map((b, i) => (change.has(i) ? { ...b, order: 3 - b.order } : b)) };
  });
}
/**
 * Of the drawings of one ion those that a name is taken from (docs/NAMES.md, "salts"): where the most rings of six have three double bonds of their own, so that a dye is a xanthylium
 * or a phenothiazinylium; there with the charge on N before O before S (P-73.7 (c)), on an N of a ring before one on it, and not on an N with three bonds of rings, which has a charge only by the
 * lambda convention (P-73.4), while another N can have it; and of several rings on the senior one (P-73.7 (d), P-44.2.1). No rule was found that says so of the drawings of one ion, and no such name is said to be the preferred one.
 */
function plainest(ways: readonly IdentityInput[], within: readonly boolean[]): readonly IdentityInput[] {
  if (ways.length < 2) return ways;
  const [m] = ways, sixes = smallestRings(m.atoms.length, m.bonds.map((b): [number, number] => [b.a, b.b])).filter((r) => r.length === 6);
  const rings = ringFactsOf(m);
  const charged = (w: IdentityInput) => w.atoms.flatMap((a, i) => (a.charge === 1 ? [i] : []));
  const ringBonds = (w: IdentityInput, i: number, order: number) => w.bonds.filter((b, k) => within[k] && (b.a === i || b.b === i) && b.order >= order).length;
  const ofRing = (w: IdentityInput) => charged(w).filter((i) => ringBonds(w, i, 2));
  const inOrder = (rows: readonly (readonly number[])[]) => [...rows].sort(firstLess).flat();
  // (where only an O or S of a ring could have it instead, as in berberine, the charge stays on such an N: the rings say which)
  const held = ways.map((w) => ({ w, joint: charged(w).filter((i) => ringBonds(w, i, 1) > 2).length, chalcogen: charged(w).filter((i) => w.atoms[i].el !== "N").length }));
  return [
    (w: IdentityInput) => [-sixes.filter((r) => likeBenzene(w, r)).length],
    (w: IdentityInput) => inOrder(charged(w).map((i) => [PARENT_ELEMENTS.indexOf(w.atoms[i].el)])),
    (w: IdentityInput) => [-ofRing(w).length],
    (w: IdentityInput) => inOrder(ofRing(w).map((i) => rings(i) ?? [])),
  ].reduce<readonly IdentityInput[]>((left, of) => {
    const all = left.map(of), [low] = [...all].sort(firstLess);
    return left.filter((_, i) => !firstLess(all[i], low));
  }, held.filter((x) => !held.some((y) => y.joint < x.joint && y.chalcogen <= x.chalcogen)).map((x) => x.w));
}
/**
 * Whether the drawing that gives an ion its name is one of several that a rule of Meno's own picks: another has the charge on an O or S that is in no ring with the N it is drawn on
 * ("N,N-dimethyl-2H-1,3-dithiol-2-iminium"), or a carbon could have it and leave more rings of six their three double bonds ("4-benzylidene-N,N-dimethylcyclohexa-2,5-dien-1-iminium"). Within one
 * ring the charge is on N, "3-methyl-1,3-thiazol-3-ium" (P-73.7 (c)).
 */
export function pickedHere(named: IdentityInput, others: readonly IdentityInput[]): boolean {
  const charged = (w: IdentityInput) => w.atoms.flatMap((a, i) => (a.charge === 1 ? [i] : []));
  const own = charged(named), rings = smallestRings(named.atoms.length, named.bonds.map((b): [number, number] => [b.a, b.b]));
  if (others.some((w) => charged(w).some((x) => !own.includes(x) && !rings.some((r) => r.includes(x) && own.some((n) => r.includes(n)))))) return true;
  const double = named.atoms.map(() => 0);
  for (const b of named.bonds) for (const x of [b.a, b.b]) double[x] += b.order - 1;
  const sixes = rings.filter((r) => r.length === 6), open = sixes.filter((r) => r.every((x) => double[x] === 1) && !likeBenzene(named, r));
  if (!open.length) return false;
  const count = sixes.filter((r) => likeBenzene(named, r)).length, once = named.atoms.flatMap((_, i) => (double[i] === 1 ? [i] : []));
  return own.some((n) => double[n] === 1 && once.some((c) => {
    if (named.atoms[c].el !== "C") return false;
    const left = new Set(once.filter((x) => x !== n && x !== c)), within = named.bonds.filter((b) => left.has(b.a) && left.has(b.b)), pairs = mostPairs(left, within);
    if (pairs.size !== left.size) return false;
    const way = { ...named, bonds: named.bonds.map((b) => (double[b.a] === 1 && double[b.b] === 1 ? { ...b, order: pairs.get(b.a) === b.b ? 2 : 1 } : b)) };
    return sixes.filter((r) => likeBenzene(way, r)).length > count;
  }));
}
/** The order of two rows of numbers by the first that differs. */
const firstLess = (p: readonly number[], q: readonly number[]): number => { const k = p.findIndex((x, i) => x !== q[i]); return k < 0 ? 0 : p[k] - (q[k] ?? 0); };
/** Whether a ring of six can have three double bonds of its own, with every other atom that holds one still holding one. */
function likeBenzene(m: IdentityInput, ring: readonly number[]): boolean {
  // (a sulfonyl group and a triple bond keep what they have)
  const more = m.atoms.map(() => 0);
  for (const b of m.bonds) for (const x of [b.a, b.b]) more[x] += b.order - 1;
  const all = new Set(m.bonds.flatMap((b) => (b.order === 2 && more[b.a] === 1 && more[b.b] === 1 ? [b.a, b.b] : []))), own = new Set(ring);
  const paired = (on: ReadonlySet<number>) => mostPairs(on, m.bonds.filter((b) => on.has(b.a) && on.has(b.b))).size === on.size;
  return ring.every((x) => all.has(x)) && paired(own) && paired(new Set([...all].filter((x) => !own.has(x))));
}

/** One drawing of an ion with very many: each charge on the atom, of those the rule leaves it, that comes first in the order the atoms have without charges and double bonds, which no drawing changes. */
function eachByItself(m: IdentityInput, from: (w: IdentityInput) => number[], within: readonly boolean[]): IdentityInput {
  const order = canonicalPlaces({ atoms: m.atoms.map(({ el, hs }) => ({ el, hs })), bonds: m.bonds.map(({ a, b }) => ({ a, b, order: 1 })) })?.places;
  if (!order) return m;
  return from(m).reduce((w, n) => {
    const ways = [{ way: w, to: n }, ...moved(w, n, within).map((way) => ({ way, to: way.atoms.findIndex((a, i) => a.charge === 1 && !w.atoms[i].charge) }))];
    const left = plainest(ways.map((x) => x.way), within);
    return ways.filter((x) => left.includes(x.way)).reduce((p, q) => (order[q.to] < order[p.to] ? q : p)).way;
  }, m);
}
/** How many drawings of one ion are compared. */
const MOST = 64;
/** Every drawing of an ion with such charges, the same ones in the same order whichever it is drawn as: `named` those that its name is taken from, `others` the rest. Of one with very many only one, each of its charges placed by itself. */
export function drawingsOf(m: IdentityInput): { named: IdentityInput[]; others: IdentityInput[] } {
  const asDrawn = { named: [m], others: [] };
  if (!m.atoms.some((a) => a.charge === 1)) return asDrawn;
  const ringed = ringedOf(m), within = m.bonds.map((b, i) => ringed[b.a] && ringed[b.b] && inRing(m, i));
  const from = (w: IdentityInput) => w.atoms.flatMap((_, i) => (mobile(w, i, within) ? [i] : []));
  if (!from(m).length) return asDrawn;
  // (a charge that an atom with a lone pair can have is not on a carbon, which would have six electrons)
  let first = m;
  for (const c of from(m)) if (m.atoms[c].el === "C") first = moved(first, c, within)[0] ?? first;
  const places = (w: IdentityInput) => w.atoms.flatMap((a, i) => (a.charge === 1 ? [i] : [])).join();
  const found = new Map([[places(first), first]]);
  for (const w of found.values()) {
    for (const n of from(w)) for (const o of moved(w, n, within)) if (!found.has(places(o))) found.set(places(o), o);
    if (found.size > MOST) return { named: [eachByItself(first, from, within)], others: [] };
  }
  const all = [...found.values()], named = plainest(all, within);
  const sorted = (ways: readonly IdentityInput[]) => (ways.length < 2 ? [...ways] : [...new Map(ways.map((w) => [identity(w).text, w]))].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)).map(([, w]) => w));
  // (the rest is seldom asked for)
  let others: IdentityInput[] | null = null;
  return { named: sorted(named), get others() { return (others ??= sorted(all.filter((w) => !named.includes(w)))); } };
}
/** Whether two structures are one but for the N on which such a charge is drawn. */
export function sameButForCharge(p: IdentityInput, q: IdentityInput): boolean {
  const [a, b] = [p, q].map((x) => identity(drawingsOf(hydrogensFolded(x)).named[0]).text);
  return a === b;
}
/** The same with the charges on atoms of the same elements: "1,3-benzothiazol-1-ium" has on S the charge that the ion of "1,3-benzothiazol-3-ium" is drawn with on N. */
export function sameOnLikeAtoms(p: IdentityInput, q: IdentityInput): boolean {
  const on = (m: IdentityInput) => m.atoms.flatMap((a) => (a.charge === 1 ? [a.el] : [])).sort().join();
  return on(p) === on(q) && sameButForCharge(p, q);
}
