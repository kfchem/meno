import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { CYCLE_RADIUS } from "../../../../lib/chem/cycle";
import { styleOf } from "../../../../lib/chem/style";
import type { QuickAddChoice } from "../QuickAdd";
import type { Drawn, EditorState } from "../store/types";
import { conversationRooms, outOfRooms } from "./conversationRooms";
import type { Box } from "./extent";
import { drawnFoot, offShapes, roomByItself, roomInFrame, standing } from "./freePlace";
import { centredAt, drawnInStyle } from "./copyPaste";

type Pt = { x: number; y: number };

/** A box `x` by `y` bonds each way about a point. */
const about = (x: number, y = x): Box => ({ x0: -x * NOMINAL_BOND_LENGTH, y0: -y * NOMINAL_BOND_LENGTH, x1: x * NOMINAL_BOND_LENGTH, y1: y * NOMINAL_BOND_LENGTH });

/**
 * The room each of Quick Add's icons takes that puts a thing down as it is
 * pressed, about the point it is put at - or why it needs none:
 * - `pointer`: nothing is put down by the press - the person draws it, or
 *   presses what it goes from, and it is where they do;
 * - `sheet`: a slide or a print's frame, as large as it is made (`sheetPlace`);
 * - `own`: a conversation's frame, which finds its own place, clear of the
 *   others' (store/slices/conversationsSlice `freeFrame`).
 * (A chain, a shape and an arrow led by a drag are drawn by the pointer from
 * where Quick Add was opened, and an orbital, a table and brackets come along
 * under it: none is a choice of these.)
 */
export const ICON_ROOMS: Readonly<Record<QuickAddChoice, Box | "pointer" | "sheet" | "own">> = {
  bond: about(1),
  text: about(3, 1),
  arrow: about(2.5, 0.5),
  plus: about(0.5),
  push: "pointer",
  link: "pointer",
  cycle: about(CYCLE_RADIUS + 0.5),
  slide: "sheet",
  print: "sheet",
  column: "sheet",
  pen: "pointer",
  conversation: "own",
  chair: about(3, 2),
  haworth: about(3, 2),
  newman: about(2.5),
};

/**
 * Where the thing one of Quick Add's icons puts down goes: where it was
 * opened, exactly - or, that being in a conversation's frame, in that
 * frame, moved the least that keeps the whole of it there and off its card
 * and what is there (./freePlace `roomInFrame`); just outside the frame,
 * where it has no room, and beside one it would only reach into.
 */
export function iconPlace(st: EditorState, icon: QuickAddChoice, at: Pt): Pt {
  const foot = ICON_ROOMS[icon];
  if (typeof foot === "string") return at;
  // (a cycle stands clear of another, but one it was asked for in)
  const there = () => standing(st, styleOf(st.docStyle), icon === "cycle" ? at : undefined);
  return roomInFrame(st, foot, at, [at], there) ?? outOfRooms(conversationRooms(st), foot, at);
}

/**
 * Where a slide, or a print's frame, goes, put down from Quick Add: as it is
 * made - or, its middle being in a conversation's frame, whole outside every
 * such frame. One that only reaches over a frame beside what it is made round
 * stays: it is not in it.
 */
export function sheetPlace<S extends { x: number; y: number; w: number; h: number }>(st: EditorState, s: S): S {
  if (conversationRooms(st, s).length === conversationRooms(st).length) return s;
  return { ...s, ...outOfRooms(conversationRooms(st), { x0: -s.w / 2, y0: -s.h / 2, x1: s.w / 2, y1: s.h / 2 }, s) };
}

/**
 * Where a paste goes that nobody pointed a place for - the pointer off the drawing, `middle` the view's: there, or just outside a
 * conversation's frame it would lie in. `what`: what is pasted, a drawing or its box about the point it is put at, once it is known.
 * A drawing goes over nothing that stands there, nor on a shape or in one: to the nearest free room (./freePlace `roomByItself`) - but
 * one pasted `again`, a step on from the last (./copyPaste `pastePlace`), stays that step from it, unless a shape is there (`offShapes`).
 */
export function unpointedPaste(st: EditorState, middle: Pt, what?: Drawn | Box, again = false): Pt {
  const style = styleOf(st.docStyle);
  const drawing = what && !("x0" in what) ? drawnFoot(drawnInStyle(centredAt(what, middle), st.docStyle), middle, style, true) : null;
  if (drawing && !again) return roomByItself(st, drawing, middle, style);
  const to = outOfRooms(conversationRooms(st), drawing ?? (what as Box | undefined) ?? about(1), middle);
  return drawing ? offShapes(st, drawing, middle, style, to) : to;
}
