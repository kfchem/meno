import * as THREE from "three";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { bendThrough, endBase, pointAt, pushMeasures, pushOutlines, type PushShape } from "../../../../lib/chem/pushArrow";
import { COLORS } from "../../../theme/colors";
import { DURATION, EASE, TAU, eased, follow } from "../../../theme/motion";
import { ATOM_PICK_RADIUS_RATIO, DOUBLE_CLICK_MS } from "../constants";
import { useEditor, useEditorStore, type Relation } from "../store";
import { electronArrows } from "../../../../lib/chem/relation";
import type { Ref } from "../../../../lib/chem/reference";
import { pageAt } from "../utils/page";
import { handleTakes } from "../utils/pushHandle";
import { carriedShapes, endPlaces, laidKey, pushShapes, pushTargetAt } from "../utils/pushes";
import { useDrawingStyle } from "../useDrawingStyle";
import { useDrawnLayout, useDrawnZoom } from "./drawnLayoutContext";
import { polyTriangles } from "./polyTriangles";

type P = { x: number; y: number };
/** An arrow's handles: at its tail, its middle and its head. */
type Grip = "from" | "middle" | "to";

/** A handle's radius on the screen, in pixels. */
const HANDLE_PX = 6;
/** How far round its line an arrow is taken hold of, and lit as the pointer is on it, in bonds. */
const HOLD = 0.16;
/** How strongly the light behind an arrow under the pointer shows. */
const LIT = 0.18;

/** Outlines and dots as one geometry of triangles. */
function shapesGeometry(polys: readonly P[][], dots: readonly { c: P; r: number }[] = []): THREE.BufferGeometry {
  const positions: number[] = [];
  const add = (pts: readonly P[]) => {
    if (pts.length < 3) return;
    for (const i of polyTriangles(pts as P[])) positions.push(pts[i].x, pts[i].y, 0);
  };
  polys.forEach(add);
  for (const d of dots) add(Array.from({ length: 20 }, (_, k) => ({ x: d.c.x + d.r * Math.cos((k * Math.PI) / 10), y: d.c.y + d.r * Math.sin((k * Math.PI) / 10) })));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return g;
}

/**
 * The electron-pushing arrows (docs/EDITOR-2D.md, *Electron-pushing
 * arrows*), each drawn from its ends where their atoms are drawn - so that
 * it goes with them as they move, are turned or cleaned up. The one under
 * the pointer is lit from behind, is the one a right-click's menu is for,
 * and shows a handle at its middle and one at each end: its line or its
 * middle dragged bends it through the pointer; an end dragged onto an atom,
 * a bond or the gap between two atoms takes it there; each one step. Two
 * clicks on it bend it as Meno does again. Where its middle or an end lies
 * near an atom, the two share the place: the nearer centre takes the pointer
 * (utils/pushHandle) - each handle is taken hold of there lit or not, but an
 * end beside the atom it is on leaves that atom its whole disc until the
 * arrow is lit.
 */
/** `value` as it was when `key` was last other than it is: the same object while what it is said to be stays the same. */
function useKept<T>(value: T, key: string): T {
  const kept = useRef({ key, value });
  if (kept.current.key !== key) kept.current = { key, value };
  return kept.current.value;
}

/** A curve a share `u` of the way from `a` to `b`: each control point and each dot so far along, as an arrow settles (both with as many dots). */
function settledShape(a: PushShape, b: PushShape, u: number): PushShape {
  const at = (p: P, q: P): P => ({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u });
  return { start: at(a.start, b.start), c1: at(a.c1, b.c1), c2: at(a.c2, b.c2), end: at(a.end, b.end), dots: b.dots.map((d, i) => ({ ...d, c: at(a.dots[i].c, d.c) })) };
}

export default function PushArrows2D() {
  // (the page's electron-pushing arrows, of its relations: the same list while they are the same)
  const pushes = useEditor((s) => electronArrows(s.relations));
  const hoveredPush = useEditor((s) => s.hoveredPush);
  const bonds = useEditor((s) => s.model.bonds);
  const store = useEditorStore();
  const { atoms, layout, opts } = useDrawnLayout();
  const style = useDrawingStyle();
  const { camera, gl, invalidate } = useThree();
  const m = useMemo(() => pushMeasures(style, NOMINAL_BOND_LENGTH), [style]);
  // an end being drawn out: where the pointer is
  const [moving, setMoving] = useState<{ of: number; end: "from" | "to"; at: P } | null>(null);
  // (laid out again only as what they are laid by changes - not as the drawing is laid out again the same, at each frame of a zoom)
  // (a press held - a selection moved or turned: arrows carried with what they are drawn on, laid out again once it is let go)
  const held = useEditor((s) => s.panHold.active);
  const laidAt = useRef<{ shapes: ReturnType<typeof pushShapes>; at: Map<number, P> } | null>(null);
  const laidOn = useKept(layout, pushes.length ? laidKey(layout) : "");
  // (let go: from the curves carried to those laid now - `settle`)
  const settle = useRef<{ t0: number; from: Map<number, PushShape> } | null>(null);
  const shownLast = useRef<readonly { push: Relation; shape: PushShape }[]>([]);
  const wasHeld = useRef(held);
  const shapes = useMemo(() => {
    const last = laidAt.current;
    const carried = held && !moving && last && last.shapes.length === pushes.length && last.shapes.every((x, i) => x.push === pushes[i]) ? carriedShapes(last.shapes, last.at, atoms, bonds) : null;
    const letGo = wasHeld.current && !held;
    wasHeld.current = held;
    if (carried) return carried;
    const out = pushShapes(pushes, atoms, bonds, laidOn, opts, opts.fontPx, m, moving ?? undefined);
    laidAt.current = { shapes: out, at: endPlaces(pushes, atoms, bonds) };
    if (letGo && shownLast.current.length) settle.current = { t0: performance.now(), from: new Map(shownLast.current.map((x) => [x.push.id, x.shape])) };
    return out;
  }, [pushes, atoms, bonds, laidOn, opts, m, moving, held]);
  // (settling, a frame at a time: each curve from where it was carried to where it is laid now, eased - or, where it
  // has not as many dots, the one fading out as the other comes in)
  const [settleTick, setSettleTick] = useState(0);
  useFrame(() => {
    const st = settle.current;
    if (!st) return;
    if (performance.now() - st.t0 >= DURATION.move * 1000) settle.current = null;
    setSettleTick((t) => t + 1);
    invalidate();
  });
  const shown = useMemo(() => {
    const st = settle.current;
    const u = st ? eased(EASE, Math.min(1, (performance.now() - st.t0) / (DURATION.move * 1000))) : 1;
    const going: { push: Relation; shape: PushShape }[] = [];
    const coming = new Set<number>();
    const now = shapes.map((x) => {
      const was = st?.from.get(x.push.id);
      if (!was || u >= 1) return x;
      if (was.dots.length !== x.shape.dots.length) {
        going.push({ push: x.push, shape: was });
        coming.add(x.push.id);
        return x;
      }
      return { ...x, shape: settledShape(was, x.shape, u) };
    });
    return { now, going, coming, u };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- settleTick: a frame of the way
  }, [shapes, settleTick]);
  shownLast.current = shown.now;
  // (one mesh for each colour they are drawn in: the bonds' ink, unless an arrow is given its own - and, settling, one for
  // those fading out and one for those coming in, each as opaque as it has come)
  const ink = opts.bondColor ?? "black";
  const drawn = useMemo(() => {
    const meshes = (these: readonly { push: Relation; shape: PushShape }[], opacity: number, kind: string) => {
      const byColour = new Map<string, (typeof these)[number][]>();
      for (const one of these) byColour.set(one.push.color ?? ink, [...(byColour.get(one.push.color ?? ink) ?? []), one]);
      return [...byColour].map(([color, them]) => ({
        key: `${kind}:${color}`,
        color,
        opacity,
        geometry: shapesGeometry(
          them.flatMap(({ push, shape }) => pushOutlines(shape, !!push.shape?.half, m)),
          them.flatMap(({ shape }) => shape.dots),
        ),
      }));
    };
    return [
      ...meshes(shown.now.filter((x) => !shown.coming.has(x.push.id)), 1, "laid"),
      ...meshes(shown.now.filter((x) => shown.coming.has(x.push.id)), shown.u, "coming"),
      ...meshes(shown.going, 1 - shown.u, "going"),
    ];
  }, [shown, m, ink]);
  useEffect(() => () => drawn.forEach((d) => d.geometry.dispose()), [drawn]);

  const toWorld = (cx: number, cy: number): P => {
    const r = gl.domElement.getBoundingClientRect();
    const p = pageAt(((cx - r.left) / r.width) * 2 - 1, -(((cy - r.top) / r.height) * 2 - 1), camera);
    return { x: p.x, y: p.y };
  };

  /**
   * A press on an arrow's line, or on its middle where the middle takes it
   * (`handleTakes`, `held`): it bends through the pointer as it goes, one step.
   */
  const startBend = (id: number, e: { nativeEvent: PointerEvent; stopPropagation: () => void }, held = false) => {
    const ev = e.nativeEvent;
    if (ev.button !== 0) return;
    const s = store.getState();
    // (on its line, over an atom or a bond, the press is theirs: an arrow's room runs up to them)
    if (!held && (s.hovered.atomId != null || s.hovered.bondId != null)) return;
    e.stopPropagation();
    const now = shapes.find((x) => x.push.id === id);
    if (!now) return;
    // (two clicks: bent as Meno bends it again)
    const last = lastPress.current;
    lastPress.current = { id, t: performance.now() };
    if (last && last.id === id && performance.now() - last.t < DOUBLE_CLICK_MS) {
      s.updatePush(id, { bend: null });
      s.suppressDoubleClick(DOUBLE_CLICK_MS);
      return;
    }
    const a = endBase(now.from);
    const b = endBase(now.to);
    const gesture = `bend-${performance.now()}`;
    const start = { x: ev.clientX, y: ev.clientY };
    let went = false;
    s.beginPanHold(ev.pointerId);
    const onMove = (mv: PointerEvent) => {
      if (!went && Math.hypot(mv.clientX - start.x, mv.clientY - start.y) < 3) return;
      went = true;
      store.getState().updatePush(id, { bend: bendThrough(a, b, toWorld(mv.clientX, mv.clientY)) }, gesture);
    };
    // Escape lets the bend go, the arrow as it was at the press
    const onKey = (k: KeyboardEvent) => {
      if (k.key !== "Escape") return;
      k.preventDefault();
      k.stopPropagation();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("keydown", onKey, true);
      store.getState().dropPushChange(id, gesture);
    };
    const onUp = (up: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("keydown", onKey, true);
      const st = store.getState();
      st.endPanHold(up.pointerId);
      // (the button coming up here is no click on empty space)
      st.suppressDoubleClick(DOUBLE_CLICK_MS);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("keydown", onKey, true);
  };
  const lastPress = useRef<{ id: number; t: number } | null>(null);

  /** A press on an end's handle: that end follows the pointer, and goes where it is let go - onto an atom, a bond or a gap - one step. */
  const startEnd = (id: number, end: "from" | "to", e: { nativeEvent: PointerEvent; stopPropagation: () => void }) => {
    const ev = e.nativeEvent;
    if (ev.button !== 0) return;
    e.stopPropagation();
    const s = store.getState();
    s.beginPanHold(ev.pointerId);
    setMoving({ of: id, end, at: toWorld(ev.clientX, ev.clientY) });
    const onMove = (mv: PointerEvent) => setMoving({ of: id, end, at: toWorld(mv.clientX, mv.clientY) });
    // Escape lets the end go back where it was: nothing is changed, and the release after it does nothing
    let letGo = false;
    const onKey = (k: KeyboardEvent) => {
      if (k.key !== "Escape") return;
      k.preventDefault();
      k.stopPropagation();
      letGo = true;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("keydown", onKey, true);
      setMoving(null);
    };
    const onUp = (up: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("keydown", onKey, true);
      const st = store.getState();
      st.endPanHold(up.pointerId);
      st.suppressDoubleClick(DOUBLE_CLICK_MS);
      if (letGo) return;
      const target = pushTargetAt(toWorld(up.clientX, up.clientY), st.hovered, atoms, st.model.bonds, NOMINAL_BOND_LENGTH);
      if (target) st.updatePush(id, { [end]: target });
      setMoving(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("keydown", onKey, true);
  };

  // how far each arrow's light and handles are in view, going over to it
  const level = useRef(new Map<number, number>());
  const [, setTick] = useState(0);
  useFrame((_, dt) => {
    let changed = false;
    for (const { push } of shapes) {
      const to = hoveredPush === push.id || moving?.of === push.id ? 1 : 0;
      const was = level.current.get(push.id) ?? 0;
      if (was === to) continue;
      const n = follow(was, to, Math.min(dt, 1 / 20), TAU.quick);
      level.current.set(push.id, Math.abs(n - to) < 0.01 ? to : n);
      changed = true;
    }
    if (changed) {
      setTick((t) => t + 1);
      invalidate();
    }
  });
  useEffect(() => invalidate(), [hoveredPush, invalidate]);

  // (the view's zoom as the drawing takes it up, for the handles' size on the screen: drawn again as it changes -
  // drawnLayoutContext `useDrawnZoom` - only while an arrow shows its handles; with none lit, a zoom draws nothing
  // here again: every frame of a zoom, all of it was drawn again for handles not shown, found on Windows, 2026-10-16)
  const lit = hoveredPush != null || moving != null || [...level.current.values()].some((v) => v > 0);
  const k = HANDLE_PX / Math.max(useDrawnZoom((z) => (lit ? z : 1)), 1e-6);
  // (where an arrow's middle or an end lies near an atom, the two share the place: the nearer centre takes the pointer -
  // utils/pushHandle - and an end leaves the atom it is on the whole of its disc while the arrow is not lit)
  const reach = ATOM_PICK_RADIUS_RATIO * NOMINAL_BOND_LENGTH;
  const atomOf = (e: Ref) => ("atom" in e ? atoms.filter((a) => a.id === e.atom) : []);
  return (
    <group>
      {drawn.map(({ key, color, opacity, geometry }) => (
        <mesh key={key} geometry={geometry} renderOrder={21} frustumCulled={false} raycast={() => {}}>
          <meshBasicMaterial color={color} opacity={opacity} toneMapped={false} depthTest={false} depthWrite={false} transparent side={THREE.DoubleSide} />
        </mesh>
      ))}
      {shapes.map(({ push, shape }) => (
        <PushHold
          key={push.id}
          id={push.id}
          shape={shape}
          level={level.current.get(push.id) ?? 0}
          handle={k}
          moving={moving?.of === push.id ? moving.end : undefined}
          onEnter={() => store.getState().setHoveredPush(push.id)}
          onLeave={() => {
            if (store.getState().hoveredPush === push.id) store.getState().setHoveredPush(null);
          }}
          onBend={(e) => startBend(push.id, e)}
          takes={(p, at, key) => {
            const s = store.getState();
            const litNow = s.hoveredPush === push.id || moving?.of === push.id;
            return handleTakes(p, at, atoms, reach, key === "middle" || litNow ? [] : atomOf(push.ends[key === "from" ? 0 : 1]));
          }}
          onTake={() => {
            const s = store.getState();
            s.clearHovered();
            if (s.hoveredPush !== push.id) s.setHoveredPush(push.id);
          }}
          onGive={() => {
            if (store.getState().hoveredPush === push.id) store.getState().setHoveredPush(null);
          }}
          onHold={(key, e) => (key === "middle" ? startBend(push.id, e, true) : startEnd(push.id, key, e))}
        />
      ))}
    </group>
  );
}

/** Where an arrow is taken hold of: round its line, lit while the pointer is on it - and its handles, at its middle and its ends. */
function PushHold({
  id,
  shape,
  level,
  handle,
  moving,
  onEnter,
  onLeave,
  onBend,
  takes,
  onTake,
  onGive,
  onHold,
}: {
  id: number;
  shape: PushShape;
  level: number;
  handle: number;
  /** The end being drawn out, if one is: its grab under the pointer, which goes on to what it is let go on. */
  moving?: "from" | "to";
  onEnter: () => void;
  onLeave: () => void;
  onBend: (e: { nativeEvent: PointerEvent; stopPropagation: () => void }) => void;
  /** Whether the handle `key` at `at` takes the pointer at `p`, rather than an atom beside it (utils/pushHandle). */
  takes: (p: P, at: P, key: Grip) => boolean;
  /** The pointer on a handle where the handle takes it: the arrow lit, and nothing behind it. */
  onTake: () => void;
  /** The pointer on a handle where an atom takes it: the arrow not lit by it. */
  onGive: () => void;
  /** A press on a handle where the handle takes it: its middle bends the arrow, an end is taken where it is let go. */
  onHold: (key: Grip, e: { nativeEvent: PointerEvent; stopPropagation: () => void }) => void;
}) {
  const band = useMemo(() => {
    const L = NOMINAL_BOND_LENGTH;
    const [line] = pushOutlines(shape, false, { thickness: 2 * HOLD * L, headLength: 0, headWidth: 0, headInset: 0, round: true, bondLength: L });
    return shapesGeometry([line]);
  }, [shape]);
  useEffect(() => () => band.dispose(), [band]);
  const handles: [Grip, P][] = [
    ["from", shape.start],
    ["middle", pointAt(shape, 0.5)],
    ["to", shape.end],
  ];
  const grabs = useRef(new Map<Grip, THREE.Mesh>());
  // (a handle's grab, beside an atom: which handle's it is, and whether the pointer there is the handle's or the atom's)
  const grabbed = (e: { object: THREE.Object3D }) => handles.find(([key]) => key !== moving && grabs.current.get(key) === e.object);
  const takenAt = (e: { object: THREE.Object3D; point: P }) => {
    const on = grabbed(e);
    return on && takes(e.point, on[1], on[0]) ? on[0] : null;
  };
  return (
    // (the handles' grabs heard here, past the arrow's own lighting - where a handle takes the pointer, nothing behind it
    // hears it: this group keeps no hover of its own, so that the pointer going on across to an atom's side is heard
    // again at each move)
    <group
      onPointerMove={(e) => {
        if (!grabbed(e)) return;
        if (takenAt(e)) {
          e.stopPropagation();
          onTake();
        } else onGive();
      }}
      onPointerDown={(e) => {
        const key = takenAt(e);
        if (!key) return;
        e.stopPropagation();
        onHold(key, e);
      }}
    >
      <group
        name={`push-${id}`}
        onPointerOver={(e) => {
          // (coming onto a handle's grab where an atom takes the pointer: not lit by it)
          if (grabbed(e) && !takenAt(e)) return;
          onEnter();
        }}
        onPointerOut={onLeave}
      >
        {/* (taking the pointer always, drawn only while lit: unlit, it is nothing to see, and drawing it cost every frame) */}
        <mesh geometry={band} position={[0, 0, -0.01]} renderOrder={-1} frustumCulled={false} onPointerDown={onBend}>
          <meshBasicMaterial color={COLORS.highlight} transparent opacity={LIT * level} visible={level > 0} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
        {/* (the handles' grabs, taking the pointer lit or not, as large as a lit handle's - never drawn) */}
        {handles.map(([key, at]) => (
          <Grab
            key={key}
            name={`push-${id}-${key}`}
            at={at}
            hit={(m) => {
              if (m) grabs.current.set(key, m);
              else grabs.current.delete(key);
            }}
          />
        ))}
        {level > 0 &&
          handles.map(([key, at]) => (
            <group key={key} position={[at.x, at.y, 0.03]} scale={handle * (0.6 + 0.4 * level)}>
              <mesh renderOrder={41} raycast={() => {}}>
                <circleGeometry args={[1, 24]} />
                <meshBasicMaterial color="#ffffff" depthTest={false} toneMapped={false} transparent opacity={level} />
              </mesh>
              <mesh renderOrder={42} raycast={() => {}}>
                <ringGeometry args={[0.68, 1, 24]} />
                <meshBasicMaterial color={COLORS.highlight} depthTest={false} toneMapped={false} transparent opacity={level} />
              </mesh>
            </group>
          ))}
      </group>
    </group>
  );
}

/** An arrow's handle's grab: a disc as large on the screen as a lit handle's at every zoom, taking the pointer, never drawn. */
function Grab({ name, at, hit }: { name: string; at: P; hit: (mesh: THREE.Mesh | null) => void }) {
  const r = HANDLE_PX / Math.max(useDrawnZoom(), 1e-6);
  return (
    <mesh ref={hit} name={name} position={[at.x, at.y, 0.03]} scale={r} frustumCulled={false}>
      <circleGeometry args={[2, 20]} />
      <meshBasicMaterial visible={false} transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}
