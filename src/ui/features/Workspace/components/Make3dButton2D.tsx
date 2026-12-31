import { lookedAt } from "../store/lookedAt";
import * as THREE from "three";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useEditor, useEditorStore } from "../store";
import { COLORS, colourMix } from "../../../theme/colors";
import { TAU, follow, frameStep } from "../../../theme/motion";
import { DOUBLE_CLICK_MS } from "../constants";
import { eyeOf, pageAt } from "../utils/page";
import { pageLength, reachAt } from "../utils/pageScale";
import { PORT_PAGE_PX } from "../workflow/look";
import { selectionMoving } from "../utils/dragSelection";
import { movedByKeys } from "./buttonHeld";
import { usePageBeneath } from "../pageGl/PageHits";
import PageShapes from "../pageGl/PageShapes";
import PageIcons from "../pageGl/PageIcons";
import type { Shadow, Shape } from "../pageGl/shapes";
import type { PageIcon } from "../pageGl/icons";
import type { Frame } from "../workflow/entries";
import { useStyle3D } from "../style3d";
import { apartFrom, clearOfPort, keptBeside, seenBox } from "./keepInView";
import { HANDLE_PX } from "./selectionExtent";
import { MARK_TAU } from "./MagnifiedMarks2D";
import { GROWN_FROM, MAKE3D_BUTTON_PX, clearOfMarks, make3dButtonAt, make3dButtonHigh, make3dGrown, onMake3dButton, setMake3dButtonHit, type Grown } from "./make3dButton";
import { structuresMade } from "../chem/blocks3d";
import { pageMotion } from "../pageGl/runningTick";
import { besidePlace, type Beside } from "./besideDrawing";

/**
 * Its shadow, in two layers, in page pixels: one close and soft under its
 * rim - what gives the white disc its edge on a white page - and one wider
 * and softer below it, which under the pointer grows and darkens a little
 * and pressed draws in to half. The close one stays as it is.
 */
const CONTACT_SHADOW: Shadow = { offsetYPx: 0.5, blurPx: 1.6, alpha: 0.2 };
const AMBIENT_SHADOW: Record<"rest" | "pointed" | "pressed", Shadow> = {
  rest: { offsetYPx: 3, blurPx: 6, alpha: 0.18 },
  pointed: { offsetYPx: 3.6, blurPx: 7.2, alpha: 0.22 },
  pressed: { offsetYPx: 1.5, blurPx: 3, alpha: 0.18 },
};
/** How large the menu's "3D" is drawn on it: its 20-unit square 0.82 page pixels a unit, its ink some half the button's width. */
const ICON_PX = 20 * 0.82;
/** How much smaller it is pressed: as `meno-press` makes an HTML button (App.css, scale 0.96). */
const PRESSED_SCALE = 0.96;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const shadowMix = (a: Shadow, b: Shadow, t: number): Shadow => ({ blurPx: mix(a.blurPx, b.blurPx, t), offsetYPx: mix(a.offsetYPx, b.offsetYPx, t), alpha: mix(a.alpha, b.alpha, t) });

/**
 * The round 3D button of a selection (docs/EDITOR-2D.md, *What is done to
 * a selection*): while the selection is structures selected whole - every
 * structure it touches, all of its atoms, as its port takes them - that the
 * menu's *3D structure* would make, a round button - white, a hairline round it,
 * a soft shadow under it, the menu's own "3D" on it - eases in where a
 * level line through the selection's turn handle meets an upright line
 * through its port (`make3dButtonAt`), and eases out as the selection goes
 * or comes to hold a part of a structure, or while it is dragged, turned, or a box or lasso is being drawn, or the
 * question of which stereoisomer to make is open (`asking`). With structures
 * on their way into view, or off the page (`beside`), it comes and goes as
 * they do: as strong, and as far from their middle. Its
 * place follows the selection, gliding. A press let go on it makes the
 * selection in 3D as the menu does (`make3d`, handed down from the
 * workspace, with the selection's atoms); the selection stays as it is, the
 * press moves nothing, and nothing of the drawing under it is pointed at or
 * pressed. Drawn by WebGL as the page's chips are (`PageShapes`,
 * `PageIcons`), in page units, so that it grows and shrinks with the page.
 */
export default function Make3dButton2D({ make3d, labels, asking = false, beside = null }: { make3d: (atoms: Iterable<number>) => unknown; labels?: ReadonlyMap<number, Frame>; asking?: boolean; beside?: Beside | null }) {
  const model = useEditor((s) => s.model);
  const selAtoms = useEditor((s) => s.sel.atoms);
  const boxSelect = useEditor((s) => s.boxSelect.active);
  const molecules = useEditor((s) => s.molecules3d);
  const sel3d = useEditor((s) => s.sel3d);
  const turns = useEditor((s) => s.turns3d);
  const frames = useEditor((s) => s.frames3d);
  const pictures = useEditor((s) => s.pictures);
  const selPictures = useEditor((s) => s.selPictures);
  const style = useStyle3D();
  const store = useEditorStore();
  const { camera, gl, invalidate } = useThree();

  // (a drag or a turn of the selection, or a box being drawn: hidden, and its place not worked out again at every frame of it; the
  //  drawing as it stood before is what it was last worked out from)
  const [gesture, setGesture] = useState(false);
  const steady = useRef({ model, labels });
  if (!gesture) steady.current = { model, labels };
  const measuredModel = gesture ? steady.current.model : model;
  const measuredLabels = gesture ? steady.current.labels : labels;
  const picked = useMemo(() => pictures.filter((p) => selPictures.has(p.id)), [pictures, selPictures]);
  const eyeHeight = eyeOf(camera)?.z;
  // (which structures they are is not asked again at each frame of a way, where only the labels go on)
  const made = useMemo(() => structuresMade(measuredModel, selAtoms), [measuredModel, selAtoms]);
  const target = useMemo(
    () => make3dButtonAt(measuredModel, selAtoms, { molecules, sel3d, style, turns, frames, pictures: picked, labels: measuredLabels, eyeHeight }, made),
    [measuredModel, measuredLabels, selAtoms, molecules, sel3d, style, turns, frames, picked, eyeHeight, made],
  );
  const shown = target != null && !gesture && !boxSelect && !asking;
  useEffect(() => invalidate(), [target, shown, invalidate]);
  useEffect(() => () => setMake3dButtonHit(store, null), [store]);

  const seen = useRef<{ level: number; grown: Grown; at: { x: number; y: number } | null; pointed: number; pressed: number }>({ level: 0, grown: { scale: GROWN_FROM, velocity: 0 }, at: null, pointed: 0, pressed: 0 });
  const over = useRef(false);
  const down = useRef(false);
  const press = useRef<THREE.Group>(null);
  const look = useRef<THREE.Group>(null);
  const [, setFrame] = useState(0);
  const r = pageLength(MAKE3D_BUTTON_PX);
  const zoomOf = () => (camera as THREE.OrthographicCamera).zoom || 1;
  const reach = (zoom: number) => reachAt(MAKE3D_BUTTON_PX, zoom, r);
  // (kept inside what is seen of the page: never under the tab bar or the column)
  const placeOf = (zoom: number) => {
    if (!target || lookedAt(store)) return null;
    const z = zoom || 1;
    const view = seenBox(camera as THREE.OrthographicCamera, gl.domElement.clientWidth, gl.domElement.clientHeight, store.getState().cover);
    const nat = { x: target.x, y: make3dButtonHigh(target, r, zoom) };
    const kept = keptBeside(nat, target.box ?? null, view, r + 4 / z, 24 / z);
    // (the handle's place as Selection2D keeps it: the button stands clear of that, not of where the handle would be)
    const hr = pageLength(HANDLE_PX);
    const handle = keptBeside(target.handle, target.box ?? null, view, hr + 4 / z, 24 / z);
    const gap = r + hr + 4 / z;
    const moved = Math.hypot(kept.x - nat.x, kept.y - nat.y) + Math.hypot(handle.x - target.handle.x, handle.y - target.handle.y);
    // (and never down onto the port's ring: where the view's edge leaves no room above it, the button is out of view, not on the port)
    const apart = apartFrom(kept, handle, gap, Math.min(1, moved / gap));
    const port = clearOfPort(apart, nat, target.port, r + pageLength(PORT_PAGE_PX) / 2 + 4 / z);
    // (nor down onto the marks at a structure's top right - a notice's sign, a magnification mark: just clear above them, as at its own place)
    return clearOfMarks(port, nat, target.marks, r, zoom);
  };

  // (where it first comes into view, there at once: it does not fly in from elsewhere)
  if (target && (!seen.current.at || seen.current.level < 0.01)) seen.current.at = placeOf(zoomOf());
  // (its structures on their way into view, or out of it: as strong as they are, and as near their middle - leaving, from as far as it had
  //  come and where it stood; and gone with them)
  const went = useRef<{ level: number; at: { x: number; y: number } | null; k: number } | null>(null);
  const withThem = beside && (beside.left ? !shown : shown) ? beside : null;
  if (withThem) {
    const s = seen.current;
    const from = withThem.left ? (went.current ??= { level: s.level, at: s.at, k: withThem.k }) : null;
    const place = from ? from.at : placeOf(zoomOf());
    s.level = withThem.strength * (from?.level ?? 1);
    s.at = place && besidePlace(place, { mid: withThem.mid, k: withThem.k / (from?.k ?? 1) });
  } else if (went.current) {
    went.current = null;
    if (!shown) seen.current.level = 0;
  }

  // (it takes a press before a frame's tab or edge under it, as the turn handle does)
  usePageBeneath((x, y) => shown && onMake3dButton(store, { x, y }));

  useFrame((_, dt) => {
    const d = frameStep(dt);
    const s = seen.current;
    const g = selectionMoving.active;
    if (g !== gesture) setGesture(g);
    let moving = false;
    const to = shown && !g ? 1 : 0;
    if (!withThem && s.level !== to) {
      const n = follow(s.level, to, d, TAU.base);
      s.level = Math.abs(n - to) < 0.01 ? to : n;
      moving = true;
    }
    const want = withThem ? null : placeOf(zoomOf());
    // (the selection moved by the arrow keys: with it at once - utils/arrowMove)
    if (want && s.at && (s.at.x !== want.x || s.at.y !== want.y) && movedByKeys()) s.at = want;
    else if (want && s.at && (s.at.x !== want.x || s.at.y !== want.y)) {
      const x = follow(s.at.x, want.x, d, MARK_TAU);
      const y = follow(s.at.y, want.y, d, MARK_TAU);
      const near = Math.abs(x - want.x) < 1e-3 && Math.abs(y - want.y) < 1e-3;
      s.at = near ? want : { x, y };
      moving = true;
    }
    const pointedTo = over.current && to ? 1 : 0;
    const pressedTo = down.current && over.current && to ? 1 : 0;
    for (const [key, aim] of [["pointed", pointedTo], ["pressed", pressedTo]] as const) {
      if (s[key] === aim) continue;
      const n = follow(s[key], aim, d, TAU.quick);
      s[key] = Math.abs(n - aim) < 0.01 ? aim : n;
      moving = true;
    }
    setMake3dButtonHit(store, to && s.at ? { x: s.at.x, y: s.at.y, reach: reach(zoomOf()) } : null);
    // (how large it has grown: coming into view, a small swell past its size that settles; going, back down without one - with structures
    //  leaving the page, as large as it was, as the turn handle is, till they are gone)
    if ((s.level > 0 || to) && !withThem?.left) {
      const was = s.grown;
      s.grown = make3dGrown(was, to === 1, d, pageMotion.still());
      if (s.grown !== was) moving = true;
    }
    if (s.level === 0 && !to) s.grown = { scale: GROWN_FROM, velocity: 0 };
    const k = s.grown.scale * mix(1, PRESSED_SCALE, s.pressed);
    for (const part of [press.current, look.current]) {
      if (!part || !s.at) continue;
      part.position.set(s.at.x, s.at.y, 0.006);
      part.scale.setScalar(k);
    }
    press.current?.children[0]?.scale.setScalar(reach(zoomOf()) / r);
    if (moving) {
      setFrame((f) => f + 1);
      invalidate();
    }
  });

  const toWorld = (cx: number, cy: number) => {
    const rect = gl.domElement.getBoundingClientRect();
    const p = pageAt(((cx - rect.left) / rect.width) * 2 - 1, -(((cy - rect.top) / rect.height) * 2 - 1), camera);
    return { x: p.x, y: p.y };
  };

  /** A press of the main button on it: nothing else hears it - no drag, no box, no pan - and let go on it, the selection made in 3D. */
  const pressOn = (e: PointerEvent) => {
    const st = store.getState();
    st.beginPanHold(e.pointerId);
    st.suppressDoubleClick(DOUBLE_CLICK_MS);
    down.current = true;
    invalidate();
    const onUp = (ev: PointerEvent) => {
      window.removeEventListener("pointerup", onUp, true);
      down.current = false;
      const s = store.getState();
      s.endPanHold(ev.pointerId);
      // (and its end is no click on nothing, which would let the selection go)
      s.suppressDoubleClick(DOUBLE_CLICK_MS);
      invalidate();
      const at = seen.current.at;
      if (!at || !s.sel.atoms.size) return;
      const p = toWorld(ev.clientX, ev.clientY);
      if (Math.hypot(p.x - at.x, p.y - at.y) > reach(zoomOf())) return;
      make3d(s.sel.atoms);
    };
    window.addEventListener("pointerup", onUp, true);
  };

  const s = seen.current;
  if (!s.at || (!shown && s.level === 0)) return null;
  // (the face twice over, each with one layer of its shadow - a shape has one - the wider one under: each shadow drawn outside the
  //  disc, never through it, so the two lie one over the other round it as a CSS box-shadow's layers do; no line round it)
  const fill = colourMix(colourMix(COLORS.background, COLORS.ground, s.pointed), COLORS.hairline, s.pressed);
  const disc = { kind: "box", x0: -r, y0: -r, x1: r, y1: r, radiusPx: MAKE3D_BUTTON_PX, fill, opacity: s.level } as const;
  const faces: Shape[] = [
    { ...disc, key: "make3d:ambient", shadow: shadowMix(shadowMix(AMBIENT_SHADOW.rest, AMBIENT_SHADOW.pointed, s.pointed), AMBIENT_SHADOW.pressed, s.pressed), z: 0 },
    { ...disc, key: "make3d:contact", shadow: CONTACT_SHADOW, z: 1 },
  ];
  // (the menu's own "3D", its ink centred on its square, on the button's middle)
  const letters: PageIcon = { key: "make3d", icon: "make3d", x: 0, y: 0, sizePx: ICON_PX, color: COLORS.ink, opacity: s.level };
  const at: [number, number, number] = [s.at.x, s.at.y, 0.006];
  return (
    <>
      {/* (what is seen, apart from what takes the press: the page's shapes and icons take none) */}
      <group ref={look} position={at}>
        <PageShapes items={faces} order={41} />
        <PageIcons items={[letters]} order={42} />
      </group>
      <group
        ref={press}
        position={at}
        onPointerOver={(e) => {
          e.stopPropagation();
          over.current = true;
          invalidate();
        }}
        onPointerMove={(e) => {
          // (nothing of the drawing under it is pointed at: no atom or bond lights up there)
          e.stopPropagation();
        }}
        onPointerOut={() => {
          over.current = false;
          invalidate();
        }}
        onPointerDown={(e) => {
          // (the secondary button: as over the turn handle, nothing of its own)
          if ((e.nativeEvent?.button ?? 0) !== 0) return;
          if (!shown) return;
          e.stopPropagation();
          pressOn(e.nativeEvent);
        }}
      >
        {/* (what a press takes: the button, and never less than the hand's reach on the screen) */}
        <mesh scale={reach(zoomOf()) / r}>
          <circleGeometry args={[r, 32]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </>
  );
}
