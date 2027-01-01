/**
 * Where a pattern, a SMARTS, is found on a page (docs/EDITOR-2D.md, *A pattern typed in the field*): in each structure drawn, as the
 * compound it is - its labels drawn out, its repeat units there as often as their counts say - and in each molecule in 3D, as its bonds
 * join it. Given as the page's own atoms and bonds: a place inside a label is the label, a hydrogen counted and not drawn is no atom of
 * the page. Run in a worker (./patternWorker) by ./patternOff.
 */
import { readSmarts, smartsFound, smartsTarget, type Smarts, type SmartsTarget } from "../../../../lib/chem/smarts";
import type { IdentityInput } from "../../../../lib/chem/identity";
import type { ParsedAtom, ParsedBond } from "../../../../lib/chem/molecule";
import type { Model } from "../store/types";
import { faceOnInputOf, labelsDrawnOut, withGroups } from "./identityOf";
import { structuresOf } from "./pieces";
import { unitsWritten } from "./repeatUnits";

/** A molecule in 3D, as it is asked: what its atoms and bonds are, not where they lie. */
export type SolidAsked = { id: number; atoms: readonly Pick<ParsedAtom, "el" | "charge" | "isotope" | "radical">[]; bonds: readonly Pick<ParsedBond, "a1" | "a2" | "order" | "quadruple">[] };
/** What is asked: the pattern, and the page it is looked for on, its number another where the page is (what is made of the page once is kept for the next pattern). */
export type PatternAsked = { smarts: string; page: number; model: Model; molecules: readonly SolidAsked[] };
/**
 * Where it is found: among the structures drawn, how many places in how many of them, with the page's atoms and bonds they take; and the
 * molecules in 3D that hold it, each with its places and their atoms, by index. `untold`: how many it could not tell of, or not all of.
 */
export type PatternFound = {
  drawn: { places: number; structures: number; atoms: number[]; bonds: number[]; untold: number };
  solid: { in: { id: number; places: number; atoms: number[] }[]; untold: number };
};

/** How many steps one structure's search takes before it stops, unfinished: a pattern made to be hard takes some tenths of a second there, not the worker. */
const STEPS = 200_000;
/** The most atoms a molecule in 3D is looked through with: a protein's rings and aromatic systems would take the worker many seconds. */
export const SOLID_MOST = 3000;
const HYDROGEN_BOND = 10;

/** A structure drawn, as a pattern sees it, with the page's atom for each of its atoms. */
type Drawn = { target: SmartsTarget; at: number[]; bonds: Model["bonds"] };
type Solid = { id: number; target: SmartsTarget | null };

/** The structure `part` as `structureInputOf` (./identityOf) asks of it, and each of its atoms' own on the page, by id. */
function drawnAs(part: Model): Drawn {
  const written = unitsWritten(part);
  const [model, atomOf] = "why" in written ? [part, new Map<number, number>()] : [written.model, written.atomOf];
  const inLabel = new Map<number, number>();
  const drawn = labelsDrawnOut(model, inLabel);
  // (the stars of ligands bound face-on come after the drawing's atoms, and no atom of a pattern lies on one)
  const at = drawn.atoms.map((a) => {
    const id = inLabel.get(a.id) ?? a.id;
    return atomOf.get(id) ?? id;
  });
  return { target: smartsTarget(withGroups(faceOnInputOf(drawn).input, drawn)), at, bonds: part.bonds };
}

/** A molecule in 3D as a pattern sees it: every hydrogen an atom of it, and no centre's configuration stated. */
function solidAs(m: SolidAsked): SmartsTarget {
  const input: IdentityInput = {
    atoms: m.atoms.map((a) => ({ el: a.el, hs: 0, ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.radical ? { radical: a.radical } : {}) })),
    // (a file's bond types 1 to 4 are orders, 4 the aromatic one; a coordination bond and the rest count as one)
    bonds: m.bonds.flatMap((b) => (b.order === HYDROGEN_BOND ? [] : [{ a: b.a1, b: b.a2, order: b.order <= 4 ? b.order : 1, ...(b.quadruple ? { quadruple: true as const } : {}) }])),
  };
  return smartsTarget(input);
}

let made: { page: number; drawn: Drawn[]; solid: Solid[] } | null = null;
/** What the page is to a pattern: made once for all that are asked of it. */
function pageAs(asked: PatternAsked) {
  if (made?.page === asked.page) return made;
  const structures = structuresOf(asked.model);
  const of = new Map(structures.flatMap((ids, i) => ids.map((id) => [id, i] as const)));
  const parts: Model[] = structures.map(() => ({ atoms: [], bonds: [] }));
  for (const a of asked.model.atoms) parts[of.get(a.id)!].atoms.push(a);
  for (const b of asked.model.bonds) if (of.get(b.a) === of.get(b.b)) parts[of.get(b.a)!].bonds.push(b);
  made = { page: asked.page, drawn: parts.map(drawnAs), solid: asked.molecules.map((m) => ({ id: m.id, target: m.atoms.length > SOLID_MOST ? null : solidAs(m) })) };
  return made;
}

/** Whether a pattern asks for a configuration - a hand, or the sides of a double bond - which a molecule in 3D is not read for here. */
const asksConfiguration = (p: Smarts): boolean =>
  p.atoms.some((a) => a.tests.some((some) => some.some((all) => all.some(({ test }) => test.is === "mark" || (test.is === "inside" && asksConfiguration(test.pattern)))))) ||
  p.bonds.some((b) => b.tests.some((some) => some.some((all) => all.some(({ test }) => test.is === "up" || test.is === "down"))));

/** Where the pattern is found on the page. A SMARTS Meno does not read throws, as its reader does. */
export function patternPlaces(asked: PatternAsked): PatternFound {
  const pattern = readSmarts(asked.smarts);
  const page = pageAs(asked);
  const atoms = new Set<number>();
  const bonds = new Set<number>();
  const drawn = { places: 0, structures: 0, untold: 0 };
  for (const s of page.drawn) {
    const { found, finished } = smartsFound(pattern, s.target, "unique", STEPS);
    if (!finished) drawn.untold++;
    // (a place of hydrogens alone that are counted, not drawn, is nothing to select)
    const places = found.map((map) => map.map((k) => (k < 0 ? undefined : s.at[k]))).filter((map) => map.some((id) => id !== undefined));
    if (!places.length) continue;
    drawn.places += places.length;
    drawn.structures++;
    const joined = new Map<string, number>(s.bonds.flatMap((b) => [[`${b.a},${b.b}`, b.id] as const, [`${b.b},${b.a}`, b.id] as const]));
    for (const map of places) {
      for (const id of map) if (id !== undefined) atoms.add(id);
      for (const b of pattern.bonds) {
        const bond = joined.get(`${map[b.a]},${map[b.b]}`);
        if (bond !== undefined) bonds.add(bond);
      }
    }
  }
  const solid: PatternFound["solid"] = { in: [], untold: 0 };
  const noHand = asksConfiguration(pattern);
  for (const m of page.solid) {
    if (!m.target || noHand) {
      solid.untold++;
      continue;
    }
    const { found, finished } = smartsFound(pattern, m.target, "unique", STEPS);
    if (!finished) solid.untold++;
    const places = found.map((map) => map.filter((k) => k >= 0)).filter((map) => map.length);
    if (places.length) solid.in.push({ id: m.id, places: places.length, atoms: [...new Set(places.flat())] });
  }
  return { drawn: { ...drawn, atoms: [...atoms], bonds: [...bonds] }, solid };
}
