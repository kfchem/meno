/**
 * The formula and masses of a structure drawn (lib/chem/masses): its labels as the groups they name, the hydrogens it does not show, its
 * repeat units as often as they say. A structure is what ./pieces `structuresApart` gives: a salt drawn as parts that Meno keeps as one
 * compound is one, its ions its parts.
 */
import { isElementSymbol } from "../../../../lib/chem/elements";
import { massesOf, type Composition, type Counted, type Masses } from "../../../../lib/chem/masses";
import type { Model } from "../store/types";
import { labelsAsAtoms } from "./atomsHeld";
import { readIn, undrawnHydrogens } from "./drawing";
import { fragmentsOf } from "./pieces";
import { timesOf, unitsDrawn } from "./repeatUnits";

const QUERY = "A query has no one formula";

/** Why an atom leaves the formula open; null where it does not. */
function openWhy(a: Model["atoms"][number], reads: string): string | null {
  if (a.list || a.hCount != null) return QUERY;
  if (a.el === "D" || a.el === "T") return null;
  if (a.el === "*") return "An atom not named has no formula";
  if (a.el === "R#") return `R${a.rgroups?.[0] ?? ""} has no formula`;
  return isElementSymbol(a.el) && isElementSymbol(reads) ? null : `${a.el} has no formula`;
}

/** What `part`, one structure, is made of, and each molecule or ion in it; or the one reason it has no formula. */
export function compositionOfDrawn(part: Model): { whole: Composition; parts: Composition[] } | { why: string } {
  if (!part.atoms.length) return { why: "Nothing is drawn" };
  const units = timesOf(part);
  if ("why" in units) return { why: units.why.charAt(0).toUpperCase() + units.why.slice(1) };
  const { drawing, from } = labelsAsAtoms(part);
  const model = drawing as Model;
  const read = readIn(model);
  // (the star at the middle of a ring or chain a metal binds by its face is no atom)
  const middles = new Set(model.bonds.flatMap((b) => (b.endpoints?.length ? [b.a, b.b] : [])));
  const atoms = model.atoms.filter((a) => !(a.el === "*" && middles.has(a.id)));
  for (const a of atoms) {
    const why = openWhy(a, read(a));
    if (why) return { why };
  }
  if (model.bonds.some((b) => b.query)) return { why: QUERY };
  // (a group at any of a ring's atoms takes an H of one of them, which the count of each atom's own bonds does not see)
  if (model.bonds.some((b) => b.endpoints?.length && b.attach !== "all")) return { why: "A bond goes to any of several atoms, so the hydrogens are not known" };
  const hs = undrawnHydrogens(model);
  const drawnAs = (id: number) => from.get(id) ?? id;
  const made = (of: readonly Model["atoms"][number][], over: number): Composition => {
    const counted: Counted[] = [];
    let charge = 0;
    for (const a of of) {
      const n = (units.times.get(drawnAs(a.id)) ?? 1) / over;
      counted.push({ el: a.el, n, ...(a.isotope != null ? { isotope: a.isotope } : {}) }, { el: "H", n: n * (hs.get(a.id) ?? 0) });
      charge += n * (a.charge ?? 0);
    }
    return { atoms: counted, charge };
  };
  // (a molecule wholly in a bracket of its own - five waters - is one, as often as the bracket says)
  const brackets = unitsDrawn(part).map((u) => ({ atoms: new Set(u.atoms), n: Number(u.count) }));
  const joined = fragmentsOf({ atoms: model.atoms, bonds: model.bonds.filter((b) => !b.hydrogen) }, false);
  const held = new Set(joined.flatMap((ids) => [...ids]));
  // (an atom of no bond - a sodium, a chloride - is a part too, and no fragment)
  const apart = [...joined, ...atoms.filter((a) => !held.has(a.id)).map((a) => new Set([a.id]))];
  const parts = apart.flatMap((ids) => {
    const own = atoms.filter((a) => ids.has(a.id));
    return own.length ? [made(own, brackets.reduce((n, b) => (own.every((a) => b.atoms.has(drawnAs(a.id))) ? n * b.n : n), 1))] : [];
  });
  return { whole: made(atoms, 1), parts };
}

/** The numbers of one structure drawn, or the one reason it has none. */
export function massesOfDrawn(part: Model): Masses | { why: string } {
  const of = compositionOfDrawn(part);
  return "why" in of ? of : massesOf(of.whole, of.parts);
}
