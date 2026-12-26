import type { Molecule, ParsedAtom, ParsedBond } from "../../../../lib/chem/molecule";
import { writeMolfile3d } from "../../../../lib/chem/molWriter";
import { bondChanges, type ReactionMap } from "../../../../lib/chem/reactionMap";
import { reactionMeant } from "../../../../lib/chem/reactionScheme";
import * as read from "../../../../lib/chem/arrowSides";
import type { ArrowReaction, HowTaken } from "../../../../lib/chem/arrowSides";
import type { Cycle } from "../../../../lib/chem/cycle";
import type { HeadReaction } from "../../../../lib/chem/arrowBranches";
import type { Arrow, ArrowAtomMap, Model, Molecule3D, Plus, EditorState } from "../store/types";
import { signatureOf, signedStill } from "../utils/drawnLink";
import { symmetryOrbits } from "../../../../lib/chem/identity";
import { cipIn3d } from "../../../../lib/chem/cip/in3d";
import { locants } from "../../../../lib/chem/perception/locants";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { heavyAtomsKept } from "./heavyAtoms";
import { partFormula, structuresIn } from "./cleanUp";
import { notStatedIn } from "./make3d";
import { aloneNumbers, schemeNumbers } from "./schemeNumbers";

/**
 * A drawn reaction's atom map (docs/ATOM-MAPPING.md, *On a drawn scheme*):
 * which structures an arrow's reaction is, the map kept on the arrow, and
 * what it shows on the drawing - a number by each heavy atom, the same on
 * either side, and the bonds made, broken or changed in order marked as
 * reacting centres. The map itself is the full one, every hydrogen in it,
 * worked out on the structures in 3D; the numbers are read off it.
 */

/** How many maps, best first, are kept for "Other map". */
export const MAPS_KEPT = 100;

const counted = (part: Parameters<read.AtomsCounted>[0]) => heavyAtomsKept(part as Model);

/** What an arrow's reaction is (lib/chem/arrowSides `reactionOf`), the page's labels read for their atoms. */
export const reactionOf = (model: Model, arrow: Arrow, pluses: readonly Plus[], arrows: readonly Arrow[], cycles?: readonly Cycle[]): ArrowReaction => read.reactionOf(model, arrow, pluses, arrows, counted, cycles);

/** An arrow's reactions, one to each of its heads (lib/chem/arrowSides `reactionsRead`). */
export const reactionsRead = (model: Model, arrow: Arrow, pluses: readonly Plus[], arrows: readonly Arrow[], cycles?: readonly Cycle[]): (HeadReaction<Model, Arrow, Plus> & ArrowReaction)[] => read.reactionsRead(model, arrow, pluses, arrows, counted, cycles);

/** The compounds on an arrow's sides, past each of its heads, in reading order (lib/chem/arrowSides `headSides`). */
export const headSides = (model: Model, arrow: Arrow, pluses: readonly Plus[], arrows: readonly Arrow[], cycles?: readonly Cycle[]): read.HeadSides => read.headSides(model, arrow, pluses, arrows, counted, cycles);

/** Atoms whose hydrogens are written before them where they stand alone: H2O, HCl. */
const HYDROGENS_FIRST = new Set(["O", "S", "Se", "Te", "F", "Cl", "Br", "I"]);

/** Structures named in a sentence, each by its formula: "HCl", "H2O and CH4O", "2 HCl". */
export function structuresNamed(model: Model, structures: readonly (readonly number[])[]): string {
  const named = structures.map((ids) => {
    const part = { atoms: model.atoms.filter((a) => ids.includes(a.id)), bonds: model.bonds.filter((b) => ids.includes(b.a) && ids.includes(b.b)) } as Model;
    const formula = partFormula(part);
    const [only, ...more] = part.atoms;
    // (an atom alone as its label is written: the hydrogens a formula in Hill's order writes by the alphabet)
    const written = !more.length && isElementSymbol(only.el) ? new RegExp(`^(?:(${only.el})(H\\d*)|(H\\d*)(${only.el}))(?![a-z])(.*)$`).exec(formula) : null;
    if (!written) return formula;
    const [hydrogens, charge] = [written[2] ?? written[3], written[5]];
    return `${HYDROGENS_FIRST.has(only.el) ? hydrogens + only.el : only.el + hydrogens}${charge}`;
  });
  const each = [...new Set(named)].map((name) => ({ name, n: named.filter((of) => of === name).length })).map(({ name, n }) => (n > 1 ? `${n} ${name}` : name));
  return each.length > 1 ? `${each.slice(0, -1).join(", ")} and ${each[each.length - 1]}` : (each[0] ?? "");
}

/** How each structure of an arrow's `either` is drawn where this step makes it, in sentences: those drawn alike in one, and nothing of one that no drawing gives it. */
function howSaid(model: Model, either: readonly number[][], how: readonly (HowTaken | null)[]): string {
  const alike = new Map<string, number[][]>();
  either.forEach((ids, i) => {
    const of = how[i];
    if (!of) return;
    const close = of.gap ? ", and close the gap it leaves" : "";
    const instead = of.instead && structuresNamed(model, of.instead);
    const said = instead ? ` and not ${instead}, draw ${instead} over the next arrow${close}.` : `, draw it ${of.place} the product with a plus sign between them${close}.`;
    alike.set(said, [...(alike.get(said) ?? []), ids]);
  });
  const all = [...alike.values()].some((of) => of.length === either.length);
  return [...alike].map(([said, of]) => ` If this step makes ${all ? (of.length === 1 ? "it" : "one") : structuresNamed(model, of).replace(/ and /, " or ")}${said}`).join("");
}

/**
 * What is said once an arrow's map is made, or null: the structures left out of its reaction (`reactionOf`), those the drawing gives to
 * no one arrow (`left`) and those the next step has that this one may have made (`either`), each by its formula with how it is taken in
 * (`howSaid`); and, of the `map` made, the drawn atoms it does not pair (`partialSaid`).
 */
export function mapMadeSaid(model: Model, { left, either, how }: Pick<ArrowReaction, "left" | "either" | "how">, map?: ArrowAtomMap): string | null {
  const one = (of: readonly unknown[]) => of.length === 1;
  const partial = map ? partialSaid(map, ["the reactants", "the products"]) : null;
  const said = [
    ...(left.length ? [`${structuresNamed(model, left)} could be this arrow's or another's, so ${one(left) ? "it was" : "they were"} left out of the reaction. To take ${one(left) ? "it" : "one"} in, draw a plus sign between it and the structure beside it.`] : []),
    ...(either.length ? [`${structuresNamed(model, either)} could be made by this step or used by the next, and ${one(either) ? "was" : "were"} read as the next step's.${howSaid(model, either, how())}`] : []),
    ...(partial ? [partial] : []),
  ];
  return said.length ? said.join(" ") : null;
}

/**
 * Whether an arrow's menu has its atom map: where it means a reaction
 * (`reactionMeant`) and has one drawn on either side; or where it holds a
 * map made before it came to mean none - said so, to be taken off.
 */
export function mapOffered(arrow: Pick<Arrow, "atomMap"> & Partial<Pick<Arrow, "kind" | "heads">>, sides: { reactants: readonly unknown[]; products: readonly unknown[] }): boolean {
  if (reactionMeant(arrow) !== true) return !!arrow.atomMap;
  return sides.reactants.length > 0 && sides.products.length > 0;
}

/**
 * The arrow whose reaction a selection holds whole, the structure right-clicked (`at`, its atoms) one of its reactants or products:
 * a drawn reaction selected is mapped as its arrow maps it - its reactants together onto its products together - never each of its
 * structures onto the one right-clicked (*Between structures on the page*). Reagents over or under the arrow, and whatever else is
 * selected, are not of it. None where no arrow's reaction is selected whole, or where two arrows' are (a scheme of two steps, its
 * middle structure right-clicked): which one is meant, the drawing does not say.
 */
export function reactionSelected(model: Model, arrows: readonly Arrow[], pluses: readonly Plus[], at: ReadonlySet<number>, selected: ReadonlySet<number>, cycles?: readonly Cycle[]): number | null {
  const whole = arrows.filter((arrow) => {
    if (reactionMeant(arrow) !== true) return false;
    const { reactants, products } = reactionOf(model, arrow, pluses, arrows, cycles);
    if (!reactants.length || !products.length) return false;
    const pieces = [...reactants, ...products];
    return pieces.some((ids) => ids.some((id) => at.has(id))) && pieces.every((ids) => ids.some((id) => selected.has(id)));
  });
  return whole.length === 1 ? whole[0].id : null;
}

/** Why no atom map is made of an arrow, in a sentence - or null where it means a reaction. */
export function noMapSaid(arrow: Partial<Pick<Arrow, "kind" | "heads">>): string | null {
  const meant = reactionMeant(arrow);
  return meant === true ? null : `No atom map for this arrow: ${meant.why}.`;
}

/** A structure in 3D for mapping, and the drawn atom each of its atoms is (none for a hydrogen made for it). */
export type Side3D = { molecule: Molecule; drawnFrom: (number | null)[] };

/**
 * A molecule in 3D on the page as a side is mapped from it: as it stands in the frame shown, its atoms without the numbers maps put on
 * them - the mapper is asked the same whatever other maps hold it (docs/ATOM-MAPPING.md, *Along a scheme*: each step mapped for itself).
 */
export function sideOfMolecule(made: Pick<Molecule3D, "atoms" | "bonds" | "frames" | "drawnFrom">, frame: number): Side3D {
  const xyz = frame > 0 && made.frames?.[frame - 1] ? made.frames[frame - 1] : null;
  return {
    molecule: {
      atoms: made.atoms.map(({ map: _map, ...a }, i) => (xyz ? { ...a, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] } : a)),
      bonds: made.bonds,
    },
    drawnFrom: made.drawnFrom!,
  };
}

/**
 * What an arrow keeps of a mapped reaction: each side in 3D as one
 * structure, its atoms' drawn atoms, and the complete maps, best first - or,
 * where none is complete, the partial ones (`complete` false: each product
 * atom with none -1), which show the atoms that pair and name the rest. Of
 * maps that pair the heavy atoms alike, only the
 * first is kept: they show the same numbers, and its hydrogens are those
 * ACCeL ranked first. With them the drawn atoms the drawing does not say the reaction of (`reactionOf`): those left out of it, `left`,
 * and those taken in that the step before may have made, `doubted`.
 */
export function keptMap(model: Model, result: ReactionMap, reactants: readonly Side3D[], products: readonly Side3D[], left: readonly number[] = [], doubted: readonly number[] = []): ArrowAtomMap {
  const drawn = (sides: readonly Side3D[]) => sides.flatMap((s) => s.drawnFrom);
  const reactantFrom = drawn(reactants);
  const productFrom = drawn(products);
  const ids = [...reactantFrom, ...productFrom].filter((id): id is number => id != null);
  // (maps that pair the heavy atoms alike - its numbers - differ only in which of an atom's like hydrogens is which:
  //  of those, the first in ACCeL's order stands, so that "Other map" steps through what the numbers show)
  const heavy = (m: readonly number[]) => m.flatMap((r, j) => (result.product.atoms[j].el === "H" ? [] : [`${j}:${r}`])).join(",");
  const seen = new Set<string>();
  const anyComplete = result.complete.some(Boolean);
  const maps = result.maps
    .filter((m, i) => {
      if (anyComplete && !result.complete[i]) return false;
      const k = heavy(m);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, MAPS_KEPT);
  const plain = (m: Molecule): Omit<ArrowAtomMap["reactant"], "drawnFrom"> => ({
    atoms: m.atoms.map((a) => ({ el: a.el, x: a.x, y: a.y, z: a.z, ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}) })),
    bonds: m.bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order, ...(b.quadruple ? { quadruple: true as const } : {}) })),
  });
  return {
    drawnAs: signatureOf(model, ids),
    reactant: { ...plain(result.reactant), drawnFrom: reactantFrom },
    product: { ...plain(result.product), drawnFrom: productFrom },
    maps,
    complete: anyComplete && maps.length > 0,
    chosen: 0,
    shown: true,
    ...(left.length ? { left: [...left] } : {}),
    ...(doubted.length ? { doubted: [...doubted] } : {}),
  };
}

/**
 * How an arrow's map stands to the drawing: none made; made of an arrow
 * that no longer means a reaction (`refused`: kept, never shown); made of a drawing
 * changed since; partial - made with atoms that do not all map, shown, and
 * not used where one to one is needed; or ready to show and use. Asked with the arrow's `sides` as they are read now, for its menu: also
 * changed where a structure left out when it was made (`left`) is now of the reaction, a "+" drawn to it, or one taken in with a doubt
 * (`doubted`) is so no more, drawn to the step before.
 */
export function mapStanding(arrow: Pick<Arrow, "atomMap"> & Partial<Pick<Arrow, "kind" | "heads">>, model: Model, sides?: Pick<ArrowReaction, "reactants" | "products">): "none" | "refused" | "changed" | "incomplete" | "ready" {
  const m = arrow.atomMap;
  if (!m) return "none";
  // (made of an arrow that has since come to mean no reaction - crossed out, retrosynthetic, headless, two-headed: kept, said, never shown)
  if (reactionMeant(arrow) !== true) return "refused";
  if (!asDrawn(m, model)) return "changed";
  const within = (id: number) => !!sides && [...sides.reactants, ...sides.products].some((of) => of.includes(id));
  if (sides && (m.left?.some(within) || m.doubted?.some((id) => !within(id)))) return "changed";
  return m.complete ? "ready" : "incomplete";
}

/** Whether each map is of the drawing as it is, by drawing: neither is ever changed in place, and a page of many maps asks it of each again and again. */
const drawings = new WeakMap<Model, WeakMap<ArrowAtomMap, boolean>>();

function asDrawn(map: ArrowAtomMap, model: Model): boolean {
  let known = drawings.get(model);
  if (!known) drawings.set(model, (known = new WeakMap()));
  let is = known.get(map);
  if (is == null) known.set(map, (is = signedStill(map.drawnAs, model, mapAtoms(map))));
  return is;
}

/** Why a map cannot be written in 3D as a reaction - partial, or of the drawing before an edit, or none - or null where it can. */
export function exportRefusal(map: ArrowAtomMap | undefined, model: Model, arrow: Partial<Pick<Arrow, "kind" | "heads">> = {}): string | null {
  const standing = map ? mapStanding({ atomMap: map, ...arrow }, model) : "none";
  // (the map of an arrow that no longer means a reaction: not written, whatever it was made as)
  if (standing === "refused") {
    const meant = reactionMeant(arrow, "export");
    return `No 3D reaction for this arrow: ${meant === true ? "it means no reaction" : meant.why}.`;
  }
  if (standing === "incomplete") return "Every atom must be mapped to write the reaction in 3D, and this map is partial.";
  return standing === "ready" ? null : "The reaction has no atom map of it as it is drawn.";
}

/**
 * The map to write in 3D for an arrow or a map between structures, or why
 * there is none: `exportRefusal` of that arrow's own kind and heads, so the
 * route that writes the file refuses as the drawing says.
 */
export function exportOf(state: Pick<EditorState, "arrows" | "structureMaps" | "model">, of: { arrow: number } | { structureMap: number }): { map: ArrowAtomMap } | { refused: string } {
  const arrow = "arrow" in of ? state.arrows.find((a) => a.id === of.arrow) : undefined;
  const map = "arrow" in of ? arrow?.atomMap : state.structureMaps.find((m) => m.id === of.structureMap)?.map;
  const refused = exportRefusal(map, state.model, arrow ?? {});
  return refused || !map ? { refused: refused ?? "The reaction has no atom map of it as it is drawn." } : { map };
}

/** Whether a map's standing has it show on the drawing: ready, or partial. */
export const mapShows = (standing: ReturnType<typeof mapStanding>) => standing === "ready" || standing === "incomplete";

/**
 * Whether a map pairs product atom `j` with reactant atom `r`: an atom of its own element. A partial map may set an atom against one
 * of another element - an iodine against a carbon - and that is no pair: the atom is not mapped, and shows no number.
 */
const pairs = (map: ArrowAtomMap, r: number, j: number) => r >= 0 && map.reactant.atoms[r]?.el === map.product.atoms[j]?.el;

/** Which reactant atoms a map pairs with a product atom. */
function pairedOf(map: ArrowAtomMap, mapping: readonly number[]): Set<number> {
  return new Set(map.complete ? map.reactant.atoms.map((_, i) => i) : mapping.filter((r, j) => pairs(map, r, j)));
}

/** Atoms by their elements, each counted, in Hill's order ("C, 2 H, O"): with carbon, C, H, then the rest alphabetically; without, all alphabetically. */
function elementsSaid(els: readonly string[]): string {
  const n = new Map<string, number>();
  for (const el of els) n.set(el, (n.get(el) ?? 0) + 1);
  const rank = (el: string) => (n.has("C") ? (el === "C" ? "0" : el === "H" ? "1" : `2${el}`) : el);
  return [...n].sort(([p], [q]) => (rank(p) < rank(q) ? -1 : 1)).map(([el, k]) => (k > 1 ? `${k} ${el}` : el)).join(", ");
}

/**
 * The atoms a partial map does not pair, by element and side - each heavy
 * atom by its element, each counted, in Hill's order ("C, 2 H, O") - in words, of
 * `sides` ("the reactants" and "the products"; "Before" and "After"): none,
 * for a complete map.
 */
export function unpairedSaid(map: ArrowAtomMap, sides: readonly [string, string]): string | null {
  const said = unpairedOf(map, sides, () => true);
  return said.length ? `Not mapped: ${said.join("; ")}` : null;
}

/** The atoms a partial map does not pair, of those `which` takes, by element, each side's in words ("C, 2 H of Before"). */
function unpairedOf(map: ArrowAtomMap, sides: readonly [string, string], which: (drawnFrom: number | null) => boolean): string[] {
  const mapping = map.maps[map.chosen] ?? map.maps[0];
  if (map.complete || !mapping) return [];
  const paired = pairedOf(map, mapping);
  const before = map.reactant.atoms.flatMap((a, i) => (paired.has(i) || !which(map.reactant.drawnFrom[i]) ? [] : [a.el]));
  const after = map.product.atoms.flatMap((a, j) => (pairs(map, mapping[j], j) || !which(map.product.drawnFrom[j]) ? [] : [a.el]));
  return [before, after].flatMap((els, k) => (els.length ? [`${elementsSaid(els)} of ${sides[k]}`] : []));
}

/**
 * What is said as a partial map is made: the drawn atoms with no counterpart on the other side, by element and side. None where every atom
 * drawn has its own: an alcohol made a ketone leaves two hydrogens without one, which its drawing does not show; the menu names those
 * (`unpairedSaid`).
 */
export function partialSaid(map: ArrowAtomMap, sides: readonly [string, string]): string | null {
  const said = unpairedOf(map, sides, (id) => id != null);
  return said.length ? `The map is partial: ${said.join(" and ")} have no counterpart on the other side. The atoms that pair are numbered.` : null;
}

/**
 * What a ready map shows on the drawing: each heavy atom's number - its
 * scheme's (chem/schemeNumbers), `numbers`; as a scheme of its own where none
 * is given - and each bond's reacting centre, CTfile Formats' code: 4 for one
 * made or broken, 8 for one whose order changes.
 */
export function mapMarks(
  map: ArrowAtomMap,
  model: Pick<Model, "bonds">,
  numbers: { before: readonly number[]; after: readonly number[] } = aloneNumbers(map),
): { numbers: Map<number, number>; centres: Map<number, number> } {
  const out = new Map<number, number>();
  const mapping = map.maps[map.chosen] ?? map.maps[0];
  const centres = new Map<number, number>();
  if (!mapping) return { numbers: out, centres };
  // (a partial map: only the atoms it pairs numbered, and no bond's change told - which bonds change is the whole map's to say)
  const paired = pairedOf(map, mapping);
  map.reactant.atoms.forEach((a, i) => {
    const id = map.reactant.drawnFrom[i];
    if (a.el === "H" || id == null || !paired.has(i) || !numbers.before[i]) return;
    out.set(id, numbers.before[i]);
  });
  mapping.forEach((r, j) => {
    const id = map.product.drawnFrom[j];
    if (id == null || !pairs(map, r, j) || map.product.atoms[j].el === "H" || !numbers.after[j]) return;
    out.set(id, numbers.after[j]);
  });
  if (!map.complete) return { numbers: out, centres };
  // the bonds' changes, in the reactants' numbering, back to the drawn bonds
  const changes = bondChanges(map.reactant as Molecule, map.product as Molecule, mapping);
  const productOf = new Array<number>(map.reactant.atoms.length).fill(-1);
  mapping.forEach((r, j) => (productOf[r] = j));
  const bondOf = (p: number | null, q: number | null) =>
    p == null || q == null ? undefined : model.bonds.find((b) => (b.a === p && b.b === q) || (b.a === q && b.b === p));
  const onReactant = (a1: number, a2: number) => bondOf(map.reactant.drawnFrom[a1], map.reactant.drawnFrom[a2]);
  const onProduct = (a1: number, a2: number) => bondOf(map.product.drawnFrom[productOf[a1]] ?? null, map.product.drawnFrom[productOf[a2]] ?? null);
  for (const c of changes.broken) {
    const b = onReactant(c.a1, c.a2);
    if (b) centres.set(b.id, 4);
  }
  for (const c of changes.formed) {
    const b = onProduct(c.a1, c.a2);
    if (b) centres.set(b.id, 4);
  }
  for (const c of changes.orderChanged) {
    for (const b of [onReactant(c.a1, c.a2), onProduct(c.a1, c.a2)]) if (b) centres.set(b.id, 8);
  }
  return { numbers: out, centres };
}

/**
 * Each of Before's atoms' numbers, by its atom, 0 for none, as a map alone
 * numbers them (chem/schemeNumbers): those renumbered (`numbers`), on a
 * complete map; else its drawn heavy atoms one after another as it holds
 * them - the numbers the drawing shows - then the rest, its hydrogens, after
 * them in the same order. Of a partial map, only those it pairs, each with the
 * number it has in the whole.
 */
export function beforeNumbers(map: ArrowAtomMap): number[] {
  return aloneNumbers(map).before;
}

/**
 * How many heavy atoms a molecule may have for *Renumber atoms* to number it: past it, its numbers are Meno's own ("over the budget"),
 * so that the page never waits on a polymer's numbering.
 */
export const NUMBERING_ATOMS_BUDGET = 150;

/**
 * Each atom's orbit under the molecule's symmetry, as `locants` reads them - of its heavy atoms, worked out on the molecule with its
 * hydrogens as counts: the same orbits, without the search through every hydrogen's place (seconds for a long chain). Each hydrogen its own.
 */
export function heavyOrbits(input: { atoms: readonly { el: string; charge?: number }[]; bonds: readonly { a: number; b: number; order: number }[] }): number[] {
  const heavy = input.atoms.map((_, i) => i).filter((i) => input.atoms[i].el !== "H");
  const at = new Map(heavy.map((i, k) => [i, k]));
  const hs = heavy.map(() => 0);
  const bonds: { a: number; b: number; order: number }[] = [];
  for (const b of input.bonds) {
    const p = at.get(b.a);
    const q = at.get(b.b);
    if (p != null && q != null) bonds.push({ a: p, b: q, order: b.order });
    else if (p != null && input.atoms[b.b].el === "H") hs[p]++;
    else if (q != null && input.atoms[b.a].el === "H") hs[q]++;
  }
  const orbit = symmetryOrbits({ atoms: heavy.map((i, k) => ({ el: input.atoms[i].el, ...(input.atoms[i].charge ? { charge: input.atoms[i].charge } : {}), hs: hs[k] })), bonds }).orbit;
  let next = Math.max(-1, ...orbit) + 1;
  return input.atoms.map((_, i) => (at.has(i) ? orbit[at.get(i)!] : next++));
}

/** Each centre's R, S, r or s and each double bond's E or Z, read from where the atoms are in 3D (cip/in3d): P-14.4 (j). */
function descriptorsOf(
  atoms: readonly { el: string; charge?: number; isotope?: number }[],
  bonds: readonly { a1: number; a2: number; order: number }[],
  places: readonly { x: number; y: number; z: number }[],
): { atoms: Map<number, string>; bonds: Map<number, string> } {
  const read = cipIn3d({ atoms, bonds, xyz: places.flatMap((p) => [p.x, p.y, p.z]) });
  return {
    atoms: new Map(Object.entries(read.atoms).map(([k, d]) => [Number(k), d])),
    bonds: new Map(Object.entries(read.bonds).map(([k, d]) => [Number(k), d])),
  };
}

/**
 * Before's heavy atoms in IUPAC's order (foundation part 16a; lib/chem/perception/locants): each molecule's parent numbered as its name
 * numbers it and its groups after it, the molecules one after another in the drawing's order (by the first place any of its atoms has
 * there); and the atoms whose number is Meno's own. The numbers are plain numbers: a parent's locants (4a, 1') are a kind of their
 * own, shown as such (utils/drawnNumbers), never in a map number's place.
 */
export function iupacNumbering(map: ArrowAtomMap, drawnOrder: ReadonlyMap<number, number>): { order: number[]; own: number[] } {
  const atoms = map.reactant.atoms;
  const around: number[][] = atoms.map(() => []);
  for (const b of map.reactant.bonds) {
    around[b.a1].push(b.a2);
    around[b.a2].push(b.a1);
  }
  const place = (i: number) => {
    const id = map.reactant.drawnFrom[i];
    return id != null && drawnOrder.has(id) ? drawnOrder.get(id)! : Infinity;
  };
  // (the molecules: the connected pieces, each by the earliest place of its atoms in the drawing)
  const seen = new Set<number>();
  const pieces: number[][] = [];
  for (let i = 0; i < atoms.length; i++) {
    if (seen.has(i)) continue;
    const piece = [i];
    seen.add(i);
    for (let k = 0; k < piece.length; k++) {
      for (const j of around[piece[k]]) {
        if (seen.has(j)) continue;
        seen.add(j);
        piece.push(j);
      }
    }
    pieces.push(piece.sort((p, q) => p - q));
  }
  const first = (piece: number[]) => Math.min(...piece.map(place));
  pieces.sort((p, q) => (first(p) === first(q) ? p[0] - q[0] : first(p) - first(q)));
  const order: number[] = [];
  const own: number[] = [];
  for (const piece of pieces) {
    // (a molecule too large to number while the page waits: its atoms in the drawing's order, all Meno's own)
    if (piece.filter((i) => atoms[i].el !== "H").length > NUMBERING_ATOMS_BUDGET) {
      const heavyFirst = [...piece].sort((p, q) => Number(atoms[p].el === "H") - Number(atoms[q].el === "H") || place(p) - place(q) || p - q);
      for (const i of heavyFirst) {
        if (atoms[i].el === "H") continue;
        order.push(i);
        own.push(i);
      }
      continue;
    }
    const at = new Map(piece.map((i, k) => [i, k]));
    const pieceBonds = map.reactant.bonds.filter((b) => at.has(b.a1) && at.has(b.a2)).map((b) => ({ a1: at.get(b.a1)!, a2: at.get(b.a2)!, order: b.order }));
    const input = {
      // (isotopes - of a hydrogen too, read on the atom it is on - and the configuration P-14.4 (i) and (j) number by)
      atoms: piece.map((i) => ({ el: atoms[i].el, ...(atoms[i].charge ? { charge: atoms[i].charge } : {}), ...(atoms[i].isotope ? { isotope: atoms[i].isotope } : {}) })),
      bonds: pieceBonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })),
    };
    // (level 2: the principal characteristic group leads - an ester numbered from its acid, a ketone on the chain: perception/locants)
    const r = locants({ ...input, orbits: heavyOrbits(input), descriptors: descriptorsOf(input.atoms, pieceBonds, piece.map((i) => atoms[i])) }, 2);
    r.order.forEach((k) => order.push(piece[k]));
    for (const o of r.own) own.push(piece[o.atom]);
  }
  return { order, own };
}

/**
 * Before's numbers (*Renumber atoms*, docs/ATOM-MAPPING.md): its heavy atoms in IUPAC's order (`iupacNumbering`), then each heavy atom's
 * hydrogens, in its turn; an atom in no molecule numbered after those that are, as it was. The one place the order is chosen.
 */
export function renumbered(map: ArrowAtomMap, drawnOrder: ReadonlyMap<number, number>): number[] {
  return numbersOf(map, iupacNumbering(map, drawnOrder).order);
}

/**
 * What *Renumber atoms* keeps on a map (`iupacNumbering`, worked out once): Before's numbers, and its heavy atoms whose numbers are
 * Meno's own.
 */
export function renumbering(map: ArrowAtomMap, drawnOrder: ReadonlyMap<number, number>): Pick<ArrowAtomMap, "numbers" | "own"> {
  const { order, own } = iupacNumbering(map, drawnOrder);
  const heavyOwn = own.filter((i) => map.reactant.atoms[i].el !== "H").sort((p, q) => p - q);
  return { numbers: numbersOf(map, order), own: heavyOwn };
}

/**
 * What a renumbered map says of its numbering, under *Renumber atoms*: "IUPAC numbering" where a rule decided every number;
 * "IUPAC numbering, except 7, 8 and 12 (Meno's own order)" where it did not - the atoms by the numbers they show - or "except 14
 * atoms" where more than six. None where the map was not renumbered so (Before's numbers are then the drawing's order, or a version's
 * before this, which said nothing of IUPAC's). A map alone; one in a scheme says its scheme's (`numberingWords`).
 */
export function numberingSaid(map: ArrowAtomMap): string | null {
  return numberingWords(schemeNumbers([{ map, at: { x: 0, y: 0 } }]).schemes[0].own);
}

/** What a scheme says of its numbering, from the numbers whose order is Meno's own (chem/schemeNumbers): as `numberingSaid`; none where it was not renumbered. */
export function numberingWords(own: readonly number[] | null): string | null {
  if (!own) return null;
  if (!own.length) return "IUPAC numbering";
  if (own.length > 6) return `IUPAC numbering, except ${own.length} atoms (Meno's own order)`;
  return `IUPAC numbering, except ${listed(own)} (Meno's own order)`;
}

/** Numbers, or names, in words: "4", "4 and 6", "4, 5 and 6". */
const listed = (ns: readonly (number | string)[]) => (ns.length === 1 ? `${ns[0]}` : `${ns.slice(0, -1).join(", ")} and ${ns[ns.length - 1]}`);

/**
 * What a map that brings a scheme back to a structure numbered already says, where its pairs set heavy atoms of it against other numbers
 * (chem/schemeNumbers `closing`). Where it closes a ring (`ring`), on the ring's start: "Back at the start: 4 and 6 have changed places",
 * or past six atoms "Back at the start: 14 atoms under other numbers". Where it reaches a structure another route numbered: "Reached by
 * another route: 4 and 6 have changed places", past six alike. None where every heavy atom comes back under its own number - a change
 * among hydrogens alone is not said. Nothing is drawn for it.
 */
export function closingSaid(closing: readonly number[], ring: boolean): string | null {
  if (!closing.length) return null;
  const at = ring ? "Back at the start" : "Reached by another route";
  if (closing.length > 6) return `${at}: ${closing.length} atoms under other numbers`;
  return `${at}: ${listed(closing)} ${closing.length === 1 ? "has" : "have"} changed places`;
}

/**
 * The atoms a map pairs that have no number - hydrogens of a structure not tied to its copy in another map of the scheme
 * (chem/schemeNumbers `notNumbered`) - in words, as `unpairedSaid` names atoms: "Not numbered: 3 H of the products". None where every one has.
 */
export function notNumberedSaid(notNumbered: { before: readonly string[]; after: readonly string[] }, sides: readonly [string, string]): string | null {
  const said = [notNumbered.before.length ? `${elementsSaid(notNumbered.before)} of ${sides[0]}` : null, notNumbered.after.length ? `${elementsSaid(notNumbered.after)} of ${sides[1]}` : null].filter(Boolean);
  return said.length ? `Not numbered: ${said.join("; ")}` : null;
}

/**
 * The metals whose ligands are not stated (LnPd: ./make3d `notStatedIn`) that a map pairs with something drawn on them, each name once:
 * of such a structure the metal alone is read (`reactionOf`), so what is bonded to it is in no pair, and in no file written of the map.
 * In words: "Only LnPd is mapped, not what is bonded to it". None where the map pairs none.
 */
export function metalAloneSaid(map: ArrowAtomMap, model: Model): string | null {
  const mapping = map.maps[map.chosen] ?? map.maps[0];
  if (!mapping) return null;
  const paired = new Set([
    ...[...pairedOf(map, mapping)].map((i) => map.reactant.drawnFrom[i]),
    ...map.product.drawnFrom.filter((_, j) => map.complete || pairs(map, mapping[j], j)),
  ].filter((id): id is number => id != null));
  const names = new Set(structuresIn(model, paired).flatMap((part) => (part.atoms.length > 1 ? notStatedIn(part).filter((a) => paired.has(a.id)).map((a) => a.el) : [])));
  if (!names.size) return null;
  const [are, them] = names.size === 1 ? ["is", "it"] : ["are", "them"];
  return `Only ${listed([...names])} ${are} mapped, not what is bonded to ${them}`;
}

/** Before's numbers from its heavy atoms in `order`: each heavy atom its place there, then each H after them, by the number of the atom it is on. */
function numbersOf(map: ArrowAtomMap, order: readonly number[]): number[] {
  const atoms = map.reactant.atoms;
  const n = atoms.length;
  const around: number[][] = atoms.map(() => []);
  for (const b of map.reactant.bonds) {
    around[b.a1].push(b.a2);
    around[b.a2].push(b.a1);
  }
  const by = (key: (i: number) => number) => (p: number, q: number) => (key(p) === key(q) ? p - q : key(p) - key(q));
  const heavy = order.filter((i) => atoms[i].el !== "H");
  const number = new Array<number>(n).fill(0);
  heavy.forEach((i, k) => (number[i] = k + 1));
  // (each H after the heavy atoms, by the number of the atom it is on; one on none, or on another H, last)
  const on = (h: number) => around[h].map((x) => number[x]).find((v) => v > 0) ?? Infinity;
  const hydrogens = atoms.map((_, i) => i).filter((i) => atoms[i].el === "H");
  hydrogens.sort(by(on));
  hydrogens.forEach((i, k) => (number[i] = heavy.length + k + 1));
  return number;
}

/**
 * Each atom's line in a file of one step, from 0: in the order of its number, lowest first - an atom without one (a hydrogen not
 * numbered) after them, as it stands - so that a step whose numbers have gaps is still written one atom to a line.
 */
export function linesOf(numbers: readonly number[]): number[] {
  const order = numbers.map((_, i) => i).sort((p, q) => (numbers[p] || Infinity) - (numbers[q] || Infinity) || p - q);
  const out = new Array<number>(numbers.length);
  order.forEach((i, k) => (out[i] = k));
  return out;
}

/** The drawn atoms a kept map is of: those its marks may be on. */
export function mapAtoms(map: ArrowAtomMap): Set<number> {
  return new Set([...map.reactant.drawnFrom, ...map.product.drawnFrom].filter((id): id is number => id != null));
}

/**
 * The reactants and the product in the reactants' numbering, in 3D, as one
 * SD file: two records, the reactants first, every atom of the second where
 * the same atom of the first is - for a calculation that goes from one to
 * the other (a nudged elastic band, QST2, an IRC's ends).
 */
export function mappedPairSdf(map: ArrowAtomMap, title: string, numbers: readonly number[] = aloneNumbers(map).file.before): string {
  const mapping = map.maps[map.chosen] ?? map.maps[0];
  // (each atom written in its number's order, lowest first: the reactants' numbering, as the drawing and 3D show it - a scheme's numbers
  //  have gaps in one step, chem/schemeNumbers)
  const line = linesOf(numbers);
  const at = (i: number) => line[i];
  const reactant = {
    atoms: (() => {
      const out: ParsedAtom[] = new Array(map.reactant.atoms.length);
      map.reactant.atoms.forEach((a, i) => (out[at(i)] = { ...a }));
      return out;
    })(),
    bonds: map.reactant.bonds.map((b) => ({ ...b, a1: at(b.a1), a2: at(b.a2) })),
  };
  const atoms: ParsedAtom[] = new Array(map.reactant.atoms.length);
  mapping.forEach((r, j) => (atoms[at(r)] = { ...map.product.atoms[j] }));
  const bonds: ParsedBond[] = map.product.bonds.map((b) => ({ ...b, a1: at(mapping[b.a1]), a2: at(mapping[b.a2]) }));
  const record = (name: string, as: readonly ParsedAtom[], bs: readonly ParsedBond[]) =>
    writeMolfile3d(
      as.map((a) => ({ el: a.el, x: a.x, y: a.y, z: a.z, ...(a.charge ? { charge: a.charge } : {}) })),
      bs.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order, ...(b.quadruple ? { quadruple: true as const } : {}) })),
      { title: `${title} ${name}` },
    ) + "$$$$\n";
  return record("reactant", reactant.atoms, reactant.bonds) + record("product", atoms, bonds);
}
