import { flushSync } from "react-dom";

/**
 * What is typed in a field and not yet kept, as the workspace is saved with
 * the keys still in it (Ctrl/Cmd+S): kept as leaving the field keeps it, so
 * that the file has what the screen shows. Only by the way the field has of
 * keeping it - and only a field that keeps on leaving: a SMILES half typed,
 * a question not yet sent, a page's number are let go or left as they are
 * on leaving, never put in the workspace, and stay in their fields.
 */

/** On a field that keeps what is typed as it is left (its `onBlur`). */
export const KEPT_ON_LEAVING = { "data-kept-on-leaving": "" } as const;

// (a style's name is one, in the 2D styles' card and the 3D's)
const KEPT = '[data-kept-on-leaving], input[aria-label="Style name"]';

/** Fields that keep their words themselves, and may be typed in on: each with how - false, not now (a word being composed). */
const keepers = new WeakMap<Element, () => boolean>();

/** `el` keeps its own words as the workspace is saved: by `keep`, false where it cannot now. */
export function keptBy(el: Element, keep: () => boolean): void {
  keepers.set(el, keep);
}

/** What is typed in `el`, the field with the keys, kept - and the keys left in it where it is still there. False: it cannot be now. */
export function keepTyped(el: Element | null): boolean {
  if (!el) return true;
  const keep = keepers.get(el);
  if (keep) return keep();
  if (!el.matches(KEPT)) return true;
  const field = el as HTMLInputElement;
  const { selectionStart: from, selectionEnd: to } = field;
  // (drawn as it is left - a number past its most as the most it may be - before it has the keys again: gone by then, a name's field)
  flushSync(() => field.blur());
  if (!field.isConnected) return true;
  field.focus({ preventScroll: true });
  // (the caret where it was: a field that selects all as it is given the keys would have the next letter write over it)
  if (from != null && to != null) field.setSelectionRange(Math.min(from, field.value.length), Math.min(to, field.value.length));
  return true;
}
