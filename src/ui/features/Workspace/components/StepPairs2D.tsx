/**
 * What becomes what in the talk, on the page while the column lists its steps (docs/PRESENTING.md, *One thing becoming another*): a
 * dashed line from each thing to the one it becomes, from edge to edge, brighter with either of the two selected. Never in a
 * talk, a picture of the page or a print.
 *
 * And a thing waiting for the one it becomes (*Morph into*, with it alone selected): the line follows the pointer from it, and comes
 * to the edge of the thing under it that it can be paired with - what is lit there, else what the pointer is within the box of; a
 * click there pairs them. A click on nothing, Escape, or anything else done lets it go.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { writeCursor } from "../../../theme/cursors";
import { TAU, follow, frameStep } from "../../../theme/motion";
import { DOUBLE_CLICK_MS } from "../constants";
import { canBecome } from "../presenting/pairs";
import { talkOf } from "../presenting/printFrames";
import { thingKeys } from "../presenting/slideSteps";
import { lineBetween, pairLines } from "../presenting/stepMarks";
import { boxOfThing, thingLit, thingUnderPointer } from "../presenting/stepThings";
import { useEditor, useEditorStore } from "../store";
import type { EditorState, Thing } from "../store/types";
import { useDrawingStyle } from "../useDrawingStyle";
import type { Box } from "../utils/extent";
import { pageAt } from "../utils/page";
import { JOIN, Join } from "./joinLine";
import { usePartFrame } from "./slideNumber";
import { useHost } from "../../../../lib/page/host";
import { heardAt } from "../../../page";

/** How much of a line is seen with either of its two selected. */
const LIT = 0.95;
/** How far from a thing's box the pointer is on it still, in px: a line is no wider than it is drawn. */
const NEAR_PX = 4;

type Pt = { x: number; y: number };

/** (`page`: what of the store the lines are worked out from - ./StepMarks2D) */
export default function StepPairs2D({ page, opacity }: { page: readonly unknown[]; opacity: () => number }) {
  const store = useEditorStore();
  const style = useDrawingStyle();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- (`page` is what of the store it reads)
  const lines = useMemo(() => pairLines(store.getState(), style), [page, store, style]);
  const litNow = useEditor((s) => (lines.length ? lines.filter((l) => l.things.some(thingLit(s))).map((l) => l.key).join(" ") : ""));
  const lit = useMemo(() => new Set(litNow.split(" ")), [litNow]);
  const rest = useCallback(() => JOIN * opacity(), [opacity]);
  const bright = useCallback(() => LIT * opacity(), [opacity]);
  return (
    <>
      {lines.map((l) => (
        <Join key={l.key} from={l.from} to={l.to} h={l.h} opacity={lit.has(l.key) ? bright : rest} />
      ))}
      <Waiting opacity={opacity} />
    </>
  );
}

/** The line from the thing that waits to the pointer, or to the one under it. */
function Waiting({ opacity }: { opacity: () => number }) {
  const host = useHost();
  const store = useEditorStore();
  const from = useEditor((s) => s.morphFrom);
  const { gl, camera, size, invalidate } = useThree();
  const [line, setLine] = useState<{ from: Pt; to: Pt; h: number } | null>(null);
  const shown = useRef(0);

  useEffect(() => {
    if (!from) return;
    const el = gl.domElement;
    const was = store.getState();
    const zoom = (camera as THREE.OrthographicCamera).zoom || 1;
    const [w, h] = [size.width / 2 / zoom, size.height / 2 / zoom];
    const view: Box = { x0: camera.position.x - w, x1: camera.position.x + w - was.cover / zoom, y0: camera.position.y - h, y1: camera.position.y + h };
    const own = boxOfThing(was, from);
    const can = canBecome(was, from, view);
    if (!own || !can.length) return was.dropMorph();
    const height = Math.min(...talkOf(was.slides).map((s) => s.h));
    const over = (e: Event) => heardAt(e) === el;
    const toWorld = (e: PointerEvent): Pt => {
      const r = el.getBoundingClientRect();
      const p = pageAt(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1), camera);
      return { x: p.x, y: p.y };
    };
    const keyOf = thingKeys(was.model);
    const litKey = (s: EditorState) => {
      const lit = thingUnderPointer(s);
      return lit && keyOf(lit);
    };
    const byKey = new Map(can.map((c) => [keyOf(c.thing), c]));
    // (what is lit is what a click takes: an atom at a structure's edge is lit a little way outside its box; else, of several boxes one
    //  over another, the smallest)
    const under = (p: Pt): { thing: Thing; box: Box } | null => {
      const lit = byKey.get(litKey(store.getState()) ?? "");
      if (lit) return lit;
      const area = (b: Box) => (b.x1 - b.x0) * (b.y1 - b.y0);
      const by = NEAR_PX / zoom;
      const on = can.filter(({ box: b }) => p.x >= b.x0 - by && p.x <= b.x1 + by && p.y >= b.y0 - by && p.y <= b.y1 + by);
      return on.length ? on.reduce((a, b) => (area(b.box) < area(a.box) ? b : a)) : null;
    };
    let at: Pt | null = null;
    const aim = (p: Pt) => {
      const b = under(p);
      setLine((l) => {
        const next = lineBetween(own, b?.box ?? { x0: p.x, x1: p.x, y0: p.y, y1: p.y });
        return next ? { ...next, h: height } : l && { ...l, to: l.from };
      });
    };
    const onMove = (e: PointerEvent) => {
      if (over(e)) aim((at = toWorld(e)));
    };
    const letGo = () => store.getState().dropMorph();
    // (the click, and the menu, that end the press are its too)
    const swallow = (e: Event) => {
      e.stopPropagation();
      e.preventDefault();
    };
    const onDown = (e: PointerEvent) => {
      if (!over(e)) return letGo();
      swallow(e);
      const ends = ["pointerup", "click", "contextmenu"];
      for (const type of ends) window.addEventListener(type, swallow, { capture: true, once: true });
      window.setTimeout(() => ends.forEach((type) => window.removeEventListener(type, swallow, { capture: true })), 400);
      const st = store.getState();
      st.suppressDoubleClick(DOUBLE_CLICK_MS);
      const b = e.button === 0 ? under(toWorld(e)) : null;
      if (b) st.morphInto(b.thing, view);
      else letGo();
    };
    const onKey = (e: KeyboardEvent) => {
      if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      if (e.key === "Escape") swallow(e);
      letGo();
    };
    const off = store.subscribe((s, before) => {
      if (!s.morphFrom) return;
      if (s.model !== was.model || s.slides !== was.slides || s.sel !== was.sel || s.presenting || !s.stepListShown || !s.textsOpen) return s.dropMorph();
      // (the page finds what a move is on after the move is heard here)
      if (at && litKey(s) !== litKey(before)) aim(at);
    });
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerdown", onDown, true);
    host.addEventListener("keydown", onKey, true);
    writeCursor(el, "crosshair");
    return () => {
      off();
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerdown", onDown, true);
      host.removeEventListener("keydown", onKey, true);
      writeCursor(el, null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- (as the page was seen when it began to wait: the view's own changes do not begin it again)
  }, [from, store, gl, camera, host]);

  // (it comes in and goes out eased, let go where it last was)
  usePartFrame((_, dt) => {
    const to = from && line ? 1 : 0;
    if (shown.current === to) return;
    shown.current = Math.abs(shown.current - to) < 0.01 ? to : follow(shown.current, to, frameStep(dt), TAU.move);
    if (shown.current === 0) setLine(null);
    invalidate();
  });
  useEffect(() => invalidate(), [from, line, invalidate]);
  const seen = useCallback(() => LIT * shown.current * opacity(), [opacity]);
  return line && Math.hypot(line.to.x - line.from.x, line.to.y - line.from.y) > 1e-6 ? <Join from={line.from} to={line.to} h={line.h} opacity={seen} /> : null;
}
