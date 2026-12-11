/**
 * What Fit to content takes in past what the page's things are drawn as
 * (components/FitToContent2D): a workflow's wires, where one bends out past
 * the sets and cards it joins - a step's result going back to one to its
 * left loops out on both sides - and the chips drawn over the page in HTML,
 * a molecule's frames chip wider than the set it is in. A chip grows and
 * shrinks with the page (utils/pageScale, `--page`), so the page holds it at
 * one size, whatever the zoom: measured once on the screen, its place on the
 * page stands for the fit that follows. A molecule's notes, and the gap
 * they stand above it by, grow and shrink with the page alike: measured on
 * the screen, they take the same of the page at any zoom (`notesOnPage`).
 */
import type { Wire, WorkflowSet, WorkflowStep } from "../store/types";
import { PAGE_PX } from "./pageScale";
import { inputsOf } from "../workflow/kinds";
import { givesAt, stepTakes, wireCurve } from "../workflow/look";
import { CHIP } from "../pageGl/chips";
import { FRAMES_CHIP_GAP, NOTES_MARK_GAP_PX, NOTES_MARK_PX } from "./molecule3d";

/** A box on the page, in world units: y up. */
export type PageBox = { x0: number; y0: number; x1: number; y1: number };

/** The box `a` and `b` take up together; either, where the other is none. */
export function joined(a: PageBox | null, b: PageBox | null): PageBox | null {
  if (!a) return b;
  if (!b) return a;
  return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
}

/** How many points along a wire are taken: its curve is smooth, and its furthest point lies between two of them by a hair at most. */
const ALONG = 32;

/** The box `wires` take up, each from its set's right side to its step's input, along the curve it is drawn as (workflow/look `wireCurve`); none, where none joins two parts it names. */
export function wiresExtent(sets: readonly Pick<WorkflowSet, "id" | "x0" | "x1" | "y0" | "y1">[], steps: readonly Pick<WorkflowStep, "id" | "x" | "y" | "kind">[], wires: readonly Wire[]): PageBox | null {
  let box: PageBox | null = null;
  for (const w of wires) {
    const b = sets.find((x) => x.id === w.from.set);
    const s = steps.find((x) => x.id === w.to.step);
    if (!b || !s) continue;
    const k = Math.max(0, inputsOf(s.kind).findIndex((p) => p.id === w.to.port));
    for (const p of wireCurve(givesAt(b, w.from.exit), stepTakes(s, k), ALONG)) box = joined(box, { x0: p.x, y0: p.y, x1: p.x, y1: p.y });
  }
  return box;
}

/** A box on the screen, in CSS pixels from the window's top left (as `getBoundingClientRect` gives one). */
export type ScreenBox = { left: number; top: number; right: number; bottom: number };

/**
 * The box `boxes` on the screen take up on the page, the view as it stands:
 * the camera's middle (`x`, `y`, world units) at the middle of `canvas`, at
 * `zoom` screen pixels to a world unit. Empty ones - not shown - left out;
 * none, where none is left.
 */
export function screenToPage(boxes: readonly ScreenBox[], view: { x: number; y: number; zoom: number }, canvas: { left: number; top: number; width: number; height: number }): PageBox | null {
  const mx = canvas.left + canvas.width / 2;
  const my = canvas.top + canvas.height / 2;
  let box: PageBox | null = null;
  for (const r of boxes) {
    if (!(r.right > r.left && r.bottom > r.top)) continue;
    box = joined(box, {
      x0: view.x + (r.left - mx) / view.zoom,
      x1: view.x + (r.right - mx) / view.zoom,
      // (the screen's y down, the page's up)
      y0: view.y - (r.bottom - my) / view.zoom,
      y1: view.y - (r.top - my) / view.zoom,
    });
  }
  return box;
}

/** A molecule's notes as they stand on the screen now: their box, and the gap between its foot and the point they stand over (screen pixels, at the view's zoom). */
export type NotesSeen = { box: ScreenBox; gap: number };

/**
 * The box a molecule's notes, `notes` as they stand on the screen in the
 * view as it is (`screenToPage`), would take up on the page at `zoom`: each
 * over the same point of the page, it and its gap as large on the page at
 * every zoom.
 */
export function notesOnPage(notes: readonly NotesSeen[], view: { x: number; y: number; zoom: number }, canvas: { left: number; top: number; width: number; height: number }, zoom: number): PageBox | null {
  const mx = canvas.left + canvas.width / 2;
  const my = canvas.top + canvas.height / 2;
  const grown = zoom / view.zoom;
  let box: PageBox | null = null;
  for (const { box: r, gap } of notes) {
    if (!(r.right > r.left && r.bottom > r.top)) continue;
    // (the point they stand over: under their foot's middle, the gap down)
    const ax = view.x + ((r.left + r.right) / 2 - mx) / view.zoom;
    const ay = view.y - (r.bottom + gap - my) / view.zoom;
    const half = ((r.right - r.left) * grown) / 2 / zoom;
    box = joined(box, { x0: ax - half, x1: ax + half, y0: ay + (gap * grown) / zoom, y1: ay + ((gap + r.bottom - r.top) * grown) / zoom });
  }
  return box;
}

/**
 * What stands on the page with a molecule made in 3D, past its atoms, in
 * world units: under it, its frames chip shut - hung `FRAMES_CHIP_GAP` page
 * px below its lowest point, as tall as its one line of words with its room
 * and line (pageGl/liveChip `chipHeights`) - and, where it says anything
 * (`notes` notes), the mark of its notes beside its top right corner
 * (components/NotesMark3D: `NOTES_MARK_GAP_PX` out, `NOTES_MARK_PX` wide,
 * its top level with the molecule's, so within its height). Both in page
 * px, scaled with the page as all of it is. Where it is put down, it is
 * seen whole only with these (chem/make3d `placeRow`).
 */
export function madeRoom(notes: number): { below: number; right: number } {
  const below = (FRAMES_CHIP_GAP + 2 * CHIP.border + 2 * CHIP.pad + CHIP.line) * PAGE_PX;
  const right = notes > 0 ? (NOTES_MARK_GAP_PX + NOTES_MARK_PX) * PAGE_PX : 0;
  return { below, right };
}

/** How far clear of a notice laid over the top of the canvas a fit keeps what it shows (screen pixels). */
export const NOTICE_GAP_PX = 12;

/**
 * The room a fit has on the screen: `w` by `h` with `pad` kept all round, and
 * more at the top where a notice stands over the canvas down to `noticeBottom`
 * (as `getBoundingClientRect` gives it, from the window's top) - the canvas's
 * top at `canvasTop`. `across` and `down` are what the drawing may take; `lift`
 * is how far, in screen pixels, the middle of that room lies below the canvas's
 * middle. With no notice (`null`, or none reaching past the padding) it is the
 * padded canvas and `lift` is none.
 */
export function fitSpace(w: number, h: number, pad: number, noticeBottom: number | null, canvasTop: number): { across: number; down: number; lift: number } {
  const room = noticeBottom == null ? 0 : noticeBottom - canvasTop + NOTICE_GAP_PX;
  const top = Math.min(Math.max(pad, room), Math.max(pad, h * 0.45));
  return { across: w - 2 * pad, down: h - pad - top, lift: (top - pad) / 2 };
}
