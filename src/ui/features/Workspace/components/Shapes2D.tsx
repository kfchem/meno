/**
 * Shapes on the page (docs/PRESENTING.md, *Shapes*): each drawn as
 * lib/chem/shapes says - filled, its line over its fill - under the drawing and over the pictures and PDFs, each over
 * those before it; and one being drawn from Quick Add, as it will be.
 *
 * A press on one is as on a picture: on its line, or anywhere inside it
 * where it is filled - a shape with no fill lets a press inside it through
 * to what is under it. A drag moves the view; held still a moment, it is
 * taken hold of - lit from the pointer out - and selected, and the drag
 * then moves it. A click selects it alone; Ctrl (⌘ on a Mac) and a click
 * adds it to the selection or takes it out. A shape is a shape: no words
 * are written in it. Selected, it is lit along its line, with a handle at
 * each corner and side of a box and each end of a line: dragged, it takes
 * that corner, side or end along, one step - Shift keeping a box's
 * proportions, a line to steps of 15 degrees. A rectangle selected alone
 * has one more, inside its top left corner, where its corners' curve
 * begins: dragged along its top, it rounds them, from square to round
 * ends. Its corners rounded otherwise - from its menu, by an undo - go
 * round or square eased; its line is as wide as the drawing's bonds unless
 * it has a width of its own. What is drawn over it - atoms, bonds, words, arrows - is
 * pressed, not it. Lit along its line while the pointer is on it.
 */
import { longPressMs } from "../longPress";
import * as THREE from "three";
import { memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import { useEditor, useEditorStore } from "../store";
import type { Shape } from "../store/types";
import { COLORS } from "../../../theme/colors";
import { TAU, easeOut, follow, frameStep } from "../../../theme/motion";
import { levelStep, restingAt, type Level } from "./ringTiming";
import { setCursor, type CursorName } from "../../../theme/cursors";
import { pressWithKeys } from "../utils/dragCopy";
import { waitsToSee } from "../utils/pressKeys";
import {
  asBonds,
  bondLinePtOf,
  drawnShape,
  fillOutline,
  handlesOf,
  isBox,
  isFilled,
  lineWidthOf,
  middleOf,
  outlinesOf,
  reshaped,
  roundestOf,
  shapeBounds,
  shapeHit,
  strokePieces,
  strokeTriangles,
  type ShapeGeometry,
  type ShapeHandle,
} from "../../../../lib/chem/shapes";
import { pageAt } from "../utils/page";
import { guideScale, guideSides } from "../utils/guiding";
import { nearlyOfThing, shapeNow } from "../utils/nearlyRead";
import { dragSelection } from "../utils/dragSelection";
import { DOUBLE_CLICK_MS } from "../constants";
import { HeldGlow } from "./HeldLight";
import { type Held } from "./held";
import { useDrawnLayout, useDrawnZoom } from "./drawnLayoutContext";
import { lineLight } from "./lineLight";
import { polyTriangles } from "./polyTriangles";
import { POINT_FALLBACK, SHAPES_STEP, SHAPES_Z } from "./shapeLayer";
import { WholeTexts2D } from "./Labels2D";
import { useTypefaces } from "../../../fonts/typefaces";
import { shapeWord, shapeWordBox } from "../../../../lib/chem/shapeWords";
import { atomsIn, bracketsSaid, withTheirWords } from "../utils/bracketsRound";
import { middleOfAtoms } from "../utils/bracketsOnWay";
import { NoticeAt } from "./NotesMark3D";
import { GLIDE_MS } from "./DrawnLayout";
import { pressHeld } from "./pressHeld";
import { atStrength, useMarks } from "./markPresence";
import { wordOf, placeBetween, type MarkPlace, type Paint } from "../utils/markPresence";
import { useWayWith, wayOf, type Way } from "./wayWith";
import { pairMiddles, ThinStrokes, ThinStrokesContext } from "./drawnInk";
import { devicePx } from "../pageGl/units";
import { gripSets, type GripSet } from "../utils/gripSets";
import { roundHandleAt, roundInOf, roundsOf } from "./shapeRounds";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { pageLength, reachAt } from "../utils/pageScale";
import { boxRaycast, NO_RAYCAST, PartFramesProvider, pixelNow, SQUARE, UNSEEN, usePartFrame, usePartFrames } from "./partFrames";
import { useThingRef } from "../presenting/talkAway";
import { AS_ITS_OWN, atLevel, OVER_ALL, UNDER_INK } from "../pageGl/levels";
import { useHost } from "../../../../lib/page/host";

/** How far off its line a press still takes a shape, in screen pixels; how far either side of its line the light along it reaches, in page pixels. */
const EDGE_PX = 5;
const LIT_PX = 4;
/** How lit a shape's line is under the pointer, and selected. */
const LIT = 0.18;
const CHOSEN = 0.38;
/** A handle: its radius on the page, in page pixels; how far off it a press still takes it, in its radii on the screen at the page's own scale; how small a box may be made, in screen pixels. */
const HANDLE_PX = 5;
const HANDLE_HIT = 2;
const LEAST_PX = 8;

/** How far a press may move and still be a click, and before it moves the view (PanZoom2D's), in pixels. */
const CLICK_PX = 4;
const PAN_PX = 3;

/**
 * What every selected shape's handles draw with, made once and shared: what
 * a press takes, never drawn; the white; the
 * ring. (A handle each, each its own three parts, was some twenty-four a box:
 * thousands selected took seconds to come and to go.)
 */
const HANDLE_HIT_DISC = new THREE.CircleGeometry(HANDLE_HIT, 20);
const HANDLE_DISC = new THREE.CircleGeometry(1, 20);
const HANDLE_RING = new THREE.RingGeometry(0.68, 1, 20);
/** A handle's white, or its ring, for one set of them: as strong as the set is, on its way too drawn before the light over it, as it is at rest (blended by itself: what three takes as see-through is drawn after). */
const handleInk = (color: string) => new THREE.MeshBasicMaterial({ color, opacity: 0, depthTest: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
const WHITE = new THREE.Color("#ffffff");
const ROUND = new THREE.Color(COLORS.highlight);

type Pt = { x: number; y: number };
type Box = Pick<ShapeGeometry, "x0" | "y0" | "x1" | "y1">;
const boxAlone = ({ x0, y0, x1, y1 }: Box): Box => ({ x0, y0, x1, y1 });
const sameBox = (a: Box, b: Box) => a.x0 === b.x0 && a.y0 === b.y0 && a.x1 === b.x1 && a.y1 === b.y1;

/** Triangles of what a shape draws, in page units: its fill, and its line - told its middle line, to be widened about (components/drawnInk `widensAbout`). */
function shapeGeometry(points: { positions: number[]; indices: number[] }, line = false): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array((points.positions.length / 2) * 3);
  for (let i = 0; i < points.positions.length / 2; i++) {
    pos[3 * i] = points.positions[2 * i];
    pos[3 * i + 1] = points.positions[2 * i + 1];
  }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  if (line) g.setAttribute("middle", new THREE.BufferAttribute(pairMiddles(points.positions), 3));
  g.setIndex(points.indices);
  return g;
}

/** Polygons as triangles - each filled flat - in one set. */
function polygons(polys: readonly Pt[][]): { positions: number[]; indices: number[] } {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const poly of polys) {
    const base = positions.length / 2;
    for (const p of poly) positions.push(p.x, p.y);
    for (const i of polyTriangles(poly)) indices.push(base + i);
  }
  return { positions, indices };
}

/** Lines, each `width` wide, as triangles in one set: as the ink of a line is, or as a light along it. */
function lines(pieces: readonly { points: Pt[]; closed: boolean }[], width: number, of: typeof strokeTriangles = strokeTriangles): { positions: number[]; indices: number[] } {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const piece of pieces) {
    const t = of(piece.points, piece.closed, width);
    const base = positions.length / 2;
    positions.push(...t.positions);
    indices.push(...t.indices.map((i) => i + base));
  }
  return { positions, indices };
}

/** What is drawn of a shape: the area it fills, and over it its line - each of its `pieces`, `width` wide -, each in its own colour and as strong as it is - the line, with `eases`, from frame to frame. */
export function ShapeInk({ area, pieces, width, fill: filled, line: lined, eases = false }: { area: readonly Pt[] | null; pieces: readonly { points: Pt[]; closed: boolean }[] | null; width: number; fill: { color?: string; opacity: number }; line: { color: string; opacity: number }; eases?: boolean }) {
  const fill = useMemo(() => (area ? shapeGeometry(polygons([area as Pt[]])) : null), [area]);
  const line = useMemo(() => (pieces ? shapeGeometry(lines(pieces, width), true) : null), [pieces, width]);
  useEffect(() => () => fill?.dispose(), [fill]);
  useEffect(() => () => line?.dispose(), [line]);
  // its line thinner than a device pixel: a device pixel wide and as much fainter, as the drawing's (components/drawnInk)
  const thin = useContext(ThinStrokesContext);
  const lineMaterial = useRef<THREE.Material | null>(null);
  const base = eases ? lined.opacity : undefined;
  const strokeRef = useCallback(
    (m: THREE.MeshBasicMaterial | null) => {
      if (lineMaterial.current && lineMaterial.current !== m) thin?.delete(lineMaterial.current);
      lineMaterial.current = m;
      if (m) thin?.add(m, width, base);
    },
    [thin, width, base],
  );
  // (`eases`: see-through from its first frame, one on its way out beginning whole)
  return (
    <group>
      {fill && (
        <mesh geometry={fill} frustumCulled={false} raycast={NO_RAYCAST}>
          <meshBasicMaterial color={filled.color} toneMapped={false} transparent={eases || filled.opacity < 1} opacity={filled.opacity} />
        </mesh>
      )}
      {line && (
        <mesh geometry={line} position={[0, 0, SHAPES_STEP / 4]} frustumCulled={false} raycast={NO_RAYCAST}>
          <meshBasicMaterial ref={strokeRef} color={lined.color} toneMapped={false} transparent={eases || lined.opacity < 1} opacity={lined.opacity} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

/** A shape as it is drawn: its fill and its line, at `z` among the shapes. */
function ShapeLook({ s, pointPx, ink, opacity = 1, eases, paints }: { s: ShapeGeometry & { stroke?: string; fill?: string }; pointPx: number; ink: string; opacity?: number; eases?: boolean; /** The colours of its line and its fill, on their way to its own. */ paints?: readonly Paint[] | null }) {
  const key = JSON.stringify(s);
  // (a line or a fill given it, or taken from it, comes or goes in its own colour, the other staying)
  const [line, fill] = paints ?? [];
  const [lined, filled] = [s.stroke !== "none" || (line?.there ?? 0) > 0, !!s.fill || (fill?.there ?? 0) > 0];
  const { area, pieces } = useMemo(
    () => ({ area: filled ? fillOutline(s, pointPx) : null, pieces: lined ? strokePieces(s, pointPx) : null }),
    // (made again when the shape changes, not when it is drawn again)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, pointPx, lined, filled],
  );
  return <ShapeInk area={area} pieces={pieces} width={lineWidthOf(s, pointPx)} fill={{ color: fill?.color ?? s.fill, opacity: opacity * (fill?.there ?? 1) }} line={{ color: line?.color ?? (s.stroke && s.stroke !== "none" ? s.stroke : ink), opacity: opacity * (line?.there ?? 1) }} eases={eases} />;
}

/** How a shape looks as it lies (utils/markPresence): not where - its box goes over to a new one by itself -, nor what is written at brackets. */
const NOT_LOOK = ["id", "x0", "y0", "x1", "y1", "level", "stroke", "fill", "word", "around", "nearly"];
const lookOf = (s: Shape) => ({ form: wordOf(s, NOT_LOOK), colour: `${s.stroke ?? ""} ${s.fill ?? ""}`, paints: [s.stroke === "none" ? null : (s.stroke ?? ""), s.fill ?? null] });
/** The box a shape lies in, or its ends, going over to another no hand gives it (utils/markPresence): not brackets, which go with what they are round. */
const PLACE: MarkPlace<Shape, Box | null> = {
  of: (s) => (s.kind === "brackets" ? null : boxAlone(s)),
  between: (a, b, k) => a && b && placeBetween(a, b, k),
  put: (s, box) => (box ? { ...s, ...box } : s),
  moved: (was, now) => {
    if (!was || !now) return null;
    const by = { x: now.x0 - was.x0, y: now.y0 - was.y0 };
    return Math.hypot(now.x1 - was.x1 - by.x, now.y1 - was.y1 - by.y) < 1e-6 * NOMINAL_BOND_LENGTH ? by : null;
  },
  shifted: (b, by) => b && { x0: b.x0 + by.x, y0: b.y0 + by.y, x1: b.x1 + by.x, y1: b.y1 + by.y },
};
/** How strong a shape being drawn out is drawn. */
const DRAFT_INK = 0.75;

export default function Shapes2D() {
  const shapes = useEditor((s) => s.shapes);
  const selShapes = useEditor((s) => s.selShapes);
  const hovered = useEditor((s) => s.hoveredShape);
  const draft = useEditor((s) => s.shapeDraft);
  const model = useEditor((s) => s.model);
  const drawn = useDrawnLayout();
  const { opts } = drawn;
  const pointPx = opts.pointPx ?? POINT_FALLBACK;
  const ink = opts.bondColor ?? "#000000";
  // (what the brackets say, at their upper right, and what is wrong with it: utils/bracketsRound)
  const said = useMemo(() => bracketsSaid(shapes, model), [shapes, model]);
  // (where each one's word stands: pressed, it is written anew)
  const wordBoxes = useMemo(
    () => new Map(withTheirWords(shapes, said).flatMap((s): [number, Box][] => { const t = shapeWord(s, opts); return t ? [[s.id, shapeWordBox(t, opts)]] : []; })),
    [shapes, said, opts],
  );
  // (each drawn with its line as wide as the bonds', where it has no width of its own - the same one for a shape that has not changed: drawn again only as it does)
  const bondLinePt = bondLinePtOf(opts);
  const asDrawn = useMemo(() => {
    const kept = new WeakMap<Shape, Shape>();
    return (s: Shape) => {
      let d = kept.get(s);
      if (!d) kept.set(s, (d = asBonds(s, bondLinePt)));
      return d;
    };
  }, [bondLinePt]);
  const camera = useThree((st) => st.camera);
  const gl = useThree((st) => st.gl);
  // (each shape's work at each frame done from this one callback: partFrames)
  // (and the shapes' lines as wide and as faint as the zoom has them, set again only as a device pixel changes: drawnInk `ThinStrokes`)
  const thin = useMemo(() => new ThinStrokes(), []);
  const dpr = useThree((st) => st.viewport.dpr);
  const parts = usePartFrames((px) => thin.at(devicePx(1 / px, dpr)));
  const toWorld = useCallback(
    (cx: number, cy: number): Pt => {
      const rect = gl.domElement.getBoundingClientRect();
      const p = pageAt(((cx - rect.left) / rect.width) * 2 - 1, -(((cy - rect.top) / rect.height) * 2 - 1), camera);
      return { x: p.x, y: p.y };
    },
    [gl, camera],
  );
  // (brackets that came with what they are round, or left the page with it: as large and as strong as that is, about its middle - utils/bracketsOnWay)
  const leaving = useEditor((s) => s.leaving);
  const wayWith = useWayWith();
  const wayIn = (s: Shape) => (s.kind === "brackets" && (drawn.growing || drawn.held?.size) ? wayWith(`shape:${s.id}`, middleOfAtoms(model, atomsIn(s, model))) : null);
  const going = drawn.leaving?.size
    ? leaving.flatMap((l) => (drawn.leaving!.has(l.atoms[0].id) ? (l.brackets ?? []) : []).map((g) => ({ g, way: wayOf(drawn, l.atoms[0].id, g.middle) }))).filter(({ g, way }) => way && !shapes.some((s) => s.id === g.s.id))
    : [];
  // (one put down, gone or changed by itself: utils/markPresence. One drawn out is seen already as it is put down, as strong as that was)
  const draftInk = useRef<number | null>(null);
  const marks = useMarks("shape", shapes, lookOf, { from: () => draftInk.current, own: () => [ink] }, PLACE);
  useLayoutEffect(() => void (draftInk.current = draft ? (draft.pair ? 1 : DRAFT_INK) : null), [draft]);
  /** Where a shape is drawn, on its way to where it lies; there, none. */
  const boxOf = (s: Shape): Box | undefined => {
    const on = marks.placed(s);
    return on === s ? undefined : on;
  };
  // (the selected ones, their handles drawn all together, each shape's where that is drawn)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- boxOf: another in each frame, asked only while any is on its way
  const chosen = useMemo(() => shapes.flatMap((s, i) => (selShapes.has(s.id) ? [{ s: asDrawn(s), z: SHAPES_Z + i * SHAPES_STEP, on: boxOf(s) }] : [])), [shapes, selShapes, asDrawn, marks.on && marks]);
  // (their handles, in sets that come and go as one, each as strong as its shape's light: utils/gripSets. One gone keeps them where it was drawn last)
  const lastChosen = useRef(new Map<string, Chosen>()).current;
  const gripLevels = useRef(new Map<number, Level>()).current;
  const gripKey = useRef(0);
  for (const c of chosen) lastChosen.set(`${c.s.id}`, c);
  const [gripsWere, setGrips] = useState<readonly GripSet[]>([]);
  // (the one that rounds the corners of a rectangle selected alone, by its shape's name and a mark)
  const grips = gripSets(gripsWere, [...chosen.map((c) => `${c.s.id}`), ...(chosen.length === 1 && chosen[0].s.kind === "rect" ? [`${chosen[0].s.id}${ROUNDS}`] : [])], () => ++gripKey.current);
  if (grips !== gripsWere) setGrips(grips);
  const gripsGone = useCallback(
    (key: number) => {
      gripLevels.delete(key);
      setGrips((all) => all.filter((g) => g.key !== key));
    },
    [gripLevels],
  );
  // (one gone is under what lay over it; how one was, under how it is)
  const underOf = (id: number) => {
    const at = shapes.findIndex((s) => s.id >= id);
    return (at < 0 ? shapes.length : at) - 0.5;
  };
  const drafted = draft && !draft.pair ? asBonds({ kind: draft.kind, ...drawnShape(draft.kind, draft.from, draft.to, draft.even) }, bondLinePt) : null;
  return (
    <PartFramesProvider value={parts}>
      <ThinStrokesContext.Provider value={thin}>
      <group>
        {shapes.map((s, i) => (
          <ShapeItem key={s.id} s={asDrawn(s)} z={SHAPES_Z + i * SHAPES_STEP} pointPx={pointPx} ink={ink} word={said.words.get(s.id)} wordBox={wordBoxes.get(s.id)} wrong={said.wrong.get(s.id)} selected={selShapes.has(s.id)} hovered={hovered === s.id} toWorld={toWorld} way={wayIn(s) ?? marks.wayIn(s.id)} on={boxOf(s)} paints={marks.paints(s.id)} />
        )).concat(going.map(({ g, way }, i) => (
          <ShapeItem key={g.s.id} s={asDrawn(g.s)} z={SHAPES_Z + (shapes.length + i) * SHAPES_STEP} pointPx={pointPx} ink={ink} word={g.word} selected={g.selected} hovered={false} toWorld={toWorld} way={way} gone />
        )), marks.gone.map(({ key, item, strength, paints }) => (
          <ShapeItem key={key} s={asDrawn(item)} z={SHAPES_Z + underOf(item.id) * SHAPES_STEP} pointPx={pointPx} ink={ink} word={item.word} selected={false} hovered={false} toWorld={toWorld} way={atStrength(strength)} gone paints={paints} />
        )))}
        {drafted && (
          <group position={[0, 0, SHAPES_Z + shapes.length * SHAPES_STEP]}>
            <ShapeLook s={drafted} pointPx={pointPx} ink={ink} opacity={DRAFT_INK} />
          </group>
        )}
        {draft?.pair && (
          <group position={[0, 0, SHAPES_Z + shapes.length * SHAPES_STEP]}>
            <PairComing pair={draft.pair} width={bondLinePt * pointPx} ink={ink} />
          </group>
        )}
        {grips.map((set) => (
          <Handles key={set.key} set={set} chosen={chosen} last={lastChosen} levels={gripLevels} gone={gripsGone} toWorld={toWorld} pointPx={pointPx} />
        ))}
      </group>
      </ThinStrokesContext.Provider>
    </PartFramesProvider>
  );
}

/** How long a pair of brackets coming along takes to go onto what it is to stand round, and off it, in ms. */
const PAIR_MS = 160;

/**
 * A pair of brackets coming along under the pointer (components/bracketsFrom):
 * as it goes onto what it would stand round, or comes off it (`key`), each of
 * its lines eased from where it was drawn to where it now would be.
 */
function PairComing({ pair, width, ink }: { pair: { lines: Pt[][]; key: string }; width: number; ink: string }) {
  const invalidate = useThree((st) => st.invalidate);
  const mesh = useRef<THREE.Mesh>(null);
  const shown = useRef<Pt[][]>(pair.lines);
  const leaving = useRef<{ key: string; off: Pt[][]; at: number }>({ key: pair.key, off: [], at: 0 });
  useLayoutEffect(() => {
    if (leaving.current.key !== pair.key)
      leaving.current = { key: pair.key, off: pair.lines.map((l, i) => l.map((p, j) => { const was = shown.current[i]?.[j] ?? p; return { x: was.x - p.x, y: was.y - p.y }; })), at: performance.now() };
    invalidate();
  }, [pair, invalidate]);
  usePartFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const { off, at } = leaving.current;
    const t = Math.min(1, (performance.now() - at) / PAIR_MS);
    const left = (1 - t) ** 3;
    shown.current = pair.lines.map((l, i) => l.map((p, j) => ({ x: p.x + (off[i]?.[j]?.x ?? 0) * left, y: p.y + (off[i]?.[j]?.y ?? 0) * left })));
    m.geometry.dispose();
    m.geometry = shapeGeometry(lines(shown.current.map((points) => ({ points, closed: false })), width));
    if (t < 1) invalidate();
  });
  useEffect(() => { const m = mesh.current; return () => void m?.geometry.dispose(); }, []);
  return (
    <mesh ref={mesh} frustumCulled={false} raycast={NO_RAYCAST}>
      <meshBasicMaterial color={ink} toneMapped={false} transparent opacity={0.75} side={THREE.DoubleSide} />
    </mesh>
  );
}

// (drawn again only as it changes: a pointer coming onto one shape leaves the other thousands as they were)
const ShapeItem = memo(function ShapeItem({
  s,
  z,
  pointPx,
  ink,
  word,
  wordBox,
  wrong,
  selected,
  hovered,
  toWorld,
  way = null,
  on,
  gone = false,
  paints,
}: {
  s: Shape;
  z: number;
  pointPx: number;
  ink: string;
  /** What is written at the upper right of brackets, where, and what is wrong with it. */
  word?: string;
  wordBox?: Box;
  wrong?: string;
  selected: boolean;
  hovered: boolean;
  toWorld: (cx: number, cy: number) => Pt;
  /** How large and how strong it is drawn while what it came or went with is on its way; there whole, none. */
  way?: Way | null;
  /** The box it is drawn in, on its way to its own; there, none. */
  on?: Box;
  /** Off the page, going from view with what it was round: nothing of it takes the pointer. */
  gone?: boolean;
  /** The colours of its line and its fill, on their way to its own; there, none. */
  paints?: readonly Paint[] | null;
}) {
  const store = useEditorStore();
  // (the canvas's state taken a part at a time: the whole of it would draw every shape again as any of it changed)
  const camera = useThree((st) => st.camera);
  const invalidate = useThree((st) => st.invalidate);
  const there = useThingRef(`shape:${s.id}`);
  // the light along its line, under the pointer or selected - there only as long as it is
  const [glowing, setGlowing] = useState(false);
  if ((hovered || selected) && !glowing) setGlowing(true);
  // taken hold of by a press held on it: where, lit from there
  const [held, setHeld] = useState<(Held & Pt) | null>(null);
  useEffect(() => invalidate(), [held, invalidate]);

  // its corners as round as they now are, eased there - as the handle goes, at once
  const toRound = s.radius ?? 0;
  const rounds = roundsOf(store);
  const [shownRound, setShownRound] = useState(toRound);
  if (shownRound !== toRound && rounds.byHand.has(s.id)) setShownRound(toRound);
  const easing = shownRound !== toRound;
  // brackets where they stand round what they are round, eased there with it - a Clean-up, an undo, an atom's label - and at once under a hand
  const [shownBox, setShownBox] = useState<Box>(s);
  const going = s.kind === "brackets" && !sameBox(shownBox, s) && !pressHeld();
  if (!going && !sameBox(shownBox, s)) setShownBox(s);
  const look = on ? { ...s, ...boxAlone(on), ...(easing ? { radius: shownRound } : {}) } : easing ? { ...s, radius: shownRound } : going ? { ...s, x0: shownBox.x0, y0: shownBox.y0, x1: shownBox.x1, y1: shownBox.y1 } : s;
  // (its handle drawn where its corners are drawn, not where they are going: the two go together)
  useLayoutEffect(() => {
    rounds.shown.set(s.id, shownRound);
    for (const told of rounds.moved) told();
  }, [rounds, s.id, shownRound]);
  useEffect(() => () => void rounds.shown.delete(s.id), [rounds, s.id]);

  const b = useMemo(() => {
    const own = shapeBounds(s, pointPx);
    return wordBox ? { x0: Math.min(own.x0, wordBox.x0), y0: Math.min(own.y0, wordBox.y0), x1: Math.max(own.x1, wordBox.x1), y1: Math.max(own.y1, wordBox.y1) } : own;
  }, [s, pointPx, wordBox]);
  const m = middleOf(b);
  // (what a press takes: the box round it, as far as a press on its line still takes it, at the zoom of the press - whether it is taken, its own to say)
  const raycast = useMemo(() => boxRaycast(camera, () => b, EDGE_PX), [camera, b]);
  const slack = () => EDGE_PX * pixelNow(camera);
  const filled = !!s.fill && isFilled(s.kind);
  const lined = s.stroke !== "none";
  const inWord = (p: Pt) => !!wordBox && p.x >= wordBox.x0 && p.x <= wordBox.x1 && p.y >= wordBox.y0 && p.y <= wordBox.y1;
  // (whether a press at `p`, in the box round it, is on it)
  const takes = (p: Pt): boolean => inWord(p) || !!shapeHit(s, { x: p.x, y: p.y }, slack(), pointPx, filled, lined);
  // (what is drawn on the page over it is pressed, not it)
  const drawingHas = () => {
    const st = store.getState();
    return st.hovered.atomId != null || st.hovered.bondId != null || st.hovered3d != null || st.hoveredArrow != null || st.hoveredPlus != null || st.hoveredCaption != null || st.hoveredMark != null || st.hoveredSlide != null;
  };
  const onMove = (e: { point: THREE.Vector3; stopPropagation: () => void }) => {
    const st = store.getState();
    const hit = !drawingHas() && takes(e.point);
    if (hit) {
      // (the one on top takes it: none under it is lit)
      e.stopPropagation();
      st.setHoveredShape(s.id);
    } else if (st.hoveredShape === s.id) st.setHoveredShape(null);
  };
  const out = () => {
    if (store.getState().hoveredShape === s.id) store.getState().setHoveredShape(null);
  };
  const onDown = (e: { nativeEvent: PointerEvent; point: THREE.Vector3; stopPropagation: () => void }) => {
    const ev = e.nativeEvent;
    const st = store.getState();
    // (taken where the press is on it, whatever the pointer last moved over)
    if (ev.button !== 0 || drawingHas() || !takes(e.point)) return;
    const writes = inWord(e.point);
    e.stopPropagation();
    st.setHoveredShape(s.id);
    // (Ctrl or ⌘, Shift or the copy key held: a click as the button comes up - added or taken out, or as with no key - and a drag a
    //  move kept on one axis with Shift, or of a copy with the copy key: utils/pressKeys, utils/dragCopy)
    if (waitsToSee(ev)) {
      pressWithKeys(store, toWorld, ev, { kind: "shape", id: s.id }, {
        click: (kind) => {
          const sk = store.getState();
          if (kind === "toggle") sk.toggleShapeSel(s.id);
          else if (!sk.selShapes.has(s.id)) {
            sk.clearSel();
            sk.selectShapes([s.id]);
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
    // selected: a drag moves the selection
    if (st.selShapes.has(s.id)) {
      move();
      return;
    }
    // else a drag moves the view; held still, it is taken hold of; a click selects it
    const at = toWorld(ev.clientX, ev.clientY);
    setHeld({ x: at.x - m.x, y: at.y - m.y, start: performance.now() });
    invalidate();
    let panned = false;
    const hold = window.setTimeout(() => {
      stop();
      const s2 = store.getState();
      s2.clearSel();
      s2.selectShapes([s.id]);
      setHeld((h) => (h ? { ...h, done: true } : h));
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
      s2.selectShapes([s.id]);
      s2.suppressDoubleClick(DOUBLE_CLICK_MS);
      // (a click on the word at brackets writes it anew: components/BracketWord2D)
      if (writes) window.setTimeout(() => store.getState().setBracketTyping({ shape: s.id }), 0);
    };
    const stop = () => {
      window.removeEventListener("pointermove", onMoveDrag);
      window.removeEventListener("pointerup", onUp, true);
    };
    window.addEventListener("pointermove", onMoveDrag);
    window.addEventListener("pointerup", onUp, true);
  };

  return (
    <group ref={there} position={[0, 0, z]} userData={atLevel(s.level)}>
      <group position={way ? [way.at.x, way.at.y, 0] : [0, 0, 0]} scale={way ? [way.size, way.size, 1] : [1, 1, 1]}>
        {glowing && <LightAlong along={() => outlinesOf(look, pointPx)} made={`${JSON.stringify(look)}@${pointPx}`} width={lineWidthOf(look, pointPx)} chosen={selected} to={selected ? CHOSEN : hovered ? LIT : 0} strength={way?.strength} gone={() => setGlowing(false)} />}
        {/* (made anew as it is there whole: its line opaque from then on - and as its colours go over: a fill that comes is painted before the line, as one made with it is) */}
        <ShapeLook key={way || paints ? "on its way" : "there"} s={look} pointPx={pointPx} ink={ink} opacity={way?.strength} eases={!!(way || paints)} paints={paints} />
        {s.kind === "brackets" && <BracketsWord s={word === look.word ? look : { ...look, word }} wrong={wrong} read={s} strength={way?.strength} />}
      </group>
      {going && <BoxEase key={`${s.x0},${s.y0},${s.x1},${s.y1}`} from={shownBox} to={s} onStep={setShownBox} />}
      {easing && <RoundEase from={shownRound} to={toRound} onStep={setShownRound} />}
      <mesh args={[SQUARE, UNSEEN]} position={[0, 0, SHAPES_STEP / 2]} raycast={gone ? NO_RAYCAST : raycast} userData={{ takes }} onPointerMove={onMove} onPointerOut={out} onPointerDown={onDown} />
      {held && (
        <group position={[m.x, m.y, 0]}>
          <HeldGlow held={held} b={{ x0: b.x0 - m.x, x1: b.x1 - m.x, y0: b.y0 - m.y, y1: b.y1 - m.y }} at={held} z={SHAPES_STEP / 3} gone={() => setHeld(null)} />
        </group>
      )}
    </group>
  );
});

const NO_NOTES: readonly string[] = [];

/** What is written at the upper right of brackets, and - where it says a charge that is not the one inside - the mark that says so, after it. */
function BracketsWord({ s, wrong, read, strength }: { s: Shape; wrong?: string; /** The brackets as they are kept: what of their file they are drawn near to (utils/nearlyRead). */ read: Shape; /** How strong, while what they came or went with is on its way. */ strength?: number }) {
  const { opts } = useDrawnLayout();
  const fonts = useTypefaces(opts.fontFamily ?? "Arial");
  // (while it is written anew, the field stands where it did: components/BracketWord2D)
  const writing = useEditor((st) => !!st.bracketTyping && "shape" in st.bracketTyping && st.bracketTyping.shape === s.id);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- fonts: set again as the typeface's letters come in
  const words = useMemo(() => (writing ? [] : [shapeWord(s, opts)].flatMap((t) => t ?? [])), [s, opts, fonts, writing]);
  const box = words.length ? shapeWordBox(words[0], opts) : null;
  const store = useEditorStore();
  const near = useMemo(() => nearlyOfThing(read.nearly, () => shapeNow(read)), [read]);
  const notes = useMemo(() => (wrong || near.length ? [...(wrong ? [wrong] : []), ...near] : NO_NOTES), [wrong, near]);
  const id = read.id;
  const onMenu = useCallback((e: MouseEvent) => store.getState().askPdfMenu({ id, clientX: e.clientX, clientY: e.clientY, kind: "shape" }), [store, id]);
  // (as strong as what they came or went with, from the first; a word that never did is asked nothing at a frame - as Captions2D's)
  const [fadeIn] = useState(strength == null);
  const strong = useRef(1);
  strong.current = strength ?? 1;
  const [eased, setEased] = useState(false);
  if (strength != null && !eased) setEased(true);
  return (
    <>
      <WholeTexts2D texts={words} fadeIn={fadeIn} opacity={eased ? strong : undefined} />
      <NoticeAt at={[box?.x1 ?? s.x1, box ? Math.max(box.y1, s.y1) : s.y1, 0]} notes={notes} onMenu={near.length ? onMenu : undefined} />
    </>
  );
}

/** Brackets going from one box to another, as the drawing in them goes (components/DrawnLayout `GLIDE_MS`): there only as long as they go. */
function BoxEase({ from, to, onStep }: { from: Box; to: Box; onStep: (b: Box) => void }) {
  const invalidate = useThree((st) => st.invalidate);
  const [start] = useState(() => ({ from, at: performance.now() }));
  useEffect(() => invalidate(), [invalidate]);
  usePartFrame(() => {
    const e = easeOut(Math.min(1, (performance.now() - start.at) / GLIDE_MS));
    const at = (k: keyof Box) => start.from[k] + (to[k] - start.from[k]) * e;
    onStep(e >= 1 ? to : { x0: at("x0"), y0: at("y0"), x1: at("x1"), y1: at("y1") });
    invalidate();
  });
  return null;
}

/** A rectangle's corners going round or square, eased from `from` to `to` (TAU.quick): there only as long as they go - `onStep` told each frame's radius, the last `to`. */
function RoundEase({ from, to, onStep }: { from: number; to: number; onStep: (r: number) => void }) {
  const invalidate = useThree((st) => st.invalidate);
  const now = useRef(from);
  useEffect(() => invalidate(), [to, invalidate]);
  usePartFrame((_, dt) => {
    now.current = Math.abs(now.current - to) < 0.01 ? to : follow(now.current, to, frameStep(dt), TAU.quick);
    onStep(now.current);
    invalidate();
  });
  return null;
}

/**
 * The light along a line `width` wide - a shape's, a repeat unit's brackets'
 * (UnitBrackets2D) - under it: coming as it is lit (`to`) and going as it is
 * not - `gone` told once gone; made again as what it is made from (`made`) changes.
 * One `chosen` is lit over all that covers it. `strength`: how strong what it lights is drawn, where that is on its way: the light no stronger.
 */
export function LightAlong({ along, made, width, chosen, to, strength = 1, gone }: { strength?: number; along: () => readonly { points: Pt[]; closed: boolean }[]; made: string; width: number; chosen: boolean; to: number; gone: () => void }) {
  const invalidate = useThree((st) => st.invalidate);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: COLORS.highlight, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, ...UNDER_INK }), []);
  useEffect(() => () => material.dispose(), [material]);
  const band = useMemo(
    () => shapeGeometry(lines(along(), width + 2 * pageLength(LIT_PX), lineLight)),
    // (made again when the line changes, not when it is drawn again)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [made, width],
  );
  useEffect(() => () => band.dispose(), [band]);
  const lit = useRef(restingAt(0));
  useLayoutEffect(() => void (material.opacity = lit.current.at * strength), [material, strength]);
  usePartFrame((_, dt) => {
    const moving = levelStep(lit.current, to, dt);
    material.opacity = lit.current.at * strength;
    if (moving) invalidate();
    else if (to === 0) gone();
  });
  return <mesh geometry={band} material={material} position={[0, 0, -SHAPES_STEP / 4]} frustumCulled={false} userData={chosen ? OVER_ALL : AS_ITS_OWN} raycast={NO_RAYCAST} />;
}

/** The pointer each handle shows: a corner's, as it points on the screen; a side's - and the one that rounds the corners - across or up and down; an end's, the move. */
function cursorOf(h: ShapeHandle | "round"): CursorName {
  if (h === "x0" || h === "x1" || h === "round") return "sideways";
  if (h === "y0" || h === "y1") return "updown";
  if (h === "x0y0" || h === "x1y1") return "corner-up";
  if (h === "x1y0" || h === "x0y1") return "corner-down";
  return "move";
}

/** A handle of a selected shape, among all of theirs: the shape, how far over the others it is, which handle and where - the one that rounds a rectangle's corners standing where its curve begins, on the screen. */
type HandleOf = { s: Shape; /** The box it is drawn in, on its way to its own. */ on?: Box; z: number; handle: ShapeHandle | "round"; at: Pt };

/** A selected shape as its handles are laid by it. */
type Chosen = { s: Shape; z: number; on?: Box };
/** What the name of the handle that rounds a rectangle's corners ends with, after its shape's (utils/gripSets). */
const ROUNDS = "r";

/**
 * A set of the selected shapes' handles, drawn all together, the same size on the
 * screen at any zoom: a box's at its corners and sides, a line's at its
 * ends, and - a rectangle selected alone - the one that rounds its corners,
 * in the highlight's colour. Dragged, each takes what it is at along, as
 * one step. The set comes and goes as the light of its shapes does
 * (`LightAlong`); going, it takes no press, and once gone says so (`gone`).
 */
function Handles({ set, chosen, last, levels, gone, toWorld, pointPx }: { set: GripSet; chosen: Chosen[]; last: ReadonlyMap<string, Chosen>; levels: Map<number, Level>; gone: (key: number) => void; toWorld: (cx: number, cy: number) => Pt; pointPx: number }) {
  const host = useHost();
  const store = useEditorStore();
  // (this document's corners, as its canvas draws them: shapeRounds)
  const rounds = roundsOf(store);
  const gl = useThree((st) => st.gl);
  const camera = useThree((st) => st.camera);
  const invalidate = useThree((st) => st.invalidate);
  // (the view's zoom as the drawing takes it up: laid again as it changes - drawnLayoutContext `useDrawnZoom`)
  const px = 1 / useDrawnZoom();
  const all = useMemo<HandleOf[]>(
    () =>
      set.names.flatMap((name): HandleOf[] => {
        const c = last.get(name.replace(ROUNDS, ""));
        if (!c) return [];
        // (placed as the zoom is taken up: `lay`)
        if (name.endsWith(ROUNDS)) return [{ ...c, handle: "round", at: { x: 0, y: 0 } }];
        const { s, z, on } = c;
        return handlesOf(on ? { ...s, ...boxAlone(on) } : s).map(({ handle, at }) => ({ s, z, handle, at }));
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chosen: what `last` was last told by
    [set, chosen, last],
  );
  const inks = useMemo(() => ({ fill: handleInk("#ffffff"), line: handleInk(COLORS.highlight) }), []);
  useEffect(() => () => (inks.fill.dispose(), inks.line.dispose()), [inks]);
  useEffect(() => invalidate(), [set, invalidate]);
  usePartFrame((_, dt) => {
    const level = levels.get(set.key) ?? (set.from != null ? { ...(levels.get(set.from) ?? restingAt(1)) } : restingAt(0));
    levels.set(set.key, level);
    const moving = levelStep(level, set.on ? 1 : 0, dt);
    inks.fill.opacity = inks.line.opacity = level.at;
    if (moving) invalidate();
    else if (!set.on) gone(set.key);
  });
  // each handle an instance - what a press takes, never drawn; its white; its ring - room kept for more as more are selected
  const room = 2 ** Math.ceil(Math.log2(Math.max(8, all.length)));
  const hit = useRef<THREE.InstancedMesh>(null);
  const fill = useRef<THREE.InstancedMesh>(null);
  const ring = useRef<THREE.InstancedMesh>(null);
  const lay = useCallback(
    (px: number) => {
      const meshes = [hit.current, fill.current, ring.current];
      const m = new THREE.Matrix4();
      // (each as large on the page at every zoom, and placed there; a press taking it from as far on the screen at any zoom)
      const drawn = pageLength(HANDLE_PX);
      const reach = reachAt(HANDLE_PX, 1 / px, drawn);
      all.forEach((h, i) => {
        const at = h.handle === "round" ? (h.at = roundHandleAt(h.on ? { ...h.s, ...boxAlone(h.on) } : h.s, pointPx, pageLength(1), rounds)) : h.at;
        m.makeScale(reach, reach, 1).setPosition(at.x, at.y, h.z + 0.003);
        hit.current?.setMatrixAt(i, m);
        m.makeScale(drawn, drawn, 1).setPosition(at.x, at.y, h.z + 0.003);
        for (const mesh of [fill.current, ring.current]) mesh?.setMatrixAt(i, m);
        fill.current?.setColorAt(i, h.handle === "round" ? ROUND : WHITE);
      });
      for (const mesh of meshes) {
        if (!mesh) continue;
        mesh.count = all.length;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere();
      }
      invalidate();
    },
    [all, invalidate, pointPx, rounds],
  );
  // (laid before they are first drawn, and again as the zoom is taken up - and as a rectangle's corners go, its handle with them)
  useLayoutEffect(() => lay(px), [lay, room, px]);
  useEffect(() => {
    if (!all.some((h) => h.handle === "round")) return;
    const told = () => lay(px);
    rounds.moved.add(told);
    return () => void rounds.moved.delete(told);
  }, [all, lay, px, rounds]);
  const start = ({ s, handle }: HandleOf, ev: PointerEvent) => {
    const px = pixelNow(camera);
    const from = { x: ev.clientX, y: ev.clientY };
    const gesture = `reshape-${performance.now()}`;
    const st = store.getState();
    st.beginPanHold(ev.pointerId);
    if (handle === "round") {
      roundCorners(s, ev, gesture);
      return;
    }
    const h = handle;
    const was = s;
    // (a box's corner or side: as wide or as tall as something near, where it comes near - its proportions, with Shift; docs/PRESENTING.md, *Guides*)
    const sides = isBox(was.kind) ? { x: h.includes("x0") ? ("x0" as const) : h.includes("x1") ? ("x1" as const) : undefined, y: h.includes("y0") ? ("y0" as const) : h.includes("y1") ? ("y1" as const) : undefined } : null;
    const guide = sides ? guideSides(store, toWorld, from) : null;
    const scale = sides?.x && sides.y ? guideScale(store, toWorld, from, was) : null;
    const onMove = (m: PointerEvent) => {
      const q = toWorld(m.clientX, m.clientY);
      let next = reshaped(was, h, q, LEAST_PX * px, m.shiftKey);
      if (sides && scale && m.shiftKey) {
        // (its proportions kept: from the corner across, as large as a width or a height near it)
        const fx = sides.x === "x0" ? was.x1 : was.x0;
        const fy = sides.y === "y0" ? was.y1 : was.y0;
        const keep = (f: number) => {
          const w = (was.x1 - was.x0) * f;
          const ht = (was.y1 - was.y0) * f;
          return { x0: sides.x === "x0" ? fx - w : fx, x1: sides.x === "x0" ? fx : fx + w, y0: sides.y === "y0" ? fy - ht : fy, y1: sides.y === "y0" ? fy : fy + ht };
        };
        const f = scale.step((next.x1 - next.x0) / (was.x1 - was.x0), m, keep);
        next = { ...next, ...keep(Math.max(f, (LEAST_PX * px) / Math.min(was.x1 - was.x0, was.y1 - was.y0))) };
      } else if (sides && guide) next = { ...next, ...guide.step(next, sides, m) };
      store.getState().updateShape(s.id, { x0: next.x0, y0: next.y0, x1: next.x1, y1: next.y1 }, gesture);
    };
    // Escape - or undo, which sends it - lets it go, as large as it was
    const onKey = (k: KeyboardEvent) => {
      if (k.key !== "Escape") return;
      k.preventDefault();
      k.stopPropagation();
      window.removeEventListener("pointermove", onMove);
      host.removeEventListener("keydown", onKey, true);
      guide?.end();
      scale?.end();
      store.getState().dropShapeChange(s.id, gesture);
    };
    const onUp = (u: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      host.removeEventListener("keydown", onKey, true);
      guide?.end();
      scale?.end();
      const st2 = store.getState();
      st2.endPanHold(u.pointerId);
      st2.suppressDoubleClick(DOUBLE_CLICK_MS);
      setCursor(gl.domElement, null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
    host.addEventListener("keydown", onKey, true);
  };
  /** Its corners rounded as the handle goes along its top - as far in as the pointer, square at its corner, round ends at half its shorter side - one step; Escape lets them go as they were. */
  const roundCorners = (s: Shape, ev: PointerEvent, gesture: string) => {
    rounds.byHand.add(s.id);
    const most = roundestOf(s.x1 - s.x0, s.y1 - s.y0);
    // (from where the pointer is on the handle, not the handle's middle: no jump as it is pressed - the handle staying under the pointer)
    const off = toWorld(ev.clientX, ev.clientY).x - roundHandleAt(s, pointPx, pageLength(1), rounds).x;
    const inset = roundInOf(s, pageLength(1));
    const onMove = (m: PointerEvent) => {
      const r = Math.min(Math.max(toWorld(m.clientX, m.clientY).x - off - inset - s.x0, 0), most);
      store.getState().updateShape(s.id, { radius: r / pointPx }, gesture);
    };
    const end = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      host.removeEventListener("keydown", onKey, true);
      rounds.byHand.delete(s.id);
    };
    const onKey = (k: KeyboardEvent) => {
      if (k.key !== "Escape") return;
      k.preventDefault();
      k.stopPropagation();
      end();
      store.getState().dropShapeChange(s.id, gesture);
    };
    const onUp = (u: PointerEvent) => {
      end();
      const st2 = store.getState();
      st2.endPanHold(u.pointerId);
      st2.suppressDoubleClick(DOUBLE_CLICK_MS);
      setCursor(gl.domElement, null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
    host.addEventListener("keydown", onKey, true);
  };
  const cursorAt = (i: number | undefined) => (i != null && all[i] ? cursorOf(all[i].handle) : null);
  return (
    <group>
      {set.on && <instancedMesh
        key={room}
        ref={hit}
        args={[HANDLE_HIT_DISC, UNSEEN, room]}
        frustumCulled={false}
        onPointerOver={(e) => setCursor(gl.domElement, cursorAt(e.instanceId))}
        onPointerMove={(e) => setCursor(gl.domElement, cursorAt(e.instanceId))}
        onPointerOut={() => setCursor(gl.domElement, null)}
        onPointerDown={(e) => {
          if (e.nativeEvent.button !== 0 || e.instanceId == null || !all[e.instanceId]) return;
          e.stopPropagation();
          start(all[e.instanceId], e.nativeEvent);
        }}
      />}
      <instancedMesh key={`fill-${room}`} ref={fill} args={[HANDLE_DISC, inks.fill, room]} renderOrder={46} frustumCulled={false} raycast={NO_RAYCAST} />
      <instancedMesh key={`ring-${room}`} ref={ring} args={[HANDLE_RING, inks.line, room]} renderOrder={47} frustumCulled={false} raycast={NO_RAYCAST} />
    </group>
  );
}
