/**
 * The orbitals (docs/EDITOR-2D.md, *Orbital lobes*): each the lobes of an atom's or a bond's orbital, drawn under the drawing they are
 * on, where their atoms are drawn - so that they go with them as they move, are turned or cleaned up. One phase is filled, the other
 * open. The one under the pointer is lit, and is the one a right-click's menu is for; it shows a handle at the tip of its first lobe.
 * Dragged, it turns about its atom, in steps of 15 degrees from how Meno lays it, freely after a pause as a bond's turn; by its
 * handle it turns and is drawn larger or smaller; several selected turn and grow as one. Escape lets a drag go. A bond's and an s,
 * which point no way of their own, are only sized, by their handle.
 *
 * A click selects one, as a click selects anything (docs/EDITOR-2D.md, *Selecting*). One laid otherwise than it was - its phases
 * swapped, its size chosen, its drawing cleaned up - eases there: it never jumps.
 */
import * as THREE from "three";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { laidWayNear, pointed, turnWithin } from "../../../../lib/chem/orbitals";
import { orbitalsOf, type Relation } from "../../../../lib/chem/relation";
import { flattenedCurve, strokeTriangles } from "../../../../lib/chem/shapes";
import { ALPHA, COLORS } from "../../../theme/colors";
import { DURATION, EASE, TAU, eased, follow } from "../../../theme/motion";
import { FREE_MS } from "../constants";
import { useEditor, useEditorStore } from "../store";
import { lobeFill, orbitalPageOf, orbitalShapes, type OrbitalDrawn } from "../utils/orbitals";
import { showOrbitals } from "../utils/pushesShown";
import { pageAt } from "../utils/page";
import { pressSelects } from "../utils/pressSelects";
import { turnSnapped } from "../utils/selection";
import { useConversationLit } from "./conversationLit";
import { pairMiddles, ThinStrokes } from "./drawnInk";
import { useDrawnLayout, useDrawnZoom } from "./drawnLayoutContext";
import { polyTriangles } from "./polyTriangles";
import { SHADE } from "./selectionShade";

type P = { x: number; y: number };

/** Over the page's shapes and pictures, under a marker's writing and the drawing: where every picture draws them too. */
const Z = -0.15;
const Z_STEP = 1e-5;
/** A handle's radius on the screen, in pixels. */
const HANDLE_PX = 6;
/** How far round a lobe's line its light reaches, in bonds, and how strongly the light of one under the pointer shows. */
const HALO = 0.16;
const LIT = 0.18;
const CHOSEN = ALPHA.highlight * SHADE;
/** How finely each stretch of a lobe's edge is drawn. */
const FINE = 16;
/** A size by hand goes in steps of this share of the regular one, until a pause lets it go. */
const SIZE_STEP = 0.05;
const NO_RAYCAST = () => {};

/** Triangles as one geometry: positions of x and y, and three indices each. */
function geometryOf({ positions, indices }: { positions: number[]; indices: number[] }, line = false): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array((positions.length / 2) * 3);
  for (let i = 0; i < positions.length / 2; i++) {
    pos[3 * i] = positions[2 * i];
    pos[3 * i + 1] = positions[2 * i + 1];
  }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  if (line) g.setAttribute("middle", new THREE.BufferAttribute(pairMiddles(positions), 3));
  g.setIndex(indices);
  return g;
}

/** Several sets of triangles in one. */
function joined(sets: readonly { positions: number[]; indices: number[] }[]): { positions: number[]; indices: number[] } {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const t of sets) {
    const base = positions.length / 2;
    positions.push(...t.positions);
    indices.push(...t.indices.map((i) => i + base));
  }
  return { positions, indices };
}

/** An orbital's way, its size, and how far its first phase is the one filled, as they are shown now and where they are going. */
type Shown = { way: number; size: number; phase: number; from?: { way: number; size: number; t0: number }; to: { way: number; size: number } };

/** The shorter way round from one direction to another, in degrees. */
const turnTo = (from: number, to: number) => {
  const d = turnWithin(to - from);
  return d > 180 ? d - 360 : d;
};

export default function Lobes2D() {
  const orbitals = orbitalsOf(useEditor((s) => s.relations));
  const store = useEditorStore();
  useEffect(() => {
    if (!orbitals.length) showOrbitals(store, []);
  }, [store, orbitals]);
  return orbitals.length ? <Lobes orbitals={orbitals} /> : null;
}

function Lobes({ orbitals }: { orbitals: readonly Relation[] }) {
  const store = useEditorStore();
  const { atoms, bonds, layout, opts } = useDrawnLayout();
  const { camera, gl, invalidate } = useThree();
  const modelBonds = useEditor((s) => s.model.bonds);
  const held = useEditor((s) => s.panHold.active);
  const hovered = useEditor((s) => s.hoveredPush);
  const chosen = useEditor((s) => s.selPushes);
  const litNow = useConversationLit().relations;
  const ink = opts.bondColor ?? COLORS.bond;

  // --- as they are shown: each easing to where it now is --------------------
  const shownBy = useRef(new Map<number, Shown>());
  const [tick, setTick] = useState(0);
  const now = performance.now();
  for (const r of orbitals) {
    const to = { way: r.shape?.way ?? 0, size: r.shape?.size ?? 1 };
    const s = shownBy.current.get(r.id);
    if (!s) shownBy.current.set(r.id, { ...to, phase: r.shape?.swapped ? 0 : 1, to });
    else if (s.to.way !== to.way || s.to.size !== to.size) {
      s.to = to;
      // (by the pointer, with it; else eased from where it is shown)
      if (held) {
        Object.assign(s, to);
        s.from = undefined;
      } else s.from = { way: s.way, size: s.size, t0: now };
    }
  }
  if (shownBy.current.size > orbitals.length) {
    const there = new Set(orbitals.map((r) => r.id));
    for (const id of [...shownBy.current.keys()]) if (!there.has(id)) shownBy.current.delete(id);
  }

  const drawn = useMemo(() => {
    const ways = new Map([...shownBy.current].map(([id, s]) => [id, s.way]));
    const sizes = new Map([...shownBy.current].map(([id, s]) => [id, s.size]));
    return orbitalShapes(orbitals, atoms, modelBonds, layout, opts, opts.fontPx, NOMINAL_BOND_LENGTH, { ways, sizes });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tick: a frame of the way
  }, [orbitals, atoms, bonds, modelBonds, layout, opts, tick]);
  useEffect(() => showOrbitals(store, drawn.map((d) => ({ id: d.orbital.id, points: d.lobes.map((l) => l.middle) }))), [store, drawn]);

  // how far each one's light, shade and handle are in view
  const levels = useRef(new Map<number, { lit: number; chosen: number; said: number }>());
  const [dragging, setDragging] = useState<number | null>(null);
  const thin = useMemo(() => new ThinStrokes(), []);
  const dpr = useThree((s) => s.viewport.dpr);
  useFrame((_, dt) => {
    thin.at(1 / Math.max((camera as THREE.OrthographicCamera).zoom * dpr, 1e-6));
    const d = Math.min(dt, 1 / 20);
    let changed = false;
    const toward = (was: number, to: number) => {
      if (was === to) return was;
      changed = true;
      const n = follow(was, to, d, TAU.quick);
      return Math.abs(n - to) < 0.01 ? to : n;
    };
    for (const r of orbitals) {
      const s = shownBy.current.get(r.id)!;
      if (s.from) {
        const u = Math.min(1, (performance.now() - s.from.t0) / (DURATION.move * 1000));
        const e = eased(EASE, u);
        s.way = s.from.way + turnTo(s.from.way, s.to.way) * e;
        s.size = s.from.size + (s.to.size - s.from.size) * e;
        if (u >= 1) {
          Object.assign(s, s.to);
          s.from = undefined;
        }
        changed = true;
      }
      s.phase = toward(s.phase, r.shape?.swapped ? 0 : 1);
      const l = levels.current.get(r.id) ?? { lit: 0, chosen: 0, said: 0 };
      levels.current.set(r.id, { lit: toward(l.lit, hovered === r.id || dragging === r.id || chosen.has(r.id) ? 1 : 0), chosen: toward(l.chosen, chosen.has(r.id) ? 1 : 0), said: toward(l.said, litNow.has(r.id) ? 1 : 0) });
    }
    if (changed) {
      setTick((t) => t + 1);
      invalidate();
    }
  });
  useEffect(() => invalidate(), [orbitals, hovered, chosen, litNow, dragging, invalidate]);

  // --- pressed, dragged ------------------------------------------------------
  const toWorld = useCallback(
    (cx: number, cy: number): P => {
      const r = gl.domElement.getBoundingClientRect();
      const p = pageAt(((cx - r.left) / r.width) * 2 - 1, -(((cy - r.top) / r.height) * 2 - 1), camera);
      return { x: p.x, y: p.y };
    },
    [gl, camera],
  );

  /**
   * A drag of the orbital `d` from `from`: turned about what it is on by as far as the pointer goes round it - and, by its handle
   * (`grip`), as long as the pointer is far - with every orbital selected with it. One step; Escape takes it back.
   */
  const startDrag = (d: OrbitalDrawn, from: P, grip: boolean) => {
    const s = store.getState();
    const page = orbitalPageOf(s.model);
    const together = s.selPushes.has(d.orbital.id) ? s.relations.filter((r) => r.kind === "orbital" && s.selPushes.has(r.id)) : [d.orbital];
    const was = new Map(together.map((r) => [r.id, r.shape!]));
    const own = d.orbital.shape!;
    const turns = pointed(own.form!);
    const first = d.lobes[0];
    const reach = (p: P) => Math.hypot(p.x - d.about.x, p.y - d.about.y);
    const tipFar = reach(first.tip);
    // (a label's room before the lobe begins is not of its size)
    const base = turns ? Math.max(0, reach(first.curve[6])) : 0;
    const angle0 = Math.atan2(from.y - d.about.y, from.x - d.about.x);
    const off = grip ? tipFar - reach(from) : 0;
    const steps = (laidWayNear(d.orbital, s.relations, page) * Math.PI) / 180;
    const gesture = `drag-${performance.now()}`;
    let free = false;
    let pause: number | null = null;
    let last = from;
    let gone = 0;
    let angle = angle0;
    setDragging(d.orbital.id);
    const apply = () => {
      const a = Math.atan2(last.y - d.about.y, last.x - d.about.x);
      gone += Math.atan2(Math.sin(a - angle), Math.cos(a - angle));
      angle = a;
      const way0 = ((own.way ?? 0) * Math.PI) / 180;
      const by = turns ? turnSnapped(gone, free, way0 - steps) : 0;
      const size0 = own.size ?? 1;
      const raw = grip ? size0 * (Math.max(reach(last) + off - base, 0) / Math.max(tipFar - base, 1e-9)) : size0;
      const size = !grip ? size0 : free ? raw : Math.round(raw / SIZE_STEP) * SIZE_STEP;
      const times = size / size0;
      store.getState().updateOrbitals(
        together.map((r) => r.id),
        (r) => {
          const w = was.get(r.id)!;
          return { ...(w.way != null ? { way: w.way + (by * 180) / Math.PI } : {}), ...(grip ? { size: (w.size ?? 1) * times } : {}) };
        },
        gesture,
      );
    };
    const onMove = (m: PointerEvent) => {
      last = toWorld(m.clientX, m.clientY);
      apply();
      // (a pause lets go of the steps, as a bond's does)
      if (pause != null) window.clearTimeout(pause);
      pause = window.setTimeout(() => {
        free = true;
        apply();
      }, FREE_MS);
    };
    const quit = () => {
      if (pause != null) window.clearTimeout(pause);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", quit, true);
      window.removeEventListener("keydown", onKey, true);
      setDragging(null);
    };
    const onKey = (k: KeyboardEvent) => {
      if (k.key !== "Escape") return;
      k.preventDefault();
      k.stopPropagation();
      quit();
      store.getState().dropOrbitalChange(gesture);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", quit, true);
    window.addEventListener("keydown", onKey, true);
    return onMove;
  };

  const press = (d: OrbitalDrawn, e: { nativeEvent: PointerEvent; stopPropagation: () => void }, grip: boolean) => {
    const ev = e.nativeEvent;
    if (ev.button !== 0) return;
    const s = store.getState();
    // (over an atom or a bond, the press is theirs: a lobe lies under what it is on)
    if (!grip && (s.hovered.atomId != null || s.hovered.bondId != null)) return;
    e.stopPropagation();
    const id = d.orbital.id;
    const from = toWorld(ev.clientX, ev.clientY);
    const turns = grip || pointed(d.orbital.shape!.form!);
    pressSelects(store, toWorld, ev, from, {
      selected: () => store.getState().selPushes.has(id),
      alone: () => store.getState().selectAlone("push", id),
      toggle: () => store.getState().togglePushSel(id),
      drag: (mv) => {
        if (turns) startDrag(d, from, grip)(mv);
      },
      holdsView: turns,
      movesSelected: false,
      held: { kind: "push", id },
    });
  };

  const handled = hovered != null || dragging != null || [...levels.current.values()].some((l) => l.lit > 0);
  const zoom = useDrawnZoom((z) => (handled ? z : 1));
  const handle = HANDLE_PX / Math.max(zoom, 1e-6);
  return (
    <group>
      {drawn.map((d, i) => {
        const l = levels.current.get(d.orbital.id) ?? { lit: 0, chosen: 0, said: 0 };
        return (
          <LobesOf
            key={d.orbital.id}
            d={d}
            z={Z + i * Z_STEP}
            ink={ink}
            width={opts.lineWidthPx}
            thin={thin}
            phase={shownBy.current.get(d.orbital.id)?.phase ?? 1}
            light={Math.max(LIT * Math.max(l.lit, l.said), CHOSEN * l.chosen)}
            level={l.lit}
            handle={handle}
            onOver={(e) => {
              const s = store.getState();
              const over = s.hovered.atomId != null || s.hovered.bondId != null;
              // (of lobes one over another, the one on top)
              if (!over) e.stopPropagation();
              if (over ? s.hoveredPush === d.orbital.id : s.hoveredPush !== d.orbital.id) s.setHoveredPush(over ? null : d.orbital.id);
            }}
            onOut={() => {
              if (store.getState().hoveredPush === d.orbital.id) store.getState().setHoveredPush(null);
            }}
            onPress={(e, grip) => press(d, e, grip)}
            onGrip={() => {
              const s = store.getState();
              s.clearHovered();
              if (s.hoveredPush !== d.orbital.id) s.setHoveredPush(d.orbital.id);
            }}
          />
        );
      })}
    </group>
  );
}

/** One orbital's lobes: their light, their fills and their lines, what of them the pointer takes, and the handle at its first lobe's tip. */
function LobesOf({
  d,
  z,
  ink,
  width,
  thin,
  phase,
  light,
  level,
  handle,
  onOver,
  onOut,
  onPress,
  onGrip,
}: {
  d: OrbitalDrawn;
  z: number;
  ink: string;
  width: number;
  thin: ThinStrokes;
  /** How far its first phase is the one filled: one, or none as its phases are swapped; between, as they are on their way. */
  phase: number;
  light: number;
  level: number;
  handle: number;
  onOver: (e: { stopPropagation: () => void }) => void;
  onOut: () => void;
  onPress: (e: { nativeEvent: PointerEvent; stopPropagation: () => void }, grip: boolean) => void;
  onGrip: () => void;
}) {
  const made = useLobes(d, width);
  const at = d.lobes[0].tip;
  const r = d.orbital;
  return (
    <group>
      <group position={[0, 0, z]}>
        <mesh geometry={made.halo} position={[0, 0, -Z_STEP / 2]} frustumCulled={false} raycast={NO_RAYCAST} visible={light > 0}>
          {/* (the depth it leaves keeps it one shade where the two lobes' light meets, at the atom) */}
          <meshBasicMaterial color={COLORS.highlight} transparent opacity={light} depthFunc={THREE.LessDepth} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
        <Inked d={d} made={made} ink={ink} width={width} thin={thin} phase={phase} />
        <mesh
          name={`orbital-${r.id}`}
          geometry={made.hit}
          frustumCulled={false}
          onPointerMove={onOver}
          onPointerOver={onOver}
          onPointerOut={onOut}
          onPointerDown={(e) => onPress(e, false)}
        >
          <meshBasicMaterial visible={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
      {level > 0 && (
        <group position={[at.x, at.y, 0.03]} scale={handle * (0.6 + 0.4 * level)}>
          <mesh
            name={`orbital-${r.id}-tip`}
            onPointerMove={(e) => {
              e.stopPropagation();
              onGrip();
            }}
            onPointerOut={onOut}
            onPointerDown={(e) => onPress(e, true)}
          >
            <circleGeometry args={[2, 20]} />
            <meshBasicMaterial visible={false} />
          </mesh>
          <mesh renderOrder={41} raycast={NO_RAYCAST}>
            <circleGeometry args={[1, 24]} />
            <meshBasicMaterial color={COLORS.background} depthTest={false} toneMapped={false} transparent opacity={level} />
          </mesh>
          <mesh renderOrder={42} raycast={NO_RAYCAST}>
            <ringGeometry args={[0.68, 1, 24]} />
            <meshBasicMaterial color={COLORS.highlight} depthTest={false} toneMapped={false} transparent opacity={level} />
          </mesh>
        </group>
      )}
    </group>
  );
}

type Made = { fills: THREE.BufferGeometry[]; lines: THREE.BufferGeometry[]; halo: THREE.BufferGeometry; hit: THREE.BufferGeometry };

/** An orbital's lobes as what draws them: each one's fill and line, their light, and what of them the pointer takes. */
function useLobes(d: OrbitalDrawn, width: number): Made {
  const made = useMemo(() => {
    const edges = d.lobes.map((l) => flattenedCurve(l.curve, FINE).slice(0, -1));
    const fills = edges.map((pts) => ({ positions: pts.flatMap((p) => [p.x, p.y]), indices: polyTriangles(pts) }));
    return {
      fills: fills.map((f) => geometryOf(f)),
      lines: edges.map((pts) => geometryOf(strokeTriangles(pts, true, width), true)),
      halo: geometryOf(joined(edges.map((pts) => strokeTriangles(pts, true, HALO * d.bond)))),
      hit: geometryOf(joined(fills)),
    };
  }, [d, width]);
  useEffect(() => () => [...made.fills, ...made.lines, made.halo, made.hit].forEach((g) => g.dispose()), [made]);
  return made;
}

/** An orbital's fills and lines, `phase` of the way to its first phase filled. */
function Inked({ d, made, ink, width, thin, phase }: { d: OrbitalDrawn; made: Made; ink: string; width: number; thin: ThinStrokes; phase: number }) {
  const r = d.orbital;
  // (each lobe as it is with its first phase filled, and as it is with its phases swapped: one over the other while they change)
  const looks = d.lobes.map((l) => {
    const plain = { ...r, shape: { ...r.shape, swapped: undefined } };
    const other = { ...r, shape: { ...r.shape, swapped: true as const } };
    return { a: lobeFill(plain, l), b: lobeFill(other, l) };
  });
  return (
    <>
      {looks.flatMap(({ a, b }, i) =>
        (
          [
            ["a", a, phase],
            ["b", b, 1 - phase],
          ] as const
        ).map(([k, fill, share]) =>
          fill && share > 0 ? (
            <mesh key={`${i}${k}`} geometry={made.fills[i]} frustumCulled={false} raycast={NO_RAYCAST}>
              <meshBasicMaterial color={fill} transparent opacity={share} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
            </mesh>
          ) : null,
        ),
      )}
      {made.lines.map((line, i) => (
        <LobeLine key={`line${i}`} geometry={line} color={ink} width={width} thin={thin} />
      ))}
    </>
  );
}

/** Orbitals as they stood, nothing to press: what a conversation took away, shown faint till it is kept (./ConversationGone2D). */
export function LobesStill({ drawn, ink, width }: { drawn: readonly OrbitalDrawn[]; ink: string; width: number }) {
  const thin = useMemo(() => new ThinStrokes(), []);
  const { camera } = useThree();
  const dpr = useThree((s) => s.viewport.dpr);
  useFrame(() => thin.at(1 / Math.max((camera as THREE.OrthographicCamera).zoom * dpr, 1e-6)));
  return (
    <>
      {drawn.map((d, i) => (
        <group key={d.orbital.id} position={[0, 0, Z + i * Z_STEP]}>
          <Still d={d} ink={ink} width={width} thin={thin} />
        </group>
      ))}
    </>
  );
}

function Still({ d, ink, width, thin }: { d: OrbitalDrawn; ink: string; width: number; thin: ThinStrokes }) {
  return <Inked d={d} made={useLobes(d, width)} ink={ink} width={width} thin={thin} phase={d.orbital.shape?.swapped ? 0 : 1} />;
}

/** A lobe's line: as wide as a bond's, and one thinner than a device pixel a device pixel wide and as much fainter (components/drawnInk). */
function LobeLine({ geometry, color, width, thin }: { geometry: THREE.BufferGeometry; color: string; width: number; thin: ThinStrokes }) {
  const material = useRef<THREE.Material | null>(null);
  const ref = useCallback(
    (m: THREE.MeshBasicMaterial | null) => {
      if (material.current && material.current !== m) thin.delete(material.current);
      material.current = m;
      if (m) thin.add(m, width);
    },
    [thin, width],
  );
  return (
    <mesh geometry={geometry} position={[0, 0, Z_STEP / 4]} frustumCulled={false} raycast={NO_RAYCAST}>
      <meshBasicMaterial ref={ref} color={color} transparent depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

