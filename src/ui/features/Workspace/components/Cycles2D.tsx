import * as THREE from "three";
import { holdsWith, longPressMs } from "../longPress";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { styleOf } from "../../../../lib/chem/style";
import { cycleArrows, endKey, GAP_MOST, inkDistance, type Cycle } from "../../../../lib/chem/cycle";
import { useEditor, useEditorStore } from "../store";
import { pageAt } from "../utils/page";
import { pageLength, reachAt } from "../utils/pageScale";
import { dragSelection } from "../utils/dragSelection";
import { pressWithKeys } from "../utils/dragCopy";
import { waitsToSee } from "../utils/pressKeys";
import { carriedByCycle, CycleChange, CycleEase, cyclePointed, cycleThings, membersOn, thingKey, wordsFollowing, wordsOfBranches } from "../utils/cycles";
import { DOUBLE_CLICK_MS } from "../constants";
import { COLORS } from "../../../theme/colors";
import { frameStep } from "../../../theme/motion";
import { levelStep, restingAt } from "./ringTiming";
import ReactionArrow2D from "./ReactionArrow2D";
import { useDrawnZoom } from "./drawnLayoutContext";
import { holdLight, holdOrMove } from "../utils/holdPress";
import { pressMovedUnder } from "./viewGoal";
import { useMarksApart, useMarkWay, type MarkWays } from "./markPresence";
import { placeBetween, type MarkPlace } from "../utils/markPresence";
import { ThingGroup } from "../presenting/AwayGroup";
import { AS_ITS_OWN, atLevel, OVER_ALL, UNDER_INK } from "../pageGl/levels";

type Pt = { x: number; y: number };

/** Where cycles lie: with the arrows (0), under the drawing's labels. */
const Z = 0.004;
/** How far off its line a press still takes a cycle, in screen pixels, and its light along it reaches, in page pixels; its handle's radius, in page pixels (a press taking it from as far on the screen). */
const EDGE_PX = 6;
const HANDLE_PX = 5;
/** How far a press may move and still be a click, in pixels. */
const CLICK_PX = 4;
/** Where a cycle's handle is, round it: its lower right. */
const HANDLE_AT = -Math.PI / 4;

/**
 * The catalytic cycles on the page (lib/chem/cycle; docs/EDITOR-2D.md,
 * *Catalytic cycles*): each drawn as its arrows - the stretches between what
 * lies on it, and its arrows coming in and going out - in the drawing
 * style's reaction arrows' look. A click on its line selects it; Ctrl (⌘)
 * and a click adds it to the selection or takes it out; the copy key and a
 * drag drags a copy; held still a moment there, it is taken hold of;
 * selected, a drag moves it with all
 * that lies on it, and its handle sizes it, what lies on it kept on its line;
 * a handle at each end of its arrows sets how far that end stops short of
 * what it points at (its menu gives it back the cycle's own).
 */
/** How a cycle looks (utils/markPresence): one put down or taken off comes and goes, and one given another colour goes over to it; its own changes it eases by itself (`CycleChange`). */
const lookOf = (c: Cycle) => ({ form: "", colour: c.color ?? "", paints: [c.color ?? ""] });
/** Where a cycle lies and how large it is: gone over to by itself, with what lies on it, where no hand sizes it; moved whole, its group goes (utils/thingWays). */
type Placed = { x: number; y: number; r: number };
const PLACE: MarkPlace<Cycle, Placed> = {
  of: ({ x, y, r }) => ({ x, y, r }),
  between: placeBetween,
  put: (c, at) => ({ ...c, ...at }),
  moved: (a, b) => (a.r === b.r ? { x: b.x - a.x, y: b.y - a.y } : null),
  shifted: (p, by) => ({ ...p, x: p.x + by.x, y: p.y + by.y }),
};

export default function Cycles2D() {
  const cycles = useEditor((s) => s.cycles);
  const model = useEditor((s) => s.model);
  const captions = useEditor((s) => s.captions);
  const docStyle = useEditor((s) => s.docStyle);
  const sel = useEditor((s) => s.selCycles);
  const hovered = useEditor((s) => s.hoveredCycle);
  const camera = useThree((st) => st.camera);
  const gl = useThree((st) => st.gl);
  const zoom = useDrawnZoom((z) => z);
  // (what lies about them, the same as long as it does: a cycle changed, and nothing on any, is no other's to draw again)
  const about = useMemo(() => cycleThings(model, captions, styleOf(docStyle), cycles), [model, captions, docStyle, cycles]);
  const word = useMemo(() => JSON.stringify(about), [about]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- word: as `about` says otherwise than it did
  const things = useMemo(() => about, [word]);
  const toWorld = useCallback(
    (cx: number, cy: number): Pt => {
      const rect = gl.domElement.getBoundingClientRect();
      const p = pageAt(((cx - rect.left) / rect.width) * 2 - 1, -(((cy - rect.top) / rect.height) * 2 - 1), camera);
      return { x: p.x, y: p.y };
    },
    [gl, camera],
  );
  const { ways, gone: left } = useMarksApart("cycle", cycles, lookOf, { own: () => [styleOf(docStyle).bondColor ?? "black"] }, PLACE);
  // (one taken off drawn on by what drew it, by the same key: as it was, what lay on it gone or not)
  const drawn = [...cycles.map((c) => ({ c, gone: undefined })), ...left.map((g) => ({ c: g.item, gone: g.key }))];
  return (
    <group>
      {drawn.map(({ c, gone }) => (
        <ThingGroup key={c.id} thing={`cycle:${c.id}`}>
          <CycleItem c={c} ways={ways} goneBy={gone} things={things} selected={!gone && sel.has(c.id)} hovered={!gone && hovered === c.id} zoom={zoom} toWorld={toWorld} />
        </ThingGroup>
      ))}
    </group>
  );
}

// (drawn again only as it changes, or on its way: one given another size leaves the others as they were)
const CycleItem = memo(function CycleItem({ c, ways, goneBy, things, selected, hovered, zoom, toWorld }: { c: Cycle; /** The cycles on their way: where each is drawn, and how strong. */ ways: MarkWays<Cycle, Placed>; /** Off the page, going, by this key: nothing of it takes the pointer. */ goneBy?: string; things: ReturnType<typeof cycleThings>; selected: boolean; hovered: boolean; zoom: number; toWorld: (cx: number, cy: number) => Pt }) {
  const way = useMarkWay(ways, c, goneBy);
  const { at, strength, paints } = way ?? { at: c, strength: 0, paints: null };
  const gone = goneBy != null;
  const store = useEditorStore();
  const invalidate = useThree((st) => st.invalidate);
  const camera = useThree((st) => st.camera);
  // (what is on it, eased: the circle opens round what comes on and closes after what goes off)
  const members = useMemo(() => membersOn(c, things).map((m) => ({ ...m, key: thingKey(things[m.index]) })), [c, things]);
  const last = useRef(members);
  if (!gone) last.current = members;
  const now = last.current;
  const ease = useRef(new CycleEase());
  ease.current.take(now);
  // (and the cycle's own changes: turned round, an arrow coming in or going out put there or taken away)
  const change = useRef(new CycleChange());
  change.current.take(c);
  // (its light, more of it selected than under the pointer, and its handles: they come and go as every light of a selection does)
  const light = useRef(restingAt(0));
  const grips = useRef(restingAt(0));
  useEffect(() => invalidate(), [selected, hovered, invalidate]);
  const [, setStep] = useState(0);
  useFrame((_, dt) => {
    const d = frameStep(dt);
    const moving = [ease.current.step(d), change.current.step(d), levelStep(light.current, selected ? 0.35 : hovered ? 0.18 : 0, dt), levelStep(grips.current, selected ? 1 : 0, dt)];
    if (!moving.some(Boolean)) return;
    setStep((n) => n + 1);
    invalidate();
  });
  const arrows = cycleArrows(at, [], NOMINAL_BOND_LENGTH, ease.current.members(), change.current.motion());
  // (a press taken as far off its line on the screen at any zoom; its light along it and its handles as large on the page at every zoom)
  const slack = EDGE_PX / Math.max(zoom, 1e-6);
  const litWide = pageLength(EDGE_PX);
  const handle = pageLength(HANDLE_PX);
  const reach = reachAt(HANDLE_PX, zoom, handle);
  const hp = { x: at.x + at.r * Math.cos(HANDLE_AT), y: at.y + at.r * Math.sin(HANDLE_AT) };
  // (what is drawn on the page over it is pressed, not it)
  const drawingHas = () => {
    const st = store.getState();
    return st.hovered.atomId != null || st.hovered.bondId != null || st.hoveredArrow != null || st.hoveredCaption != null || st.hoveredShape != null;
  };
  const onLine = (p: Pt) => Math.abs(Math.hypot(p.x - c.x, p.y - c.y) - c.r) <= slack;
  const onMove = (e: { point: THREE.Vector3; stopPropagation: () => void }) => {
    const st = store.getState();
    const p = { x: e.point.x, y: e.point.y };
    if (!drawingHas() && onLine(p)) {
      e.stopPropagation();
      cyclePointed.id = c.id;
      cyclePointed.angle = Math.atan2(p.y - c.y, p.x - c.x);
      st.setHoveredCycle(c.id);
    } else if (st.hoveredCycle === c.id) st.setHoveredCycle(null);
  };
  const out = () => {
    if (store.getState().hoveredCycle === c.id) store.getState().setHoveredCycle(null);
  };
  const ended = (u: PointerEvent) => {
    const s2 = store.getState();
    s2.endPanHold(u.pointerId);
    s2.suppressDoubleClick(DOUBLE_CLICK_MS);
  };
  /** The selection dragged from the press `ev` - from the move `first` on, where one is already under way. */
  const drag = (ev: PointerEvent, first?: PointerEvent) => {
    store.getState().beginPanHold(ev.pointerId);
    dragSelection(store, toWorld, { x: ev.clientX, y: ev.clientY }, ended, first ? { first } : undefined);
  };
  /**
   * A press on it selected: dragged, the selection moves; held still, it is taken hold of with what lies on it - or the
   * selection kept, all of that in it (utils/holdPress); a click leaves the selection as it is.
   */
  const move = (ev: PointerEvent) => {
    store.getState().beginPanHold(ev.pointerId);
    holdOrMove(store, toWorld, ev, { kind: "cycle", id: c.id }, { moved: (m) => drag(ev, m), click: ended }, { still: () => !pressMovedUnder(camera) });
  };
  const onDown = (e: { nativeEvent: PointerEvent; point: THREE.Vector3; stopPropagation: () => void }) => {
    const ev = e.nativeEvent;
    if (ev.button !== 0 || drawingHas() || !onLine({ x: e.point.x, y: e.point.y })) return;
    e.stopPropagation();
    const st = store.getState();
    // (Ctrl or ⌘, Shift or the copy key held: a click as the button comes up - added or taken out, or as with no key - and a drag a
    //  move kept on one axis with Shift, or of a copy with the copy key - of it with what lies on it, or of the selection it is in:
    //  utils/pressKeys, utils/dragCopy - as for any other thing selected)
    if (waitsToSee(ev)) {
      pressWithKeys(store, toWorld, ev, { kind: "cycle", id: c.id }, {
        click: (kind) => {
          const sk = store.getState();
          if (kind === "toggle") sk.toggleCycleSel(c.id);
          else if (!sk.selCycles.has(c.id)) {
            sk.clearSel();
            sk.selectCycles([c.id]);
          }
          sk.suppressDoubleClick(DOUBLE_CLICK_MS);
        },
      });
      return;
    }
    // selected: a drag moves it, with what lies on it
    if (st.selCycles.has(c.id)) return move(ev);
    // else a click selects it; held still a moment, it is taken hold of; a drag moves the view
    const from = { x: ev.clientX, y: ev.clientY };
    let moved = false;
    // (taken with what lies on it - the selection kept where all of that is in it: utils/smartSelect - lit as it is held; none with
    //  a key held)
    const holds = holdsWith(ev);
    const unlight = holds ? holdLight(store, toWorld, ev, { kind: "cycle", id: c.id }) : () => {};
    const hold = holds
      ? window.setTimeout(() => {
          stop();
          if (pressMovedUnder(camera)) return;
          store.getState().holdSelect({ kind: "cycle", id: c.id });
          drag(ev);
        }, longPressMs())
      : undefined;
    const onMoveDrag = (mv: PointerEvent) => {
      if (moved || Math.hypot(mv.clientX - from.x, mv.clientY - from.y) < CLICK_PX) return;
      moved = true;
      window.clearTimeout(hold);
      unlight();
    };
    const onUp = (u: PointerEvent) => {
      stop();
      window.clearTimeout(hold);
      if (moved) return;
      const s2 = store.getState();
      s2.clearSel();
      s2.selectCycles([c.id]);
      s2.suppressDoubleClick(DOUBLE_CLICK_MS);
      void u;
    };
    const stop = () => {
      unlight();
      window.removeEventListener("pointermove", onMoveDrag);
      window.removeEventListener("pointerup", onUp, true);
    };
    window.addEventListener("pointermove", onMoveDrag);
    window.addEventListener("pointerup", onUp, true);
  };
  /** Its handle dragged: its radius where the pointer is, what lies on it moved out or in with the line, as one step. */
  const onHandle = (e: { nativeEvent: PointerEvent; stopPropagation: () => void }) => {
    const ev = e.nativeEvent;
    if (ev.button !== 0) return;
    e.stopPropagation();
    const st = store.getState();
    st.beginPanHold(ev.pointerId);
    const here = cycleThings(st.model, st.captions, styleOf(st.docStyle), [c]);
    const carried = carriedByCycle(c, here);
    const atoms = st.model.atoms.filter((a) => carried.atoms.includes(a.id)).map((a) => ({ id: a.id, x: a.x, y: a.y }));
    const words = st.captions.filter((w) => carried.captions.includes(w.id)).map((w) => ({ id: w.id, x: w.x, y: w.y }));
    // (the words of its arrows going where the arrows go, by the one rule a turn has too - any move by hand kept: `wordsFollowing`)
    const own = wordsOfBranches(c, here);
    const byArrow = (c.branches ?? []).flatMap((b, i) => {
      const t = here.find((x) => x.caption != null && x.caption === own[i]);
      const w = t && st.captions.find((x) => x.id === t.caption);
      return t && w ? [{ id: w.id, b, at: { x: w.x, y: w.y }, half: { w: (t.box.x1 - t.box.x0) / 2, h: (t.box.y1 - t.box.y0) / 2 } }] : [];
    });
    const arrowWords = new Set(byArrow.map((w) => w.id));
    // (each structure, or other words, moved as its middle is - out along the line from the cycle's middle)
    const groups = here.filter((t) => (t.atoms ? t.atoms.some((id) => carried.atoms.includes(id)) : carried.captions.includes(t.caption!) && !arrowWords.has(t.caption!)));
    const gesture = `cycle-size-${performance.now()}`;
    const onMoveDrag = (mv: PointerEvent) => {
      const p = toWorld(mv.clientX, mv.clientY);
      const r = Math.max(NOMINAL_BOND_LENGTH, Math.hypot(p.x - c.x, p.y - c.y));
      const k = r / c.r;
      const shift = new Map<string, Pt>();
      for (const g of groups) {
        const m = { x: (g.box.x0 + g.box.x1) / 2, y: (g.box.y0 + g.box.y1) / 2 };
        const d = { x: (m.x - c.x) * (k - 1), y: (m.y - c.y) * (k - 1) };
        if (g.atoms) for (const id of g.atoms) shift.set(`a${id}`, d);
        else shift.set(`c${g.caption}`, d);
      }
      const sized = { ...c, r };
      for (const w of byArrow) {
        const to = wordsFollowing(c, sized, w.b, w.half, w.at);
        shift.set(`c${w.id}`, { x: to.x - w.at.x, y: to.y - w.at.y });
      }
      store.getState().moveAtoms(
        atoms.map((a) => ({ id: a.id, x: a.x + (shift.get(`a${a.id}`)?.x ?? 0), y: a.y + (shift.get(`a${a.id}`)?.y ?? 0) })),
        gesture,
        {
          captions: words.map((w) => ({ id: w.id, x: w.x + (shift.get(`c${w.id}`)?.x ?? 0), y: w.y + (shift.get(`c${w.id}`)?.y ?? 0) })),
          cycles: [{ id: c.id, x: c.x, y: c.y, r }],
        },
      );
    };
    const onUp = (u: PointerEvent) => {
      window.removeEventListener("pointermove", onMoveDrag);
      window.removeEventListener("pointerup", onUp, true);
      const s2 = store.getState();
      s2.endPanHold(u.pointerId);
      s2.suppressDoubleClick(DOUBLE_CLICK_MS);
    };
    window.addEventListener("pointermove", onMoveDrag);
    window.addEventListener("pointerup", onUp, true);
  };
  // (each end of its arrows, while it is selected: where it is, and what it stops short of)
  const endsNow = selected
    ? ease.current.members().flatMap((m) => {
        const t = things[m.index];
        if (m.passing || !t?.ink) return [];
        return (["lo", "hi"] as const).map((side) => ({ key: endKey(thingKey(t), side), side, angle: m.angle, ink: t.ink!, at: m.angle + (side === "hi" ? m.hi : -m.lo) }));
      })
    : [];
  /** An end's handle pressed: dragged, that end's gap where the pointer has taken it - back from what it points at, or nearer - as one step. */
  const onEnd = (e: { nativeEvent: PointerEvent; stopPropagation: () => void }, end: (typeof ends)[number]) => {
    const ev = e.nativeEvent;
    if (ev.button !== 0) return;
    e.stopPropagation();
    const st = store.getState();
    const at = performance.now();
    st.beginPanHold(ev.pointerId);
    const from = { x: ev.clientX, y: ev.clientY };
    const gesture = `cycle-end-${at}`;
    const s = end.side === "hi" ? 1 : -1;
    const onMoveDrag = (mv: PointerEvent) => {
      if (Math.hypot(mv.clientX - from.x, mv.clientY - from.y) < CLICK_PX) return;
      const p = toWorld(mv.clientX, mv.clientY);
      const a = Math.atan2(p.y - c.y, p.x - c.x);
      // (how far round from the middle of what it stops short of, on its own side: none, past the middle)
      const off = Math.atan2(Math.sin(a - end.angle), Math.cos(a - end.angle)) * s;
      const q = { x: c.x + c.r * Math.cos(a), y: c.y + c.r * Math.sin(a) };
      const gap = off <= 0 ? 0 : Math.min(GAP_MOST, inkDistance(q, end.ink) / NOMINAL_BOND_LENGTH);
      store.getState().updateCycle(c.id, { ends: { [end.key]: gap } }, gesture);
    };
    const onUp = (u: PointerEvent) => {
      window.removeEventListener("pointermove", onMoveDrag);
      window.removeEventListener("pointerup", onUp, true);
      const s2 = store.getState();
      s2.endPanHold(u.pointerId);
      s2.suppressDoubleClick(DOUBLE_CLICK_MS);
    };
    window.addEventListener("pointermove", onMoveDrag);
    window.addEventListener("pointerup", onUp, true);
  };
  // (let go of: the handles as they were, going, no press taken by them)
  const lastEnds = useRef(endsNow);
  if (selected) lastEnds.current = endsNow;
  const lit = light.current.at;
  const grip = grips.current.at;
  const ends = grip > 0 ? lastEnds.current : endsNow;
  if (!way) return null;
  return (
    <group position={[0, 0, Z]} userData={atLevel(c.level)}>
      {arrows.map((a, i) => {
        const dx = (Math.cos(a.angle) * a.length) / 2;
        const dy = (Math.sin(a.angle) * a.length) / 2;
        return <ReactionArrow2D key={i} x1={a.x - dx} y1={a.y - dy} x2={a.x + dx} y2={a.y + dy} form={a} color={paints?.[0].color ?? a.color} headScale={a.headScale} strength={strength} />;
      })}
      {/* (lit along its line under the pointer, and more while it is selected) */}
      {lit > 0 && (
        <mesh position={[c.x, c.y, -0.001]} userData={selected ? OVER_ALL : AS_ITS_OWN}>
          <ringGeometry args={[Math.max(0, c.r - litWide * 0.7), c.r + litWide * 0.7, 128]} />
          <meshBasicMaterial {...UNDER_INK} color={COLORS.highlight} transparent opacity={lit * strength} depthTest={false} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      {/* (what takes a press on its line: unseen) */}
      {!gone && <mesh position={[c.x, c.y, 0.001]} userData={{ takes: onLine }} onPointerMove={onMove} onPointerOut={out} onPointerDown={onDown}>
        <ringGeometry args={[Math.max(0, c.r - slack), c.r + slack, 128]} />
        <meshBasicMaterial transparent opacity={0} depthTest={false} depthWrite={false} />
      </mesh>}
      {ends.map((end) => (
        <group key={end.key} position={[c.x + c.r * Math.cos(end.at), c.y + c.r * Math.sin(end.at), 0.002]} userData={OVER_ALL} onPointerDown={selected ? (e) => onEnd(e, end) : undefined}>
          {/* (what a press takes: the hand's reach on the screen, unseen) */}
          <mesh>
            <circleGeometry args={[reach * 0.8, 20]} />
            <meshBasicMaterial transparent opacity={0} depthTest={false} depthWrite={false} />
          </mesh>
          <mesh>
            <circleGeometry args={[handle * 0.8, 20]} />
            <meshBasicMaterial transparent opacity={grip} color={COLORS.highlight} depthTest={false} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {(selected || grip > 0) && (
        <group position={[hp.x, hp.y, 0.002]} userData={OVER_ALL} onPointerDown={selected ? onHandle : undefined}>
          {/* (what a press takes: the hand's reach on the screen, unseen) */}
          <mesh>
            <circleGeometry args={[reach, 24]} />
            <meshBasicMaterial transparent opacity={0} depthTest={false} depthWrite={false} />
          </mesh>
          <mesh>
            <circleGeometry args={[handle, 24]} />
            <meshBasicMaterial transparent opacity={grip} color="#ffffff" depthTest={false} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0, 0.0005]}>
            <ringGeometry args={[handle * 0.75, handle, 24]} />
            <meshBasicMaterial transparent opacity={grip} color={COLORS.highlight} depthTest={false} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      )}
    </group>
  );
});
