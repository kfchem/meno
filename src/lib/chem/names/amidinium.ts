/**
 * The cation of a guanidine or an amidine: its charge is drawn on one N of the carbon and belongs to all of them, so each drawing
 * is the same ion and has one name (P-73.1.2.1, "N,N-dimethylguanidinium"). So it is where the carbon is between two N of one ring, as in an
 * imidazolium ion, and where an N on a carbon outside rings is in a ring. Between an N of a ring and one on that ring the charge stays as drawn.
 */
import { hydrogensFolded, identity, type IdentityInput } from "../identity";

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

const LIKELY = (m: IdentityInput) => m.atoms.some((a, i) => a.el === "N" && a.charge === 1 && m.bonds.some((b) => b.order === 2 && (b.a === i || b.b === i)));
/** How many drawings of one ion are compared. */
const MOST = 32;
/** Every drawing of an ion with such charges, the same ones in the same order whichever it is drawn as; of an ion with very many only one. */
export function drawingsOf(m: IdentityInput): IdentityInput[] {
  if (!LIKELY(m)) return [m];
  const ringed = ringedOf(m);
  const sorted = (ways: readonly IdentityInput[]) => [...new Map(ways.map((w) => [identity(w).text, w]))].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)).map(([, w]) => w);
  let ways = [m];
  for (const n of m.atoms.flatMap((a, i) => (a.charge === 1 ? [i] : []))) {
    ways = ways.flatMap((w) => chargeWays(w, n, ringed, true));
    if (ways.length > 1) ways = sorted(ways);
    if (ways.length > MOST) ways = ways.slice(0, 1);
  }
  return ways;
}
/** Whether two structures are one but for the N on which such a charge is drawn. */
export function sameButForCharge(p: IdentityInput, q: IdentityInput): boolean {
  if (!LIKELY(p) || !LIKELY(q)) return false;
  const [a, b] = [p, q].map((x) => identity(drawingsOf(hydrogensFolded(x))[0]).text);
  return a === b;
}
