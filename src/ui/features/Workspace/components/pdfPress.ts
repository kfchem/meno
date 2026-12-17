import { IS_MAC } from "../../../../lib/doc/shortcuts";

type Keys = { metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean };

/**
 * The select key on a PDF at full size (docs/PDF.md, *Text*): held as a
 * press begins on one of its pages, a drag selects its words, or draws a
 * box, where a plain drag moves the view. ⌘ on a Mac, Alt elsewhere - the
 * key that holds the guides off once a move is under way (utils/guiding
 * `holdsGuidesOff`), so the two match by Meno's own table. Never with the
 * copy key (Option on a Mac, Ctrl elsewhere: `copiesOnDrag`): that press is
 * the copy's, as on any thing.
 */
export function selectsOnPdf(k: Keys, mac = IS_MAC): boolean {
  return mac ? !!k.metaKey && !k.altKey && !k.ctrlKey : !!k.altKey && !k.ctrlKey;
}

/**
 * What a press with the select key does, let go where it began: on a Mac,
 * ⌘ and a click puts the PDF in the selection or takes it out, as on any
 * thing (`addsToSelection`); elsewhere, Alt and a click is a click.
 */
export function keyedClick(mac = IS_MAC): "toggle" | "click" {
  return mac ? "toggle" : "click";
}
