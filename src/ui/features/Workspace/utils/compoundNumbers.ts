import { headSides, structuresNamed } from "../chem/atomMap";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { marksOf, stylesOf, wordsFontPx, wordsLabelSet, wordsSet } from "../../../../lib/chem/captions";
import { labelSetOf, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { tableLaid } from "../../../../lib/chem/tableWords";
import { isNotStatedText } from "../../../../lib/chem/ligandsNotStated";
import { arrowEnds, compoundsInReadingOrder, inReadingOrder, stepNumbered } from "../../../../lib/chem/reactionScheme";
import { familyNumbers, numberParts, numberRestyled } from "../../../../lib/chem/compoundMentions";
import { cycleStretches, type Cycle } from "../../../../lib/chem/cycle";
import { headLines } from "../../../../lib/chem/arrowBranches";
import { DEFAULT_STYLE_CHOICE, styleOf, type StyleChoice } from "../../../../lib/chem/style";
import { partOf } from "../chem/structuresIn";
import { structureInputOf } from "../chem/identityOf";
import { identitiesAsked, identityKept } from "../chem/identityOff";
import { identity } from "../../../../lib/chem/identity";
import { editorLayoutOptions } from "../layoutOptions";
import type { Arrow, Caption, Model, PaperNumber, Plus } from "../store/types";
import { cycleThings, membersOn } from "./cycles";
import { numberMarks, saysNumber, typedAsNumber } from "./numberLook";
import { drawnStructureBox, neighbours, structureOf, tiedCaptionsOf } from "./tiedCaptions";

/**
 * *Number compounds* (docs/EDITOR-2D.md, *Numbering a scheme's compounds*):
 * a scheme's compounds numbered 1, 2, 3 in reading order, each number
 * ordinary words under its structure that belong to it (utils/tiedCaptions)
 * and are marked as its number (`Caption.number`). Which structures are a
 * step's is read from where they lie, each time (lib/chem/arrowSides
 * `headSides`, past each head of a branched arrow), as an atom map reads it; nothing is kept on an arrow. The numbers are written once,
 * as asked, and never kept in step: asked again, the numbers written before
 * are written anew where they stand. A scheme is numbered from the number
 * asked (`from`): 5 gives 5, 6, 7; what it was numbered from is read again
 * off its numbers (`numberedFrom`), never kept elsewhere. Numbers with
 * letters are numbered on as families, 5a and 5b as 6a and 6b. A name a
 * compound carries (A, S3), typed under it or written over its number, is its
 * own: it stays, the compound takes no number, and is named once they are
 * numbered (`notNumberedSaid`). What is on a
 * catalytic cycle is numbered likewise, on round it (`cycleCompounds`).
 */

export type Page = { model: Model; arrows: readonly Arrow[]; pluses: readonly Plus[]; captions?: readonly Caption[]; style?: StyleChoice; cycles?: readonly Cycle[] };

/** Whose compounds are numbered: the scheme's of these reaction arrows, by id (`schemeArrows`), or those on a catalytic cycle. */
export type Numbered = readonly number[] | { cycle: number };

const ROW = NOMINAL_BOND_LENGTH / 2;

/** The compounds on an arrow's sides - past each of its heads, where it has several, in the order they lie: one step of the scheme, the compound at its tail before what it gives. */
const sidesOf = (page: Page, arrow: Arrow) => {
  const { reactants, heads } = headSides(page.model, arrow, page.pluses, page.arrows, page.cycles);
  return { reactants, products: heads.flatMap((h) => h.products) };
};

/** Where an arrow stands among a scheme's rows: its middle; a branched arrow's, its shaft's. */
const rowOf = (a: Arrow) => headLines(a).find((l) => l.head == null)?.line ?? a;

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
 * The structures on a catalytic cycle's circle, each by its atoms' ids, in
 * the order they are numbered: from the top one - of those as high, the
 * left one, as a scheme's rows are read - and on round the way the cycle
 * goes, each step's starting material before its product. What stands
 * beside the circle, at an arrow coming in or going out, is not on it.
 */
export function cycleCompounds(page: Page, id: number): number[][] {
  const c = page.cycles?.find((x) => x.id === id);
  if (!c) return [];
  const things = cycleThings(page.model, page.captions ?? [], styleOf(page.style ?? DEFAULT_STYLE_CHOICE), [c]);
  const members = membersOn(c, things);
  const on = cycleStretches(c, members).flatMap(({ from }) => {
    const { angle } = members.find((m) => m.index === from)!;
    return things[from].atoms ? [{ ids: things[from].atoms!, at: { x: c.x + c.r * Math.cos(angle), y: c.y + c.r * Math.sin(angle) } }] : [];
  });
  const top = on.indexOf(inReadingOrder(on, (o) => o.at, ROW)[0]);
  return [...on.slice(top), ...on.slice(0, top)].map((o) => o.ids);
}

/** Of the words that belong to a structure, those that are its compound's number or its own name: those marked so, else words typed under it that say nothing else (A, S3, 5a: utils/numberLook `saysNumber`). */
const ownNumber = (tied: readonly Caption[] | undefined) => tied?.find((c) => c.number) ?? tied?.find((c) => saysNumber(c.text));
/** The words that are the number, or the name, of the structure of the atoms `ids`, if it has one. */
const numberUnder = (captions: readonly Caption[] | undefined, ids: ReadonlySet<number>) => ownNumber(captions?.filter((c) => c.of && "atom" in c.of && ids.has(c.of.atom)));

/** The structures numbered: a scheme's, by its arrows, or a cycle's. */
export const structuresNumbered = (page: Page, of: Numbered): number[][] =>
  "cycle" in of ? cycleCompounds(page, of.cycle) : page.arrows.filter((a) => of.includes(a.id) && stepNumbered(a)).flatMap((a) => Object.values(sidesOf(page, a)).flat());

/**
 * What is said once a scheme or a cycle is numbered, or null: the compounds that have no number - those that carry a name of their own
 * (A, B, C typed under them), by it, and those that could be one of its arrows' or another's (lib/chem/arrowSides `headSides`, `left`).
 */
export function notNumberedSaid(page: Page, of: Numbered): string | null {
  const structures = structuresNumbered(page, of);
  const names = [...new Set(structures.flatMap((ids) => numberUnder(page.captions, new Set(ids))?.text.trim() ?? []).filter((text) => !numberParts(text)))];
  const kept = names.length ? [`${listed(names)} ${names.length === 1 ? "keeps its own name and has" : "keep their own names and have"} no number.`] : [];
  const numbered = new Set(structures.flat());
  const left = "cycle" in of ? [] : page.arrows.filter((a) => of.includes(a.id) && stepNumbered(a)).flatMap((a) => headSides(page.model, a, page.pluses, page.arrows, page.cycles).left);
  const none = [...new Map(left.filter((ids) => !ids.some((id) => numbered.has(id))).map((ids) => [Math.min(...ids), ids])).values()];
  const one = none.length === 1;
  const either = none.length
    ? [`${structuresNamed(page.model, none)} could be one arrow's or another's, so ${one ? "it has" : "they have"} no number. To number ${one ? "it" : "one"}, draw a plus sign midway between it and the structure beside it.`]
    : [];
  return [...kept, ...either].join(" ") || null;
}

/** Names in words: "A", "A and B", "A, B and C". */
const listed = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** Whether each compound of a scheme or a cycle has a number, or a name it keeps - and one at least a number: none without, and none that could be one of its arrows' or another's. */
export function allNumbered(page: Page, of: Numbered): boolean {
  const under = structuresNumbered(page, of).map((ids) => numberUnder(page.captions, new Set(ids))?.text);
  const left = "cycle" in of ? [] : page.arrows.filter((a) => of.includes(a.id) && stepNumbered(a)).flatMap((a) => headSides(page.model, a, page.pluses, page.arrows, page.cycles).left);
  return !left.length && under.every((text) => text != null) && under.some((text) => numberParts(text!));
}

/**
 * The number a scheme or a cycle's compounds (`of`) are numbered from, as
 * its numbers read now: the lowest among the numbers under its compounds
 * (`ownNumber`), a letter aside - 5 where they are 5, 6, 7 or 5a, 5b,
 * 6, and still 5 with a compound added before them, as yet without one; 1 where it has none -
 * and for a cycle with none, the first after the numbers of the page's other compounds.
 * What its first number was is read off the page each time it is asked,
 * as its compounds are: nothing is kept on an arrow.
 */
export function numberedFrom(page: Page, of: Numbered): number {
  const whole = structuresNumbered(page, of).flatMap((ids) => {
    const n = numberParts(numberUnder(page.captions, new Set(ids))?.text ?? "");
    return n == null ? [] : [n.digits];
  });
  if (whole.length || !("cycle" in of)) return whole.length ? Math.min(...whole) : 1;
  return 1 + Math.max(0, ...(page.captions ?? []).flatMap((c) => (c.of && "atom" in c.of && (c.number || saysNumber(c.text)) ? [numberParts(c.text)?.digits ?? 0] : [])));
}

/**
 * The compounds of a scheme or a cycle (`of`), each a
 * structure drawn - its atoms' ids, a salt drawn as its ions one - with its
 * number: `from` and on in reading order - 1, 2, 3 from 1, 5, 6, 7 from 5
 * (lib/chem/reactionScheme `compoundsInReadingOrder`) - or, on a cycle,
 * from its top round (`cycleCompounds`). A compound drawn
 * twice - the same identity, as *Duplicates* reads it (chem/identityOf) -
 * has one number under both;
 * a drawing whose identity is not worked out in full is a compound of its
 * own. Those whose numbers have letters are numbered as families
 * (lib/chem/compoundMentions `familyNumbers`): 5a and 5b together, 6a and
 * 6b; one numbered by a name takes no number, and is not among them. In the
 * order of their numbers: `number` its place, `text` as it is written.
 * `apart`: atoms of a drawing that is a compound of its own whatever it is
 * drawn as - a copy put in to be changed (utils/stepPutIn).
 */
export function compoundNumbers(page: Page, of: Numbered, from = 1, apart?: ReadonlySet<number>): { ids: number[]; number: number; text: string }[] {
  const drawings = new Map<string, number[]>();
  const keyOf = new Map<string, string>();
  const key = (ids: number[]): string => {
    const drawn = [...ids].sort((p, q) => p - q).join(",");
    const known = keyOf.get(drawn);
    if (known != null) return known;
    drawings.set(drawn, ids);
    const same = apart?.has(ids[0]) ? null : identityRead(page.model, ids);
    const k = same ? `same ${same}` : `drawn ${drawn}`;
    keyOf.set(drawn, k);
    return k;
  };
  const stepOf = (a: Arrow) => {
    const { reactants, products } = sidesOf(page, a);
    return { at: rowOf(a), reactants: reactants.map(key), products: products.map(key) };
  };
  const order = "cycle" in of ? [...new Set(cycleCompounds(page, of.cycle).map(key))] : compoundsInReadingOrder(page.arrows.filter((a) => of.includes(a.id) && stepNumbered(a)).map(stepOf), ROW);
  // (each compound's number as it reads now, under the first of its drawings that has one - a name only where none has a number)
  const now = new Map<string, string>();
  for (const [drawn, ids] of drawings) {
    const [k, held] = [keyOf.get(drawn)!, numberUnder(page.captions, new Set(ids))?.text];
    if (held != null && (!now.has(k) || (!numberParts(now.get(k)!) && numberParts(held)))) now.set(k, held);
  }
  const written = familyNumbers(order.map((k) => now.get(k) ?? null), from);
  const textOf = new Map(order.map((k, i) => [k, written[i]]));
  return [...drawings.entries()]
    .flatMap(([drawn, ids]) => {
      const text = textOf.get(keyOf.get(drawn)!);
      return text == null ? [] : [{ ids, number: numberParts(text)!.digits, text }];
    })
    .sort((p, q) => p.number - q.number || p.text.localeCompare(q.text));
}

/** A structure's identity, by its atoms' ids, or null where it is not worked out in full: as it was asked ahead (`compoundsAsked`), else worked out here. */
function identityRead(model: Model, ids: readonly number[]): string | null {
  const { input, unread } = structureInputOf(partOf(model, new Set(ids)));
  if (unread.length) return null;
  const found = identityKept(input) ?? identity(input);
  return found.complete && !isNotStatedText(found.text) ? found.text : null;
}

/** The compounds of `of` asked for their identities off the drawing thread (chem/identityOff), for who numbers them (`compoundNumbers`) and may wait: a very large complex's takes seconds. */
export const compoundsAsked = (page: Page, of: Numbered): Promise<unknown> =>
  identitiesAsked(structuresNumbered(page, of).map((ids) => structureInputOf(partOf(page.model, new Set(ids))).input));

/** Whether the structures of the atoms `a` and `b` are one compound drawn twice, as they are numbered. */
export function sameCompound(model: Model, a: number, b: number): boolean {
  const next = neighbours(model.bonds);
  const [p, q] = [a, b].map((atom) => structureOf(model.bonds, atom, next));
  if (p.has(b)) return true;
  const its = identityRead(model, [...p]);
  return its != null && its === identityRead(model, [...q]);
}

/** The atom words that belong to the structure of the atoms `ids` are tied by: the first, by id, of its largest piece joined by bonds. */
export function anchorOf(model: Model, ids: readonly number[]): number {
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

/** How far from where it would stand a number is set at most, clear of a table, in its letters' heights; and how finely the places between are tried. */
const NUMBER_SET_OFF = 14;
const NUMBER_STEP = 1 / 4;
/** The room kept between a number so set and what is beside it, in its letters' heights. */
const NUMBER_ROOM = 1 / 5;
/** The places tried, by their distance: of two as far, the lower. */
const setOff = ((n: number) => {
  const along = Array.from({ length: 2 * n + 1 }, (_, i) => (i - n) * NUMBER_STEP);
  return along.flatMap((x) => along.map((y) => ({ x, y, far: x * x + y * y }))).sort((p, q) => p.far - q.far || p.y - q.y || p.x - q.x);
})(NUMBER_SET_OFF / NUMBER_STEP);

type Box = { x0: number; y0: number; x1: number; y1: number };
const meet = (p: Box, q: Box, room: number) => p.x0 < q.x1 + room && q.x0 < p.x1 + room && p.y0 < q.y1 + room && q.y0 < p.y1 + room;

/** What the number of a structure drawn in `of` keeps clear of in the tables of `doc`: a table whole, in which it would read as a cell's - but of one the structure stands in, each line and the words in each cell. */
function tablesDrawn(doc: Page, opts: LayoutOptions, of: Box): Box[] {
  return (doc.captions ?? []).flatMap((c) => {
    if (!c.grid) return [];
    const fs = wordsFontPx(c, opts);
    const laid = tableLaid({ ...c, grid: c.grid }, fs, wordsLabelSet(c, labelSetOf(opts)));
    const [left, top] = [c.x - laid.w / 2, c.y + laid.h / 2];
    const whole = { x0: left, x1: left + laid.w, y0: top - laid.h, y1: top };
    if (!meet(of, whole, 0)) return [whole];
    const words = laid.cells.flat().filter((s) => s.items.length);
    return [
      ...laid.rules.map((r) => ({ x0: left + Math.min(r.x1, r.x2), x1: left + Math.max(r.x1, r.x2), y0: top + Math.min(r.y1, r.y2), y1: top + Math.max(r.y1, r.y2) })),
      ...words.map(({ x, y, set }) => ({ x0: left + x - set.wide / 2, x1: left + x + set.wide / 2, y0: top + y - (set.lines * fs) / 2, y1: top + y + (set.lines * fs) / 2 })),
    ];
  });
}

/** Where a structure's new number, `text`, stands: centred under its drawn box, a line's height below it, under its own words (`tied`) where those stand below it - or, where a table is there (`tablesDrawn`), at the nearest place clear of it, of the structures, of other words, arrows and "+" signs. */
export function numberPlace(doc: Page, ids: ReadonlySet<number>, tied: readonly Caption[], text: string, marks: Caption["marks"] = numberMarks(text)): { x: number; y: number } | null {
  const box = drawnStructureBox(doc.model, ids, doc.style);
  if (!box) return null;
  const opts = editorLayoutOptions(styleOf(doc.style ?? DEFAULT_STYLE_CHOICE));
  const lowest = Math.min(box.y0, ...tied.filter((c) => c.y < box.y0).map((c) => c.y - wordsSet(c, opts, labelSetOf(opts)).halfH));
  const at = { x: (box.x0 + box.x1) / 2, y: lowest - opts.fontPx };
  const tables = tablesDrawn(doc, opts, box);
  const { halfW, halfH } = wordsSet({ ...at, text, marks }, opts, labelSetOf(opts));
  const round = (p: { x: number; y: number }): Box => ({ x0: p.x - halfW, x1: p.x + halfW, y0: p.y - halfH, y1: p.y + halfH });
  if (!tables.some((t) => meet(round(at), t, 0))) return at;
  const letter = opts.fontPx * 0.45;
  const beside: Box[] = [
    box,
    ...tables,
    ...doc.model.atoms.filter((a) => !ids.has(a.id)).map((a) => ({ x0: a.x - letter, x1: a.x + letter, y0: a.y - letter, y1: a.y + letter })),
    ...(doc.captions ?? []).filter((c) => !c.grid).map((c) => ((s) => ({ x0: c.x - s.halfW, x1: c.x + s.halfW, y0: c.y - s.halfH, y1: c.y + s.halfH }))(wordsSet(c, opts, labelSetOf(opts)))),
    ...doc.arrows.flatMap((a) =>
      headLines(a).map(({ line }) => {
        const { from, to } = arrowEnds(line);
        return { x0: Math.min(from.x, to.x), x1: Math.max(from.x, to.x), y0: Math.min(from.y, to.y), y1: Math.max(from.y, to.y) };
      }),
    ),
    ...doc.pluses.map((q) => ({ x0: q.x - letter, x1: q.x + letter, y0: q.y - letter, y1: q.y + letter })),
  ];
  for (const { x, y } of setOff) {
    const p = { x: at.x + x * opts.fontPx, y: at.y + y * opts.fontPx };
    if (!beside.some((b) => meet(round(p), b, NUMBER_ROOM * opts.fontPx))) return p;
  }
  return at;
}

/** `doc` with each structure put down from a PDF - that of the atom `atom` - numbered as the PDF numbers it, and keeping that number (`Caption.paper`), which words from the same PDF name it by. */
export function paperNumbered<D extends Page & { captions?: Caption[]; nextCaptionId?: number }>(doc: D, numbers: readonly (PaperNumber & { atom: number })[]): D {
  const next = neighbours(doc.model.bonds);
  return numbers.reduce((d, { atom, sha256, label }) => {
    const ids = structureOf(d.model.bonds, atom, next);
    const at = typedAsNumber(label) ? numberPlace(d, ids, [], label) : null;
    if (!at) return d;
    const id = d.nextCaptionId ?? 1;
    const number: Caption = { id, ...at, text: label, of: { atom: anchorOf(d.model, [...ids]) }, number: true, paper: { sha256, label }, marks: numberMarks(label) };
    return { ...d, captions: [...(d.captions ?? []), number], nextCaptionId: id + 1 };
  }, doc);
}

/**
 * `doc` with the compounds of a scheme or a cycle (`of`) numbered
 * from `from` (`compoundNumbers`): a structure with its number already -
 * words marked as its number - has it written anew where it stands, its
 * digits set as its first letter was, a name (A) left as it is; one without has new words, bold, as a
 * compound's number is set, centred under its drawn box a line's height
 * below it, as *Add text* puts them - under its own words where those
 * stand below it, and clear of a table (`numberPlace`) - that belong to it and are marked as its number. Words typed under a structure
 * are left as they are. `doc` itself where nothing changes. `apart`: as `compoundNumbers` takes it.
 */
export function compoundsNumbered<D extends Page & { captions?: Caption[]; nextCaptionId?: number }>(doc: D, of: Numbered, from = 1, apart?: ReadonlySet<number>): D {
  const numbered = compoundNumbers(doc, of, from, apart);
  if (!numbered.length) return doc;
  let captions = [...(doc.captions ?? [])];
  let next = doc.nextCaptionId ?? 1;
  let changed = false;
  for (const { ids, text } of numbered) {
    const mine = new Set(ids);
    const tied = captions.filter((c) => c.of && "atom" in c.of && mine.has(c.of.atom));
    const held = ownNumber(tied);
    if (held) {
      // (a name is the chemist's: left, where another drawing of its compound has a number)
      if ((held.number && held.text === text) || !numberParts(held.text)) continue;
      const marks = marksOf(numberRestyled(held.text, stylesOf(held.text.length, held.marks), text));
      const { marks: _was, ...rest } = held;
      captions = captions.map((c) => (c === held ? { ...rest, text, number: true as const, ...(marks.length ? { marks } : {}) } : c));
      changed = true;
      continue;
    }
    const at = numberPlace(doc, mine, tied, text);
    if (!at) continue;
    captions.push({ id: next++, ...at, text, of: { atom: anchorOf(doc.model, ids) }, number: true, marks: numberMarks(text) });
    changed = true;
  }
  return changed ? { ...doc, captions, nextCaptionId: next } : doc;
}

/**
 * Whether words written as a structure's own - `text`, belonging to the
 * structure of the atom `atom` - are its compound's number: a number typed
 * so is at once (utils/numberLook `typedAsNumber`), where the structure has
 * none yet; words that were its number (`was`) stay it while they say a
 * number or a name (4 written over as A), and are words only once they do
 * not. `id`: the words themselves, where they are there already.
 */
export function writtenAsNumber(page: Pick<Page, "captions" | "model">, atom: number, text: string, id?: number, was = false): boolean {
  if (was) return saysNumber(text);
  return typedAsNumber(text) && !tiedCaptionsOf(page, atom).some((c) => c.number && c.id !== id);
}
