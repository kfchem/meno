/**
 * The cation of a guanidine or an amidine outside rings: its charge is drawn on one N of the carbon and belongs to all of them, so each drawing
 * is the same ion and has one name (P-73.1.2.1, "N,N-dimethylguanidinium"). An N of a ring keeps the charge it is drawn with.
 */
import { hydrogensFolded, identity, type IdentityInput } from "../identity";

const other = (b: { a: number; b: number }, x: number) => (b.a === x ? b.b : b.a);

/** The carbon that holds the N `n` by a double bond, and the other N on it, `free` where the charge of `n` can stand there too: null where there are none, or the sides of that bond are stated. */
export function amidiniumAt(m: IdentityInput, n: number, ringed: readonly boolean[]): { c: number; twice: number; others: readonly { n: number; bond: number; free: boolean }[] } | null {
  const on = (x: number) => m.bonds.flatMap((b, bond) => (b.a === x || b.b === x ? [{ to: other(b, x), order: b.order, stereo: b.stereo, bond }] : []));
  if (m.atoms[n].el !== "N" || ringed[n]) return null;
  const two = on(n).filter((b) => b.order === 2);
  if (two.length !== 1 || two[0].stereo || m.atoms[two[0].to].el !== "C" || ringed[two[0].to]) return null;
  const c = two[0].to;
  const others = on(c).filter((b) => b.to !== n && b.order === 1 && m.atoms[b.to].el === "N").map((b) => {
    const bonds = on(b.to);
    return { n: b.to, bond: b.bond, free: !ringed[b.to] && !m.atoms[b.to].charge && bonds.every((x) => x.order === 1 && !m.atoms[x.to].charge) && bonds.length + (m.atoms[b.to].hs ?? 0) === 3 };
  });
  return others.length ? { c, twice: two[0].bond, others } : null;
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
export function chargeWays(m: IdentityInput, n: number, ringed: readonly boolean[] = ringedOf(m)): IdentityInput[] {
  const at = m.atoms[n].charge === 1 ? amidiniumAt(m, n, ringed) : null;
  return [m, ...(at?.others ?? []).filter((o) => o.free).map((o) => ({
    ...m,
    atoms: m.atoms.map((a, i) => (i === n ? { ...a, charge: 0 } : i === o.n ? { ...a, charge: 1 } : a)),
    bonds: m.bonds.map((b, i) => (i === at!.twice ? { ...b, order: 1 } : i === o.bond ? { ...b, order: 2 } : b)),
  }))];
}

const LIKELY = (m: IdentityInput) => m.atoms.some((a, i) => a.el === "N" && a.charge === 1 && m.bonds.some((b) => b.order === 2 && (b.a === i || b.b === i)));
/** Whether two structures are one but for the N on which such a charge is drawn. */
export function sameButForCharge(p: IdentityInput, q: IdentityInput): boolean {
  if (!LIKELY(p) || !LIKELY(q)) return false;
  const settled = (input: IdentityInput): string => {
    let m = hydrogensFolded(input);
    const ringed = ringedOf(m);
    for (const n of m.atoms.flatMap((a, i) => (a.charge === 1 ? [i] : []))) {
      const ways = chargeWays(m, n, ringed);
      if (ways.length > 1) m = ways.map((w) => ({ w, text: identity(w).text })).sort((x, y) => (x.text < y.text ? -1 : x.text > y.text ? 1 : 0))[0].w;
    }
    return identity(m).text;
  };
  return settled(p) === settled(q);
}
