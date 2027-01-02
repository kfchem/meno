/**
 * Isotopes written in a name (P-82): the structure without them, and the nuclide symbols that go before a part of its name. One of hydrogen
 * is an atom of its own in the structure and is said at the atom that holds it.
 */
import type { IdentityInput } from "../identity";
import { ELEMENTS } from "../elements";
import { symbolOf } from "./isotopes";

type Nuclide = { el: string; mass: number };
/** The isotopes at each atom of the structure without them, and the structure with them, its atoms in the same order and those of hydrogen last. */
export type Heavy = { at: ReadonlyMap<number, readonly Nuclide[]>; seen: IdentityInput };

/** A structure without its isotopes, or null where it has none or has one that stands alone ([2H][2H]); `moved`: where an atom of the structure is in it. */
export function withoutIsotopes(m: IdentityInput): { plain: IdentityInput; heavy: Heavy; moved: (x: number) => number } | null {
  if (!m.atoms.some((a) => a.isotope)) return null;
  const holder = m.atoms.map((a, i) => {
    const on = a.el === "H" && a.isotope && !a.charge ? m.bonds.filter((b) => b.a === i || b.b === i) : [];
    const to = on.length === 1 ? (on[0].a === i ? on[0].b : on[0].a) : -1;
    return to >= 0 && m.atoms[to].el !== "H" ? to : -1;
  });
  if (m.atoms.some((a, i) => a.el === "H" && a.isotope && holder[i] < 0)) return null;
  const order = [...m.atoms.keys()].sort((p, q) => Number(holder[p] >= 0) - Number(holder[q] >= 0) || p - q);
  const to = new Map(order.map((x, i) => [x, i]));
  const n = holder.filter((h) => h < 0).length;
  const moved = (x: number) => (x < 0 ? x : to.get(x)!);
  const atoms = order.map((x) => { const a = m.atoms[x]; return a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(moved) } } : a; }) as IdentityInput["atoms"];
  const bonds = m.bonds.map((b) => ({ ...b, a: moved(b.a), b: moved(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: b.stereo.refs.map(moved) } } : {}) })).sort((p, q) => Number(Math.max(p.a, p.b) >= n) - Number(Math.max(q.a, q.b) >= n)) as IdentityInput["bonds"];
  const seen: IdentityInput = { ...m, atoms, bonds, ...(m.groups ? { groups: m.groups.map((g) => ({ ...g, atoms: g.atoms.map(moved) })) } : {}) };
  const at = new Map<number, Nuclide[]>();
  const add = (i: number, el: string, mass: number) => at.set(i, [...(at.get(i) ?? []), { el, mass }]);
  atoms.forEach((a, i) => a.isotope && (i < n ? add(i, a.el, a.isotope) : add(moved(holder[order[i]]), "H", a.isotope)));
  const plain = atoms.slice(0, n).map(({ isotope: _, tetra, ...a }, i) => {
    const hs = (a.hs ?? 0) + (at.get(i) ?? []).filter((x) => x.el === "H").length;
    return { ...a, hs, ...(tetra && hs < 2 ? { tetra: { ...tetra, neighbours: tetra.neighbours.map((x: number) => (x >= n ? -1 : x)) } } : {}) };
  }) as IdentityInput["atoms"];
  // (a side that only an isotope of hydrogen tells is said by the group across from it, or is none: the labels come from `seen`)
  const without = bonds.filter((b) => b.a < n && b.b < n).map(({ stereo, ...b }) => ({ ...b, ...(stereo && stereo.refs.every((r: number) => r < n) ? { stereo } : {}) })) as IdentityInput["bonds"];
  return { plain: { ...seen, atoms: plain, bonds: without }, heavy: { at, seen }, moved };
}

/** An atom of a part with the place it has there, "" for none; `room`: the hydrogen it has without isotopes. */
export type Spot = { atom: number; locant: string; el: string; room: number };

/** Whether the isotopes on a part need their places said: not where every atom of the element, or all hydrogen, is the same nuclide, nor on a part's only atom for them (P-82.6.1.2, .3). */
export function placesNeeded(heavy: Heavy, spots: readonly Spot[]): boolean {
  const all = spots.flatMap((s) => (heavy.at.get(s.atom) ?? []).map((x) => ({ ...x, s })));
  return all.some(({ el, mass, s }) => {
    const like = all.filter((x) => x.el === el && x.mass === mass);
    if (el !== "H") return like.length < spots.filter((x) => x.el === el).length;
    const held = spots.filter((x) => x.room > 0), whole = like.length === held.reduce((x, h) => x + h.room, 0);
    return !whole && (s.el !== "C" || held.length > 1);
  });
}

/** Whether one isotope is on a parent without groups whose atoms are all alike: no place is said, as in "chloroethane" and "chlorobenzene" (P-82.6.1.1, P-14.3.4.2). */
export const oneOfLike = (heavy: Heavy, spots: readonly Spot[]): boolean =>
  spots.reduce((n, s) => n + (heavy.at.get(s.atom)?.length ?? 0), 0) === 1 && spots.every((s) => s.el === spots[0].el && s.room === spots[0].room);

/**
 * Whether every hydrogen of a part is the same isotope and the text leaves the name open: places said for the part's other groups beside P-82.6.1.3, which says none
 * ("(1,1,1,3,3,3-2H6)propan-2-one"), or one on O or N counted with those on carbon ("(2H6)phenol"). Right either way, and not said to be the preferred name.
 */
export const wholly = (heavy: Heavy, spots: readonly Spot[], needed: boolean): boolean => {
  const on = spots.filter((s) => heavy.at.get(s.atom)?.some((x) => x.el === "H"));
  return on.length > 1 && !placesNeeded(heavy, spots) && (needed || on.some((s) => s.el !== "C"));
};

/** The symbols of a part's isotopes in their brackets, by letter and then by mass (P-82.3), with the places where `told`; "" for none. */
export function symbols(heavy: Heavy, spots: readonly Spot[], told: boolean, by: (p: string, q: string) => number): string {
  const kinds = new Map<string, { el: string; mass: number; on: Spot[] }>();
  for (const s of spots) for (const x of heavy.at.get(s.atom) ?? []) {
    const k = kinds.get(symbolOf(x)) ?? { ...x, on: [] };
    k.on.push(s);
    kinds.set(symbolOf(x), k);
  }
  const said = [...kinds.values()].sort((p, q) => (p.el < q.el ? -1 : p.el > q.el ? 1 : p.mass - q.mass)).map(({ el, mass, on }) => {
    // (the only atom of its element needs no place beside others that have one, P-82.6.1.2)
    const at = told && (el === "H" || spots.filter((s) => s.el === el).length > 1) ? on.map((s) => s.locant).filter(Boolean).sort(by) : [];
    // (the number is said where a place has room for more than one, P-82.2.1)
    return `${at.length ? `${at.join(",")}-` : ""}${symbolOf({ el, mass })}${on.length > 1 || (el === "H" && on[0].room > 1) ? on.length : ""}`;
  });
  return said.length ? `(${said.join(",")})` : "";
}

/** The places of a part's isotopes as the numbering is chosen by (P-82.5.2): all together, then those of each nuclide, the heavier first. */
export function placesOf(heavy: Heavy, spots: readonly Spot[]): string[][] {
  const all = spots.flatMap((s) => (heavy.at.get(s.atom) ?? []).map((x) => ({ ...x, locant: s.locant, z: ELEMENTS.findIndex((e) => e.symbol === x.el) })));
  const kinds = [...new Map(all.map((x) => [symbolOf(x), x])).values()].sort((p, q) => q.z - p.z || q.mass - p.mass);
  return [all.map((x) => x.locant), ...kinds.map((k) => all.filter((x) => x.el === k.el && x.mass === k.mass).map((x) => x.locant))];
}

/** The nuclide symbols in a name, which have no part in its order of letters: "(2-13C)", "(2H2,18O)", not the hydrogen a ring's word begins with, "(1H-indol-5-yl)". */
export const SYMBOLS = /\((?:(?:[\dNOS][\d,'NOSa-z^]*-)?\d+[A-Z][a-z]?\d*(?:,(?=[\dNOS])|(?=\))))+\)/g;
