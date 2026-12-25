/**
 * The slides' steps on the page (docs/PRESENTING.md, *Steps*), while the column lists them: each thing a step names carries, beside
 * it (presenting/stepMarks), the number of the click that brings the step - as a slide carries its place in the talk; a ring where
 * the step takes the thing out of view. A step that starts with or after the one before has that one's number. They come and go
 * eased, as the list does, and go eased to another side of their thing; never in a talk, a picture of the page or a print. With them,
 * the line from each thing to the one it becomes (./StepPairs2D).
 *
 * And the slide most nearly in view, for the list to hold open (`slideSeen`): told once the view has rested.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useShallow } from "zustand/react/shallow";
import { TAU, follow } from "../../../theme/motion";
import { talkOf } from "../presenting/printFrames";
import { markScale, slideInView } from "../presenting/slides";
import { marksOf, stepWide, type StepMark } from "../presenting/stepMarks";
import { stepsLit } from "../presenting/stepThings";
import { useEditor, useEditorStore } from "../store";
import { useDrawingStyle } from "../useDrawingStyle";
import { pageLength } from "../utils/pageScale";
import StepPairs2D from "./StepPairs2D";
import { NUMBER_PX, SlideNumber, usePartFrame } from "./slideNumber";

/** How wide a slide's own number is, on a slide `h` tall; how wide a step's is at the least, beside it; and how much of its disc is seen, at rest and with what it is on selected. */
const ownWide = (h: number) => pageLength(2 * NUMBER_PX) * markScale(h, 2 * NUMBER_PX);
const SCALE = 0.8;
const REST = 0.8;
/** How long the view has rested, in ms, before the slide in it is told. */
const RESTED_MS = 200;

export default function StepMarks2D({ font, seen }: { font: string | null; seen: { readonly current: number } }) {
  const listed = useEditor((s) => s.stepListShown && s.textsOpen && s.presenting == null);
  const shown = useRef(0);
  const [gone, setGone] = useState(!listed);
  const { invalidate } = useThree();
  useEffect(() => {
    if (listed) setGone(false);
    invalidate();
  }, [listed, invalidate]);
  usePartFrame((_, dt) => {
    const to = listed ? 1 : 0;
    if (shown.current === to) return;
    const next = Math.abs(shown.current - to) < 0.01 ? to : follow(shown.current, to, Math.min(dt, 1 / 20), TAU.move);
    shown.current = next;
    if (next === 0) setGone(true);
    invalidate();
  });
  const opacity = useCallback(() => shown.current * seen.current, [seen]);
  return (
    <>
      {listed && <SlideSeen />}
      {!gone && <Marks font={font} opacity={opacity} />}
    </>
  );
}

function Marks({ font, opacity }: { font: string | null; opacity: () => number }) {
  const store = useEditorStore();
  const style = useDrawingStyle();
  // (where the things lie: worked out again as any of them changes, not as the view moves)
  const page = useEditor(
    useShallow((s) => [s.slides, s.model, s.molecules3d, s.stacksShown, s.turns3d, s.frames3d, s.pictures, s.pdfs, s.texts, s.arrows, s.pluses, s.captions, s.shapes, s.inks, s.cycles, s.relations]),
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps -- (`page` is what of the store it reads)
  const marks = useMemo(() => marksOf(store.getState(), style, (h) => stepWide(h, SCALE * ownWide(h)), ownWide), [page, store, style]);
  const lit = useEditor((s) => stepsLit(s).join());
  const bright = useMemo(() => new Set(lit.split(",").map(Number)), [lit]);
  const rest = useCallback(() => REST * opacity(), [opacity]);
  return (
    <>
      <StepPairs2D page={page} opacity={opacity} />
      {marks.map((m) => (
        <Mark key={m.key} x={m.x} y={m.y} dx={m.dx} dy={m.dy} n={m.n} out={m.out} wide={m.wide} font={font} opacity={bright.has(m.step) ? opacity : rest} figuresSeen={opacity} />
      ))}
    </>
  );
}

/** One of them, along with its thing at once - and to another side of it eased. */
const Mark = memo(function Mark({ x, y, dx, dy, n, out, wide, font, opacity, figuresSeen }: Omit<StepMark, "key" | "step"> & { font: string | null; opacity: () => number; figuresSeen: () => number }) {
  const { invalidate } = useThree();
  const group = useRef<THREE.Group>(null);
  const at = useRef({ dx, dy });
  useEffect(() => invalidate(), [dx, dy, invalidate]);
  usePartFrame((_, dt) => {
    const a = at.current;
    if (a.dx === dx && a.dy === dy) return;
    const d = Math.min(dt, 1 / 20);
    const next = { dx: follow(a.dx, dx, d, TAU.move), dy: follow(a.dy, dy, d, TAU.move) };
    at.current = Math.hypot(next.dx - dx, next.dy - dy) < 0.01 * wide ? { dx, dy } : next;
    group.current?.position.set(x + at.current.dx, y + at.current.dy, 0.01);
    invalidate();
  });
  return (
    <group ref={group} position={[x + at.current.dx, y + at.current.dy, 0.01]}>
      <SlideNumber n={n} font={font} opacity={opacity} figuresSeen={figuresSeen} wide={wide} ring={out} />
    </group>
  );
});

/** Tells the store which slide is most nearly in view, once the view - or the page under it - has rested. */
function SlideSeen() {
  const store = useEditorStore();
  const { camera, size } = useThree();
  const slides = useEditor((s) => s.slides);
  const tell = useCallback(() => {
    const zoom = (camera as THREE.OrthographicCamera).zoom || 1;
    const st = store.getState();
    const talk = talkOf(st.slides);
    const [w, h] = [size.width / 2 / zoom, size.height / 2 / zoom];
    const at = slideInView(talk, { x0: camera.position.x - w, x1: camera.position.x + w - st.cover / zoom, y0: camera.position.y - h, y1: camera.position.y + h });
    st.setSlideSeen(talk[at]?.id ?? null);
  }, [camera, size, store]);
  const waiting = useRef<number | null>(null);
  const was = useRef("");
  const soon = useCallback(() => {
    if (waiting.current != null) window.clearTimeout(waiting.current);
    waiting.current = window.setTimeout(tell, RESTED_MS);
  }, [tell]);
  // (as the list opens, at once)
  const first = useRef(true);
  useEffect(() => {
    if (first.current) tell();
    else soon();
    first.current = false;
  }, [slides, tell, soon]);
  useEffect(() => () => void (waiting.current != null && window.clearTimeout(waiting.current)), []);
  usePartFrame(() => {
    const now = `${camera.position.x},${camera.position.y},${(camera as THREE.OrthographicCamera).zoom}`;
    if (now === was.current) return;
    was.current = now;
    soon();
  });
  return null;
}
