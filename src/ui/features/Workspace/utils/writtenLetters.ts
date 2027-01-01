/**
 * A label's letters as they are written over its atom (docs/EDITOR-2D.md,
 * *Labels typed in place*): set as the drawing sets the label once it is
 * kept, in the drawing's typeface at its size, left to right, the first on
 * the atom - a two-letter symbol's middle - any spaces typed before it
 * hanging before it. What the writing draws (LabelTyping2D) and what the
 * atom's bonds stop short of meanwhile (DrawnLayout) are both set by this.
 */
import { raisedCharge } from "../../../../lib/chem/abbreviations";
import { captionRuns, wordSpace, type CaptionPlaces, type CaptionSet } from "../../../../lib/chem/captions";
import { labelBox, runsPlaces, runsWidth, weightedLabel, type Atom, type LabelSet, type LayoutOptions, type TextItem, type TextRun, type Writing } from "../../../../lib/chem/layout2d";
import { labelRunsOver, rAtomTyped } from "../../../../lib/chem/rNumbers";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { letterStarts } from "../../../../lib/text/editing";
import { DURATION, easeInOut } from "../../../theme/motion";
import { labelTextOf, readLabel } from "./labelTyping";

/** An atom as far as its label is told of it. */
type LabelledAtom = Pick<Atom, "el" | "charge" | "isotope" | "rgroups" | "abbrev">;

/**
 * A label's letters as the drawing sets them once it is kept, in the order typed: a group, a formula or words by the label's own rule
 * (lib/chem/abbreviations `labelRuns`: Sn-Bu, butyl on sulfur, with an italic n - in a caption tin), an Rgroup's number raised, and an element
 * with its H as a caption has it (NH3+), its charge raised as the page will have it (Fe2+, and S2-, a sulfide's, where words have a count).
 * Over an atom, `over`, that has this very label, the numbers of the R atoms behind it raised, as it is kept with them (./labelTyping `labelKeptOver`).
 */
function writtenRuns(text: string, over?: LabelledAtom): TextRun[] {
  const read = readLabel(text, isElementSymbol);
  if (read.kind === "element" && read.charge) {
    // (its symbol with its mass number and its H, and the charge behind them; a diazonium's N2)
    const symbol = text === "N2+" ? "N2" : /^\d*[A-Z][a-z]?(?:H\d*)?/.exec(text)![0];
    return [...captionRuns(symbol), ...raisedCharge(text.slice(symbol.length))];
  }
  if (read.kind !== "text") return captionRuns(text);
  const rgroup = rAtomTyped(text);
  return rgroup ? [{ text: "R" }, { text: rgroup.join(","), sup: true }] : labelRunsOver(text, over && labelTextOf(over) === text ? over.abbrev : undefined);
}

/**
 * `text` set about its atom, in letters `fs` high: the set laid about its
 * middle (`laid`), how far that middle is to the right of the atom (`dx`),
 * its items set about the atom (`items`), and where a caret stands before
 * each of its letters and at its end, about the atom too (`places`). `over`: the atom it is written over, as it is.
 */
export function writtenLetters(text: string, fs: number, set: LabelSet, over?: LabelledAtom): { laid: CaptionSet; dx: number; items: TextItem[]; places: CaptionPlaces } {
  // (spaces at its ends hang off it: its first letter, the first after them)
  const core = text.trim().replace(/\s/g, " ");
  const runs = core ? writtenRuns(core, over) : [];
  const wide = runsWidth(runs, fs, set);
  const first = core ? runsWidth([{ ...runs[0], text: [...core][0] }], fs, set) / 2 : 0;
  const dx = /^[A-Z][a-z]$/.test(core) || !core ? 0 : wide / 2 - first;
  const item: TextItem = { x: first - wide / 2, y: 0, text: core, fontPx: fs, runs, anchorRun: 0 };
  const ink = core ? labelBox(item, fs, set) : { left: 0, right: 0, top: 0, bottom: 0 };
  const laid: CaptionSet = {
    items: core ? [item] : [],
    halfW: Math.max(wide / 2, ink.left - item.x, item.x + ink.right),
    halfH: Math.max(fs / 2, ink.top, ink.bottom),
  };
  // (a letter of its own code units one place: no caret goes inside it)
  const starts = new Set([...letterStarts(text), text.length]);
  const along = runsPlaces(runs, fs, set);
  const lead = text.length - text.trimStart().length;
  // (the ^ that says a number or a charge raised is typed and not drawn: a place before it and one after it, where the letters stand)
  const drawn = runs.map((r) => r.text).join("");
  const placeOf = [0];
  for (const ch of core.split("")) placeOf.push(placeOf[placeOf.length - 1] + (ch === "^" && drawn[placeOf[placeOf.length - 1]] !== "^" ? 0 : 1));
  const at = Array.from({ length: text.length + 1 }, (_, b) => {
    const k = Math.min(Math.max(b - lead, 0), core.length);
    return { line: 0, x: dx - wide / 2 + along[placeOf[k]] + (b - lead - k) * wordSpace(fs, set), ...(starts.has(b) ? {} : { inside: true as const }) };
  });
  return { laid, dx, items: laid.items.map((t) => ({ ...t, x: t.x + dx })), places: { at, lines: [{ y: 0, x0: dx - wide / 2, x1: dx + wide / 2 }] } };
}

/** A label's letters `items` as they are written over atom `a`: heavier or lighter where its label is (lib/chem/layout2d `weightedLabel`), as they are drawn once kept. */
export const lettersOver = (a: Pick<Atom, "weight"> | undefined, items: TextItem[], opts: Pick<LayoutOptions, "labelSet" | "fontFamily" | "labelWeight"> = {}): TextItem[] => (a?.weight ? items.map((t) => weightedLabel(t, a.weight, opts)) : items);

/**
 * How long an atom's bonds take to make room for a label being written over
 * it - for its first letter, and for each after - and to go back to its
 * label as drawn once it is kept or let go, in ms (docs/EDITOR-2D.md,
 * *Labels typed in place*).
 */
export const WRITE_MS = DURATION.quick * 1000;

/**
 * A label being written over an atom, as its bonds make room for it: what
 * was written at each step (`text`, its letters `items` set about the atom
 * - none, its label as drawn: kept or let go), since when, over what it
 * stopped short of before (`was`), and whether the drawing draws no label
 * for it meanwhile (`hidden`). Each step its own number.
 */
export type WriteStep = { n: number; text?: string; items?: readonly TextItem[]; since: number; was?: WriteStep; hidden: boolean };

/** How far a step has come at `now` (ms, as `since`: a frameClock's): eased in and out, 0 to 1. */
export const writeK = (s: WriteStep, now: number) => easeInOut(Math.min(1, Math.max(0, (now - s.since) / WRITE_MS)));

/** A step as the layout takes it (lib/chem/layout2d `Writing`), at `now` - those it has come all the way from left out. */
export function writingAt(s: WriteStep, now: number): Writing {
  const k = writeK(s, now);
  return { ...(s.items ? { items: s.items } : {}), k, ...(k < 1 && s.was ? { was: writingAt(s.was, now) } : {}), ...(s.hidden ? { hidden: true } : {}) };
}

/** Whether a step is still on its way: where it is there, those before it are passed. */
export function writeMoving(s: WriteStep | undefined, now: number): boolean {
  return !!s && writeK(s, now) < 1;
}

/** Each step its own number. */
let steps = 0;
/** A new step's number. */
export const nextWriteStep = () => ++steps;
