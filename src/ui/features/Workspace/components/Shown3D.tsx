import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Role3D, Style3D } from "../../../../lib/chem/style3d";
import { setCursor } from "../../../theme/cursors";
import { frameStep } from "../../../theme/motion";
import { FOV, FRAMING_TAU, framedAt } from "../../StyleEditor/framing";
import { idleClockWhileSeen } from "../../StyleEditor/idleClock";
import { markTurning } from "../../StyleEditor/sampleTurn";
import type { Molecule3D, Turn3D } from "../store/types";
import { coastFrom, type Coast } from "../utils/coast";
import { magnifiedOf, solidOf } from "../utils/molecule3d";
import { boxFitted, EYE_HEIGHT, FRAME_ORDER } from "../utils/page";
import { previewGl } from "../utils/pictureRenderer";
import { viewOf } from "../utils/sharedRenderer";
import KeyLight3D from "./KeyLight3D";
import Molecule3DView from "./Molecule3DView";
import { useCoasting } from "./useCoasting";

/** The renderer of the canvas it is shown on. */
const ownGl = (of: { canvas: unknown }) => previewGl(of.canvas as HTMLCanvasElement);

/** The screen's upright, as a turn's axis. */
const UPRIGHT = new THREE.Vector3(0, 1, 0);
/** How fast one that is `idle` turns by itself, about the screen's upright, in radians a second: a turn in about half a minute, calm. */
const IDLE = 0.2;
/** How gently it takes up its own turn again once let go - by hand, or its coast ended - in seconds (eased, never a jump). */
const IDLE_TAU = 0.8;
/** How far, in pixels, a press goes before it turns the molecule: short of it, it is a click, which picks it (`onTap`). */
const TURN_PX = 4;
/** The room an orthographic view keeps all round the molecule, in pixels: for the smoothed edge, and a style's line round its balls. */
const ROOM_PX = 4;

/**
 * The camera it is seen by: `perspective`, as Settings' preview sees its
 * sample; or `orthographic`, as the page sees its molecules, fitted by the
 * page's own fit (utils/page `boxFitted`) - `mostZoom`, the most screen
 * pixels to a world unit it comes to; none, as many as fit.
 */
export type Shown3DView = { kind: "perspective" } | { kind: "orthographic"; mostZoom?: number };
const PERSPECTIVE: Shown3DView = { kind: "perspective" };

/**
 * One molecule in 3D shown outside the page, on a canvas of its own: drawn
 * live in a style, as a molecule on the canvas is, and turned by a drag, at
 * the speed and with the coasting the style sets. It is given all it shows
 * - the molecule, its look, its size - and stands in the middle, wherever on
 * a page the molecule has its place; however many are shown, one renderer
 * draws them all (utils/pictureRenderer). A press that goes nowhere is a
 * click (`onTap`): a turn begins only once a press has really moved.
 * `turnOn` "molecule": only a press on the molecule's atoms or bonds turns
 * it - marked so (StyleEditor/sampleTurn) - and any other press is left to
 * what holds it, as a style's card moved by a drag; the pointer is the
 * turning one only over the molecule.
 */
export default function Shown3D({
  m,
  style,
  look,
  turn,
  size,
  view = PERSPECTIVE,
  onDouble,
  onTap,
  turnOn = "anywhere",
  idle = false,
}: {
  m: Molecule3D;
  style: Style3D;
  look: Role3D;
  /** How it is turned at first; none, as its atoms lie. */
  turn?: Turn3D;
  /** How large its canvas is, in CSS pixels; none, as large as what it is in. */
  size?: { width: number; height: number };
  /** The camera it is seen by: which kind, as it was when first shown. */
  view?: Shown3DView;
  onDouble?: () => void;
  onTap?: () => void;
  turnOn?: "anywhere" | "molecule";
  /** It turns by itself, slowly, all the time it is seen - but while turned by hand, taking it up again eased after (a style's card). */
  idle?: boolean;
}) {
  const shown = useMemo(() => inTheMiddle(m), [m]);
  const flat = view.kind === "orthographic";
  // (far enough back for a molecule twice the size of its space-filling self)
  const far = useMemo(() => reachOf(shown, style, "secondary") * 16, [shown, style]);
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 2]}
      // (the page's camera, or the preview's)
      orthographic={flat}
      camera={flat ? { position: [0, 0, EYE_HEIGHT], near: 0.1, far: 2 * EYE_HEIGHT } : { position: [0, 0, far / 2], fov: FOV, near: 0.1, far }}
      style={size}
      onDoubleClick={onDouble}
      // (its size as laid out, not as a card gliding into place scales it for a moment: else it kept the moment's)
      resize={{ offsetSize: true }}
      // (drawn with the pictures' renderer, one for all of them, and seen on its own canvas: utils/pictureRenderer)
      gl={ownGl}
      onCreated={({ gl, invalidate }) => void viewOf(gl)?.onRenewed(() => invalidate())}
    >
      <ambientLight intensity={style.ambientLight} />
      <KeyLight3D intensity={style.keyLight} shadows={style.shadows} />
      {view.kind === "orthographic" ? <Fitted m={shown} style={style} look={look} most={view.mostZoom ?? Infinity} /> : <Framing m={shown} style={style} look={look} />}
      <Turnable m={shown} style={style} look={look} first={turn} onTap={onTap} turnOn={turnOn} idle={idle} />
    </Canvas>
  );
}

/** `m` in the middle of its canvas, whatever its place on a page and over it: itself, where it is there. */
function inTheMiddle(m: Molecule3D): Molecule3D {
  return m.at.x === 0 && m.at.y === 0 && m.at.z == null ? m : { ...m, at: { x: 0, y: 0 } };
}

/** How far `m` reaches from its middle in a look, however it is turned, as large as it is shown. */
const reachOf = (m: Molecule3D, style: Style3D, look: Role3D) => solidOf(m, style).reach[look] * magnifiedOf(m);

/** `now` a frame of `dt` seconds nearer `to`, as gently as the camera goes; there, once within `near` of it. */
function nearer(now: number, to: number, dt: number, near: number): number {
  const next = to + (now - to) * Math.exp(-frameStep(dt) / FRAMING_TAU);
  return Math.abs(next - to) < near ? to : next;
}

/**
 * The camera, as far off as the molecule needs in its look to fit however it
 * is turned - going there, not jumping, when the look changes.
 */
function Framing({ m, style, look }: { m: Molecule3D; style: Style3D; look: Role3D }) {
  const { camera, invalidate } = useThree();
  const reach = reachOf(m, style, look);
  const placed = useRef(false);
  useEffect(() => invalidate(), [look, reach, invalidate]);
  useFrame((_, dt) => {
    // (it stands as high as it reaches; seen from that far again, and as much once more to fit: StyleEditor/framing)
    const to = framedAt(reach);
    const z = camera.position.z;
    const next = placed.current ? nearer(z, to, dt, 1e-3) : to;
    placed.current = true;
    camera.position.set(0, 0, next);
    camera.lookAt(0, 0, reach);
    if (camera.position.z !== to) invalidate();
  });
  return null;
}

/**
 * The page's camera, straight above the molecule, its zoom the one it fits
 * the canvas at however it is turned - gone to, not jumped to, when the look
 * changes; at once, as the canvas is made another size.
 */
function Fitted({ m, style, look, most }: { m: Molecule3D; style: Style3D; look: Role3D; most: number }) {
  const invalidate = useThree((s) => s.invalidate);
  const reach = reachOf(m, style, look);
  // (the canvas it was last fitted to)
  const fitted = useRef<{ width: number; height: number } | null>(null);
  useEffect(() => invalidate(), [reach, most, invalidate]);
  // (before the molecule is placed: it is drawn at the zoom of its own frame)
  useFrame(({ camera, size }, dt) => {
    const cam = camera as THREE.OrthographicCamera;
    const room = { across: Math.max(size.width - 2 * ROOM_PX, 1), down: Math.max(size.height - 2 * ROOM_PX, 1) };
    const to = boxFitted({ x0: -reach, y0: -reach, x1: reach, y1: reach }, room, most).zoom;
    const same = fitted.current?.width === size.width && fitted.current.height === size.height;
    fitted.current = { width: size.width, height: size.height };
    const zoom = same ? nearer(cam.zoom, to, dt, to * 1e-3) : to;
    if (zoom !== cam.zoom) {
      cam.zoom = zoom;
      cam.updateProjectionMatrix();
    }
    if (zoom !== to) invalidate();
  }, FRAME_ORDER.camera);
  return null;
}

/** The molecule, turned by a drag as a molecule on the canvas is - at the speed, and with the coasting, the style sets. */
function Turnable({ m, style, look, first, onTap, turnOn, idle }: { m: Molecule3D; style: Style3D; look: Role3D; first: Turn3D | undefined; onTap?: () => void; turnOn: "anywhere" | "molecule"; idle: boolean }) {
  // (how it is turned: read by the view as each frame is drawn - a turn, by hand or its own, draws the frame alone)
  const turn = useRef(new THREE.Quaternion(...(first ?? AS_IT_LIES)));
  const { gl, invalidate, camera, scene, raycaster } = useThree();
  // (let go while turning, its coast: the one molecule's, under its one key)
  const spin = useRef(new Map<0, Coast>());
  const styleRef = useRef(style);
  styleRef.current = style;
  const tapRef = useRef(onTap);
  tapRef.current = onTap;
  // (turned by hand now, and how much of its own turn it has taken up again: 0 while held or coasting, eased to 1 after)
  const held = useRef(false);
  const own = useRef(1);
  // (seen: on the screen, and the window in front - drawn not a frame more while it is not)
  const seen = useRef(true);

  const turnBy = useCallback(
    (axis: THREE.Vector3, angle: number) => {
      turn.current.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, angle)).normalize();
      invalidate();
    },
    [invalidate],
  );

  useEffect(() => {
    const dom = gl.domElement;
    // (`moved`: gone far enough from where it was pressed to be a turn, not a click)
    let drag: { x: number; y: number; t: number; recent: { t: number; angle: number; dt: number }[]; axis: THREE.Vector3; from: { x: number; y: number }; moved: boolean } | null = null;
    // (whether the pointer at `e` is on the molecule: its atoms or bonds, as the canvas would hit them)
    const onMolecule = (e: PointerEvent) => {
      const r = dom.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      return raycaster.intersectObjects(scene.children, true).length > 0;
    };
    const anywhere = turnOn === "anywhere";
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      // (on a card: a press off the molecule is the card's - moved by a drag, picked by a click)
      if (!anywhere && !onMolecule(e)) return;
      markTurning(e);
      held.current = true;
      own.current = 0;
      dom.setPointerCapture(e.pointerId);
      spin.current.clear();
      drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, recent: [], axis: new THREE.Vector3(0, 1, 0), from: { x: e.clientX, y: e.clientY }, moved: false };
    };
    const onMove = (e: PointerEvent) => {
      // (the turning pointer only where a press would turn it)
      if (!drag && !anywhere) setCursor(dom, onMolecule(e) ? "turn" : null);
      if (!drag) return;
      if (!drag.moved) {
        if (Math.hypot(e.clientX - drag.from.x, e.clientY - drag.from.y) < TURN_PX) return;
        drag.moved = true;
        setCursor(dom, "turning");
      }
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      const len = Math.hypot(dx, dy);
      if (!len) return;
      const angle = (styleRef.current.turnPerHalfWidth * len) / Math.max(dom.clientWidth / 2, 1);
      // (a drag to the right turns the near side right; down turns it down)
      const axis = new THREE.Vector3(dy, dx, 0).normalize();
      turnBy(axis, angle);
      drag.recent = [...drag.recent, { t: e.timeStamp, angle, dt: e.timeStamp - drag.t }].filter((r) => e.timeStamp - r.t <= 64);
      drag = { ...drag, x: e.clientX, y: e.clientY, t: e.timeStamp, axis };
      invalidate();
    };
    const onUp = (e: PointerEvent) => {
      if (!drag) return;
      held.current = false;
      if (!drag.moved) {
        // (a click: what it is in is picked)
        drag = null;
        if (e.type === "pointerup") tapRef.current?.();
        return;
      }
      const took = drag.recent.reduce((a, r) => a + r.dt, 0);
      const speed = drag.recent.reduce((a, r) => a + r.angle, 0) / (Math.max(took, 16) / 1000);
      const coast = coastFrom(drag.axis, speed, drag.t, e.timeStamp, performance.now());
      if (coast) spin.current.set(0, coast);
      drag = null;
      setCursor(dom, anywhere || onMolecule(e) ? "turn" : null);
      invalidate();
    };
    if (anywhere) setCursor(dom, "turn");
    dom.addEventListener("pointerdown", onDown);
    dom.addEventListener("pointermove", onMove);
    dom.addEventListener("pointerup", onUp);
    dom.addEventListener("pointercancel", onUp);
    return () => {
      dom.removeEventListener("pointerdown", onDown);
      dom.removeEventListener("pointermove", onMove);
      dom.removeEventListener("pointerup", onUp);
      dom.removeEventListener("pointercancel", onUp);
    };
  }, [gl, invalidate, camera, scene, raycaster, turnOn, turnBy]);

  // seen or not: on the screen (an IntersectionObserver) and in a window in front; seen again, drawn again. Its own
  // turn - slow and calm, about the screen's upright: none while it is turned by hand or coasting, taken up again eased
  // after - is stepped by its own clock (idleClock) while it is seen, on every other frame, not each: a step drawn asks
  // for a frame, and the screen's every frame would be drawn again. With no slot seen, no clock at all
  useEffect(() => {
    if (!idle) return;
    const dom = gl.domElement;
    let onScreen = true;
    const clock = idleClockWhileSeen((d) => {
      if (held.current || spin.current.size) {
        own.current = 0;
        return;
      }
      own.current = 1 - (1 - own.current) * Math.exp(-d / IDLE_TAU);
      turnBy(UPRIGHT, IDLE * own.current * d);
    });
    const now = () => {
      const was = seen.current;
      seen.current = onScreen && document.visibilityState === "visible";
      clock.seen(seen.current);
      if (seen.current && !was) invalidate();
    };
    now();
    const watch = new IntersectionObserver((es) => {
      onScreen = es.some((x) => x.isIntersecting);
      now();
    });
    watch.observe(dom);
    document.addEventListener("visibilitychange", now);
    return () => {
      watch.disconnect();
      document.removeEventListener("visibilitychange", now);
      clock.stop();
    };
  }, [idle, gl, invalidate, turnBy]);

  // let go while turning, it turns on, slowing as the style says - drawn in the frame that turns it (./useCoasting)
  useCoasting(
    () => spin.current,
    (_, axis, angle) => turnBy(axis, angle),
    () => styleRef.current.turnDamping,
  );

  return (
    <Molecule3DView
      m={m}
      style={style}
      look={look}
      frame={0}
      turn={first}
      turning={turn}
      lit={0}
      selected={false}
      chosen={NONE}
      chosenBonds={NONE}
      holding={null}
      following={false}
      framesOpen={false}
      onFrame={() => {}}
      hoveredMeasure={null}
      // (with no R and S on it)
      stereoShown={null}
      stereoFont={NO_STEREO_FONT}
    />
  );
}

const NO_STEREO_FONT = { size: 0, units: "px" as const, family: "", parentheses: false, gap: 0 };
const NONE: number[] = [];
const AS_IT_LIES: Turn3D = [0, 0, 0, 1];
