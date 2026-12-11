import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { marksOf, stylesOf, wordsSet } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { isNotStatedText } from "../../../../lib/chem/ligandsNotStated";
import { compoundsInReadingOrder, stepNumbered, stepSides } from "../../../../lib/chem/reactionScheme";
import { DEFAULT_STYLE_CHOICE, styleOf, type StyleChoice } from "../../../../lib/chem/style";
import { partOf } from "../chem/cleanUp";
import { identityOfDrawn, labelsDrawnOut } from "../chem/identityOf";
import { editorLayoutOptions } from "../layoutOptions";
import type { Arrow, Caption, Model, Plus } from "../store/types";
import { drawnStructureBox } from "./tiedCaptions";

/**
 * *Number compounds* (docs/EDITOR-2D.md, *Numbering a scheme's compounds*):
 * a scheme's compounds numbered 1, 2, 3 in reading order, each number
 * ordinary words under its structure that belong to it (utils/tiedCaptions)
 * and are marked as its number (`Caption.number`). Which structures are a
 * step's is read from where they lie, each time (lib/chem/reactionScheme
 * `stepSides`); nothing is kept on an arrow. The numbers are written once,
 * as asked, and never kept in step: asked again, the numbers written before
 * are written anew where they stand.
 */

type Page = { model: Model; arrows: readonly Arrow[]; pluses: readonly Plus[]; captions?: readonly Caption[]; style?: StyleChoice };

const ROW = NOMINAL_BOND_LENGTH / 2;

const sidesOf = (page: Page, arrow: Arrow) => stepSides(page.model, arrow, page.pluses, NOMINAL_BOND_LENGTH);

/**
 * The arrows of the scheme `arrow` is of, by id, in the page's order: with
 * others selected with it, the arrows selected; else it and those joined to
 * it, one after another, by a compound they share - a step's product the
 * next step's reactant. Only arrows whose sides are numbered
 * (`stepNumbered`); none where none of them has a compound by it.
 */
export function schemeArrows(page: Page, arrow: number, selected: ReadonlySet<number>): number[] {
  const numbered = page.arrows.filter(stepNumbered);
  if (!numbered.some((a) => a.id === arrow)) return [];
  const sides = new Map(numbered.map((a) => [a.id, sidesOf(page, a)]));
  const atomsOf = (id: number) => new Set(Object.values(sides.get(id)!).flat(2));
  let taken: number[];
  if (selected.has(arrow) && selected.size > 1) taken = numbered.filter((a) => selected.has(a.id)).map((a) => a.id);
  else {
    const held = new Set([arrow]);
    const reach = atomsOf(arrow);
    for (let grown = true; grown; ) {
      grown = false;
      for (const a of numbered) {
        if (held.has(a.id)) continue;
        const mine = atomsOf(a.id);
        if (![...mine].some((id) => reach.has(id))) continue;
        held.add(a.id);
        for (const id of mine) reach.add(id);
        grown = true;
      }
    }
    taken = numbered.filter((a) => held.has(a.id)).map((a) => a.id);
  }
  return taken.some((id) => atomsOf(id).size > 0) ? taken : [];
}

/**
 * The compounds of the scheme of the arrows `arrows` (by id), each a
 * structure drawn - its atoms' ids, a salt drawn as its ions one - with its
 * number: 1, 2, 3 in reading order (lib/chem/reactionScheme
 * `compoundsInReadingOrder`). A compound drawn twice - the same identity,
 * as *Duplicates* reads it (chem/identityOf) - has one number under both;
 * a drawing whose identity is not worked out in full is a compound of its
 * own. In the order of their numbers.
 */
export function compoundNumbers(page: Page, arrows: readonly number[]): { ids: number[]; number: number }[] {
  const steps = page.arrows.filter((a) => arrows.includes(a.id) && stepNumbered(a)).map((a) => ({ at: { x: a.x, y: a.y }, ...sidesOf(page, a) }));
  const drawings = new Map<string, number[]>();
  const keyOf = new Map<string, string>();
  const key = (ids: number[]): string => {
    const drawn = [...ids].sort((p, q) => p - q).join(",");
    const known = keyOf.get(drawn);
    if (known != null) return known;
    drawings.set(drawn, ids);
    const found = identityOfDrawn(labelsDrawnOut(partOf(page.model, new Set(ids))));
    const same = !found.unread.length && found.complete && !isNotStatedText(found.text);
    const k = same ? `same ${found.text}` : `drawn ${drawn}`;
    keyOf.set(drawn, k);
    return k;
  };
  const order = compoundsInReadingOrder(
    steps.map((s) => ({ at: s.at, reactants: s.reactants.map(key), products: s.products.map(key) })),
    ROW,
  );
  const numberOf = new Map(order.map((k, i) => [k, i + 1]));
  return [...drawings.entries()].map(([drawn, ids]) => ({ ids, number: numberOf.get(keyOf.get(drawn)!)! })).sort((p, q) => p.number - q.number);
}

/** The atom words that belong to the structure of the atoms `ids` are tied by: the first, by id, of its largest piece joined by bonds. */
function anchorOf(model: Model, ids: readonly number[]): number {
  const mine = new Set(ids);
  const next = new Map<number, number[]>();
  for (const b of model.bonds)
    if (mine.has(b.a) && mine.has(b.b)) {
      next.set(b.a, [...(next.get(b.a) ?? []), b.b]);
      next.set(b.b, [...(next.get(b.b) ?? []), b.a]);
    }
  const seen = new Set<number>();
  let best: number[] = [];
  for (const start of [...ids].sort((p, q) => p - q)) {
    if (seen.has(start)) continue;
    const piece = [start];
    seen.add(start);
    for (let i = 0; i < piece.length; i++)
      for (const n of next.get(piece[i]) ?? [])
        if (!seen.has(n)) {
          seen.add(n);
          piece.push(n);
        }
    if (piece.length > best.length) best = piece;
  }
  return Math.min(...best);
}

/**
 * `doc` with the compounds of the scheme of the arrows `arrows` numbered
 * (`compoundNumbers`): a structure with its number already - words marked
 * as its number - has it written anew where it stands, its letters set as
 * its first was; one without has new words, bold, as a compound's number
 * is set, centred under its drawn box a line's height below it, as *Add
 * text* puts them - under its own words where those stand below it - that
 * belong to it and are marked as its number. Words typed under a structure
 * are left as they are. `doc` itself where nothing changes.
 */
export function compoundsNumbered<D extends Page & { captions?: Caption[]; nextCaptionId?: number }>(doc: D, arrows: readonly number[]): D {
  const numbered = compoundNumbers(doc, arrows);
  if (!numbered.length) return doc;
  const opts = editorLayoutOptions(styleOf(doc.style ?? DEFAULT_STYLE_CHOICE));
  const set = labelSetOf(opts);
  let captions = [...(doc.captions ?? [])];
  let next = doc.nextCaptionId ?? 1;
  let changed = false;
  for (const { ids, number } of numbered) {
    const text = String(number);
    const mine = new Set(ids);
    const tied = captions.filter((c) => c.of && "atom" in c.of && mine.has(c.of.atom));
    const held = tied.find((c) => c.number);
    if (held) {
      if (held.text === text) continue;
      const first = stylesOf(held.text.length, held.marks)[0];
      const marks = marksOf(Array.from(text, () => first));
      const { marks: _was, ...rest } = held;
      captions = captions.map((c) => (c === held ? { ...rest, text, ...(marks.length ? { marks } : {}) } : c));
      changed = true;
      continue;
    }
    const box = drawnStructureBox(doc.model, mine, doc.style);
    if (!box) continue;
    const lowest = Math.min(box.y0, ...tied.filter((c) => c.y < box.y0).map((c) => c.y - wordsSet(c, opts, set).halfH));
    captions.push({ id: next++, x: (box.x0 + box.x1) / 2, y: lowest - opts.fontPx, text, of: { atom: anchorOf(doc.model, ids) }, number: true, marks: [{ from: 0, to: text.length, bold: true }] });
    changed = true;
  }
  return changed ? { ...doc, captions, nextCaptionId: next } : doc;
}
