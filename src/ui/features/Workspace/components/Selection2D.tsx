import * as THREE from "three";
import { longPressMs } from "../longPress";
import { pageAt } from "../utils/page";
import { pageLength, reachAt } from "../utils/pageScale";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useEditor, useEditorStore } from "../store";
import { COLORS } from "../../../theme/colors";
import { holdCursor, setCursor } from "../../../theme/cursors";
import { sheetMiddle, sheetOfText } from "../utils/textSheets";
import { pdfBounds, pointOf } from "../../../../lib/pdf/layout";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { DOUBLE_CLICK_MS, FREE_MS, MOV_PX } from "../constants";
import { addsToSelection, asksForMenu, IS_MAC } from "../../../../lib/doc/shortcuts";
import { pressOnEmpty } from "../utils/clickCount";
import { boxBegun, wordsUnderWay } from "../store/gesture";
import { arrowsIn, atomsTaken, cyclesIn, inBox, inLasso, molecules3dIn, slidesIn, turnStops, turned, wordsIn } from "../utils/selection";
import { turnBegun, turnCancelled, turnDropped, turnFrame, turnFreed, turnMoved } from "../utils/turnGesture";
import { flowIn } from "../workflow/parts";
import { middleOf as shapeMiddle, turned as turnedShape } from "../../../../lib/chem/shapes";
import { shapePlace } from "../document";
import { cycleTurned } from "../../../../lib/chem/cycle";
import { strokesBounds, strokeTurned } from "../../../../lib/chem/ink";
import type { Style3D } from "../../../../lib/chem/style3d";
import { useStyle3D } from "../style3d";
import { style3dOf } from "../style3dOf";
import { lookOf, solidOf, standingHeight, turnedInPlane, type Turning3D } from "../utils/molecule3d";
import { eyeOf } from "../utils/page";
import type { Model, Molecule3D, Turn3D } from "../store/types";
import { useDrawnLayout } from "./drawnLayoutContext";
import { usePicturesDrawing } from "./picturesDrawn";
import { selectionMoving } from "../utils/dragSelection";
import { turnOf } from "../utils/turnBy";
import { levelStep, restingAt, type Level } from "./ringTiming";
import { hiddenInStacks } from "../utils/stacks";
import SelectionShade2D from "./SelectionShade2D";
import { spreadOf } from "./holdSpread";
import { heldParts, heldReach } from "./heldGroup";
import { useDrawingStyle } from "../useDrawingStyle";
import { selectionShadeOf } from "./selectionParts";
import { besideDrawing, useRiding } from "./besideDrawing";
import { drawingUnder } from "./drawingUnder";
import { usePageBeneath } from "../pageGl/PageHits";
import { pressMovedUnder } from "./viewGoal";
import Make3dButton2D from "./Make3dButton2D";
import { onMake3dButton } from "./make3dButton";
import { labelReach } from "../workflow/selectionSet";
import { HANDLE_PX, handleOf, selectionExtent, type Extent } from "./selectionExtent";
import { keptBeside, seenBox } from "./keepInView";
import { conversationsIn } from "../conversation/selected";
import { orbitalsIn, orbitalsShown, pushesIn, pushesShown } from "../utils/pushesShown";
import { marksIn, marksShown } from "../utils/markPlaces";
import { wholesSelected } from "../utils/superposition3d";
import { wiresIn } from "../workflow/parts";
import { freeSelected, orbitalTurned } from "../utils/orbitals";
import { arrowsAsLaid } from "../utils/arrowWords";
import { editorLayoutOptions } from "../layoutOptions";
import { styleOf } from "../../../../lib/chem/style";
import { useHost } from "../../../../lib/page/host";

/** Nothing selected, where it is drawn. */
const NO_MODEL: Model = { atoms: [], bonds: [] };
const NO_IDS: ReadonlySet<number> = new Set();

/** How far off the handle a press still takes it, as a share of its radius on the screen at the page's own scale. */
const HANDLE_HIT = 2;

/** A molecule in 3D as a turn takes it, turned as it is now. */
const turningOf =
  (turns: Record<number, Turn3D>, style: Style3D) =>
  (m: Molecule3D): Turning3D => {
    const solid = solidOf(m, style);
    return { id: m.id, at: m.at, turn: turns[m.id], standing: standingHeight(solid, lookOf(m)) };
  };

/**
 * The selection, drawn and worked:
 *
 * - what is selected, shaded under the drawing;
 * - a box or a lasso being drawn to select what it holds - from empty
 *   space with Ctrl (⌘ on a Mac) held, or by a long press there and a
 *   drag (a double-click there opens Quick Add); with Alt (Option) held,
 *   a lasso rather than a box; Escape during it lets it go, selecting
 *   nothing and keeping what was selected;
 * - a handle above the selection that turns it about its middle, in steps
 *   of 15 degrees, or freely after a pause. Molecules in 3D it turns in the
 *   page's plane, about the line of sight, as it turns the drawing: by
 *   themselves, freely and never in steps - several as one body about their
 *   common middle, one about its own centre; selected with the drawing,
 *   carried round with it, in its steps. With Shift, each molecule turns
 *   about its own centre instead, freely, and the drawing stays;
 * - while it is structures selected whole, a round 3D button level with
 *   the handle, over the selection's port, which makes it in 3D as the menu's *3D structure* does (`make3d`,
 *   handed down: Make3dButton2D) - gone while the menu's question of which
 *   stereoisomer to make is open (`asking`).
 */
export default function Selection2D({ make3d, asking = false }: { make3d: (atoms: Iterable<number>) => unknown; asking?: boolean }) {
  const pageHost = useHost();
  const { model, sel, boxSelect } = useEditor();
  const click = useEditor((s) => s.clickShade);
  const style = useDrawingStyle();
  const longPress = useEditor((s) => s.longPress);
  const sel3d = useEditor((s) => s.sel3d);
  const selPictures = useEditor((s) => s.selPictures);
  const pictures = useEditor((s) => s.pictures);
  const picked = useMemo(() => pictures.filter((p) => selPictures.has(p.id)), [pictures, selPictures]);
  const molecules3d = useEditor((s) => s.molecules3d);
  const turns3d = useEditor((s) => s.turns3d);
  const frames3d = useEditor((s) => s.frames3d);
  const style3d = useStyle3D();
  // where the handle stood when a turn in 3D took it: it stays there till let go
  const [held, setHeld] = useState<Extent | null>(null);
  const store = useEditorStore();
  const { camera, gl, invalidate } = useThree();
  // (the shade spreading over what a long press took: as the page was then, moved or not since)
  const spread = useMemo(
    () => spreadOf(store.getState(), longPress, (g) => heldReach(heldParts(store.getState(), g.of, style, (camera as THREE.OrthographicCamera).zoom ?? 1), g.from)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [longPress],
  );
  const handle = useRef<THREE.Group>(null!);

  const toWorld = (cx: number, cy: number) => {
    const rect = gl.domElement.getBoundingClientRect();
    const v = new THREE.Vector3(((cx - rect.left) / rect.width) * 2 - 1, -(((cy - rect.top) / rect.height) * 2 - 1), 0);
    const p = pageAt(v.x, v.y, camera);
    return { x: p.x, y: p.y };
  };

  // --- a box or a lasso ----------------------------------------------------
  useEffect(() => {
    // on the canvas's container, capturing: ahead of the view's own pan and
    // of the drawing's own handlers
    const host = gl.domElement.parentElement ?? gl.domElement;
    // the last press on nothing that was not a drag, and how many came one
    // after another there: a second soon after it, near it, is a
    // double-click's
    let lastEmpty = { t: -Infinity, x: 0, y: 0, count: 0 };
    const none = { t: -Infinity, x: 0, y: 0, count: 0 };
    // A box, or (Alt) a lasso, from a press: drawn as the pointer goes, what
    // it holds selected when the button comes up - or, Escape pressed first,
    // let go: nothing selected by it, what was selected before kept.
    const box = (e: PointerEvent, sx: number, sy: number, kind: "box" | "lasso", add: boolean) => {
      const st = store.getState();
      const start = toWorld(sx, sy);
      let moved = false;
      let letGo = false;
      let points = [start];
      // the drag is the box's, not the view's
      boxBegun.by = e.pointerId;
      st.beginPanHold(e.pointerId);
      const onMove = (ev: PointerEvent) => {
        if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < MOV_PX) return;
        moved = true;
        const p = toWorld(ev.clientX, ev.clientY);
        if (kind === "box") points = [start, p];
        else {
          const last = points[points.length - 1];
          if (Math.hypot(p.x - last.x, p.y - last.y) > NOMINAL_BOND_LENGTH * 0.05) points = [...points, p];
        }
        store.getState().setBoxSelect({ active: true, kind, points });
        invalidate();
      };
      // Escape lets it go: the box or lasso eases out of view, and the
      // button's release after it selects nothing, lets nothing go and moves
      // no view - the drag still the box's until then, as a dragged
      // selection's is (utils/dragSelection)
      const onKey = (ev: KeyboardEvent) => {
        if (ev.key !== "Escape") return;
        ev.preventDefault();
        ev.stopPropagation();
        letGo = true;
        window.removeEventListener("pointermove", onMove);
        pageHost.removeEventListener("keydown", onKey, true);
        store.getState().setBoxSelect({ active: false, kind, points: [] });
        invalidate();
      };
      const onUp = (ev: PointerEvent) => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp, true);
        pageHost.removeEventListener("keydown", onKey, true);
        const s = store.getState();
        s.endPanHold(ev.pointerId);
        // (let go: its release no click on nothing, which would let the selection go)
        if (letGo) {
          s.suppressDoubleClick(DOUBLE_CLICK_MS);
          return;
        }
        if (!moved) return;
        s.setBoxSelect({ active: false, kind, points: [] });
        invalidate();
        const got = kind === "box" ? inBox(s.model, points[0], points[1]) : inLasso(s.model, points);
        const atoms = add ? new Set([...s.sel.atoms, ...got.atoms]) : got.atoms;
        const bonds = add ? new Set([...s.sel.bonds, ...got.bonds]) : got.bonds;
        const taken = [...got.atoms];
        // (the molecules in 3D whose centres it takes, with the drawing - and pictures, and a workflow's sets and steps, likewise)
        // (a stack whole, by the one it shows: utils/stacks `stacksTaken`)
        const outOfSight = hiddenInStacks(s.molecules3d, s.stacksShown);
        s.selectMolecules3d(molecules3dIn(s.molecules3d.filter((m) => !outOfSight.has(m.id)), kind, points), add, true);
        s.selectPictures(molecules3dIn(s.pictures.map((p) => ({ id: p.id, at: p })), kind, points), add);
        // (and texts' sheets, by their middles - and PDFs, by the middle of what they cover)
        s.selectTexts(molecules3dIn(s.texts.flatMap((t) => (t.at ? [{ id: t.id, at: sheetMiddle(t.at, t.text, !!t.markdown, pointOf(t)) }] : [])), kind, points), add);
        s.selectPdfs(
          molecules3dIn(
            s.pdfs.map((p) => {
              const b = pdfBounds(p);
              return { id: p.id, at: { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 } };
            }),
            kind,
            points,
          ),
          add,
        );
        // (and slides and shapes, by their middles, but a print frame only whole)
        s.selectSlides(slidesIn(s.slides, kind, points), add);
        s.selectShapes(molecules3dIn(s.shapes.map((x) => ({ id: x.id, at: shapeMiddle(x) })), kind, points), add);
        // (and writing by hand, each piece by its middle)
        s.selectInks(molecules3dIn(s.inks.flatMap((k) => {
          const b = strokesBounds(k.strokes, 0);
          return b ? [{ id: k.id, at: { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 } }] : [];
        }), kind, points), add);
        // (and arrows standing wholly in it - each end and corner - and "+" signs, by their middles: those among the atoms it takes are carried with them, once)
        s.selectArrows(arrowsIn(arrowsAsLaid(s, editorLayoutOptions(styleOf(s.docStyle))), kind, points), add);
        s.selectPluses(molecules3dIn(s.pluses.map((x) => ({ id: x.id, at: x })), kind, points), add);
        // (and catalytic cycles whose whole circle it holds, as an arrow is taken wholly in it: what lies on one, by its own place)
        s.selectCycles(cyclesIn(s.cycles, kind, points), add);
        // (and words on the page, those over an arrow too, by where they stand)
        s.selectCaptions(wordsIn(s.captions, kind, points), add);
        s.selectFlow(flowIn(s, kind, points), add);
        // (and conversations, by their cards' middles - a step's card is taken by its own: conversation/selected)
        s.selectConversations(conversationsIn(s.conversations, kind, points), add);
        // (and the arrows on the atoms - electron-pushing arrows, arrows between atoms - whose two ends and the top of whose bend it
        //  holds - and orbitals, by the middles of their lobes; a workflow's wires both of whose ends it takes, of the selection's sets and steps; and charges, R and S, E and Z, by
        //  their middles: docs/EDITOR-2D.md, *Selecting*)
        s.selectPushes([...pushesIn(pushesShown(store), kind, points), ...orbitalsIn(orbitalsShown(store), kind, points)], add);
        s.selectWires(wiresIn(s, store.getState().selFlow), add);
        s.selectMarks(marksIn(marksShown(store).values(), kind, points), add);
        s.setSel({ atoms, bonds }, taken.length ? taken[taken.length - 1] : s.selAnchor);
        // the box's end is no double-click's, and no click on nothing
        s.suppressDoubleClick(DOUBLE_CLICK_MS);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp, true);
      pageHost.addEventListener("keydown", onKey, true);
    };

    const onDown = (e: PointerEvent) => {
      // (a right press, and on a Mac a Ctrl-press, the system's right-click, is the menu's, or the view's to move: no box, no click)
      if (e.button !== 0 || asksForMenu(e, IS_MAC) || e.target !== gl.domElement) return;
      const st = store.getState();
      // (on an arrow - a reaction arrow, or an electron-pushing one, on its line or its middle - a "+", words, a workflow's wire, a PDF, a picture, a text's sheet, a measurement's value or a slide's edge: theirs)
      const onMark =
        st.hoveredArrow != null ||
        st.hoveredPush != null ||
        st.hoveredPlus != null ||
        st.hoveredCaption != null ||
        st.hoveredWire != null ||
        st.hoveredPdf != null ||
        st.hoveredPicture != null ||
        st.hoveredText != null ||
        st.hoveredMark != null ||
        st.hoveredMeasure3d != null ||
        st.hoveredSlide != null ||
        st.hoveredShape != null ||
        st.hoveredInk != null;
      if (st.hovered.atomId != null || st.hovered.bondId != null || st.hovered3d || onMark || st.extend.active) return;
      // (a label or words being written, the press beside them: they are kept as it comes down, and a drag moves the view - with Ctrl (⌘)
      //  a box, as ever)
      if (wordsUnderWay(st) && !addsToSelection(e)) return;
      // (nor on the 3D button: its press)
      if (onMake3dButton(store, toWorld(e.clientX, e.clientY))) return;
      const add = addsToSelection(e);
      // (on a catalytic cycle's line a press is the cycle's own, no box from it; but two clicks there with no key held are Quick Add's, as on
      //  nothing: what is put down from it goes onto the line)
      const onCycle = st.hoveredCycle != null;
      if (onCycle && (add || e.altKey || e.shiftKey)) {
        lastEmpty = none;
        return;
      }
      const count = pressOnEmpty(lastEmpty, { t: e.timeStamp, x: e.clientX, y: e.clientY }, DOUBLE_CLICK_MS);
      const sx = e.clientX;
      const sy = e.clientY;
      const kind = e.altKey ? "lasso" : "box";
      // with Ctrl (⌘): a box at once, added to the selection
      if (add) {
        lastEmpty = none;
        box(e, sx, sy, kind, true);
        return;
      }
      // two: Quick Add there as the button comes up - or, with the column
      // open beside the canvas, the column shut, the work coming back to
      // the canvas (docs/PDF.md, *One canvas*); a drag from the second
      // moves the view, as any drag on nothing does
      if (count === 2) {
        lastEmpty = { t: e.timeStamp, x: sx, y: sy, count: 2 };
        const onSecondMove = (ev: PointerEvent) => {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < MOV_PX) return;
          lastEmpty = none;
          done();
        };
        const onSecondUp = () => {
          done();
          // (nor where the view has moved under the press: viewGoal)
          if (lastEmpty.count !== 2 || pressMovedUnder(camera)) return;
          const r = host.getBoundingClientRect();
          store.getState().doubleClickOnEmpty({ at: toWorld(sx, sy), x: sx - r.left, y: sy - r.top, within: { width: r.width, height: r.height } });
        };
        const done = () => {
          window.removeEventListener("pointermove", onSecondMove);
          window.removeEventListener("pointerup", onSecondUp, true);
        };
        window.addEventListener("pointermove", onSecondMove);
        window.addEventListener("pointerup", onSecondUp, true);
        return;
      }
      // A first press: a drag moves the view (PanZoom2D), a click lets the
      // selection go; held still, a box begins where it is, a ring
      // opening there as it begins (HoldProgress2D).
      lastEmpty = { t: e.timeStamp, x: sx, y: sy, count: 1 };
      // (on a cycle's line the ring and what is held are the cycle's: Cycles2D)
      if (!onCycle) st.setPressHold({ at: toWorld(sx, sy), start: performance.now() });
      const hold = window.setTimeout(() => {
        // (no box where the view has moved under the press: viewGoal)
        const begins = !onCycle && !pressMovedUnder(camera);
        if (begins) store.getState().longPressDone();
        cleanUp();
        lastEmpty = none;
        if (begins) box(e, sx, sy, kind, false);
      }, longPressMs());
      const onFirstMove = (ev: PointerEvent) => {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < MOV_PX) return;
        // (a pan is no first click)
        lastEmpty = none;
        cleanUp();
      };
      const onFirstUp = () => cleanUp();
      const cleanUp = () => {
        window.clearTimeout(hold);
        if (!onCycle) store.getState().setPressHold(null);
        window.removeEventListener("pointermove", onFirstMove);
        window.removeEventListener("pointerup", onFirstUp, true);
      };
      window.addEventListener("pointermove", onFirstMove);
      window.addEventListener("pointerup", onFirstUp, true);
    };
    host.addEventListener("pointerdown", onDown, true);
    return () => {
      host.removeEventListener("pointerdown", onDown, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, camera, store, invalidate, pageHost]);

  // --- turning -------------------------------------------------------------
  // (where the drawing is drawn: on its way somewhere, the handle and the
  // shading go with it)
  const drawn = useDrawnLayout();
  // (what is selected, where it is drawn - and only that: the extent and the
  // shading read nothing else, and a copy of the whole drawing at every
  // frame of a drag over a large one is for nothing)
  const shownModel = useMemo(() => {
    if (!sel.atoms.size && !sel.bonds.size) return NO_MODEL;
    const bonds = model.bonds.filter((b) => sel.bonds.has(b.id));
    const wanted = new Set(sel.atoms);
    for (const b of bonds) wanted.add(b.a).add(b.b);
    const at = new Map<number, { x: number; y: number }>();
    for (const a of drawn.atoms) if (wanted.has(a.id)) at.set(a.id, a);
    const atoms = model.atoms.filter((a) => wanted.has(a.id)).map((a) => ({ ...a, x: at.get(a.id)?.x ?? a.x, y: at.get(a.id)?.y ?? a.y }));
    return { atoms, bonds };
  }, [model, drawn.atoms, sel.atoms, sel.bonds]);
  // (and what was selected of a structure on its way out of the page: its shade shrinks with it, till it is gone - and of one on its
  // way into view, grows with it from the first frame - utils/appear)
  const leaving = useEditor((s) => s.leaving);
  const shade = useMemo(
    () => selectionShadeOf(shownModel, { atoms: sel.atoms, bonds: sel.bonds }, { atoms: drawn.atoms, growing: drawn.growing, leaving: drawn.leaving, faded: drawn.faded, held: drawn.held }, leaving),
    [shownModel, sel.atoms, sel.bonds, drawn.atoms, drawn.growing, drawn.leaving, drawn.faded, drawn.held, leaving],
  );
  // (the atoms a turn takes: those selected, and the two ends of each bond selected - utils/selection `atomsTaken`)
  const taken = useMemo(() => atomsTaken(shownModel, sel), [shownModel, sel]);
  const extent = useMemo(
    () => held ?? selectionExtent(shownModel, taken, molecules3d, sel3d, turns3d, frames3d, style3d, eyeOf(camera)?.z, picked),
    [held, shownModel, taken, molecules3d, sel3d, turns3d, frames3d, style3d, camera, picked],
  );
  const turnable = extent != null && (taken.size > 1 || sel3d.size > 0 || picked.length > 0);
  const handleAt = turnable ? handleOf(extent!) : null;
  // (its structures on their way into view, or out of it: the handle and the 3D button as strong as they are, on the drawing's one clock -
  //  by what was selected of those leaving, where nothing is selected now: components/besideDrawing)
  const goneTaken = useMemo(() => new Set(!turnable && shade.gone ? shade.shown.atoms.filter((a) => shade.gone!.has(a.id)).map((a) => a.id) : []), [turnable, shade]);
  const besideNow = useMemo(
    () => (turnable ? (sel3d.size || picked.length ? null : besideDrawing(shownModel, taken, drawn)) : goneTaken.size > 1 ? besideDrawing(shade.shown, goneTaken, drawn) : null),
    [turnable, sel3d, picked, shownModel, taken, drawn, goneTaken, shade],
  );
  const beside = useRiding(besideNow);
  const goneAt = useMemo(() => {
    const by = beside?.left ? selectionExtent(shade.shown, goneTaken, [], NO_IDS, {}, {}, style3d) : null;
    return by && handleOf(by);
  }, [beside, shade, goneTaken, style3d]);
  // (where it stands: by the selection, but kept inside what is seen of the page - never under the tab bar or the column)
  const handleKept = (at: { x: number; y: number }, zoom?: number) => {
    const cam = camera as THREE.OrthographicCamera;
    const z = zoom ?? cam.zoom;
    const view = seenBox(cam, gl.domElement.clientWidth, gl.domElement.clientHeight, store.getState().cover);
    return keptBeside(at, extent?.box ?? null, view, pageLength(HANDLE_PX) + 4 / (z || 1), 24 / (z || 1));
  };
  // (the handle, the atoms and the bonds take a press before a frame's tab or edge under them: what lies on a member is the member's -
  //  asked only where a frame's would take it)
  // (where the labels reach as they are drawn: the selection's port stands past them, and the 3D button over the port - workflow/selectionSet)
  const labels = useMemo(() => labelReach(drawn.layout, drawn.atoms, drawn.opts), [drawn.layout, drawn.atoms, drawn.opts]);
  usePageBeneath((x, y, zoom) => drawingUnder(drawn.atoms, model.bonds, handleAt && { ...handleKept(handleAt, zoom), reach: reachAt(HANDLE_HIT * HANDLE_PX, zoom, pageLength(HANDLE_PX)) }, { x, y }));

  const startTurn = (e: PointerEvent) => {
    // (one of a superposition selected: all of it turned, as one - utils/superposition3d)
    const st = wholesSelected(store.getState());
    const molecules = st.molecules3d.filter((m) => st.sel3d.has(m.id));
    const pics = st.pictures.filter((p) => st.selPictures.has(p.id));
    const turning = atomsTaken(st.model, st.sel);
    // molecules alone, or with Shift: turned in 3D, as a drag on one turns it
    if (molecules.length && (e.shiftKey || (!turning.size && !pics.length))) {
      turnInSpace(e, molecules, e.shiftKey);
      return;
    }
    const about = selectionExtent(st.model, turning, st.molecules3d, st.sel3d, st.turns3d, st.frames3d, style3dOf(store.getState()), eyeOf(camera)?.z, pics)?.mid;
    if (!about) return;
    const from = st.model.atoms.filter((a) => turning.has(a.id)).map((a) => ({ id: a.id, x: a.x, y: a.y }));
    // (its atoms carried round, the marks put by hand on them turned with them, and the arrows, "+" signs and words among it carried
    //  round too - the words over an arrow carried that are not in it themselves left where they stand: utils/turnBy, as a
    //  conversation's turn is made)
    const drawingAt = turnOf(st, turning, about);
    // (pictures carried round, and turned as far; texts' sheets and PDFs carried round by their middles, upright)
    const picturesAt = (angle: number) => turned(pics, about, angle).map((q, i) => ({ ...q, turn: (pics[i].turn ?? 0) + angle }));
    const sheets = st.texts.flatMap((t) => {
      if (!t.at || !st.selTexts.has(t.id)) return [];
      const s = sheetOfText(t);
      return [{ id: t.id, x: t.at.x + s.w / 2, y: t.at.y - s.h / 2, w: s.w, h: s.h }];
    });
    const sheetsAt = (angle: number) => turned(sheets, about, angle).map((q, i) => ({ id: q.id, x: q.x - sheets[i].w / 2, y: q.y + sheets[i].h / 2 }));
    const pdfs = st.pdfs.filter((p) => st.selPdfs.has(p.id)).map((p) => ({ id: p.id, x: p.x, y: p.y }));
    // (slides carried round by their middles, upright: the page never tilts)
    const slides = st.slides.filter((s) => st.selSlides.has(s.id)).map((s) => ({ id: s.id, x: s.x, y: s.y }));
    // (shapes likewise - a line's or an arrow's ends carried round with it)
    const shapes = st.shapes.filter((s) => st.selShapes.has(s.id));
    const shapesAt = (angle: number) => shapes.map((s) => shapePlace(turnedShape(s, about, angle), { x: 0, y: 0 }));
    // (orbitals free on the page carried round by their middles, each pointing as far round)
    const orbitals = freeSelected(st);
    const orbitalsAt = (angle: number) => orbitals.map((r) => orbitalTurned(r, about, angle));
    const inks = st.inks.filter((k) => st.selInks.has(k.id));
    const inksAt = (angle: number) => inks.map((k) => ({ id: k.id, strokes: k.strokes.map((s) => strokeTurned(s, about, angle)) }));
    // (catalytic cycles carried round by their middles, their arrows in and out joining them as far round)
    const cycles = st.cycles.filter((c) => st.selCycles.has(c.id));
    const cyclesAt = (angle: number) => cycles.map((c) => ({ id: c.id, ccw: c.ccw, ...cycleTurned(c, about, angle) }));
    const carried = molecules.map(turningOf(st.turns3d, style3dOf(store.getState())));
    const p0 = toWorld(e.clientX, e.clientY);
    const a0 = Math.atan2(p0.y - about.y, p0.x - about.x);
    const gesture = `turn-${performance.now()}`;
    // (a ring in perspective with no depth: its depth stored as the turn begins, so the turn keeps the compound - chem/depthHeld)
    if (turning.size) store.getState().holdRecognisedDepth(turning, gesture, carried.length > 0);
    // (the steps are the drawing's own: from the direction of a bond of it; and it stops where any bond of it stands upright or level)
    const stops = turnStops(st.model, turning);
    let pause: number | null = null;
    let frame: number | null = null;
    let last = p0;
    // (what the pointer has turned it; where that snaps to, what is shown on its way there, and when it is let go - turnGesture's)
    const pointed = () => Math.atan2(last.y - about.y, last.x - about.x) - a0;
    let g = turnBegun(performance.now());
    st.beginPanHold(e.pointerId);
    st.suppressDoubleClick(DOUBLE_CLICK_MS);
    selectionMoving.active = true;
    // (the angle last put: a frame at the same angle - a step held - puts nothing, the drawing as it is)
    let put = 0;
    const lay = (angle: number) => {
      if (angle === put) return;
      put = angle;
      // (molecules with the drawing: carried round in its plane, and turned with it)
      const drawing = drawingAt(angle);
      const marks =
        pics.length || drawing.marks || sheets.length || pdfs.length || slides.length || shapes.length || orbitals.length || inks.length || cycles.length
          ? {
              ...drawing.marks,
              ...(pics.length ? { pictures: picturesAt(angle) } : {}),
              ...(sheets.length ? { texts: sheetsAt(angle) } : {}),
              ...(pdfs.length ? { pdfs: turned(pdfs, about, angle) } : {}),
              ...(slides.length ? { slides: turned(slides, about, angle) } : {}),
              ...(shapes.length ? { shapes: shapesAt(angle) } : {}),
              ...(orbitals.length ? { orbitals: orbitalsAt(angle) } : {}),
              ...(inks.length ? { inks: inksAt(angle) } : {}),
              ...(cycles.length ? { cycles: cyclesAt(angle) } : {}),
            }
          : undefined;
      if (carried.length) store.getState().turnMolecules3d(turnedInPlane(carried, about, angle), gesture, drawing.moves, marks);
      else store.getState().moveAtoms(drawing.moves, gesture, marks);
    };
    // (one turn a frame, every turn laying the drawing out again: the angle shown springs to its step - as a bond's does - or, let go of the steps, eases to the pointer's; frames go on while it is on its way)
    const frameAt = (now: number) => {
      frame = null;
      const next = turnFrame(g, pointed(), stops, now);
      g = next.gesture;
      lay(g.shown);
      if (next.onItsWay) frame = window.requestAnimationFrame(frameAt);
    };
    const onMove = (ev: PointerEvent) => {
      last = toWorld(ev.clientX, ev.clientY);
      g = turnMoved(g, performance.now());
      if (frame == null) frame = window.requestAnimationFrame(frameAt);
      // (a pause of FREE_MS since the last move - the bond's rule - lets it go of the steps)
      if (pause != null) window.clearTimeout(pause);
      pause = window.setTimeout(() => {
        g = turnFreed(g);
        if (frame == null) frame = window.requestAnimationFrame(frameAt);
      }, FREE_MS);
    };
    // Escape lets it go: all of it back as it was, the molecules turned as they were (the maintainer, 2026-10-12)
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      ev.preventDefault();
      ev.stopPropagation();
      if (pause != null) window.clearTimeout(pause);
      if (frame != null) window.cancelAnimationFrame(frame);
      pause = frame = null;
      // (the button's coming up after it puts nothing back)
      g = turnCancelled(g);
      window.removeEventListener("pointermove", onMove);
      pageHost.removeEventListener("keydown", onKey, true);
      selectionMoving.active = false;
      const s = store.getState();
      if (carried.length) s.dropTurnMolecules3d(gesture, Object.fromEntries(carried.map((m) => [m.id, m.turn])));
      else s.dropMoveAtoms(gesture);
    };
    const onUp = (ev: PointerEvent) => {
      if (pause != null) window.clearTimeout(pause);
      if (frame != null) window.cancelAnimationFrame(frame);
      frame = null;
      // (dropped where it is heading, the step - or the pointer's angle, once let go of them - never an angle the spring is passing through)
      const drop = turnDropped(g, pointed(), stops);
      if (drop != null) lay(drop);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      pageHost.removeEventListener("keydown", onKey, true);
      selectionMoving.active = false;
      const s = store.getState();
      // (what the turn has left behind settled, in its own step - a mark between two bonds left apart, a label's side: store/moveSettled)
      if (!carried.length) s.settleMove(gesture, from.map((a) => a.id));
      else s.settleTurn3d(gesture, from.map((a) => a.id));
      s.endPanHold(ev.pointerId);
      // (and its end is no click on nothing, which would let it go)
      s.suppressDoubleClick(DOUBLE_CLICK_MS);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
    pageHost.addEventListener("keydown", onKey, true);
  };

  /**
   * Molecules in 3D turned by the handle in the page's plane - about the
   * line of sight, as it turns a drawing - freely, never in steps (a
   * molecule in 3D has no grid to keep to): several as one body about their common middle,
   * which carries them round; one, or each with Shift, about its own
   * centre, where it stands. Either is one undo step, and Escape puts them
   * back. (Turned out of the plane, by a drag on a molecule itself, they
   * turn as a drag says; the handle, which turns round, turns them round.)
   */
  const turnInSpace = (e: PointerEvent, molecules: Molecule3D[], each: boolean) => {
    const st = store.getState();
    const from = molecules.map(turningOf(st.turns3d, style3dOf(store.getState())));
    const turnsBefore = Object.fromEntries(molecules.map((m) => [m.id, st.turns3d[m.id]]));
    const inPlace = each || from.length === 1;
    const place = selectionExtent(st.model, atomsTaken(st.model, st.sel), st.molecules3d, st.sel3d, st.turns3d, st.frames3d, style3dOf(store.getState()), eyeOf(camera)?.z);
    if (!place) return;
    const about = place.mid;
    let went = false;
    const gesture = `turn-3d-${performance.now()}`;
    setHeld(place);
    const p0 = toWorld(e.clientX, e.clientY);
    const a0 = Math.atan2(p0.y - about.y, p0.x - about.x);
    let last = p0;
    let frame: number | null = null;
    st.beginPanHold(e.pointerId);
    st.suppressDoubleClick(DOUBLE_CLICK_MS);
    let put = 0;
    const apply = () => {
      frame = null;
      const angle = Math.atan2(last.y - about.y, last.x - about.x) - a0;
      if (angle === put) return;
      put = angle;
      went = true;
      const s = store.getState();
      if (inPlace) {
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), angle);
        for (const m of from) {
          const t = q.clone().multiply(m.turn ? new THREE.Quaternion(...m.turn) : new THREE.Quaternion()).normalize();
          s.setTurn3d(m.id, [t.x, t.y, t.z, t.w]);
        }
      } else s.turnMolecules3d(turnedInPlane(from, about, angle), gesture);
      invalidate();
    };
    const onMove = (ev: PointerEvent) => {
      last = toWorld(ev.clientX, ev.clientY);
      if (frame == null) frame = window.requestAnimationFrame(apply);
    };
    const done = () => {
      if (frame != null) window.cancelAnimationFrame(frame);
      frame = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      pageHost.removeEventListener("keydown", onKey, true);
      setHeld(null);
    };
    // Escape lets it go: each turned as it was
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      ev.preventDefault();
      ev.stopPropagation();
      done();
      const s = store.getState();
      s.endPanHold(e.pointerId);
      if (!inPlace) s.dropTurnMolecules3d(gesture, turnsBefore);
      // (one never turned: as it stood - no turn is no turn at all)
      else for (const m of from) s.setTurn3d(m.id, m.turn ?? [0, 0, 0, 1]);
      invalidate();
    };
    const onUp = (ev: PointerEvent) => {
      if (frame != null) {
        window.cancelAnimationFrame(frame);
        apply();
      }
      done();
      const s = store.getState();
      s.endPanHold(ev.pointerId);
      s.suppressDoubleClick(DOUBLE_CLICK_MS);
      if (inPlace && went) s.keepTurns3d(turnsBefore, Object.fromEntries(from.map((m) => [m.id, s.turns3d[m.id]])));
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
    pageHost.addEventListener("keydown", onKey, true);
  };

  // --- coming and going ------------------------------------------------------
  // The box or lasso, and the handle, each come into view and go out of it
  // rather than appear and vanish (./ringTiming `levelStep`): the last box drawn, and the
  // handle's last place, with how far in view each is. (What is selected
  // of the drawing does so in its shading: SelectionShade2D.) The handle of
  // structures on their way into view, or out of it, is as they are (`beside`).
  const box = useRef<{ level: Level; outline: { line: THREE.LineLoop; fill: THREE.Mesh } | null }>({ level: restingAt(0), outline: null });
  const handleSeen = useRef<{ level: Level; at: { x: number; y: number } | null; from: number | null }>({ level: restingAt(0), at: null, from: null });
  const [, setFrame] = useState(0);
  // (pictures among it on their way to another place or size: it stands by them as they are drawn; pressed where it is to stand)
  const picturesDrawing = usePicturesDrawing(picked, () => {
    ride();
    paintHandle();
  });
  const riding = useRef<{ x: number; y: number } | null>(null);
  const ride = () => {
    const now = handleAt && !held && picked.length ? picturesDrawing() : picked;
    riding.current = now.some((p, i) => p !== picked[i]) ? handleOf(selectionExtent(shownModel, taken, molecules3d, sel3d, turns3d, frames3d, style3d, eyeOf(camera)?.z, now)!) : null;
  };
  if (handleAt) handleSeen.current.at = handleAt;
  else if (goneAt) handleSeen.current.at = goneAt;
  /** The handle as large on the page at every zoom, growing in and shrinking out; a press taking it from as far on the screen at any zoom. */
  const paintHandle = () => {
    const h = handleSeen.current;
    if (!handle.current) return;
    const grown = 0.6 + 0.4 * h.level.at;
    const k = pageLength(HANDLE_PX) * grown;
    handle.current.scale.setScalar(k);
    const kept = handleKept(h.at ?? handle.current.position);
    const on = riding.current ? handleKept(riding.current) : kept;
    if (h.at) handle.current.position.set(on.x, on.y, 0.006);
    const reach = reachAt(HANDLE_HIT * HANDLE_PX * grown, (camera as THREE.OrthographicCamera).zoom, k) / (HANDLE_HIT * k);
    handle.current.traverse((o) => {
      if (o.userData.hit) {
        o.scale.setScalar(reach);
        o.position.set((kept.x - on.x) / k, (kept.y - on.y) / k, 0);
      }
      const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (m && m.userData.seen) m.opacity = h.level.at;
    });
  };
  useLayoutEffect(() => {
    if (!picked.length && !riding.current) return;
    ride();
    paintHandle();
  });
  // (written in the same commit as the drawing they stand by: a frame drawn between would show it as it was)
  useLayoutEffect(() => {
    const h = handleSeen.current;
    if (beside) {
      // (leaving: from as far as it had come)
      h.from = beside.left ? (h.from ?? h.level.at) : null;
      h.level = restingAt(beside.strength * (h.from ?? 1));
    } else if (h.from != null) {
      // (its structures gone: with them)
      h.from = null;
      if (turnable) return;
      h.level = restingAt(0);
      setFrame((f) => f + 1);
    } else return;
    paintHandle();
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as they come, and go
  }, [beside, turnable, invalidate]);
  useFrame((_, dt) => {
    const b = box.current;
    let moving = levelStep(b.level, b.outline && boxSelect.active ? 1 : 0, dt);
    if (b.outline) {
      (b.outline.line.material as THREE.LineBasicMaterial).opacity = b.level.at;
      (b.outline.fill.material as THREE.MeshBasicMaterial).opacity = 0.08 * b.level.at;
      if (b.level.at === 0 && !boxSelect.active) {
        b.outline.line.geometry.dispose();
        (b.outline.line.material as THREE.Material).dispose();
        b.outline.fill.geometry.dispose();
        (b.outline.fill.material as THREE.Material).dispose();
        b.outline = null;
        moving = true;
      }
    }
    const h = handleSeen.current;
    if (!beside && levelStep(h.level, turnable ? 1 : 0, dt)) moving = true;
    paintHandle();
    if (moving) {
      setFrame((f) => f + 1);
      invalidate();
    }
  });

  // --- the box or the lasso ---------------------------------------------------
  // being drawn: a pale fill inside a line
  const outline = useMemo(() => {
    if (!boxSelect.active || boxSelect.points.length < 2) return null;
    const pts =
      boxSelect.kind === "box"
        ? [
            boxSelect.points[0],
            { x: boxSelect.points[1].x, y: boxSelect.points[0].y },
            boxSelect.points[1],
            { x: boxSelect.points[0].x, y: boxSelect.points[1].y },
          ]
        : boxSelect.points;
    const line = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(p.x, p.y, 0.005))),
      new THREE.LineBasicMaterial({ color: COLORS.highlight, depthTest: false, toneMapped: false, transparent: true, opacity: 0 }),
    );
    line.renderOrder = 40;
    const fill = new THREE.Mesh(
      new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, p.y)))),
      new THREE.MeshBasicMaterial({
        color: COLORS.highlight,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    fill.position.z = 0.004;
    fill.renderOrder = 39;
    return { line, fill };
  }, [boxSelect]);
  // the box drawn last: kept as the gesture ends, to go out of view
  useEffect(() => {
    if (!outline) return;
    const was = box.current.outline;
    if (was && was !== outline) {
      for (const o of [was.line, was.fill]) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    }
    box.current.outline = outline;
    invalidate();
  }, [outline, invalidate]);

  // the pointer over the handle Meno's turn, and held turning through the turn, as over a molecule in 3D (theme/cursors)
  const turnAsked = useRef(false);
  const askTurn = (on: boolean) => {
    if (on === turnAsked.current) return;
    turnAsked.current = on;
    setCursor(gl.domElement, on ? "turn" : null);
  };
  // (the handle gone from under the pointer - the selection let go, or turned no longer: its pointer with it)
  useEffect(() => {
    if (!handleAt && turnAsked.current) {
      turnAsked.current = false;
      setCursor(gl.domElement, null);
    }
  });
  useEffect(
    () => () => {
      if (turnAsked.current) setCursor(gl.domElement, null);
    },
    [gl],
  );
  /** `turning` held over the whole page from the press on the handle till its button comes up, or Escape lets the turn go. */
  const holdTurning = () => {
    const letGo = holdCursor("turning");
    const end = (ev: Event) => {
      if (ev instanceof KeyboardEvent && ev.key !== "Escape") return;
      window.removeEventListener("pointerup", end, true);
      pageHost.removeEventListener("keydown", end, true);
      letGo();
    };
    window.addEventListener("pointerup", end, true);
    pageHost.addEventListener("keydown", end, true);
  };

  const lastBox = box.current.outline;
  const handlePlace = handleSeen.current.at && handleKept(handleSeen.current.at);
  return (
    <group>
      <SelectionShade2D shown={shade.shown} atoms={shade.atoms} bonds={shade.bonds} sizes={shade.sizes} gone={shade.gone} held={shade.held} faded={shade.faded} goes={drawn.goes} click={click} spread={spread} />
      <Make3dButton2D make3d={make3d} labels={labels} asking={asking} beside={beside} />
      {lastBox && <primitive object={lastBox.fill} />}
      {lastBox && <primitive object={lastBox.line} />}
      {handlePlace && (handleAt || handleSeen.current.level.at > 0) && (
        <group
          ref={handle}
          position={[handlePlace.x, handlePlace.y, 0.006]}
          onPointerOver={() => {
            if (handleAt) askTurn(true);
          }}
          onPointerOut={() => askTurn(false)}
          onPointerDown={(e) => {
            if ((e.nativeEvent?.button ?? 0) !== 0 || (e.nativeEvent && asksForMenu(e.nativeEvent, IS_MAC))) return;
            if (!handleAt) return;
            e.stopPropagation();
            holdTurning();
            startTurn(e.nativeEvent);
          }}
        >
          {/* (what a press takes, wider than what is seen: the hand's reach on the screen) */}
          <mesh userData={{ hit: true }}>
            <circleGeometry args={[HANDLE_HIT, 24]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          <mesh renderOrder={41}>
            <circleGeometry args={[1, 24]} />
            <meshBasicMaterial color="#ffffff" depthTest={false} toneMapped={false} transparent opacity={0} userData={{ seen: true }} />
          </mesh>
          <mesh renderOrder={42}>
            <ringGeometry args={[0.68, 1, 24]} />
            <meshBasicMaterial color={COLORS.highlight} depthTest={false} toneMapped={false} transparent opacity={0} userData={{ seen: true }} />
          </mesh>
        </group>
      )}
    </group>
  );
}
