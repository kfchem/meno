/**
 * The edges of a table's columns (docs/EDITOR-2D.md, *A table*), each at its column's far side: one is seen only while the pointer is on
 * it, or has it in the hand. Dragged, its column is as wide as to there (utils/tableEdge); double-clicked, as wide as its cells again.
 */
import * as THREE from "three";
import { useEffect, useMemo, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import { wordsLabelSet, type Words } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { columnGap, tableLaid, type WordsGrid } from "../../../../lib/chem/tableWords";
import { asksForMenu, IS_MAC } from "../../../../lib/doc/shortcuts";
import { COLORS } from "../../../theme/colors";
import { holdCursor } from "../../../theme/cursors";
import { levelStep, restingAt } from "./ringTiming";
import { DOUBLE_CLICK_MS, MOV_PX } from "../constants";
import { OVER_ALL } from "../pageGl/levels";
import { useEditorStore } from "../store";
import { pageLength, reachAt } from "../utils/pageScale";
import { columnDrag, columnFits } from "../utils/tableEdge";
import { useDrawnLayout, useDrawnZoom } from "./drawnLayoutContext";
import { NO_RAYCAST, SQUARE, UNSEEN, usePartFrame } from "./partFrames";
import { ROUND, roundLight } from "./roundLight";

/** An edge of words, taken hold of to make them wider or narrower: how wide it is seen, on the page in page pixels, and held, on the screen in pixels. */
export const EDGE_PX = 3;
export const EDGE_HOLD_PX = 10;
/** How strongly it is seen. */
export const EDGE_STRENGTH = 0.7;

type Pt = { x: number; y: number };
/** What a press on an edge of words, or of a table's column, does by itself: its drag, from the move that made the press one - and a click, where it has more to do with it than the words' own. All else of the press is theirs. */
export type EdgePress = { drag: (first: PointerEvent) => void; click?: () => void };

export function TableEdges2D({
  c,
  fs,
  halfW,
  halfH,
  margin,
  active,
  toWorld,
  onResizing,
  onPointer,
  onPress,
  gone,
  typed,
}: {
  c: Words & { id: number; grid: WordsGrid };
  fs: number;
  halfW: number;
  halfH: number;
  margin: number;
  /** Whether the pointer is on the table, or has one of them in the hand: they are taken hold of only then. */
  active: boolean;
  toWorld: (cx: number, cy: number) => Pt;
  onResizing: (on: boolean) => void;
  /** The pointer come onto an edge, or gone from it. */
  onPointer: (on: boolean) => void;
  /** A press on an edge: the table's own, but for its drag and its click. None while the table is written: the press is the edge's alone. */
  onPress?: (e: { nativeEvent: PointerEvent; stopPropagation: () => void }, grip: EdgePress) => void;
  /** Told once none is seen, the pointer off the table. */
  gone?: () => void;
  /** Whether `c` is as it is being written, not kept yet. */
  typed?: boolean;
}) {
  const store = useEditorStore();
  const { opts } = useDrawnLayout();
  const invalidate = useThree((st) => st.invalidate);
  const zoom = useDrawnZoom();
  const { xs } = tableLaid(c, fs, wordsLabelSet(c, labelSetOf(opts)));
  const columns = xs.length - 1;
  // (the column whose edge the pointer is on - not seen where its column has just been let fit, the edge gone from under the pointer -, and the one in the hand)
  const [on, setOn] = useState<{ k: number; seen: boolean } | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const lit = held ?? (on?.seen ? on.k : null);
  // (a press on an edge takes the pointer from the table until it moves: the edge is there still for a second click)
  const live = active || on != null;
  const inks = useMemo(() => Array.from({ length: columns }, () => roundLight(new THREE.MeshBasicMaterial({ color: COLORS.highlight, transparent: true, opacity: 0, visible: false, depthTest: false, depthWrite: false, toneMapped: false }))), [columns]);
  useEffect(() => () => inks.forEach((m) => m.dispose()), [inks]);
  const levels = useMemo(() => inks.map(() => restingAt(0)), [inks]);
  useEffect(() => invalidate(), [lit, live, invalidate]);
  usePartFrame((_, dt) => {
    let moving = false;
    inks.forEach((m, k) => {
      if (!levelStep(levels[k], k === lit ? EDGE_STRENGTH : 0, dt)) return;
      m.opacity = levels[k].at;
      m.visible = m.opacity > 0;
      moving = true;
    });
    if (moving) invalidate();
    else if (!live && lit == null) gone?.();
  });
  // (gone, the pointer off the table: no longer under it)
  useEffect(() => () => onPointer(false), [live, onPointer]);
  // (an edge clicked, and when: clicked again soon, its column fits)
  const clicked = useRef<{ k: number; t: number } | null>(null);
  /** Whether a click on edge `k` is the second of two: its column fits then. */
  const clickedTwice = (k: number) => {
    const t = performance.now();
    const twice = clicked.current?.k === k && t - clicked.current.t < DOUBLE_CLICK_MS;
    clicked.current = twice ? null : { k, t };
    if (twice) {
      setOn({ k, seen: false });
      columnFits(store, c.id, k);
    }
    return twice;
  };
  /** Edge `k` taken hold of at the press `e` - or at the move `first` that made it a drag, the press till then the table's. */
  const press = (k: number, e: PointerEvent, first?: PointerEvent) => {
    const from = { x: e.clientX, y: e.clientY };
    const drag = columnDrag(store, c.id, k, toWorld, from, typed ? { text: c.text, marks: c.marks && [...c.marks] } : undefined);
    if (!drag) return;
    store.getState().beginPanHold(e.pointerId);
    onResizing(true);
    setHeld(k);
    const letCursorGo = holdCursor("sideways");
    let moved = first != null;
    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < MOV_PX) return;
      moved = true;
      drag.step(ev);
    };
    const onUp = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      letCursorGo();
      drag.end();
      const s = store.getState();
      s.endPanHold(ev.pointerId);
      s.suppressDoubleClick(DOUBLE_CLICK_MS);
      setHeld(null);
      onResizing(false);
      if (moved) clicked.current = null;
      else clickedTwice(k);
    };
    if (first) drag.step(first);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
  };
  // (held as far on the screen at any zoom, but never over the words on either side)
  const reach = Math.min(reachAt(EDGE_HOLD_PX, zoom, pageLength(EDGE_PX)), columnGap(fs));
  return (
    <>
      {inks.map((ink, k) => (
        <group key={k} position={[xs[k + 1] - halfW, 0, 0.001]} userData={OVER_ALL}>
          {live && (
            <mesh
              args={[SQUARE, UNSEEN]}
              scale={[reach, 2 * (halfH + margin), 1]}
              onPointerOver={() => onPointer(true)}
              onPointerMove={() => setOn((o) => (o?.k === k && o.seen ? o : { k, seen: true }))}
              onPointerOut={() => {
                setOn(null);
                onPointer(false);
              }}
              onPointerDown={(e) => {
                if (onPress) return onPress(e, { drag: (first) => press(k, e.nativeEvent, first), click: () => void (clickedTwice(k) || store.getState().selectAlone("caption", c.id)) });
                if (e.nativeEvent.button !== 0 || asksForMenu(e.nativeEvent, IS_MAC)) return;
                e.stopPropagation();
                press(k, e.nativeEvent);
              }}
            />
          )}
          <mesh args={[ROUND, ink]} renderOrder={6} scale={[pageLength(EDGE_PX), 2 * halfH, 1]} raycast={NO_RAYCAST} />
        </group>
      ))}
    </>
  );
}
