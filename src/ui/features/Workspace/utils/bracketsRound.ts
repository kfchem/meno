import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { chargeText } from "../../../../lib/chem/molecule";
import { chargesWritten } from "../../../../lib/chem/writtenOut";
import { chargeSaid } from "../../../../lib/chem/shapeWords";
import { isRepeated } from "../../../../lib/chem/repeatCount";
import { DEFAULT_STYLE_CHOICE, styleOf, type StyleChoice } from "../../../../lib/chem/style";
import { timesOf } from "../chem/repeatUnits";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import type { Bond, Model, Shape } from "../store/types";

/**
 * The page's brackets and what they are round (docs/PRESENTING.md,
 * *Brackets*): atoms they follow (`Shape.around`) - standing a third of a
 * bond clear of them as they are drawn, wherever an edit leaves them - or,
 * put or sized by hand, the structures lying whole within them. Round whole
 * structures, they show the charge of what is inside at their upper right,
 * and its atoms are drawn without theirs; that is the drawing's alone - the
 * atoms keep their charges, and a file, a SMILES and a formula have them.
 */

type Page = { model: Model; shapes?: Shape[]; style?: StyleChoice };
type Box = { x0: number; y0: number; x1: number; y1: number };

/** How clear of what is in them brackets stand. */
const CLEAR = NOMINAL_BOND_LENGTH / 3;

/** The atoms `ids` with all those joined to them by bonds. */
export function withTheirStructures(bonds: readonly Bond[], ids: Iterable<number>): Set<number> {
  const next = new Map<number, number[]>();
  const join = (a: number, b: number) => void (next.get(a)?.push(b) ?? next.set(a, [b]));
  for (const b of bonds) {
    join(b.a, b.b);
    join(b.b, b.a);
    for (const e of b.endpoints ?? []) {
      join(b.a, e);
      join(e, b.a);
    }
  }
  const seen = new Set(ids);
  const todo = [...seen];
  while (todo.length)
    for (const n of next.get(todo.pop()!) ?? [])
      if (!seen.has(n)) {
        seen.add(n);
        todo.push(n);
      }
  return seen;
}

/** The atoms of the structures that lie whole within a box. */
function structuresWithin(model: Model, box: Box): Set<number> {
  const inside = new Set(model.atoms.filter((a) => a.x > box.x0 && a.x < box.x1 && a.y > box.y0 && a.y < box.y1).map((a) => a.id));
  if (!inside.size) return inside;
  // (one with an atom outside is not within, nor is any of its atoms)
  const partly = withTheirStructures(model.bonds, model.atoms.filter((a) => !inside.has(a.id)).map((a) => a.id));
  return new Set([...inside].filter((id) => !partly.has(id)));
}

/** The atoms brackets are round: those they follow, or the structures lying whole within them. */
export const atomsIn = (s: Shape, model: Model): ReadonlySet<number> => (s.around ? new Set(s.around) : structuresWithin(model, s));

const isWhole = (model: Model, ids: ReadonlySet<number>): boolean => ids.size > 0 && withTheirStructures(model.bonds, ids).size === ids.size;

/** What brackets say of what they are round. */
export type BracketsSaid = {
  /** What is written at the upper right of each, by its id: its own word, or the charge of what is inside. */
  words: ReadonlyMap<number, string>;
  /** The atoms whose charges brackets show: drawn without them. */
  aside: ReadonlySet<number>;
  /** What is wrong, by the brackets' id: a charge written that is not the one inside. */
  wrong: ReadonlyMap<number, string>;
};
const NONE: BracketsSaid = { words: new Map(), aside: new Set(), wrong: new Map() };

/**
 * What the brackets among `shapes` say. A word of their own is theirs - an
 * empty one, none; without one, round whole structures that are charged
 * together, the charge of all of them. Where the charge they show is the
 * one inside, the atoms are drawn without their own; where a charge typed is
 * another, the atoms keep theirs and the brackets are marked.
 */
export function bracketsSaid(shapes: readonly Shape[] | undefined, model: Model): BracketsSaid {
  if (!shapes?.some((s) => s.kind === "brackets")) return NONE;
  const words = new Map<number, string>();
  const aside = new Set<number>();
  const wrong = new Map<number, string>();
  for (const s of shapes) {
    if (s.kind !== "brackets") continue;
    if (s.word) words.set(s.id, s.word);
    const ids = atomsIn(s, model);
    // (a part of a structure has no charge of its own to show)
    if (!isWhole(model, ids)) continue;
    const said = s.word == null ? undefined : chargeSaid(s.word);
    if (said === null) continue;
    const part: Model = { atoms: model.atoms.filter((a) => ids.has(a.id)), bonds: model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) };
    // (a repeat unit's atoms as often as its count says; a count not stated, a charge not known)
    const units = timesOf(part);
    const charges = chargesWritten(part);
    if ("why" in units && charges.size) continue;
    let total = 0;
    for (const [id, c] of charges) total += c * ("why" in units ? 1 : (units.times.get(id) ?? 1));
    if (said === undefined) {
      if (total) words.set(s.id, chargeText(total));
    } else if (said !== total) {
      wrong.set(s.id, total ? `${chargeText(said)} is written, but what is inside has the charge ${chargeText(total)}` : `${chargeText(said)} is written, but what is inside has no charge`);
      continue;
    }
    if (total) for (const id of charges.keys()) aside.add(id);
  }
  return { words, aside, wrong };
}

/** The brackets among `shapes` with what is written at their upper right as their word; the others as they are. */
export function withTheirWords(shapes: readonly Shape[], said: BracketsSaid): Shape[] {
  return shapes.map((s) => {
    const word = said.words.get(s.id);
    return s.kind !== "brackets" || word === s.word ? s : word == null ? { ...s, word: undefined } : { ...s, word };
  });
}

/** Where brackets round the atoms `ids` stand: clear of them, their labels and bonds as drawn in `style`. */
export function boxRound(model: Model, ids: ReadonlySet<number>, style: StyleChoice = DEFAULT_STYLE_CHOICE, aside?: ReadonlySet<number>): Box | null {
  const atoms = model.atoms.filter((a) => ids.has(a.id));
  if (!atoms.length) return null;
  const index = new Map(atoms.map((a, i) => [a.id, i]));
  const bonds = layoutBonds(model.bonds.filter((b) => index.has(b.a) && index.has(b.b)), index);
  // (without the charges the brackets show; nor the brackets of a repeat unit, which are no part of what is round it)
  const laid = atoms.map((a) => ({ ...layoutAtomOf(a), ...(aside?.has(a.id) ? { chargeAside: true as const } : {}) }));
  const { min, max } = layoutByStructure(laid, bonds, editorLayoutOptions(styleOf(style)), 1, structureLayouts()).bounds;
  return { x0: min.x - CLEAR, y0: min.y - CLEAR, x1: max.x + CLEAR, y1: max.y + CLEAR };
}

const sameBox = (a: Box, b: Box) => Math.abs(a.x0 - b.x0) < 1e-9 && Math.abs(a.y0 - b.y0) < 1e-9 && Math.abs(a.x1 - b.x1) < 1e-9 && Math.abs(a.y1 - b.y1) < 1e-9;

/**
 * `next` with its brackets as the edit from `before` leaves what they are
 * round: standing round it anew where it was moved, turned, drawn on,
 * laid out or relabelled, with the atoms added to a structure they were
 * round the whole of; gone with the last of it. Moved or sized themselves,
 * they follow nothing any more, and stay where they are put.
 */
export function bracketsSettled<T extends Page>(next: T, before?: Page): T {
  if (!next.shapes?.some((s) => s.kind === "brackets" && s.around)) return next;
  if (before && next.model === before.model && next.shapes === before.shapes && next.style === before.style) return next;
  const were = new Map((before?.shapes ?? []).map((s) => [s.id, s]));
  const atomsNow = new Map(next.model.atoms.map((a) => [a.id, a]));
  const atomsWere = next.model === before?.model ? atomsNow : new Map((before?.model.atoms ?? []).map((a) => [a.id, a]));
  let changed = false;
  const shapes = next.shapes.flatMap((s): Shape[] => {
    if (s.kind !== "brackets" || !s.around) return [s];
    const was = were.get(s.id);
    const held = s.around.filter((id) => atomsNow.has(id));
    if (!held.length) {
      changed = true;
      return [];
    }
    // (round a structure whole, they are round it whole: what is drawn on it with it)
    const whole = !was || !before ? isWhole(next.model, new Set(held)) : isWhole(before.model, new Set(was.around ?? []));
    const ids = whole ? withTheirStructures(next.model.bonds, held) : new Set(held);
    const still = !!was && ids.size === s.around.length && next.model.bonds === before?.model.bonds && next.style === before?.style && s.around.every((id) => atomsNow.get(id) === atomsWere.get(id));
    if (still && (s.word === was.word || !sameBox(s, was))) {
      if (sameBox(s, was)) return [s];
      changed = true;
      const { around: _around, ...free } = s;
      return [free];
    }
    const around = ids.size === s.around.length && s.around.every((id) => ids.has(id)) ? s.around : [...ids];
    const box = boxRound(next.model, ids, next.style, bracketsSaid([{ ...s, around }], next.model).aside);
    if (!box || (around === s.around && sameBox(box, s))) return [s];
    changed = true;
    return [{ ...s, ...box, around }];
  });
  return changed ? { ...next, shapes } : next;
}

/** Brackets as the atoms they follow are numbered in a copy: free where one of them did not come along. */
export function aroundRenumbered<T extends { around?: number[] }>(s: T, atom: (id: number) => number | undefined): T {
  if (!s.around) return s;
  const to = s.around.map(atom);
  const { around: _around, ...free } = s;
  return to.every((id) => id != null) ? { ...s, around: to as number[] } : (free as T);
}

/** What is written at brackets by itself: the charge of what is inside; nothing where it has none, or is a part of a structure. */
export function ownWord(s: Shape, model: Model): string {
  return bracketsSaid([{ ...s, word: undefined }], model).words.get(s.id) ?? "";
}

/** The atoms selected, with those the selected bonds are between: what brackets go round. */
export function bracketedOf(sel: { atoms: ReadonlySet<number>; bonds: ReadonlySet<number> }, model: Model): Set<number> {
  const ids = new Set(sel.atoms);
  for (const b of model.bonds) if (sel.bonds.has(b.id)) ids.add(b.a).add(b.b);
  return ids;
}

/** The repeat unit whose brackets are round exactly the atoms `ids`, by its id. */
export function unitRound(model: Model, ids: ReadonlySet<number>): number | null {
  const first = model.atoms.find((a) => ids.has(a.id));
  return first?.sgroups?.find((g) => isRepeated(g) && model.atoms.every((a) => ids.has(a.id) === !!a.sgroups?.some((x) => x.id === g.id)))?.id ?? null;
}

/**
 * What *Brackets around these* puts round the atoms `ids`: a repeat unit's
 * brackets where the atoms are one piece of a structure and exactly two of
 * its bonds, both single, go out of it - else brackets round all of them.
 */
export function bracketsFor(model: Model, ids: ReadonlySet<number>): "unit" | "round" {
  const out = model.bonds.filter((b) => ids.has(b.a) !== ids.has(b.b));
  if (out.length !== 2 || out.some((b) => b.order !== 1 || b.endpoints?.length)) return "round";
  const within = model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b));
  return withTheirStructures(within, [ids.values().next().value as number]).size === ids.size ? "unit" : "round";
}
