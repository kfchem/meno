/**
 * Slides on the page (docs/PRESENTING.md): each a frame round what a talk
 * shows at one point of it, in Meno's own colour, faint, its number at its
 * upper left corner, and a dashed line from each to the next in the talk's
 * order, a small arrowhead half way along it. Over everything on the page,
 * as thin as the light round a picture; gone while a talk is given, and
 * never in a picture of the page.
 *
 * What lies in a slide is the page's: only its edge and its number are the
 * slide's.
 * - A press on its edge is as on empty space: a drag moves the view. Held
 *   still a moment, the slide is taken hold of - lit from the pointer out -
 *   and selected, and the drag then moves it. A click selects it alone;
 *   Ctrl (Cmd on a Mac) and a click adds it to the selection or takes it
 *   out. Selected, a drag on its edge moves the selection.
 * - Its number dragged onto another slide's number puts it there in the
 *   talk's order, the others moving up or down one; let go anywhere else,
 *   and at Escape, the order is as it was; held still and let go, it selects it as
 *   the edge does.
 * - Selected, a handle at each corner makes it larger or smaller, its
 *   proportions kept and the opposite corner where it was.
 * - Lit while the pointer is on its edge or its number.
 *
 * While the column lists the slides' steps, each thing a step names carries
 * the number of the click that brings it, and what becomes something else a
 * line to that (./StepMarks2D).
 *
 * A print frame (presenting/printFrames) is drawn as a slide is, but out of
 * the talk: its paper's name over its upper left corner in place of a
 * number - a press on it is as on its edge - no line to or from it, and no
 * handles: it is always as large as its paper - or, a journal's column, as
 * high as what is in it, its bottom edge easing there, its top edge still.
 */
import { longPressMs } from "../longPress";
import * as THREE from "three";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import Text from "./PageText";
import { ROUND_BAND, roundLight, roundOf } from "./roundLight";
import { CORNER } from "./selectionShade";
import { NO_RAYCAST } from "./partFrames";
import { useEditor, useEditorStore } from "../store";
import type { Slide } from "../store/types";
import { COLORS } from "../../../theme/colors";
import { TAU, follow, frameStep } from "../../../theme/motion";
import { levelStep, restingAt } from "./ringTiming";
import { setCursor } from "../../../theme/cursors";
import { pressWithKeys } from "../utils/dragCopy";
import { swallowRelease } from "../utils/press";
import { waitsToSee } from "../utils/pressKeys";
import { placeBetween, type MarkPlace } from "../utils/markPresence";
import { useMarks } from "./markPresence";
import { pageAt } from "../utils/page";
import { guideScale } from "../utils/guiding";
import { dragSelection } from "../utils/dragSelection";
import { DOUBLE_CLICK_MS } from "../constants";
import { HeldLight } from "./HeldLight";
import { heldShows, type Held } from "./held";
import { JOIN, Join } from "./joinLine";
import { FIGURES_PX, NUMBER_PX, PartFrames, SlideNumber, usePartFrame, useScreenSize, type PartFrame } from "./slideNumber";
import StepMarks2D from "./StepMarks2D";
import { useStyleOptions } from "../useDrawingStyle";
import { useLabelFontUrl } from "../../../fonts/typefaces";
import { boxOf, joinOf, markScale } from "../presenting/slides";
import { frameName, isColumn, talkOf } from "../presenting/printFrames";
import { pageLength, reachAt } from "../utils/pageScale";
import { thinLine } from "../pageGl/units";
import { useHost } from "../../../../lib/page/host";

/** Where slides' frames lie: over the drawing and what is on the page. */
const Z = 0.6;
/** The frame's line, in page pixels; how far either side of it a press still takes it, in screen pixels. */
const LINE_PX = 1.5;
const EDGE_PX = 6;
/** How far over a print frame's top its name stands, in page pixels. */
const NAME_GAP_PX = 4;
/** A corner's handle: its radius on the page, in page pixels, and how far off it a press still takes it, in its radii on the screen at the page's own scale; how small a slide may be made, in screen pixels. */
const HANDLE_PX = 6;
const HANDLE_HIT = 2;
const LEAST_PX = 48;
/** How a frame is seen at rest, and lit. */
const REST = 0.45;
const LIT = 0.95;
/** Its handles are drawn before its line and its number (40 and on). */
const GRIP_ORDER = 0;
/** Its line's colour at rest, and selected. */
const BASE = new THREE.Color(COLORS.base);
const HIGHLIGHT = new THREE.Color(COLORS.highlight);
/** How far a press may move and still be a click, and before it moves the view (PanZoom2D's), in pixels. */
const CLICK_PX = 4;
const PAN_PX = 3;

type Pt = { x: number; y: number };

/** How near another slide's number one dragged is let go to take its place, in screen pixels at least. */
const NUMBER_REACH_PX = 16;

/** Where a slide lies, going over to another place or size no hand gives it (utils/markPresence): not a journal's column, whose height goes by itself. */
type Placed = { x: number; y: number; w: number; h: number };
const PLACE: MarkPlace<Slide, Placed | null> = {
  of: (s) => (isColumn(s.paper) ? null : { x: s.x, y: s.y, w: s.w, h: s.h }),
  between: (a, b, k) => a && b && placeBetween(a, b, k),
  put: (s, at) => (at ? { ...s, ...at } : s),
};
/** The numbers and the lines between slides are marks by themselves: a slide's number, another as its place in the talk changes, comes as the last one goes; a line is from one slide to the next. */
type Numbered = { id: number; n: number };
type Joined = { id: number; from: Slide; to: Slide };
const ALIKE = { form: "", colour: "" };
const slideLook = () => ALIKE;
const joinLook = () => ALIKE;
const numberLook = ({ n }: Numbered) => ({ form: String(n), colour: "" });
/** A number at a slide's corner, and how strong. */
type NumberSeen = { n: number; strength: number };
const NO_NUMBERS: readonly NumberSeen[] = [];

export default function Slides2D() {
  const host = useHost();
  const slides = useEditor((s) => s.slides);
  const selSlides = useEditor((s) => s.selSlides);
  const hovered = useEditor((s) => s.hoveredSlide);
  const presenting = useEditor((s) => s.presenting != null);
  const store = useEditorStore();
  const { camera, gl, invalidate } = useThree();
  // (the number in the drawing's type, as a PDF's name is - the style's, so that a zoom draws none of this again: each
  // part keeps its size on the screen frame by frame, `useScreenSize`)
  const font = useLabelFontUrl(useStyleOptions().fontFamily ?? "Arial", false);
  // how much they are seen: none while a talk is given, coming and going - eased on their materials frame by frame,
  // as the view moves at a talk's start and end, and gone once unseen
  const seen = useRef(presenting ? 0 : 1);
  const [gone, setGone] = useState(presenting);
  // each part's work at a frame - its size on the screen, how much it is seen - done here, in one of the canvas's frame
  // callbacks, not one of its own each: with one each, a talk's end - the slides' parts all coming back at once - took
  // 209 ms before its first frame on 200 slides
  const parts = useMemo(() => new Set<PartFrame>(), []);
  useFrame((_, dt) => {
    const to = presenting ? 0 : 1;
    const now = seen.current;
    if (now !== to) {
      const next = Math.abs(now - to) < 0.01 ? to : follow(now, to, frameStep(dt), TAU.move);
      seen.current = next;
      if ((next === 0) !== gone) setGone(next === 0);
      invalidate();
    }
    const px = 1 / ((camera as THREE.OrthographicCamera).zoom || 1);
    for (const part of parts) part(px, dt);
  });
  // a number being dragged onto another slide's: where it is, and the slide whose number it is over
  const [carried, setCarried] = useState<{ id: number; at: Pt; over: number | null } | null>(null);

  const toWorld = useCallback(
    (cx: number, cy: number): Pt => {
      const rect = gl.domElement.getBoundingClientRect();
      const p = pageAt(((cx - rect.left) / rect.width) * 2 - 1, -(((cy - rect.top) / rect.height) * 2 - 1), camera);
      return { x: p.x, y: p.y };
    },
    [gl, camera],
  );
  // the slide of the talk whose number a point is on, or a little way off - the nearest, other than `not`; none anywhere else on a slide,
  // so that a number let go there leaves the talk's order as it was (a print frame is in no talk)
  const numberAt = (p: Pt, not: number): number | null => {
    let best: { id: number; d: number } | null = null;
    for (const s of talkOf(store.getState().slides)) {
      if (s.id === not) continue;
      const drawn = pageLength(NUMBER_PX * markScale(s.h, 2 * NUMBER_PX));
      const d = Math.hypot(p.x - (s.x - s.w / 2), p.y - (s.y + s.h / 2));
      if (d <= reachAt(NUMBER_REACH_PX, (camera as THREE.OrthographicCamera).zoom || 1, 1.5 * drawn) && (!best || d < best.d)) best = { id: s.id, d };
    }
    return best?.id ?? null;
  };

  const startCarry = (id: number, ev: PointerEvent) => {
    const from = { x: ev.clientX, y: ev.clientY };
    let moved = false;
    const onMove = (m: PointerEvent) => {
      if (!moved && Math.hypot(m.clientX - from.x, m.clientY - from.y) < CLICK_PX) return;
      moved = true;
      const at = toWorld(m.clientX, m.clientY);
      setCarried({ id, at, over: numberAt(at, id) });
      invalidate();
    };
    const end = (pointerId: number) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      host.removeEventListener("keydown", onKey, true);
      const s = store.getState();
      s.endPanHold(pointerId);
      s.suppressDoubleClick(DOUBLE_CLICK_MS);
      setCarried(null);
    };
    // Escape - or undo, which sends it - lets the number go: the talk's order as it was
    const onKey = (k: KeyboardEvent) => {
      if (k.key !== "Escape") return;
      k.preventDefault();
      k.stopPropagation();
      end(ev.pointerId);
      swallowRelease();
    };
    const onUp = (u: PointerEvent) => {
      end(u.pointerId);
      const s = store.getState();
      if (!moved) {
        s.clearSel();
        s.selectSlides([id]);
        return;
      }
      const over = numberAt(toWorld(u.clientX, u.clientY), id);
      const to = over == null ? -1 : talkOf(s.slides).findIndex((x) => x.id === over);
      if (to >= 0) s.orderSlide(id, to);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
    host.addEventListener("keydown", onKey, true);
  };

  // (the talk's slides - numbered, and joined each to the next - without the print frames)
  const talk = useMemo(() => talkOf(slides), [slides]);
  // (one put down, gone, or given another place or size by itself: utils/markPresence - its line, its number and the lines to it as strong
  //  as each other in every frame. In a talk each is as the talk has it)
  const numbered = useMemo(() => talk.map((s, i): Numbered => ({ id: s.id, n: i + 1 })), [talk]);
  const joined = useMemo(() => talk.slice(1).map((s, i): Joined => ({ id: talk[i].id * 1e6 + s.id, from: talk[i], to: s })), [talk]);
  const marks = useMarks("slide", slides, slideLook, {}, PLACE);
  const numbers = useMarks("slide", numbered, numberLook);
  const lines = useMarks("slide", joined, joinLook);
  const onWay = marks.on || numbers.on || lines.on;
  const places = new Map(numbered.map((x) => [x.id, x.n]));
  /** A slide's numbers on their way: the one it has, and those it had. */
  const numbersOf = (id: number): readonly NumberSeen[] => {
    if (!numbers.on) return NO_NUMBERS;
    const n = places.get(id);
    const were = numbers.gone.filter((g) => g.item.id === id).map((g) => ({ n: g.item.n, strength: g.strength }));
    const own = n == null ? 1 : (numbers.wayIn(id)?.strength ?? 1);
    return own === 1 && !were.length ? NO_NUMBERS : [...were, ...(n == null ? [] : [{ n, strength: own }])];
  };
  // (what each part draws set as the frame's step is taken, its place with it: the parts' own work may be done before that in the frame)
  // (and once more as they are there)
  const wasOn = useRef(false);
  useLayoutEffect(() => {
    if (!onWay && !wasOn.current) return;
    wasOn.current = onWay;
    const px = 1 / ((camera as THREE.OrthographicCamera).zoom || 1);
    for (const part of parts) part(px, 0);
  }, [onWay, marks, numbers, lines, parts, camera]);
  const carriedSeen = useCallback(() => 0.85, []);
  const carry = useRef(startCarry);
  carry.current = startCarry;
  const onCarry = useCallback((id: number, ev: PointerEvent) => carry.current(id, ev), []);
  if ((!slides.length && !onWay) || (gone && presenting)) return null;
  return (
    <PartFrames.Provider value={parts}>
      <group position={[0, 0, Z]}>
        {[...joined.map((x) => ({ x, strength: lines.wayIn(x.id)?.strength ?? 1 })), ...lines.gone.map((g) => ({ x: g.item, strength: g.strength }))].map(({ x, strength }) => {
          const [from, to] = [marks.placed(x.from), marks.placed(x.to)];
          const j = joinOf(from, to);
          return j && <SlideJoin key={x.id} from={j.from} to={j.to} h={Math.min(from.h, to.h)} seen={seen} strength={strength} />;
        })}
        {[...slides.map((s) => ({ s, strength: marks.wayIn(s.id)?.strength ?? 1, left: false })), ...marks.gone.map((g) => ({ s: g.item, strength: g.strength, left: true }))].map(({ s, strength, left }) => (
          <SlideFrame
            key={s.id}
            s={left ? s : marks.placed(s)}
            lies={s}
            n={places.get(s.id) ?? null}
            numbers={numbersOf(s.id)}
            strength={strength}
            gone={left}
            seen={seen}
            font={font}
            selected={!left && selSlides.has(s.id)}
            lit={!left && (hovered === s.id || carried?.over === s.id)}
            toWorld={toWorld}
            onCarry={onCarry}
          />
        ))}
        <StepMarks2D font={font} seen={seen} />
        {carried && (
          <group position={[carried.at.x, carried.at.y, 0.01]}>
            <SlideNumber n={talk.findIndex((x) => x.id === carried.id) + 1} font={font} opacity={carriedSeen} />
          </group>
        )}
      </group>
    </PartFrames.Provider>
  );
}

/** The line from a slide to the next, `strength` strong while it comes or goes. */
function SlideJoin({ from, to, h, seen, strength }: { from: Pt; to: Pt; h: number; seen: { readonly current: number }; strength: number }) {
  const strong = useRef(strength);
  strong.current = strength;
  const opacity = useCallback(() => JOIN * seen.current * strong.current, [seen]);
  return <Join from={from} to={to} h={h} opacity={opacity} />;
}

/** A slide's number at its corner, `strength` strong while it comes or goes. */
function NumberSeenAt({ n, font, h, seen, strength }: { n: number; font: string | null; h: number; seen: { readonly current: number }; strength: number }) {
  const strong = useRef(strength);
  strong.current = strength;
  const opacity = useCallback(() => seen.current * strong.current, [seen]);
  return <SlideNumber n={n} font={font} opacity={opacity} h={h} />;
}

/**
 * A print frame's name - its paper's, "A4" or "Letter" - over its upper left
 * corner, in Meno's colour as its edge is, as large on the page at every
 * zoom; as seen as `opacity` says, frame by frame. Never printed.
 */
function FrameName({ name, font, opacity }: { name: string; font: string | null; opacity: () => number }) {
  const words = useRef<THREE.Mesh & { fillOpacity: number }>(null);
  usePartFrame(() => {
    if (words.current) words.current.fillOpacity = opacity();
  });
  const k = pageLength(1);
  return (
    <group scale={[k, k, 1]}>
      <Text ref={words} font={font ?? undefined} fontSize={FIGURES_PX} anchorX="left" anchorY="bottom" position={[0, NAME_GAP_PX, 0]} color={COLORS.base} fillOpacity={opacity()} renderOrder={45}>
        {name}
      </Text>
    </group>
  );
}

/** A slide's four sides, `line` wide: each a rectangle's middle and its width and height, from the slide's middle - the top, the bottom, the right, the left. */
function sidesOf(s: Pick<Slide, "w" | "h">, line: number): [number, number, number, number][] {
  return [
    [0, s.h / 2, s.w + line, line],
    [0, -s.h / 2, s.w + line, line],
    [s.w / 2, 0, line, s.h],
    [-s.w / 2, 0, line, s.h],
  ];
}

// (drawn again only as it changes: one coming, going or growing leaves the others as they are)
const SlideFrame = memo(function SlideFrame({
  s,
  lies,
  n,
  numbers,
  strength,
  gone,
  seen,
  font,
  selected,
  lit,
  toWorld,
  onCarry,
}: {
  /** The slide as it is drawn, and as it lies: the same, but on its way there. */
  s: Slide;
  lies: Slide;
  /** Its place in the talk, from 1; none for a print frame, which is in no talk. */
  n: number | null;
  /** Its numbers, where one comes or goes: those going, and the one it has. */
  numbers: readonly NumberSeen[];
  /** How strong it is drawn, coming or going; and off the page, going: nothing of it takes the pointer. */
  strength: number;
  gone: boolean;
  seen: { readonly current: number };
  font: string | null;
  selected: boolean;
  lit: boolean;
  toWorld: (cx: number, cy: number) => Pt;
  onCarry: (id: number, ev: PointerEvent) => void;
}) {
  const store = useEditorStore();
  const { gl, invalidate } = useThree();
  // its line, lit while the pointer is on it, coming and going
  const round = useMemo(() => roundOf({ most: 0, square: true }), []);
  const material = useMemo(() => roundLight(new THREE.MeshBasicMaterial({ color: COLORS.base, transparent: true, opacity: REST, depthTest: false, depthWrite: false, toneMapped: false }), round), [round]);
  useEffect(() => () => material.dispose(), [material]);
  // (its handles, as strong as the blue of its line is: one step for the two, coming and going, and none of them pressed on its way out)
  const grips = useMemo(() => {
    const of = (color: string) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false });
    return { ground: of("#ffffff"), ring: of(COLORS.highlight) };
  }, []);
  useEffect(() => () => (grips.ground.dispose(), grips.ring.dispose()), [grips]);
  const picked = useRef(restingAt(0));
  const [gripped, setGripped] = useState(selected);
  if (selected && !gripped) setGripped(true);
  // (how much it is seen, eased; and its line's ink - thinner than a device pixel, as much fainter: pageGl/units `thinLine`)
  const shown = useRef(restingAt(REST));
  const strong = useRef(strength);
  strong.current = strength;
  const ink = useRef(1);
  // (how high it is seen: a column's eased to where what is in it has it, any other's as it is)
  const high = useRef(s.h);
  const lay = useRef<(px: number) => void>(() => undefined);
  // taken hold of by a press held on its edge: where, lit from there
  const [held, setHeld] = useState<(Held & Pt) | null>(null);
  const [, setTick] = useState(0);
  useEffect(() => invalidate(), [held, invalidate]);
  usePartFrame((px, dt) => {
    if (high.current !== s.h) {
      const there = !isColumn(s.paper) || Math.abs(high.current - s.h) < 0.5 * px;
      high.current = there ? s.h : follow(high.current, s.h, frameStep(dt), TAU.quick);
      lay.current(px);
      if (!there) invalidate();
    }
    if (held && heldShows(held, performance.now())) {
      setTick((t) => t + 1);
      invalidate();
    }
    const to = (lit || selected ? LIT : REST) * seen.current;
    const picks = levelStep(picked.current, selected ? 1 : 0, dt);
    if (!picks && !selected && gripped) setGripped(false);
    material.color.copy(BASE).lerp(HIGHLIGHT, picked.current.at);
    // (its corners its own at rest; chosen, round outside by as much as it is wide)
    round.most.value = CORNER * picked.current.at;
    grips.ground.opacity = grips.ring.opacity = picked.current.at * strong.current;
    const lights = levelStep(shown.current, to, dt) || picks;
    material.opacity = shown.current.at * ink.current * strong.current;
    if (lights) invalidate();
  });

  // (what is drawn on the page under its edge is pressed, not the slide)
  const drawingHas = () => {
    const st = store.getState();
    return st.hovered.atomId != null || st.hovered.bondId != null || st.hovered3d != null || st.hoveredArrow != null || st.hoveredPlus != null || st.hoveredCaption != null || st.hoveredMark != null;
  };
  const onDown = (e: { nativeEvent: PointerEvent; stopPropagation: () => void }, onNumber: boolean) => {
    const ev = e.nativeEvent;
    if (ev.button !== 0 || drawingHas()) return;
    e.stopPropagation();
    const st = store.getState();
    // (Ctrl or ⌘, Shift or the copy key held: a click as the button comes up - added or taken out, or as with no key - and a drag a
    //  move kept on one axis with Shift, or of a copy with the copy key: utils/pressKeys, utils/dragCopy)
    if (waitsToSee(ev)) {
      pressWithKeys(store, toWorld, ev, { kind: "slide", id: s.id }, {
        click: (kind) => {
          const sk = store.getState();
          if (kind === "toggle") sk.toggleSlideSel(s.id);
          else if (!sk.selSlides.has(s.id)) {
            sk.clearSel();
            sk.selectSlides([s.id]);
          }
          sk.suppressDoubleClick(DOUBLE_CLICK_MS);
        },
      });
      return;
    }
    const from = { x: ev.clientX, y: ev.clientY };
    const move = () => {
      store.getState().beginPanHold(ev.pointerId);
      dragSelection(store, toWorld, from, (u) => {
        const s2 = store.getState();
        s2.endPanHold(u.pointerId);
        s2.suppressDoubleClick(DOUBLE_CLICK_MS);
        setHeld((h) => (h && h.let == null ? { ...h, let: performance.now() } : h));
      });
    };
    // its number: dragged, onto another slide; a drag never moves the view from it
    if (onNumber && !st.selSlides.has(s.id)) {
      st.beginPanHold(ev.pointerId);
      onCarry(s.id, ev);
      return;
    }
    // selected: a drag moves the selection
    if (st.selSlides.has(s.id)) {
      move();
      return;
    }
    // else a drag moves the view; held still, it is taken hold of; a click selects it
    const at = toWorld(ev.clientX, ev.clientY);
    setHeld({ x: at.x - s.x, y: at.y - s.y, start: performance.now() });
    invalidate();
    let panned = false;
    const hold = window.setTimeout(() => {
      stop();
      const s2 = store.getState();
      s2.clearSel();
      s2.selectSlides([s.id]);
      setHeld((h) => (h ? { ...h, done: true } : h));
      move();
    }, longPressMs());
    const onMove = (m: PointerEvent) => {
      if (panned || Math.hypot(m.clientX - from.x, m.clientY - from.y) < PAN_PX) return;
      panned = true;
      window.clearTimeout(hold);
      setHeld((h) => (h ? { ...h, let: performance.now() } : h));
    };
    const onUp = (u: PointerEvent) => {
      stop();
      window.clearTimeout(hold);
      setHeld((h) => (h && h.let == null ? { ...h, let: performance.now() } : h));
      if (panned || Math.hypot(u.clientX - from.x, u.clientY - from.y) >= CLICK_PX) return;
      const s2 = store.getState();
      s2.clearSel();
      s2.selectSlides([s.id]);
      s2.suppressDoubleClick(DOUBLE_CLICK_MS);
    };
    const stop = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
  };
  const over = () => store.getState().setHoveredSlide(s.id);
  const out = () => {
    if (store.getState().hoveredSlide === s.id) store.getState().setHoveredSlide(null);
  };

  // its edge's line, as wide on the page at every zoom, and the band along it a press takes, as wide on the screen at any zoom
  const line = useRef<THREE.Mesh>(null);
  const bands = useRef<(THREE.Mesh | null)[]>([]);
  useScreenSize(
    (lay.current = (px) => {
      const drawn = thinLine(pageLength(LINE_PX), px / gl.getPixelRatio());
      const wide = drawn.width;
      round.band.value = wide;
      ink.current = drawn.ink;
      material.opacity = shown.current.at * ink.current * strong.current;
      const edge = 2 * EDGE_PX * px;
      // (its top edge where it is: only the bottom one comes and goes)
      const down = (s.h - high.current) / 2;
      line.current?.position.set(0, down, 0);
      line.current?.scale.set(s.w + wide, high.current + wide, 1);
      sidesOf({ w: s.w, h: high.current }, wide).forEach(([x, mid, w, h], k) => {
        const y = mid + down;
        if (lies !== s) return;
        bands.current[k]?.position.set(x, y, 0);
        bands.current[k]?.scale.set(k < 2 ? w + edge : edge, k < 2 ? edge : h + edge, 1);
      });
      // (a press takes it where it lies, not on its way there)
      if (lies !== s)
        sidesOf(lies, wide).forEach(([x, y, w, h], k) => {
          bands.current[k]?.position.set(lies.x - s.x + x, lies.y - s.y + y, 0);
          bands.current[k]?.scale.set(k < 2 ? w + edge : edge, k < 2 ? edge : h + edge, 1);
        });
    }),
    [s.x, s.y, s.w, s.h, lies.x, lies.y, lies.w, lies.h],
  );
  const opacity = useCallback(() => seen.current * strong.current, [seen]);
  const now = performance.now();
  return (
    <group position={[s.x, s.y, 0]}>
      <mesh ref={line} geometry={ROUND_BAND} material={material} renderOrder={40} raycast={NO_RAYCAST} />
      {/* (what a press takes - never drawn: a pointer finds it all the same) */}
      {!gone && [0, 1, 2, 3].map((k) => (
        <mesh key={`edge-${k}`} ref={(m) => void (bands.current[k] = m)} onPointerOver={over} onPointerOut={out} onPointerDown={(e) => onDown(e, false)}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial visible={false} transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
      <group
        position={[-s.w / 2, s.h / 2, 0.002]}
        onPointerOver={() => {
          if (gone) return;
          over();
          setCursor(gl.domElement, "move");
        }}
        onPointerOut={() => {
          out();
          setCursor(gl.domElement, null);
        }}
        // (a print frame's name is as its edge: never carried into a talk)
        onPointerDown={(e) => !gone && onDown(e, n != null)}
      >
        {(numbers.length ? numbers : n != null ? [{ n, strength: 1 }] : []).map((x) => (
          <NumberSeenAt key={x.n} n={x.n} font={font} seen={seen} strength={x.strength} h={s.h} />
        ))}
        {s.paper && <FrameName name={frameName(s.paper)} font={font} opacity={opacity} />}
      </group>
      {held && <HeldLight b={{ x0: -s.w / 2, x1: s.w / 2, y0: -s.h / 2, y1: s.h / 2 }} at={held} held={held} now={now} z={-0.001} />}
      {/* (a print frame is as large as its paper: no handles) */}
      {gripped && !s.paper && <Handles s={lies} on={s} toWorld={toWorld} grips={grips} pressed={selected} />}
    </group>
  );
});

/**
 * A selected slide's handles, one at each corner, as large on the page at
 * every zoom, a press taking each from as far on the screen: dragged, it makes the slide larger or smaller - its
 * proportions kept, the opposite corner where it was - as one step.
 */
function Handles({ s, on, toWorld, grips, pressed }: { s: Slide; /** As it is drawn, on its way to where it lies. */ on: Slide; toWorld: (cx: number, cy: number) => Pt; /** What they are drawn in, as strong as the slide's light. */ grips: Record<"ground" | "ring", THREE.Material>; /** Whether they take a press: not on their way out. */ pressed: boolean }) {
  const store = useEditorStore();
  const { camera, gl } = useThree();
  const handles = useRef<(THREE.Group | null)[]>([]);
  useScreenSize((px) => {
    const drawn = pageLength(HANDLE_PX);
    const reach = reachAt(HANDLE_HIT * HANDLE_PX, 1 / px, drawn) / (HANDLE_HIT * drawn);
    handles.current.forEach((h) => {
      h?.scale.setScalar(drawn);
      h?.children[0]?.scale.setScalar(reach);
    });
  }, []);
  const cornersOf = (of: Slide): Pt[] => [
    { x: of.x - of.w / 2, y: of.y - of.h / 2 },
    { x: of.x + of.w / 2, y: of.y - of.h / 2 },
    { x: of.x + of.w / 2, y: of.y + of.h / 2 },
    { x: of.x - of.w / 2, y: of.y + of.h / 2 },
  ];
  const corners = cornersOf(s);
  const startScale = (k: number, ev: PointerEvent) => {
    const fixed = corners[(k + 2) % 4];
    const grabbed = corners[k];
    const len = Math.hypot(grabbed.x - fixed.x, grabbed.y - fixed.y);
    const dir = { x: (grabbed.x - fixed.x) / len, y: (grabbed.y - fixed.y) / len };
    const least = (LEAST_PX * len) / ((camera as THREE.OrthographicCamera).zoom || 1) / Math.min(s.w, s.h);
    const gesture = `scale-${performance.now()}`;
    store.getState().beginPanHold(ev.pointerId);
    // (as wide or as tall as something near, where it comes near: docs/PRESENTING.md, *Guides*)
    const placeAt = (f: number) => ({ w: s.w * f, h: s.h * f, x: fixed.x + (dir.x * len * f) / 2, y: fixed.y + (dir.y * len * f) / 2 });
    const guide = guideScale(store, toWorld, { x: ev.clientX, y: ev.clientY }, boxOf(s));
    const onMove = (m: PointerEvent) => {
      const q = toWorld(m.clientX, m.clientY);
      const along = Math.max(least, (q.x - fixed.x) * dir.x + (q.y - fixed.y) * dir.y);
      const f = Math.max(least / len, guide.step(along / len, m, (g) => boxOf({ ...s, ...placeAt(g) })));
      store.getState().updateSlide(s.id, placeAt(f), gesture);
    };
    const onUp = (u: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      guide.end();
      const st = store.getState();
      st.endPanHold(u.pointerId);
      st.suppressDoubleClick(DOUBLE_CLICK_MS);
      setCursor(gl.domElement, null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
  };
  return (
    <group>
      {cornersOf(on).map((c, k) => (
        <group
          key={k}
          ref={(g) => void (handles.current[k] = g)}
          position={[c.x - on.x, c.y - on.y, 0.003]}
          {...(pressed && {
            onPointerOver: () => setCursor(gl.domElement, k % 2 === 0 ? "corner-up" : "corner-down"),
            onPointerOut: () => setCursor(gl.domElement, null),
            onPointerDown: (e: ThreeEvent<PointerEvent>) => {
              if (e.nativeEvent.button !== 0) return;
              e.stopPropagation();
              startScale(k, e.nativeEvent);
            },
          })}
        >
          <mesh>
            <circleGeometry args={[HANDLE_HIT, 20]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          {/* (under the slide's number, which lies over the handle at its corner) */}
          <mesh renderOrder={GRIP_ORDER} material={grips.ground}>
            <circleGeometry args={[1, 20]} />
          </mesh>
          <mesh renderOrder={GRIP_ORDER + 0.1} material={grips.ring}>
            <ringGeometry args={[0.68, 1, 20]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
