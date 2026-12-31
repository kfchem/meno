/**
 * The atoms' charges of MMFF94 (T. A. Halgren, J. Comput. Chem. 1996, 17, 616, equations 15 and 17): each atom's formal charge, shared among
 * the atoms that are alike but for how they are drawn; half of a negative one (a quarter to each side of a nitrogen between two) given to its
 * neighbours; and what each bond adds to one of its atoms and takes from the other.
 */
import type { Typed } from "./types";
import { increment, partialIncrements, properties } from "./tables";

/** The formal charge (table 3) of an atom of each symbolic type that always has the same one. */
const FORMAL: ReadonlyMap<string, number> = new Map([
  ...["NR+", "O+", "O=+", "N+=C", "N+=N", "NPD+", "N5A+", "N5B+", "N5+", "LI+", "NA+", "K+", "CU+1"].map((s) => [s, 1] as const),
  ...["FE+2", "ZN+2", "CA+2", "CU+2", "MG+2"].map((s) => [s, 2] as const),
  ["FE+3", 3],
  ...["OM", "OM2", "NM", "SM", "F-", "CL-", "BR-"].map((s) => [s, -1] as const),
  ...["O2CM", "S2CM", "OSMS", "SSMO"].map((s) => [s, -1 / 2] as const),
  ["O3N", -1 / 3],
  ["O4CL", -1 / 4],
]);

/** The formal charge each atom has before any is given on: a group's charge in equal parts on its like end atoms. */
export function sharedFormal(typed: Typed): number[] {
  const { symbols, drawn, rings } = typed;
  const shared = symbols.map((s) => FORMAL.get(s) ?? 0);
  // an amidinium's and a guanidinium's, by the carbon between, before a ring of five gives its nitrogens their own type (table 3: 1/2 and 1/3)
  for (const all of typed.cations) for (const i of all) shared[i] += 1 / all.length;
  drawn.el.forEach((el, i) => {
    if (el !== "S" && el !== "P") return;
    const ends = drawn.links[i].map((l) => l.to).filter((j) => ["O-S", "O2S", "O3S", "O4S", "OP", "O2P", "O3P", "O4P", "S-P"].includes(symbols[j]));
    const imides = drawn.links[i].map((l) => l.to).filter((j) => symbols[j] === "NM" || symbols[j] === "NSO");
    const charge = [i, ...ends, ...imides].reduce((s, j) => s + drawn.charge[j], 0) - imides.reduce((s, j) => s + shared[j], 0);
    for (const j of ends) shared[j] = charge / ends.length;
  });
  for (const ring of rings.aromatic) {
    const alike = ring.filter((i) => symbols[i] === "N5M");
    for (const i of alike) shared[i] = alike.reduce((s, j) => s + drawn.charge[j], 0) / alike.length;
  }
  if (symbols.includes("NR%")) drawn.links.forEach((ls, i) => symbols[i] === "NR%" && ls.some((l) => symbols[l.to] === "NSP") && (shared[i] = 1));
  return shared;
}

/**
 * The class of a bond (paper V, p. 620): 1 for a single one between two atoms that could have a multiple one, or of two aromatic rings; else 0, as a
 * bond of an aromatic ring is, whichever way it is drawn (the field lists an imidazolium's C-N so alone).
 */
export function bondClass({ types, rings }: Typed, i: number, j: number, order: number): 0 | 1 {
  if (order !== 1) return 0;
  if (rings.aromatic.some((r) => r.includes(i) && r.includes(j))) return 0;
  const [p, q] = [properties().get(types[i])!, properties().get(types[j])!];
  // (an aromatic atom with a bond out of its rings to another such has a type that says so too)
  return p.betweenMultiple && q.betweenMultiple ? 1 : 0;
}

export type Charges = {
  charges: number[];
  /** The bonds whose increment the tables do not list, made by the rule for them (equation 17). */
  byRule: { a: number; b: number }[];
};

export function mmffCharges(typed: Typed): Charges {
  const { types, drawn } = typed;
  const formal = sharedFormal(typed);
  const part = (i: number) => partialIncrements().get(types[i])!;
  const charges = formal.map((q, i) => q * (1 - drawn.links[i].length * part(i).given));
  const byRule: Charges["byRule"] = [];
  drawn.links.forEach((links, i) => {
    for (const { to, order } of links) {
      charges[to] += part(i).given * formal[i];
      if (to < i) continue;
      const listed = increment(bondClass(typed, i, to, order), types[i], types[to]);
      if (listed === undefined) byRule.push({ a: i, b: to });
      const by = listed ?? part(to).part - part(i).part;
      charges[to] += by;
      charges[i] -= by;
    }
  });
  return { charges, byRule };
}
