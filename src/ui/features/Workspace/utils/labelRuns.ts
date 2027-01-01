/**
 * A label that becomes another where it stands, letter by letter: NH2 whose
 * nitrogen takes a bond more is NH, OH is O. The symbol both have on their
 * atom is one, and stays; of the rest, what stands in both where it stood
 * stays too, and only what goes or comes fades. A letter that takes another
 * place - the H of NH from beside the N to under it - is one gone and one
 * come. Drawn by components/Labels2D, for as long as the drawing goes over
 * from the one to the other (utils/layoutOnWay); whole before and after.
 */
import { letterPlaces } from "../../../../lib/chem/labelFonts";
import { placeLabel, runFont, type LabelSet, type TextItem } from "../../../../lib/chem/layout2d";

/** The symbol of a label, on its atom: the run it is anchored by. */
const symbolIn = (t: TextItem) => (t.runs ?? [{ text: t.text }])[Math.min(t.anchorRun ?? 0, (t.runs?.length ?? 1) - 1)];

/** Whether a label that becomes another keeps its symbol, set the same on its atom: only then does it go over letter by letter. */
export function keepsSymbol(was: TextItem, now: TextItem): boolean {
  if (was.beside || now.beside || was.by || now.by || was.fontPx !== now.fontPx || !was.centreSymbol !== !now.centreSymbol) return false;
  const [a, b] = [symbolIn(was), symbolIn(now)];
  return !a.mark && a.text === b.text && a.bold === b.bold && a.weight === b.weight && a.italic === b.italic && a.family === b.family;
}

/** The runs of a label by what each is and where it stands from its atom, `""` its symbol: their places among them. Not a charge's sign, drawn with the bonds. */
export function runsOf(t: TextItem, set: LabelSet): Map<string, number> {
  const out = new Map<string, number>();
  const symbol = Math.min(t.anchorRun ?? 0, (t.runs?.length ?? 1) - 1);
  const n = (v: number) => Math.round(v * 1e3);
  placeLabel({ ...t, x: 0, y: 0 }, t.fontPx, set).forEach((r, i) => {
    if (!r.mark) out.set(i === symbol ? "" : `${r.text}@${n(r.x / t.fontPx)},${n(r.y / t.fontPx)},${n(r.size / t.fontPx)}${r.bold ? "b" : ""}${r.weight ?? ""}${r.italic ? "i" : ""}${r.family ?? ""}`, i);
  });
  return out;
}

/** A label on its way to being another: what is drawn of it now, and what has gone and fades - each letter by its key, as it stands from the atom. */
export type Going = { now: Map<string, number>; came: Set<string>; gone: Map<string, { item: TextItem; dx: number; dy: number }> };

/** The label `was`, its atom at `at`, becoming `now` - itself on its way there from another still (`before`). */
export function lettersGoing(was: TextItem, at: { x: number; y: number }, now: TextItem, set: LabelSet, before?: Going): Going {
  const runs = runsOf(now, set);
  const then = before?.now ?? runsOf(was, set);
  const gone = new Map(before?.gone);
  for (const [key, i] of then) gone.set(key, { item: { ...was, only: [i] }, dx: was.x - at.x, dy: was.y - at.y });
  for (const key of runs.keys()) gone.delete(key);
  return { now: runs, came: new Set([...runs.keys()].filter((key) => !then.has(key) || before?.came.has(key))), gone };
}

/** What each of a text's letters is drawn by, beside the text's own name: the letter and where it stands in it. Of one left blank while it is written over, this alone. */
export const BLANK = "/blank";

/**
 * A drawing's texts, those written at a bracket or of a group - a repeat unit's count - each letter by itself, and what each is drawn by beside
 * its text's own name (./textNames): as words on the page do, 12 becomes 15 by its last letter alone, the 1 staying (docs/LOOK.md, *Motion*). They
 * have no symbol to keep on an atom, as a label has. `of`, the text a letter is of.
 */
export function lettersApart(texts: readonly TextItem[], set: LabelSet, of: WeakMap<TextItem, TextItem>): { texts: readonly TextItem[]; more: readonly string[]; from: readonly number[] } | null {
  if (!texts.some((t) => t.by)) return null;
  const [out, more, from]: [TextItem[], string[], number[]] = [[], [], []];
  const put = (t: TextItem, name: string, i: number) => {
    out.push(t);
    more.push(name);
    from.push(i);
  };
  texts.forEach((t, i) => {
    if (!t.by) return put(t, "", i);
    if (!t.text.trim()) return put(t, BLANK, i);
    // (letters that stand nearer one another for being set together - AV - are drawn together)
    const kerned = (r: { text: string } & Parameters<typeof runFont>[0]) => {
      const font = runFont(r, set);
      return letterPlaces(font, r.text).some((at, k) => Math.abs(at - letterPlaces({ advance: font.advance }, r.text)[k]) > 1e-6);
    };
    const all = (t.runs ?? [{ text: t.text }]).map((r) => (r.mark || kerned(r) ? [r] : [...r.text].map((text) => ({ ...r, text }))));
    const runs = all.flat();
    const anchorRun = all.slice(0, Math.min(t.anchorRun ?? 0, all.length - 1)).flat().length;
    const n = (v: number) => Math.round((v / t.fontPx) * 1e3);
    placeLabel({ ...t, x: 0, y: 0, runs, anchorRun }, t.fontPx, set).forEach((r, k) => {
      const letter: TextItem = { ...t, runs, anchorRun, only: [k] };
      of.set(letter, t);
      put(letter, `/${r.text}@${n(r.x)},${n(r.y)},${n(r.size)}${r.bold ? "b" : ""}${r.italic ? "i" : ""}${r.family ?? ""}`, i);
    });
  });
  return { texts: out, more, from };
}

/** Whether a charge's sign is among what was typed of a label. */
export const signTyped = (typed: string): boolean => /[+\-\u2212]/.test(typed);

/**
 * A label just written, `typed` what was typed of it, as one on its way to being whole: what was typed stands as it was written, and what
 * Meno adds - hydrogens, how many, a charge - comes as what comes to a label does. None, where all of it was typed.
 */
export function lettersAdded(now: TextItem, typed: string, set: LabelSet): Going | null {
  const said = (now.runs ?? [{ text: now.text }]).map((r) => r.text);
  const runs = runsOf(now, set);
  const added = (i: number) => {
    const t = said[i];
    // (a hydrogen, not the first letter of He, Hg or a group)
    if (t === "H") return !/H(?![a-z])/.test(typed);
    if (/^\d+$/.test(t) && said[i - 1] === "H") return !typed.includes(`H${t}`);
    return /^\d*[+\-\u2212]$/.test(t) && !signTyped(typed);
  };
  const came = new Set([...runs].flatMap(([key, i]) => (key !== "" && added(i) ? [key] : [])));
  return came.size ? { now: runs, came, gone: new Map() } : null;
}
