/**
 * The orbitals (docs/EDITOR-2D.md, *Orbital lobes*): each the lobes of an atom's or a bond's orbital, drawn under the drawing they are
 * on, where their atoms are drawn - so that they go with them as they move, are turned or cleaned up. One phase is filled, the other
 * open. The one under the pointer is lit, and is the one a right-click's menu is for; it shows a handle at the tip of its first lobe.
 * Dragged, one on an atom turns about it, by its handle turns and is drawn larger or smaller; one free on the page goes where it is
 * dragged, and one pulled off its atom or bond is free (./orbitalDrag). One on its way from Quick Add is drawn paler (./orbitalFrom).
 *
 * A click selects one, as a click selects anything (docs/EDITOR-2D.md, *Selecting*). One laid otherwise than it was - caught by an atom,
 * turned a step, its phases swapped, its size chosen, its drawing cleaned up - goes there from where it is shown (utils/orbitalMotion):
 * it never jumps. One on a structure coming into view is as large and as strong as that is, and one on a structure leaving the page
 * leaves with it (./besideDrawing).
 */
import * as THREE from "three";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { ORBITAL_SHADE, turnable } from "../../../../lib/chem/orbitals";
import { sameRef } from "../../../../lib/chem/reference";
import { isFree, orbitalsOf, type Relation } from "../../../../lib/chem/relation";
import { flattenedCurve, strokeTriangles } from "../../../../lib/chem/shapes";
import { ALPHA, COLORS } from "../../../theme/colors";
import { DURATION, TAU, easeOut, follow, frameStep } from "../../../theme/motion";
import { levelStep, restingAt, type Level } from "./ringTiming";
import { RelationGroup } from "../presenting/AwayGroup";
import { AS_ITS_OWN, atLevel, OVER_ALL, UNDER_INK } from "../pageGl/levels";
import { useEditor, useEditorStore } from "../store";
import { selectionMoves } from "../store/slices/selectionSlice";
import { selectionMoving } from "../utils/dragSelection";
import { AT_REST, laidShown, lyingOf, orbitalFrame, orbitalMoved, type OrbitalGoes, type OrbitalMotion } from "../utils/orbitalMotion";
import { DRAFT_ORBITAL, lobeFill, orbitalShapes, type OrbitalDraft, type OrbitalDrawn, type OrbitalLaid } from "../utils/orbitals";
import { showOrbitals } from "../utils/pushesShown";
import { pageAt } from "../utils/page";
import { atomLevels, relationLevel } from "../utils/pageOrder";
import { pressWithKeys } from "../utils/dragCopy";
import { waitsToSee } from "../utils/pressKeys";
import { pressSelects } from "../utils/pressSelects";
import { relationLevels, useRelationsGoing } from "./besideDrawing";
import { relationLook, useMarks, type Marks } from "./markPresence";
import { useConversationLit } from "./conversationLit";
import { pairMiddles, ThinStrokes, thinStroke, widensAbout } from "./drawnInk";
import { useDrawnLayout, useDrawnZoom } from "./drawnLayoutContext";
import { orbitalDrag, type InHand } from "./orbitalDrag";
import { lineLight } from "./lineLight";
import { polyTriangles } from "./polyTriangles";
import { pressHeld } from "./pressHeld";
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
/** How strongly one on its way from Quick Add shows: as a shape being drawn does (./Shapes2D). */
const PALE = 0.75;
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

/**
 * An orbital as it is shown: how it was laid when it was last drawn, by the document (`as`, what of it changes the way it lies) and on
 * the page; how far from there it is still shown; how far its first phase is the one filled; how strongly it shows; and, caught or let
 * go of a moment ago, the room it took from the label it was on (`clear`), giving way to the one it takes now.
 */
type Shown = { as: Relation; laid: OrbitalLaid; motion: OrbitalMotion; freed: boolean; phase: number; there: number; clear: { was: OrbitalLaid["clear"]; t: number } | null };

/** Whether two states of an orbital are on the same thing: the same atom, the same bond, or the page. */
const sameHold = (a: Relation, b: Relation) => (a.ends.length && b.ends.length ? sameRef(a.ends[0], b.ends[0]) : !a.ends.length && !b.ends.length);

/** The room a label takes from an orbital's lobes, `t` (s) after it was caught by its atom or let go of it: from the one to the other. */
function clearing({ was, t }: NonNullable<Shown["clear"]>, now: OrbitalLaid["clear"]): OrbitalLaid["clear"] {
  const e = easeOut(t / DURATION.move);
  return (u) => (was?.(u) ?? 0) * (1 - e) + (now?.(u) ?? 0) * e;
}

const NO_ORBITALS: readonly Relation[] = [];

export default function Lobes2D() {
  const relations = useEditor((s) => s.relations);
  const draft = useEditor((s) => s.orbitalDraft);
  // (one carried from Quick Add: those it makes move over drawn as they will be with it there, and it over them)
  const orbitals = draft ? orbitalsOf(draft.relations) : relations.length ? orbitalsOf(relations) : NO_ORBITALS;
  const store = useEditorStore();
  useEffect(() => {
    if (!orbitals.length) showOrbitals(store, []);
  }, [store, orbitals]);
  // (those of a structure leaving the page: with it)
  const bonds = useEditor((s) => s.model.bonds);
  const going = useRelationsGoing(bonds);
  const left = going.relations.length ? orbitalsOf(going.relations) : NO_ORBITALS;
  // (those put down, gone or changed by themselves: utils/markPresence. One carried from Quick Add is seen already)
  const carried = useRef(false);
  const marks = useMarks("relation", relations, relationLook, { from: () => (carried.current ? 1 : null), own: () => [ORBITAL_SHADE] });
  useLayoutEffect(() => void (carried.current = !!draft), [draft]);
  return (
    <>
      {orbitals.length > 0 && <Lobes orbitals={orbitals} draft={draft} marks={marks} />}
      {left.length > 0 && <LobesLeaving orbitals={left} bonds={going.bonds} />}
      {marks.gone.map(({ key, item, strength }) => (isOrbital(item) ? <LobeWas key={key} orbital={item} bonds={bonds} strength={strength} /> : null))}
    </>
  );
}

const isOrbital = (r: Relation) => r.kind === "orbital";

/** An orbital gone, or as it was till it was changed, `strength` strong, on its atom or bond still (`LobesLeaving`). */
function LobeWas({ orbital, bonds, strength }: { orbital: Relation; bonds: Parameters<typeof orbitalShapes>[2]; strength: number }) {
  const these = useMemo(() => [orbital], [orbital]);
  return <LobesLeaving orbitals={these} bonds={bonds} at={strength} />;
}

/** The orbitals of the structures leaving the page, as large and as strong as those are drawn: nothing of them takes the pointer. */
function LobesLeaving({ orbitals, bonds, at = 1 }: { orbitals: readonly Relation[]; bonds: Parameters<typeof orbitalShapes>[2]; at?: number }) {
  const { atoms, layout, opts, growing, held, faded } = useDrawnLayout();
  const { camera } = useThree();
  const thin = useMemo(() => new ThinStrokes(), []);
  const dpr = useThree((s) => s.viewport.dpr);
  useFrame(() => thin.at(1 / Math.max((camera as THREE.OrthographicCamera).zoom * dpr, 1e-6)));
  const levelOf = relationLevels(bonds, { growing, held, faded });
  const drawn = useMemo(() => orbitalShapes(orbitals, atoms, bonds, layout, opts, opts.fontPx, NOMINAL_BOND_LENGTH), [orbitals, bonds, atoms, layout, opts]);
  return (
    <group>
      {drawn.map((d, i) => {
        const { k, strength } = levelOf(d.orbital);
        return <LobesInked key={d.orbital.id} d={d} z={Z + i * Z_STEP} ink={opts.bondColor ?? COLORS.bond} width={opts.lineWidthPx * k} thin={thin} strength={strength * at} />;
      })}
    </group>
  );
}

function LobesInked({ d, z, ink, width, thin, strength }: { d: OrbitalDrawn; z: number; ink: string; width: number; thin: ThinStrokes; strength: number }) {
  const made = useLobes(d, width);
  return (
    <group name={`orbital-${d.orbital.id}-leaving`} position={[0, 0, z]}>
      <Inked d={d} made={made} ink={ink} width={width} thin={thin} phase={d.orbital.shape?.swapped ? 0 : 1} there={strength} />
    </group>
  );
}

function Lobes({ orbitals, draft, marks }: { orbitals: readonly Relation[]; draft: OrbitalDraft | null; marks: Marks<Relation> }) {
  const store = useEditorStore();
  const { atoms, bonds, layout, opts, growing, held: unlettered, faded } = useDrawnLayout();
  const { camera, gl, invalidate } = useThree();
  const model = useEditor((s) => s.model);
  const modelBonds = model.bonds;
  // (the level of the page each lies on: utils/pageOrder)
  const lying = atomLevels(model);
  const held = useEditor((s) => s.panHold.active);
  const hovered = useEditor((s) => s.hoveredPush);
  const chosen = useEditor((s) => s.selPushes);
  const litNow = useConversationLit().relations;
  const ink = opts.bondColor ?? COLORS.bond;

  // --- as they are shown: each easing to where it now is --------------------
  const shownBy = useRef(new Map<number, Shown>());
  const [tick, setTick] = useState(0);
  const inHand = useRef<InHand | null>(null);
  /** How the orbital `r`, laid otherwise than it was drawn (`s`), goes there. */
  const goesTo = (r: Relation, s: Shown): OrbitalGoes => {
    const hand = inHand.current;
    const own = r.id === DRAFT_ORBITAL || (!!hand && !hand.dropped && hand.ids.has(r.id));
    if (own) {
      if (!sameHold(s.as, r)) return "spring";
      // (carried over the page, it is where the pointer is)
      if (s.as.shape?.way === r.shape?.way && s.as.shape?.size === r.shape?.size) return "with";
      const free = r.id === DRAFT_ORBITAL ? !!draft?.free : !!hand?.free;
      const freed = s.freed;
      s.freed = free;
      return !free ? "spring" : freed ? "with" : "freed";
    }
    // (those that make room for one in hand; those an Escape puts back)
    if (draft || (hand && !hand.dropped)) return "spring";
    if (hand?.ids.has(r.id) || shownBy.current.has(DRAFT_ORBITAL)) return "glide";
    // (moved by the pointer or the arrow keys, with what moves; else eased, as the drawing goes anywhere)
    return held || pressHeld() || selectionMoving.active || selectionMoving.apart ? "with" : "glide";
  };
  // (one on a structure coming into view: as strong as that is, and as large, by its atom's size)
  const levelOf = useMemo(() => relationLevels(modelBonds, { growing, held: unlettered, faded }), [modelBonds, growing, unlettered, faded]);
  const drawn = useMemo(() => {
    const shown = shownBy.current;
    // (put down from Quick Add: the orbital that was in hand, from where it is shown)
    const carried = draft ? undefined : shown.get(DRAFT_ORBITAL);
    const out = orbitalShapes(orbitals, atoms, modelBonds, layout, opts, opts.fontPx, NOMINAL_BOND_LENGTH, (r, laid) => {
      let s = shown.get(r.id);
      if (!s) {
        s = carried && r === orbitals[orbitals.length - 1] ? { ...carried, freed: false } : { as: r, laid, motion: AT_REST, freed: false, phase: r.shape?.swapped ? 0 : 1, there: r.id === DRAFT_ORBITAL ? 0 : 1, clear: null };
        shown.set(r.id, s);
      }
      if (s.as !== r) {
        const hold = sameHold(s.as, r);
        if (!hold || s.as.shape?.way !== r.shape?.way || s.as.shape?.size !== r.shape?.size || s.as.at?.x !== r.at?.x || s.as.at?.y !== r.at?.y) {
          const goes = goesTo(r, s);
          const to = lyingOf(laid);
          const was = lyingOf(s.laid);
          // (on the same atom or bond, it goes where that goes, and as it goes there)
          const from = !hold || isFree(r) ? was : { ...to, size: was.size, ...(r.shape?.way != null ? { way: was.way } : {}) };
          const { motion, turnedAbout } = orbitalMoved(s.motion, r.shape!.form!, from, to, goes);
          s.motion = motion;
          if (turnedAbout) s.phase = 1 - s.phase;
          if (!hold && (s.laid.clear || laid.clear)) s.clear = { was: s.clear ? clearing(s.clear, s.laid.clear) : s.laid.clear, t: 0 };
        }
        s.as = r;
      }
      s.laid = laid;
      return laidShown(laid, s.motion, s.clear ? clearing(s.clear, laid.clear) : laid.clear);
    });
    const there = new Set(orbitals.map((r) => r.id));
    for (const id of [...shown.keys()]) if (!there.has(id)) shown.delete(id);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tick: a frame of the way; how it goes there is read as it changes
  }, [orbitals, atoms, bonds, modelBonds, layout, opts, tick]);
  useEffect(() => showOrbitals(store, drawn.filter((d) => d.orbital.id !== DRAFT_ORBITAL).map((d) => ({ id: d.orbital.id, points: d.lobes.map((l) => l.middle) }))), [store, drawn]);

  // how far each one's light, shade and handle are in view
  const levels = useRef(new Map<number, { lit: Level; chosen: Level; said: Level }>());
  const [dragging, setDragging] = useState<number | null>(null);
  const thin = useMemo(() => new ThinStrokes(), []);
  const dpr = useThree((s) => s.viewport.dpr);
  useFrame((_, dt) => {
    thin.at(1 / Math.max((camera as THREE.OrthographicCamera).zoom * dpr, 1e-6));
    const d = frameStep(dt);
    let changed = false;
    const toward = (was: number, to: number) => {
      if (was === to) return was;
      changed = true;
      const n = follow(was, to, d, TAU.quick);
      return Math.abs(n - to) < 0.01 ? to : n;
    };
    for (const r of orbitals) {
      const s = shownBy.current.get(r.id);
      if (!s) continue;
      if (s.motion !== AT_REST) {
        s.motion = orbitalFrame(s.motion, d);
        changed = true;
      }
      if (s.clear) {
        const t = s.clear.t + d;
        s.clear = t < DURATION.move ? { ...s.clear, t } : null;
        changed = true;
      }
      s.phase = toward(s.phase, r.shape?.swapped ? 0 : 1);
      s.there = toward(s.there, r.id === DRAFT_ORBITAL ? PALE : 1);
      const l = levels.current.get(r.id) ?? { lit: restingAt(0), chosen: restingAt(0), said: restingAt(0) };
      levels.current.set(r.id, l);
      const goes = [levelStep(l.lit, hovered === r.id || dragging === r.id || chosen.has(r.id) ? 1 : 0, dt), levelStep(l.chosen, chosen.has(r.id) ? 1 : 0, dt), levelStep(l.said, litNow.has(r.id) ? 1 : 0, dt)];
      if (goes.some(Boolean)) changed = true;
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

  /** The drag of the orbital `d` from `from` (./orbitalDrag), lit all the while, and shown on its way by what it has in hand (`goesTo`). */
  const startDrag = (d: OrbitalDrawn, from: P, grip: boolean) =>
    orbitalDrag(store, toWorld, d, from, grip, (h, over) => {
      inHand.current = h;
      setDragging(over ? null : d.orbital.id);
      // (over, once what Escape puts back has been seen to go)
      if (over)
        window.requestAnimationFrame(() => {
          if (inHand.current === h) inHand.current = null;
        });
    });

  const press = (d: OrbitalDrawn, e: { nativeEvent: PointerEvent; stopPropagation: () => void }, grip: boolean) => {
    const ev = e.nativeEvent;
    if (ev.button !== 0) return;
    const s = store.getState();
    // (over an atom or a bond, the press is theirs: a lobe lies under what it is on)
    if (!grip && (s.hovered.atomId != null || s.hovered.bondId != null)) return;
    e.stopPropagation();
    const id = d.orbital.id;
    const from = toWorld(ev.clientX, ev.clientY);
    const free = isFree(d.orbital);
    /** Whether the selection would move without it: selected with more that has a place of its own, it goes with that. */
    const more = () => {
      const st = store.getState();
      return selectionMoves({ ...st, selPushes: new Set([...st.selPushes].filter((x) => x !== id)) });
    };
    const alone = () => store.getState().selectAlone("push", id);
    const toggle = () => store.getState().togglePushSel(id);
    const drag = (mv: PointerEvent) => startDrag(d, from, grip)(mv);
    // (one free on the page, with a key held: as any thing placed there - a copy of it with the copy key, else its own drag, on one axis with Shift)
    if (free && !grip && waitsToSee(ev)) {
      const selected = s.selPushes.has(id);
      pressWithKeys(store, toWorld, ev, { kind: "push", id }, { click: (kind) => (kind === "toggle" ? toggle() : alone()), ...(selected && more() ? {} : { move: drag }) });
      return;
    }
    const several = s.selPushes.has(id) && s.selPushes.size > 1;
    pressSelects(store, toWorld, ev, from, {
      selected: () => store.getState().selPushes.has(id),
      alone,
      toggle,
      drag,
      // (several selected, none of which a drag turns: the view's)
      holdsView: grip || !several || turnable(d.orbital.shape!.form!, free),
      handle: grip,
      ownAlone: () => free && !more(),
      held: { kind: "push", id },
    });
  };

  const handled = hovered != null || dragging != null || [...levels.current.values()].some((l) => l.lit.at > 0);
  const zoom = useDrawnZoom((z) => (handled ? z : 1));
  const handle = HANDLE_PX / Math.max(zoom, 1e-6);
  return (
    <group>
      {drawn.map((d, i) => {
        const seen = levels.current.get(d.orbital.id);
        const l = { lit: seen?.lit.at ?? 0, chosen: seen?.chosen.at ?? 0, said: seen?.said.at ?? 0 };
        const { k, strength: with_ } = levelOf(d.orbital);
        const strength = with_ * (marks.wayIn(d.orbital.id)?.strength ?? 1);
        return (
          <RelationGroup key={d.orbital.id} r={d.orbital} model={model}>
            <LobesOf
              d={d}
              z={Z + i * Z_STEP}
              ink={ink}
              width={opts.lineWidthPx * k}
              thin={thin}
              phase={shownBy.current.get(d.orbital.id)?.phase ?? 1}
              color={marks.paints(d.orbital.id)?.[0].color}
              there={(shownBy.current.get(d.orbital.id)?.there ?? 1) * strength}
              light={Math.max(LIT * Math.max(l.lit, l.said), CHOSEN * l.chosen) * strength}
              chosen={chosen.has(d.orbital.id)}
              // (one in hand over the page is over everything on it, as it will be over what it is put on)
              on={d.orbital.id === DRAFT_ORBITAL && isFree(d.orbital) ? OVER_ALL : atLevel(relationLevel(d.orbital, lying, model))}
              level={l.lit}
              handle={handle}
              onOver={(e) => {
                const s = store.getState();
                // (one in hand from Quick Add goes over the rest, and lights none)
                if (s.orbitalDraft) return;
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
          </RelationGroup>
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
  color,
  there,
  light,
  chosen,
  on,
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
  /** Its first phase's colour, on its way to its own (utils/markPresence). */
  color?: string;
  /** How strongly it shows: whole, or paler on its way from Quick Add, when the pointer takes nothing of it. */
  there: number;
  light: number;
  /** Whether it is selected: its light is over all that covers it, as its handle is. */
  chosen: boolean;
  /** The level of the page it lies on. */
  on: ReturnType<typeof atLevel> | typeof OVER_ALL;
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
      <group position={[0, 0, z]} userData={on}>
        <mesh geometry={made.halo} position={[0, 0, -Z_STEP / 2]} frustumCulled={false} userData={chosen ? OVER_ALL : AS_ITS_OWN} raycast={NO_RAYCAST} visible={light > 0}>
          {/* (the depth it leaves keeps it one shade where the two lobes' light meets, at the atom) */}
          <meshBasicMaterial {...UNDER_INK} color={COLORS.highlight} transparent opacity={light} depthFunc={THREE.LessDepth} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
        <Inked d={d} made={made} ink={ink} width={width} thin={thin} phase={phase} color={color} there={there} />
        {r.id !== DRAFT_ORBITAL && (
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
        )}
      </group>
      {/* (on no level: over everything on the page) */}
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
      halo: geometryOf(joined(edges.map((pts) => lineLight(pts, true, HALO * d.bond)))),
      hit: geometryOf(joined(fills)),
    };
  }, [d, width]);
  useEffect(() => () => [...made.fills, ...made.lines, made.halo, made.hit].forEach((g) => g.dispose()), [made]);
  return made;
}

/** An orbital's fills and lines, `phase` of the way to its first phase filled, as strong as `there` - its first phase in `color`, on its way to its own. */
function Inked({ d, made, ink, width, thin, phase, color, there = 1 }: { d: OrbitalDrawn; made: Made; ink: string; width: number; thin: ThinStrokes; phase: number; color?: string; there?: number }) {
  const r = color ? { ...d.orbital, color } : d.orbital;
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
            <mesh key={`${i}${k}`} name="orbital-fill" geometry={made.fills[i]} frustumCulled={false} raycast={NO_RAYCAST}>
              <meshBasicMaterial color={fill} transparent opacity={share * there} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
            </mesh>
          ) : null,
        ),
      )}
      {made.lines.map((line, i) =>
        there < 1 ? <PaleLine key={`pale${i}`} geometry={line} color={ink} width={width} there={there} /> : <LobeLine key={`line${i}`} geometry={line} color={ink} width={width} thin={thin} />,
      )}
    </>
  );
}

/** Orbitals as they stood, as strong as `there`, nothing to press: what a conversation took away, shown faint till it is kept (./ConversationGone2D); those on a structure that becomes another (./RelationsOnWay). */
export function LobesStill({ drawn, ink, width, there }: { drawn: readonly OrbitalDrawn[]; ink: string; width: number; there?: number }) {
  const thin = useMemo(() => new ThinStrokes(), []);
  const { camera } = useThree();
  const dpr = useThree((s) => s.viewport.dpr);
  useFrame(() => thin.at(1 / Math.max((camera as THREE.OrthographicCamera).zoom * dpr, 1e-6)));
  return (
    <>
      {drawn.map((d, i) => (
        <group key={d.orbital.id} position={[0, 0, Z + i * Z_STEP]}>
          <Still d={d} ink={ink} width={width} thin={thin} there={there} />
        </group>
      ))}
    </>
  );
}

function Still({ d, ink, width, thin, there }: { d: OrbitalDrawn; ink: string; width: number; thin: ThinStrokes; there?: number }) {
  return <Inked d={d} made={useLobes(d, width)} ink={ink} width={width} thin={thin} phase={d.orbital.shape?.swapped ? 0 : 1} there={there} />;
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


/** The line of a lobe not there whole yet: as `LobeLine` draws it, as strong as `there`. */
function PaleLine({ geometry, color, width, there }: { geometry: THREE.BufferGeometry; color: string; width: number; there: number }) {
  const material = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ camera, viewport }) => {
    if (material.current) thinStroke(material.current, width, 1 / Math.max((camera as THREE.OrthographicCamera).zoom * viewport.dpr, 1e-6), there);
  });
  const made = useCallback((m: THREE.MeshBasicMaterial | null) => {
    if (m) widensAbout(m);
    material.current = m;
  }, []);
  return (
    <mesh geometry={geometry} position={[0, 0, Z_STEP / 4]} frustumCulled={false} raycast={NO_RAYCAST}>
      <meshBasicMaterial ref={made} color={color} transparent opacity={0} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
}
