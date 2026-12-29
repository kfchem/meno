/**
 * The view as the room the page is seen in changes: the canvas less the
 * column over its right side, as the column opens, shuts or is dragged, and
 * as a panel beside the canvas slides open or shut (docs/PDF.md, *One
 * canvas*). What was in the middle of the room stays in its middle - and
 * what was seen whole stays whole: moved along, and only if that is not
 * enough made smaller, by as little as holds it. It is worked out each time
 * from where the view stood before the room changed, never from the step
 * before, so the page goes in step with what covers it - no ease of its own
 * after it - and is back where it was once the room is as it was. Pure.
 */

/** A box on the page. */
type Box = { x0: number; x1: number; y0: number; y1: number };
/** A view: its middle on the page, the middle of the canvas, and its zoom (screen pixels to a page unit). */
type View = { x: number; y: number; zoom: number };
/** The room the page is seen in: the canvas's size, and how much of its right side the column covers (CSS pixels). */
export type Room = { w: number; h: number; cover: number };

/**
 * The view as it was last moved for the room: `from`, where it stood in the
 * room `at` before that; `keep`, what was seen whole there and is kept so
 * (none: nothing is); and `ours`, where it was sent. `under`, what was held
 * before a going of the room that leaves too little of it to keep that
 * whole - the column filling the workspace: held again once the room is as
 * it was then. `least`: how much smaller it may be made for that (`LEAST`,
 * where not said).
 */
export type RoomHeld = { from: View; at: Room; keep: Box | null; ours: View; under?: RoomHeld; least?: number };

/** The room left round what is kept whole, in CSS pixels, as a menu's is (menuAt) - less where it stood nearer the edge. */
const KEPT_PX = 16;

/**
 * How much smaller the page is made, at the most, to keep things whole: to
 * half. A default chosen here: past it - a PDF's column, over three quarters
 * of the canvas - what is drawn would be too small to work on.
 */
const LEAST = 0.5;

/** The same of what a canvas was made with, the view not moved since, where the column stands over it from the first: to a tenth. It is seen whole, however little is left of the canvas, before it is worked on. */
export const LEAST_OPENED = 0.1;

/** What is seen of the page in `room`. */
function seenOf(view: View, room: Room): Box {
  const w = room.w / 2 / view.zoom;
  const h = room.h / 2 / view.zoom;
  return { x0: view.x - w, x1: view.x + w - room.cover / view.zoom, y0: view.y - h, y1: view.y + h };
}

const joined = (a: Box, b: Box): Box => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) });

/** The box round those of `boxes` that `view` shows whole in `room`; none, where it shows none so. */
export function seenWhole(boxes: readonly Box[], view: View, room: Room): Box | null {
  const s = seenOf(view, room);
  let all: Box | null = null;
  for (const b of boxes) if (b.x0 >= s.x0 && b.x1 <= s.x1 && b.y0 >= s.y0 && b.y1 <= s.y1) all = all ? joined(all, b) : { x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1 };
  return all;
}

/** `v` moved by as little as brings `lo` to `hi` inside `from` to `to`; the middle of both on each other, where there is no room for it. */
function brought(lo: number, hi: number, from: number, to: number): number {
  if (hi - lo > to - from) return (lo + hi) / 2 - (from + to) / 2;
  return lo < from ? lo - from : hi > to ? hi - to : 0;
}

/**
 * The view in the room `now` of what stood as `from` in the room `was`: what
 * was in the middle still there, and `keep` still whole. The same view, in
 * the same room; and without a jump, however the room goes.
 */
export function viewInRoom(from: View, was: Room, now: Room, keep: Box | null, least = LEAST): View {
  const plain = { zoom: from.zoom, y: from.y, x: from.x + (now.cover - was.cover) / 2 / from.zoom };
  const across = now.w - now.cover;
  if (!keep || (across >= was.w - was.cover && now.h >= was.h)) return plain;
  // (its margins: as they are asked for, or as near the edge as it stood)
  const s = seenOf(from, was);
  const gap = (g: number) => Math.min(KEPT_PX, Math.max(0, g * from.zoom));
  const [left, right, under, over] = [gap(keep.x0 - s.x0), gap(s.x1 - keep.x1), gap(keep.y0 - s.y0), gap(s.y1 - keep.y1)];
  const fits = Math.min((across - left - right) / Math.max(1e-6, keep.x1 - keep.x0), (now.h - under - over) / Math.max(1e-6, keep.y1 - keep.y0));
  const zoom = Math.min(from.zoom, Math.max(from.zoom * least, fits));
  // (smaller about the middle of the room, then moved along)
  const middle = plain.x - now.cover / 2 / plain.zoom;
  const at = { zoom, x: middle + now.cover / 2 / zoom, y: from.y };
  const seen = seenOf(at, now);
  return {
    zoom,
    x: at.x + brought(keep.x0, keep.x1, seen.x0 + left / zoom, seen.x1 - right / zoom),
    y: at.y + brought(keep.y0, keep.y1, seen.y0 + under / zoom, seen.y1 - over / zoom),
  };
}

/** Whether `keep` is whole in the room `now` in the view it would be given there: not, where it would have to be made smaller than the page is. */
export function keptWhole(from: View, was: Room, now: Room, keep: Box, least = LEAST): boolean {
  const s = seenOf(viewInRoom(from, was, now, keep, least), now);
  const by = 1e-6 * (s.x1 - s.x0);
  return keep.x0 >= s.x0 - by && keep.x1 <= s.x1 + by && keep.y0 >= s.y0 - by && keep.y1 <= s.y1 + by;
}

/** Whether two views are one to the eye: what is seen no further off than a small part of a pixel. */
export const same = (a: View, b: View) => Math.abs(a.zoom / b.zoom - 1) < 1e-6 && Math.hypot(a.x - b.x, a.y - b.y) * b.zoom < 1e-2;

const sameRoom = (a: Room, b: Room) => Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5 && Math.abs(a.cover - b.cover) < 0.5;

/** Whether `view` is where the last change of the room sent it. */
export const stillThere = (held: RoomHeld, view: View): boolean => same(view, held.ours);

/**
 * The view, standing (or on its way to) `view`, as the room starts to go
 * from `was` to somewhere, `ahead` where that is known: what is held of it.
 * Still where the last change of the room sent it: counted on from where it
 * stood before that, so that it is given back. Else - moved since - from
 * where it is now. Kept whole: of `wanted`, each a list of things on the
 * page, the first of which all that is seen whole can be kept so. `least`:
 * how much smaller at the most, where it is held from now.
 */
export function roomGoing(held: RoomHeld | null, view: View, was: Room, ahead: Room | null, wanted: readonly (() => readonly Box[])[], least?: number): RoomHeld {
  let start: RoomHeld = held && stillThere(held, view) ? held : { from: view, at: was, keep: null, ours: view, ...(least === undefined ? {} : { least }) };
  if (start.under && sameRoom(start.at, was)) start = start.under;
  if (start.keep && ahead && !keptWhole(start.from, start.at, ahead, start.keep, start.least)) return { from: view, at: was, keep: null, ours: view, under: start };
  for (const list of wanted) {
    const more = seenWhole(list(), view, was);
    if (!more) continue;
    const keep = start.keep ? joined(start.keep, more) : more;
    // (nothing newly kept moves the view of itself, and none is kept that could not be whole)
    if (!same(viewInRoom(start.from, start.at, was, keep, start.least), view)) continue;
    if (ahead && !keptWhole(start.from, start.at, ahead, keep, start.least)) continue;
    return { ...start, keep };
  }
  return start;
}

/** The view in the room `now`, held as `held`. */
export function roomGone(held: RoomHeld, now: Room): RoomHeld {
  return { ...held, ours: viewInRoom(held.from, held.at, now, held.keep, held.least) };
}

/** `v` where a point is `k` times as many of the page's units: zoomed by 1 / k, so that a point is as large on the screen, what lies at `about` staying where it is on it. */
export const zoomedAbout = <V extends View>(v: V, k: number, about: { x: number; y: number }): V => ({ ...v, x: about.x + (v.x - about.x) * k, y: about.y + (v.y - about.y) * k, zoom: v.zoom / k });

/** What is held, a point become `k` times as many of the page's units (components/FollowStyle): each view zoomed by 1 / k about `about`, and what is kept whole as it is seen in them. */
export function roomScaled(held: RoomHeld, k: number, about: { x: number; y: number } = { x: 0, y: 0 }): RoomHeld {
  const x = (v: number) => about.x + (v - about.x) * k;
  const y = (v: number) => about.y + (v - about.y) * k;
  const view = (v: View): View => zoomedAbout(v, k, about);
  const { keep, under, least } = held;
  return { ...(under ? { under: roomScaled(under, k, about) } : {}), ...(least === undefined ? {} : { least }), from: view(held.from), at: held.at, ours: view(held.ours), keep: keep && { x0: x(keep.x0), x1: x(keep.x1), y0: y(keep.y0), y1: y(keep.y1) } };
}
