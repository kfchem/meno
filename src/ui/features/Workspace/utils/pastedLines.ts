/**
 * The lines a long text goes into as it is pasted on the page (docs/EDITOR-2D.md, *Copy, cut and paste*): a paragraph is one line as it
 * comes, wider than the window, and is given a width a page has instead - the text's own from then on, as one its edge is dragged to.
 */
import { captionLines, wordsFontPx } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { boxOfFrame, COLUMN_CHOICES, COLUMN_LEAST, isColumn, mmPt } from "../presenting/printFrames";
import { SLIDE_MARGIN } from "../presenting/slides";
import { pointOfStyle } from "../restyle";
import type { EditorState } from "../store/types";
import { captionBox, type Box } from "./extent";

type Pt = { x: number; y: number };

/** A box, a slide's margin in from each of its sides. */
const inside = (b: Box): Box => {
  const [mx, my] = [(b.x1 - b.x0) * SLIDE_MARGIN, (b.y1 - b.y0) * SLIDE_MARGIN];
  return { x0: b.x0 + mx, x1: b.x1 - mx, y0: b.y0 + my, y1: b.y1 - my };
};

/**
 * How wide a text pasted at `at` may be: as the slide or the print frame the point lies in - the narrowest of several -, a margin in from
 * its sides (`room`), a journal's column to its edges; in none, a journal's single column, or what is seen of the page (`seen`), a margin
 * in, where that is narrower - never narrower than a column can be.
 */
export function pastedRoom(st: Pick<EditorState, "slides" | "docStyle">, at: Pt, seen?: Box | null): { width: number; room?: Box } {
  const mm = mmPt * pointOfStyle(st.docStyle);
  const wide = (b: Box) => b.x1 - b.x0;
  const rooms = (st.slides ?? [])
    .map((f) => ({ box: boxOfFrame(f), column: isColumn(f.paper) }))
    .filter(({ box: b }) => at.x >= b.x0 && at.x <= b.x1 && at.y >= b.y0 && at.y <= b.y1)
    .map(({ box, column }) => (column ? box : inside(box)));
  const least = COLUMN_LEAST * mm;
  if (rooms.length) {
    const room = rooms.reduce((n, r) => (wide(r) < wide(n) ? r : n));
    return { width: Math.max(least, wide(room)), room };
  }
  const column = COLUMN_CHOICES[0].width * mm;
  return { width: seen ? Math.max(least, Math.min(column, wide(inside(seen)))) : column };
}

/**
 * The width a text pasted at `at` is given, and where its middle goes: none, where each line it was copied with fits in that room - it
 * stays as it is, where it was put. In a slide's or a print frame's room it lies between its sides, and no higher nor lower than the
 * room where it has that height, else from the room's top down.
 */
export function pastedLines(st: Pick<EditorState, "slides" | "docStyle">, text: string, at: Pt, seen?: Box | null): { width: number; at: Pt } | null {
  const opts = editorLayoutOptions(styleOf(st.docStyle));
  const [px, set] = [wordsFontPx({}, opts), labelSetOf(opts)];
  const { width, room } = pastedRoom(st, at, seen);
  if (captionLines(text, px, set, width, undefined, "left").length === captionLines(text, px, set).length) return null;
  if (!room) return { width, at };
  const b = captionBox({ text, x: 0, y: 0, width, align: "left" }, opts);
  // (its top in the room first: higher than the room, it goes on under it)
  const y = Math.min(room.y1 - b.y1, Math.max(room.y0 - b.y0, at.y));
  // (as wide as the room: its middle the room's)
  return { width, at: { x: (room.x0 + room.x1) / 2, y } };
}
