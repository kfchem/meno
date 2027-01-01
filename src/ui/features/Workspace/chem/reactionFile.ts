import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { writeRxnfile, type WriterModel } from "../../../../lib/chem/molWriter";
import { arrowEnds, betweenStructures, reactionMeant } from "../../../../lib/chem/reactionScheme";
import { writtenAlong } from "../../../../lib/chem/arrowSides";
import { headsOf, reactionsOf } from "../../../../lib/chem/arrowBranches";
import type { Arrow, Drawn, Model } from "../store/types";
import { mapMarks, mapStanding, reactionsRead, structuresNamed } from "./atomMap";
import { structuresIn } from "./structuresIn";
import { forFlatReaders } from "./drawing";
import { smilesToCopy } from "./drawnSmiles";

/** So many structures left out of a file are named by their formulas; more, by how many they are. */
const NAMED_MOST = 4;

/** How near an arrow's tail or point a structure is drawn, at most, for the arrow to show its reaction: in bonds. */
const NEAR_BONDS = 5;

/**
 * The drawing's arrows that show a reaction: those with a structure drawn
 * before their tail or past their point, near it - a reactant or a product
 * - whatever their kind, an RXN file holding none (`notOneReaction` says
 * which of them are no reaction's). An arrow alone, on a slide, shows none,
 * nor does a dipole arrow by a molecule (`betweenStructures`).
 */
export function reactionArrows(drawn: Drawn): NonNullable<Drawn["arrows"]> {
  const arrows = (drawn.arrows ?? []).filter(betweenStructures);
  if (!arrows.length || !drawn.atoms.length) return [];
  return arrows.filter((a) => reactionsOf(drawn, a).some((r) => sidesBy(r.model.atoms, r.arrow).some(Boolean)));
}

/** Whether something is drawn before an arrow's tail, near it, and past its point. */
function sidesBy(atoms: Drawn["atoms"], a: Arrow): [boolean, boolean] {
  const near = NEAR_BONDS * NOMINAL_BOND_LENGTH;
  const { from, to } = arrowEnds(a);
  const u = { x: Math.cos(a.angle), y: Math.sin(a.angle) };
  const along = (p: { x: number; y: number }) => (p.x - from.x) * u.x + (p.y - from.y) * u.y;
  return [atoms.some((p) => along(p) <= 0 && Math.hypot(p.x - from.x, p.y - from.y) < near), atoms.some((p) => along(p) >= a.length && Math.hypot(p.x - to.x, p.y - to.y) < near)];
}

/**
 * The reactions the drawing's arrows show, each as it is read
 * (lib/chem/arrowBranches `reactionsOf`): an arrow's own, or - each head of a
 * branched arrow a reaction of its own - one to each of its heads that has a
 * product past it; to one of them, where none has.
 */
function reactionsDrawn(drawn: Drawn): { made: Arrow; head: number; arrow: Arrow }[] {
  return reactionArrows(drawn).flatMap((made) => {
    const each = reactionsOf(drawn, made);
    const given = each.filter((r) => sidesBy(r.model.atoms, r.arrow)[1]);
    return (each.length > 1 && given.length ? given : each.slice(0, 1)).map(({ head, arrow }) => ({ made, head, arrow }));
  });
}

/** Whether the drawing's one arrow gives several products by its heads: as many reactions. */
const forked = (drawn: Drawn) => {
  const arrows = reactionArrows(drawn);
  return arrows.length === 1 && headsOf(arrows[0]) > 1 && reactionsDrawn(drawn).length > 1;
};

/** Why the drawing cannot be written as an RXN file - it holds one reaction - or null if it can. */
export function notOneReaction(drawn: Drawn): string | null {
  const found = reactionsDrawn(drawn);
  const arrows = reactionArrows(drawn).length;
  if (forked(drawn)) return "An RXN file holds one reaction, and each head of this arrow is one of its own: select one product, with the arrow and what it is made from.";
  if (arrows === 1) {
    // (an arrow that means no reaction - crossed out, retrosynthetic, headless, two-headed - is no reaction's: lib/chem/reactionScheme `reactionMeant`)
    const meant = reactionMeant(found[0].arrow, "export");
    return meant === true ? null : `No RXN file for this arrow: ${meant.why}.`;
  }
  return arrows === 0
    ? "An RXN file holds a reaction: draw it with its arrow, and what reacts or what it gives beside it."
    : `An RXN file holds one reaction, and the drawing has ${arrows} arrows.`;
}

/**
 * The drawing as an RXN file: each molecule a reactant, a product or a
 * reagent as its arrow's atom map reads it (`rolesDrawn`), and one that is
 * none of them not in it (`notInReaction` says so) -
 * a reaction by the arrow's kind (`reactionMeant`) - its atom map's numbers and
 * reacting centres written, where its arrow has a map of it as drawn, shown
 * or not (chem/atomMap) -
 * a cage drawn in perspective given its wedges as a MOL file is; in V3000
 * where `version` asks, else in V2000 where V2000 holds it. Throws, saying
 * why, where the drawing is not one reaction.
 */
export function reactionFileText(drawn: Drawn, title?: string, version: "V3000" | "auto" = "auto"): string {
  const why = notOneReaction(drawn);
  if (why) throw new Error(why);
  const { arrow } = reactionsDrawn(drawn)[0];
  const flat = forFlatReaders(withMapMarks(drawn, arrow));
  const roles = rolesDrawn(drawn, flat);
  const molecule = (ids: number[]): WriterModel => {
    const inside = new Set(ids);
    return {
      atoms: flat.atoms.filter((a) => inside.has(a.id)),
      bonds: flat.bonds.filter((b) => inside.has(b.a) && inside.has(b.b)),
    };
  };
  return writeRxnfile(
    {
      reactants: roles.reactants.map(molecule),
      products: roles.products.map(molecule),
      reagents: roles.reagents.map(molecule),
    },
    { title, version },
  );
}

/**
 * The molecules of the drawing's one reaction by role, by the atoms of `flat`, the drawing as a file is written from it: its two sides as an
 * arrow's are read everywhere (lib/chem/arrowSides `reactionsRead`), a salt drawn as its ions one, and what is written over or under it.
 */
function rolesDrawn(drawn: Drawn, flat: WriterModel) {
  const { made, head } = reactionsDrawn(drawn)[0];
  const read = reactionsRead(flat as Model, made, drawn.pluses ?? [], drawn.arrows ?? [], drawn.cycles).find((r) => r.head === head)!;
  const { reactants, products } = read.compounds();
  const reagents = writtenAlong(read.model, read.arrow, read.pluses, new Set([...reactants, ...products].flat()), drawn.cycles).map((r) => r.ids);
  return { reactants, products, reagents };
}

/**
 * What a drawing written as its one reaction leaves out, each structure by its atoms' ids: drawn neither at the arrow's ends, nor joined to
 * what is, nor over or under it - and that in words, which begin with their names (`named`); null where nothing is, or where the
 * drawing is written as no reaction. `ahead`: said before it is written.
 */
export function notInReaction(drawn: Drawn, ahead = false): { atoms: number[]; named: string; said: string } | null {
  if (notOneReaction(drawn)) return null;
  const roles = rolesDrawn(drawn, forFlatReaders(drawn));
  const written = new Set(Object.values(roles).flat(2));
  const left = structuresIn(drawn as Model, drawn.atoms.map((a) => a.id)).map((s) => s.atoms.map((a) => a.id)).filter((ids) => !ids.some((id) => written.has(id)));
  if (!left.length) return null;
  const one = left.length === 1;
  const named = left.length > NAMED_MOST ? `${left.length.toLocaleString("en-US")} structures` : structuresNamed(drawn as Model, left);
  return {
    atoms: left.flat(),
    named,
    said: `${named} ${one ? "stands" : "stand"} apart from the arrow and what is beside it, so ${one ? (ahead ? "it is" : "it was") : ahead ? "they are" : "they were"} not written. To take ${one ? "it" : "one"} in, draw a plus sign between it and the structure beside it, or move it nearer.`,
  };
}

/**
 * The drawing with what the arrow's atom map shows written on its atoms and bonds, where the map is of it as it is drawn; else as it is.
 * The numbers are its scheme's where the page gave them (`Drawn.mapNumbers`), each of the products' atoms the number of the reactants'
 * atom it is made from - where a ring closes, not the number the drawing shows there; else the map's own alone.
 */
function withMapMarks(drawn: Drawn, arrow: Pick<NonNullable<Drawn["arrows"]>[number], "atomMap" | "id">): Drawn {
  const map = arrow.atomMap;
  if (!map || mapStanding(arrow, drawn) !== "ready") return drawn;
  const given = drawn.mapNumbers?.[arrow.id];
  const mapping = map.maps[map.chosen] ?? map.maps[0] ?? [];
  const { numbers, centres } = mapMarks(map, drawn, given?.length === map.reactant.atoms.length ? { before: given, after: mapping.map((r) => (r >= 0 ? (given[r] ?? 0) : 0)) } : undefined);
  return {
    ...drawn,
    atoms: drawn.atoms.map((a) => (numbers.has(a.id) ? { ...a, map: numbers.get(a.id) } : a)),
    bonds: drawn.bonds.map((b) => (centres.has(b.id) ? { ...b, reactingCentre: centres.get(b.id) } : b)),
  };
}

/**
 * The drawing's reaction as a reaction SMILES (Copy as SMILES),
 * "reactants>agents>products": its molecules in the roles an RXN file gives
 * them (`rolesDrawn`; what is left out, `notInReaction` says), each written as Meno writes
 * a structure drawn (chem/drawnSmiles `drawnWritten`), those of one role
 * after a dot, with the numbers of the arrow's atom map where it has one of
 * the drawing as drawn - and, where the drawing states stereo that they do
 * not write, the atoms it is at (`left`) - or why it holds none to write:
 * more than one arrow,
 * an arrow that means no reaction, or nothing on one side of it. None where
 * the drawing shows no reaction, which is written as a SMILES of its
 * molecules. Never a mixture of a reaction's molecules, as if they were one
 * (2026-10-22).
 */
export function reactionForSmiles(drawn: Drawn): { smiles: string; left?: number[] } | { why: string } | null {
  const arrows = reactionArrows(drawn);
  if (!arrows.length) return null;
  if (arrows.length > 1) return { why: `a reaction SMILES holds one reaction, and the selection has ${arrows.length} arrows: copy its steps one at a time` };
  if (forked(drawn)) return { why: "a reaction SMILES holds one reaction, and each head of this arrow is one of its own: copy one product at a time, with the arrow and what it is made from" };
  const { arrow } = reactionsDrawn(drawn)[0];
  const meant = reactionMeant(arrow, "export");
  if (meant !== true) return { why: meant.why };
  const roles = rolesDrawn(drawn, forFlatReaders(drawn));
  if (!roles.reactants.length || !roles.products.length)
    return { why: `the arrow has nothing ${roles.reactants.length ? "after it - no product" : "before it - no reactant"}${notInReaction(drawn) ? " near enough" : ""} to write as a reaction` };
  const marked = withMapMarks(drawn, arrow);
  const written = (molecules: number[][]) =>
    molecules.map((ids) => {
      const inside = new Set(ids);
      return smilesToCopy({ atoms: marked.atoms.filter((a) => inside.has(a.id)), bonds: marked.bonds.filter((b) => inside.has(b.a) && inside.has(b.b)) }, false);
    });
  const sides = [written(roles.reactants), written(roles.reagents), written(roles.products)];
  // (one of its molecules has no SMILES: said, never left out of the reaction)
  const none = sides.flat().find((m) => m.why);
  if (none) return { why: none.why! };
  const smiles = sides.map((side) => side.map((m) => m.smiles).join(".")).join(">");
  const left = sides.flat().flatMap((m) => m.left);
  return { smiles, ...(left.length ? { left } : {}) };
}
