/**
 * Isotopes in a name (P-82, P-83): "(2H3)", "(1,1-2H2)", "[2-13C]" before the part that holds them. One of hydrogen becomes an atom of its
 * own, as a SMILES with [2H] has it; any other is its atom's mass number.
 */
import { identity, type IdentityInput } from "../identity";
import { isotopeMass } from "../isotopes";
import { FIRST_ELEMENT, HEAVY_ACID, HEAVY_HYDRIDE, HEAVY_HYDROGEN, HEAVY_HYDROXIDE, HEAVY_WATERS, TWO_HYDROGENS } from "./table/heavyWords";

/** One nuclide symbol: how many, and where; `n` null where no number is said. */
export type Isotope = { el: string; mass: number; n: number | null; /** As many as there are, on carbon or anywhere: a name with "per" does not say which. */ all?: "on carbon" | "anywhere"; locants: string[] };
/** An isotope and what it stands before: the atoms from `from` to `to`, or `atom`. `letter`: on the atoms of that element, "N" and "O". */
export type IsotopeMark = { el: string; mass: number; n: number; letter?: string };

const PLACE = "(?:\\d+[a-z]?'*|[NOSP]'*)";
const NUCLIDE = `(?:(?:${PLACE}(?:, ?${PLACE})*)-)?(?:\\d{1,3}[A-Z][a-z]?|[DT])\\d*`;
const LIST = new RegExp(`\\(${NUCLIDE}(?:, ?${NUCLIDE})*\\)(-?)`, "y");
const EACH = new RegExp(`(?:((?:${PLACE})(?:, ?${PLACE})*)-)?(?:(\\d{1,3})([A-Z][a-z]?)|([DT]))(\\d*)(?:, ?|$)`, "g");

/**
 * The isotopes said at `at`, or null. "(2H)-" alone is how hydrogen of a ring is said too, and right behind a number "(2H)" always is
 * (P-14.7): neither is an isotope.
 */
export function isotopesAt(as: string, at: number): { isotopes: Isotope[]; end: number } | null {
  LIST.lastIndex = at;
  const m = as[at] === "(" && !/\d/.test(as[at - 1] ?? "") ? LIST.exec(as) : null;
  if (!m) return null;
  const isotopes = [...m[0].slice(1, m[1] ? -2 : -1).matchAll(EACH)].map(([, places, mass, el, letter, n]): Isotope => ({
    el: letter ? "H" : el,
    mass: letter ? { D: 2, T: 3 }[letter as "D" | "T"] : Number(mass),
    n: n ? Number(n) : null,
    locants: places ? places.split(/, ?/) : [],
  }));
  if (isotopes.some((i) => i.n === 0 || (i.el === "H" && i.mass === 1) || isotopeMass(i.el, i.mass) == null)) return null;
  if (m[1] && isotopes.length === 1 && isotopes[0].el === "H" && isotopes[0].n == null && !isotopes[0].locants.length) return null;
  return { isotopes, end: at + m[0].length };
}

export const symbolOf = ({ el, mass }: { el: string; mass: number }) => `${mass}${el}`;

/** What isotopes are put on: `h` is the hydrogen an atom holds without atoms of its own. */
type Made = { atoms: { el: string; charge: number; h: number; isotope?: number }[]; bonds: { a: number; b: number; order: number }[] };

/** More ways than these are not listed. */
const MOST = 12;
const TRIED = 1500;

/** `n` taken from places that have room for so many each, every way; null where there are too many to try. */
function picked(room: readonly number[], n: number): number[][] | null {
  let ways: { left: number; of: number[] }[] = [{ left: n, of: [] }];
  for (let i = 0; i < room.length; i++) {
    const after = room.slice(i + 1).reduce((x, r) => x + r, 0);
    ways = ways.flatMap(({ left, of }) => Array.from({ length: Math.min(room[i], left) + 1 }, (_, k) => ({ left: left - k, of: [...of, k] })).filter((w) => w.left <= after));
    if (ways.length > TRIED) return null;
  }
  return ways.map((w) => w.of);
}

const compound = ({ atoms, bonds }: Made) => identity({ atoms: atoms.map(({ h, el, isotope }) => ({ el, hs: h, ...(isotope ? { isotope } : {}) })), bonds }).text;

/**
 * An isotope put on those of `sites` it can be on, each compound once; "none" where it has no place, "many" where there are more than a
 * list is made of. Hydrogen on carbon is meant before hydrogen on another atom, which has its letter, where carbon holds enough of it.
 */
export function placed<T extends Made>(m: T, { el, mass, n }: IsotopeMark, sites: readonly number[]): T[] | "none" | "many" {
  // (hydrogen that is an atom of the structure itself is that of dihydrogen or of a hydride)
  const own = (i: number) => m.atoms[i].el === "H" && !m.atoms[i].isotope && m.bonds.every((b) => (b.a !== i && b.b !== i) || (m.atoms[b.a].el === "H" && m.atoms[b.b].el === "H"));
  const room = (i: number) => (el === "H" ? (m.atoms[i].el === "H" ? Number(own(i)) : m.atoms[i].h) : m.atoms[i].el === el && !m.atoms[i].isotope ? 1 : 0);
  const held = sites.filter((i) => room(i) > 0);
  const total = (all: readonly number[]) => all.reduce((x, i) => x + room(i), 0);
  const carbons = held.filter((i) => m.atoms[i].el === "C");
  const on = el === "H" && total(carbons) >= n ? carbons : held;
  if (total(on) < n) return "none";
  const ways = picked(on.map(room), n);
  if (!ways) return "many";
  const made = new Map<string, T>();
  for (const way of ways) {
    const atoms = m.atoms.map((a) => ({ ...a }));
    const bonds = m.bonds.slice();
    way.forEach((k, j) => {
      if (k && (el !== "H" || atoms[on[j]].el === "H")) { atoms[on[j]].isotope = mass; return; }
      for (let i = 0; i < k; i++) {
        atoms[on[j]].h--;
        bonds.push({ a: on[j], b: atoms.push({ el: "H", charge: 0, h: 0, isotope: mass }) - 1, order: 1 });
      }
    });
    const one = { ...m, atoms, bonds };
    const key = ways.length > 1 ? compound(one) : "";
    if (!made.has(key)) made.set(key, one);
    if (made.size > MOST) return "many";
  }
  return [...made.values()];
}

/** Isotopes said of a compound as a whole, without places: "(2H6)dimethyl sulfoxide", "acetone-d6". Null where they fit nowhere or nowhere in particular. */
export function onWhole(input: IdentityInput, isotopes: readonly Isotope[]): IdentityInput[] | null {
  const own = input.atoms.length;
  let ways: Made[] = [{ atoms: input.atoms.map((a) => ({ el: a.el, charge: a.charge ?? 0, h: a.hs ?? 0, ...(a.isotope ? { isotope: a.isotope } : {}) })), bonds: input.bonds.map(({ a, b, order }) => ({ a, b, order })) }];
  for (const { el, mass, all, ...i } of isotopes) {
    const n = all ? input.atoms.reduce((x, a) => x + (all === "anywhere" || a.el === "C" ? a.hs ?? 0 : 0), 0) : i.n;
    const next = ways.map((w) => placed(w, { el, mass, n: n ?? 1 }, input.atoms.map((_, i) => i)));
    if (next.some((x) => typeof x === "string")) return null;
    ways = next.flatMap((x) => x as Made[]);
  }
  return ways.map((w): IdentityInput => {
    const added = w.bonds.slice(input.bonds.length);
    const atoms = input.atoms.map((a, i) => {
      const heavy = added.find((b) => b.a === i)?.b;
      const isotope = w.atoms[i].isotope;
      return { ...a, hs: w.atoms[i].h, ...(isotope ? { isotope } : {}), ...(a.tetra && heavy != null ? { tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map((x) => (x < 0 ? heavy : x)) } } : {}) };
    });
    return { ...input, atoms: [...atoms, ...w.atoms.slice(own).map(({ el, isotope }) => ({ el, hs: 0, isotope }))], bonds: [...input.bonds, ...added] } as IdentityInput;
  });
}

/** A whole name with isotopes said of all of it, before it or, as bottles have it, behind it: "chloroform-d", "DMSO-d6"; those of the second element of two before its word, "hydrogen (36Cl)chloride" (P-82.2.4). `spans`: what the name is without them. */
export function saidOfWhole(as: string): { spans: (readonly [number, number])[]; each: Isotope[][] } | null {
  const behind = /^(.*[a-z\d)])-[dD](\d*)$/i.exec(as);
  if (behind) return { spans: [[0, behind[1].length]], each: [[{ el: "H", mass: 2, n: behind[2] ? Number(behind[2]) : 1, locants: [] }]] };
  const per = /^per-?deuteri?o-?/i.exec(as);
  if (per) return { spans: [[per[0].length, as.length]], each: (["on carbon", "anywhere"] as const).map((all) => [{ el: "H", mass: 2, n: null, all, locants: [] }]) };
  const before = isotopesAt(as, 0), from = before?.end ?? 0;
  const first = /^([a-z]+) (?=\()/i.exec(as.slice(from)), element = first && FIRST_ELEMENT[first[1].toLowerCase()];
  const inside = element ? isotopesAt(as, from + first![0].length) : null;
  const second = inside && /^[a-z]+$/i.test(as.slice(inside.end)) && inside.isotopes.every((i) => i.el !== element) ? inside : null;
  const isotopes = [...(before?.isotopes ?? []), ...(second?.isotopes ?? [])];
  return isotopes.length && !isotopes.some((i) => i.locants.length) ? { spans: second ? [[from, from + first![0].length], [second.end, as.length]] : [[from, as.length]], each: [isotopes] } : null;
}

/** A name in general use with a word of deuterium or tritium as the name it stands for, with the isotopes: of all its hydrogen or of so much (`each`), or of its hydrides (`hydrides`). */
export function heavyWords(low: string): { name: string; each?: Isotope[]; hydrides?: number } | null {
  const of = (mass: number, n: number | null): Isotope => ({ el: "H", mass, n, ...(n == null ? { all: "anywhere" as const } : {}), locants: [] });
  if (Object.prototype.hasOwnProperty.call(HEAVY_WATERS, low)) return { name: "water", each: [of(HEAVY_WATERS[low].mass, HEAVY_WATERS[low].n)] };
  const acid = HEAVY_ACID.exec(low);
  if (acid) return { name: `hydrogen ${acid[2]}`, each: [of(HEAVY_HYDROGEN[acid[1]], null)] };
  const two = TWO_HYDROGENS.exec(low)?.slice(1).flatMap((w) => HEAVY_HYDROGEN[w] ?? []);
  if (two) return two.length && two[0] !== two[1] ? { name: "dihydrogen", each: two.map((mass) => of(mass, 1)) } : null;
  if (HEAVY_HYDROXIDE[0].test(low)) return { name: low.replace(...HEAVY_HYDROXIDE) };
  const hydride = HEAVY_HYDRIDE.exec(low);
  return hydride ? { name: low.replace(HEAVY_HYDRIDE, (w) => `hydr${w.slice(hydride[1].length)}`), hydrides: HEAVY_HYDROGEN[hydride[0]] } : null;
}

/** An element whose hydrogen a name calls a hydride: none of those that hold it as an acid or an amine does. */
const NO_HYDRIDE = /^(?:C|N|O|F|P|S|Cl|As|Se|Br|Te|I)$/;
/** A structure with an isotope for the hydrogen of its hydrides: on boron, aluminium, tin and the like, and the ions H-. Null where there is none. */
export function onHydrides(input: IdentityInput, mass: number): IdentityInput | null {
  const atoms = input.atoms.map((a) => (a.el === "H" && !a.isotope && a.charge === -1 ? { ...a, isotope: mass } : { ...a })), bonds = input.bonds.slice();
  let some = atoms.some((a, i) => a.isotope && !input.atoms[i].isotope);
  input.atoms.forEach((a, i) => {
    if (a.el === "H" || NO_HYDRIDE.test(a.el) || !a.hs) return;
    some = true;
    atoms[i].hs = 0;
    for (let k = 0; k < a.hs; k++) bonds.push({ a: i, b: atoms.push({ el: "H", hs: 0, isotope: mass } as (typeof atoms)[number]) - 1, order: 1 });
    if (a.tetra) atoms[i] = { ...atoms[i], tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map((x) => (x < 0 ? atoms.length - 1 : x)) } } as (typeof atoms)[number];
  });
  return some ? { ...input, atoms, bonds } : null;
}
