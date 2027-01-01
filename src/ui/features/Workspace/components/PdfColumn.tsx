/**
 * A PDF read in the column, drawn on the canvas (docs/PDF.md, *In the
 * column*, *One canvas*): the column lies over the canvas's right side, its
 * header in HTML (TextColumn), and what is read under it is drawn here, in
 * a view of its own - its pages one under another, as wide as the column,
 * where the column's reader says it is read (pdfColumnReader).
 *
 * The canvas is then drawn in three goes: the page, as ever; the column's
 * part of it, cut off where the column is; and what is on its way between
 * them - a page rising from the stack and going into the column as it
 * opens, growing to its width, or going back down to the stack as it is
 * closed; words, and boxes, carried out of a PDF (WordsFlight,
 * PictureFlight), over both.
 *
 * The page most in view is the page on top of the stack on the page, and a
 * page turned there is gone to here: the two are one thing.
 *
 * A text read in the column is drawn in its pass likewise, on a sheet of
 * its own (ColumnText).
 *
 * Another tab chosen, the pass draws what it shows from the next frame on,
 * and over it, going out, a picture of what it drew till then (columnOver).
 */
import * as THREE from "three";
import { frameStep } from "../../../theme/motion";
import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal, useFrame, useThree } from "@react-three/fiber";
import { useEditor, useEditorStore } from "../store";
import type { EditorState, PdfFlight, PdfItem, PictureFlight as PictureFlightState, WordsFlight as WordsFlightState, WorkspaceText } from "../store/types";
import { pdfRoom, pointOf, scaleOf, shownSheet, topSheet } from "../../../../lib/pdf/layout";
import { columnWidthFor } from "../utils/texts";
import { allKeptBeside, viewBesideColumn } from "./coverLayer";
import { besideColumn, setViewGoal, viewGoalOf } from "./viewGoal";
import { pagesInView } from "../../../../lib/pdf/column";
import { readForgotten, readWhenIdle } from "./pageReads";
import { BASE, levelFor, MOVING_ASK_MS, MOVING_KEEP_MS, Page, QUICK, TILE, usePictures } from "./pdfPictures";
import { pickedStructure } from "../utils/pdfStructures";
import { FLASH_MS, marksOn } from "./pdfMarks";
import { HEADER_PX, readerOf } from "./pdfColumnReader";
import { ease, SETTLE_MS } from "./Pdfs2D";
import WordsFlight from "./WordsFlight";
import PictureFlight from "./PictureFlight";
import ColumnText from "./ColumnText";
import { columnDrawn, type ColumnLast } from "./columnDrawn";
import MarkdownText from "./MarkdownText";
import TextFlight, { MarkdownFlight } from "./TextFlight";
import { columnSettingAt, sheetSetting } from "./textFlightSetting";
import { iconScaleOf, sheetOfText } from "../utils/textSheets";
import { bodyBoxOf } from "../utils/textBody";
import { columnText, keepColumnTexts, markdownReaderOf, useShowsSource } from "../../TextEditor/columnText";
import { readMarkdown } from "../../../../lib/text/markdown";
import { layOut } from "../../TextEditor/markdownLayout";
import { measureText } from "../../TextEditor/markdownType";
import { spotMoving } from "./figureTie";
import { inkOnPage } from "../utils/pdfInk";
import { useLocked } from "../../../../lib/doc/locked";
import { drawPage, drawPicture } from "../pageGl/drawPage";
import { columnOverOf } from "./columnOver";

/** How long a page takes between the page and the column, in ms; and a text's lines, once settled, to hand over to the column's own. */
export const FLIGHT_MS = 420;
const HANDOVER_MS = 140;
/** How far toward the column an output's lines, or a log's, have come out of its molecule or its step once they are quite seen. */
const OUT_FADE = 0.35;
/** How long a text's flight waits at most for its lines to be laid out, in ms. */
const READY_MOST_MS = 250;

/** A rectangle on the canvas, in CSS pixels from its top left. */
type Rect = { x: number; y: number; w: number; h: number };

/** A page of the PDF read there, by its name in the column's scene. */
const pageName = (page: number) => `page-${page}`;

/** What the column's pass drew, kept as it is about to draw something else: its dots, as large as they were on the canvas, in CSS pixels. */
type Kept = { dots: THREE.FramebufferTexture; w: number; h: number };

/** Tells of the change of `what` before anything of it is changed in the scenes: what is drawn can still be drawn as it was. */
class Before extends Component<{ what: string; changes: () => void }> {
  getSnapshotBeforeUpdate(was: { what: string }) {
    if (was.what !== this.props.what) this.props.changes();
    return null;
  }
  componentDidUpdate() {}
  render() {
    return null;
  }
}

export default function PdfColumn() {
  const store = useEditorStore();
  const { camera, size, invalidate, get } = useThree();
  const open = useEditor((s) => s.textsOpen);
  const shown = useEditor((s) => s.pdfShown);
  const cover = useEditor((s) => s.cover);
  const pdfs = useEditor((s) => s.pdfs);
  const flight = useEditor((s) => s.pdfFlight);
  const words = useEditor((s) => s.pdfWords);
  const picture = useEditor((s) => s.pdfPicture);
  const texts = useEditor((s) => s.texts);
  // (none under the slides' steps, listed over it)
  const textShown = useEditor((s) => (s.stepListShown ? null : s.textShown));
  // (what the column's chosen tab names; shutting, what it showed, as it slides away - columnDrawn)
  const last = useRef<ColumnLast>({ pdf: null, text: null });
  const reading = pdfs.some((p) => p.id === shown && p.reading);
  const drawn = columnDrawn({ open, cover, pdf: shown, pdfRead: reading, text: textShown }, last.current);
  last.current = drawn.last;
  const pdf = pdfs.find((p) => p.id === drawn.pdf) ?? null;
  // (a PDF gone from the column - shut, or another read there: its pages read again, should it come back)
  const drawnSha = pdf?.sha256;
  useEffect(() => (drawnSha ? () => readForgotten(drawnSha) : undefined), [drawnSha]);
  const text = pdf ? null : (texts.find((t) => t.id === drawn.text) ?? null);
  // what the column shows going over from one tab to another (columnOver): what the pass drew kept as a picture as it is about to draw
  // something else, and the pass there till that is gone, whatever it has to draw. Stepped, while there is one, by the frames drawn
  // here, before the pass draws; by the screen's alone where only the page's HTML changes: nothing is drawn again for that
  const over = columnOverOf(store);
  const kept = useRef<Kept | null>(null);
  useLayoutEffect(() => {
    let frame = 0;
    let last = 0;
    const next = (t: number) => {
      frame = 0;
      if (kept.current) return;
      const dt = (t - last) / 1000;
      last = t;
      if (over.step(dt)) frame = requestAnimationFrame(next);
    };
    over.drawnBy({
      draws: () => get().frameloop !== "never",
      ask: () => {
        if (kept.current) return get().invalidate();
        if (frame) return;
        last = 0;
        frame = requestAnimationFrame(next);
      },
    });
    return () => {
      cancelAnimationFrame(frame);
      over.drawnBy(null);
    };
  }, [over, get]);
  useFrame((_, dt) => {
    if (kept.current && over.step(dt)) invalidate();
  });
  // (the page put away on the way, another tab of the window's in front: no frame comes to end it, so it ends)
  const away = useThree((s) => s.frameloop === "never");
  useLayoutEffect(() => {
    if (away) over.putAway();
  }, [away, over]);
  const source = useShowsSource(store, text?.id ?? null);
  const what = pdf ? `pdf-${pdf.id}` : text ? `text-${text.id}-${text.markdown && !source ? "read" : "write"}` : "";
  const taken = useRef<(() => Kept | null) | null>(null);
  const [, setLetGo] = useState(0);
  const drew = useRef(what);
  const leaves = drew.current !== what && over.canvasSeen();
  useLayoutEffect(() => {
    drew.current = what;
  }, [what]);
  const changes = () => {
    const now = over.canvasSeen() ? taken.current?.() : null;
    if (!now) return;
    kept.current = now;
    over.keep(() => {
      now.dots.dispose();
      if (kept.current !== now) return;
      kept.current = null;
      // (the pass there for it alone goes with it)
      if (!drew.current) setLetGo((n) => n + 1);
    });
  };
  // (a text on its way between its sheet and the column)
  const textFlight = useEditor((s) => s.textFlight);
  const flownText = textFlight ? (texts.find((t) => t.id === textFlight.id) ?? null) : null;
  // (one with no body on the page to go from or to: none goes - the column opens or shuts on it as it is)
  const flownBody = flownText ? bodyBoxOf(store.getState(), flownText) : null;
  useEffect(() => {
    if (textFlight && !flownBody) store.getState().endTextFlight();
  }, [textFlight, flownBody, store]);
  // a text read from its sheet, the column opening on it: the view eases, as for a PDF, so that the sheet is beside the column
  const textRising = textFlight?.to === "column" ? textFlight.start : null;
  useLayoutEffect(() => {
    if (textRising == null) return;
    const st = store.getState();
    const t = st.texts.find((x) => x.id === st.textFlight?.id);
    const body = t ? bodyBoxOf(st, t) : null;
    if (!body) return;
    const cam = camera as THREE.OrthographicCamera;
    const goal = viewGoalOf(cam);
    const view = { zoom: goal?.zoom ?? cam.zoom, x: goal?.x ?? cam.position.x, y: goal?.y ?? cam.position.y };
    const final = columnWidthFor(size.width, false, null);
    if (allKeptBeside(st, view, size, final, body)) return;
    const to = viewBesideColumn(view, size, { now: st.cover, final }, body);
    if (!to) return;
    setViewGoal(cam, Math.abs(final - st.cover) > 0.5 ? besideColumn(to) : to);
    invalidate();
    // (as the text sets off, once)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textRising]);
  useEffect(
    () =>
      keepColumnTexts(
        store,
        texts.map((t) => t.id),
      ),
    [store, texts],
  );
  const flown = flight ? (pdfs.find((p) => p.id === flight.id) ?? null) : null;
  // a PDF read in the column, the column opening on it over most of the
  // canvas: the view eases, as the column opens, so that the PDF is all in
  // what is left in view - smaller, where it would not be
  const rising = flight?.to === "column" ? flight.start : null;
  useLayoutEffect(() => {
    if (rising == null) return;
    const st = store.getState();
    const p = st.pdfs.find((x) => x.id === st.pdfFlight?.id);
    if (!p) return;
    const cam = camera as THREE.OrthographicCamera;
    const goal = viewGoalOf(cam);
    const view = { zoom: goal?.zoom ?? cam.zoom, x: goal?.x ?? cam.position.x, y: goal?.y ?? cam.position.y };
    const final = columnWidthFor(size.width, true, st.pdfColumnWidth);
    if (allKeptBeside(st, view, size, final, pdfRoom(p))) return;
    const to = viewBesideColumn(view, size, { now: st.cover, final }, pdfRoom(p));
    if (!to) return;
    setViewGoal(cam, Math.abs(final - st.cover) > 0.5 ? besideColumn(to) : to);
    invalidate();
    // (as the flight sets off, once)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rising]);
  const passes = pdf || text || flown || flownBody || words || picture || kept.current || leaves;
  return (
    <>
      <Before what={what} changes={changes} />
      {passes && (
        <ColumnPass
          pdf={pdf}
          text={text}
          flight={flight && flown ? flight : null}
          flown={flown}
          textFlight={textFlight && flownText && flownBody ? textFlight : null}
          flownText={flownBody ? flownText : null}
          words={words}
          picture={picture}
          kept={kept}
          taken={taken}
        />
      )}
    </>
  );
}

function ColumnPass({
  pdf,
  text,
  flight,
  flown,
  textFlight,
  flownText,
  words,
  picture,
  kept,
  taken,
}: {
  pdf: PdfItem | null;
  text: WorkspaceText | null;
  flight: PdfFlight | null;
  flown: PdfItem | null;
  textFlight: EditorState["textFlight"];
  flownText: WorkspaceText | null;
  words: WordsFlightState | null;
  picture: PictureFlightState | null;
  /** What the column showed before, going from over what it shows. */
  kept: RefObject<Kept | null>;
  /** Given how a picture is taken of what the column's pass draws. */
  taken: RefObject<(() => Kept | null) | null>;
}) {
  const store = useEditorStore();
  const { gl, size, invalidate, camera } = useThree();
  // (a Markdown text read formatted, unless its source is being written)
  const source = useShowsSource(store, text?.id ?? null);
  const formatted = !!text?.markdown && !source;
  const cover = useEditor((s) => s.cover);
  const width = useEditor((s) => s.columnWidth);
  // (words selected, and places found, marked on the pages)
  const pdfSel = useEditor((s) => s.pdfSel);
  const pdfFind = useEditor((s) => s.pdfFind);
  const pdfFlash = useEditor((s) => s.pdfFlash);
  // (those locked with a password not given: a padlock on each page)
  const locked = useLocked((s) => s.shas);
  const pdfBox = useEditor((s) => s.pdfBox);
  // (structures picked, and the one under the pointer: docs/PDF.md, *Structures picked from a PDF*)
  const structureLit = useEditor((s) => s.pdfStructureLit);
  const structuresPicked = useEditor((s) => s.pdfStructures);
  const [, setTick] = useState(0);
  const redraw = useCallback(() => {
    setTick((t) => t + 1);
    invalidate();
  }, [invalidate]);
  const pics = usePictures(redraw);
  const reader = readerOf(store);
  const tall = Math.max(1, size.height - HEADER_PX);

  // where a page going back to the stack set off from: where it was on the
  // screen as the column began to shut, or went on to something else - it
  // lifts from there, and does not go away with the column
  const from = useRef<{ start: number; rect: Rect } | null>(null);
  if (flight?.to === "page" && from.current?.start !== flight.start && reader.id === flight.id) {
    const { l, top, left } = reader.seen();
    const p = l.pages[flight.page];
    const x0 = size.width - store.getState().cover;
    if (p) from.current = { start: flight.start, rect: { x: x0 + p.x - left, y: HEADER_PX + p.y - top, w: p.w, h: p.h } };
  }
  // (its size first, as far as it is known: a place asked for in it is worked out at it)
  reader.width = width;
  reader.tall = tall;
  if (pdf) reader.take(pdf);
  useEffect(() => {
    reader.redraw = redraw;
    return () => {
      reader.redraw = () => {};
      reader.letGo();
      pics.held.clear();
    };
  }, [reader, redraw, pics]);
  // (the column sliding, or made wider: drawn again)
  useEffect(() => invalidate(), [cover, width, invalidate]);

  // a page turned on the page - or undone, or gone to from the menu - is gone
  // to here (before the next frame, which would otherwise bring the page the
  // column is on back on top)
  const pageOnTop = pdf?.page;
  const pdfId = pdf?.id;
  useLayoutEffect(() => {
    // (as it is now, not as it was drawn: a page the column came to since is its own)
    const now = store.getState().pdfs.find((p) => p.id === pdfId)?.page;
    if (pageOnTop == null || now !== pageOnTop || now === reader.page) return;
    reader.page = now;
    reader.goTo(now);
  }, [pageOnTop, pdfId, reader, store]);

  const scene = useMemo(() => {
    const s = new THREE.Scene();
    s.background = new THREE.Color(BASE);
    return s;
  }, []);
  const textScene = useMemo(() => {
    const s = new THREE.Scene();
    s.background = new THREE.Color("#ffffff");
    return s;
  }, []);
  const cam = useMemo(() => new THREE.OrthographicCamera(0, 1, 0, -1, 0.1, 100), []);
  const flightScene = useMemo(() => new THREE.Scene(), []);
  const flightCam = useMemo(() => new THREE.OrthographicCamera(0, 1, 0, -1, 0.1, 100), []);
  useEffect(() => {
    cam.position.set(0, 0, 10);
    flightCam.position.set(0, 0, 10);
  }, [cam, flightCam]);

  /** What the column shows drawn where it is, cut off where it covers the page: laid out as wide as `wide`; over it, going, what it showed before. */
  const drawColumn = (r: THREE.WebGLRenderer, wide: number) => {
    const { width: W } = size;
    const covered = store.getState().cover;
    cam.left = 0;
    cam.right = wide;
    cam.top = 0;
    cam.bottom = -tall;
    cam.updateProjectionMatrix();
    r.autoClear = false;
    r.setScissorTest(true);
    r.setScissor(W - covered, 0, covered, tall);
    r.setViewport(W - covered, 0, wide, tall);
    r.render(pdf ? scene : textScene, cam);
    const was = kept.current;
    const strength = was ? columnOverOf(store).picture() : 0;
    if (was && strength > 0) {
      r.setViewport(W - covered, tall - was.h, was.w, was.h);
      drawPicture(r, was.dots, strength);
    }
    r.setScissorTest(false);
    r.setViewport(0, 0, W, size.height);
    r.autoClear = true;
  };
  // a picture of that as it was last drawn, taken before the scenes are changed (`Before`) - the page that lifts off to its stack is
  // drawn on its way, and is not left in it
  useLayoutEffect(() => {
    taken.current = () => {
      const { cover: covered, pdfFlight } = store.getState();
      const dpr = gl.getPixelRatio();
      const [w, h] = [Math.round(covered * dpr), Math.round(tall * dpr)];
      if (covered <= 0.5 || h < 1) return null;
      const lifts = pdfFlight?.to === "page" && pdfFlight.id === pdf?.id ? scene.getObjectByName(pageName(pdfFlight.page)) : undefined;
      if (lifts) lifts.visible = false;
      drawColumn(gl, cam.right);
      if (lifts) lifts.visible = true;
      const dots = new THREE.FramebufferTexture(w, h);
      gl.copyFramebufferToTexture(dots, new THREE.Vector2(Math.round((size.width - covered) * dpr), 0));
      invalidate();
      return { dots, w: w / dpr, h: h / dpr };
    };
  });
  useEffect(() => () => void (taken.current = null), [taken]);

  // (and which way the column last went: up, -1, or down, 1 - where its tiles are asked for ahead)
  // (and its scale, when that last changed, and when tiles were last asked for as it went)
  const clock = useRef({ last: performance.now(), still: 0, levels: new Map<number, number>(), top: 0, way: 0, scale: 0, scaledAt: 0, movingAsked: 0 });
  useFrame(({ gl: r, scene: page, camera }) => {
    const now = performance.now();
    const c = clock.current;
    const dt = frameStep((now - c.last) / 1000);
    c.last = now;
    const st = store.getState();

    // the column: easing where it is sent, the page most in view said as it
    // goes, and on top on the page once it rests
    if (pdf && reader.id === pdf.id) {
      const going = reader.step(dt);
      if (reader.pageNow().changed) reader.tell("page");
      const { top: at, l: shown } = reader.seen();
      if (going && at !== c.top) c.way = Math.sign(at - c.top);
      c.top = at;
      if (shown.scale !== c.scale) {
        c.scale = shown.scale;
        c.scaledAt = now;
      }
      if (going) {
        c.still = now;
        redraw();
        // (scrolled at the same scale: the tiles coming into view asked for as they come, every so often; a zoom waits)
        if (now - c.scaledAt > SETTLE_MS && now - c.movingAsked >= MOVING_ASK_MS) {
          c.movingAsked = now;
          askTiles(now, true);
        }
      } else {
        const onTop = st.pdfs.find((p) => p.id === pdf.id)?.page;
        if (onTop != null && onTop !== reader.page) st.readToPage(pdf.id, onTop, reader.page);
        // the tiles of the pages in view, once it has been still a moment
        if (now - c.still > SETTLE_MS) askTiles(now);
        else window.setTimeout(() => invalidate(), SETTLE_MS + 20);
      }
      // (a tile come shown this frame, one a frame)
      pics.reveal(1, (tex) => r.initTexture(tex));
      if (pics.fading(now)) redraw();
      // (a place shown marked, fading)
      if (st.pdfFlash && now - st.pdfFlash.start < FLASH_MS + 80) redraw();
      if (spotMoving(now)) redraw();
    }
    // a page between the page and the column - or a text, handing over once there
    if (flight) {
      if (now - flight.start >= FLIGHT_MS) st.endPdfFlight();
      redraw();
    }
    if (textFlight) {
      const begun = textBegun.current?.start === textFlight.start ? textBegun.current.at : null;
      if (begun != null && now - begun >= FLIGHT_MS + HANDOVER_MS) st.endTextFlight();
      // (one never ready - its lines not laid out - set off all the same, a moment on)
      else if (begun == null && now - textFlight.start > READY_MOST_MS) textBegun.current = { start: textFlight.start, at: now };
      redraw();
    }

    // drawn: the page; the column's part, cut off where it is; the page on its way
    const W = size.width;
    const H = size.height;
    const covered = st.cover;
    // (the page drawn only beside the column, where the column runs the whole height: under it, the column's own
    // background covers all of it - drawing it there, every frame of a scroll, kept the graphics card full)
    const shows = (pdf || text || kept.current) && covered > 0.5;
    const beside = shows && tall >= H - 0.5;
    r.autoClear = true;
    r.setScissorTest(false);
    r.setViewport(0, 0, W, H);
    if (beside) {
      r.clear();
      r.autoClear = false;
      r.setScissorTest(true);
      r.setScissor(0, 0, Math.max(0, W - covered), H);
    }
    if (drawPage(store, r, page, camera)) invalidate();
    r.setScissorTest(false);
    if (shows) drawColumn(r, reader.width);
    if (flight || textFlight || words || picture) {
      flightCam.left = 0;
      flightCam.right = W;
      flightCam.top = 0;
      flightCam.bottom = -H;
      flightCam.updateProjectionMatrix();
      r.autoClear = false;
      r.clearDepth();
      r.render(flightScene, flightCam);
    }
    r.autoClear = true;
  }, 1);

  /** The tiles of the column's pages in view asked for at the level the screen wants. */
  const askTiles = (now: number, moving = false) => {
    if (!pdf) return;
    const { l, top, left } = reader.seen();
    const dpr = gl.getPixelRatio();
    const want = l.scale * dpr;
    // (ahead, the quick level: there soon, when the column goes on)
    const quick = levelFor(want, Math.max(...pdf.pages.map(([w]) => w)), QUICK);
    const held = new Set<string>();
    let asked = false;
    for (const i of pagesInView(l, top, tall)) {
      const p = l.pages[i];
      const part = {
        x0: (left - p.x) / l.scale,
        x1: (left + reader.width - p.x) / l.scale,
        y0: (top - p.y) / l.scale,
        y1: (top + tall - p.y) / l.scale,
      };
      // (quick first, then fine once that has come)
      // (while it scrolls, the level each page has - or, new in view, the quick one - not drawn finer till it stops)
      const level = moving ? (clock.current.levels.get(i) ?? quick) : pics.levelNow(pdf.sha256, i, pdf.pages[i], part, want, now);
      clock.current.levels.set(i, level);
      // (its letters and figures, ready for a press on them: read once it is shown - the column still, its tiles come - in idle time, never holding up its turn)
      if (!moving && (!level || pics.allCome(pdf.sha256, i, pdf.pages[i], level, part, now))) readWhenIdle(pdf.sha256, i);
      if (!level) continue;
      // (the column's own come first, nearest its middle)
      const mid = { x: left + reader.width / 2, y: top + tall / 2 };
      asked =
        pics.ask(
          {
            sha256: pdf.sha256,
            page: i,
            size: pdf.pages[i],
            level,
            part,
            nearness: (ti, tj) => -0.5 + Math.hypot(p.x + ((ti + 0.5) * TILE * l.scale) / level - mid.x, p.y + ((tj + 0.5) * TILE * l.scale) / level - mid.y) * 1e-6,
            stillSince: moving ? () => performance.now() - MOVING_KEEP_MS : () => clock.current.still,
          },
          now,
        ) || asked;
      for (const t of pics.tilesOf(pdf.sha256, i, level)) held.add(t.key);
    }
    // (and, the column still, the small pictures of the pages either side: a fast scroll then comes to a page drawn small, not white)
    if (!moving) {
      const inView = pagesInView(l, top, tall);
      if (inView.length) pics.previewsAround(pdf, inView[Math.floor(inView.length / 2)]);
    }
    // the next screen's worth the way it went, after all in view: there when it goes on
    const way = clock.current.way;
    const level = quick;
    if (level && way) {
      const from = way > 0 ? top + tall : top - tall;
      const mid = { x: left + reader.width / 2, y: top + tall / 2 };
      for (const i of pagesInView(l, from, tall)) {
        const p = l.pages[i];
        asked =
          pics.ask(
            {
              sha256: pdf.sha256,
              page: i,
              size: pdf.pages[i],
              level,
              part: { x0: (left - p.x) / l.scale, x1: (left + reader.width - p.x) / l.scale, y0: (from - p.y) / l.scale, y1: (from + tall - p.y) / l.scale },
              nearness: (ti, tj) => 0.5 + Math.hypot(p.x + ((ti + 0.5) * TILE * l.scale) / level - mid.x, p.y + ((tj + 0.5) * TILE * l.scale) / level - mid.y) * 1e-6,
              stillSince: moving ? () => performance.now() - MOVING_KEEP_MS : () => clock.current.still,
              ahead: true,
            },
            now,
          ) || asked;
      }
    }
    pics.held = held;
    if (asked) redraw();
  };

  /** The structures picked on a page of this PDF, and the one under the pointer there, as they were read. */
  const structuresOnPage = (p: { id: number; sha256: string }, page: number) => {
    const lit = structureLit?.id === p.id && structureLit.page === page ? pickedStructure(p.sha256, structureLit) : null;
    const picked = structuresPicked?.id === p.id ? structuresPicked.picks.filter((k) => k.page === page).flatMap((k) => pickedStructure(p.sha256, k) ?? []) : [];
    return { lit, picked };
  };
  const now = performance.now();
  // the column's pages in view, and those just beyond, to be ready
  const column = (() => {
    if (!pdf || reader.id !== pdf.id) return null;
    const { l, top, left } = reader.seen();
    // (the page on its way, in or out, is the one flying, not one left in the column)
    const hidden = flight?.id === pdf.id ? flight.page : null;
    return pagesInView(l, top, tall, tall / 2)
      .filter((i) => i !== hidden)
      .map((i) => {
        const p = l.pages[i];
        return (
          <group key={i} name={pageName(i)}>
            <Page
              s={{ x: p.x - left + p.w / 2, y: -(p.y - top + p.h / 2), w: p.w, h: p.h }}
              pt={pdf.pages[i]}
              lift={0}
              z={0}
              now={now}
              px={1}
              preview={pics.preview(pdf, i)}
              tiles={pics.tilesOf(pdf.sha256, i, clock.current.levels.get(i) ?? 0)}
              marks={marksOn(pdf, i, pdfSel, pdfFind?.found ?? [], pdfFind ? (pdfFind.found[pdfFind.now] ?? null) : null, redraw, pdfFlash, pdfBox, structuresOnPage(pdf, i))}
              ink={inkOnPage(pdf, i)}
              locked={locked.has(pdf.sha256)}
            />
          </group>
        );
      });
  })();

  // the page on its way: from the stack to its place in the column, or back
  const flying = (() => {
    if (!flight || !flown) return null;
    const t = Math.min(1, (now - flight.start) / FLIGHT_MS);
    const k = ease(t);
    const onPage = stackRect(flown, flight.page);
    let inColumn: Rect | null = null;
    const x0 = size.width - store.getState().cover;
    if (flight.to === "column" && reader.id === flight.id) {
      const { l, top, left } = reader.seen();
      const p = l.pages[flight.page];
      if (p) inColumn = { x: x0 + p.x - left, y: HEADER_PX + p.y - top, w: p.w, h: p.h };
    } else if (flight.to === "page" && from.current?.start === flight.start) inColumn = from.current.rect;
    if (!onPage || !inColumn) return null;
    const [a, b] = flight.to === "column" ? [onPage, inColumn] : [inColumn, onPage];
    const r = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k };
    const level = clock.current.levels.get(flight.page) ?? 0;
    return (
      <Page
        s={{ x: r.x + r.w / 2, y: -(r.y + r.h / 2), w: r.w, h: r.h }}
        pt={flown.pages[flight.page]}
        lift={Math.sin(Math.PI * t)}
        z={0}
        now={now}
        px={1}
        preview={pics.preview(flown, flight.page)}
        tiles={pics.tilesOf(flown.sha256, flight.page, level)}
        locked={locked.has(flown.sha256)}
      />
    );
  })();

  // a text on its way: from its sheet to the column, or back - the column's own lines unseen till it hands over, its sheet
  // in the column at its start when it goes back, as the column shuts
  const textFrom = useRef<{ start: number; rect: Rect } | null>(null);
  // (set off once its lines are laid out: when, for the flight it is)
  const textBegun = useRef<{ start: number; at: number } | null>(null);
  if (textFlight?.to === "page" && textFrom.current?.start !== textFlight.start) {
    textFrom.current = { start: textFlight.start, rect: { x: size.width - store.getState().cover, y: HEADER_PX, w: width, h: tall } };
  }
  const begunAt = textFlight && textBegun.current?.start === textFlight.start ? textBegun.current.at : null;
  const textT = textFlight ? (begunAt == null ? 0 : (now - begunAt) / FLIGHT_MS) : 1;
  // (the column's own lines unseen from when it sets off till it hands over)
  const textHidden = !!textFlight && begunAt != null && (textFlight.to === "page" || textT < 1);
  const textFlying = (() => {
    if (!textFlight || !flownText) return null;
    const b = bodyBoxOf(store.getState(), flownText);
    if (!b) return null;
    const c = camera as THREE.OrthographicCamera;
    const z = c.zoom || 1;
    const s = sheetOfText(flownText);
    const onPage = { x: size.width / 2 + (b.x0 - c.position.x) * z, y: size.height / 2 - (b.y1 - c.position.y) * z, w: (b.x1 - b.x0) * z, h: (b.y1 - b.y0) * z };
    // (from a molecule or a step, not a sheet: coming up out of it, and going down into it, fading)
    const outOfBody = !flownText.at;
    const inColumn = textFlight.to === "column" ? { x: size.width - store.getState().cover, y: HEADER_PX, w: width, h: tall } : textFrom.current?.rect;
    if (!inColumn) return null;
    const t = Math.min(1, textT);
    const k = textFlight.to === "column" ? ease(t) : 1 - ease(t);
    const handing = textT <= 1 ? 1 : Math.max(0, 1 - ((textT - 1) * FLIGHT_MS) / HANDOVER_MS);
    const out = outOfBody ? Math.min(1, k / OUT_FADE) : 1;
    const seen = begunAt == null ? 0 : handing * out;
    const flightStart = textFlight.start;
    const onReady = () => {
      if (textBegun.current?.start === flightStart) return;
      textBegun.current = { start: flightStart, at: performance.now() };
      redraw();
    };
    // (a Markdown text's rows formatted, its sheet's growing into the column's - as the column lays it out, from where it is read)
    if (s.md && !outOfBody) {
      const r = markdownReaderOf(columnText(store, flownText.id, flownText.text), flownText.text);
      const laid = r.viewW ? r.layout : layOut(readMarkdown(flownText.text).blocks, Math.max(120, Math.round(width - 1)), measureText);
      return (
        <MarkdownFlight
          key={flightStart}
          sheet={onPage}
          column={inColumn}
          k={k}
          lift={Math.sin(Math.PI * t)}
          seen={seen}
          onSheet={{ laid: s.md.laid, rows: s.md.rows }}
          inColumn={{ laid, top: r.viewW ? r.scrollTop : 0 }}
          onReady={onReady}
        />
      );
    }
    // (from an icon, its lines as small as it shows them)
    const set = outOfBody ? columnSettingAt(onPage.w, inColumn) : sheetSetting(z * (flownText.icon ? iconScaleOf(s, scaleOf(flownText)) : 1), pointOf(flownText));
    return <TextFlight key={flightStart} sheet={onPage} column={inColumn} set={set} k={k} lift={Math.sin(Math.PI * t)} seen={seen} lines={s.lines} onReady={onReady} />;
  })();

  /** Where a PDF's page lies on the canvas now: on top of its stack, among its pages spread, or on its icon. */
  function stackRect(p: PdfItem, page: number): Rect | null {
    const s = shownSheet(p, page) ?? topSheet(p);
    if (!s) return null;
    const c = camera as THREE.OrthographicCamera;
    const z = c.zoom || 1;
    return {
      x: size.width / 2 + (s.x - s.w / 2 - c.position.x) * z,
      y: size.height / 2 - (s.y + s.h / 2 - c.position.y) * z,
      w: s.w * z,
      h: s.h * z,
    };
  }

  return (
    <>
      {createPortal(<>{column}</>, scene)}
      {createPortal(
        <>{text && (formatted ? <MarkdownText key={`md${text.id}`} text={text} hidden={textHidden} /> : <ColumnText key={text.id} text={text} hidden={textHidden} />)}</>,
        textScene,
      )}
      {createPortal(
        <>
          {flying}
          {textFlying}
          {words && <WordsFlight w={words} />}
          {picture && <PictureFlight f={picture} />}
        </>,
        flightScene,
      )}
    </>
  );
}
