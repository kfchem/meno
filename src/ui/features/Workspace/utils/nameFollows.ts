/**
 * A structure's name on the page (docs/EDITOR-2D.md, *Text*): words that belong to it and say its name, `Caption.name`, as it is changed.
 * Which there are, the key of the structure each is the name of, and which are behind; pure. What asks the names: components/useNamesFollowed.
 */
import { captionLines, marksOf, stylesOf, wordsFontPx, wordsSet, type WordsMark, type WordsStyle } from "../../../../lib/chem/captions";
import { nameItalics } from "../../../../lib/chem/names/italics";
import type { NameKind } from "../../../../lib/chem/names/write";
import { labelSetOf, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import type { Bond, Caption } from "../store/types";
import { anchorOf, numberPlace } from "./compoundNumbers";
import { following, isFollowing, type Follows } from "./nameKeys";
import { drawnStructureBox, neighbours, structureOf, tiedOpened, writtenPlace } from "./tiedCaptions";

export { followed, following, keyOf, keyOfPart, nameOf, namesSaid, partOf, type Followed } from "./nameKeys";

/** A name for the structure of the atom `atom`, which has the key `key`; `kind`, where it is not the one given first. */
export type NamedHere = { atom: number; name: string; key: string; kind?: NameKind };
type Page = Parameters<typeof numberPlace>[0];
/** How many of its letters' sizes a name may be wide in one line, where its structure is drawn narrower. */
const NAME_EMS = 12;
/** How much wider than its room a name may be, to have a line fewer: no short word ("acid") is left on a line of its own. */
const NAME_OVER = 1.25;

/** The name on the page that follows the structure the atom `atom` is in. */
export function nameOn(page: { captions?: readonly Caption[]; model: { bonds: readonly Bond[] } }, atom: number): Follows | undefined {
  const all = following(page.captions);
  if (!all.length) return undefined;
  const ids = structureOf(page.model.bonds, atom);
  return all.find((c) => ids.has(c.of.atom));
}

const optsOf = (page: Page): LayoutOptions => editorLayoutOptions(styleOf(page.style ?? DEFAULT_STYLE_CHOICE));
const marked = (marks: WordsMark[]) => (marks.length ? { marks } : {});

/** Half the room of words by their lines, not by what their letters reach: a name that has a p now stands on the line it stood on without. */
function linesHalf(c: Caption, opts: LayoutOptions): { w: number; h: number } {
  const { items, halfW } = wordsSet(c, opts, labelSetOf(opts));
  const ys = items.map((t) => t.y);
  return { w: halfW, h: opts.fontPx / 2 + (ys.length ? (Math.max(...ys) - Math.min(...ys)) / 2 : 0) };
}

/** The lines the name `c` has at the width `width`, and the widest of them: a part that may not be broken is wider than a width it does not go into. */
function linesAt(c: Caption, width: number, opts: LayoutOptions): { many: number; widest: number } {
  const set = labelSetOf(opts);
  const lines = captionLines(c.text, wordsFontPx(c, opts), set, width, "name");
  return { many: lines.length, widest: Math.max(...lines.map((text) => 2 * wordsSet({ ...c, text, marks: undefined }, opts, set).halfW)) };
}

/**
 * The name `c` in one line, or - wider than its structure as drawn, than `NAME_EMS` and than its longest part, by more than `NAME_OVER` - in as few lines
 * as that room lets it have, and no wider than so many lines need, so that they are of like length: as it is where a hand made it as wide as it is.
 */
export function nameInLines<C extends Caption>(page: Page, c: C): C {
  if (!isFollowing(c) || c.name.wide) return c;
  const { width: _width, ...one } = c;
  const opts = optsOf(page);
  const em = wordsFontPx(c, opts);
  const box = drawnStructureBox(page.model, structureOf(page.model.bonds, c.of.atom), page.style);
  const room = NAME_OVER * Math.max(box ? box.x1 - box.x0 : 0, NAME_EMS * em, linesAt(one, em, opts).widest);
  if (2 * wordsSet(one, opts, labelSetOf(opts)).halfW <= room) return one as C;
  const { many } = linesAt(one, room, opts);
  let [less, enough] = [0, room];
  while (enough - less > em / 8) {
    const width = (less + enough) / 2;
    const at = linesAt(one, width, opts);
    if (at.many <= many && at.widest <= width) enough = width;
    else less = width;
  }
  return { ...one, width: enough } as C;
}

/** The italics of the name `text`, and with them the look all the letters of `was` had alike. */
function nameMarks(was: Caption, text: string): WordsMark[] {
  const had = stylesOf(was.text.length, was.marks);
  const all = Object.fromEntries(Object.entries(had[0] ?? {}).filter(([k, v]) => had.every((s) => s?.[k as keyof WordsStyle] === v))) as WordsStyle;
  const italics = stylesOf(text.length, nameItalics(text));
  return marksOf(italics.map((i) => (i || Object.keys(all).length ? { ...all, ...i } : undefined)));
}

/** Where words put under the structure of the atom `atom` go on from: `y0`, the lower edge of its box, or that of its name, standing under it. */
export function belowItsName(page: Page & { captions?: Caption[] }, atom: number, y0: number): number {
  const c = nameOn(page, atom);
  return c && c.y < y0 ? Math.min(y0, c.y - linesHalf(c, optsOf(page)).h) : y0;
}

/** `doc` with each of `names` under its structure, as *Add text* puts words - under its own words where those stand below it -, where it has none yet. */
export function namesAdded<D extends Page & { captions?: Caption[]; nextCaptionId?: number }>(doc: D, names: readonly NamedHere[]): D {
  const by = neighbours(doc.model.bonds);
  return names.reduce((d, { atom, name, key, kind }) => {
    if (!d.model.atoms.some((a) => a.id === atom) || nameOn(d, atom)) return d;
    const ids = structureOf(d.model.bonds, atom, by);
    const tied = (d.captions ?? []).filter((c) => c.of && "atom" in c.of && ids.has(c.of.atom));
    const at = numberPlace(d, ids, tied, name, []);
    if (!at) return d;
    const id = d.nextCaptionId ?? 1;
    const one: Follows = { id, ...at, text: name, of: { atom: anchorOf(d.model, [...ids]) }, name: { of: key, ...(kind ? { kind } : {}) }, ...marked(nameItalics(name)) };
    const opts = optsOf(d);
    const c = nameInLines(d, one);
    // (its first line where one line would stand)
    return { ...d, captions: [...(d.captions ?? []), { ...c, y: one.y + linesHalf(one, opts).h - linesHalf(c, opts).h }], nextCaptionId: id + 1 };
  }, doc);
}

/** `doc` with the names that follow the structures of `atoms` gone. */
export function namesRemoved<D extends Page & { captions?: Caption[] }>(doc: D, atoms: readonly number[]): D {
  const gone = new Set(atoms.flatMap((a) => nameOn(doc, a)?.id ?? []));
  return gone.size ? { ...doc, captions: doc.captions!.filter((c) => !gone.has(c.id)) } : doc;
}

/** `next` with one name of each structure an edit joined of two that each had one: the one put down first. */
export function namesJoined<D extends { captions?: Caption[]; model: { bonds: Bond[] } }>(next: D, before: D | undefined): D {
  if (!before || (next.model.bonds === before.model.bonds && next.captions === before.captions)) return next;
  const all = following(next.captions);
  if (all.length < 2) return next;
  const by = neighbours(next.model.bonds);
  const had = new Set<number>();
  const gone = new Set<number>();
  for (const c of all)
    if (had.has(c.of.atom)) gone.add(c.id);
    else for (const a of structureOf(next.model.bonds, c.of.atom, by)) had.add(a);
  return gone.size ? { ...next, captions: next.captions!.filter((c) => !gone.has(c.id)) } : next;
}

/**
 * `doc` with each of the names `names`, by their words' ids, written for the structure of the key `of`: its first line kept where it is towards the structure
 * (./tiedCaptions `writtenPlace`), in lines and italics as a name is (`nameInLines`), a look given to all of it kept, one of some of its letters gone with them, and what stands under it
 * as far below it as it was. `doc` itself where none changes.
 */
export function namesFollowed<D extends Page & { captions?: Caption[] }>(doc: D, names: ReadonlyMap<number, { of: string; text: string }>): D {
  let changed = false;
  const opts = optsOf(doc);
  // (the lower edges that went up or down, and how far: what stands under them goes along)
  const edges: { atom: number; from: number; by: number; id: number }[] = [];
  const captions = doc.captions?.map((c) => {
    const to = names.get(c.id);
    if (!to || !isFollowing(c) || (c.name.of === to.of && c.text === to.text)) return c;
    changed = true;
    const name = { ...c.name, of: to.of };
    if (c.text === to.text) return { ...c, name };
    const { marks: _marks, ...rest } = c;
    const next = nameInLines(doc, { ...rest, name, text: to.text, ...marked(to.text ? nameMarks(c, to.text) : []) });
    const opened = tiedOpened(doc, c, opts);
    if (!opened) return next;
    const [was, now] = [linesHalf(c, opts), linesHalf(next, opts)];
    const at = writtenPlace({ ...opened, half: was }, now);
    const by = at.y - now.h - (c.y - was.h);
    if (Math.abs(by) > 1e-9) edges.push({ atom: c.of.atom, from: c.y - was.h, by, id: c.id });
    return { ...next, ...at };
  });
  if (!changed) return doc;
  if (!edges.length) return { ...doc, captions };
  const neighboursNow = neighbours(doc.model.bonds);
  const under = edges.map((e) => ({ ...e, ids: structureOf(doc.model.bonds, e.atom, neighboursNow) }));
  return { ...doc, captions: captions!.map((c) => {
    const e = c.of && "atom" in c.of && under.find((e) => e.id !== c.id && e.ids.has((c.of as { atom: number }).atom) && c.y < e.from);
    return e ? { ...c, y: c.y + e.by } : c;
  }) };
}
