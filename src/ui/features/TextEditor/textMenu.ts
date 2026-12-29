/**
 * Meno's own right-click menu on words typed or read in place - the
 * column's text, words being written on the page, an atom's label being
 * written, a Markdown text read in the column - where the system's is kept
 * shut (lib/doc/shortcuts `keepSystemMenuShut`: its one item there was the
 * webview's Reload). Cut, Copy, Paste and Select All, as the keys do them;
 * one that does not apply now is shown, but cannot be pressed (the
 * maintainer, 2026-10-13). On a text in the column, 3D structures besides,
 * where what is selected - or, nothing selected, the whole text - holds
 * coordinates (lib/io/coordinates). On words being written on the page,
 * Bold, Italic, Superscript and Subscript besides, as their keys set what is
 * selected - or, nothing selected, all the letters, as the menu of words
 * not being written does (`letters`) - and their Typeface: what is
 * selected - or, nothing selected, all of them - set in another
 * (`TextTypeface`). On a link in a Markdown text read, the link's row
 * first - the one way to follow it (./markdownLinks). The menu itself is
 * TextMenuHost.tsx.
 */
import type { MenuAnchor } from "../Workspace/useMenuAt";
import type { NumberRow } from "../Workspace/utils/mentions";
import { perPage } from "../../page";
import { IS_MAC } from "../../../lib/doc/shortcuts";
import { readClipboard, writeClipboard } from "../../../lib/clipboard";
import { plainLines } from "../../../lib/text/editing";
import { readCoordinates, type CoordinateStructure } from "../../../lib/io/coordinates";
import { quotedTables } from "../../../lib/io/kinds";
import { outputKindIn } from "../../../lib/calc/probe";
import type { FieldHost, TypingField } from "./typingField";
import type { ChoiceSet } from "../Workspace/MenuChoice";

/** What the menu works on: words that can be changed - a field's - or only read. */
export type TextMenuTarget = {
  /** What is selected, as text: none, where nothing is. */
  selected(): string;
  /** Whether there are any words at all. */
  hasText(): boolean;
  selectAll(): void;
  /** What is selected replaced by `text` - taken away, with none: for words that can be changed, and none for words only read. */
  replace?: (text: string, pasted: boolean) => void;
  /** Told after any of them: the caret and what is selected shown again, the keys the words' again. */
  after?: () => void;
  /** A text's in the column: the whole of it, and its name - what coordinates in it are read from where nothing is selected. */
  text?: { whole: () => string; name: string };
  /**
   * Words on the page being written: how their letters are set - the letters
   * selected, or, none selected, all of them (Workspace utils/wordsEditor
   * `menuToggle`) - and whether all of those are so already.
   */
  letters?: { has: (side: LetterSide) => boolean; toggle: (side: LetterSide) => void };
  /** Words being written on the page: the typeface of what is selected - or of all of them - to be set otherwise. */
  typeface?: TextTypeface;
  /** Words being written on the page: what the letters selected - or all of them - are offered as a compound's number (Workspace utils/mentions `numberRow`). */
  number?: NumberRow | null;
  /**
   * A Markdown text read, right-clicked on a link in it: the link's row, first - *Open link*, its address the tip, or *Go to
   * "Results"* - the one way to follow it, as a PDF's is (./markdownLinks).
   */
  link?: { name: string; tip?: string; run: () => void };
};

/** A side of how letters are set: bold, in italics, raised or lowered. */
export type LetterSide = "bold" | "italic" | "sup" | "sub";

/**
 * The typeface letters being written are set in, as the menu shows and
 * changes it: what is selected, or, nothing selected, all of them - and,
 * there being none yet, what is typed first.
 */
export type TextTypeface = {
  /** The one they are set in now; null where they are set in more than one. */
  now(): string | null;
  /** The ones offered first, in order: the drawing's own, then those that come with Meno or that most computers have. */
  suggested: readonly string[];
  /** Them set in `family`, once its letters are read: one step to undo. */
  set(family: string): void;
};

/**
 * The typefaces a menu offers, in two groups, each once: `suggested` as
 * they are, then those on this computer (`system`) that are not among them,
 * as the system lists them. A group with none in it is left out.
 */
export function typefaceGroups(suggested: readonly string[], system: readonly string[]): { title: string; families: string[] }[] {
  const seen = new Set<string>();
  const once = (list: readonly string[]) =>
    list.filter((f) => {
      const k = f.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  return [
    { title: "Suggested", families: once(suggested) },
    { title: "On this computer", families: once(system) },
  ].filter((g) => g.families.length > 0);
}

/**
 * Typeface as one row of choices (Workspace MenuChoice: a choice of one of several eases open in place): the one the letters are
 * set in now - "Mixed", in more than one - and those offered first, each shown in itself; one picked, them set in it
 * (`onPick`). Those on this computer besides are the open row's list after them (`typefaceGroups`).
 */
export function typefaceChoice(now: string | null, suggested: readonly string[], onPick: (family: string) => void): ChoiceSet {
  const offered = typefaceGroups(suggested, []).flatMap((g) => g.families);
  return { name: "Typeface", now: now ?? "Mixed", options: offered.map((family) => ({ name: family, on: family === now, pick: () => onPick(family), face: family })) };
}

export type TextMenuKind = "cut" | "copy" | "paste" | "selectAll";
export type TextMenuItem = { kind: TextMenuKind; name: string; keys: string; enabled: boolean };
export type LetterMenuItem = { side: LetterSide; name: string; keys: string; checked: boolean };

const KINDS: readonly TextMenuKind[] = ["cut", "copy", "paste", "selectAll"];
const NAME: Record<TextMenuKind, string> = { cut: "Cut", copy: "Copy", paste: "Paste", selectAll: "Select All" };
const KEY: Record<TextMenuKind, string> = { cut: "X", copy: "C", paste: "V", selectAll: "A" };
const SIDES: readonly LetterSide[] = ["bold", "italic", "sup", "sub"];
const SIDE_NAME: Record<LetterSide, string> = { bold: "Bold", italic: "Italic", sup: "Superscript", sub: "Subscript" };
// (named by what the keys give, + and =, as the words' own menu names them: CaptionTyping2D takes them wherever a keyboard has them)
const SIDE_KEY: Record<LetterSide, string> = { bold: "B", italic: "I", sup: "+", sub: "=" };

/**
 * The menu's items, with their keys, each enabled where it applies: Cut and
 * Copy with words selected; Cut and Paste only where the words can be
 * changed, Paste with text on the clipboard; Select All with any words.
 */
export function textMenuItems(t: TextMenuTarget, clipboardText: boolean, mac = IS_MAC): TextMenuItem[] {
  const some = t.selected().length > 0;
  const enabled: Record<TextMenuKind, boolean> = {
    cut: some && !!t.replace,
    copy: some,
    paste: clipboardText && !!t.replace,
    selectAll: t.hasText(),
  };
  return KINDS.map((kind) => ({ kind, name: NAME[kind], keys: mac ? `⌘${KEY[kind]}` : `Ctrl+${KEY[kind]}`, enabled: enabled[kind] }));
}

/** How the letters are set, for words that say so (`letters`): Bold, Italic, Superscript and Subscript, with their keys, each ticked where all its letters are so. None for other words. */
export function letterMenuItems(t: TextMenuTarget, mac = IS_MAC): LetterMenuItem[] {
  const letters = t.letters;
  if (!letters) return [];
  return SIDES.map((side) => ({ side, name: SIDE_NAME[side], keys: mac ? `⌘${SIDE_KEY[side]}` : `Ctrl+${SIDE_KEY[side]}`, checked: letters.has(side) }));
}

/** What a letters' item does: as its key does to what is selected - or, nothing selected, to all the letters. */
export function runLetterMenu(side: LetterSide, t: TextMenuTarget): void {
  t.letters?.toggle(side);
  t.after?.();
}

/** What an item does, through the clipboard, as its key does it. */
export async function runTextMenu(kind: TextMenuKind, t: TextMenuTarget): Promise<void> {
  if (kind === "copy" || kind === "cut") {
    const words = t.selected();
    if (!words) return;
    await writeClipboard([{ flavor: "text", text: words }]);
    if (kind === "cut") t.replace?.("", false);
  } else if (kind === "paste") {
    const got = await readClipboard(["text"]);
    if (!got?.text || !t.replace) return;
    t.replace(plainLines(got.text), true);
  } else t.selectAll();
  t.after?.();
}

/** Whether the clipboard holds text to paste. */
export async function clipboardHasText(): Promise<boolean> {
  return !!(await readClipboard(["text"]).catch(() => null))?.text;
}

/** The words a field types into - the column's text, words on the page, a label being written: all four items theirs. */
export function fieldTarget(ed: FieldHost, field: () => TypingField | null): TextMenuTarget {
  return {
    selected: () => ed.selectedText(),
    hasText: () => ed.text.length > 0,
    selectAll: () => ed.command({ kind: "selectAll" }, IS_MAC),
    ...(ed.asRead ? {} : { replace: (text: string, pasted: boolean) => ed.replaceSelection(text, pasted) }),
    after: () => {
      const f = field();
      f?.focus();
      f?.sync();
      ed.onChange();
    },
  };
}

/** Words on the page being written: a field's four items, and how their letters are set besides - those selected, or, none, all of them. */
export function wordsTarget(ed: FieldHost & { menuHas(side: LetterSide): boolean; menuToggle(side: LetterSide): void }, field: () => TypingField | null): TextMenuTarget {
  return { ...fieldTarget(ed, field), letters: { has: (side) => ed.menuHas(side), toggle: (side) => ed.menuToggle(side) } };
}

/** The structures the coordinates in a column's text hold - what is selected, or the whole of it - none where there are none or no text's, or where it is a calculation's output (`outputIn`), read by its reader instead. */
export function structuresIn(t: TextMenuTarget): CoordinateStructure[] {
  if (!t.text) return [];
  const text = t.selected() || t.text.whole();
  return outputKindIn(text) ? [] : readCoordinates(text, quotedTables());
}

/** A calculation's output in a column's text - what is selected, or the whole of it - told by its program's banner (lib/calc/probe `outputKindIn`): read as one opened is. None where it is none, or no text's. */
export function outputIn(t: TextMenuTarget): string | null {
  if (!t.text) return null;
  const text = t.selected() || t.text.whole();
  return outputKindIn(text) ? text : null;
}

/** Where the menu stands in a window: at the point it was asked for, or as near as all of it, `size` as it is whole, has room. */
export function menuInWindow(at: { x: number; y: number }, size: { width: number; height: number }, room: { width: number; height: number }): { left: number; top: number } {
  return { left: Math.max(4, Math.min(at.x, room.width - size.width - 8)), top: Math.max(4, Math.min(at.y, room.height - size.height - 8)) };
}

/** The menu, open where it was asked for, on what - words on the page (`onPage`), or a column's; or none. And what 3D Structures does with what it found, where the workspace takes them (`structures`). */
export const useTextMenu = perPage<{
  at: { x: number; y: number; target: TextMenuTarget; onPage?: boolean } | null;
  open: (x: number, y: number, target: TextMenuTarget, onPage?: boolean) => void;
  /** The page a menu on its words stands on, as its other menus do (useMenuAt), and its canvas. */
  page: { anchor: MenuAnchor; canvas: () => HTMLElement | null } | null;
  takePage: (page: { anchor: MenuAnchor; canvas: () => HTMLElement | null } | null) => void;
  close: () => void;
  structures: ((found: CoordinateStructure[], name: string) => void) | null;
  takeStructures: (take: ((found: CoordinateStructure[], name: string) => void) | null) => void;
  /** What 3D Structures does with a calculation's output in the text (`outputIn`), where the workspace takes it. */
  output: ((text: string, name: string) => void) | null;
  takeOutput: (take: ((text: string, name: string) => void) | null) => void;
}>((set) => ({
  at: null,
  open: (x, y, target, onPage) => set({ at: { x, y, target, ...(onPage ? { onPage } : {}) } }),
  page: null,
  takePage: (page) => set({ page }),
  close: () => set({ at: null }),
  structures: null,
  takeStructures: (take) => set({ structures: take }),
  output: null,
  takeOutput: (take) => set({ output: take }),
}));
