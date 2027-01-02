import * as THREE from "three";
import { useEffect, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { useEditor, useEditorStore } from "../store";
import {
  labelSetOf,
  type Atom as LAtom,
  type Bond as LBond,
} from "../../../../lib/chem/layout2d";
import { editorLayoutOptions, layoutBonds, maxFitZoom } from "../layoutOptions";
import { useDrawingStyle } from "../useDrawingStyle";
import { chemistry } from "../../../../lib/chem/molecule";
import { style3dOf } from "../style3dOf";
import { lookOf, poseOf, seenBounds, solidOf } from "../utils/molecule3d";
import { boxFitted, eyeOf, middleAfterPan } from "../utils/page";
import { besideColumn, letViewGoalGo, setViewGoal, setViewOpened, setViewRelaid, viewGoalOf, viewStopOf } from "./viewGoal";
import { canvasSeen } from "../utils/seenFrom";
import { useViewBack } from "./viewBack";
import { roomAsked, roomFreed, viewAfterMenus, type MenuRoom, type ViewAt } from "../menuRoom";
import { largerThanView, viewToShow } from "../utils/viewShow";
import { leastMoved, middled, openedView, opensWith } from "./openingFit";
import { pageAsLaid } from "../utils/arrowWords";
import { wordsSet } from "../../../../lib/chem/captions";
import { pdfRoom } from "../../../../lib/pdf/layout";
import { atomsTaken, cornersOf } from "../utils/selection";
import { sheetRoom } from "../utils/textSheets";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { bondLinePtOf } from "../../../../lib/chem/shapes";
import { shapeExtent } from "../../../../lib/chem/shapeWords";
import { bracketsSaid, withTheirWords } from "../utils/bracketsRound";
import { inkWidth, strokesBounds } from "../../../../lib/chem/ink";
import { schemeExtent } from "../utils/schemeExtent";
import { partsBounds } from "../workflow/parts";
import { fitSpace, joined, notesOnPage, screenToPage, wiresExtent, type PageBox } from "../utils/fitExtent";
import { valueChipsOn } from "../pageGl/valueChips";
import { backBeforeRoom, columnAhead, fitCover, usePageHtmlLayer } from "./coverLayer";
import { chipsUnder, labelReach } from "../workflow/selectionSet";
import { usePlacedBoxes } from "../pageGl/PagePlaced";
import { selectionHandlesBox } from "./selectionHandles";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { freeOrbitals } from "../../../../lib/chem/relation";
import { freeOrbitalBox } from "../utils/orbitals";

export default function FitToContent2D({
  paddingPx = 48,
  trigger = 0,
}: {
  paddingPx?: number;
  trigger?: number;
}) {
  const { model, autoFitSuspended } = useEditor();
  const molecules3d = useEditor((s) => s.molecules3d);
  const captions = useEditor((s) => s.captions);
  const arrows = useEditor((s) => s.arrows);
  const pluses = useEditor((s) => s.pluses);
  const pdfs = useEditor((s) => s.pdfs);
  const pictures = useEditor((s) => s.pictures);
  const slides = useEditor((s) => s.slides);
  const shapes = useEditor((s) => s.shapes);
  const cycles = useEditor((s) => s.cycles);
  const relations = useEditor((s) => s.relations);
  const inks = useEditor((s) => s.inks);
  const texts = useEditor((s) => s.texts);
  const sets = useEditor((s) => s.sets);
  const conversations = useEditor((s) => s.conversations);
  const steps = useEditor((s) => s.steps);
  const wires = useEditor((s) => s.wires);
  const store = useEditorStore();
  const style = useDrawingStyle();
  const { camera, size, invalidate, gl } = useThree();
  // (where this canvas's HTML is drawn: its own chips and notes, never another tab's kept alive)
  const htmlLayer = usePageHtmlLayer();
  const placedBoxes = usePlacedBoxes();
  // Fit only when asked (the trigger): opening, adding or dropping a
  // structure asks, and so does the fit button. Drawing never does - the
  // first bond on an empty canvas is drawn where it was put, at the zoom
  // the canvas opened at, and the view stays.
  const lastTriggerRef = useRef(trigger);
  // What a canvas opens with is shown whole: on its middle, at the zoom the
  // canvas opens at or as far out as it needs, never further in (./openingFit
  // `opensWith`). (Molecules in 3D stand beside a drawing, where the opening
  // zoom alone may not reach.)
  const opened = useRef(false);
  // (the first fit, of a canvas that has shown nothing yet, is where its
  // view starts; after that a fit goes there - and so does the first, asked
  // for by hand on a page drawn on)
  const fitted = useRef(false);
  // (whether it has held anything yet: what it is first given is opened)
  const held = useRef(false);
  // (told of each move of the view to show what was put down: undone, the view goes back with it)
  const went = useViewBack(store, camera, invalidate);
  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera;
    if (autoFitSuspended) return; // skip while suspended
    const atoms = model.atoms;
    const empty = atoms.length === 0 && arrows.length === 0 && pluses.length === 0 && molecules3d.length === 0 && captions.length === 0 && pdfs.length === 0 && pictures.length === 0 && slides.length === 0 && shapes.length === 0 && cycles.length === 0 && inks.length === 0 && sets.length === 0 && steps.length === 0 && conversations.length === 0 && !texts.some((t) => t.at);
    const firstView = !opened.current;
    opened.current = true;
    const firstContent = !held.current && !empty;
    if (!empty) held.current = true;
    if (firstView && empty) return;
    if (!firstView && trigger === lastTriggerRef.current) return;
    if (empty) {
      lastTriggerRef.current = trigger;
      return;
    }
    // (a file come onto a page with nothing on it: as large as what is pasted there, ./openingFit `openedView`)
    const { openedFit } = store.getState();
    const came = openedFit?.n === trigger ? openedFit : null;
    const first = opensWith({ firstView, firstContent, asked: trigger !== lastTriggerRef.current, fittedBefore: fitted.current });
    // What the drawing reaches, not where the atoms are: a label hangs off
    // its atom - the H of an OH, the 2 of an NH2 - and fitting to the atoms
    // alone cuts it off at the edge. The layout already works this out.
    const index = new Map<number, number>();
    const la: LAtom[] = atoms.map((a, i) => {
      index.set(a.id, i);
      return { id: a.id, x: a.x, y: a.y, el: a.el, ...chemistry(a), ...(a.chargeAt ? { chargeAt: a.chargeAt } : {}), ...(a.reads ? { reads: a.reads } : {}), ...(a.labelSide ? { labelSide: a.labelSide } : {}), ...(a.numberText ? { numberText: a.numberText } : {}) };
    });
    const lb: LBond[] = layoutBonds(model.bonds, index);
    // The layout's sizes are in world units here, so they do not depend on
    // the zoom: one pass is enough, and there is no bounds-needs-zoom-needs-
    // bounds to untangle.
    const opts = editorLayoutOptions(style);
    const laidOut = atoms.length ? layoutByStructure(la, lb, opts, cam.zoom || 1, structureLayouts()) : null;
    const bounds = laidOut
      ? laidOut.bounds
      : { min: { x: Infinity, y: Infinity }, max: { x: -Infinity, y: -Infinity } };
    // and the arrows and "+" signs - those standing alone too, a reaction's being among its atoms
    const drawn = pageAsLaid({ model, arrows, captions, pluses, shapes, pictures, cycles, pdfs, texts, molecules3d }, opts);
    const scheme = schemeExtent(drawn.arrows, pluses, opts.fontPx);
    if (scheme) {
      bounds.min = { x: Math.min(bounds.min.x, scheme.x0), y: Math.min(bounds.min.y, scheme.y0) };
      bounds.max = { x: Math.max(bounds.max.x, scheme.x1), y: Math.max(bounds.max.y, scheme.y1) };
    }
    // and the words on the page, as they are set
    for (const c of drawn.captions) {
      const set = wordsSet(c, opts, labelSetOf(opts));
      bounds.min = { x: Math.min(bounds.min.x, c.x - set.halfW), y: Math.min(bounds.min.y, c.y - set.halfH) };
      bounds.max = { x: Math.max(bounds.max.x, c.x + set.halfW), y: Math.max(bounds.max.y, c.y + set.halfH) };
    }
    // and the PDFs, as they lie (lib/pdf/layout)
    for (const p of pdfs) {
      const b = pdfRoom(p);
      bounds.min = { x: Math.min(bounds.min.x, b.x0), y: Math.min(bounds.min.y, b.y0) };
      bounds.max = { x: Math.max(bounds.max.x, b.x1), y: Math.max(bounds.max.y, b.y1) };
    }
    // and the pictures, as they are turned
    for (const q of pictures.flatMap(cornersOf)) {
      bounds.min = { x: Math.min(bounds.min.x, q.x), y: Math.min(bounds.min.y, q.y) };
      bounds.max = { x: Math.max(bounds.max.x, q.x), y: Math.max(bounds.max.y, q.y) };
    }
    // and the slides (docs/PRESENTING.md)
    for (const sl of slides) {
      bounds.min = { x: Math.min(bounds.min.x, sl.x - sl.w / 2), y: Math.min(bounds.min.y, sl.y - sl.h / 2) };
      bounds.max = { x: Math.max(bounds.max.x, sl.x + sl.w / 2), y: Math.max(bounds.max.y, sl.y + sl.h / 2) };
    }
    // and the shapes, all they draw (docs/PRESENTING.md, *Shapes*)
    for (const sh of withTheirWords(shapes, bracketsSaid(shapes, model))) {
      const b = shapeExtent(sh, opts);
      bounds.min = { x: Math.min(bounds.min.x, b.x0), y: Math.min(bounds.min.y, b.y0) };
      bounds.max = { x: Math.max(bounds.max.x, b.x1), y: Math.max(bounds.max.y, b.y1) };
    }
    // and the orbitals free on the page
    for (const r of freeOrbitals(relations)) {
      const b = freeOrbitalBox(r);
      bounds.min = { x: Math.min(bounds.min.x, b.x0), y: Math.min(bounds.min.y, b.y0) };
      bounds.max = { x: Math.max(bounds.max.x, b.x1), y: Math.max(bounds.max.y, b.y1) };
    }
    // and the catalytic cycles, their arrows going out a little past them (lib/chem/cycle)
    for (const c of cycles) {
      const r = c.r + (c.branches?.length ? 2 : 0.3) * NOMINAL_BOND_LENGTH;
      bounds.min = { x: Math.min(bounds.min.x, c.x - r), y: Math.min(bounds.min.y, c.y - r) };
      bounds.max = { x: Math.max(bounds.max.x, c.x + r), y: Math.max(bounds.max.y, c.y + r) };
    }
    // and writing by hand (docs/PRESENTING.md, *Handwriting*)
    for (const k of inks) {
      const b = strokesBounds(k.strokes, inkWidth(k, opts.pointPx ?? 0, bondLinePtOf(opts)) / 2);
      if (!b) continue;
      bounds.min = { x: Math.min(bounds.min.x, b.x0), y: Math.min(bounds.min.y, b.y0) };
      bounds.max = { x: Math.max(bounds.max.x, b.x1), y: Math.max(bounds.max.y, b.y1) };
    }
    // and the texts' sheets, and their names under them (an icon's room holds its name)
    for (const t of texts) {
      const b = sheetRoom(t);
      if (!b) continue;
      bounds.min = { x: Math.min(bounds.min.x, b.x0), y: Math.min(bounds.min.y, b.y0 - (t.icon ? 0 : NOMINAL_BOND_LENGTH)) };
      bounds.max = { x: Math.max(bounds.max.x, b.x1), y: Math.max(bounds.max.y, b.y1) };
    }
    // and a workflow's sets and steps: their frames, and the cards closed
    // (and the wires between them, where one bends out past them - one going back to a step to the left loops out on both sides)
    for (const b of [partsBounds({ sets, steps, wires: [] }), wiresExtent(sets, steps, wires)]) {
      if (!b) continue;
      bounds.min = { x: Math.min(bounds.min.x, b.x0), y: Math.min(bounds.min.y, b.y0) };
      bounds.max = { x: Math.max(bounds.max.x, b.x1), y: Math.max(bounds.max.y, b.y1) };
    }
    // and the conversations' frames, what each sees (one of the whole page has none: its tab, at its corner)
    for (const c of conversations) {
      bounds.min = { x: Math.min(bounds.min.x, c.x0), y: Math.min(bounds.min.y, c.y0) };
      bounds.max = { x: Math.max(bounds.max.x, c.wholePage ? c.x0 : c.x1), y: Math.max(bounds.max.y, c.y1) };
    }
    // and the chips drawn over the page - a molecule's frames chip wider than the set it is in: each as large on the page at
    // any zoom (utils/pageScale), so where it lies now is where it lies after the fit (utils/fitExtent). The canvas's camera
    // looks straight down; one that does not, none taken.
    const straight = (cam as THREE.Camera & { isOrthographicCamera?: boolean }).isOrthographicCamera;
    const doc = htmlLayer?.current ?? gl.domElement.parentElement ?? gl.domElement;
    const now = { x: cam.position.x, y: cam.position.y, zoom: cam.zoom || 1 };
    const canvasBox = gl.domElement.getBoundingClientRect();
    // (and those drawn by WebGL, where it drew them last: the measurements' values on the molecules in 3D - ValueChips3D - and the
    //  molecules' and stacks' frames chips, with their names - PagePlaced)
    const chips = straight
      ? [...valueChipsOn(gl.domElement), ...placedBoxes()].reduce<PageBox | null>((box, b) => joined(box, b), screenToPage([...doc.querySelectorAll(".meno-page-chip, [data-fit-page]")].map((el) => el.getBoundingClientRect()), now, canvasBox))
      : null;
    // (and the molecules' notes over them, drawn as large as the page only between two scales: how much they take, at the zoom a fit comes to)
    const notes = straight
      ? [...doc.querySelectorAll<HTMLElement>("[data-fit-notes]")].map((el) => ({ box: el.getBoundingClientRect(), gap: Number(el.dataset.fitNotes) || 0 }))
      : [];
    if (chips) {
      bounds.min = { x: Math.min(bounds.min.x, chips.x0), y: Math.min(bounds.min.y, chips.y0) };
      bounds.max = { x: Math.max(bounds.max.x, chips.x1), y: Math.max(bounds.max.y, chips.y1) };
    }
    // and the molecules in 3D, as each is turned and shown now, as the
    // camera sees them: straight from above, by an orthographic camera (the
    // canvas's); in perspective, first from straight above each, then - as
    // one off to the side is seen further out - from where that first fit
    // put the camera
    const eyeHeight = eyeOf(camera)?.z;
    const { turns3d, frames3d } = store.getState();
    const style3d = style3dOf(store.getState());
    const poses = molecules3d.map((m) =>
      poseOf(m, solidOf(m, style3d), lookOf(m), turns3d[m.id], frames3d[m.id]),
    );
    // and what is drawn round a selection past what it holds - its turn handle, port and 3D button - each as large on the page at
    // any zoom, so they take the same box on the page at the zoom a fit comes to (./selectionHandles)
    const picked = store.getState().selPictures;
    const { sel } = store.getState();
    const handles = selectionHandlesBox(model, sel.atoms, picked.size, {
      molecules: molecules3d,
      sel3d: store.getState().sel3d,
      style: style3d,
      turns: turns3d,
      frames: frames3d,
      pictures: pictures.filter((p) => picked.has(p.id)),
      labels: laidOut ? labelReach(laidOut, la, opts) : undefined,
      eyeHeight,
    }, atomsTaken(model, sel));
    // (what can be seen: the column, over the canvas's right side, left out)
    // (the column filling the workspace: what it leaves once it is back beside the canvas)
    const { cover, along } = fitCover(store.getState(), size.width);
    const w = size.width - cover;
    const h = size.height;
    const pad = Math.max(0, Math.min(paddingPx, Math.min(w, h) * 0.45));
    // (and the notice laid over the canvas's top, where one stands now: what is shown, and its handle and button, kept clear below it -
    //  read where it is laid out; the view is not fitted again as one comes or goes)
    const noticeEl = gl.domElement.closest("[data-place='page']")?.querySelector("[data-fit-top]");
    const noticeBox = noticeEl?.getBoundingClientRect();
    const space = fitSpace(w, h, pad, noticeBox && noticeBox.height > 0 ? noticeBox.bottom : null, canvasBox.top);
    const fitFrom = (over?: { x: number; y: number }, more?: PageBox | null, round: PageBox | null = handles) => {
      let minX = Math.min(bounds.min.x, more?.x0 ?? Infinity, round?.x0 ?? Infinity);
      let minY = Math.min(bounds.min.y, more?.y0 ?? Infinity, round?.y0 ?? Infinity);
      let maxX = Math.max(bounds.max.x, more?.x1 ?? -Infinity, round?.x1 ?? -Infinity);
      let maxY = Math.max(bounds.max.y, more?.y1 ?? -Infinity, round?.y1 ?? -Infinity);
      for (const [i, pose] of poses.entries()) {
        const from = over ?? pose.at;
        const b = seenBounds(pose, eyeHeight == null ? undefined : { x: from.x, y: from.y, z: eyeHeight });
        minX = Math.min(minX, b.minX);
        maxX = Math.max(maxX, b.maxX);
        minY = Math.min(minY, b.minY);
        maxY = Math.max(maxY, b.maxY);
        // (and the chip that hangs under it, saying its name and its frames: one just put down has none drawn yet)
        const chips = chipsUnder(molecules3d[i], molecules3d, frames3d);
        minX = Math.min(minX, chips.x - chips.wide / 2);
        maxX = Math.max(maxX, chips.x + chips.wide / 2);
        minY = Math.min(minY, b.minY - chips.high);
      }
      const box = { x0: minX, y0: minY, x1: maxX, y1: maxY };
      return { ...boxFitted(box, space, came ? (viewGoalOf(cam) ?? now).zoom : maxFitZoom(style)), box };
    };
    let seen = fitFrom();
    if (!isFinite(seen.cx)) return;
    if (poses.length && eyeHeight != null) seen = fitFrom({ x: seen.cx, y: seen.cy });
    // (the notes at the zoom it comes to, and again at the zoom they bring it to: it settles in a pass or two)
    for (let pass = 0; pass < 3 && notes.length; pass++) {
      const more = joined(null, notesOnPage(notes, now, canvasBox, seen.zoom));
      const again = fitFrom(poses.length && eyeHeight != null ? { x: seen.cx, y: seen.cy } : undefined, more);
      const settled = Math.abs(again.zoom - seen.zoom) < seen.zoom * 1e-3;
      seen = again;
      if (settled) break;
    }
    if (first && !came) seen = { ...seen, zoom: Math.min(seen.zoom, cam.zoom || seen.zoom) };
    const canvas = { w: size.width, h, cover, lift: space.lift };
    // (a drawing's file: the middle of all it holds, its words however far to one side - not of the handles round it, as it is selected)
    const middle = () => (({ cx, cy }) => ({ x: cx, y: cy }))(fitFrom(undefined, null, null));
    const inRoom = came ? openedView(came.at ?? middle(), seen, canvas, pad) : middled(seen, canvas);
    const whole = along ? { ...inRoom, x: inRoom.x + along / inRoom.zoom } : inRoom;
    if (fitted.current || (trigger !== lastTriggerRef.current && store.getState().fitByHand === trigger)) {
      fitted.current = true;
      went("fit", viewGoalOf(cam) ?? now, whole);
      setViewGoal(cam, whole);
    } else {
      // (a workspace opened once the view is up: the view's middle kept where all of it is seen there, else moved as little as shows it)
      const least = !firstView && !came && store.getState().fitKept !== trigger;
      const to = least ? leastMoved({ x: cam.position.x, y: cam.position.y, zoom: seen.zoom }, seen, canvas, pad) : whole;
      cam.zoom = to.zoom;
      cam.updateProjectionMatrix();
      cam.position.set(to.x, to.y, cam.position.z);
      went("fit", now, to);
      // (made with this to show: with the column over it from the first, whole beside that too - ./coverLayer)
      if (firstView) setViewOpened(cam);
      // (PanZoom2D hears of a fit from the store, before this canvas is told of it: it has the view's middle as it was, and would set it back
      //  there at its next frame: taken up from here)
      setViewRelaid(cam);
      fitted.current = true;
    }
    invalidate();
    lastTriggerRef.current = trigger;
    // size changes should also refit
  }, [
    model.atoms,
    model.bonds,
    molecules3d,
    arrows,
    pluses,
    captions,
    pdfs,
    pictures,
    slides,
    shapes,
    relations,
    cycles,
    inks,
    texts,
    sets,
    steps,
    wires,
    conversations,
    style,
    camera,
    size.width,
    size.height,
    invalidate,
    gl,
    htmlLayer,
    placedBoxes,
    paddingPx,
    trigger,
    autoFitSuspended,
    store,
  ]);
  // (seen from where something else showed the same drawing: at once, and no fit of what it opened with - utils/seenFrom)
  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera;
    return canvasSeen(store, {
      get: () => ({ x: cam.position.x, y: cam.position.y, zoom: cam.zoom || 1 }),
      set: ({ x, y, zoom }) => {
        letViewGoalGo(cam);
        cam.zoom = zoom;
        cam.updateProjectionMatrix();
        cam.position.set(x, y, cam.position.z);
        setViewRelaid(cam);
        fitted.current = true;
        invalidate();
      },
    });
  }, [camera, store, invalidate]);
  // What was just put down, shown: the view eased along to take it in, or
  // out as little as needed, in what the column leaves (utils/viewShow)
  const showRequest = useEditor((s) => s.showRequest);
  const shown = useRef(showRequest?.n ?? 0);
  // (the view as menus moved it, and where it is given back to as the last of them has shut: below)
  const menuRoom = useRef<MenuRoom>(null);
  const goingBack = useRef<ViewAt | null>(null);
  useEffect(() => {
    if (!showRequest || showRequest.n === shown.current) return;
    shown.current = showRequest.n;
    const cam = camera as THREE.OrthographicCamera;
    // (the column as it will be once it is open - one opening with what was put down, as a new chat's does, still shut now
    //  - or shut: the view follows it there, so the show is answered for where it comes to rest)
    const st = store.getState();
    const cover = columnAhead(st, size.width);
    const at = { x: cam.position.x, y: cam.position.y, zoom: cam.zoom || 1 };
    if (showRequest.larger && !largerThanView((viewGoalOf(cam) ?? at).zoom, { w: size.width, h: size.height, cover }, showRequest.box)) return;
    const from = (view: ViewAt) => viewToShow(view, { w: size.width, h: size.height, cover, coverNow: st.cover }, showRequest.box, paddingPx);
    // (put down by a menu's row, the view moved for the menu: shown from where the view goes back to as the menu shuts - and it goes back
    //  there at once where that shows it and the view as it stands does not)
    const rest = viewAfterMenus(menuRoom.current, { at, goal: viewGoalOf(cam), stopped: viewStopOf(cam) }, goingBack.current);
    const to = from(rest) ?? (from(at) ? rest : null);
    if (!to) return;
    went("show", rest === at ? (viewGoalOf(cam) ?? at) : rest, to);
    // (with the column, where it is still on its way: one move)
    setViewGoal(cam, Math.abs(cover - st.cover) > 0.5 ? besideColumn(to) : { zoom: to.zoom, x: to.x, y: to.y });
    invalidate();
  }, [showRequest, camera, size.width, size.height, store, paddingPx, invalidate]);
  // A menu opened past the canvas's edge: the page eased along by what it lay
  // past (menuAt), the zoom as it is - and eased back once every menu it
  // moved for has shut, if the view is still where they sent it (menuRoom)
  const panRequest = useEditor((s) => s.panRequest);
  const panned = useRef(panRequest?.n ?? 0);
  useEffect(() => {
    if (!panRequest || panRequest.n === panned.current) return;
    panned.current = panRequest.n;
    const cam = camera as THREE.OrthographicCamera;
    const at = { x: cam.position.x, y: cam.position.y, zoom: cam.zoom || 1 };
    const now = { at, goal: viewGoalOf(cam), stopped: viewStopOf(cam) };
    if (panRequest.back) {
      const menus = menuRoom.current;
      // (a panel or the column opened from the menu: given back as that is in the room it leaves)
      const back = backBeforeRoom(store.getState(), cam, size, (at) => roomFreed(menus, { at })) ?? roomFreed(menus, now);
      menuRoom.current = null;
      goingBack.current = back;
      if (!back) return;
      setViewGoal(cam, back);
    } else {
      const to = { zoom: at.zoom, ...middleAfterPan(cam, size, panRequest.dx, panRequest.dy) };
      menuRoom.current = roomAsked(menuRoom.current, now, to);
      setViewGoal(cam, to);
    }
    invalidate();
  }, [panRequest, camera, size.width, size.height, invalidate]);
  return null;
}
