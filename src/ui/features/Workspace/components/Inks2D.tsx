/**
 * Writing by hand on the page (docs/PRESENTING.md, *Handwriting*): each
 * piece as lib/chem/ink draws its strokes - a pen's over everything on the
 * page, a marker's see-through and under the words - and the stroke being
 * written, as it will be kept.
 *
 * A press on a piece's strokes is as on a picture: a drag moves the view;
 * held still, it is taken hold of and selected, and the drag then moves it;
 * a click selects it; Ctrl (⌘) and a click adds it to the selection or takes
 * it out. Selected, its strokes are lit. What the drawing has under the
 * pointer is pressed, not the writing.
 */
import { longPressMs } from "../longPress";
import * as THREE from "three";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import { useEditor, useEditorStore } from "../store";
import type { Ink, InkLook } from "../store/types";
import { COLORS } from "../../../theme/colors";
import { levelStep, restingAt } from "./ringTiming";
import { pressWithKeys } from "../utils/dragCopy";
import { waitsToSee } from "../utils/pressKeys";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { inkColour, inkWidth, markerColour, MARKER_OPACITY, strokeHit, strokesBounds, type InkStroke } from "../../../../lib/chem/ink";
import { setInUse } from "../../../../lib/chem/palette";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { strokesGeometry } from "./inkGeometry";
import { useMarks } from "./markPresence";
import { pressHeld } from "./pressHeld";
import { pageAt } from "../utils/page";
import { dragSelection } from "../utils/dragSelection";
import { DOUBLE_CLICK_MS } from "../constants";
import { HeldGlow } from "./HeldLight";
import { type Held } from "./held";
import { useDrawnLayout, useDrawnZoom } from "./drawnLayoutContext";
import { bondLinePtOf } from "../../../../lib/chem/shapes";
import { boxRaycast, NO_RAYCAST, PartFramesProvider, pixelNow, SQUARE, UNSEEN, usePartFrame, usePartFrames } from "./partFrames";
import { useThingRef } from "../presenting/talkAway";
import { AS_ITS_OWN, atLevel, OVER_ALL, UNDER_INK } from "../pageGl/levels";

/** Where writing lies: a pen's over the drawing, words and shapes (under the slides' frames, 0.6); a marker's over the shapes and under the drawing's fills (-0.05). */
const Z_PEN = 0.3;
const Z_MARKER = -0.12;
/** A pen's writing while a talk is given: over everything on the page. */
const Z_TALK = 0.7;
const Z_STEP = 1e-4;
/** On the screen, in pixels: how far off a stroke a press still takes it; how far round its strokes the light reaches. */
const EDGE_PX = 5;
const LIT_PX = 3;
const LIT = 0.2;
const CHOSEN = 0.4;
const CLICK_PX = 4;
const PAN_PX = 3;
const POINT_FALLBACK = NOMINAL_BOND_LENGTH / 14.4;

type Pt = { x: number; y: number };

/** Strokes as they are drawn, in a piece's look. */
function StrokesLook({ look, strokes, pointPx, ink, extra = 0, color, opacity }: { look: InkLook; strokes: readonly InkStroke[]; pointPx: number; ink: string; extra?: number; color?: string; opacity?: number }) {
  // (a pen as wide as the drawing's bonds, where it writes so)
  const width = inkWidth(look, pointPx, bondLinePtOf(useDrawnLayout().opts)) + extra;
  const marker = look.pen === "marker";
  // (a marker's own colour: the first of the set in use)
  const own = markerColour(setInUse(useAppSettings((s) => s.colours)));
  const geometry = useMemo(() => strokesGeometry(strokes, width, !marker), [strokes, width, marker]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const o = opacity ?? (marker ? MARKER_OPACITY : 1);
  return (
    <mesh geometry={geometry} frustumCulled={false} raycast={NO_RAYCAST}>
      <meshBasicMaterial color={color ?? inkColour(look, ink, own)} transparent={o < 1} opacity={o} depthWrite={o >= 1} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** One stroke of a piece as a mark by itself (utils/markPresence), its id the piece's and its place in it: a stroke done again comes, those before it in the piece staying as they are. */
type StrokeMark = { id: number; piece: Ink; stroke: InkStroke };
const MOST = 1e5;
const pieceOf = (id: number) => Math.floor(id / MOST);
/** Each piece's strokes, the same ones as long as it is. */
const marksOf = new WeakMap<Ink, StrokeMark[]>();
const strokesOf = (piece: Ink): StrokeMark[] => {
  let own = marksOf.get(piece);
  if (!own) marksOf.set(piece, (own = piece.strokes.map((stroke, i) => ({ id: piece.id * MOST + i, piece, stroke }))));
  return own;
};
/** Another stroke is one of another number of points: moved, or in another pen, it is as it is at once; in another colour, it goes over to that. */
const strokeLook = ({ stroke, piece }: StrokeMark) => ({ form: String(stroke.points.length), colour: piece.color ?? "", paints: [piece.color ?? ""] });

/** Strokes on their way in or out, those of one piece and one strength together, in one geometry from frame to frame (`kept`). */
function onTheWay(kept: Map<string, readonly InkStroke[]>, list: readonly { item: StrokeMark; strength: number }[], way: string): { key: string; piece: Ink; strokes: readonly InkStroke[]; strength: number }[] {
  const by = new Map<string, { item: StrokeMark; strength: number }[]>();
  for (const x of list) {
    const k = `${pieceOf(x.item.id)}@${x.strength}`;
    by.set(k, [...(by.get(k) ?? []), x]);
  }
  return [...by.values()].map((of) => {
    const key = `${way}${of.map((x) => x.item.id).join()}`;
    const strokes = of.map((x) => x.item.stroke);
    const was = kept.get(key);
    const same = was?.length === strokes.length && was.every((s, i) => s === strokes[i]);
    if (!same) kept.set(key, strokes);
    return { key, piece: of[0].item.piece, strokes: same ? was : strokes, strength: of[0].strength };
  });
}

export default function Inks2D() {
  const inks = useEditor((s) => s.inks);
  const selInks = useEditor((s) => s.selInks);
  const hovered = useEditor((s) => s.hoveredInk);
  const draft = useEditor((s) => s.inkDraft);
  const talkInk = useEditor((s) => s.talkInk);
  // (a stroke done again or undone: utils/markPresence. One written by hand is seen already, as `draft`; one rubbed out, or cut in two, is as the rubber has it)
  const written = useRef(false);
  const { opts } = useDrawnLayout();
  const ink = opts.bondColor ?? "#000000";
  const marker = markerColour(setInUse(useAppSettings((s) => s.colours)));
  const own = ({ piece }: StrokeMark) => [inkColour({ pen: piece.pen }, ink, marker)];
  const marks = useMarks("ink", useMemo(() => inks.flatMap(strokesOf), [inks]), strokeLook, { from: () => (written.current || pressHeld() ? 1 : null), elsewhere: () => pressHeld(), own });
  useLayoutEffect(() => void (written.current = !!draft), [draft]);
  const kept = useRef(new Map<string, readonly InkStroke[]>());
  if (!marks.on) kept.current.clear();
  const coming = marks.on ? inks.flatMap(strokesOf).flatMap((item) => { const way = marks.wayIn(item.id); return way ? [{ item, strength: way.strength }] : []; }) : [];
  const ways = marks.on ? [...onTheWay(kept.current, coming, "in"), ...onTheWay(kept.current, marks.gone, "out")] : [];
  /** The strokes of a piece that are there: all but those on their way in. */
  const there = (k: Ink): readonly InkStroke[] => {
    if (!coming.length) return k.strokes;
    const out = new Set(coming.filter((x) => x.item.piece === k).map((x) => x.item.stroke));
    if (!out.size) return k.strokes;
    const still = k.strokes.filter((s) => !out.has(s));
    const was = kept.current.get(`${k.id}`);
    if (was?.length === still.length && was.every((s, i) => s === still[i])) return was;
    kept.current.set(`${k.id}`, still);
    return still;
  };
  const zOf = (id: number, pen: Ink["pen"]) => {
    const at = inks.findIndex((x) => x.id >= id);
    return (pen === "marker" ? Z_MARKER : Z_PEN) + (at < 0 ? inks.length : at) * Z_STEP;
  };
  const pointPx = opts.pointPx ?? POINT_FALLBACK;
  const camera = useThree((st) => st.camera);
  const gl = useThree((st) => st.gl);
  // (each piece's work at each frame done from this one callback: partFrames)
  const parts = usePartFrames();
  const toWorld = useCallback(
    (cx: number, cy: number): Pt => {
      const rect = gl.domElement.getBoundingClientRect();
      const p = pageAt(((cx - rect.left) / rect.width) * 2 - 1, -(((cy - rect.top) / rect.height) * 2 - 1), camera);
      return { x: p.x, y: p.y };
    },
    [gl, camera],
  );
  return (
    <PartFramesProvider value={parts}>
      <group>
        {inks.map((k, i) => (
          <InkItem key={k.id} k={k} strokes={there(k)} z={(k.pen === "marker" ? Z_MARKER : Z_PEN) + i * Z_STEP} pointPx={pointPx} ink={ink} selected={selInks.has(k.id)} hovered={hovered === k.id} toWorld={toWorld} color={marks.paints(k.id * MOST)?.[0].color} />
        ))}
        {ways.map(({ key, piece, strokes, strength }) => (
          <group key={key} position={[0, 0, zOf(piece.id, piece.pen)]} userData={atLevel(piece.level)}>
            <StrokesLook look={piece} strokes={strokes} pointPx={pointPx} ink={ink} opacity={(piece.pen === "marker" ? MARKER_OPACITY : 1) * strength} />
          </group>
        ))}
        {/* (a pen's writing over the slide while a talk is given, over everything) */}
        {talkInk.map((k, i) => (
          <TalkStroke key={`talk${i}`} k={k} z={Z_TALK + i * Z_STEP} pointPx={pointPx} ink={ink} />
        ))}
        {draft && (
          <group position={[0, 0, (draft.look.pen === "marker" ? Z_MARKER : Z_PEN) + inks.length * Z_STEP]}>
            <StrokesLook look={draft.look} strokes={[draft.stroke]} pointPx={pointPx} ink={ink} />
          </group>
        )}
      </group>
    </PartFramesProvider>
  );
}

/** A stroke written over the slide in a talk: drawn up once. */
function TalkStroke({ k, z, pointPx, ink }: { k: { look: InkLook; stroke: InkStroke }; z: number; pointPx: number; ink: string }) {
  const strokes = useMemo(() => [k.stroke], [k.stroke]);
  return (
    <group position={[0, 0, z]}>
      <StrokesLook look={k.look} strokes={strokes} pointPx={pointPx} ink={ink} />
    </group>
  );
}

// (drawn again only as it changes: a pointer coming onto one piece leaves the other thousands as they were)
const InkItem = memo(function InkItem({ k, strokes, z, pointPx, ink, color, selected, hovered, toWorld }: { /** The colour it is drawn in, on its way to its own (utils/markPresence); there, none. */ color?: string; k: Ink; /** Those of its strokes drawn whole. */ strokes: readonly InkStroke[]; z: number; pointPx: number; ink: string; selected: boolean; hovered: boolean; toWorld: (cx: number, cy: number) => Pt }) {
  const store = useEditorStore();
  const there = useThingRef(`ink:${k.id}`);
  // (the canvas's state taken a part at a time: the whole of it would draw every piece again as any of it changed)
  const camera = useThree((st) => st.camera);
  const invalidate = useThree((st) => st.invalidate);
  const width = inkWidth(k, pointPx, bondLinePtOf(useDrawnLayout().opts));
  // the light round its strokes, under the pointer or selected - there only as long as it is
  const [glowing, setGlowing] = useState(false);
  if ((hovered || selected) && !glowing) setGlowing(true);
  const [held, setHeld] = useState<(Held & Pt) | null>(null);
  useEffect(() => invalidate(), [held, invalidate]);
  // (round its strokes; as far again as a press may miss by, at the zoom of the press - boxRaycast)
  const b = useMemo(() => strokesBounds(k.strokes, width / 2) ?? { x0: 0, y0: 0, x1: 0, y1: 0 }, [k.strokes, width]);
  const m = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
  const raycast = useMemo(() => boxRaycast(camera, () => b, EDGE_PX), [camera, b]);
  const drawingHas = () => {
    const st = store.getState();
    return st.hovered.atomId != null || st.hovered.bondId != null || st.hovered3d != null || st.hoveredArrow != null || st.hoveredPlus != null || st.hoveredCaption != null || st.hoveredMark != null || st.hoveredSlide != null || st.inkMode != null;
  };
  const hit = (p: Pt) => k.strokes.some((s) => strokeHit(s, p, EDGE_PX * pixelNow(camera), width));
  const onMove = (e: { point: THREE.Vector3; stopPropagation: () => void }) => {
    const st = store.getState();
    if (!drawingHas() && hit({ x: e.point.x, y: e.point.y })) {
      e.stopPropagation();
      st.setHoveredInk(k.id);
    } else if (st.hoveredInk === k.id) st.setHoveredInk(null);
  };
  const out = () => {
    if (store.getState().hoveredInk === k.id) store.getState().setHoveredInk(null);
  };
  const onDown = (e: { nativeEvent: PointerEvent; point: THREE.Vector3; stopPropagation: () => void }) => {
    const ev = e.nativeEvent;
    const st = store.getState();
    if (ev.button !== 0 || drawingHas() || !hit({ x: e.point.x, y: e.point.y })) return;
    e.stopPropagation();
    st.setHoveredInk(k.id);
    // (Ctrl or ⌘, Shift or the copy key held: a click as the button comes up - added or taken out, or as with no key - and a drag a
    //  move kept on one axis with Shift, or of a copy with the copy key: utils/pressKeys, utils/dragCopy)
    if (waitsToSee(ev)) {
      pressWithKeys(store, toWorld, ev, { kind: "ink", id: k.id }, {
        click: (kind) => {
          const sk = store.getState();
          if (kind === "toggle") sk.toggleInkSel(k.id);
          else if (!sk.selInks.has(k.id)) {
            sk.clearSel();
            sk.selectInks([k.id]);
          }
          sk.suppressDoubleClick(DOUBLE_CLICK_MS);
        },
      });
      return;
    }
    const from = { x: ev.clientX, y: ev.clientY };
    const move = () => {
      store.getState().beginPanHold(ev.pointerId);
      dragSelection(store, toWorld, from, (u) => {
        const s2 = store.getState();
        s2.endPanHold(u.pointerId);
        s2.suppressDoubleClick(DOUBLE_CLICK_MS);
        setHeld((h) => (h && h.let == null ? { ...h, let: performance.now() } : h));
      });
    };
    if (st.selInks.has(k.id)) {
      move();
      return;
    }
    const at = toWorld(ev.clientX, ev.clientY);
    setHeld({ x: at.x - m.x, y: at.y - m.y, start: performance.now() });
    invalidate();
    let panned = false;
    const hold = window.setTimeout(() => {
      stop();
      const s2 = store.getState();
      s2.clearSel();
      s2.selectInks([k.id]);
      setHeld((h) => (h ? { ...h, done: performance.now() } : h));
      move();
    }, longPressMs());
    const onMoveDrag = (mv: PointerEvent) => {
      if (panned || Math.hypot(mv.clientX - from.x, mv.clientY - from.y) < PAN_PX) return;
      panned = true;
      window.clearTimeout(hold);
      setHeld((h) => (h ? { ...h, let: performance.now() } : h));
    };
    const onUp = (u: PointerEvent) => {
      stop();
      window.clearTimeout(hold);
      setHeld((h) => (h && h.let == null ? { ...h, let: performance.now() } : h));
      if (panned || Math.hypot(u.clientX - from.x, u.clientY - from.y) >= CLICK_PX) return;
      const s2 = store.getState();
      s2.clearSel();
      s2.selectInks([k.id]);
      s2.suppressDoubleClick(DOUBLE_CLICK_MS);
    };
    const stop = () => {
      window.removeEventListener("pointermove", onMoveDrag);
      window.removeEventListener("pointerup", onUp, true);
    };
    window.addEventListener("pointermove", onMoveDrag);
    window.addEventListener("pointerup", onUp, true);
  };
  return (
    <group ref={there} position={[0, 0, z]} userData={atLevel(k.level)}>
      {glowing && (
        <group position={[0, 0, -Z_STEP / 4]}>
          <LightRound k={k} pointPx={pointPx} chosen={selected} to={selected ? CHOSEN : hovered ? LIT : 0} gone={() => setGlowing(false)} />
        </group>
      )}
      {strokes.length > 0 && <StrokesLook look={k} strokes={strokes} pointPx={pointPx} ink={ink} color={color} />}
      <mesh args={[SQUARE, UNSEEN]} position={[0, 0, Z_STEP / 2]} raycast={raycast} userData={{ takes: hit }} onPointerMove={onMove} onPointerOut={out} onPointerDown={onDown} />
      {held && <InkHeld held={held} b={b} gone={() => setHeld(null)} />}
    </group>
  );
});

/** A press held on a piece: its light over the box round its strokes, as far again as a press may miss by at the zoom the drawing is taken up at. */
function InkHeld({ held, b, gone }: { held: Held & Pt; b: { x0: number; y0: number; x1: number; y1: number }; gone: () => void }) {
  const slack = EDGE_PX / useDrawnZoom();
  const m = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
  return (
    <group position={[m.x, m.y, 0]}>
      <HeldGlow held={held} b={{ x0: b.x0 - slack - m.x, x1: b.x1 + slack - m.x, y0: b.y0 - slack - m.y, y1: b.y1 + slack - m.y }} at={held} z={Z_STEP / 3} gone={gone} />
    </group>
  );
}

/**
 * The light round a piece's strokes: coming as it is lit (`to`) and going
 * as it is not - `gone` told once gone - as far round them on the screen at
 * any zoom, made again as the view zooms while it is there. A piece
 * `chosen` is lit over all that covers it.
 */
function LightRound({ k, pointPx, chosen, to, gone }: { k: Ink; pointPx: number; chosen: boolean; to: number; gone: () => void }) {
  const invalidate = useThree((st) => st.invalidate);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: COLORS.highlight, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, ...UNDER_INK }), []);
  useEffect(() => () => material.dispose(), [material]);
  // (the view's zoom as the drawing takes it up: drawn again as it changes - drawnLayoutContext `useDrawnZoom`)
  const px = 1 / useDrawnZoom();
  const width = inkWidth(k, pointPx, bondLinePtOf(useDrawnLayout().opts)) + 2 * LIT_PX * px;
  const marker = k.pen === "marker";
  const geometry = useMemo(() => strokesGeometry(k.strokes, width, !marker), [k.strokes, width, marker]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const lit = useRef(restingAt(0));
  usePartFrame((_, dt) => {
    if (!levelStep(lit.current, to, dt)) return to === 0 ? gone() : undefined;
    material.opacity = lit.current.at;
    invalidate();
  });
  return <mesh geometry={geometry} material={material} frustumCulled={false} userData={chosen ? OVER_ALL : AS_ITS_OWN} raycast={NO_RAYCAST} />;
}
