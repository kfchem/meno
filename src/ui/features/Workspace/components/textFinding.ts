/**
 * Searching the text shown in the column (docs/WORKSPACE.md, *Texts*): as
 * the PDFs' search, in the same field with the same keys. What is asked and
 * which place is gone to are kept in the store; the places themselves are
 * found again from the text as it is then (lib/text/find), by the field to
 * count them and by the canvas to mark them.
 */
import { findInText, firstFrom } from "../../../../lib/text/find";
import { selFrom, selTo } from "../../../../lib/text/editing";
import { follow, TAU } from "../../../theme/motion";
import { columnText, markdownReaderOf, showsSource } from "../../TextEditor/columnText";
import { LINE_PX, xAt } from "../../TextEditor/linePictures";
import { PAD_PX } from "../../TextEditor/editor";
import type { EditorStore } from "../store";
import type { WorkspaceText } from "../store/types";

/** How tall the field is, over the text's top: the room made above the text's first line while it is open, in px. */
export const FIND_PX = 40;
/** The longest the words selected may be, to be looked for as the field opens. */
const MOST_ASKED = 200;
/** How far down the view a place gone to is put, as a share of it. */
const PLACED_AT = 0.3;

/** The text shown, as it is read: its words - formatted or as written - and its view. */
export function shownWords(store: EditorStore, text: Pick<WorkspaceText, "id" | "text" | "markdown">) {
  const entry = columnText(store, text.id, text.text);
  if (text.markdown && !showsSource(store, text.id)) {
    const reader = markdownReaderOf(entry, text.text);
    reader.setText(text.text);
    return { kind: "read" as const, entry, reader, words: reader.layout.plain };
  }
  const ed = entry.ed;
  ed.setText(text.text);
  return { kind: "write" as const, entry, ed, words: ed.text };
}

const shownOf = (store: EditorStore) => {
  const s = store.getState();
  return s.texts.find((t) => t.id === s.textShown);
};

/** The places found in the text shown, and which is gone to. */
export function textFound(store: EditorStore): { found: [number, number][]; now: number } {
  const find = store.getState().textFind;
  const text = shownOf(store);
  if (!find || !text) return { found: [], now: 0 };
  const found = findInText(shownWords(store, text).words, find.q);
  return { found, now: Math.max(0, Math.min(find.now, found.length - 1)) };
}

/** Cmd/Ctrl+F: the field opened over the text shown, with the words selected in it, if any - or given the keys, where it is open. */
export function openTextFind(store: EditorStore): void {
  const text = shownOf(store);
  if (!text) return;
  const at = shownWords(store, text);
  const selected = at.kind === "read" ? at.reader.selected : at.words.slice(selFrom(at.ed.sel), selTo(at.ed.sel));
  const asked = selected.slice(0, MOST_ASKED);
  const now = store.getState().textFind;
  headroom(store, FIND_PX);
  // (read at its top: moved down from under the field)
  const view = at.kind === "read" ? at.reader : at.ed;
  if (!now && view.scrollTop === 0) ease(view, -FIND_PX);
  if (!now || (asked && asked !== now.q)) typeTextFind(store, asked);
  // (the field, there already, given the keys)
  window.setTimeout(() => document.querySelector<HTMLInputElement>("[data-text-find]")?.focus(), 0);
}

/** What is looked for changed: the first place at or after what is at the view's top gone to. */
export function typeTextFind(store: EditorStore, q: string): void {
  const text = shownOf(store);
  if (!text) return;
  const at = shownWords(store, text);
  // (what is seen under the field - at the text's top, from its first line)
  const scrolled = at.kind === "read" ? at.reader.scrollTop : at.ed.scrollTop;
  const under = scrolled <= 0 ? -scrolled : FIND_PX;
  const top = at.kind === "read" ? at.reader.at(0, under) : at.ed.at(-Infinity, under);
  const found = findInText(at.words, q);
  const first = firstFrom(found, top);
  const now = first < found.length ? first : 0;
  store.getState().setTextFind({ id: text.id, q, now });
  if (found.length) goTo(store, found[now][0]);
}

/** The place after the one gone to - or before it - gone to, round from the last to the first. */
export function stepTextFind(store: EditorStore, by: 1 | -1): void {
  const find = store.getState().textFind;
  const { found, now } = textFound(store);
  if (!find || !found.length) return;
  const next = (now + by + found.length) % found.length;
  store.getState().setTextFind({ ...find, now: next });
  goTo(store, found[next][0]);
}

/** The search closed: the text eased back where it was scrolled into the field's room. */
export function closeTextFind(store: EditorStore): void {
  store.getState().setTextFind(null);
  headroom(store, 0);
}

/** Room made above the text shown, or given up: a view scrolled into it eased out again. */
export function headroom(store: EditorStore, px: number): void {
  const text = shownOf(store);
  if (!text) return;
  const entry = columnText(store, text.id, text.text);
  entry.ed.headroom = px;
  if (entry.reader) entry.reader.headroom = px;
  if (px) return;
  const view = text.markdown && !showsSource(store, text.id) ? entry.reader : entry.ed;
  if (view && view.scrollTop < 0) ease(view, 0);
}

/** A place in the words shown brought into view, under the field: left where it is, where it is seen; else eased to, a little down the view. */
function goTo(store: EditorStore, at: number): void {
  const text = shownOf(store);
  if (!text) return;
  const view = shownWords(store, text);
  let y: number;
  if (view.kind === "read") {
    const r = view.reader;
    const holds = (p: { at: number; text: string }) => p.at >= 0 && p.at <= at && at < p.at + p.text.length;
    const row = r.layout.rows.find((row) => row.pieces.some(holds));
    if (!row) return;
    // (its own line in the row: a table's row holds several)
    y = row.y + row.pieces.find(holds)!.y - LINE_PX * 0.75;
  } else {
    const ed = view.ed;
    const line = ed.lines.at(at);
    y = line * LINE_PX;
    // (across too, a long line's)
    const x = PAD_PX + xAt(ed.lines.line(line), at - ed.lines.start(line));
    const room = ed.viewW - ed.gutter;
    if (x - PAD_PX < ed.scrollLeft || x + PAD_PX * 2 > ed.scrollLeft + room) ed.scrollTo(ed.scrollTop, Math.max(0, x - room / 2));
  }
  const scroller = view.kind === "read" ? view.reader : view.ed;
  const seen = y >= scroller.scrollTop + FIND_PX && y + LINE_PX <= scroller.scrollTop + scroller.viewH;
  if (!seen) ease(scroller, y - Math.max(FIND_PX, scroller.viewH * PLACED_AT));
}

type Scroller = { scrollTop: number; scrollTo(top: number): void };
const easing = new WeakMap<Scroller, number>();

/** A view scrolled to `to`, eased - at once where there are no frames to ease by. A scroll of the person's own takes it over. */
function ease(view: Scroller, to: number): void {
  if (typeof requestAnimationFrame === "undefined") return view.scrollTo(to);
  cancelAnimationFrame(easing.get(view) ?? 0);
  let now = view.scrollTop;
  let last = performance.now();
  const step = (t: number) => {
    // (moved by another hand meanwhile: left to it)
    if (view.scrollTop !== now) return;
    const next = follow(now, to, Math.min(Math.max(0, t - last) / 1000, 1 / 20), TAU.quick);
    last = t;
    const want = Math.abs(next - to) < 0.5 ? to : next;
    view.scrollTo(want);
    // (held short of it by the text's end: there)
    const held = want !== now && view.scrollTop === now;
    now = view.scrollTop;
    if (!held && now !== to) easing.set(view, requestAnimationFrame(step));
  };
  easing.set(view, requestAnimationFrame(step));
}
