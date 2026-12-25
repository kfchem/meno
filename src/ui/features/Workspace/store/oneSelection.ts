import type { StateCreator } from "zustand";
import type { EditorState } from "./types";

/**
 * The page has one selection (the maintainer, 2026-12-02: docs/WORKSPACE.md,
 * *Selecting*): the atoms and bonds selected in a molecule in 3D
 * (`chosen3d`) are it, or everything else selected is - never both. Every
 * change of the store passes `oneSelection`: atoms or bonds selected in 3D,
 * started or grown, let go of everything else selected; anything else
 * selected lets go of them. A page of a PDF spread selected (`selPdfPage`,
 * docs/PDF.md, *Pages placed one by one*) is selected alone likewise: it
 * lets go of everything else, and anything else selected lets go of it.
 */

/** The state's fields that say what is selected, by their names: `sel` and each `sel...` that is no action; and a PDF's words and box. */
type Field = { [K in keyof EditorState]-?: K extends `sel${string}` ? (EditorState[K] extends (...given: never[]) => unknown ? never : K) : never }[keyof EditorState] | "pdfSel" | "pdfBox";

/**
 * Each kind selected besides the atoms and bonds selected in 3D, with nothing of it selected: every one, or the type check fails - a
 * kind that `EditorState` gets has to be named here (the anchor is no kind: it goes with `sel`; nor is what a click let go, `selLetGo`:
 * it is selected no more).
 */
const NONE = {
  sel: () => ({ atoms: new Set<number>(), bonds: new Set<number>() }),
  sel3d: () => new Set<number>(),
  selFlow: () => ({ sets: new Set<number>(), steps: new Set<number>(), wires: new Set<number>() }),
  pdfSel: () => null,
  pdfBox: () => null,
  selPictures: () => new Set<number>(),
  selTexts: () => new Set<number>(),
  selCaptions: () => new Set<number>(),
  selPdfs: () => new Set<number>(),
  selPdfPage: () => null,
  selSlides: () => new Set<number>(),
  selShapes: () => new Set<number>(),
  selArrows: () => new Set<number>(),
  selPluses: () => new Set<number>(),
  selInks: () => new Set<number>(),
  selCycles: () => new Set<number>(),
  selConversations: () => new Set<number>(),
  selPushes: () => new Set<number>(),
  selMarks: () => new Set<string>(),
} as const satisfies { [K in Exclude<Field, "selAnchor" | "selLetGo">]: () => EditorState[K] };
type Other = keyof typeof NONE;
/** A kind of selection, by the state's field that holds it. */
export type SelectionKind = Other | "chosen3d";
const OTHERS = Object.keys(NONE) as Other[];
type Held = Pick<EditorState, Other | "chosen3d">;

/** Whether anything of a kind is selected. */
function held(v: Held[Other]): boolean {
  if (v == null) return false;
  if (v instanceof Set) return v.size > 0;
  if ("atoms" in v && v.atoms instanceof Set) return v.atoms.size > 0 || (v as { bonds: Set<number> }).bonds.size > 0;
  if ("sets" in v && v.sets instanceof Set) return v.sets.size > 0 || (v as { steps: Set<number> }).steps.size > 0 || ((v as { wires?: Set<number> }).wires?.size ?? 0) > 0;
  return true;
}

/**
 * What a change from `prev` to `next` lets go of besides, for the page to keep one selection; null, nothing. Atoms or
 * bonds selected in 3D anew (started, grown or changed) let go of every other kind; another kind selected anew lets go of
 * them. A page of a PDF spread selected anew lets go of every other kind, and any other selected anew lets go of it.
 * (`next` read by key: a change names only what it changes.)
 */
export function oneSelectionOf(prev: Held, next: Partial<Held>): Partial<EditorState> | null {
  const page = pageAlone(prev, next);
  const chosen = chosenAlone(prev, page ? { ...next, ...page } : next);
  return page || chosen ? { ...page, ...chosen } : null;
}

/** A change's own value of `k`, or else what it was. */
const valueOf = <K extends keyof Held>(prev: Held, next: Partial<Held>, k: K): Held[K] => (k in next ? (next[k] as Held[K]) : prev[k]);

/**
 * What a change lets go of for a page of a PDF selected: the rest, the page selected anew; the page, anything else selected
 * anew. (The atoms and bonds selected in 3D, either way, are `chosenAlone`'s: the page is one of the kinds besides them.)
 */
function pageAlone(prev: Held, next: Partial<Held>): Partial<EditorState> | null {
  const at = <K extends keyof Held>(k: K): Held[K] => valueOf(prev, next, k);
  const page = at("selPdfPage");
  if (!page) return null;
  if (page !== prev.selPdfPage) {
    const out: Partial<EditorState> = {};
    for (const k of OTHERS) if (k !== "selPdfPage" && held(at(k))) Object.assign(out, { [k]: NONE[k]() }, k === "sel" ? { selAnchor: null } : {});
    return Object.keys(out).length ? out : null;
  }
  return OTHERS.some((k) => k !== "selPdfPage" && at(k) !== prev[k] && held(at(k))) ? { selPdfPage: null } : null;
}

/** What a change lets go of for the atoms and bonds selected in 3D (`chosen3d`), or for the rest. */
function chosenAlone(prev: Held, next: Partial<Held>): Partial<EditorState> | null {
  const at = <K extends keyof Held>(k: K): Held[K] => valueOf(prev, next, k);
  const chosen = at("chosen3d");
  if (!chosen) return null;
  if (chosen !== prev.chosen3d) {
    const out: Partial<EditorState> = {};
    for (const k of OTHERS) if (held(at(k))) Object.assign(out, { [k]: NONE[k]() }, k === "sel" ? { selAnchor: null } : {});
    return Object.keys(out).length ? out : null;
  }
  return OTHERS.some((k) => at(k) !== prev[k] && held(at(k))) ? { chosen3d: null } : null;
}

/** The store's maker, every change made to the store - by its actions, or set from outside (`setState`) - kept to one selection. */
export function oneSelection(make: StateCreator<EditorState>): StateCreator<EditorState> {
  return (set, get, api) => {
    const setOne = (partial: unknown, replace?: boolean) => {
      const prev = get();
      const next = (typeof partial === "function" ? partial(prev) : partial) as Partial<EditorState>;
      if (next === prev || next == null) return;
      const fix = oneSelectionOf(prev, next);
      (set as (p: unknown, r?: boolean) => void)(fix ? { ...next, ...fix } : next, replace);
    };
    api.setState = setOne as typeof set;
    return make(setOne as typeof set, get, api);
  };
}

/**
 * The page `st` with nothing on it selected, of any kind, and nothing under the pointer: what is taken of the page for somebody else
 * than the person at it - a conversation (conversation/oneThing), a print frame (presenting/printPage) - begins from it, so that what
 * the person has selected is no part of the answer. A page of its own: `st` and its selection stay as they are.
 */
export function withNothingSelected(st: EditorState): EditorState {
  const none = Object.fromEntries(OTHERS.map((k) => [k, NONE[k]()])) as Pick<EditorState, Other>;
  return { ...st, ...none, selAnchor: null, chosen3d: null, hovered: { atomId: null, bondId: null }, hovered3d: null };
}

/** The page's selection as it stands, every kind of it: to be put back as it was (`setState`). */
export type SelectionHeld = Pick<EditorState, Other | "chosen3d" | "selAnchor">;
export function selectionHeld(st: SelectionHeld): SelectionHeld {
  const out = { chosen3d: st.chosen3d, selAnchor: st.selAnchor } as SelectionHeld;
  for (const k of OTHERS) Object.assign(out, { [k]: st[k] });
  return out;
}
