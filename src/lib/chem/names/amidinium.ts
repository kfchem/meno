/**
 * The cation of a guanidine or an amidine: its charge is drawn on one N of the carbon and belongs to all of them, so each drawing
 * is the same ion and has one name (P-73.1.2.1, "N,N-dimethylguanidinium"). So it is where the carbon is between two N of one ring, as in an
 * imidazolium ion or, over more of its double bonds, a pyrazolium ion, and where an N on a carbon outside rings is in a ring. Where an N of a ring and one on that ring share the charge, over one
 * carbon or over more of the ring's double bonds ("4-amino-1-methylpyridin-1-ium"), it is written on the N of the ring: no rule was found that
 * says which, and neither name is said to be the preferred one.
 */
import { hydrogensFolded, identity, type IdentityInput } from "../identity";
import { PARENT_ELEMENTS } from "../perception/locants";
import { mostPairs } from "../perception/matching";
import { smallestRings } from "../perception/rings";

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
  if (!twice(n)) return [];
  const lonePair = (x: number) => (m.atoms[x].charge ?? 0) <= 0 && !twice(x) && on[x].every((b) => b.to === n || !m.atoms[b.to].charge) && on[x].length + (m.atoms[x].hs ?? 0) - (m.atoms[x].charge ?? 0) === (/^(?:N|P|As)$/.test(m.atoms[x].el) ? 3 : /^(?:O|S|Se|Te)$/.test(m.atoms[x].el) ? 2 : -1);
  const held = new Set([n]), ends = new Set<number>();
  for (const x of held) for (const b of on[x]) {
    // (an atom whose double bond is none of these keeps it)
    if (over(b.bond) && twice(b.to, false)) held.add(b.to);
    else if (x !== n && lonePair(b.to) && pair(b.to, b.bond)) ends.add(b.to);
  }
  held.delete(n);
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
/** An ion with each charge that an N on a ring shares with one of the ring on that of the ring; in several ways where several N of the ring can have it, the same ones whichever it is drawn on. */
function chargesInRings(m: IdentityInput): IdentityInput[] {
  const ringed = ringedOf(m);
  const at = m.atoms.flatMap((a, i) => (a.el === "N" && a.charge === 1 && m.bonds.some((b) => b.order === 2 && (b.a === i || b.b === i)) ? [i] : []));
  if (!at.length) return [m];
  const within = m.bonds.map((b, i) => ringed[b.a] && ringed[b.b] && inRing(m, i));
  const moved = (w: IdentityInput, n: number) => sharedWith(w, n, (x, by) => w.atoms[x].el === "N" && !w.atoms[x].charge && within[by], (i) => !w.bonds[i].stereo && (within[i] || (w.bonds[i].order === 2 && (w.bonds[i].a === n || w.bonds[i].b === n)))).map(({ to, pairs }): IdentityInput => {
    // (only the double bonds on the way from the one to the other change)
    const change = new Set<number>();
    for (let x = to; x !== n;) {
      const y = pairs.get(x)!, before = w.bonds.findIndex((b, i) => b.order === 2 && !change.has(i) && (b.a === y || b.b === y));
      change.add(w.bonds.findIndex((b) => (b.a === x && b.b === y) || (b.a === y && b.b === x))).add(before);
      x = other(w.bonds[before], y);
    }
    return { ...w, atoms: w.atoms.map((a, i) => (i === n ? { ...a, charge: 0 } : i === to ? { ...a, charge: 1 } : a)), bonds: w.bonds.map((b, i) => (change.has(i) ? { ...b, order: 3 - b.order } : b)) };
  });
  return at.reduce<IdentityInput[]>((ways, n) => ways.flatMap((w) => {
    const ions = moved(w, n);
    return ringed[n] || !ions.length ? [w, ...ions] : ions;
  }), [m]);
}
/**
 * Of the drawings of one ion those that a name is taken from: an N with three bonds of rings has a charge only by the lambda convention, which the name does without where
 * it can (P-73.4); and "9H-purin-1-ium" has the double bonds of a ring of six as they are drawn, where "1H-purin-9-ium" has not (no rule: no such name is said to be the preferred one).
 */
function plainest(ways: readonly IdentityInput[], ringed: readonly boolean[]): readonly IdentityInput[] {
  if (ways.length < 2) return ways;
  const [m] = ways, within = m.bonds.map((b, i) => ringed[b.a] && ringed[b.b] && inRing(m, i));
  const sixes = smallestRings(m.atoms.length, m.bonds.map((b): [number, number] => [b.a, b.b])).filter((r) => r.length === 6);
  const least = (of: (w: IdentityInput) => number, all: readonly IdentityInput[]) => { const n = all.map(of), low = Math.min(...n); return all.filter((_, i) => n[i] === low); };
  const joint = (w: IdentityInput) => w.atoms.filter((a, i) => a.charge === 1 && m.bonds.filter((b, k) => within[k] && (b.a === i || b.b === i)).length > 2).length;
  return least((w) => -sixes.filter((r) => likeBenzene(w, r)).length, least(joint, ways));
}
/** Whether a ring of six can have three double bonds of its own, with every other atom that holds one still holding one. */
function likeBenzene(m: IdentityInput, ring: readonly number[]): boolean {
  const all = new Set(m.bonds.flatMap((b) => (b.order > 1 ? [b.a, b.b] : []))), own = new Set(ring);
  const paired = (on: ReadonlySet<number>) => mostPairs(on, m.bonds.filter((b) => on.has(b.a) && on.has(b.b))).size === on.size;
  return ring.every((x) => all.has(x)) && paired(own) && paired(new Set([...all].filter((x) => !own.has(x))));
}

const LIKELY = (m: IdentityInput) => m.atoms.some((a, i) => a.el === "N" && a.charge === 1 && m.bonds.some((b) => b.order === 2 && (b.a === i || b.b === i)));
/** How many drawings of one ion are compared. */
const MOST = 32;
/** Every drawing of an ion with such charges, the same ones in the same order whichever it is drawn as; of an ion with very many only one. */
export function drawingsOf(m: IdentityInput): IdentityInput[] {
  if (!LIKELY(m)) return [m];
  const ringed = ringedOf(m);
  const sorted = (ways: readonly IdentityInput[]) => [...new Map(ways.map((w) => [identity(w).text, w]))].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)).map(([, w]) => w);
  let ways = chargesInRings(m);
  if (ways.length > 1) ways = sorted(ways);
  // (a charge that went to another N has gone from the first: both are asked)
  for (const n of new Set(ways.flatMap((w) => w.atoms.flatMap((a, i) => (a.charge === 1 ? [i] : []))))) {
    ways = ways.flatMap((w) => chargeWays(w, n, ringed, true));
    if (ways.length > 1) ways = sorted(ways);
    if (ways.length > MOST) ways = ways.slice(0, 1);
  }
  return [...plainest(ways, ringed)];
}
/** Whether two structures are one but for the N on which such a charge is drawn. */
export function sameButForCharge(p: IdentityInput, q: IdentityInput): boolean {
  if (!LIKELY(p) || !LIKELY(q)) return false;
  const [a, b] = [p, q].map((x) => identity(drawingsOf(hydrogensFolded(x))[0]).text);
  return a === b;
}
