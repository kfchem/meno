/**
 * PDFs on the page (docs/PDF.md, *A PDF*, *On the page*): each a stack of its
 * pages at the size they are printed at, the page on top over the others -
 * or its pages spread out in rows - its name under it.
 *
 * Quick, then sharp: a page shows at once from a small picture of it, and,
 * seen nearer, the parts in view are drawn again at the screen's resolution
 * in tiles, nearest first, each fading in over what was there. While the
 * view is zoomed, the tiles there are scaled; once it settles, sharper ones
 * are asked for. PDFium draws them, in a process of its own (lib/pdf).
 *
 * Full size, a drag on it moves the view, as on empty space; with the select
 * key held as it is pressed (⌘, Alt elsewhere: ./pdfPress) a drag selects its
 * words, or draws a box; held still a moment anywhere on it, it is taken
 * hold of whole, lit from the pointer out as a structure is, selected, and
 * then moved by the drag. Its pages spread, a click on a page selects that
 * page alone - dragged, or moved by the arrow keys, it goes to a place of its
 * own, lined up with what is near - and a click on its name, the PDF. As an
 * icon, a drag moves it at once; held still, it is lit and selected so too.
 * A click selects it, Ctrl/Cmd and a click adds it to the selection or
 * takes it out; selected, a drag moves the whole selection.
 * Moved by an undo or a redo, it glides there. The page on top
 * is turned by the corner that folds as the stack is hovered, or by the
 * arrow keys over it (Workspace). Turned, the page lifts off toward
 * the viewer and goes under; spread or gathered, the pages lift off one
 * after another and settle in their places.
 */
import { longPressMs } from "../longPress";
import { shownUnbroken } from "../../../../lib/pdf/make";
import * as THREE from "three";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OnItsWay, useMarksApart } from "./markPresence";
import Text from "./PageText";
import { pageAt } from "../utils/page";
import { pageLength, reachAt } from "../utils/pageScale";
import { setViewGoal } from "./viewGoal";
import { useEditor, useEditorStore } from "../store";
import type { PdfItem, PdfLens } from "../store/types";
import {
  ICON_NAME_WIDTH,
  iconScale,
  pdfBounds,
  pdfRoom,
  placedOwn,
  POINT,
  pointOf,
  scaleOf,
  rowSheets,
  sheetUnder,
  shownSheet,
  spreadOrder,
  spreadPageAt,
  spreadSheets,
  stackSheets,
  topSheet,
  type Sheet,
} from "../../../../lib/pdf/layout";
import { useDrawnLayout } from "./drawnLayoutContext";
import { needsFallback, useLabelFontUrl } from "../../../fonts/typefaces";
import { labelFont } from "../../../../lib/chem/labelFonts";
import { COLORS } from "../../../theme/colors";
import { BASE, FADE_MS, GRAY, levelFor, LINE, MOVING_ASK_MS, MOVING_KEEP_MS, Page, QUICK, TILE, usePictures, type Mark, type Pic, type Tile } from "./pdfPictures";
import { FLASH_MS, marksOn } from "./pdfMarks";
import { linkHint, linkOnPdf, readerOf } from "./pdfColumnReader";
import { letterNear, placeAt, textHad, wordAt, type PageText } from "../../../../lib/pdf/text";
import { placeBefore, selects } from "../utils/pdfSelection";
import { dragWords, onSelected, type OnScreen } from "./wordsDrag";
import { dragBox, inBox } from "./boxDrag";
import { figureAt, figuresHad } from "../../../../lib/pdf/figures";
import { boxOnSheet, indexOnce, mentionUnder } from "../utils/compoundLens";
import { figureStructuresHad } from "../utils/pdfStructures";
import { structureAt } from "../utils/structureAt";
import { DOUBLE_CLICK_MS, MOV_PX } from "../constants";
import { HeldLight } from "./HeldLight";
import { IS_MAC } from "../../../../lib/doc/shortcuts";
import { pressWithKeys } from "../utils/dragCopy";
import { waitsToSee } from "../utils/pressKeys";
import { dragSelection, selectionMoving } from "../utils/dragSelection";
import { movedByKeys } from "./buttonHeld";
import { guideMove, type Held } from "../utils/guiding";
import { heldShows } from "./held";
import { pdfHold } from "./pdfHold";
import type { WordPlace } from "../store/types";
import { spotMoving } from "./figureTie";
import { atomAtSpot } from "../utils/figurePlaces";
import { inkOnPage } from "../utils/pdfInk";
import { hoverKeeper } from "./keptHover";
import { useLocked } from "../../../../lib/doc/locked";
import { useNotHad } from "../../../../lib/doc/notHad";
import { NOT_HAD_SAID } from "./notHadCross";
import { NoticeAt } from "./NotesMark3D";
import { greatest } from "../../../../lib/chem/lists";
import { keyedClick, selectsOnPdf } from "./pdfPress";
import { ThingGroup } from "../presenting/AwayGroup";
import { atLevel, OVER_ALL } from "../pageGl/levels";
import { useHost } from "../../../../lib/page/host";

/** Eased in and out, cubic: what is lifted rises and settles. */
export const ease = (u: number) => {
  const t = Math.min(Math.max(u, 0), 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

/** Where PDFs lie: under the drawing, which is drawn over them. */
export const Z = -0.4;
/** How long the view stays still before sharper tiles are asked for, in ms - still being under these a frame: a share of the zoom, and pixels moved. */
export const SETTLE_MS = 90;
const STILL_ZOOM = 0.003;
const STILL_PX = 0.5;
/** How long things take: a page turned, a page spread or gathered, in ms. */
const TURN_MS = 380;
const SPREAD_MS = 460;
const SPREAD_STAGGER_MS = 45;
/** How long a PDF takes to be made an icon, or full size again, in ms. */
const ICON_MS = 380;
/** How long its pages spread take to glide to where they now lie - put back in their rows, an undo - in ms. */
const GLIDE_MS = 320;

/** The corner that folds, on the page, in page pixels (a press taking it from as far on the screen at any zoom). */
const FOLD_PX = 30;

const NOTHING_FOUND: never[] = [];

/** The light round a PDF hovered, or one whose page in the column is: as words on the page are lit. */
const LIT = 0.16;
const LIT_PAD_PX = 5;
/** How far a press may move and still be a click, in pixels. */
const CLICK_PX = 4;
/** How large a page's words must be on the screen to be selected by a drag with the select key - pixels a point; smaller, it draws a box. */
const READABLE_PX_PER_PT = 0.6;
/** How small a box drawn may be, either way, in points: less, it is let go. */
const MIN_BOX_PT = 6;
/** How far a press moves before it moves the view (PanZoom2D's), in pixels: a hold begun is let go. */
const PAN_PX = 3;
/** What a PDF's mark says: that it could not be had - or nothing; and how far over its pages the mark stands. */
const NOT_HAD_WORDS: readonly string[] = [NOT_HAD_SAID];
const NO_WORDS: readonly string[] = [];
const NOTICE_Z = 0.5;

type Pointerish = { button?: number; clientX: number; clientY: number; pointerId?: number; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean };
const native = (e: unknown): Pointerish => ((e as { nativeEvent?: Pointerish }).nativeEvent ?? (e as Pointerish));

export default function Pdfs2D() {
  const host = useHost();
  const pdfs = useEditor((s) => s.pdfs);
  // (those that could not be had: each page crossed, until it is had again or taken away)
  const notHad = useNotHad((s) => s.shas);
  // (those locked with a password not given: a padlock on each page, nothing drawn until it is opened)
  const locked = useLocked((s) => s.shas);
  const hoveredPdf = useEditor((s) => s.hoveredPdf);
  const litPdf = useEditor((s) => s.litPdf);
  // (words selected, and places found, marked on the pages)
  const pdfSel = useEditor((s) => s.pdfSel);
  const pdfFind = useEditor((s) => s.pdfFind);
  const found = pdfFind?.found ?? NOTHING_FOUND;
  const foundNow = pdfFind ? (pdfFind.found[pdfFind.now] ?? null) : null;
  const pdfFlash = useEditor((s) => s.pdfFlash);
  const pdfBox = useEditor((s) => s.pdfBox);
  const selPdfs = useEditor((s) => s.selPdfs);
  // (a page of one spread, selected alone: the selection's frame round it only)
  const selPdfPage = useEditor((s) => s.selPdfPage);
  const store = useEditorStore();
  const { camera, gl, invalidate, size } = useThree();
  const [, setTick] = useState(0);
  const redraw = useCallback(() => {
    setTick((t) => t + 1);
    invalidate();
  }, [invalidate]);
  const pics = usePictures(redraw);
  // (an icon's name in the drawing's type, as its labels are set)
  const { opts } = useDrawnLayout();
  const family = opts.fontFamily ?? "Arial";
  const nameFont = useLabelFontUrl(family, needsFallback(pdfs.map((p) => p.name)));

  // the view: where it is, how near, and since when it has been still
  // (and which way it was last moved across the page, a unit step: where tiles are asked for ahead)
  // (and when it was last zoomed, and last asked for tiles while moving across)
  const view = useRef({ zoom: 0, x: 0, y: 0, still: 0, level: new Map<number, number>(), way: { x: 0, y: 0 }, zoomedAt: 0, movingAsked: 0 });
  const settleTimer = useRef<number | null>(null);
  useEffect(() => () => void (settleTimer.current != null && window.clearTimeout(settleTimer.current)), []);
  // each PDF's motion: a page turned (the one that went), its pages spread or gathered, and its light
  const motion = useRef(new Map<number, Motion>());
  // (a PDF pressed is hovered, under the pointer, whatever the canvas makes of the press: keptHover)
  const keeper = useMemo(
    () => hoverKeeper<number>({ get: () => store.getState().hoveredPdf, set: (id) => store.getState().setHoveredPdf(id) }, window, gl.domElement),
    [store, gl],
  );
  const was = useRef(new Map<number, PdfItem>());
  // (the PDF being dragged, and its page dragged, if a page alone: it follows the pointer, gliding nowhere)
  const dragged = useRef<{ id: number; page: number | null } | null>(null);
  const reader = readerOf(store);
  for (const p of pdfs) {
    const before = was.current.get(p.id);
    // (the page the column has come to comes on top quietly: it was turned there, not here)
    const quiet = p.reading && reader.id === p.id && reader.page === p.page;
    if (before && before.page !== p.page && !p.spread && !quiet) motion.current.set(p.id, { ...motion.current.get(p.id), turned: { page: before.page, start: performance.now() } });
    const lit = hoveredPdf === p.id || litPdf === p.id;
    const m = motion.current.get(p.id);
    if (!!m?.lit?.on !== lit && (m?.lit || lit)) motion.current.set(p.id, { ...m, lit: { on: lit, start: performance.now(), from: litOf(m, performance.now()) } });
    if (before && !!before.spread !== !!p.spread) motion.current.set(p.id, { ...motion.current.get(p.id), spread: { to: !!p.spread, start: performance.now() } });
    // (its pages spread, lying elsewhere now - put back in their rows, an undo - glide there; not those dragged, which follow the pointer)
    if (before && before.spread && p.spread && before !== p) {
      const was = spreadSheets(before);
      const to = spreadSheets(p);
      const d = dragged.current;
      // (a page selected moved by the arrow keys too: shown at once, as under a drag)
      const followed = (i: number) => selectionMoving.active || movedByKeys() || (d?.id === p.id && (d.page == null || d.page === i));
      if (to.some((s, i) => !followed(i) && (s.x !== was[i]?.x || s.y !== was[i]?.y))) {
        const m2 = motion.current.get(p.id);
        const now = performance.now();
        const from = glided(m2, was, now).map((s, i) => (followed(i) ? to[i] : s));
        // (lying over one another as they did until they are there, their numbers coming and going as they go)
        const order = m2?.glide && now - m2.glide.start < GLIDE_MS ? m2.glide.order : spreadOrder(before);
        const placed = (before.placed ?? []).map((q) => q.page);
        motion.current.set(p.id, { ...m2, glide: { from, start: now, order, placed } });
      }
    }
    if (before && !!before.icon !== !!p.icon) motion.current.set(p.id, { ...motion.current.get(p.id), icon: { to: !!p.icon, start: performance.now() } });
    // (moved as a whole - not spread, by an undo or a redo, not dragged: it glides there from where it was drawn)
    if (before && !(before.spread && p.spread) && (before.x !== p.x || before.y !== p.y) && dragged.current?.id !== p.id && !selectionMoving.active) {
      const m3 = motion.current.get(p.id);
      const now = performance.now();
      const left = shifted(m3, now);
      motion.current.set(p.id, { ...m3, shift: { dx: left.dx + before.x - p.x, dy: left.dy + before.y - p.y, start: now } });
    }
  }
  was.current = new Map(pdfs.map((p) => [p.id, p]));

  // a PDF just put on the page is brought into view, the view easing to it
  // where it is not all in view already (not one the canvas opened with)
  const newest = useRef<number | null>(null);
  useEffect(() => {
    const top = pdfs.reduce((m, p) => Math.max(m, p.id), 0);
    if (newest.current == null) {
      newest.current = top;
      return;
    }
    if (top <= newest.current) return;
    const added = pdfs.filter((p) => p.id > newest.current!);
    newest.current = top;
    const b = added.map(pdfRoom).reduce((u, x) => ({ x0: Math.min(u.x0, x.x0), x1: Math.max(u.x1, x.x1), y0: Math.min(u.y0, x.y0), y1: Math.max(u.y1, x.y1) }));
    const cam = camera as THREE.OrthographicCamera;
    const a = pageAt(-1, -1, cam);
    const c = pageAt(1, 1, cam);
    // (what can be seen: the column over the canvas's right side left out)
    const cover = store.getState().cover;
    const right = Math.max(a.x, c.x) - cover / cam.zoom;
    const inView = b.x0 >= Math.min(a.x, c.x) && b.x1 <= right && b.y0 >= Math.min(a.y, c.y) && b.y1 <= Math.max(a.y, c.y);
    if (inView) return;
    const pad = 1.12;
    const zoom = Math.min((size.width - cover) / ((b.x1 - b.x0) * pad), size.height / ((b.y1 - b.y0) * pad), cam.zoom);
    setViewGoal(cam, { zoom, x: (b.x0 + b.x1) / 2 + cover / 2 / zoom, y: (b.y0 + b.y1) / 2 });
    invalidate();
  }, [pdfs, camera, size, invalidate]);

  const toWorld = (cx: number, cy: number) => {
    const rect = (gl.domElement as HTMLCanvasElement).getBoundingClientRect();
    const p = pageAt(((cx - rect.left) / rect.width) * 2 - 1, -(((cy - rect.top) / rect.height) * 2 - 1), camera);
    return { x: p.x, y: p.y };
  };

  // which sheets are in view, and the tiles they want at the level the view wants
  useFrame(() => {
    const cam = camera as THREE.OrthographicCamera;
    const v = view.current;
    const now = performance.now();
    // (a glide's tail - well under a pixel a frame, a fraction of a percent of
    // the zoom - is still enough for the tiles: they are asked for then, not
    // once it has quite stopped)
    const zoomed = Math.abs(cam.zoom - v.zoom) > 1e-6 * cam.zoom;
    const moving = Math.abs(cam.zoom - v.zoom) > STILL_ZOOM * cam.zoom || Math.hypot(cam.position.x - v.x, cam.position.y - v.y) * cam.zoom > STILL_PX;
    if (zoomed || moving) {
      // (moved across, not zoomed: which way)
      const dx = cam.position.x - v.x;
      const dy = cam.position.y - v.y;
      const d = Math.hypot(dx, dy);
      if (!zoomed && d * cam.zoom > STILL_PX) v.way = { x: dx / d, y: dy / d };
      else if (zoomed) v.way = { x: 0, y: 0 };
      // (zoomed: what is drawn the same size on the screen is drawn again at it)
      if (zoomed) {
        setTick((t) => t + 1);
        v.zoomedAt = now;
      }
      v.zoom = cam.zoom;
      v.x = cam.position.x;
      v.y = cam.position.y;
      // (the view moved: a card the canvas showed stood by a word that is elsewhere now - let go)
      if (lensHere.current) {
        lensHere.current = false;
        store.getState().setPdfLens(null);
      }
    }
    if (moving) {
      v.still = now;
      // (and once the view has been still a moment, a frame, to ask for sharper tiles)
      if (settleTimer.current != null) window.clearTimeout(settleTimer.current);
      settleTimer.current = window.setTimeout(() => invalidate(), SETTLE_MS + 20);
    }
    const settled = now - v.still > SETTLE_MS;
    let animating = false;
    for (const m of motion.current.values()) {
      // (drawn until a little past the end, so that the last frame drawn is the end's)
      if ((m.turned && now - m.turned.start < TURN_MS + 80) || (m.spread && now - m.spread.start < SPREAD_MS + 20 * SPREAD_STAGGER_MS + 80)) animating = true;
      if (m.glide && now - m.glide.start < GLIDE_MS + 80) animating = true;
      if (m.shift && now - m.shift.start < GLIDE_MS + 80) animating = true;
    }
    // (a place shown marked, fading; a place an atom was read from, lit or let go)
    const flash = store.getState().pdfFlash;
    if (flash && now - flash.start < FLASH_MS + 80) animating = true;
    if (spotMoving(now)) animating = true;
    for (const m of motion.current.values()) {
      if (m.lit && now - m.lit.start < FADE_MS + 80) animating = true;
      if (m.icon && now - m.icon.start < ICON_MS + 80) animating = true;
      if (m.held && heldShows(m.held, now)) animating = true;
    }
    // (a tile come shown this frame - one a frame, so that none waits on many put on the graphics card at once)
    pics.reveal(1, (tex) => gl.initTexture(tex));
    // (the tiles' fading in, and the motions, ask for frames while they last)
    const fading = pics.fading(now);
    // (what moves is worked out as it is drawn: drawn again each frame while it moves)
    if (animating || fading) redraw();
    // (moved across at the same zoom: the tiles coming into view asked for as they come, every so often, at the level each page has - not waiting for it to stop; a zoom waits, the level changing)
    const across = !settled && now - v.zoomedAt > SETTLE_MS && now - v.movingAsked >= MOVING_ASK_MS;
    if (!settled && !across) return;
    if (across) v.movingAsked = now;
    const a = pageAt(-1, -1, cam);
    const b = pageAt(1, 1, cam);
    const seen = { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y) };
    const mid = { x: (seen.x0 + seen.x1) / 2, y: (seen.y0 + seen.y1) / 2 };
    const dpr = gl.getPixelRatio();
    // pixels of the screen a point of the page takes
    const want = cam.zoom * dpr * POINT;
    let asked = false;
    // (half a screen further the way the view last went: there when it goes on - asked after all that is seen)
    const ahead = v.way.x || v.way.y
      ? { x0: seen.x0 + (v.way.x * (seen.x1 - seen.x0)) / 2, x1: seen.x1 + (v.way.x * (seen.x1 - seen.x0)) / 2, y0: seen.y0 + (v.way.y * (seen.y1 - seen.y0)) / 2, y1: seen.y1 + (v.way.y * (seen.y1 - seen.y0)) / 2 }
      : null;
    for (const p of pdfs) {
      // (an icon is its page made small: sharp too, seen near)
      const sheets = p.icon
        ? [{ s: shownSheet(p, p.page)!, page: p.page }]
        : p.spread
          ? spreadSheets(p).map((s, i) => ({ s, page: i }))
          : [{ s: topSheet(p), page: p.page }];
      for (const { s, page } of sheets) {
        const meets = (r: typeof seen) => !(s.x + s.w / 2 < r.x0 || s.x - s.w / 2 > r.x1 || s.y + s.h / 2 < r.y0 || s.y - s.h / 2 > r.y1);
        const inView = meets(seen);
        if (!inView && !(ahead && meets(ahead))) continue;
        // (the page's units a point, as it is drawn)
        const unit = s.w / p.pages[page][0];
        // (its letters, and its figures, ready for a press on them, where they can be read)
        if (inView && !p.icon && cam.zoom * pointOf(p) >= READABLE_PX_PER_PT) {
          textHad(p.sha256, page);
          figuresHad(p.sha256, page);
        }
        const left = s.x - s.w / 2;
        const top = s.y + s.h / 2;
        const partOf = (r: typeof seen) => ({ x0: (r.x0 - left) / unit, x1: (r.x1 - left) / unit, y0: (top - r.y1) / unit, y1: (top - r.y0) / unit });
        // (the level, pixels a point: quick first, then fine once that has come, for what is seen - quick, ahead; none, where the preview is enough)
        const pagePx = want * (unit / POINT);
        const had = v.level.get(p.id * 100000 + page);
        const level = across && had ? had : inView ? pics.levelNow(p.sha256, page, p.pages[page], partOf(seen), pagePx, now) : levelFor(pagePx, p.pages[page][0], QUICK);
        if (inView) v.level.set(p.id * 100000 + page, level);
        if (!level) continue;
        const ask = (r: typeof seen, later: boolean) =>
          pics.ask(
            {
              sha256: p.sha256,
              page,
              size: p.pages[page],
              level,
              part: partOf(r),
              nearness: (i, j) => (later ? 1e9 : 0) + Math.hypot(left + ((i + 0.5) * TILE * unit) / level - mid.x, top - ((j + 0.5) * TILE * unit) / level - mid.y),
              // (asked for while it moves: dropped before its turn once it has been out of view a moment)
              stillSince: across ? () => performance.now() - MOVING_KEEP_MS : () => view.current.still,
              ...(later ? { ahead: true as const } : {}),
            },
            now,
          );
        if (inView) asked = ask(seen, false) || asked;
        if (ahead && meets(ahead)) asked = ask(ahead, true) || asked;
      }
    }
    // tiles not wanted for a while let go
    pics.letGo(now);
    if (asked) redraw();
  });

  /** Where a point of a PDF's page lies on the screen now, its sheet on the stack or among its pages spread: for what is carried out of it. */
  const onScreenOf = (p: PdfItem): OnScreen => {
    const cam = camera as THREE.OrthographicCamera;
    const rect = (gl.domElement as HTMLCanvasElement).getBoundingClientRect();
    return {
      pxPerPoint: cam.zoom * pointOf(p),
      at: (page, x, y) => {
        const s = shownSheet(p, page) ?? topSheet(p);
        const wx = s.x - s.w / 2 + x * pointOf(p);
        const wy = s.y + s.h / 2 - y * pointOf(p);
        return { x: rect.left + rect.width / 2 + (wx - cam.position.x) * cam.zoom, y: rect.top + rect.height / 2 - (wy - cam.position.y) * cam.zoom };
      },
    };
  };
  /**
   * What is selected on a stack pressed - words, or a box - carried out as
   * the pointer moves (components/wordsDrag, boxDrag); let go where it was,
   * words let go, a box kept.
   */
  const lift = (p: PdfItem, ev: Pointerish, carry: (screen: OnScreen) => void, notCarried: () => void) => {
    store.getState().beginPanHold(ev.pointerId ?? null);
    let carried = false;
    const onMove = (m: PointerEvent) => {
      if (carried || Math.hypot(m.clientX - ev.clientX, m.clientY - ev.clientY) < CLICK_PX) return;
      carried = true;
      // (from where it was pressed, where it lies on the screen now)
      carry(onScreenOf(p));
    };
    const onUp = (u: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      store.getState().endPanHold(u.pointerId);
      // (the click it ends in lets nothing go)
      store.getState().suppressDoubleClick(DOUBLE_CLICK_MS);
      if (!carried) notCarried();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
  };

  /**
   * The words, if any can be read there, under a point of the page on a
   * PDF: on its top page, or a page spread - at a size they can be read on
   * the screen, their letters come.
   */
  const wordsOn = (p: PdfItem, q: { x: number; y: number }): { page: number; t: PageText; x: number; y: number; sheet: Sheet } | null => {
    const spot = spotOn(p, q);
    const t = spot ? textHad(p.sha256, spot.page, invalidate) : null;
    return spot && t ? { ...spot, t } : null;
  };
  /** The page, and the point of it in points from its top left, under a point of the page on a PDF - at a size its words can be read. */
  const spotOn = (p: PdfItem, q: { x: number; y: number }): { page: number; x: number; y: number; sheet: Sheet } | null => {
    if (p.icon || (camera as THREE.OrthographicCamera).zoom * pointOf(p) < READABLE_PX_PER_PT) return null;
    const hit = sheetUnder(p, q);
    if (!hit) return null;
    return { page: hit.page, x: (q.x - (hit.s.x - hit.s.w / 2)) / pointOf(p), y: (hit.s.y + hit.s.h / 2 - q.y) / pointOf(p), sheet: hit.s };
  };
  /**
   * Whether ⌥ (Alt) is held: over a compound's number, its card takes any
   * number in the index (utils/compoundLens) - shown again as the key is
   * pressed or let go.
   */
  const keys = useRef({ altKey: false });
  const hovering = useRef<{ p: PdfItem | null; q?: { x: number; y: number } }>({ p: null });
  /** Whether the compound's card is the canvas's: let go as the view moves, its word moving away under it. */
  const lensHere = useRef(false);
  const hoverNow = useRef<(p: PdfItem | null, q?: { x: number; y: number }) => void>(() => {});
  useEffect(() => {
    const note = (e: KeyboardEvent | PointerEvent) => {
      const alt = keys.current.altKey;
      keys.current = { altKey: e.altKey };
      if (e.altKey !== alt && hovering.current.p) hoverNow.current(hovering.current.p, hovering.current.q);
    };
    host.addEventListener("keydown", note, true);
    host.addEventListener("keyup", note, true);
    window.addEventListener("pointermove", note, true);
    return () => {
      host.removeEventListener("keydown", note, true);
      host.removeEventListener("keyup", note, true);
      window.removeEventListener("pointermove", note, true);
    };
  }, [host]);
  const hoverAt = (p: PdfItem | null, q?: { x: number; y: number }) => {
    hovering.current = { p, q };
    // (over a link: what its right-click menu does, said - the pointer as anywhere on the page, nothing drawn over the PDF; no click follows it)
    const link = p && q ? linkOnPdf(p, q, invalidate) : null;
    const dom = gl.domElement as HTMLCanvasElement;
    const hint = link ? linkHint(link) : "";
    if (dom.title !== hint) dom.title = hint;
    hoverNow.current = hoverAt;
    // (over where an atom read from a figure was drawn: that atom lit in the drawing)
    const hit = p && q ? sheetUnder(p, q) : null;
    const st = store.getState();
    st.setFigureLit(p && q && hit ? atomAtSpot(st.model, p.sha256, hit.page, (q.x - (hit.s.x - hit.s.w / 2)) / pointOf(p), (hit.s.y + hit.s.h / 2 - q.y) / pointOf(p)) : null);
    // (over a compound's number in its text: its structure's card - as in the column; one the column set is left to it)
    const lens = p && q ? lensOn(p, q) : null;
    if (lens || lensHere.current) {
      lensHere.current = !!lens;
      st.setPdfLens(lens);
    }
  };

  /**
   * A drag with the select key under way on a PDF (./pdfPress): its words
   * being selected, or a box drawn - the compound's card let go meanwhile,
   * easing out, and shown again as the button comes up; and the pointer it
   * began with, kept until then.
   */
  const choosing = useRef<{ cursor: string } | null>(null);
  /** Whether the select key is held; and whether the pointer over the canvas is one this sets. */
  const selectHeld = useRef(false);
  const cursorMine = useRef(false);
  /**
   * The pointer over a PDF at full size with the select key held: the text
   * cursor over its words, where they can be read, a cross over a figure or
   * where there are none - what a drag there begins. Nothing is drawn on the
   * PDF. Without the key, or off its pages, the pointer is let go to what it
   * was, where this set it.
   */
  const cursorAt = (p: PdfItem | null, q?: { x: number; y: number }) => {
    const dom = gl.domElement as HTMLCanvasElement;
    const k = p && q && !p.icon && selectHeld.current ? keyedAt(p, q) : null;
    const want = choosing.current?.cursor ?? (k ? (k.words ? "text" : "crosshair") : null);
    if (want) {
      if (dom.style.cursor !== want) dom.style.cursor = want;
      cursorMine.current = true;
    } else if (cursorMine.current) {
      cursorMine.current = false;
      if (dom.style.cursor === "text" || dom.style.cursor === "crosshair") dom.style.cursor = "";
    }
  };
  const cursorNow = useRef(cursorAt);
  cursorNow.current = cursorAt;
  useEffect(() => {
    // (again as the key is pressed or let go, the pointer still or not; let go of, the window left)
    const note = (e: KeyboardEvent | PointerEvent) => {
      const held = selectsOnPdf(e);
      if (held === selectHeld.current) return;
      selectHeld.current = held;
      cursorNow.current(hovering.current.p, hovering.current.q);
    };
    const left = () => {
      selectHeld.current = false;
      cursorNow.current(hovering.current.p, hovering.current.q);
    };
    host.addEventListener("keydown", note, true);
    host.addEventListener("keyup", note, true);
    window.addEventListener("pointermove", note, true);
    host.addEventListener("blur", left);
    return () => {
      host.removeEventListener("keydown", note, true);
      host.removeEventListener("keyup", note, true);
      window.removeEventListener("pointermove", note, true);
      host.removeEventListener("blur", left);
    };
  }, [host]);

  /** A point of the page on the screen, in the window's pixels. */
  const toScreen = (x: number, y: number) => {
    const rect = (gl.domElement as HTMLCanvasElement).getBoundingClientRect();
    const v = new THREE.Vector3(x, y, 0).project(camera);
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
  };
  /**
   * The compound's number under a point of a PDF (utils/compoundLens), at a size its words can be read - not on a structure of
   * a figure, which is the structure's own: its card's lens, its word where it lies on the screen. Its PDF's numbers are read
   * through in idle time from the first time its words are under the pointer.
   */
  const lensOn = (p: PdfItem, q: { x: number; y: number }): PdfLens | null => {
    // (none while a drag with the select key selects words or draws a box)
    if (choosing.current) return null;
    const w = wordsOn(p, q);
    if (!w) return null;
    indexOnce(p.sha256, p.pages.length, p.name);
    const figs = figuresHad(p.sha256, w.page, invalidate);
    const k = figs ? figs.findIndex((b) => w.x >= b[0] && w.x <= b[2] && w.y >= b[1] && w.y <= b[3]) : -1;
    const read = figs && k >= 0 ? figureStructuresHad(p.sha256, w.page, figs, k, invalidate) : null;
    if (read && structureAt(read.structures, w.x, w.y, read.marks)) return null;
    const m = mentionUnder(w.t, w.x, w.y, keys.current.altKey);
    if (!m) return null;
    const on = boxOnSheet(m.box, w.sheet, pointOf(p));
    const a = toScreen(on.x0, on.y0);
    const b = toScreen(on.x1, on.y1);
    return { id: p.id, sha256: p.sha256, label: m.label, word: { left: a.x, top: a.y, right: b.x, bottom: b.y }, since: performance.now() };
  };

  /** A PDF taken hold of by a press held on it, lit from where it is held out: or its light let go. */
  const holdPdf = (id: number, held: Motion["held"]) => {
    motion.current.set(id, { ...motion.current.get(id), held });
    redraw();
  };

  /** The page, and the point of it in points from its top left, under a point of the page on a PDF at full size - however small its words are. */
  const spotAt = (p: PdfItem, q: { x: number; y: number }): { page: number; x: number; y: number; sheet: Sheet } | null => {
    const hit = sheetUnder(p, q);
    if (!hit) return null;
    return { page: hit.page, x: (q.x - (hit.s.x - hit.s.w / 2)) / pointOf(p), y: (hit.s.y + hit.s.h / 2 - q.y) / pointOf(p), sheet: hit.s };
  };
  /**
   * What a drag with the select key begins at a point of a PDF at full size,
   * on one of its pages: its words selected - on a letter, or beside one,
   * where they can be read, and not in a figure - from the word there, and
   * on by letters; or a box drawn from there, in a figure, its labels too,
   * where there are no words, or where they are too small to read. None,
   * off its pages.
   */
  const keyedAt = (p: PdfItem, q: { x: number; y: number }) => {
    const spot = spotAt(p, q);
    if (!spot) return null;
    const w = wordsOn(p, q);
    const figures = w ? figuresHad(p.sha256, w.page, invalidate) : null;
    const fig = figures && w ? figureAt(figures, w.x, w.y) : null;
    const letter = w && !fig ? letterNear(w.t, w.x, w.y) : null;
    return { spot, words: w && letter != null ? { ...w, letter } : null };
  };

  /**
   * A press on a PDF. Full size: a drag moves the view, as on empty space;
   * with the select key held as it is pressed (./pdfPress), a drag on its
   * words - where they can be read - selects them, from the word under the
   * press, drawn on as the pointer goes, and in a figure, where there are no
   * words, or where they are too small to read, draws a box; words selected,
   * or a box, pressed are carried out; its pages spread, a click on a page
   * selects it alone, and a drag on that page selected moves it; held still a
   * moment anywhere on it, it is taken hold of whole - lit from the pointer
   * out, as a structure is - selected,
   * and the drag then moves it, as one step. An icon follows a drag at once,
   * and held still is lit and selected likewise. Let go where it was
   * pressed, it is selected - on a link too, which only its right-click
   * menu follows.
   */
  const startMove = (p: PdfItem, e: { stopPropagation: () => void }) => {
    const ev = native(e);
    if ((ev.button ?? 0) !== 0) return;
    const st = store.getState();
    // (what is drawn over it is pressed, not it)
    if (st.hovered.atomId != null || st.hovered.bondId != null || st.hovered3d || st.hoveredArrow != null || st.hoveredPlus != null || st.hoveredCaption != null) return;
    e.stopPropagation();
    keeper.keep(p.id);
    const q = toWorld(ev.clientX, ev.clientY);
    // (the select key held as it is pressed on a page of it at full size - selected or not: a drag selects, its words or a box)
    const keyed = !p.icon && selectsOnPdf(ev) ? keyedAt(p, q) : null;
    // (Ctrl/Cmd and a click: into the selection, or out of it, as a picture is - as the button comes up; with the copy key, a click
    //  selects it. Moved first: a move, or of a copy with the copy key - utils/pressKeys, utils/dragCopy)
    if (!keyed && waitsToSee(ev, IS_MAC, false)) {
      pressWithKeys(store, toWorld, ev, { kind: "pdf", id: p.id }, {
        click: (kind) => {
          const sk = store.getState();
          if (kind === "toggle") sk.togglePdfSel(p.id);
          else if (!sk.selPdfs.has(p.id)) {
            sk.clearSel();
            sk.selectPdfs([p.id]);
          }
          sk.suppressDoubleClick(DOUBLE_CLICK_MS);
        },
      });
      return;
    }
    // (on its words selected, at a size they can be read: the words carried out - or on a box drawn there, the box)
    const w = wordsOn(p, q);
    const spot = spotOn(p, q);
    const sel = st.pdfSel;
    if (!keyed && w && selects(sel) && sel.id === p.id && onSelected(w.t, sel, w.page, w.x, w.y)) {
      lift(p, ev, (screen) => void dragWords(store, p, sel, { x: ev.clientX, y: ev.clientY }, screen), () => store.getState().setPdfSel(null));
      return;
    }
    const box = st.pdfBox;
    if (!keyed && spot && box?.id === p.id && inBox(box, spot.page, spot.x, spot.y)) {
      // (carried out by a drag; a click lets it go, as one on words selected does - it held the page else, every click on it in it)
      lift(p, ev, (screen) => void dragBox(store, p, box, { x: ev.clientX, y: ev.clientY }, screen), () => store.getState().setPdfBox(null));
      return;
    }
    const off = { x: p.x - q.x, y: p.y - q.y };
    const gesture = `move-${performance.now()}`;
    // (its pages spread, the page pressed: a click selects it alone - its name, or between them, the whole PDF)
    const page = p.spread && !p.icon ? spreadPageAt(p, q) : null;
    // (selected - it, or the page pressed alone: a drag moves the selection, not the view - a press held still takes it whole all the same)
    const whole = st.selPdfs.has(p.id);
    const selected = whole || (page != null && st.selPdfPage?.id === p.id && st.selPdfPage.page === page);
    // what a hold there does: take hold of it, whole - not with the select key; an icon is moved at once, and taken hold of held still
    const takes = !keyed && pdfHold(p, { selected: whole }) === "take";
    let mode: "pressed" | "keyed" | "moving" | "selecting" | "boxing" | "panned" = p.icon ? "moving" : keyed ? "keyed" : "pressed";
    let boxDrawn = false;
    let selecting: { first: [WordPlace, WordPlace] } | null = null;
    let hold: number | null = null;
    let panHeld = false;
    const holdPan = () => {
      if (panHeld) return;
      panHeld = true;
      store.getState().beginPanHold(ev.pointerId ?? null);
    };
    if (p.icon || selected || keyed) holdPan();
    // (held long enough: it alone selected, as any other thing on the page is - one selected already stays with the rest; a page of
    //  it selected, the whole PDF in its place)
    let heldDone = false;
    const selectAlone = () => {
      heldDone = true;
      if (whole) return;
      const s = store.getState();
      s.clearSel();
      s.selectPdfs([p.id]);
    };
    const letHoldGo = () => {
      if (hold != null) window.clearTimeout(hold);
      hold = null;
      if (store.getState().pressHold) store.getState().setPressHold(null);
    };
    if (takes) {
      // (lit from where it is held, all of it, as it is held; taken hold of, it moves)
      holdPdf(p.id, { x: q.x - p.x, y: q.y - p.y, start: performance.now() });
      hold = window.setTimeout(() => {
        hold = null;
        mode = "moving";
        dragged.current = { id: p.id, page: null };
        holdPan();
        selectAlone();
        const m = motion.current.get(p.id);
        if (m?.held) holdPdf(p.id, { ...m.held, done: performance.now() });
      }, longPressMs());
    }
    if (keyed) {
      // (the compound's card let go, easing out, until the button comes up; the pointer as the drag begins kept until then)
      choosing.current = { cursor: keyed.words ? "text" : "crosshair" };
      hoverAt(p, q);
      cursorAt(p, q);
    }
    const letLightGo = () => {
      const m = motion.current.get(p.id);
      if (m?.held && m.held.let == null) holdPdf(p.id, { ...m.held, let: performance.now() });
    };
    const onMove = (m: PointerEvent) => {
      if (mode === "keyed" && keyed) {
        // (moved past a click's wobble: on words, the word there selected, drawn on by letters; else a box, from there)
        if (Math.hypot(m.clientX - ev.clientX, m.clientY - ev.clientY) < CLICK_PX) return;
        const on = keyed.words;
        if (on) {
          mode = "selecting";
          const [a, b] = wordAt(on.t, on.letter, on.x);
          selecting = { first: [{ page: on.page, at: a }, { page: on.page, at: b }] };
          store.getState().setPdfSel({ id: p.id, anchor: selecting.first[0], focus: selecting.first[1] });
        } else mode = "boxing";
      }
      if (mode === "boxing" && keyed) {
        // (from where it was pressed to the pointer, on that page)
        const at = keyed.spot;
        const r = toWorld(m.clientX, m.clientY);
        const [pw, ph] = p.pages[at.page] ?? [0, 0];
        const x = Math.min(Math.max((r.x - (at.sheet.x - at.sheet.w / 2)) / pointOf(p), 0), pw);
        const y = Math.min(Math.max((at.sheet.y + at.sheet.h / 2 - r.y) / pointOf(p), 0), ph);
        if (!boxDrawn && Math.hypot(m.clientX - ev.clientX, m.clientY - ev.clientY) < CLICK_PX) return;
        boxDrawn = true;
        store.getState().setPdfBox({ id: p.id, page: at.page, box: [Math.min(at.x, x), Math.min(at.y, y), Math.max(at.x, x), Math.max(at.y, y)] });
        return;
      }
      const k = keyed?.words;
      if (mode === "selecting" && selecting && k) {
        // (by letters, beyond the word first selected)
        const r = toWorld(m.clientX, m.clientY);
        const x = (r.x - (k.sheet.x - k.sheet.w / 2)) / pointOf(p);
        const y = (k.sheet.y + k.sheet.h / 2 - r.y) / pointOf(p);
        const place: WordPlace = { page: k.page, at: placeAt(k.t, x, y) };
        const [a, b] = selecting.first;
        const within = !placeBefore(place, a) && placeBefore(place, b);
        store.getState().setPdfSel(within ? { id: p.id, anchor: a, focus: b } : { id: p.id, anchor: placeBefore(place, a) ? b : a, focus: place });
        return;
      }
      if (mode === "keyed") return;
      const away = Math.hypot(m.clientX - ev.clientX, m.clientY - ev.clientY);
      // (selected - an icon past a click's wobble: the selection dragged; a page selected, it alone)
      if (selected && (mode === "pressed" || (mode === "moving" && p.icon && away >= MOV_PX)) && away >= PAN_PX) {
        // (the selection dragged from here on: its own gesture)
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp, true);
        host.removeEventListener("keydown", onKey, true);
        host.removeEventListener("keyup", onKey, true);
        letHoldGo();
        letLightGo();
        dragSelection(store, toWorld, { x: ev.clientX, y: ev.clientY }, (u) => {
          store.getState().endPanHold(u.pointerId);
          store.getState().suppressDoubleClick(DOUBLE_CLICK_MS);
        });
        return;
      }
      if (mode === "pressed") {
        // (moved before it was held long enough: the view moves, as on empty space)
        if (away < PAN_PX) return;
        mode = "panned";
        letHoldGo();
        letLightGo();
        return;
      }
      if (mode !== "moving" || (p.icon && away < MOV_PX)) return;
      // (an icon dragged before it was held long enough: moved, not selected)
      if (p.icon && hold != null) {
        letHoldGo();
        letLightGo();
      }
      dragged.current = { id: p.id, page: null };
      last = m;
      put(m, m);
    };
    // (moved alone: lined up with what is near as it goes, as the selection is with it alone selected - docs/PRESENTING.md, *Guides*)
    let guide: ReturnType<typeof guideMove> | null = null;
    let last: PointerEvent | null = null;
    const put = (m: PointerEvent, keys: Held) => {
      guide ??= guideMove(store, toWorld, { x: ev.clientX, y: ev.clientY }, { pdf: p.id });
      const r = toWorld(m.clientX, m.clientY);
      const by = guide.step(r.x - q.x, r.y - q.y, keys);
      store.getState().movePdf(p.id, q.x + by.x + off.x, q.y + by.y + off.y, gesture);
    };
    // (Shift and the guides held off from the moment they are pressed or let go, the pointer still or not)
    const onKey = (k: KeyboardEvent) => {
      if (guide && last && k.key !== "Escape") put(last, k);
    };
    const onUp = (u: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      host.removeEventListener("keydown", onKey, true);
      host.removeEventListener("keyup", onKey, true);
      guide?.end();
      dragged.current = null;
      letHoldGo();
      letLightGo();
      if (panHeld) store.getState().endPanHold(u.pointerId);
      if (keyed) {
        // (the compound's card again where the pointer is, easing in; and the pointer as the key held there says)
        choosing.current = null;
        hoverAt(hovering.current.p, hovering.current.q);
        cursorAt(hovering.current.p, hovering.current.q);
      }
      // (a press held - a box drawn, words selected, the PDF taken hold of - ends in a click that lets nothing go)
      if (mode === "boxing" || mode === "selecting" || (mode === "moving" && !p.icon) || heldDone) store.getState().suppressDoubleClick(DOUBLE_CLICK_MS);
      const away = Math.hypot(u.clientX - ev.clientX, u.clientY - ev.clientY);
      // (with the select key, let go where it was pressed: ⌘ and a click puts it in the selection or takes it out, on a Mac)
      if (mode === "keyed" && keyedClick() === "toggle") {
        store.getState().togglePdfSel(p.id);
        store.getState().suppressDoubleClick(DOUBLE_CLICK_MS);
        return;
      }
      // (its pages spread, a click on one: that page selected alone - on it selected, nothing; its name, or between them, the PDF)
      if (page != null && (mode === "pressed" || mode === "keyed") && away < CLICK_PX && !heldDone) {
        store.getState().selectPdfPage(p.id, page);
        return;
      }
      if (mode === "boxing") {
        // (a box drawn next to nothing: let go)
        const b = store.getState().pdfBox;
        if (boxDrawn && b && (b.box[2] - b.box[0] < MIN_BOX_PT || b.box[3] - b.box[1] < MIN_BOX_PT)) store.getState().setPdfBox(null);
        return;
      }
      if (mode === "selecting" || mode === "panned" || away >= CLICK_PX || (mode === "moving" && !p.icon) || heldDone) return;
      // a click: the words selected let go, and the PDF selected, alone - on a link too, with a key or without one
      store.getState().setPdfSel(null);
      if (store.getState().pdfs.some((x) => x.id === p.id)) {
        const s2 = store.getState();
        s2.clearSel();
        s2.selectPdfs([p.id]);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
    host.addEventListener("keydown", onKey, true);
    host.addEventListener("keyup", onKey, true);
  };

  const now = performance.now();
  const cam = camera as THREE.OrthographicCamera;
  const px = 1 / Math.max(cam.zoom, 1e-6);
  const { ways, gone: left } = useMarksApart("pdf", pdfs, lookOf);
  return (
    <group position={[0, 0, Z]}>
      {/* (one put down or taken off comes and goes as any mark does, drawn by the same part till it is gone: ./markPresence) */}
      {[...pdfs.map((p) => ({ p, gone: undefined })), ...left.map((g) => ({ p: g.item, gone: g.key }))].map(({ p, gone }) => (
        <ThingGroup key={p.id} thing={`pdf:${p.id}`}>
        <OnItsWay ways={ways} item={p} gone={gone}>
        {({ strength }) => <PdfStack
          p={p}
          strength={strength < 1 ? strength : undefined}
          gone={!!gone}
          now={now}
          px={px}
          hovered={hoveredPdf === p.id}
          selected={selPdfs.has(p.id)}
          selectedPage={selPdfPage?.id === p.id ? selPdfPage.page : null}
          notHad={notHad.has(p.sha256)}
          locked={locked.has(p.sha256)}
          motion={motion.current.get(p.id)}
          previewOf={(page) => pics.preview(p, page)}
          tilesOf={(page) => pics.tilesOf(p.sha256, page, view.current.level.get(p.id * 100000 + page) ?? 0)}
          marksOf={(page) => marksOn(p, page, pdfSel, found, foundNow, redraw, pdfFlash, pdfBox)}
          onOver={() => {
            keeper.over(p.id);
            store.getState().setHoveredPdf(p.id);
          }}
          onOut={() => {
            hoverAt(null);
            cursorAt(null);
            if (store.getState().hoveredPdf === p.id) store.getState().setHoveredPdf(null);
          }}
          onHover={(q) => {
            hoverAt(p, q);
            cursorAt(p, q);
          }}
          onDown={(e) => startMove(p, e)}
          onTurn={(page) => store.getState().turnPdf(p.id, page)}
          size={size}
          type={{ size: opts.fontPx, font: nameFont, family }}
        />}
        </OnItsWay>
        </ThingGroup>
      ))}
    </group>
  );
}

function PdfStack(props: {
  p: PdfItem;
  /** How strong it is drawn, coming or going; whole, none said. */
  strength?: number;
  /** Off the page, going: nothing of it takes the pointer. */
  gone: boolean;
  now: number;
  px: number;
  hovered: boolean;
  selected: boolean;
  /** Its pages spread, the page selected alone: the selection's frame round it only. */
  selectedPage: number | null;
  /** It could not be had (lib/doc/notHad): its pages crossed. */
  notHad: boolean;
  /** It is locked with a password it was not opened with (lib/doc/locked): a padlock on each page. */
  locked: boolean;
  motion?: Motion;
  previewOf: (page: number) => Pic | null;
  tilesOf: (page: number) => Tile[];
  marksOf: (page: number) => Mark[];
  onOver: () => void;
  onOut: () => void;
  onHover: (q: { x: number; y: number }) => void;
  onDown: (e: { stopPropagation: () => void }) => void;
  onTurn: (page: number) => void;
  size: { width: number; height: number };
  /** The drawing's type: its labels' size, in the page's units, and its font, once it is had. */
  type: { size: number; font: string | null; family: string };
}) {
  const { p, now, px, motion, strength, gone } = props;
  // (its name's letters, set a frame or two after it begins to come: from nothing as they are there, to its strength with it)
  const lettersAt = useRef<number | null>(strength == null ? 0 : null);
  const setAt = lettersAt.current;
  const nameStrength = strength == null ? 1 : gone ? strength : setAt == null || setAt >= 1 ? 0 : Math.max(0, (strength - setAt) / (1 - setAt));
  // (gliding to where it lies, moved by an undo)
  const shift = shifted(motion, now);
  const top = topSheet(p);
  const spread = spreadSheets(p);
  const under = stackSheets(p);
  // how far its pages are spread: 0 stacked, 1 spread, each page on its way after the one before
  const sm = motion?.spread;
  const spreadAt = (i: number) => {
    if (!sm) return p.spread ? 1 : 0;
    const t = Math.min(1, Math.max(0, (now - sm.start - i * SPREAD_STAGGER_MS) / SPREAD_MS));
    const e = ease(t);
    return sm.to ? e : 1 - e;
  };
  const spreading = !!sm && now - sm.start < SPREAD_MS + p.pages.length * SPREAD_STAGGER_MS;
  const showSpread = p.spread || spreading;
  // how large it is: 1 full size, an icon's size made small, or on its way between them
  const small = iconScale(p);
  const im = motion?.icon;
  const it = im ? ease((now - im.start) / ICON_MS) : 1;
  const k = im ? (im.to ? 1 + (small - 1) * it : small + (1 - small) * it) : p.icon ? small : 1;
  // (how much of an icon it is, 0 to 1: its name going under its middle)
  const iconness = small < 1 ? (1 - k) / (1 - small) : 0;
  const atSize = (node: ReactNode) =>
    k === 1 ? (
      node
    ) : (
      <group position={[p.x, p.y, 0]} scale={[k, k, 1]}>
        <group position={[-p.x, -p.y, 0]}>{node}</group>
      </group>
    );
  // (lit, round all of it: hovered, or its page in the column)
  const lit = litOf(motion, now);
  const full = pdfBounds({ ...p, icon: false });
  const b = showSpread
    ? full
    : { x0: p.x + (full.x0 - p.x) * k, x1: p.x + (full.x1 - p.x) * k, y0: p.y + (full.y0 - p.y) * k, y1: p.y + (full.y1 - p.y) * k };
  // (the light round it, its name and its frame chosen: as large on the page at every zoom)
  const pg = pageLength(1);
  const pad = LIT_PAD_PX * pg;
  const light = lit > 0.001 && (
    <mesh position={[(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, -0.02]} scale={[b.x1 - b.x0 + 2 * pad, b.y1 - b.y0 + 2 * pad, 1]}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial color={COLORS.highlight} transparent opacity={lit} depthWrite={false} toneMapped={false} />
    </mesh>
  );
  const held = motion?.held && <HeldLight b={{ x0: b.x0 - pad, x1: b.x1 + pad, y0: b.y0 - pad, y1: b.y1 + pad }} at={{ x: p.x + motion.held.x, y: p.y + motion.held.y }} held={motion.held} now={now} />;
  // its name under it, in the drawing's type: at its left as a page, as
  // small on the screen however near it is seen; under its middle as an
  // icon, at the size of the drawing's labels, as a file's under its icon -
  // and on its way between them
  // (spread: under its pages in their rows, at their left - under the first page, where all lie in places of their own)
  const drawn = glided(motion, spread, now);
  const inRows = p.pages.map((_, i) => i).filter((i) => !placedOwn(p, i));
  const rowsLeft = rowSheets(p)[0];
  const nameX = showSpread ? (inRows.length ? rowsLeft.x - rowsLeft.w / 2 : drawn[0].x - drawn[0].w / 2) : p.x - (top.w * k) / 2 + ((top.w * k) / 2) * iconness;
  const nameY = showSpread ? Math.min(...(inRows.length ? inRows : [0]).map((i) => drawn[i].y - drawn[i].h / 2)) : b.y0;
  const nameSize = 12 * pg * (1 - iconness) + props.type.size * iconness;
  const nameGap = 14 * pg * (1 - iconness) + 0.4 * props.type.size * iconness;
  const nameWidth = Math.max(120 * pg, top.w) * (1 - iconness) + ICON_NAME_WIDTH * scaleOf(p) * iconness;
  const name = (
    <group position={[nameX, nameY - nameGap, 0.01]}>
      {/* (troika takes a share of the text's width as its anchor; drei's types do not say so) */}
      <Text
        font={props.type.font ?? undefined}
        fontSize={nameSize}
        anchorX={`${50 * iconness}%` as unknown as number}
        anchorY="top"
        color={GRAY}
        fillOpacity={nameStrength}
        onSync={() => (lettersAt.current ??= strength ?? 1)}
        maxWidth={nameWidth}
        textAlign={iconness > 0.5 ? "center" : "left"}
      >
        {labelFont(props.type.family).shown(shownUnbroken(p.name))}
      </Text>
    </group>
  );

  if (showSpread) {
    // (each page where it is on its way: from the stack, to its row or its own place - gliding there, moved since)
    const sheets = p.pages.map((_, i) => {
      const k = spreadAt(i);
      const from = i === p.page ? top : { ...top, x: top.x + UNDER(i, p), y: top.y - UNDER(i, p) };
      const to = drawn[i];
      return { k, s: { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, w: from.w + (to.w - from.w) * k, h: from.h + (to.h - from.h) * k } as Sheet };
    });
    // (gliding: in the order they lay in before, their numbers coming or going)
    const g = motion?.glide && now - motion.glide.start < GLIDE_MS ? motion.glide : null;
    const gt = g ? ease((now - g.start) / GLIDE_MS) : 1;
    const numberSeen = (i: number) => {
      const is = placedOwn(p, i);
      const was = g ? g.placed.includes(i) : is;
      return is && was ? 1 : is ? gt : was ? 1 - gt : 0;
    };
    return (
      <group position={[shift.dx, shift.dy, 0]} userData={atLevel(p.level)} {...(gone ? NO_POINTER : { onPointerOver: props.onOver, onPointerOut: props.onOut, onPointerDown: props.onDown, onPointerMove: (e: { point: THREE.Vector3 }) => props.onHover(e.point) })}>
        {/* (selected: the selection's frame round each page - a page selected alone, round it only) */}
        {sheets.map(({ s }, i) =>
          props.selected || props.selectedPage === i ? <SelectedFrame key={`f${i}`} b={{ x0: s.x - s.w / 2 - pad, x1: s.x + s.w / 2 + pad, y0: s.y - s.h / 2 - pad, y1: s.y + s.h / 2 + pad }} w={2 * pg} z={0.02 * p.pages.length + 0.22} /> : null,
        )}
        {/* (those in their rows lowest, then those put in places of their own, the last put there on top) */}
        {(g ? g.order : spreadOrder(p)).map((i, n) => {
          const { k, s } = sheets[i];
          const lift = Math.sin(Math.PI * k);
          return <Page key={i} opacity={strength} s={s} pt={p.pages[i]} lift={lift} z={0.02 * n + 0.2 * lift} now={now} px={px} preview={props.previewOf(i)} tiles={props.tilesOf(i)} marks={props.marksOf(i)} ink={inkOnPage(p, i)} notHad={props.notHad} locked={props.locked} />;
        })}
        {/* (lit round each page, not round all of them: they may lie far apart) */}
        {lit > 0.001 &&
          sheets.map(({ s }, i) => (
            <mesh key={`lit${i}`} position={[s.x, s.y, -0.02]} scale={[s.w + 2 * pad, s.h + 2 * pad, 1]}>
              <planeGeometry args={[1, 1]} />
              <meshBasicMaterial color={COLORS.highlight} transparent opacity={lit} depthWrite={false} toneMapped={false} />
            </mesh>
          ))}
        {held}
        {name}
        {/* (what is wrong with it - it could not be had - said in the mark beside its pages' top right corner, its words in its tip) */}
        <NoticeAt at={[greatest(sheets.map(({ s }) => s.x + s.w / 2)), greatest(sheets.map(({ s }) => s.y + s.h / 2)), NOTICE_Z]} notes={props.notHad && !gone ? NOT_HAD_WORDS : NO_WORDS} />
        {/* (a page in a place of its own: its number under it, as the name lies under the rest - over every page, as they may lie over it) */}
        {p.pages.map((_, i) =>
          numberSeen(i) > 0.001 ? (
            <group key={`n${i}`} position={[sheets[i].s.x - sheets[i].s.w / 2, sheets[i].s.y - sheets[i].s.h / 2 - 14 * pg, 0.02 * p.pages.length + 0.21]}>
              <Text font={props.type.font ?? undefined} fontSize={12 * pg} anchorX="left" anchorY="top" color={GRAY} fillOpacity={sheets[i].k * numberSeen(i) * (strength ?? 1)}>
                {`${i + 1} / ${p.pages.length}`}
              </Text>
            </group>
          ) : null,
        )}
      </group>
    );
  }

  // turned: the page that went lifts toward the viewer and goes under, fading
  const tm = motion?.turned;
  const tt = tm ? Math.min(1, (now - tm.start) / TURN_MS) : 1;
  const going = tm && tt < 1 ? tm.page : null;
  const forward = tm ? p.page > tm.page : true;
  // (its corners turn its pages full size only)
  const hasNext = p.page < p.pages.length - 1 && k === 1;
  const hasPrev = p.page > 0 && k === 1;
  const fold = FOLD_PX * pg;
  const foldReach = reachAt(FOLD_PX, 1 / px, fold);
  // (what is drawn made smaller is drawn with a screen's pixel the larger)
  const inPx = px / k;
  return (
    <group position={[shift.dx, shift.dy, 0]} userData={atLevel(p.level)} {...(gone ? NO_POINTER : { onPointerOver: props.onOver, onPointerOut: props.onOut, onPointerDown: props.onDown, onPointerMove: (e: { point: THREE.Vector3 }) => props.onHover(e.point) })}>
      {props.selected && <SelectedFrame b={{ x0: b.x0 - pad, x1: b.x1 + pad, y0: b.y0 - pad, y1: b.y1 + pad }} w={2 * pg} z={0.45} />}
      {atSize(
        <>
          {under.map((s, i) => (
            <BlankSheet key={i} s={s} z={0.01 * i} opacity={strength} />
          ))}
          <Page opacity={strength} s={top} pt={p.pages[p.page]} lift={0} z={0.06} now={now} px={inPx} preview={props.previewOf(p.page)} tiles={props.tilesOf(p.page)} marks={k === 1 ? props.marksOf(p.page) : undefined} ink={inkOnPage(p, p.page)} notHad={props.notHad} locked={props.locked} />
      {going != null && (
        <Page
          pt={p.pages[going]}
          s={{
            ...top,
            x: top.x + (forward ? 1 : -1) * ease(tt) * top.w * 0.12,
            y: top.y - ease(tt) * top.h * 0.04,
          }}
          lift={Math.sin(Math.PI * Math.min(1, tt * 1.2))}
          z={0.3}
          opacity={1 - ease(tt)}
          now={now}
          px={inPx}
          preview={props.previewOf(going)}
          tiles={[]}
        />
      )}
        </>,
      )}
      {props.hovered && hasNext && <Fold s={top} size={fold} reach={foldReach} corner="right" onTurn={() => props.onTurn(p.page + 1)} />}
      {props.hovered && hasPrev && <Fold s={top} size={fold} reach={foldReach} corner="left" onTurn={() => props.onTurn(p.page - 1)} />}
      {light}
      {held}
      {name}
      {/* (what is wrong with it - it could not be had - said in the mark beside its top right corner, its words in its tip) */}
      <NoticeAt at={[b.x1, b.y1, NOTICE_Z]} notes={props.notHad && !gone ? NOT_HAD_WORDS : NO_WORDS} />
    </group>
  );
}

/**
 * What moves of a PDF: a page turned (the one that went), its pages spread
 * or gathered, it made an icon or full size, its light coming or going; and
 * it taken hold of by a press held on it, all of it - where, from its
 * middle, since when, whether it has been, and when it was let go.
 */
type Motion = {
  turned?: { page: number; start: number };
  spread?: { to: boolean; start: number };
  icon?: { to: boolean; start: number };
  lit?: { on: boolean; start: number; from: number };
  held?: { x: number; y: number; start: number; done?: boolean; let?: number };
  /** Its pages spread gliding to where they lie now, from where they were drawn: in the order they lay in, and which were in places of their own, before. */
  glide?: { from: Sheet[]; start: number; order: number[]; placed: number[] };
  /** It all gliding to where it lies now, moved by an undo or a redo: how far from there it was drawn as it began. */
  shift?: { dx: number; dy: number; start: number };
};

/** How far from where it lies a PDF is drawn now, gliding there - none, once it is there. */
function shifted(m: Motion | undefined, now: number): { dx: number; dy: number } {
  const s = m?.shift;
  if (!s) return { dx: 0, dy: 0 };
  const k = 1 - ease((now - s.start) / GLIDE_MS);
  return k <= 0 ? { dx: 0, dy: 0 } : { dx: s.dx * k, dy: s.dy * k };
}

/** The selection's frame round a box of the page, `w` thick, on the screen's pixels as `px` says. */
function SelectedFrame({ b, w, z }: { b: { x0: number; x1: number; y0: number; y1: number }; w: number; z: number }) {
  const sides: [number, number, number, number][] = [
    [(b.x0 + b.x1) / 2, b.y1 + w / 2, b.x1 - b.x0 + 2 * w, w],
    [(b.x0 + b.x1) / 2, b.y0 - w / 2, b.x1 - b.x0 + 2 * w, w],
    [b.x0 - w / 2, (b.y0 + b.y1) / 2, w, b.y1 - b.y0],
    [b.x1 + w / 2, (b.y0 + b.y1) / 2, w, b.y1 - b.y0],
  ];
  return (
    <>
      {sides.map(([x, y, sw, sh], i) => (
        <mesh key={i} position={[x, y, z]} scale={[sw, sh, 1]} userData={OVER_ALL}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial color={COLORS.highlight} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

/** Where a PDF's pages spread are drawn now: where they lie, `to`, or on their way there, gliding. */
function glided(m: Motion | undefined, to: Sheet[], now: number): Sheet[] {
  const g = m?.glide;
  if (!g) return to;
  const t = ease((now - g.start) / GLIDE_MS);
  if (t >= 1) return to;
  return to.map((s, i) => {
    const f = g.from[i];
    return f ? { ...s, x: f.x + (s.x - f.x) * t, y: f.y + (s.y - f.y) * t } : s;
  });
}

/** How lit a PDF is now, easing to lit or not. */
function litOf(m: Motion | undefined, now: number): number {
  if (!m?.lit) return 0;
  const to = m.lit.on ? LIT : 0;
  return m.lit.from + (to - m.lit.from) * ease((now - m.lit.start) / FADE_MS);
}

/** Where page `i` lies in the stack before it is spread: on top, or under it. */
const UNDER = (i: number, p: PdfItem) => Math.min(4, Math.abs(i - p.page)) * 0.7;

/** A sheet with nothing on it yet: white, its edge a hairline. */
function BlankSheet({ s, z, opacity }: { s: Sheet; z: number; /** How strong, its PDF coming or going. */ opacity?: number }) {
  const way = opacity != null;
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)), []);
  return (
    <group position={[s.x, s.y, z]}>
      <mesh scale={[s.w, s.h, 1]}>
        <planeGeometry args={[1, 1]} />
        {/* (made anew as it comes to be whole: one that lets the page through is told so as it is made) */}
        <meshBasicMaterial key={way ? "way" : "there"} color="#ffffff" transparent={way} opacity={opacity ?? 1} toneMapped={false} />
      </mesh>
      <lineSegments geometry={edges} scale={[s.w, s.h, 1]}>
        <lineBasicMaterial key={way ? "way" : "there"} color={LINE} transparent={way} opacity={opacity ?? 1} toneMapped={false} />
      </lineSegments>
    </group>
  );
}

const NO_POINTER = {};
/** A PDF is the same one whatever page is shown of it and however it lies: it comes and goes only. */
const ALIKE = { form: "", colour: "" };
const lookOf = () => ALIKE;

/** The corner of the page on top that folds as the stack is hovered: pressed, the next page - or, on the left, the one before - comes on top. */
function Fold({ s, size, reach, corner, onTurn }: { s: Sheet; size: number; reach: number; corner: "left" | "right"; onTurn: () => void }) {
  const shape = useMemo(() => {
    const g = new THREE.Shape();
    g.moveTo(0, 0);
    g.lineTo(1, 0);
    g.lineTo(0, 1);
    g.closePath();
    return g;
  }, []);
  const sign = corner === "right" ? -1 : 1;
  const x = corner === "right" ? s.x + s.w / 2 : s.x - s.w / 2;
  const y = s.y - s.h / 2;
  return (
    <group
      position={[x, y, 0.4]}
      onPointerDown={(e) => {
        e.stopPropagation();
        onTurn();
      }}
    >
      {/* (what a press takes: the hand's reach on the screen, unseen) */}
      <mesh scale={[sign * reach, reach, 1]}>
        <shapeGeometry args={[shape]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <group scale={[sign * size, size, 1]}>
        <mesh>
          <shapeGeometry args={[shape]} />
          <meshBasicMaterial color={BASE} toneMapped={false} />
        </mesh>
        <lineSegments>
          <edgesGeometry args={[new THREE.ShapeGeometry(shape)]} />
          <lineBasicMaterial color={LINE} toneMapped={false} />
        </lineSegments>
      </group>
    </group>
  );
}
