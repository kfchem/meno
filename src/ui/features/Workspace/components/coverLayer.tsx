/**
 * The column lies over the canvas's right side (docs/PDF.md, *One canvas*):
 * what is on the page in HTML - a step's card, a chip, words being written -
 * goes in a layer cut off where the column begins (PageHtml), and the view
 * goes with the column as it opens, shuts or is dragged, so that what was in
 * the middle of the view stays in the middle of what can be seen - as it
 * does where a panel beside the canvas takes some of its width.
 */
import { createContext, useContext, useEffect, useMemo, type RefObject } from "react";
import { flushSync as flushPage } from "react-dom";
import type * as THREE from "three";
import type { StoreApi } from "zustand";
import { flushSync, useStore, type RootStore } from "@react-three/fiber";
import { CANVAS_RESIZE } from "../../../theme/motion";
import { useEditorStore } from "../store";
import { columnWidthFor } from "../utils/texts";
import type { EditorState } from "../store/types";
import { styleOf } from "../../../../lib/chem/style";
import { pageBoxes } from "../utils/freePlace";
import { selectedBox, type Box } from "../utils/extent";
import { keptWhole, LEAST_OPENED, roomGoing, roomGone, seenWhole, stillThere, type Room } from "../utils/viewRoom";
import { besideColumn, setViewGoal, setViewHeld, setViewRelaid, viewAsOpened, viewDriven, viewGoalOf, viewHeldOf, type ViewGoal } from "./viewGoal";

/** The layer the page's HTML goes in, cut off where the column begins: its element, once it is there. */
export const PageHtmlLayer = createContext<HTMLElement | null>(null);

/**
 * How the layer the page's HTML goes in is laid: over the canvas, its own
 * stacking context and clipped to the canvas's box - and cut off where the
 * column begins. However high what is in it stands among itself (a
 * stereo label's zIndexRange, a chip's, a card's), it is never over what is
 * beside or over the page - the panel beside the canvas, the cards, the
 * menus - and never seen past the canvas's edge, as an atom turned out of
 * view under the panel had its R or S shown over the panel.
 *
 * Clipped, not hidden (`PAGE_HTML_LAYER`, App.css): what is in it is placed
 * by the canvas, where the page has it, and the layer is never scrolled. A
 * box whose overflow is hidden is still one that can be scrolled - by a
 * focus, a scrollIntoView, a selection dragged past its edge - and all it
 * holds would be moved off where the page has it, over what it hangs from
 * (a frames chip's card, opened past the canvas's foot, seen over its own
 * molecule, 2026-10-29). Clipped, it is no box that scrolls at all.
 */
export function pageHtmlLayerStyle(cover: number): { isolation: "isolate"; clipPath?: string } {
  return { isolation: "isolate", ...(cover > 0 ? { clipPath: `inset(0 ${cover}px 0 0)` } : {}) };
}

/** The layer's class: its overflow clipped (App.css). */
export const PAGE_HTML_LAYER = "meno-page-html-layer";
/** The canvas's own box, clipped likewise (App.css): the field a label or words are typed through, laid at their caret, scrolls no page as they go past its edge. */
export const PAGE_CANVAS = "meno-page-canvas";

/** The layer, as drei's Html takes a place to go in. */
export function usePageHtmlLayer(): RefObject<HTMLElement> | null {
  const el = useContext(PageHtmlLayer);
  return useMemo(() => (el ? { current: el } : null), [el]);
}

/** The room kept round a PDF brought beside the column, in CSS pixels: its name under it within it. */
const BESIDE_PX = 28;

/**
 * Where the view is to go as the column opens on a PDF - covering `now` CSS
 * pixels of the canvas, and `final` once it is open, the view following it
 * by half of what it comes to cover (`FollowCover`) - so that the PDF, `b`,
 * is all in what is left in view, in its middle: smaller where it would not
 * be, never larger. None, where it would be all in view as it is.
 */
export function viewBesideColumn(
  view: ViewGoal,
  size: { width: number; height: number },
  cover: { now: number; final: number },
  b: { x0: number; x1: number; y0: number; y1: number },
): ViewGoal | null {
  const { zoom } = view;
  const seen = size.width - cover.final;
  if (seen <= 2 * BESIDE_PX || !(zoom > 0)) return null;
  // (the view as it will be once the column is open, followed)
  const x = view.x + (cover.final - cover.now) / 2 / zoom;
  const left = x - size.width / 2 / zoom;
  const right = left + seen / zoom;
  const pad = BESIDE_PX / zoom;
  const inView =
    b.x0 >= left + pad && b.x1 <= right - pad && b.y0 >= view.y - size.height / 2 / zoom + pad && b.y1 <= view.y + size.height / 2 / zoom - pad;
  if (inView) return null;
  const z = Math.min(zoom, (seen - 2 * BESIDE_PX) / Math.max(1e-6, b.x1 - b.x0), (size.height - 2 * BESIDE_PX) / Math.max(1e-6, b.y1 - b.y0));
  // (its middle where the middle of what is seen will be, the following still to come)
  return { zoom: z, x: (b.x0 + b.x1) / 2 + cover.now / 2 / z, y: (b.y0 + b.y1) / 2 };
}

/** A `ResizeObserver` of which what is told is drawn by React before the screen shows it. */
function SeenBeforeShown(told: ResizeObserverCallback): ResizeObserver {
  return new ResizeObserver((entries, seen) => flushPage(() => told(entries, seen)));
}

/**
 * How the page's canvas follows its box: as any canvas does (`CANVAS_RESIZE`),
 * its new size taken up in the frame the box changes in, before the screen
 * shows it, and not a frame later. Only for a canvas that draws itself
 * again at once as its size changes (`FollowCover`): any other would be
 * shown empty for that frame.
 */
export const PAGE_RESIZE = { ...CANVAS_RESIZE, polyfill: SeenBeforeShown as unknown as typeof ResizeObserver };

/** How much of a canvas `width` wide the column covers once it is where it is going: as it slides open or shut, or fills the workspace. */
export function columnAhead(st: Pick<EditorState, "textsOpen" | "stepListShown" | "conversationShown" | "pdfShown" | "textShown" | "setTableShown" | "columnFilled" | "columnWidth">, width: number): number {
  const open = st.textsOpen && (st.stepListShown || st.conversationShown != null || st.pdfShown != null || st.textShown != null || st.setTableShown != null);
  return open ? (st.columnFilled ? width : st.columnWidth) : 0;
}

/**
 * How much of a canvas `width` wide a fit of the view leaves to the column: what it covers, four fifths at the most; and, where it fills
 * the workspace, what it will cover once it is back beside the canvas - nothing of the page is seen till then. `along`: how far the view
 * fitted for that is to stand further on, in CSS pixels, as the page goes along by half of what the column gives back (../utils/viewRoom).
 */
export function fitCover(st: Pick<EditorState, "cover" | "textsOpen" | "columnFilled" | "pdfShown" | "pdfColumnWidth">, width: number): { cover: number; along: number } {
  const pdf = st.pdfShown != null;
  const filled = st.textsOpen && st.columnFilled;
  const cover = Math.min(filled ? columnWidthFor(width, pdf, pdf ? st.pdfColumnWidth : null) : st.cover, width * 0.8);
  return { cover, along: filled ? (st.cover - cover) / 2 : 0 };
}

/**
 * Whether, as the column opens on what lies at `b` on the page, that and all
 * else seen whole now can stay whole in what the column leaves, `final` of
 * the canvas under it: the view is then only taken along with the column
 * (`FollowCover`), and nothing is brought out alone (`viewBesideColumn`).
 */
export function allKeptBeside(st: EditorState, view: ViewGoal, size: { width: number; height: number }, final: number, b: Box): boolean {
  const now = { w: size.width, h: size.height, cover: st.cover };
  if (!seenWhole([b], view, now)) return false;
  const keep = seenWhole([...thingsOn(st), b], view, now);
  return !!keep && keptWhole(view, now, { ...now, cover: final }, keep);
}

/** Changes of the room no further apart than this are one going of it, in ms: longer than a slow frame of a slide. */
const ONE_GOING_MS = 400;

/** All that is on the page, a box for each: the conversations' frames too, what they are read beside. */
function thingsOn(st: EditorState): Box[] {
  return [...pageBoxes(st, styleOf(st.docStyle)), ...st.conversations.filter((c) => !c.wholePage).map(({ x0, x1, y0, y1 }) => ({ x0, x1, y0, y1 }))];
}

/** The page in step with what covers it or stands beside it (`followRoom`), for as long as its canvas is there. */
export function FollowCover() {
  const store = useEditorStore();
  const root = useStore();
  // (an effect, not a layout effect: those are undone while a part of the page waits for something, and what changed meanwhile missed)
  useEffect(() => followRoom(store, root), [store, root]);
  return null;
}

/**
 * The page in step with what covers it or stands beside it: as the column
 * slides over the canvas's right side or its edge is dragged, and as a
 * panel beside the canvas slides and the canvas gives way, the view is
 * moved for the room left (../utils/viewRoom) and the page drawn, column and
 * all, before the screen shows the step - so the column's edge, what the
 * canvas draws in it and the page beside it are never a frame apart.
 *
 * The change is heard as the browser tells what has changed size, after a
 * frame's own callbacks and before it is shown (TextColumn, `PAGE_RESIZE`);
 * the drawing waits only for the changes heard with it. Returns what lets go.
 */
export function followRoom(store: Pick<StoreApi<EditorState>, "getState" | "subscribe">, root: Pick<RootStore, "getState" | "subscribe">): () => void {
  const roomNow = () => ({ w: root.getState().size.width, h: root.getState().size.height, cover: store.getState().cover });
  const windowNow = () => `${window.innerWidth} ${window.innerHeight}`;
  let was = roomNow();
  let within = windowNow();
  let heardAt = Number.NEGATIVE_INFINITY;
  setViewHeld(root.getState().camera, { held: null, room: was });
  const gone = () => {
    const st = store.getState();
    const cam = root.getState().camera as THREE.OrthographicCamera;
    const now = roomNow();
    const before = was;
    const inOne = performance.now() - heardAt < ONE_GOING_MS;
    // (the window itself made another size: the page as it is, about the same middle)
    const resized = windowNow() !== within;
    was = now;
    within = windowNow();
    heardAt = performance.now();
    drawBeforeShown(root);
    const held = resized ? null : (viewHeldOf(cam)?.held ?? null);
    // (a talk drives the view: none of it is the column's)
    if (viewDriven(cam) || !(cam.zoom > 0)) {
      setViewHeld(cam, { held, room: now });
      return;
    }
    const goal = viewGoalOf(cam);
    const view = goal ? { x: goal.x, y: goal.y, zoom: goal.zoom } : { x: cam.position.x, y: cam.position.y, zoom: cam.zoom };
    const going =
      held && inOne && stillThere(held, view)
        ? held
        : roomGoing(
            held,
            view,
            before,
            { ...now, cover: columnAhead(st, now.w) },
            goal?.beside != null || resized ? [] : [() => thingsOn(st), () => [selectedBox(st, styleOf(st.docStyle), view.zoom)].filter((b) => b != null)],
            viewAsOpened(cam, view) ? LEAST_OPENED : undefined,
          );
    const next = roomGone(going, now);
    setViewHeld(cam, { held: next, room: now });
    const left = (r: Room) => Math.abs(columnAhead(st, now.w) - r.cover);
    moveView(cam, view, next.ours, before, now, goal?.beside && left(before) > 0.5 ? Math.min(1, left(now) / left(before)) : 1);
  };
  const offCover = store.subscribe((s, then) => {
    if (s.cover !== then.cover) gone();
  });
  const offSize = root.subscribe((s, then) => {
    if (s.size.width !== then.size.width || s.size.height !== then.size.height) gone();
  });
  return () => {
    offCover();
    offSize();
  };
}

/**
 * Where the view goes back to as the menus it was moved for have shut (../
 * menuRoom), where one of their rows opened a panel or the column and the
 * room has changed since: `asked` hears where it stood before that, and
 * says where the menus had it from; it goes there as that is in the room as
 * it is, what was seen whole from there kept whole. None, where the room has
 * not changed since, or the view has been moved again.
 */
export function backBeforeRoom(st: EditorState, camera: THREE.Camera, size: { width: number; height: number }, asked: (at: ViewGoal) => ViewGoal | null): ViewGoal | null {
  const cam = camera as THREE.OrthographicCamera;
  const now = viewHeldOf(cam);
  const view = viewGoalOf(cam) ?? { x: cam.position.x, y: cam.position.y, zoom: cam.zoom };
  if (!now?.held || !stillThere(now.held, view)) return null;
  const from = asked(now.held.from);
  if (!from) return null;
  const { at } = now.held;
  const ahead = { w: size.width, h: size.height, cover: columnAhead(st, size.width) };
  const all = seenWhole(thingsOn(st), from, at);
  const held = roomGone({ from, at, keep: all && keptWhole(from, at, ahead, all) ? all : null, ours: from }, now.room);
  setViewHeld(cam, { held, room: now.room });
  return held.ours;
}

/**
 * The camera moved as the view it stands at, or is on its way to, goes from
 * `view` to `to`, the room from `was` to `now`: on its way, as far from
 * there on the screen as it was - or, going there in step with the column,
 * `left` of that: as much as the column has left of what it had to go.
 */
function moveView(cam: THREE.OrthographicCamera, view: ViewGoal, to: ViewGoal, was: Room, now: Room, left: number): void {
  const goal = viewGoalOf(cam);
  if (goal) {
    const k = view.zoom / to.zoom;
    const middle = (v: { x: number; zoom: number }, r: Room) => v.x - r.cover / 2 / v.zoom;
    const off = { x: (middle({ x: cam.position.x, zoom: cam.zoom }, was) - middle(view, was)) * k * left, y: (cam.position.y - view.y) * k * left };
    cam.zoom = to.zoom * Math.pow(cam.zoom / view.zoom, left);
    cam.position.x = middle(to, now) + off.x + now.cover / 2 / cam.zoom;
    cam.position.y = to.y + off.y;
    const there = { zoom: to.zoom, x: to.x, y: to.y };
    setViewGoal(cam, goal.beside ? besideColumn(there) : there);
  } else {
    if (to.x === view.x && to.y === view.y && to.zoom === view.zoom) return;
    cam.zoom = to.zoom;
    cam.position.x = to.x;
    cam.position.y = to.y;
  }
  cam.updateProjectionMatrix();
  // (PanZoom2D takes the view up from here, not from where it had it)
  setViewRelaid(cam);
}

/** Those being drawn before the screen shows them, once for all that was heard at once. */
const drawing = new WeakSet<object>();

/**
 * The page drawn now, not at the next frame - which the screen would show a
 * frame after what has changed size. A frame asked for as it is drawn (a
 * view still on its way) comes after it all the same: the canvas's count of
 * frames asked for is set to tell one asked for within from none.
 */
function drawBeforeShown(root: Pick<RootStore, "getState">): void {
  if (drawing.has(root)) return;
  drawing.add(root);
  queueMicrotask(() => {
    drawing.delete(root);
    const state = root.getState();
    // (behind another tab, or gone)
    if (state.frameloop === "never" || !state.internal.active) return;
    // (what the layers draw of the change, drawn with it)
    flushSync(() => undefined);
    const NONE_ASKED = 3;
    state.internal.frames = NONE_ASKED;
    state.advance(state.clock.elapsedTime);
    const asked = state.internal.frames !== NONE_ASKED - 1;
    state.internal.frames = 0;
    if (asked) state.invalidate();
  });
}
