/**
 * The atoms and bonds a row kept with a molecule in 3D names (docs/WORKSPACE.md, *Atom numbers*): each by its number in the molecule's
 * own order, a haptic bond's star (*) no atom of it and counted in none, and the kind of number said once after them, by the name its
 * menu gives it: "atoms 9 and 18 (atom order)". That order is the molecule's as long as it lasts; an atom map's number or a locant,
 * which the drawing may show today, can be another atom's tomorrow, and the row stays.
 */
import type { Model } from "../store/types";
import { ATOM_NUMBER_KINDS } from "../utils/atomNumbers";

/** A place in a structure: an atom, or a double bond, a chiral axis or a run of cumulated double bonds by its two ends - its atoms by their place in the structure drawn. */
export type StructurePlace = { of: "atom" | "double bond" | "axis" | "cumulated double bonds"; atoms: number[] };

/** What stands between a bond's, an axis's or a run's two atoms. */
const JOINED = { atom: "", "double bond": "=", axis: "\u2013", "cumulated double bonds": "\u2013" } as const;

/** The kind of number said, as its row in the menu names it. */
const KIND = ATOM_NUMBER_KINDS.find((k) => k.kind === "order")!.said.toLowerCase();

const listed = (said: readonly string[]) => (said.length < 2 ? said.join("") : `${said.slice(0, -1).join(", ")} and ${said[said.length - 1]}`);

/** The places given, in words: "atom 9 (atom order)", "atom 2 and the double bond 4=5 (atom order)" - in the drawing given (`part`); by their places alone where none is. */
export function placesSaid(places: readonly StructurePlace[], part?: Pick<Model, "atoms">): string {
  const own: number[] = [];
  for (const a of part?.atoms ?? []) own.push((own[own.length - 1] ?? 0) + (a.el === "*" ? 0 : 1));
  const numbered = (p: StructurePlace) => p.atoms.map((i) => String(own[i] ?? i + 1)).join(JOINED[p.of]);
  const atoms = places.filter((p) => p.of === "atom").map(numbered);
  return `${listed([
    ...(atoms.length ? [`${atoms.length > 1 ? "atoms" : "atom"} ${listed(atoms)}`] : []),
    ...places.filter((p) => p.of !== "atom").map((p) => `the ${p.of} ${numbered(p)}`),
  ])} (${KIND})`;
}
