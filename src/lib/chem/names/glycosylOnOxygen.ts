import type { IdentityInput } from "../identity";

/**
 * A reading with a sugar's group on a carbon that has a double bond, as it is meant where the name says no place: on an oxygen of a hydroxy group of
 * what it stands on, a phenol's first, one structure for each such oxygen. Null where there is none, or a nitrogen with hydrogen may be meant too.
 */
export function glycosylOnOxygen(m: IdentityInput): IdentityInput[] | null {
  const near = (x: number) => m.bonds.flatMap((b) => (b.a === x ? [{ to: b.b, order: b.order }] : b.b === x ? [{ to: b.a, order: b.order }] : []));
  const el = (i: number) => m.atoms[i].el;
  const hs = (i: number) => m.atoms[i].hs ?? 0;
  const flat = (i: number) => el(i) === "C" && near(i).some((n) => n.order === 2 && el(n.to) === "C");
  const beyond = (from: number, not: number) => {
    const seen = new Set([from]);
    for (const x of seen) for (const { to } of near(x)) if (!(x === from && to === not)) seen.add(to);
    return seen;
  };
  const anomeric = (i: number) => el(i) === "C" && near(i).every((n) => n.order === 1) && near(i).filter(({ to }) => el(to) === "O" && !hs(to) && near(to).length === 2).length === 1;
  const ends = m.bonds.flatMap(({ a, b }) => [[a, b], [b, a]]).filter(([x, y]) => anomeric(x) && flat(y) && !beyond(y, x).has(x));
  if (ends.length !== 1) return null;
  const [[sugar, carbon]] = ends;
  const rest = [...beyond(carbon, sugar)];
  const acid = (c: number) => near(c).some((n) => n.order === 2 && el(n.to) === "O");
  const hydroxy = rest.filter((i) => el(i) === "O" && hs(i) === 1 && near(i).length === 1 && !acid(near(i)[0].to));
  const phenols = hydroxy.filter((i) => flat(near(i)[0].to));
  if (!phenols.length && rest.some((i) => el(i) === "N" && hs(i) > 0)) return null;
  const on = phenols.length ? phenols : hydroxy;
  return !on.length ? null : on.map((oxygen) => ({
    ...m,
    atoms: m.atoms.map((a, i) => ({
      ...a,
      ...(i === carbon ? { hs: hs(i) + 1 } : i === oxygen ? { hs: 0 } : {}),
      ...(i === sugar && a.tetra ? { tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map((n) => (n === carbon ? oxygen : n)) } } : {}),
    })),
    bonds: m.bonds.map((b) => ((b.a === sugar && b.b === carbon) || (b.b === sugar && b.a === carbon) ? { ...b, a: sugar, b: oxygen } : b)),
  }));
}
