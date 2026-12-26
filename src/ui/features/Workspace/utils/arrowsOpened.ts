/**
 * A page or a copy saved while an arrow was drawn out for the words over it (lib/fileForms/arrowsDrawnOut): each such arrow made as
 * long as it was drawn, so that the page opens as it was left, its words on the lines they were typed in (docs/FILE-IO.md, *Files saved
 * by earlier builds*).
 */
import { arrowsWithWords } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf, type StyleChoice } from "../../../../lib/chem/style";
import { pointFor } from "../../../../lib/pdf/layout";
import { editorLayoutOptions } from "../layoutOptions";
import type { Drawn } from "../store/types";

/** `drawn` with its arrows as long as their words drew them, set in `style` - or, a copy's, in labels of `labelPt` beside bonds of `bondPt`; the same where none was drawn out. */
export function arrowsAsDrawn(drawn: Drawn, by: { style?: StyleChoice; bondPt?: number; labelPt?: number }): Drawn {
  const { arrows, captions } = drawn;
  if (!arrows?.length || !captions?.length) return drawn;
  const opts = editorLayoutOptions(styleOf(by.style ?? DEFAULT_STYLE_CHOICE));
  const pointPx = by.bondPt ? pointFor(by.bondPt) : opts.pointPx;
  const fontPx = by.labelPt && pointPx ? by.labelPt * pointPx : opts.fontPx;
  const out = arrowsWithWords(arrows, captions, fontPx, labelSetOf(opts), pointPx);
  return out.some((a, i) => a.length !== arrows[i].length || a.branches !== arrows[i].branches) ? { ...drawn, arrows: out } : drawn;
}
