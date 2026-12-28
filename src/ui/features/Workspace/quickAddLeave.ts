/** What closes Quick Add (./QuickAdd), plain, to be tested without a page. */
import { questionAsked } from "../../layouts/asking";
import { heardAt } from "../../page";
import { swallowPress } from "./utils/press";

/**
 * What Quick Add hears from outside it: a press elsewhere only closes it
 * (utils/press `swallowPress`); a turn of the wheel closes it and zooms;
 * Escape closes it. Not while a question is asked over the window
 * (layouts/asking): the press, the wheel and the keys are the question's,
 * and Quick Add stays open, with what was typed in it, for the answer - a
 * "List the plugins online?" or a "Download RDKit?" asked from its own
 * SMILES field was answered with the second click, the first only closing
 * it and the SMILES typed lost. `close` is told which: Escape lets a
 * look-up Quick Add waits for go; a press elsewhere or the wheel only
 * closes it, the look-up going on (./quickAddSmiles `sendLookUp`).
 * `onPage`: whether a press is on Meno's page at all - on a site's own
 * thing beside it, it closes Quick Add and is that thing's all the same.
 */
export function quickAddLeaves(inside: (target: EventTarget | null) => boolean, close: (by: "escape" | "elsewhere") => void, asked: () => boolean = questionAsked, onPage: (e: Event) => boolean = () => true) {
  return {
    outside: (e: Event) => {
      if (inside(heardAt(e)) || asked()) return;
      if (e.type === "pointerdown" && onPage(e)) swallowPress(e);
      close("elsewhere");
    },
    key: (e: KeyboardEvent) => {
      if (e.key !== "Escape" || asked()) return;
      e.preventDefault();
      e.stopPropagation();
      close("escape");
    },
  };
}

/**
 * A key typed while Quick Add is open with none of its icons chosen (no row or field open), and nothing typed into elsewhere:
 * what it does - its letter put in the SMILES field, the field opening (`seed`); or, from an input method, only the field opened
 * and given the focus, so that what it composes is composed there (`focus`); or nothing (null): a key with Ctrl, Cmd or Alt, a key
 * that writes no letter (Escape, Enter, an arrow), one held down and coming again, or one typed into a field.
 */
export function typedIntoQuickAdd(
  e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "repeat" | "isComposing" | "keyCode" | "target">,
  panelOpen: boolean,
): { seed: string } | { focus: true } | null {
  if (panelOpen || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return null;
  const t = e.target as HTMLElement | null;
  if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return null;
  if (e.isComposing || e.key === "Process" || e.keyCode === 229) return { focus: true };
  return e.key.length === 1 && e.key.trim() ? { seed: e.key } : null;
}

const openings = new WeakMap<object, number>();
let opened = 0;

/**
 * Which opening of Quick Add `asked` is (the store's `quickAdd`, a new one at each asking): what Quick Add on the page
 * goes by. One asked for again where the last still fades is then a new one, its field empty and the keys its own -
 * not the last one brought back with what was typed in it, as going by the place alone did.
 */
export function openingOf(asked: object): number {
  const known = openings.get(asked);
  if (known !== undefined) return known;
  openings.set(asked, ++opened);
  return opened;
}
