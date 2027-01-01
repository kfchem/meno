/**
 * Words typed in Quick Add's field (docs/EDITOR-2D.md, *Words typed in the field*): over a reaction arrow - the one selected alone, or
 * the one under the pointer - any text is that arrow's words, over it; at a point, a text that is plainly no structure is words there, and
 * so is a group's ion with nothing it is bonded to, NMe3+. And words typed with no field open, a reaction arrow chosen (`begunOver`).
 * Read beside what else the text is, by the readers a pasted text is read by (chem/fromClipboard), so that a reagent's words stay words.
 */
import { headBy, headLines, wordsLines } from "../../../../lib/chem/arrowBranches";
import { captionPlace, wordsSet } from "../../../../lib/chem/captions";
import { chargeWritten, ionsBeside } from "../../../../lib/chem/chargeWritten";
import { isConditionWord } from "../../../../lib/chem/conditionWords";
import { readOnBonds } from "../../../../lib/chem/labelOnBonds";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { betweenStructures } from "../../../../lib/chem/reactionScheme";
import { styleOf } from "../../../../lib/chem/style";
import { chargeStep } from "../../../../lib/doc/shortcuts";
import { writtenAsMeant } from "../../../../lib/text/smartWords";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { wholeByName } from "../chem/resolve";
import { editorLayoutOptions } from "../layoutOptions";
import type { FieldReading, WordsReading, WordsTyped } from "../quickAddSmiles";
import { anySelected, selectedOf } from "../store/slices/selectionSlice";
import type { Arrow, Caption, EditorState } from "../store/types";
import { seenArrow } from "./arrowWords";
import { bondKeyOf } from "./bondKinds";
import { wordsKey } from "./labelTyping";
import { plainlyNoSmiles, UNIT, readsAsReaction } from "./looksLikeSmiles";
import { pastedLines } from "./pastedLines";
import { pointedIn, unpointed } from "./fieldAim";
import { putWords, type WordsPut } from "./putRows";
import { readsAsName } from "./readsAsName";
import { placeOver } from "./stepPutIn";

type Pt = { x: number; y: number };
type Store = Parameters<typeof putWords>[0];

/** The arrow the words typed in the field are for, as it opens: the one selected alone; else, with nothing selected and no atom or bond under the pointer, the one the pointer is on (`on`, its place on the page). */
export function arrowAimed(st: EditorState, on: Pt | null): number | undefined {
  if (st.selArrows.size === 1 && !selectedOf({ ...st, selArrows: new Set() }).any) {
    const [id] = st.selArrows;
    if (st.arrows.some((a) => a.id === id)) return id;
  }
  // (a thing chosen is what is meant)
  return !on || selectedOf(st).any ? undefined : arrowUnder(st, on);
}

/** The arrow the pointer is on, at `on` of the page: none, with an atom or a bond under it. */
function arrowUnder(st: EditorState, on: Pt): number | undefined {
  if (st.hovered.atomId != null || st.hovered.bondId != null) return undefined;
  return st.arrows.find((a) => a.id === st.hoveredArrow)?.id ?? placeOver(st, on)?.arrow.id;
}

/** The arrow `a` as it is drawn, with its words (./arrowWords). */
const drawnSo = (st: EditorState, a: Arrow): Arrow => seenArrow(st, editorLayoutOptions(styleOf(st.docStyle)))(a);

/**
 * Which of its heads words put down for the arrow `id` are for (lib/chem/arrowBranches `headBy`): the one on whose own line the pointer is
 * (`on`, its place on the page), else the one whose line was clicked last (`clickedHead`). Null for the shaft they
 * share, and for an arrow with one head.
 */
export function headAimed(st: EditorState, id: number, on: Pt | null): number | null {
  const a = st.arrows.find((x) => x.id === id);
  if (!a) return null;
  if (on && arrowUnder(st, on) === id) return headBy(drawnSo(st, a), on);
  return st.clickedHead?.arrow === id ? st.clickedHead.head : null;
}

/** A number and its unit written apart, or with a degree sign: 80 C, 5 mol %, 0 °C. */
const AMOUNT_APART = new RegExp(`(\\d)\\s*°?\\s*(${UNIT.replace("mol%", "mol\\s?%")})(?![\\p{L}\\p{N}])`, "gu");

/**
 * Whether a text is plainly words and no structure, nor a name with a slip in it: a condition's word (rt, reflux), an amount (10%, 80 C),
 * or several of these - and of reagents the dictionary knows, between them - set apart by spaces or commas: K2CO3, DMF, 80 C.
 */
export function plainlyWords(text: string): boolean {
  const parts = text
    .normalize("NFC")
    .replace(AMOUNT_APART, (_, n: string, unit: string) => n + unit.replace(/\s/g, ""))
    .split(/[\s,;()]+/)
    .filter(Boolean);
  return parts.length > 0 && parts.every((p) => isConditionWord(p) || (parts.length > 1 && wholeByName(p) != null) || (!readsAsName(p) && plainlyNoSmiles(p)));
}

/** Whether a text is a group's ion, with its counterion or without - NMe3+, N2+, NMe3+ Cl- -: a group on a bond, and no compound alone (./grow `groupRead`). */
export function ionOfGroup(text: string): boolean {
  const label = text.normalize("NFKC").trim();
  return !!(chargeWritten(label) || ionsBeside(label)) && !!readOnBonds(label, [{ order: 1 }]);
}

/** Whether what a text reads as besides words comes before them, over an arrow: a SMILES and nothing else - a step to put in there -, or what the chemist named themselves: a template, a part of an entry, an orbital. */
const beforeWords = (others: readonly FieldReading[]): boolean => others.length > 0 && (others.every((r) => r.as === "smiles") || ["template", "part", "orbital"].includes(others[0].as));

/** The point just over the line the words of an arrow, as it is drawn, go by - of several heads, the line of `head`, or the shaft's -: words put down there are that arrow's, over it (lib/chem/captions `captionPlace`). */
export function justOver(a: Arrow, head: number | null = null): Pt {
  const line = headLines(a).find((l) => l.head === head)?.line ?? wordsLines(a)[0];
  // (over it: the side up the page - an upright arrow's left)
  const [nx, ny] = [-Math.sin(line.angle), Math.cos(line.angle)];
  const up = ny > 1e-9 || (Math.abs(ny) <= 1e-9 && nx < 0) ? 1e-3 : -1e-3;
  return { x: line.x + nx * up, y: line.y + ny * up };
}

/**
 * The words `r` typed in the field of Quick Add `asked`, set on the page as one step to undo, and selected: over the arrow they are for,
 * beyond any there already, as words put down by it are - or, no arrow's, where the field is aimed, over nothing there where that is at no
 * place of the person's (./fieldAim `unpointed`). Written as they are meant, where
 * words typed on the page are (Settings). Unless that Quick Add has gone, or its arrow has. Whether they were.
 */
export function putDownWords(store: Store, asked: EditorState["quickAdd"], r: WordsReading): boolean {
  const st = store.getState();
  if (!asked || st.quickAdd !== asked) return false;
  const typed = r.typed.trim();
  const text = useAppSettings.getState().words.smart ? writtenAsMeant(typed, Array<null>(typed.length).fill(null)).text : typed;
  const arrow = st.arrows.find((a) => a.id === asked.arrow);
  if (asked.arrow != null && !arrow) return false;
  st.setQuickAdd(null);
  const aimed = pointedIn(asked);
  const id = arrow ? overArrow(st, arrow, { text }, asked.head) : putWords(store, { text }, aimed ?? asked.at, unpointed(asked, aimed));
  const now = store.getState();
  now.clearSel();
  now.selectCaptions([id]);
  return true;
}

/** Where words are opened to be typed over the arrow `a`, over the line of its head the point `by` is by (`headBy`). */
export const openedOver = (st: EditorState, a: Arrow, by: Pt): Pt => justOver(drawnSo(st, a), headBy(drawnSo(st, a), by));

/** Whether a key has a meaning of its own where the pointer is: 1, 2 and 3 on an atom or a bond (docs/EDITOR-2D.md, *Bond keys*), + and - on an atom, its charge. */
function meantThere({ hovered }: EditorState, e: Parameters<typeof wordsKey>[0]): boolean {
  return hovered.atomId != null ? bondKeyOf(e) != null || chargeStep(e) !== 0 : hovered.bondId != null && bondKeyOf(e) != null;
}

/**
 * The words the key `e` begins with a reaction arrow chosen and nothing else, as `captionEdit` opens them: where *Add text* opens its
 * own (`openedOver`), over the line of the head they are for (`headAimed`, the pointer at `on` of the page), what the key gives in
 * them already. Null for a key that gives nothing to write, one held down and coming again, and one with a meaning of its own there
 * (`meantThere`); and for a dipole arrow, drawn by a molecule and no reaction's.
 */
export function begunOver(st: EditorState, e: Parameters<typeof wordsKey>[0] & { repeat?: boolean }, on: Pt | null): NonNullable<EditorState["captionEdit"]> | null {
  const begun = e.repeat ? null : wordsKey(e);
  const a = begun && st.selArrows.size === 1 && !anySelected({ ...st, selArrows: new Set() }) ? st.arrows.find((x) => st.selArrows.has(x.id)) : undefined;
  if (!begun || !a || !betweenStructures(a) || meantThere(st, e)) return null;
  return { id: null, at: justOver(drawnSo(st, a), headAimed(st, a.id, on)), begun };
}

/** Words pasted with the pointer on an arrow, at `at` of the page: over it, as words typed for it are, and their id; null on none, of a table, and of words with a line wider than a page has room for (./pastedLines). */
export function pastedOver(st: EditorState, words: WordsPut, at: Pt): number | null {
  const id = arrowUnder(st, at);
  const arrow = st.arrows.find((a) => a.id === id);
  return !arrow || words.grid || words.width || pastedLines(st, words.text, at) ? null : overArrow(st, arrow, words, headAimed(st, arrow.id, at));
}

/** Words put over the arrow `a`, over the line of its head `head`: their id. */
function overArrow(st: EditorState, a: Arrow, words: Pick<WordsPut, "text" | "marks">, head?: number | null): number {
  const at = placeBy(st, words, justOver(drawnSo(st, a), head), [a]);
  return st.addCaption(words.text, at.x, at.y, at.arrow, undefined, undefined, undefined, words.marks ? { marks: words.marks } : undefined);
}

/** Where words not on the page yet, let go at `at`, are put by a reaction arrow whose words they are then - of several heads, by the line of the one they are let go by -; `arrow` undefined, by none: where they were let go (lib/chem/captions `captionPlace`). */
export function placeBy(st: EditorState, words: Pick<Caption, "text" | "marks" | "width" | "align">, at: Pt, arrows: readonly Arrow[] = st.arrows): ReturnType<typeof captionPlace> {
  const opts = editorLayoutOptions(styleOf(st.docStyle));
  const set = labelSetOf(opts);
  const half = wordsSet({ ...words, x: 0, y: 0 }, opts, set);
  const others = st.captions.map((c) => {
    const { halfW, halfH } = wordsSet(c, opts, set);
    return { ...c, halfW, halfH };
  });
  return captionPlace(at, { w: half.halfW, h: half.halfH }, arrows, opts.fontPx, others, seenArrow(st, opts));
}

/** What Quick Add's field does with a text as words (../quickAddSmiles `WordsTyped`), for the Quick Add it is typed in (`asked`); undefined, where it is for an atom or a bond, takes a wire's step, or was opened with words of the page to be drawn. */
export function wordsTyped(store: Store, asked: NonNullable<EditorState["quickAdd"]>): WordsTyped | undefined {
  if (asked.wire || asked.given != null || (asked.aim && !("at" in asked.aim))) return undefined;
  const over = asked.arrow != null;
  return {
    read: (text, others) => {
      // (a reaction SMILES is a scheme of its own, over an arrow too)
      if (!text.trim() || readsAsReaction(text) || !(over || (!others.length && (plainlyWords(text) || ionOfGroup(text))))) return null;
      return { reading: { typed: text, as: "words", over }, first: !beforeWords(others) };
    },
    draw: (r) => void putDownWords(store, asked, r),
  };
}
