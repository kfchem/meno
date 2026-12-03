import * as THREE from "three";
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useEditor, useEditorStore } from "../store";
import { COLORS, colourMix } from "../../../theme/colors";
import { TAU, follow } from "../../../theme/motion";
import { DOUBLE_CLICK_MS } from "../constants";
import { pageAt } from "../utils/page";
import { pageLength, reachAt } from "../utils/pageScale";
import { selectionMoving } from "../utils/dragSelection";
import { usePageBeneath } from "../pageGl/PageHits";
import PageTexts from "../pageGl/PageTexts";
import type { PageText } from "../pageGl/texts";
import { MARK_TAU } from "./MagnifiedMarks2D";
import { MAKE3D_BUTTON_PX, make3dButtonAt } from "./make3dButton";

/** Where the button is and how far round it a press takes it, in page units: told to the selection's own press on nothing, which then starts nothing. */
export type Make3dButtonHit = { x: number; y: number; reach: number } | null;

/** The letters on it, in page pixels: as large against the button as the menu's "3D" is against its icon. */
const LETTERS_PX = 10;

/** The button's ring, as a share of its radius: a page pixel wide, a chip's hairline. */
const RING_INNER = 1 - 1 / MAKE3D_BUTTON_PX;

/**
 * The round 3D button of a selection (docs/EDITOR-2D.md, *What is done to
 * a selection*): while the selection holds a structure that the menu's *3D
 * structure* would make (`make3dButtonAt`), a small round button with the
 * letters "3D" eases in to the right of its top-right corner, and eases out
 * as the selection goes - or while it is dragged, turned, or a box or lasso
 * is being drawn. Its place follows what it stands beside, gliding. A press
 * let go on it makes the selection in 3D as the menu does (`make3d`, handed
 * down from the workspace, with the selection's atoms); the selection stays
 * as it is, and the press moves nothing.
 */
export default function Make3dButton2D({ make3d, hit }: { make3d: (atoms: Iterable<number>) => unknown; hit: MutableRefObject<Make3dButtonHit> }) {
  const model = useEditor((s) => s.model);
  const selAtoms = useEditor((s) => s.sel.atoms);
  const boxSelect = useEditor((s) => s.boxSelect.active);
  const store = useEditorStore();
  const { camera, gl, invalidate } = useThree();

  // (a drag or a turn of the selection, or a box being drawn: hidden, and its place - the structures' box, laid out - not
  //  worked out again at every frame of it; the drawing as it stood before is what it was last worked out from)
  const [gesture, setGesture] = useState(false);
  const steady = useRef(model);
  if (!gesture) steady.current = model;
  const measured = gesture ? steady.current : model;
  const target = useMemo(() => make3dButtonAt(measured, selAtoms), [measured, selAtoms]);
  const shown = target != null && !gesture && !boxSelect;
  useEffect(() => invalidate(), [target, shown, invalidate]);

  const seen = useRef<{ level: number; at: { x: number; y: number } | null; pointed: number; pressed: number }>({ level: 0, at: null, pointed: 0, pressed: 0 });
  const over = useRef(false);
  const down = useRef(false);
  const group = useRef<THREE.Group>(null);
  const face = useRef<THREE.MeshBasicMaterial>(null);
  const ring = useRef<THREE.MeshBasicMaterial>(null);
  const hitMesh = useRef<THREE.Mesh>(null);
  const [, setFrame] = useState(0);
  // (where it first comes into view, there at once: it does not fly in from elsewhere)
  if (target && (!seen.current.at || seen.current.level < 0.01)) seen.current.at = target;

  const r = pageLength(MAKE3D_BUTTON_PX);
  const reach = (zoom: number) => reachAt(MAKE3D_BUTTON_PX, zoom, r);
  const zoomOf = () => (camera as THREE.OrthographicCamera).zoom || 1;
  // (it takes a press before a frame's tab or edge under it, as the turn handle does)
  usePageBeneath((x, y, zoom) => shown && !!seen.current.at && Math.hypot(x - seen.current.at.x, y - seen.current.at.y) <= reach(zoom));

  useFrame((_, dt) => {
    const d = Math.min(dt, 1 / 20);
    const s = seen.current;
    const g = selectionMoving.active;
    if (g !== gesture) setGesture(g);
    let moving = false;
    const to = shown && !g ? 1 : 0;
    if (s.level !== to) {
      const n = follow(s.level, to, d, TAU.base);
      s.level = Math.abs(n - to) < 0.01 ? to : n;
      moving = true;
    }
    if (target && s.at && (s.at.x !== target.x || s.at.y !== target.y)) {
      const x = follow(s.at.x, target.x, d, MARK_TAU);
      const y = follow(s.at.y, target.y, d, MARK_TAU);
      const near = Math.abs(x - target.x) < 1e-3 && Math.abs(y - target.y) < 1e-3;
      s.at = near ? { ...target } : { x, y };
      moving = true;
    }
    const pointedTo = over.current && to ? 1 : 0;
    const pressedTo = down.current && over.current && to ? 1 : 0;
    for (const [key, want] of [["pointed", pointedTo], ["pressed", pressedTo]] as const) {
      if (s[key] === want) continue;
      const n = follow(s[key], want, d, TAU.quick);
      s[key] = Math.abs(n - want) < 0.01 ? want : n;
      moving = true;
    }
    hit.current = to && s.at ? { x: s.at.x, y: s.at.y, reach: reach(zoomOf()) } : null;
    if (group.current && s.at) {
      group.current.position.set(s.at.x, s.at.y, 0.006);
      group.current.scale.setScalar(0.6 + 0.4 * s.level);
    }
    if (hitMesh.current) hitMesh.current.scale.setScalar(reach(zoomOf()) / r);
    if (face.current) {
      face.current.opacity = s.level;
      face.current.color.set(colourMix(colourMix(COLORS.background, COLORS.ground, s.pointed), COLORS.hairline, s.pressed));
    }
    if (ring.current) ring.current.opacity = s.level;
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
  const press = (e: PointerEvent) => {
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
      if (!at || !s.sel.atoms.size || !make3dButtonAt(s.model, s.sel.atoms)) return;
      const p = toWorld(ev.clientX, ev.clientY);
      if (Math.hypot(p.x - at.x, p.y - at.y) > reach(zoomOf())) return;
      make3d(s.sel.atoms);
    };
    window.addEventListener("pointerup", onUp, true);
  };

  const s = seen.current;
  const letters: PageText[] = [{ key: "make3d", x: 0, y: 0, anchor: "middle", baseline: "middle", text: "3D", sizePx: LETTERS_PX, color: COLORS.ink, weight: 500, opacity: s.level }];
  if (!s.at || (!shown && s.level === 0)) return null;
  return (
    <group
      ref={group}
      position={[s.at.x, s.at.y, 0.006]}
      scale={0.6 + 0.4 * s.level}
      onPointerOver={() => {
        over.current = true;
        invalidate();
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
        press(e.nativeEvent);
      }}
    >
      {/* (what a press takes: the button, and never less than the hand's reach on the screen) */}
      <mesh ref={hitMesh} userData={{ hit: true }} scale={reach(zoomOf()) / r}>
        <circleGeometry args={[r, 32]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh renderOrder={41}>
        <circleGeometry args={[r, 32]} />
        <meshBasicMaterial ref={face} color={COLORS.background} depthTest={false} toneMapped={false} transparent opacity={s.level} />
      </mesh>
      <mesh renderOrder={42}>
        <ringGeometry args={[r * RING_INNER, r, 32]} />
        <meshBasicMaterial ref={ring} color={COLORS.hairline} depthTest={false} toneMapped={false} transparent opacity={s.level} />
      </mesh>
      <PageTexts items={letters} order={43} />
    </group>
  );
}
