import * as THREE from "three";
import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useShallow } from "zustand/react/shallow";
import PageHtml from "./PageHtml";
import { useEditor, useEditorStore } from "../store";
import type { EditorState, WireEnd, WireTo, WorkflowSet, WorkflowStep } from "../store/types";
import { pageAt } from "../utils/page";
import { pressSelects } from "../utils/pressSelects";
import { wireRaycast } from "../workflow/wireTaken";
import { COLORS } from "../../../theme/colors";
import { MOV_PX } from "../constants";
import { useStyle3D } from "../style3d";
import SetFrame from "../workflow/SetFrame";
import FramePointer from "../pageGl/FramePointer";
import FrameTabs, { FRAMES_ORDER, type FrameTab, type FrameTabsOn } from "../pageGl/FrameTabs";
import { dashAdvance } from "../pageGl/runningTick";
import { useRunningMotion } from "../pageGl/useRunningMotion";
import { easeWire, patchWire, wireLook, wireUniforms, type WireUniforms } from "../pageGl/wireLook";
import { positionBadge, recordLabel } from "../pageGl/workflowMarks";
import QuestionCard2D from "./QuestionCard2D";
import { ASK, asks, waitingAt, type Answered, type Waiting } from "../workflow/asked";
import { rowsAsked } from "../workflow/rowsAsked";
import { checkCardAt } from "../workflow/askedCard";
import { setWithin, stepWithin } from "../conversation/scope";
import { ASKED_GAP } from "../workflow/askedCard";
import StepCard, { Port, type PortLook } from "../workflow/StepCard";
import { runRows } from "../workflow/runRows";
import { clickedOpen, type CardClick } from "../workflow/cardOpen";
import { flowAlone, selectedAlone, type FlowPart } from "../workflow/clickAgain";
import { positionMarks } from "../workflow/substituents";
import { saltsSaid } from "../workflow/saltsSaid";
import { schemeSaid } from "../workflow/schemeRoles";
import { countOf, countSaid, numberedOn, recordHow, recordNumber, recordWhy, type Frame } from "../workflow/entries";
import { useIdentitiesAnswered } from "../chem/identityOff";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { askedOnce } from "../../../../lib/chem/conformersSought";
import { lookEvery } from "../workflow/lookEvery";
import { REPEAT_OUT, repeatBox } from "../workflow/repeat";
import { labelReach, selectionFrame, selectionInSet } from "../workflow/selectionSet";
import { unseenSets } from "../workflow/onPage";
import { checkName, exitChip, exitNames, exitWords, nameBacks } from "../workflow/exitNames";
import { inputBacks, intoNamed } from "../workflow/inputNames";
import type { Drawn } from "../pageGl/PagePlaced";
import PagePlaced, { usePlaced } from "../pageGl/PagePlaced";
import type { PageText } from "../pageGl/texts";
import { useDrawnLayout } from "./drawnLayoutContext";
import { useNumbersBeside, useRidingPort } from "./besideDrawing";
import { useShownFrames } from "./useShownFrames";
import { useSetSigns } from "./useSetSigns";
import { hairWritten, PAGE_PX, zoomWritten } from "../utils/pageScale";
import { usePresence } from "../../../theme/presence";
import { holdOrMove } from "../utils/holdPress";
import { holdsWith } from "../longPress";
import { pressMovedUnder } from "./viewGoal";
import { NoticeAt } from "./NotesMark3D";
import { FADE_MS } from "../pageGl/presence";
import { DURATION, EASE, eased } from "../../../theme/motion";
import { wholeFlow } from "../workflow/wholeFlow";
import { canWire, entryOnPage, givesOf, inputOf, newestWire, sameEnd, searchesSolids, setsAside, sourcesInto, identityWaited, stepsRun, TO_CHECK, TO_CHECK_NAME, wiredMembers, wiresInto, wireRefusal, repeatHolding } from "../workflow/flow";
import { bindable } from "../../../../lib/boundOptions";
import { addHow } from "../workflow/addStep";
import { droppedBy, outGoingRound, resultsFrom } from "../workflow/earlierRuns";
import { filterAsks } from "../workflow/filterAsks";
import { cardHighOf, exitsOf, howOf, inputsOf, kindInfo, optionsOf, optionsTaking } from "../workflow/kinds";
import { cardFrameOf, exitStart, givenAbove, wiresPass } from "../workflow/place";
import { useReaders } from "../../../../lib/calc/workers";
import { QUIET_AFTER_MIN, useAppSettings } from "../../../../lib/settings/appSettings";
import { CARD_H, CARD_W, checkGives, countRoom, framesHash, givesAt, HTML_DISTANCE, goneRound, NAME_DOWN, onLayer, portDown, PORT_PAGE_PX, PX, setTakes, shuttingCard, stepTakes as portTakes, underCard, byTurn, FrameBudget, pointsFor, roundedWay, WIRE_LANE, WireEasing, wireLanes, wireRoute, wireKey, type WireEnds, type WireRouted } from "../workflow/look";
import { openTableWidth } from "../workflow/heldView";
import { byOf, doerOf, inputsFor, installedFor, kindsOf, notReadyFor, optionsNeed, setName, stepOptions, takesNothingBy } from "../workflow/doers";
import { diagramKept, diagramNeeds, diagramOptions, diagramValues } from "../workflow/diagramOptions";
import { lookFor, useInstalled } from "../../../../lib/plugins/installed";
import { addsToSelection } from "../../../../lib/doc/shortcuts";
import { dragSelection } from "../utils/dragSelection";
import { guidedAlone } from "../utils/guiding";
import PageField from "../pageGl/PageField";
import PageLayer from "../pageGl/PageLayer";
import RunningClocks from "../pageGl/RunningClocks";
import { FRAME_CURSOR, FRAME_PX, lookShaped, tabInside, tabStart } from "../pageGl/frameParts";
import { holdCursor, type CursorName } from "../../../theme/cursors";
import { cardFace, cardLines, edgeColour, ofShares, shares, TONE, type CardFaceOf, type RunningClock } from "../pageGl/cardFace";
import { dropOn, giveKey, portCount, portOfKey, portParts, SELECTION_PORT, sourcesSaid, takeKey, type PortAt } from "../pageGl/ports";
import { PAGE_GL_ORDER } from "../pageGl/PageShapes";
import { devicePx, thinLine } from "../pageGl/units";
import { stepToward, useEasedValues, useFaded } from "../pageGl/faded";
import { useHitAt, type HitHandlers, type PagePointer } from "../pageGl/PageHits";
import type { Region, Side } from "../pageGl/hits";
import { sizedByHand } from "../workflow/fitFrames";
import type { PageIcon } from "../pageGl/icons";
import type { PageTipAt } from "../pageGl/PagePlaced";
import type { Shape } from "../pageGl/shapes";
import { cardState, passSaid, refusedState } from "../workflow/cardState";
import { runViews } from "../workflow/runViews";
import { stateInRuns } from "../workflow/runOrder";

type Pt = { x: number; y: number };

/**
 * A wire's colours, from Meno's palette (docs/WORKFLOWS.md, *How it looks*):
 * its grey; the accent while it is drawn; the attention colour into a step
 * that failed; and, under the pointer, the canvas's own hover blue.
 */
const WIRE = "rgb(89, 99, 110)";
const ACCENT = "rgb(49, 118, 137)";
const ATTENTION = "rgb(205, 69, 96)";
/** Nothing said: a step's mark going, why it was there gone. */
const NO_WHY: readonly string[] = [];
/** A wire's width on the screen, in px, at any zoom; and the band round it the pointer takes. */
/** A wire's width in page pixels (`wireWidth`); how wide it takes the pointer, in screen pixels. */
const WIRE_PX = 1.25;
const WIRE_HIT_PX = 10;
/** The wire into a running step, dashed - its dashes and gaps, in page px - and how fast they move along it, in page px a second: slowly. */
const DASH_PX = 6;
const GAP_PX = 4;
const DASH_SPEED = 12;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Where a step's input `port` takes - its first, where it has no such input (look `stepTakes`). */
const stepTakes = (s: Pick<WorkflowStep, "x" | "y" | "kind">, port?: string): Pt => portTakes(s, Math.max(0, inputsOf(s.kind).findIndex((p) => p.id === port)));

/** What a wire leaves and comes into - a set's frame, a step's card - and the page's other sets and cards, for it to go round (look `wireCurve`). */
type Ends = { from?: Frame; to?: Frame; lead?: number; words?: WireEnds["words"]; names?: WireEnds["names"]; above?: WireEnds["above"]; around?: readonly Frame[]; aroundKey?: number };
/** How far a wire's point may move at once, in screen pixels, and be drawn there straight away: further, it is eased there (`useEasedPoints`). */
const WIRE_JUMP_PX = 4;

/** A press on an unselected set or step dragged before it was held, handed back to its own drag (Workflow2D `asSelected`). */
let passing = false;

/**
 * A wire's points as drawn: where `target` says - and where its shape
 * changed by more than a few pixels at once (it went round something else
 * now, or its ends came to be one above the other), eased there from where
 * it was over `DURATION.move` with `EASE`, so that a wire never jumps
 * (theme/motion). Its ends are where `target`'s are, always - only the rest
 * is eased (look `WireEasing`). Worked out as it is drawn, from the target
 * of this drawing, not set for the next: so that a wire dragged by its
 * card never comes away from its port, however slow the machine - an
 * update set aside for later can wait behind a drag's, all the drag long.
 */
function useEasedPoints(target: readonly Pt[], zoom: number): readonly Pt[] {
  const easing = useRef<WireEasing | null>(null);
  easing.current ??= new WireEasing(DURATION.move * 1000, (u) => eased(EASE, u));
  const [, tick] = useState(0);
  const { invalidate } = useThree();
  const pts = easing.current.at(target, WIRE_JUMP_PX / zoom, performance.now());
  useFrame(() => {
    if (!easing.current?.going) return;
    tick((n) => n + 1);
    invalidate();
  });
  return pts;
}

/**
 * The time a frame gives to working wires out: half of one at 60 frames a
 * second (16.7 ms), the other half left for drawing them.
 */
const WIRES_BUDGET = new FrameBudget(8);

/** A wire to draw: from `p` to `q`, with what it leaves and comes into, and what is near it (`Ends`), by its `key`. */
type WireItem = { key: string; p: Pt; q: Pt; ends?: Ends };
/** A wire's way as last worked out: from its key, its ends then, and its way (look `wireRoute`). */
type Routed = { key: string; p: Pt; q: Pt; route: WireRouted };

/**
 * The page's wires' points, by key, as drawn at `zoom`. Each wire's way
 * (look `wireRoute`) is worked out again where its key changed (look
 * `wireKey`): at once where its ends moved - a wire is never drawn off its
 * ports - but where only what is near it moved, while this frame has time
 * for it and none waits before it (`WIRES_BUDGET`), else when its turn
 * comes, the longest waiting first: so that a card dragged among many
 * wires keeps up with the pointer, those it is not wired to following some
 * frames behind. Then the wires going round are moved apart where they
 * would run on one another, each into a lane of its own (look `wireLanes`)
 * - half a bond clear of `frames`, the page's sets and cards - and each
 * drawn through as many points as make it smooth at `zoom` (look
 * `pointsFor`, `byTurn`). A wire whose way, or lane, moved is eased there
 * by its drawing (`useEasedPoints`). Those of `keep` no longer given are
 * kept as they were, for a wire going to fade where it was.
 */
function useWirePoints(items: readonly WireItem[], frames: readonly Frame[], zoom: number, keep: readonly string[], moving: boolean): Map<string, Pt[]> {
  const at = zoomStep(zoom);
  const routed = useRef(new Map<string, Routed>());
  const drawn = useRef(new Map<string, { of: string; pts: Pt[] }>());
  const latest = useRef(new Map<string, WireItem>());
  latest.current = new Map(items.map((it) => [it.key, it]));
  // (who each wire is, in the line of those waiting)
  const who = useRef(new Map<string, object>());
  const whoOf = (key: string) => who.current.get(key) ?? who.current.set(key, {}).get(key)!;
  const [, redraw] = useState(0);
  const { invalidate } = useThree();
  // (let go: every wire worked out anew, its way kept while dragged forgotten - those whose ends did not move as their turn comes; and
  //  dragged or not as it is now, for one served late)
  const dragged = useRef(false);
  if (dragged.current && !moving) for (const r of routed.current.values()) r.key = "";
  dragged.current = moving;
  const keyOf = (it: WireItem) => wireKey(it.p, it.q, it.ends, it.ends?.aroundKey ?? 0);
  const work = (it: WireItem) => {
    const t = performance.now();
    // (the way it went before, kept while it still can - so that a card dragged past something makes its wires flip neither way, look
    //  `wireRoute` - but only while it is dragged: let go, or undone, worked out anew)
    const was = dragged.current ? routed.current.get(it.key)?.route.way : undefined;
    const route = wireRoute(it.p, it.q, it.ends && { from: it.ends.from, to: it.ends.to, lead: it.ends.lead, names: it.ends.names, above: it.ends.above, words: it.ends.words }, it.ends?.around ?? [], was);
    routed.current.set(it.key, { key: keyOf(it), p: it.p, q: it.q, route });
    WIRES_BUDGET.spend(performance.now() - t);
  };
  for (const it of items) {
    const d = routed.current.get(it.key);
    const key = keyOf(it);
    if (d && d.key === key) continue;
    if (!d || d.p.x !== it.p.x || d.p.y !== it.p.y || d.q.x !== it.q.x || d.q.y !== it.q.y || (WIRES_BUDGET.waiting === 0 && WIRES_BUDGET.left())) {
      work(it);
      WIRES_BUDGET.leave(whoOf(it.key));
    } else {
      WIRES_BUDGET.wait(whoOf(it.key), () => {
        const now = latest.current.get(it.key);
        if (!now || routed.current.get(it.key)?.key === keyOf(now)) return;
        work(now);
        redraw((n) => n + 1);
      });
      invalidate();
    }
  }
  // (those gone, and not fading: forgotten, and no longer waiting)
  const kept = new Set([...latest.current.keys(), ...keep]);
  for (const key of [...routed.current.keys()])
    if (!kept.has(key)) {
      routed.current.delete(key);
      drawn.current.delete(key);
      const me = who.current.get(key);
      if (me) WIRES_BUDGET.leave(me);
      who.current.delete(key);
    }
  useEffect(() => () => who.current.forEach((me) => WIRES_BUDGET.leave(me)), []);
  useFrame((state) => {
    WIRES_BUDGET.frame(state.clock.elapsedTime);
    if (!WIRES_BUDGET.waiting) return;
    WIRES_BUDGET.serve();
    invalidate();
  });
  // (those going round, into lanes: each wire's corners as moved - worked out again only where a way, or a frame, changed)
  type Laned = { corners: Pt[]; way: Pt[]; p: Pt; q: Pt; key: string };
  const lanes = useRef<{ of: string; laned: Map<string, Laned> } | null>(null);
  // (while a card or a set is dragged, the wires not on it keep the lanes they had - moved aside from their way as far as they were, where
  //  it goes the same way - and only those it moves, or makes go another way, put in lanes among them; all put in lanes anew once it is let go.
  //  As far aside as they were when it began, where they are as they were then: a lane taken in for a frame, to keep a frame's room, is
  //  not taken in for good - it is as wide again once the card has passed)
  const held = moving ? lanes.current?.laned : undefined;
  const began = useRef<Map<string, Laned> | null>(null);
  if (!moving) began.current = null;
  else if (!began.current) began.current = new Map(lanes.current?.laned ?? []);
  const round = [...routed.current.entries()].filter(([, r]) => r.route.corners);
  const holds = round.map(([key, r]) => {
    const h = held?.get(key);
    const c = r.route.corners!;
    const same = (l: Laned | undefined): l is Laned => !!l && l.p.x === r.p.x && l.p.y === r.p.y && l.q.x === r.q.x && l.q.y === r.q.y && l.way.length === c.length;
    if (!same(h)) return null;
    // (going the same way still - none of its corners further than a lane from where it was: else it goes another way, and is put in a lane anew)
    if (c.some((pt, i) => Math.hypot(pt.x - h.way[i].x, pt.y - h.way[i].y) >= WIRE_LANE)) return null;
    const b = began.current?.get(key);
    const from = same(b) ? b : h;
    return c.map((pt, i) => ({ x: pt.x + from.corners[i].x - from.way[i].x, y: pt.y + from.corners[i].y - from.way[i].y }));
  });
  const lanesOf = `${round.map(([key, r], i) => `${key}:${r.key}${holds[i] ? `*${holds[i]!.map((c) => `${c.x},${c.y}`).join(";")}` : ""}`).join("|")}#${framesHash(frames)}`;
  if (lanes.current?.of !== lanesOf) {
    const put = wireLanes(
      round.map(([, r]) => r.route.corners!),
      frames,
      holds,
    );
    lanes.current = { of: lanesOf, laned: new Map(round.map(([key, r], i) => [key, { corners: put[i], way: r.route.corners!, p: r.p, q: r.q, key: r.key }])) };
  }
  const laned = new Map([...lanes.current.laned].map(([key, l]) => [key, l.corners]));
  const out = new Map<string, Pt[]>();
  for (const [key, r] of routed.current) {
    const corners = laned.get(key);
    // (drawn again only where its way, or lane, or the zoom it is drawn at, changed)
    const of = `${r.key}|${at}|${corners ? corners.map((c) => `${c.x},${c.y}`).join(";") : ""}`;
    const had = drawn.current.get(key);
    if (had && had.of === of) {
      out.set(key, had.pts);
      continue;
    }
    const path = corners ? roundedWay(corners) : r.route.pts;
    const pts = byTurn(path, pointsFor(path, at));
    drawn.current.set(key, { of, pts });
    out.set(key, pts);
  }
  return out;
}

/** A zoom as the points a wire is drawn through are worked out at: by quarter steps of doubling, so that a wire is not worked out again for every frame of a zoom. */
const zoomStep = (zoom: number) => 2 ** (Math.round(Math.log2(zoom) * 4) / 4);

/**
 * A wire through `pts` as a ribbon on its line: each point twice, one to
 * either side of it by a unit normal (`normal`, signed), the ribbon's width
 * given when it is drawn (`widened`) - so that a zoom, which changes how wide
 * it is in the page's units, makes no geometry again.
 */
function ribbon(pts: readonly Pt[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const index: number[] = [];
  // (how far along it each point is, for a dash)
  const along: number[] = [];
  let run = 0;
  pts.forEach((pt, i) => {
    if (i > 0) run += Math.hypot(pt.x - pts[i - 1].x, pt.y - pts[i - 1].y);
    along.push(run, run);
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    positions.push(pt.x, pt.y, 0, pt.x, pt.y, 0);
    normals.push(nx, ny, -nx, -ny);
    if (i < pts.length - 1) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("ribbonNormal", new THREE.Float32BufferAttribute(normals, 2));
  g.setAttribute("along", new THREE.Float32BufferAttribute(along, 1));
  g.setIndex(index);
  return g;
}

/** A ribbon's material widened in its vertex shader, and dashed by it (pageGl/wireLook `patchWire`): its numbers set as it is drawn. */
function widened(material: THREE.Material, u: WireUniforms): void {
  material.onBeforeCompile = (shader) => patchWire(shader, u);
  material.customProgramCacheKey = () => "ribbon";
}

/**
 * How a wire is drawn at `zoom` on a screen of `dpr`: a page pixel and a
 * quarter wide, in world units - and, thinner than a device pixel, a device
 * pixel wide and as much fainter (`ink`: pageGl/units `thinLine`).
 */
export const wireWidth = (zoom: number, dpr: number) => thinLine(WIRE_PX * PX, devicePx(zoom, dpr));

/**
 * How much of a wire is seen: none as it is put down, all a moment later -
 * and back to none as it goes (`leaving`) - in a short ease, so that a wire
 * neither appears nor vanishes at once (theme/motion).
 */
function useFade(material: React.RefObject<THREE.Material | null>, leaving: boolean) {
  const from = useRef({ at: performance.now(), opacity: 0 });
  const was = useRef(leaving);
  const { invalidate } = useThree();
  if (was.current !== leaving) {
    was.current = leaving;
    from.current = { at: performance.now(), opacity: material.current?.opacity ?? 1 };
  }
  useFrame(() => {
    const m = material.current;
    if (!m) return;
    const goal = leaving ? 0 : 1;
    const t = Math.min(1, (performance.now() - from.current.at) / (DURATION.quick * 1000));
    const opacity = from.current.opacity + (goal - from.current.opacity) * t;
    if (opacity === m.opacity) return;
    m.opacity = opacity;
    invalidate();
  });
}

/**
 * A wire drawn from `p` to `q`; where it can be pointed at, a wider band round it that the pointer takes. It fades in as it
 * comes, and out as it goes (`leaving`). Into a running step (`running`), dashed, its dashes moving slowly towards the step -
 * a frame drawn thirty times a second - pointed at and selected too; it comes to be dashed, and solid again, in a quick ease.
 */
function WireLine({ target, color, zoom, onHover, onPress, leaving = false, running = false }: { target: Pt[]; color: string; zoom: number; onHover?: (on: boolean) => void; onPress?: (ev: PointerEvent) => void; leaving?: boolean; running?: boolean }) {
  // (as wide as the page draws it, fainter where thinner than a device pixel - `wireWidth`; taken by the pointer as wide on the screen at any zoom)
  const pts = useEasedPoints(target, zoom);
  const line = useMemo(() => ribbon(pts), [pts]);
  const hit = useMemo(() => (onHover && !leaving ? ribbon(pts) : null), [pts, !!onHover, leaving]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => line.dispose(), [line]);
  useEffect(() => () => hit?.dispose(), [hit]);
  const [uniforms] = useState(() => wireUniforms(running ? 1 : 0));
  const [hitUniforms] = useState(() => wireUniforms());
  const drawn = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false });
    widened(m, uniforms);
    return m;
  }, [uniforms]);
  const taken = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false });
    widened(m, hitUniforms);
    return m;
  }, [hitUniforms]);
  // (a frame asked for thirty times a second while the page is seen, the dashes going by the time between frames - none asked unseen,
  //  and the dashes still where the system asks for less motion: pageGl/runningTick)
  const moves = running && !leaving;
  const tick = useRunningMotion(moves);
  // (its colour eased to where it goes - a quick time, coming with EASE and going with EASE_LEAVE, as a frame's look is - from where it is: a wire
  //  pointed at, and one the pointer has left, never switches; a change begun while one runs turns round from the colour it has reached)
  const tint = useRef<{ from: THREE.Color; to: THREE.Color; at: number; lit: boolean; first: boolean }>({ from: new THREE.Color(color), to: new THREE.Color(color), at: 0, lit: false, first: true });
  const { invalidate: wake } = useThree();
  useEffect(() => {
    const t = tint.current;
    const to = new THREE.Color(color);
    if (t.first) {
      t.first = false;
      drawn.color.copy(to);
      t.from.copy(to);
      t.to.copy(to);
      return;
    }
    if (to.equals(t.to)) return;
    t.from.copy(drawn.color);
    t.to.copy(to);
    t.at = performance.now();
    t.lit = color === COLORS.highlight;
    wake();
  }, [drawn, color, wake]);
  useFrame(() => {
    const t = tint.current;
    if (easeWire(drawn.color, t, performance.now())) wake();
  });
  useEffect(
    () => () => {
      drawn.dispose();
      taken.dispose();
    },
    [drawn, taken],
  );
  const material = useRef<THREE.MeshBasicMaterial>(drawn);
  material.current = drawn;
  useFade(material, leaving);
  // (taking the pointer within its band of the line, as wide on the screen at any zoom: workflow/wireTaken)
  const takes = useMemo(() => wireRaycast(pts, hitUniforms.ribbonHalf), [pts, hitUniforms]);
  const { camera, gl, invalidate } = useThree();
  useFrame((_, dt) => {
    const z = (camera as THREE.OrthographicCamera).zoom || 1;
    const wire = wireWidth(z, gl.getPixelRatio());
    uniforms.ribbonHalf.value = wire.width / 2;
    uniforms.ribbonInk.value = wire.ink;
    uniforms.dashLength.value = DASH_PX * PAGE_PX;
    uniforms.dashGap.value = GAP_PX * PAGE_PX;
    hitUniforms.ribbonHalf.value = WIRE_HIT_PX / z / 2;
    const to = running ? 1 : 0;
    if (uniforms.dashed.value !== to) {
      uniforms.dashed.value = stepToward(uniforms.dashed.value, to, Math.min(dt * 1000, 1000 / 30), DURATION.quick * 1000);
      invalidate();
    }
    if (!moves) return;
    uniforms.dashAt.value = dashAdvance(uniforms.dashAt.value, tick.step(dt), DASH_SPEED, DASH_PX, GAP_PX);
    tick.ask(invalidate);
  });
  return (
    <group position={[0, 0, 0.012]}>
      <mesh geometry={line} material={drawn} renderOrder={WIRES_ORDER} />
      {hit && (
        <mesh
          geometry={hit}
          material={taken}
          raycast={takes}
          onPointerOver={(e) => {
            e.stopPropagation();
            onHover!(true);
          }}
          onPointerOut={() => onHover!(false)}
          onPointerDown={
            onPress &&
            ((e) => {
              // (the wire in front takes the press, as it takes the pointer: one of two lying along one lane, not both)
              e.stopPropagation();
              onPress(e.nativeEvent);
            })
          }
        />
      )}
    </group>
  );
}

/** A step's options that may take their value from a property, entry by entry (lib/boundOptions), as its open card offers them: none for a step that takes nothing in, or Render's. */
function bindsOf(s: WorkflowStep, flow: Parameters<typeof inputOf>[0], onBound: (bound: Record<string, string>) => void): ComponentProps<typeof StepCard>["binds"] {
  const by = byOf(s);
  const plugin = by !== "meno";
  if (plugin && (takesNothingBy(s.kind, by) || s.kind === "render")) return undefined;
  // (the names the entries coming in carry, each once, in the order first met)
  const names = new Set<string>();
  for (const m of inputOf(flow, s.id)?.molecules ?? []) for (const p of m.properties ?? []) for (const k of Object.keys(p ?? {})) names.add(k);
  return {
    can: (o) => bindable(o, !plugin),
    bound: s.bound ?? {},
    offered: [...names],
    onBind: (id, name) => {
      const next: Record<string, string> = { ...(s.bound ?? {}) };
      if (name == null) delete next[id];
      else next[id] = name;
      onBound(next);
    },
  };
}

/** The exits' names (workflow/exitNames), placed on the page as its other words by WebGL are (pageGl `usePlaced`), each where it is given. */
function ExitNames({ items, chip }: { items: readonly PageText[]; chip: Drawn | null }) {
  const [group, setGroup] = useState<THREE.Group | null>(null);
  // (none said, nothing placed: what is placed is drawn anew each time it is given)
  const anchor = items.length || chip ? group : null;
  const moved = <T extends { x: number; y: number }>(t: T, at: { x: number; y: number }): T => ({ ...t, x: t.x + at.x, y: t.y + at.y });
  usePlaced(
    anchor
      ? {
          key: "exit-names",
          anchor,
          control: true,
          draw: (at) => ({
            // (and what a held exit's set holds, said beside its port as the pointer is on it: workflow/exitNames `exitChip`)
            // (each name on a piece of the page of its own, so that no wire is drawn through its letters: `nameBacks`)
            shapes: [...nameBacks(items), ...(chip?.shapes ?? [])].map((s) => (s.kind === "box" ? { ...s, x0: s.x0 + at.x, x1: s.x1 + at.x, y0: s.y0 + at.y, y1: s.y1 + at.y } : moved(s, at))),
            texts: [...items, ...(chip?.texts ?? [])].map((t) => moved(t, at)),
          }),
        }
      : null,
  );
  return <group ref={setGroup} />;
}

/**
 * The layer of the page the sets and steps drawn in HTML lie on, at the page's scale. It is a React root of its own: with nothing on it,
 * as while a structure is dragged on a page of none, it is not rendered again.
 */
const CardsLayer = memo(function CardsLayer({ layer, children }: { layer: RefObject<HTMLDivElement | null>; children: ReactNode }) {
  return (
    <PageHtml transform distanceFactor={HTML_DISTANCE} position={[0, 0, 0]} zIndexRange={[18, 18]} pointerEvents="none">
      <div ref={layer} style={{ position: "relative", width: 0, height: 0 }}>
        {children}
      </div>
    </PageHtml>
  );
});

/** Where the steps' shut cards are drawn among the page's WebGL: over the sets' frames (FrameTabs `FRAMES_ORDER`), under the molecules' chips (PAGE_GL_ORDER) - as their HTML lay. */
const CARDS_ORDER = PAGE_GL_ORDER - 6;
/** Where what a step asks is drawn: over the steps' cards and their words, under the molecules' chips. */
const ASKED_ORDER = CARDS_ORDER + 2;
/** How close two presses on a set's tab come to name it anew, in ms: a double-click's. */
const DOUBLE_MS = 400;
/** Where the wires are drawn, and just over them, under all else, the piece of the page each input's name has (workflow/inputNames `inputBacks`). */
const WIRES_ORDER = 4;
const NAMES_ORDER = WIRES_ORDER + 0.5;
/** Where a workflow's small marks are drawn: under the sets' frames (FrameTabs `FRAMES_ORDER`), as their HTML lay before the sets. */
const MARKS_ORDER = FRAMES_ORDER - 0.9;
/** Where the ports are drawn: over the molecules' chips (PAGE_GL_ORDER, their words + 1), under a chip opened over the rest (pageGl/PagePlaced RAISED_ORDER). */
const PORTS_ORDER = PAGE_GL_ORDER + 4;

/** Frame `f` drawn `k` of the way out from `p` (1 itself, 0 the point): a result set folding into its exit's port. */
const towards = (f: Frame, p: { x: number; y: number }, k: number): Frame => ({ x0: p.x + (f.x0 - p.x) * k, x1: p.x + (f.x1 - p.x) * k, y0: p.y + (f.y0 - p.y) * k, y1: p.y + (f.y1 - p.y) * k });

/** A step with nothing left to answer. */
const NONE_WAIT: ReturnType<typeof waitingAt> = { waiting: [], answered: [], of: 0 };

/** A step's id from its card's key ("step:12"). */
const stepOfKey = (key: string) => Number(key.slice(key.indexOf(":") + 1));

/**
 * A press on what WebGL draws on the page, as the handlers here take one
 * from HTML: its button, where it is, its keys held, and its event's own
 * stopping.
 */
function asPress(e: PagePointer): ReactPointerEvent {
  const ev = e.event as PointerEvent;
  return {
    button: ev.button,
    buttons: ev.buttons,
    clientX: ev.clientX,
    clientY: ev.clientY,
    ctrlKey: ev.ctrlKey,
    metaKey: ev.metaKey,
    shiftKey: ev.shiftKey,
    altKey: ev.altKey,
    pointerId: ev.pointerId,
    nativeEvent: ev,
    stopPropagation: () => ev.stopPropagation(),
    preventDefault: () => ev.preventDefault(),
  } as unknown as ReactPointerEvent;
}

/**
 * A workflow on the page (docs/WORKFLOWS.md): its sets, its steps and the
 * wires between them, drawn at the page's scale - and the port on the
 * selection's right edge that makes it an input, while it holds whole
 * structures or molecules in 3D. Sets and steps are HTML laid on the
 * page, wires the canvas's own; what is dragged, drawn or pointed at is
 * worked here, and what changes the page is an edit to the document.
 */
export default function Workflow2D() {
  const store = useEditorStore();
  const sets = useEditor((s) => s.sets);
  const chipOver = useEditor((s) => s.chipOver);
  const steps = useEditor((s) => s.steps);
  const wires = useEditor((s) => s.wires);
  // (the sets that lie on the page: all but those drawn nowhere - held off it, their exits wired on, or an exit's for what its step
  //  sets aside, holding nothing: workflow/held - the same as long as those are, a card moved or not)
  const unseen = useMemo(() => unseenSets({ sets, wires, steps }), [sets, wires, steps]);
  const onPage = useMemo(() => (unseen.size ? sets.filter((b) => !unseen.has(b.id)) : sets), [sets, unseen]);
  // (the sets on the page as last drawn, and when each came onto it: a step's result set come within a fold's time grows out of its port)
  const seenSets = useRef<Set<number> | null>(null);
  const cameAt = useRef(new Map<number, number>());
  const model = useEditor((s) => s.model);
  const molecules3d = useEditor((s) => s.molecules3d);
  const pictures = useEditor((s) => s.pictures);
  const hoveredSet = useEditor((s) => s.hoveredSet);
  // (the frame the pointer is in, wherever in its outline - told once as it comes in and once as it goes out: pageGl/framePointed)
  const [pointedFrame, setPointedFrame] = useState<string | null>(null);
  const chosenSet = useEditor((s) => s.chosenSet);
  const hoveredWire = useEditor((s) => s.hoveredWire);
  const openStep = useEditor((s) => s.openStep);
  const choosingAtoms = useEditor((s) => s.choosingAtoms);
  // (the step last clicked, when, and whether it was open then: a double-click on it, open, shuts it - workflow/cardOpen)
  const clicked = useRef<CardClick | null>(null);

  // (the card just shut kept over the others while it shrinks back)
  const [shutting, setShutting] = useState<number | null>(null);
  const toldOpen = useRef<((open: number | null) => void) | null>(null);
  useEffect(() => {
    toldOpen.current ??= shuttingCard(setShutting, DURATION.base * 1000);
    toldOpen.current(openStep);
  }, [openStep]);
  const wireDrag = useEditor((s) => s.wireDrag);
  const wireRefused = useEditor((s) => s.wireRefused);
  const sel = useEditor((s) => s.sel);
  const sel3d = useEditor((s) => s.sel3d);
  const selPictures = useEditor((s) => s.selPictures);
  const turns3d = useEditor((s) => s.turns3d);
  const frames3d = useEditor((s) => s.frames3d);
  const jobsSeen = useEditor((s) => s.jobsSeen);
  const menoWorking = useEditor((s) => s.menoWorking);
  const readying = useEditor((s) => s.stepsReadying);
  const runsGoing = useEditor((s) => s.runsGoing);
  const selFlow = useEditor((s) => s.selFlow);
  const style3d = useStyle3D();
  const { camera, gl, invalidate } = useThree();
  // the workspace's styles in 3D - as it opens, and as they or Settings' change: the
  // result sets its molecules no longer fit laid out again (workflow/run
  // `fitResultSets`), frames and molecules going over to their new places
  useEffect(() => {
    store.getState().fitResultSets();
  }, [store, style3d]);
  // (each set's frame as it is drawn: on its way to where the document has it)
  const shownSets = useShownFrames(onPage);
  // (while the pointer is held, the set that letting go would give something to, or take a member out of: its frame shows it - eased in and
  //  out as a highlight is - and nothing after letting go: workflow/setSigns)
  const signs = useSetSigns();
  const signLevels = useEasedValues(
    new Map(onPage.flatMap((b) => [[`takes:${b.id}`, signs.get(b.id) === "takes" ? 1 : 0] as [string, number], [`letsGo:${b.id}`, signs.get(b.id) === "letsGo" ? 1 : 0] as [string, number]])),
    DURATION.quick * 1000,
  );
  const signOf = (id: number) => {
    const takes = eased(EASE, signLevels.get(`takes:${id}`) ?? 0);
    const letsGo = eased(EASE, signLevels.get(`letsGo:${id}`) ?? 0);
    return takes > 0 || letsGo > 0 ? { takes, letsGo } : undefined;
  };
  const shownOf = (b: WorkflowSet): Frame => shownSets.get(b.id) ?? b;
  // (each structure a step numbered - Enumerate's - its number under it, how it was made on pointing at it)
  const numbered = useMemo(() => numberedOn({ model }, sets), [model, sets]);
  // (each with its structure as that comes into view or leaves the page: ./besideDrawing)
  const numbersShown = useNumbersBeside(numbered);
  // (the positions an Enumerate step by substituents has chosen, numbered, while it is selected, open, or being chosen for)
  const positions = useMemo(
    () => positionMarks(model, steps, new Set([...selFlow.steps, ...(openStep != null ? [openStep] : []), ...(choosingAtoms ? [choosingAtoms.step] : [])])),
    [model, steps, selFlow, openStep, choosingAtoms],
  );
  // (who does a kind of step changes as plugins are added and taken away)
  useReaders((r) => r.state);
  // (where the programs installed separately that steps run are: looked for as such steps are put down, opened, changed)
  useInstalled((s) => s.where);
  const programsRun = useEditor((s) =>
    [...new Set(s.steps.flatMap((x) => installedFor(x.kind, byOf(x)).map((d) => `${byOf(x)}:${d.name}`)))].sort().join(" "),
  );
  useEffect(() => {
    for (const key of programsRun.split(" ").filter(Boolean)) {
      const [plugin, name] = key.split(":");
      void lookFor(plugin, name);
    }
  }, [programsRun]);

  // the jobs of the steps that run any, looked at while there are any - and
  // at once, so that a workspace opened with jobs under way picks them up;
  // often while the newest run is young (workflow/lookEvery)
  const anyRunning = useEditor((s) => s.steps.some((x) => x.running) || Object.keys(s.stepsReadying).length > 0);
  const newest = useEditor((s) => s.steps.reduce((t, x) => Math.max(t, x.running?.at ?? s.stepsReadying[x.id]?.since ?? 0), 0));
  useEffect(() => {
    if (!anyRunning) return;
    let t: ReturnType<typeof setTimeout>;
    const look = () => {
      void store.getState().lookAtJobs();
      t = setTimeout(look, lookEvery(Date.now() - newest));
    };
    look();
    return () => clearTimeout(t);
  }, [anyRunning, newest, store]);

  // the zoom: what a hair on the screen is on the page's layer of HTML (`--hair`), and how
  // many of the screen's pixels its pixel is (`--scale`); and, by
  // steps of a few per cent, what the wires are made as wide on the screen for
  const hoveredStep = useEditor((s) => s.hoveredStep);
  // (each Repeat's pass under way, where one runs: its tab says it - store `runRepeat`)
  const repeatPasses = useEditor((s) => s.repeatPasses);
  // (a chemist's set being named anew, by two presses on its tab)
  const [renaming, setRenaming] = useState<number | null>(null);
  // (a shut card's state pointed at: its words in full, in the page's tip)
  const [statePointed, setStatePointed] = useState<number | null>(null);
  // (a structure's number pointed at: how it was made, in the page's tip)
  const [recordPointed, setRecordPointed] = useState<string | null>(null);
  // (the port under the pointer: lit a little, as its HTML was on hover)
  const [portPointed, setPortPointed] = useState<string | null>(null);
  const [zoom, setZoom] = useState((camera as THREE.OrthographicCamera).zoom || 1);
  // (what a hair was last written as, on which layers, and the zoom the frame before)
  const hair = useRef<{ layer: HTMLDivElement | null; ports: HTMLDivElement | null; zoom: number; before: number; hair: number }>({ layer: null, ports: null, zoom: NaN, before: NaN, hair: NaN });
  const layer = useRef<HTMLDivElement>(null);
  const portsLayer = useRef<HTMLDivElement>(null);
  // the card opened over the rest - or shutting - as tall as it is now, in the page's units: the ports under it are not drawn
  const [cover, setCover] = useState<{ step: number; w: number; h: number } | null>(null);
  const over = openStep ?? shutting;
  useEffect(() => {
    if (over == null) return setCover(null);
    // (its HTML put on the page a frame or two after it is opened - the page's HTML is mounted apart: looked for until it is there)
    let watch: ResizeObserver | null = null;
    let frame = 0;
    let tries = 0;
    const find = () => {
      const el = layer.current?.querySelector<HTMLElement>(`[data-step-card="${over}"] > *`);
      if (!el) {
        if (tries++ < 60) frame = requestAnimationFrame(find);
        else setCover(null);
        return;
      }
      // (followed as it opens, and as it shuts: it grows and shrinks)
      const measure = () => setCover({ step: over, w: el.offsetWidth * PX, h: el.offsetHeight * PX });
      measure();
      watch = new ResizeObserver(measure);
      watch.observe(el);
    };
    find();
    return () => {
      cancelAnimationFrame(frame);
      watch?.disconnect();
    };
  }, [over]);
  // (a port drawn among the cards, made after the scale was last told - a result set's Into, as its step finishes: told it too)
  useLayoutEffect(() => {
    const z = hair.current.zoom;
    if (z > 0) layer.current?.querySelectorAll<HTMLElement>(".meno-port").forEach((el) => el.style.setProperty("--scale", `${z * PX}`));
  });
  useFrame(() => {
    const z = (camera as THREE.OrthographicCamera).zoom || 1;
    if (Math.abs(Math.log(z / zoom)) > 0.03) setZoom(z);
    // (written again only as utils/pageScale `zoomWritten` says - each write lays out every card again - and to a layer not yet written to)
    const still = z === hair.current.before;
    hair.current.before = z;
    const h = hair.current;
    // (a card's and a set's lines a page pixel - thinner than a device pixel, a device pixel wide and as much fainter (`--hair-ink`):
    //  written only while they are that thin, in steps - utils/pageScale `hairWritten` - so that zoomed in the cards are never laid out again for them)
    const fresh = h.layer !== layer.current || h.ports !== portsLayer.current;
    const hairPx = hairWritten(fresh ? NaN : h.hair, z, gl.getPixelRatio());
    if (hairPx != null)
      for (const el of [layer.current, portsLayer.current]) {
        el?.style.setProperty("--hair", `${hairPx}px`);
        el?.style.setProperty("--hair-ink", `${1 / hairPx}`);
      }
    // (the ports, laid out in the screen's pixels, their layer's scale undone on them: told it on their own layer only)
    if (fresh || zoomWritten(h.zoom, z, still)) {
      hair.current = { layer: layer.current, ports: portsLayer.current, zoom: z, before: z, hair: hairPx ?? h.hair };
      portsLayer.current?.style.setProperty("--scale", `${z * PX}`);
      // (and the ports drawn among the cards - a result set's Into - each on itself: the cards' layer told it would restyle them all)
      layer.current?.querySelectorAll<HTMLElement>(".meno-port").forEach((el) => el.style.setProperty("--scale", `${z * PX}`));
    } else {
      if (hairPx != null) hair.current = { ...h, hair: hairPx };
      if (h.zoom !== z) invalidate();
    }
  });

  // (what is under a point on the screen among what the page's WebGL takes the pointer for - a port a wire is let go on, a set's tab)
  const hitAt = useHitAt();
  const hitNow = useRef(hitAt);
  hitNow.current = hitAt;

  const worldOf = (cx: number, cy: number): Pt => {
    const r = gl.domElement.getBoundingClientRect();
    const p = pageAt(((cx - r.left) / r.width) * 2 - 1, -(((cy - r.top) / r.height) * 2 - 1), camera);
    return { x: p.x, y: p.y };
  };

  // (a card or a set being dragged: the wires not on it kept in their lanes till it is let go - `useWirePoints`)
  const [moving, setMoving] = useState(false);

  /**
   * A press followed: each move past MOV_PX, at its place on the page, and the button coming up - whether it moved; or lost, without a
   * click (`onCancel`), `lost` told. `held`: Meno's pointer kept over the whole page till it ends (theme/cursors).
   */
  const follow = (e: ReactPointerEvent, move: (p: Pt, ev: PointerEvent) => void, up: (moved: boolean, ev: PointerEvent) => void, held?: CursorName, lost?: () => void) => {
    e.stopPropagation();
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    const letCursorGo = held ? holdCursor(held) : null;
    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < MOV_PX) return;
      moved = true;
      move(worldOf(ev.clientX, ev.clientY), ev);
      invalidate();
    };
    const stop = () => {
      letCursorGo?.();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onCancel, true);
      window.removeEventListener("blur", onCancel);
      window.removeEventListener("keydown", onKey, true);
    };
    const onUp = (ev: PointerEvent) => {
      stop();
      up(moved, ev);
      invalidate();
    };
    // (the press lost without being let go - a gesture of the trackpad's or a pen's, or the window left: an end, but no click, and no drop -
    //  what was dragged stays where it was last moved; a wire being drawn let go, as Escape does)
    const onCancel = () => {
      stop();
      lost?.();
      setMoving(false);
      if (store.getState().wireDrag) store.getState().setWorkflowView({ wireDrag: null });
      invalidate();
    };
    // (Escape lets a wire being drawn go)
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape" || !store.getState().wireDrag) return;
      ev.preventDefault();
      ev.stopPropagation();
      stop();
      store.getState().setWorkflowView({ wireDrag: null });
      invalidate();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onCancel, true);
    window.addEventListener("blur", onCancel);
    window.addEventListener("keydown", onKey, true);
  };

  /** What lies under the pointer where a wire is let go: a port that takes or gives, empty space, or something else. */
  const dropTarget = (ev: PointerEvent): { take: WireTo } | { give: WireEnd } | "empty" | null => {
    // (a port: a step's input, or a set's giving - found by its shape on the page, as the page's WebGL takes the pointer - or one
    //  on a card opened over the rest, in its HTML)
    const port = hitAt({ x: ev.clientX, y: ev.clientY }, (key) => key.startsWith("port:"));
    const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
    const on = dropOn(port?.key ?? null, { take: el?.closest("[data-take]")?.getAttribute("data-take"), give: el?.closest("[data-give-set]")?.getAttribute("data-give-set") }, (x) => exitSets.get(`${x.step}:${x.exit}`)?.id);
    if (on) return on;
    if (el !== gl.domElement) return null;
    const s = store.getState();
    const onSomething =
      s.hovered.atomId != null || s.hovered.bondId != null || s.hovered3d || s.hoveredArrow != null || s.hoveredPlus != null || s.hoveredCaption != null || s.hoveredWire != null;
    return onSomething ? null : "empty";
  };

  /** A wire let go on a step's input: made, where it takes what the wire gives - else not, and the card says why. */
  const wireTo = (from: WireEnd, step: number, port: string) => {
    const st = store.getState();
    const why = wireRefusal(st, from, step, port);
    if (why) st.setWorkflowView({ wireRefused: { step, said: why } });
    else st.connect(from, step, port);
  };

  /** A wire drawn out of a set - a step's result set's from its exit's port on the card (place `wireStart`): into a step's input, or - let go on empty space - Quick Add there, at the steps that take it. */
  const drawFrom = (e: ReactPointerEvent, from: WireEnd) => {
    if (e.button !== 0) return;
    // (pictures - a Render step's - no step takes: no wire is drawn out of them)
    if (givesOf(store.getState(), from) === "pictures") return;
    store.getState().setWorkflowView({ wireDrag: { from, at: worldOf(e.clientX, e.clientY) }, wireRefused: null });
    follow(
      e,
      (at) => store.getState().setWorkflowView({ wireDrag: { from, at } }),
      (moved, ev) => {
        const st = store.getState();
        st.setWorkflowView({ wireDrag: null });
        // (a click, no wire drawn: a step's result set whose exit is wired on shown on the page, or held off it again - workflow/held)
        if (!moved) {
          st.exitPortClicked(from.set);
          return;
        }
        const there = dropTarget(ev);
        if (there && there !== "empty" && "take" in there) wireTo(from, there.take.step, there.take.port);
        else if (there === "empty") {
          const r = (gl.domElement.parentElement ?? gl.domElement).getBoundingClientRect();
          st.setQuickAdd({ at: worldOf(ev.clientX, ev.clientY), x: ev.clientX - r.left, y: ev.clientY - r.top, within: { width: r.width, height: r.height }, wire: from });
        }
      },
      "crosshair",
    );
  };

  /**
   * A press on a step's input: the wire into it picked up - into another, or
   * let go on nothing, deleted; of several, the one wired in last - or, with
   * none, one drawn back from it to a set.
   */
  const drawInto = (e: ReactPointerEvent, step: number, port: string) => {
    if (e.button !== 0) return;
    const st = store.getState();
    const was = newestWire(st, step, port);
    const at = worldOf(e.clientX, e.clientY);
    const drag = (p: Pt) => (was ? { from: was.from, at: p, was: was.id } : { to: { step, port }, at: p });
    st.setWorkflowView({ wireDrag: drag(at), wireRefused: null });
    follow(
      e,
      (p) => store.getState().setWorkflowView({ wireDrag: drag(p) }),
      (moved, ev) => {
        const s = store.getState();
        s.setWorkflowView({ wireDrag: null });
        if (!moved) return;
        const there = dropTarget(ev);
        if (was) {
          if (there && there !== "empty" && "take" in there) {
            const why = wireRefusal(s, was.from, there.take.step, there.take.port);
            if (why) s.setWorkflowView({ wireRefused: { step: there.take.step, said: why } });
            else s.rewire(was.id, there.take.step, there.take.port);
          } else s.removeWire(was.id);
        } else if (there && there !== "empty" && "give" in there) wireTo(there.give, step, port);
      },
      "crosshair",
    );
  };

  /**
   * A click on a set or a step that was not the whole selection as it was pressed - not selected, or one of more selected: it selected
   * alone, and nothing more (docs/WORKFLOWS.md, *Selected, then opened*); a step's click kept for a double-click (workflow/clickAgain).
   */
  const selectedByClick = (part: FlowPart) => {
    const step = selectedAlone(store, part, performance.now());
    if (step) clicked.current = step;
  };

  /**
   * A press on a set or step, as on an atom - Ctrl or ⌘ and a click takes
   * it into the selection or out of it; a selected one dragged drags the
   * whole selection; held still, it is taken with what belongs to it - a
   * set with what it holds, a step with every step wired to it - or the
   * selection kept, all of that in it (utils/holdPress). Whether it was
   * dealt with here. Let go where it was, `click` - a step opened, a set
   * made the current one - is told of a press on one that was the whole
   * selection as it was pressed: a click again; any other is selected
   * alone. An unselected one dragged first is its own drag, by the press
   * again (`passing`), from the move that showed it.
   */
  const asSelected = (e: ReactPointerEvent, part: FlowPart, click: () => void): boolean => {
    const st = store.getState();
    if (addsToSelection(e)) {
      e.stopPropagation();
      st.toggleFlowSel(part);
      return true;
    }
    if (passing) return false;
    const selected = "set" in part ? st.selFlow.sets.has(part.set) : st.selFlow.steps.has(part.step);
    const holds = holdsWith(e);
    if (!selected && !holds) return false;
    e.stopPropagation();
    const from = { x: e.clientX, y: e.clientY };
    const again = flowAlone(st, part);
    const letGo = () => {
      if (again) click();
      else selectedByClick(part);
    };
    const done = (_ev: PointerEvent, moved: boolean) => {
      if (!moved) letGo();
    };
    if (!holds) {
      dragSelection(store, worldOf, from, done);
      return true;
    }
    const thing = "set" in part ? ({ kind: "set", id: part.set } as const) : ({ kind: "step", id: part.step } as const);
    const own = () => {
      const s = store.getState();
      const it = "set" in part ? s.sets.find((b) => b.id === part.set) : s.steps.find((x) => x.id === part.step);
      if (!it) return;
      passing = true;
      try {
        if ("set" in part) dragSet(e, it as WorkflowSet);
        else dragStep(e, it as WorkflowStep);
      } finally {
        passing = false;
      }
    };
    holdOrMove(store, worldOf, e, thing, { moved: (m) => (selected ? dragSelection(store, worldOf, from, done, { first: m }) : own()), click: letGo }, { still: () => !pressMovedUnder(camera) });
    return true;
  };

  /** A set dragged by its tab, with all it holds, lined up with what is near as it goes (utils/guiding `guidedAlone`); clicked, chosen. */
  const dragSet = (e: ReactPointerEvent, set: WorkflowSet) => {
    if (e.button !== 0) return;
    // (clicked again - the whole selection as it was pressed - made the current set; any other click selects it alone: selectedByClick)
    if (asSelected(e, { set: set.id }, () => store.getState().setWorkflowView({ chosenSet: set.id }))) return;
    const gesture = `${performance.now()}`;
    const guide = guidedAlone(store, worldOf, { x: e.clientX, y: e.clientY }, { set: set.id }, (by, was) => store.getState().moveSet(set.id, by.x - was.x, by.y - was.y, gesture));
    follow(
      e,
      (_p, ev) => {
        setMoving(true);
        guide.move(ev);
      },
      (moved) => {
        guide.end();
        setMoving(false);
        if (!moved) selectedByClick({ set: set.id });
      },
      undefined,
      guide.end,
    );
  };

  /** A set sized by a side or a corner, as a conversation's frame is: never inside its members' room, a side dragged out kept where it is let go. */
  const sizeSet = (side: Side, e: ReactPointerEvent, set: WorkflowSet) => {
    if (e.button !== 0) return;
    const start = worldOf(e.clientX, e.clientY);
    const was = { x0: set.x0, y0: set.y0, x1: set.x1, y1: set.y1 };
    const gesture = `${performance.now()}`;
    follow(
      e,
      (p) => {
        const dx = p.x - start.x;
        const dy = p.y - start.y;
        const f = { ...was };
        if (side.includes("e")) f.x1 = was.x1 + dx;
        if (side.includes("w")) f.x0 = was.x0 + dx;
        if (side.includes("n")) f.y1 = was.y1 + dy;
        if (side.includes("s")) f.y0 = was.y0 + dy;
        store.getState().sizeSet(set.id, side, f, gesture);
      },
      () => {},
      FRAME_CURSOR[side],
    );
  };

  /** A step dragged by its card - a Repeat by its tab, with the steps it holds - lined up with what is near as it goes (utils/guiding `guidedAlone`); clicked, opened to its options, or shut. */
  const dragStep = (e: ReactPointerEvent, step: WorkflowStep) => {
    if (e.button !== 0) return;
    // (clicked again - the whole selection as it was pressed - opened to its options, or, the second of a double-click on it open, shut;
    //  any other click selects it alone: selectedByClick)
    const open = () => {
      const s = store.getState();
      const now = performance.now();
      const next = clickedOpen(s.openStep, step.id, clicked.current, now);
      clicked.current = { step: step.id, at: now, wasOpen: s.openStep === step.id };
      if (next !== s.openStep) s.setWorkflowView(next == null ? { openStep: null, choosingAtoms: null } : { openStep: next });
    };
    if (asSelected(e, { step: step.id }, open)) return;
    const gesture = `${performance.now()}`;
    const guide = guidedAlone(store, worldOf, { x: e.clientX, y: e.clientY }, { step: step.id }, (by) => store.getState().moveStep(step.id, step.x + by.x, step.y + by.y, gesture));
    follow(
      e,
      (_p, ev) => {
        setMoving(true);
        guide.move(ev);
      },
      (moved) => {
        guide.end();
        setMoving(false);
        if (!moved) selectedByClick({ step: step.id });
      },
      undefined,
      guide.end,
    );
  };

  /** A right-click on a set's tab or a step's card: its menu. */
  const menuOf = (kind: "set" | "step", id: number) => (e: ReactMouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    store.getState().setWorkflowView({ workflowMenu: { kind, id, clientX: e.clientX, clientY: e.clientY } });
  };

  // a step open to its options: shut by a double-click on its card, its Close, or Escape - never by itself: not by a press
  // elsewhere, a zoom, the selection, a run starting or ending; the page is worked on while its options are (workflow/cardOpen)
  useEffect(() => {
    if (openStep == null) return;
    const shut = () => store.getState().setWorkflowView({ openStep: null });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      shut();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [openStep, store]);

  // a set chosen: let go by a press anywhere but its tab, or Escape
  useEffect(() => {
    if (chosenSet == null) return;
    const letGo = () => store.getState().setWorkflowView({ chosenSet: null });
    const onPress = (e: PointerEvent) => {
      // (its tab is drawn by WebGL: what is under the press asked of the page's regions)
      const hit = e.target === gl.domElement ? hitNow.current({ x: e.clientX, y: e.clientY }) : null;
      if (!(hit?.key === `set:${chosenSet}` && hit.part === "tab")) letGo();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // (taken: the set let go first, the column left open)
      e.preventDefault();
      letGo();
    };
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [chosenSet, store, gl]);

  // --- what is drawn ---------------------------------------------------------
  // (what the sets hold and the steps take in: of a stack of drawings, every record, not the one shown alone - workflow/wholeFlow)
  const flow = useEditor(useShallow(wholeFlow));
  const waits = useMemo(() => new Map(steps.filter((s) => (s.ran?.asked || s.ran?.answered) && !s.running).map((s) => [s.id, waitingAt(flow, s)])), [flow, steps]);
  const stepById = useMemo(() => new Map(steps.map((s) => [s.id, s])), [steps]);
  // (which conversations' frames hold a step that asks, and which its questions are handed to: one taken away since holds none)
  const conversations = useEditor((s) => s.conversations);
  const handing = useMemo(
    () => new Map(steps.filter((s) => waits.has(s.id)).map((s) => [s.id, { holding: conversations.filter((c) => stepWithin(s, c.wholePage ? { page: true } : { frame: c })).map((c) => c.id), ...(conversations.some((c) => c.id === s.handed) ? { handed: s.handed } : {}) }])),
    [steps, waits, conversations],
  );
  const setById = useMemo(() => new Map(sets.map((b) => [b.id, b])), [sets]);
  /** The same of a set whose rows are to check, and what is proposed for them. */
  const rowsHanding = (id: number) => {
    const b = setById.get(id);
    return b && { proposed: b.proposed, holding: conversations.filter((c) => setWithin(b, c.wholePage ? { page: true } : { frame: c })).map((c) => c.id), ...(conversations.some((c) => c.id === b.handed) ? { handed: b.handed } : {}) };
  };
  // (each step's exits' sets, by step and exit: a port drawn for each)
  const exitSets = useMemo(() => new Map(sets.flatMap((b) => (b.made ? [[`${b.made.step}:${b.made.exit}`, b] as const] : []))), [sets]);
  const renamed = renaming != null ? setById.get(renaming) : undefined;
  // (each exit's name beside its port where its set is on no page beside it - held off it - to name it: workflow/exitNames)
  // (and the exit whose port the pointer is on, where its set is held and holds anything: said beside its port, its step's names gone meanwhile)
  const hoveredExit = useEditor((s) => s.hoveredExit);
  const saying = useMemo(() => {
    const b = hoveredExit != null ? sets.find((x) => x.id === hoveredExit) : undefined;
    return b?.made && (b.collection?.length || b.drawnCollection?.length) && !onPage.some((x) => x.id === b.id) ? b : undefined;
  }, [hoveredExit, sets, onPage]);
  const namesAll = useMemo(() => {
    const shown = new Set(onPage.map((b) => b.id));
    return exitNames(steps, (step, exit) => {
      const b = exitSets.get(`${step}:${exit}`);
      return b && !shown.has(b.id) ? setName(b, steps) : null;
    });
  }, [steps, exitSets, onPage]);
  const saidOf = saying?.made?.step;
  const stepNames = useMemo(() => (saidOf == null ? namesAll : namesAll.filter((t) => !t.key.startsWith(`exit:${saidOf}:`))), [namesAll, saidOf]);
  // (the room each takes beside its card, said just now or not: no wire of that card runs through it - workflow/exitNames `exitWords`)
  const words = useMemo(() => exitWords(namesAll), [namesAll]);
  // (a set of a PDF's compounds gives from two ports - its own and To check (flow `setsAside`): how many rows each gives now, as the
  //  page changes - an answered row goes from the one to the other - said in the page's tip on its port)
  const aside = useMemo(
    () =>
      new Map(
        onPage.flatMap((b) =>
          setsAside(b) ? [[b.id, { own: wiredMembers(flow, { set: b.id }, b).structures.length, check: wiredMembers(flow, { set: b.id, exit: TO_CHECK }, b).structures.length }] as const] : [],
        ),
      ),
    [flow, onPage],
  );
  // (and what it asks of its rows to check, on a card beside that exit: workflow/rowsAsked)
  const checks = useMemo(() => new Map(onPage.flatMap((b) => (aside.get(b.id)?.check ? [[b.id, rowsAsked(flow, b)] as const] : []))), [flow, onPage, aside]);
  /** Where a step's result set's exit gives on its card (place `exitStart`): the port its wires, and the line to the set where it is on the page, leave from. */
  const exitGives = (b: WorkflowSet): Pt | null => {
    const s = b.made ? stepById.get(b.made.step) : undefined;
    return s && b.made ? exitStart(s, b.made.exit) : null;
  };
  /** Where a wire out of a set starts (place `wireStart`): a step's result set's at its exit's port on the card, held or not; a set the chemist made, at its frame's right side, as it is drawn - its own port, or its *To check* (look `givesAt`). */
  const gives = (end: WireEnd): Pt | null => {
    const b = setById.get(end.set);
    return b ? (exitGives(b) ?? givesAt(shownOf(b), end.exit)) : null;
  };
  // (a step whose options are its role's starts from Settings' choices for it: those changed, its card and state follow)
  const settingsOptions = useAppSettings((s) => s.options);
  // (Meno's steps working in turns, Duplicates and As conformers: running, as a step with jobs is)
  // (a structure redrawn, said to be the same compound once its identity is known: asked again as that lands)
  const answered = useIdentitiesAnswered((s) => (identityWaited(flow.model) ? s.answered : 0));
  // (Settings' choices are read where the options are worked out, not passed in: a dependency all the same)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const states = useMemo(() => new Map(steps.map((s) => [s.id, menoWorking[s.id] || (readying[s.id] && !s.running) ? ("running" as const) : stateInRuns(flow, s, byOf(s), runsGoing, repeatPasses)])), [flow, steps, menoWorking, readying, runsGoing, repeatPasses, settingsOptions, answered]);
  // how each running step's jobs are getting on, as last looked at - and how long the quietest running one has written nothing, past what Settings says
  const quietAfter = useAppSettings((s) => s.calculations.quietAfterMin ?? QUIET_AFTER_MIN);
  const runs = useMemo(() => runViews({ steps, jobsSeen, readying, menoWorking, passes: repeatPasses, quietAfter }), [steps, jobsSeen, readying, menoWorking, repeatPasses, quietAfter]);
  // each set's name and count: what it holds, worked out as the page changes, not as the pointer moves
  const setInfo = useMemo(
    () =>
      new Map(
        sets.map((b) => {
          const count = countOf(flow, b);
          const counted = countSaid(b, count, count.holds === "structures" ? [...saltsSaid(flow, b), ...schemeSaid(flow, b)] : []);
          // (a large result set: what it holds, said large in its frame)
          // (structures drawn held, none of them on the page: summed up in its frame too - those it shows are on the page, and it says how many)
          const summary =
            b.collection || (b.drawnCollection && count.entries <= b.drawnCollection.length)
              ? {
                  count: count.entries.toLocaleString("en-US"),
                  nouns:
                    count.holds === "conformers"
                      ? `${count.entries === 1 ? "conformer" : "conformers"} of ${plural(count.compounds, "compound")}`
                      : count.holds === "structures"
                        ? count.entries === 1
                          ? "structure"
                          : "structures"
                        : count.entries === 1
                          ? "compound"
                          : "compounds",
                }
              : undefined;
          const round = b.made?.exit === REPEAT_OUT ? repeatPasses[b.made.step] : undefined;
          if (round) return [b.id, { name: setName(b, steps), count: outGoingRound(steps.find((s) => s.id === b.made!.step)!, round, count.entries > 0), summary }];
          return [b.id, { name: setName(b, steps), count: `${counted}${b.unread ? ` · ${b.unread.toLocaleString("en-US")} not read` : ""}${b.keep === false && count.entries ? " · not kept" : ""}`, summary }];
        }),
      ),
    [flow, sets, steps, repeatPasses],
  );

  // while a wire is drawn: the ports that would take it lit, the others faint
  const portLook = (side: "take" | "give", id: WireEnd | WireTo): PortLook => {
    if (!wireDrag) return "plain";
    if (side === "take" && wireDrag.from && "port" in id) return canWire(flow, wireDrag.from, id.step, id.port) ? "lit" : "plain";
    if (side === "give" && wireDrag.to != null && "set" in id) return canWire(flow, id, wireDrag.to.step, wireDrag.to.port) ? "lit" : "plain";
    if (side === "give" && wireDrag.from && "set" in id && sameEnd(id, wireDrag.from)) return "lit";
    return "plain";
  };

  // the selection, where it holds whole structures or molecules in 3D: the frame an input set would take, round its labels as they are drawn -
  // none where any of it lies in a set already: a port there is the set's, shown as the set is
  const drawing = useDrawnLayout();
  const labels = useMemo(() => labelReach(drawing.layout, drawing.atoms, drawing.opts), [drawing.layout, drawing.atoms, drawing.opts]);
  const asSet = useMemo(
    () => (selectionInSet({ model, molecules3d, pictures }, sel.atoms, sel3d, onPage) ? null : selectionFrame(model, sel.atoms, molecules3d, sel3d, style3d, turns3d, frames3d, labels)),
    [sel, sel3d, model, molecules3d, pictures, onPage, style3d, turns3d, frames3d, labels],
  );

  /** The selection made a set, an input, and a wire drawn out of it. */
  const setFromSelection = (e: ReactPointerEvent) => {
    if (e.button !== 0 || !asSet) return;
    const st = store.getState();
    const id = st.addSet(asSet);
    st.clearSel();
    drawFrom(e, { set: id });
  };

  /** A chart's point pressed: the molecule it is of chosen, at its frame - where it is on the page. */
  const showEntry = (entry: string | undefined) => {
    const st = store.getState();
    const on = entryOnPage(st, entry);
    if (!on) return;
    st.selectMolecules3d([on.molecule]);
    st.setFrame3d(on.molecule, on.frame);
  };

  const hover = (patch: Partial<Pick<EditorState, "hoveredSet" | "hoveredStep" | "hoveredWire">>) => store.getState().setWorkflowView(patch);
  // (a wire is lit only while the pointer is on it: not on after it has gone on to a tab, a card or a port, which take the pointer from it)
  const noWire = () => {
    if (store.getState().hoveredWire != null) hover({ hoveredWire: null });
  };
  const unhover = (key: "hoveredSet" | "hoveredStep" | "hoveredWire", id: number) => {
    if (store.getState()[key] === id) hover({ [key]: null });
  };

  // a wire being drawn: from its port to the pointer, or from the pointer to the step it is drawn back from
  const drawn = (() => {
    if (!wireDrag) return null;
    if (wireDrag.from) {
      const p = gives(wireDrag.from);
      return p ? { p, q: wireDrag.at } : null;
    }
    const s = wireDrag.to != null ? stepById.get(wireDrag.to.step) : undefined;
    return s && wireDrag.to ? { p: wireDrag.at, q: stepTakes(s, wireDrag.to.port) } : null;
  })();

  // (a step's result set folds into its exit's port as it is held off the page, and grows out of it as it is shown again: about
  //  that port, where it stands on the layer - workflow/held; those come onto the page within the fold's time, growing)
  const foldAbout = (b: WorkflowSet): CSSProperties | undefined => {
    const p = exitGives(b);
    if (!p) return undefined;
    const at = onLayer(p.x, p.y);
    return { position: "absolute", left: 0, top: 0, width: 0, height: 0, transformOrigin: `${at.left}px ${at.top}px` };
  };
  const now = performance.now();
  if (seenSets.current) for (const b of onPage) if (b.made && !seenSets.current.has(b.id)) cameAt.current.set(b.id, now);
  seenSets.current = new Set(onPage.map((b) => b.id));
  const growing = (id: number) => now - (cameAt.current.get(id) ?? -Infinity) < DURATION.base * 1000;
  // (what a held exit's set holds, in a large set's words: its frame's summary - workflow/exitNames `exitChip`)
  const chip = useMemo(() => {
    const info = saying ? setInfo.get(saying.id) : undefined;
    const p = saying ? exitGives(saying) : null;
    return saying && info?.summary && p ? exitChip(`exit-chip:${saying.id}`, info.name, `${info.summary.count} ${info.summary.nouns}`, p) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- exitGives: of the steps, which are among these
  }, [saying, setInfo, steps]);
  // (the exits' names, and beside each PDF's compounds' set's To check port its name: where its frame stands as drawn)
  const names = useMemo(
    () => [...stepNames, ...onPage.flatMap((b) => (aside.has(b.id) ? [checkName(b.id, checkGives(shownSets.get(b.id) ?? b), TO_CHECK_NAME)] : []))],
    [stepNames, onPage, aside, shownSets],
  );
  // sets and steps, each drawn as it is - and those just gone, as they last were, fading out; the steps' cards shut drawn by WebGL
  const faceList: CardFaceOf[] = [];
  // (an input's port that several wires come into: the names of the sets they come from, in the order it takes them - flow `wiresInto`)
  const wiredFrom = new Map(
    steps.flatMap((s) => {
      const ports = inputsFor(s.kind, byOf(s));
      return ports.flatMap((p) => {
        const sources = sourcesInto(flow, s.id, ports.length > 1 ? p.id : undefined);
        return sources.length > 1 ? [[takeKey(s.id, p.id), sources.map((x) => setInfo.get(x.set.id)?.name ?? x.name)] as const] : [];
      });
    }),
  );
  // (how far each has its count, as it comes: a named one's name moves out of its way - look `countRoom`)
  const countsIn = useEasedValues(new Map(steps.flatMap((s) => inputsFor(s.kind, byOf(s)).map((p) => [takeKey(s.id, p.id), wiredFrom.has(takeKey(s.id, p.id)) ? 1 : 0] as const))), DURATION.quick * 1000);
  const askedList: { step: number; x: number; y: number; waiting: readonly Waiting[]; answered: readonly Answered[]; of: number }[] = [];
  // (and of each step that failed or cannot run, why: said in the mark beside its card's top right corner - NotesMark3D)
  const whyList: { key: number; why: string; x: number; y: number }[] = [];
  const parts = [
    // (what a set holds - a summary, a table, a chart - in HTML: its frame and tab by WebGL, `setTabs`; its name written anew too, `PageField`;
    //  a step's result set's folding into its exit's port as it is held, and growing out of it as it is shown again)
    ...onPage.flatMap((b) => {
      const info = setInfo.get(b.id)!;
      const f = shownOf(b);
      if (!info.summary && !b.table && !b.number && !b.chart) return [];
      return [
        <div key={`b${b.id}`} className={b.made && growing(b.id) ? "meno-fold-in" : undefined} style={b.made ? foldAbout(b) : undefined}>
        <div style={onLayer(f.x0, f.y1)}>
          <SetFrame
            set={{ ...b, ...f }}
            name={info.name}
            {...(info.summary ? { summary: info.summary, onOpenTable: () => store.getState().readSetTable(b.id) } : {})}
            onContextMenu={menuOf("set", b.id)}
            {...(b.chart ? { onEntry: showEntry } : {})}
          />
        </div>
        </div>,
      ];
    }),
    ...steps.flatMap((s) => {
      const info = kindInfo(s.kind);
      const doer = doerOf(s);
      // (an Energy diagram's: lists of what comes into its Levels)
      const diagram = s.kind === "energy-diagram";
      // (Duplicates' on structures drawn: without its mirror images, which identity decides - kept for when molecules in 3D come in again)
      const into = info.notOnDrawn ? wiresInto(flow, s.id)[0] : undefined;
      const onDrawn = into ? givesOf(flow, into.from) === "structures" : false;
      // (Conformers' on molecules in 3D: nothing of rounds, which are for structures drawn - flow `searchesSolids`)
      const once = searchesSolids(flow, s);
      const offered = diagram ? diagramOptions(flow, s, stepOptions(s)) : onDrawn ? optionsTaking(s.kind, stepOptions(s), "structures") : once ? askedOnce(stepOptions(s)) : stepOptions(s);
      // (inside a Repeat none asks, one so set before it was put there still saying it is: workflow/asked)
      const takes = repeatHolding(flow, s.id) != null && !asks(s.kind, s.options) ? offered.map((o) => (o.type === "choice" ? { ...o, choices: o.choices.filter((c) => c.value !== ASK) } : o)) : offered;
      const own = diagram ? diagramValues(takes, s.options) : s.options;
      // (Add's: its formula, the number wired into its Number with it, where one is)
      // (Filter's: its conditions by what comes into it, workflow/filterAsks)
      const filters = s.kind === "filter" ? filterAsks(flow, s, byOf) : undefined;
      const how = filters ? filters.how : s.kind === "add" ? addHow(optionsOf(takes, own), wiresInto(flow, s.id, "number").length > 0) : howOf(takes, own, byOf(s) === "meno" ? info.how : undefined, s.bound);
      const run = runs.get(s.id);
      const state = run?.waiting ? "waiting" : (states.get(s.id) ?? "ready");
      const missing = notReadyFor(s, once) ?? (diagram ? diagramNeeds(flow, s) : filters?.needs);
      const from = resultsFrom(flow, s);
      const who = doer?.name ?? "Nothing added";
      // (shut, drawn by WebGL - pageGl/cardFace; opened, or shrinking back once shut, its HTML over it: the one HTML on the page.
      //  The face stays drawn under its HTML, whole, so that the HTML alone fades in over it and out off it - one layer
      //  crossing, the card never paler than it is)
      {
        const line = wireRefused?.step === s.id ? refusedState(wireRefused.said) : cardState(state, s.ran?.said, run?.view, Date.now(), missing, from, s.ran?.anew);
        if (line.why) whyList.push({ key: s.id, why: line.why, x: s.x + CARD_W, y: s.y });
        const inputs = inputsFor(s.kind, byOf(s));
        // (under its opened HTML: its inputs' names are the HTML's, and its state's icon still - nothing drawn twice, nothing turning unseen)
        const under = openStep === s.id || shutting === s.id;
        faceList.push({
          key: `step:${s.id}`,
          x: s.x,
          y: s.y,
          icon: info.icon,
          who,
          summary: [info.name, how && how !== line.text && how !== line.why ? how : ""].filter(Boolean).join(" \u00b7 "),
          state: under ? { ...line, turning: false } : line,
          ...(state === "running" && run?.view.line ? { said: run.view.line, ...(s.kind === "render" ? { saidInWords: true as const } : {}) } : {}),
          ...(state === "running" && run && (run.view.share != null || run.view.total > 1) ? { progress: run.view.share ?? run.view.ended / run.view.total } : {}),
          // (how long it has run goes on by the second on the card, whole there: not said again beside it, standing still)
          stateTip: [line.clock ? "" : line.text, s.ran?.named].filter(Boolean).join("\n"),
          selected: selFlow.steps.has(s.id),
          inputs: inputs.length > 1 && !under ? inputs.map((p) => p.name) : [],
          inputRooms: inputs.map((p) => (countsIn.get(takeKey(s.id, p.id)) ?? 0) * countRoom(Math.max(2, wiredFrom.get(takeKey(s.id, p.id))?.length ?? 0))),
          high: cardHighOf(s.kind) / PX,
        });
      }
      // (what its last run left for the person to say, and what they said: a card of its own under this one, whatever its height now - workflow/asked)
      const { waiting, answered: had, of } = waits.get(s.id) ?? NONE_WAIT;
      if (waiting.length || had.length) askedList.push({ step: s.id, x: s.x, y: s.y - cardLines(faceList[faceList.length - 1]).height * PX - ASKED_GAP, waiting, answered: had, of });
      if (openStep !== s.id && shutting !== s.id) return [];
      return [
        // (its top at its place: the card grows downwards as it opens - over the cards below it)
        <div key={`s${s.id}`} data-step-card={s.id} style={onLayer(s.x, s.y, openStep === s.id || shutting === s.id)}>
          <StepCard
            step={s}
            info={info}
            who={who}
            how={how}
            state={state}
            run={run?.view}
            missing={missing}
            from={from}
            {...(wireRefused?.step === s.id ? { refused: wireRefused.said } : {})}
            selected={selFlow.steps.has(s.id)}
            open={openStep === s.id}
            onClose={() => store.getState().setWorkflowView({ openStep: null, choosingAtoms: null })}
            inputs={inputsFor(s.kind, byOf(s)).map((p) => ({ id: p.id, name: p.name, look: portLook("take", { step: s.id, port: p.id }), wires: wiredFrom.get(takeKey(s.id, p.id))?.length }))}
            optionList={takes}
            options={optionsOf(takes, own)}
            kinds={kindsOf(byOf(s)).map((k) => ({ kind: k, name: kindInfo(k).name }))}
            runs={runRows(s)}
            drops={openStep === s.id ? droppedBy(flow, stepsRun(flow, [s.id])) : undefined}
            onOptions={(values) => store.getState().updateStep(s.id, { options: diagram ? diagramKept(values, optionsOf(takes, own), s.options) : onDrawn || once ? { ...s.options, ...values } : values })}
            binds={openStep === s.id ? bindsOf(s, flow, (bound) => store.getState().updateStep(s.id, { bound })) : undefined}
            choosing={choosingAtoms?.step === s.id ? choosingAtoms.option : null}
            asks={!!optionsNeed(s, once)}
            onChoose={(option) => store.getState().chooseAtomsFor(s.id, option)}
            onKind={(kind) => store.getState().updateStep(s.id, { kind })}
            onShowRun={(index) => store.getState().showRun(s.id, index)}
            onKeepRun={(index, keep) => store.getState().keepRunOf(s.id, index, keep)}
            onCardDown={(e) => dragStep(e, s)}
            onContextMenu={menuOf("step", s.id)}
            onHover={(on) => (on ? hover({ hoveredStep: s.id }) : unhover("hoveredStep", s.id))}
          />
          {/* (its inputs' ports over it, as the page's other ports are over the cards: a wire drawn into it while it is open) */}
          {inputsFor(s.kind, byOf(s)).map((p, k, all) => (
            <Port
              key={`take:${p.id}`}
              look={portLook("take", { step: s.id, port: p.id })}
              label={all.length > 1 ? `${p.name} into ${info.name}` : `Into ${info.name}`}
              data={{ "data-take": `${s.id}:${p.id}` }}
              onPointerDown={(e) => drawInto(e, s.id, p.id)}
              style={{ left: 0, top: portDown(k) / PX }}
              of={CARD_H / PX}
            />
          ))}
          {/* (and its exits' ports down its right edge: a wire drawn out of one drawn out of that exit's set) */}
          {exitsOf(s.kind).map((x, k, all) => {
            const b = exitSets.get(`${s.id}:${x.id}`);
            return b ? (
              <Port
                key={`exit:${x.id}`}
                look={portLook("give", { set: b.id })}
                label={all.length > 1 ? `${setInfo.get(b.id)?.name ?? x.name} out of ${info.name}` : `Out of ${info.name}`}
                data={{ "data-give-set": String(b.id) }}
                onPointerDown={(e) => drawFrom(e, { set: b.id })}
                onContextMenu={(e) => {
                  // (its menu over what the port says: that gone, said again as the pointer next comes onto it)
                  store.getState().exitPortHovered(b.id, false);
                  menuOf("set", b.id)(e);
                }}
                onHover={(on) => store.getState().exitPortHovered(b.id, on)}
                style={{ left: CARD_W / PX, top: portDown(k) / PX }}
                of={CARD_H / PX}
              />
            ) : null;
          })}
        </div>,
      ];
    }),
  ];
  // (kept as long as a fold takes, the longest of what goes)
  const shownParts = usePresence(parts, (el) => String(el.key), DURATION.base * 1000);
  // each position an Enumerate step chose, numbered, and each structure a step numbered, its number under it - how it was made in the
  // page's tip as it is pointed at (pageGl/workflowMarks)
  const marks = { shapes: [] as Shape[], texts: [] as PageText[], regions: [] as Region[], tip: null as PageTipAt | null };
  for (const m of positions) {
    const b = positionBadge(`position:${m.key}`, m.x, m.y, m.n, 2);
    marks.shapes.push(b.shape);
    marks.texts.push(b.text);
  }
  for (const { item: n, strength, left } of numbersShown) {
    const tip = [recordHow(n.record), recordWhy(n.record)].filter(Boolean).join(" \u00b7 ");
    const r = recordLabel(`record:${n.key}`, n.x, n.y - NOMINAL_BOND_LENGTH / 2, `#${recordNumber(n.record)}`, !!tip && !left);
    marks.texts.push(strength < 1 ? { ...r.text, opacity: strength } : r.text);
    if (r.region) marks.regions.push(r.region);
    if (recordPointed === r.text.key && r.region) {
      const q = "rect" in r.region ? r.region.rect : null;
      if (q) marks.tip = { key: r.text.key, text: tip, x: (q.x0 + q.x1) / 2, y: (q.y0 + q.y1) / 2, w: q.x1 - q.x0, h: q.y1 - q.y0 };
    }
  }
  const onMarks: HitHandlers = { hover: (key, _part, on) => setRecordPointed((was) => (on ? key : was === key ? null : was)) };
  // the sets' frames and tabs, by WebGL (pageGl/FrameTabs): a set's name and count along its top; its line darker while its tab is
  // pointed at, Meno's colour chosen - eased from one to the next (`levelOf`)
  // (its name and count kept inside its frame, beside what else stands in their line; all of them in the tip where they are cut)
  const setTabs: FrameTab[] = onPage.map((b) => {
    const info = setInfo.get(b.id)!;
    const box = shownOf(b);
    const said = tabInside({ icon: "copies", name: info.name, status: info.count }, box, info.summary && b.collection ? openTableWidth() : 0);
    if (said.whole && hoveredSet === b.id && renaming !== b.id)
      marks.tip ??= { key: `set-name:${b.id}`, text: said.whole, x: (box.x0 + box.x1) / 2, y: box.y1 - NAME_DOWN, w: box.x1 - box.x0, h: 2 * NAME_DOWN };
    const maker = b.made ? stepById.get(b.made.step) : undefined;
    return {
      key: `set:${b.id}`,
      box,
      tone: chosenSet === b.id || selFlow.sets.has(b.id) ? "chosen" : hoveredSet === b.id ? "hover" : "rest",
      // (its words left to the field over its tab while it is named anew)
      tab: renaming === b.id ? { icon: maker ? kindInfo(maker.kind).icon : "copies", name: "" } : { icon: maker ? kindInfo(maker.kind).icon : "copies", name: said.tab.name, status: said.tab.status },
      nameOnly: true,
      sign: signOf(b.id),
      // (its sides and corners sized by hand, where its frame is its members' room)
      ...(sizedByHand(b) ? { edges: true as const } : {}),
    };
  });
  // a Repeat's frame round the steps it runs pass by pass (workflow/repeat), by WebGL as a set's is: dashed and quiet, its tab "Repeat"
  // and the pass under way; its card at its top left is the step's own
  const repeatTabs: FrameTab[] = steps.flatMap((s) => {
    if (s.kind !== "repeat" || !s.frame) return [];
    const at = repeatPasses[s.id];
    const status = at ? passSaid(at) : undefined;
    return [
      {
        key: `repeat:${s.id}`,
        box: repeatBox({ x: s.x, y: s.y, frame: s.frame }),
        tone: selFlow.steps.has(s.id) ? ("chosen" as const) : hoveredStep === s.id ? ("hover" as const) : ("rest" as const),
        loop: true as const,
        tab: { icon: "repeat", name: "Repeat", ...(status ? { status } : {}) },
        nameOnly: true as const,
      },
    ];
  });
  // (each tab's look eased - pointed at, and chosen, each on its own, a quick time: it comes with EASE and goes with EASE_LEAVE, as a highlight
  //  does (docs/LOOK.md), so its line never jumps, goes straight from where it is to where it is going, and arrives softly either way)
  // (what the pointer is told against: each shown outline, and as far past it as its ports reach)
  const pointFrames = [...setTabs, ...repeatTabs].map((t) => ({ key: t.key, box: t.box, pad: (PORT_PAGE_PX * PX) / 2 }));
  const lookTargets = new Map<string, number>();
  for (const t of [...setTabs, ...repeatTabs]) {
    lookTargets.set(`pointed:${t.key}`, pointedFrame === t.key ? 1 : 0);
    lookTargets.set(`chosen:${t.key}`, t.tone === "chosen" ? 1 : 0);
  }
  const lookLevels = useEasedValues(lookTargets, DURATION.quick * 1000);
  const shaped = (key: string) => {
    return lookShaped(lookLevels.get(key) ?? 0, lookTargets.get(key) === 1 ? 1 : 0);
  };
  const levelOf = <T extends FrameTab>(t: T): T => ({ ...t, look: { pointed: shaped(`pointed:${t.key}`), chosen: shaped(`chosen:${t.key}`) } });
  const onRepeatTabs: FrameTabsOn = {
    tabDown: (key, e) => {
      const s = stepById.get(Number(key.slice("repeat:".length)));
      if (s) dragStep(asPress(e), s);
    },
    hover: (key, on) => {
      const id = Number(key.slice("repeat:".length));
      if (on) {
        noWire();
        hover({ hoveredStep: id });
      } else unhover("hoveredStep", id);
    },
    menu: (key, e) => store.getState().setWorkflowView({ workflowMenu: { kind: "step", id: Number(key.slice("repeat:".length)), clientX: e.screen.x, clientY: e.screen.y } }),
  };
  // (a step's result set folding into its exit's port as it comes to be drawn nowhere - held, or an exit's for what its step sets
  //  aside, given nothing - and growing out of it as it is shown again - about that port, as its HTML did: its frame drawn that far
  //  from the port, as present as it is)
  const tabsShown = useFaded(setTabs.map(levelOf), (t) => t.key).map(({ item, opacity, leaving }) => {
    const b = setById.get(stepOfKey(item.key));
    const p = b?.made && (leaving ? unseen.has(b.id) : growing(b.id)) ? exitGives(b) : null;
    return { ...item, ...(p ? { box: towards(item.box, p, opacity) } : {}), opacity, ...(leaving ? { noHits: true as const } : {}) };
  });
  // (two presses on a chemist's set's tab, close together: its name written anew, in a field over the tab)
  const tabPressed = useRef<{ set: number; at: number } | null>(null);
  const onSetTabs: FrameTabsOn = {
    tabDown: (key, e) => {
      const b = setById.get(stepOfKey(key));
      if (!b) return;
      const now = performance.now();
      const twice = tabPressed.current?.set === b.id && now - tabPressed.current.at < DOUBLE_MS;
      tabPressed.current = { set: b.id, at: now };
      if (twice && !b.made) {
        // (its field opened as the button comes up, as a double-click is: opened as it goes down, the press's own end took its focus)
        (e.event as PointerEvent).stopPropagation();
        const up = () => {
          window.removeEventListener("pointerup", up, true);
          window.setTimeout(() => setRenaming(b.id), 0);
        };
        window.addEventListener("pointerup", up, true);
        return;
      }
      dragSet(asPress(e), b);
    },
    edgeDown: (key, side, e) => {
      const b = setById.get(stepOfKey(key));
      if (b && sizedByHand(b)) sizeSet(side, asPress(e), b);
    },
    hover: (key, on) => {
      const id = stepOfKey(key);
      if (on) {
        noWire();
        hover({ hoveredSet: id });
      }
      else unhover("hoveredSet", id);
    },
    menu: (key, e) => store.getState().setWorkflowView({ workflowMenu: { kind: "set", id: stepOfKey(key), clientX: e.screen.x, clientY: e.screen.y } }),
  };
  // the shut cards, coming and going as their HTML did, drawn by WebGL in one layer over the wires (pageGl/cardFace)
  const faces = useFaded(faceList, (f) => f.key);
  const askedCards = useFaded(askedList, (q) => String(q.step));
  const checkCards = useFaded(
    onPage.flatMap((b) => {
      const c = checks.get(b.id);
      return c?.waiting.length ? [{ set: b.id, ...checkCardAt(checkGives(shownOf(b))), ...c }] : [];
    }),
    (q) => String(q.set),
  );
  // (how far its jobs are, eased as its HTML bar's width was, its state's colour eased from one tone to the next, as its words' were,
  //  and its edge's as it is chosen or let go)
  const cardEased = useEasedValues(
    new Map(
      faceList.flatMap((f) => {
        const [r, g, b] = shares(TONE[f.state.tone]);
        return [[`${f.key}:r`, r], [`${f.key}:g`, g], [`${f.key}:b`, b], [`${f.key}:chosen`, f.selected ? 1 : 0], ...(f.progress != null ? [[`${f.key}:bar`, Math.min(1, f.progress)] as [string, number]] : [])] as [string, number][];
      }),
    ),
    200,
  );
  const cards = { shapes: [] as Shape[], texts: [] as PageText[], icons: [] as PageIcon[], regions: [] as Region[], tip: null as PageTipAt | null, clocks: [] as RunningClock[] };
  for (const { item, opacity, leaving } of faces) {
    const eased = (part: string) => cardEased.get(`${item.key}:${part}`);
    const rgb = [eased("r"), eased("g"), eased("b")];
    const bar = eased("bar");
    const d = cardFace(
      { ...item, opacity, lineColour: edgeColour(eased("chosen") ?? (item.selected ? 1 : 0)), ...(rgb.every((v) => v != null) ? { toneColour: ofShares(rgb[0]!, rgb[1]!, rgb[2]!) } : {}), ...(item.progress != null && bar != null ? { progress: bar } : {}) },
      statePointed === stepOfKey(item.key),
    );
    cards.shapes.push(...d.shapes);
    cards.texts.push(...d.texts);
    cards.icons.push(...d.icons);
    // (going: drawn as it last was, taking nothing)
    if (!leaving) cards.regions.push(...d.regions);
    if (d.tip) cards.tip = d.tip;
    if (d.clock) cards.clocks.push(d.clock);
  }
  const onCard: HitHandlers = {
    down: (key, _part, e) => {
      const s = stepById.get(stepOfKey(key));
      if (s) dragStep(asPress(e), s);
    },
    hover: (key, part, on) => {
      const id = stepOfKey(key);
      if (part === "state") setStatePointed((was) => (on ? id : was === id ? null : was));
      if (on) {
        noWire();
        hover({ hoveredStep: id });
      } else unhover("hoveredStep", id);
    },
    menu: (key, _part, e) => stepMenu(stepOfKey(key), e.screen.x, e.screen.y),
  };
  /** A step's menu, asked for on its card, or on the mark beside it, at a point of the window. */
  const stepMenu = (id: number, clientX: number, clientY: number) => {
    const s = stepById.get(id);
    if (!s) return;
    // (what its card says that a chemist copies - a failure, why, a program's line - copied from its menu: no words on the page are selected)
    const face = faceList.find((f) => f.key === `step:${id}`);
    const why = whyList.find((w) => w.key === id)?.why;
    const lines = [
      ...(face?.state.tone === "attention" ? [{ name: "Copy failure", text: [why ? `${face.state.text} \u00b7 ${why}` : face.state.text, s.ran?.named].filter(Boolean).join("\n") }] : []),
      ...(face?.said ? [{ name: "Copy log line", text: face.said }] : []),
    ];
    store.getState().setWorkflowView({ workflowMenu: { kind: "step", id: s.id, clientX, clientY, ...(lines.length ? { lines } : {}) } });
  };
  // (why each step failed or cannot run, beside its card's top right corner - kept while it fades out, its card gone)
  const whys = usePresence(whyList, (w) => String(w.key), FADE_MS);
  // the card opened over the rest, on the page: what the ports under it are not drawn for; a port's reach, half its 9 hairs (a hair, 1 / zoom on the page)
  const coverStep = cover ? stepById.get(cover.step) : undefined;
  const coverFrame = coverStep && cover ? { x0: coverStep.x, x1: coverStep.x + cover.w, y0: coverStep.y - cover.h, y1: coverStep.y } : null;
  const portR = 4.5 / zoom;
  // (and a molecule's frames chip opened over the rest: those under it not drawn either)
  const underOpened = (p: { x: number; y: number }, notCover?: boolean) => (!notCover && underCard(p, coverFrame, portR)) || underCard(p, chipOver, portR);
  // the ports, each where it stands: a chemist's set's that gives, half-way down its right edge; each of a step's inputs down
  // its left, and each of its exits down its right - a wire drawn out of one drawn out of that exit's set; the selection's,
  // while it holds what a set may - each as large as a hand takes it (pageGl/ports)
  const portList: PortAt[] = [];
  // (a set's own port: a set the chemist made's - a step's result set gives from its exit's port on the card, below)
  for (const b of onPage) {
    const f = shownOf(b);
    const info = setInfo.get(b.id)!;
    if (!b.made && !underOpened({ x: f.x1, y: (f.y0 + f.y1) / 2 })) portList.push({ key: giveKey({ set: b.id }), x: f.x1, y: (f.y0 + f.y1) / 2, ofPx: (f.y1 - f.y0) / PX, label: `Out of ${info.name}` });
    // (and a set of a PDF's compounds' To check, a port's step below: the rows to check, as a step's later exit gives what it set aside)
    const check = aside.has(b.id) ? checkGives(f) : null;
    if (check && !underOpened(check)) portList.push({ key: giveKey({ set: b.id, exit: TO_CHECK }), ...check, ofPx: (f.y1 - f.y0) / PX, label: `${TO_CHECK_NAME} out of ${info.name}` });
    // (a set a step made: one that takes on its left - drawn only, where its step's wire comes in)
    if (b.made && !underOpened({ x: f.x0, y: (f.y0 + f.y1) / 2 })) portList.push({ key: `port:into:${b.id}`, x: f.x0, y: (f.y0 + f.y1) / 2, ofPx: (f.y1 - f.y0) / PX, label: `Into ${info.name}`, noHits: true });
  }
  for (const s of steps) {
    const ports = inputsFor(s.kind, byOf(s));
    const name = kindInfo(s.kind).name;
    ports.forEach((p, k) => {
      // (the opened card's own: on it, in its HTML - WebGL draws under the page's HTML)
      if (s.id !== over && !underOpened({ x: s.x, y: s.y - portDown(k) })) portList.push({ key: takeKey(s.id, p.id), x: s.x, y: s.y - portDown(k), ofPx: CARD_H / PX, ...(ports.length > 1 ? { label: `${p.name} into ${name}`, named: true } : { label: `Into ${name}` }) });
    });
    const exits = exitsOf(s.kind);
    exits.forEach((x, k) => {
      const b = exitSets.get(`${s.id}:${x.id}`);
      if (b && s.id !== over && !underOpened({ x: s.x + CARD_W, y: s.y - portDown(k) }))
        portList.push({ key: `port:exit:${s.id}:${x.id}`, x: s.x + CARD_W, y: s.y - portDown(k), ofPx: CARD_H / PX, label: exits.length > 1 ? `${setInfo.get(b.id)?.name ?? x.name} out of ${name}` : `Out of ${name}` });
    });
  }
  // (an exit's port by the set it made: the set wires are drawn out of)
  const exitSet = (of: { step: number; exit: string }) => exitSets.get(`${of.step}:${of.exit}`);
  const selPort = useMemo<PortAt | null>(() => (asSet ? { key: SELECTION_PORT, x: asSet.x1, y: (asSet.y0 + asSet.y1) / 2, ofPx: (asSet.y1 - asSet.y0) / PX, label: "Set as input" } : null), [asSet]);
  // (its structures on their way into view, or out of it: with them, not on a fade of its own - ./besideDrawing)
  const portRides = useRidingPort(selPort, !sel3d.size && !selPictures.size);
  if (selPort && !wireDrag) portList.push(selPort);
  // (each port's tone - lit where a wire being drawn may join it, pointed at, at rest - eased as it changes)
  const toneOf = (p: PortAt): number => {
    const of = portOfKey(p.key);
    const exit = of && "exit" in of ? exitSet(of.exit) : undefined;
    const lit = of && "take" in of ? portLook("take", of.take) === "lit" : of && "give" in of ? portLook("give", of.give) === "lit" : exit ? portLook("give", { set: exit.id }) === "lit" : false;
    return lit ? 2 : portPointed === p.key ? 1 : 0;
  };
  const portGoes = new Map(portList.map((p) => [p.key, toneOf(p)]));
  const portEased = useEasedValues(portGoes, DURATION.quick * 1000);
  // (as a frame's look is shaped: coming with EASE, going with EASE_LEAVE, a unit at a time)
  const portTones = new Map(
    [...portEased].map(([k, x]) => {
      const to = portGoes.get(k) ?? 0;
      return [k, x <= 1 ? lookShaped(x, to >= 1 ? 1 : 0) : 1 + lookShaped(x - 1, to >= 2 ? 1 : 0)] as [string, number];
    }),
  );
  const portsShown = useFaded(portList, (p) => p.key);
  const portRings: Shape[] = [];
  const portRegions: Region[] = [];
  // (and beside one several wires come into, how many - the sets they come from, in order, in the page's tip as it is pointed at)
  const portCounts: PageText[] = [];
  let portTip: PageTipAt | null = null;
  if (portRides && !wireDrag) {
    const parts = portParts(portRides.port, portTones.get(SELECTION_PORT) ?? 0, portRides.strength);
    portRings.push(parts.ring);
    if (parts.region && !portRides.left) portRegions.push(parts.region);
  }
  for (const { item, opacity, leaving } of portsShown) {
    if (portRides && item.key === SELECTION_PORT) continue;
    const tone = portTones.get(item.key) ?? 0;
    const parts = portParts(item, tone, opacity);
    portRings.push(parts.ring);
    if (parts.region && !leaving) portRegions.push(parts.region);
    const from = wiredFrom.get(item.key);
    const count = from && portCount(item, from.length, tone, opacity * (countsIn.get(item.key) ?? 1));
    if (count) portCounts.push(count);
    if (from && !leaving && portPointed === item.key) portTip = { key: item.key, text: sourcesSaid(from), x: item.x, y: item.y, w: PORT_PAGE_PX * PX, h: PORT_PAGE_PX * PX };
    // (a PDF's compounds' ports: how many rows each gives now - "Compounds of paper.pdf · 37 structures", "To check · 3 structures")
    const gave = portPointed === item.key && !leaving ? portOfKey(item.key) : null;
    const rows = gave && "give" in gave ? aside.get(gave.give.set) : undefined;
    if (gave && "give" in gave && rows) {
      const n = gave.give.exit ? rows.check : rows.own;
      portTip = { key: item.key, text: `${gave.give.exit ? TO_CHECK_NAME : (setInfo.get(gave.give.set)?.name ?? "")} \u00b7 ${n} ${n === 1 ? "structure" : "structures"}`, x: item.x, y: item.y, w: PORT_PAGE_PX * PX, h: PORT_PAGE_PX * PX };
    }
  }
  const onPort: HitHandlers = {
    down: (key, _part, e) => {
      const of = portOfKey(key);
      if (!of) return;
      if ("take" in of) drawInto(asPress(e), of.take.step, of.take.port);
      else if ("give" in of) drawFrom(asPress(e), of.give);
      else if ("exit" in of) {
        const b = exitSet(of.exit);
        if (b) drawFrom(asPress(e), { set: b.id });
      }
      else setFromSelection(asPress(e));
    },
    hover: (key, _part, on) => {
      setPortPointed((was) => (on ? key : was === key ? null : was));
      if (on) noWire();
      // (an exit's port says what its set holds while the pointer is on it, where it is held: workflow/exitNames `exitChip`)
      const of = portOfKey(key);
      const b = of && "exit" in of ? exitSet(of.exit) : undefined;
      if (b) store.getState().exitPortHovered(b.id, on);
    },
    // (an exit's port's menu is its set's - a set held off the page has no tab to right-click - over what the port says: that gone, said again as the pointer next comes onto it)
    menu: (key, _part, e) => {
      const of = portOfKey(key);
      const b = of && "exit" in of ? exitSet(of.exit) : undefined;
      if (!b) return;
      const st = store.getState();
      st.exitPortHovered(b.id, false);
      st.setWorkflowView({ workflowMenu: { kind: "set", id: b.id, clientX: e.screen.x, clientY: e.screen.y } });
    },
  };

  // the wires: each drawn, and each step's to the set it made - each going round what it leaves and comes into, where it comes back (a step's card as it stands shut: where wires join it, look `wireCurve`)
  const cardFrame = (s: WorkflowStep): Frame => cardFrameOf(s);
  // (each set where the document has it, not where it is drawn on its way there: look `goneRound`)
  // (and the cards of the questions steps left waiting, each under its step's card as it is drawn, and of sets' rows to check: workflow/place `wiresPass`)
  const around: Frame[] = wiresPass(onPage, steps, new Map(askedList.map((q) => [q.step, q.y])), onPage.filter((b) => checks.get(b.id)?.waiting.length));

  // (each wire with the sets and cards near it, which it may go round, but the set `own` it leaves or comes into, and those as one number: worked out again only where it or they moved - look `goneRound`, `wireKey`)
  const endsNear = (p: Pt, q: Pt, e: Ends, own?: WorkflowSet): Ends => {
    const near = goneRound(p, q, e, around, own);
    return { ...e, around: near, aroundKey: framesHash(near) };
  };
  // (into a card that names its inputs: in level under the name, through none of them - workflow/inputNames)
  const wiresAt = (step: number, port: string) => wiredFrom.get(takeKey(step, port))?.length ?? 1;
  const leadInto = (s: WorkflowStep, port: string) => intoNamed(s, port, (id) => wiresAt(s.id, id));
  /**
   * A press on a wire: a click selects it, as a click selects anything (docs/WORKFLOWS.md, *Wires*); Ctrl (⌘) with it adds it to the
   * selection or takes it out; held still, it is taken hold of. A drag from it moves the view, as on the page beside it - selected
   * alone, too: a wire goes where its ends are - and, selected with what has a place of its own, the selection.
   */
  const pressWire = (id: number, ev: PointerEvent) => {
    if (ev.button !== 0) return;
    pressSelects(store, worldOf, ev, worldOf(ev.clientX, ev.clientY), {
      selected: () => !!store.getState().selFlow.wires?.has(id),
      alone: () => store.getState().selectAlone("wire", id),
      toggle: () => store.getState().toggleFlowSel({ wire: id }),
      drag: () => {},
      holdsView: false,
      held: { kind: "wire", id },
    });
  };
  const wireParts = [
    ...wires.flatMap((w) => {
      if (w.id === wireDrag?.was) return [];
      const p = gives(w.from);
      const s = stepById.get(w.to.step);
      if (!p || !s) return [];
      const failed = states.get(s.id) === "failed";
      const from = setById.get(w.from.set);
      // (leaving a card - a step's result set's, from its exit's port - or a set's frame)
      const by = from?.made ? stepById.get(from.made.step) : undefined;
      return [
        {
          key: `w${w.id}`,
          p,
          q: stepTakes(s, w.to.port),
          ends: endsNear(p, stepTakes(s, w.to.port), { ...(by ? { from: cardFrame(by), words: words.get(by.id) } : from ? { from: shownOf(from) } : {}), ...(by ? { above: givenAbove(onPage, by, from!.made!.exit) } : {}), to: cardFrame(s), ...leadInto(s, w.to.port) }, by ? undefined : from),
          ...wireLook({ running: !!s.running, lit: hoveredWire === w.id || !!selFlow.wires?.has(w.id), failed }, { wire: WIRE, lit: COLORS.highlight, failed: ATTENTION }),
          onHover: (on: boolean) => (on ? hover({ hoveredWire: w.id }) : unhover("hoveredWire", w.id)),
          onPress: (ev: PointerEvent) => pressWire(w.id, ev),
        },
      ];
    }),
    ...onPage.flatMap((b) => {
      const s = b.made ? stepById.get(b.made.step) : undefined;
      const p = exitGives(b);
      return s && p ? [{ key: `m${b.id}`, p, q: setTakes(shownOf(b)), ends: endsNear(p, setTakes(shownOf(b)), { from: cardFrame(s), to: shownOf(b), words: words.get(s.id) }, b), moving: false, color: WIRE, onHover: undefined, onPress: undefined }] : [];
    }),
  ];
  const shownWires = usePresence(wireParts, (w) => w.key);
  const wirePoints = useWirePoints([...wireParts, ...(drawn ? [{ key: "drawn", p: drawn.p, q: drawn.q }] : [])], around, zoom, shownWires.map((w) => w.key), moving);

  return (
    <group>
      {/* the exits' names, as the page's words: gone while a talk is given */}
      <PagePlaced>
        <ExitNames items={names} chip={chip} />
      </PagePlaced>
      {/* wires: those drawn, and each step's to the set it made - and those just gone, fading */}
      {shownWires.map(({ key, item, leaving }) => {
        const target = wirePoints.get(item.key);
        if (!target) return null;
        return <WireLine key={key} target={target} color={item.color} zoom={zoom} running={item.moving} onHover={leaving ? undefined : item.onHover} onPress={leaving ? undefined : item.onPress} leaving={leaving} />;
      })}
      {drawn && wirePoints.get("drawn") && <WireLine target={wirePoints.get("drawn")!} color={ACCENT} zoom={zoom} />}
      {/* a piece of the page under each input's name, over the wires alone: one with no room to turn short of it passes behind it */}
      <PageLayer shapes={inputBacks(steps, wiresAt)} texts={[]} order={NAMES_ORDER} />

      {/* the marks of what joined a set or left it, positions numbered, structures numbered: by WebGL, under the frames (MARKS_ORDER) */}
      <PageLayer shapes={marks.shapes} texts={marks.texts} regions={marks.regions} on={onMarks} tip={marks.tip} order={MARKS_ORDER} />
      {/* the sets' frames and tabs, by WebGL: under the cards (FrameTabs `FRAMES_ORDER`) */}
      <FramePointer frames={pointFrames} onPointed={setPointedFrame} />
      <FrameTabs items={tabsShown} on={onSetTabs} />
      {repeatTabs.length > 0 && <FrameTabs items={repeatTabs.map(levelOf)} on={onRepeatTabs} />}
      {/* the steps' cards, shut, by WebGL: over the wires and the drawing, under the molecules' chips (CARDS_ORDER) */}
      <PageLayer shapes={cards.shapes} texts={cards.texts} icons={cards.icons} regions={cards.regions} on={onCard} tip={cards.tip} order={CARDS_ORDER} />
      {cards.clocks.length > 0 && <RunningClocks clocks={cards.clocks} order={CARDS_ORDER + 1} />}
      {/* what a step asks, a card under its own: drawn with the page, over the steps' cards (ASKED_ORDER) */}
      {askedCards.map(({ key, item: q, opacity, leaving }) => (
        <QuestionCard2D key={key} step={q.step} x={q.x} y={q.y} waiting={q.waiting} answered={q.answered} of={q.of} order={ASKED_ORDER} opacity={opacity} going={leaving} onAnswer={(answers) => store.getState().answerQuestions(q.step, answers)} proposed={stepById.get(q.step)?.proposed} {...handing.get(q.step)} onHand={(id) => store.getState().handQuestions(q.step, id)} onSettle={(how, keys) => store.getState()[how === "keep" ? "keepProposed" : "discardProposed"](q.step, keys)} />
      ))}
      {/* what a set of PDFs' compounds asks of its rows to check, a card beside that exit */}
      {checkCards.map(({ key, item: q, opacity, leaving }) => (
        <QuestionCard2D key={`check${key}`} set={q.set} rows={q.rows} x={q.x} y={q.y} waiting={q.waiting} of={q.of} order={ASKED_ORDER} opacity={opacity} going={leaving} onAnswer={(answers) => store.getState().answerRows(q.set, answers)} {...rowsHanding(q.set)} onHand={(id) => store.getState().handRows(q.set, id)} onSettle={(how, keys) => store.getState().settleRows(q.set, how, keys)} />
      ))}
      {/* why a step failed or cannot run: the mark beside its card's top right corner, its words in its tip, its menu the card's */}
      {whys.map(({ key, item, leaving }) => (
        <NoticeAt key={key} at={[item.x, item.y, 0]} notes={leaving ? NO_WHY : [item.why]} onMenu={(e) => stepMenu(item.key, e.clientX, e.clientY)} />
      ))}
      {/* Sets and steps drawn in HTML on one layer laid on the page at its
          scale: one, so that what is under the pointer is found among them
          in the order they are drawn - sets, then steps, then the
          selection's port - and not behind a layer of another's. */}
      <CardsLayer layer={layer}>
        {shownParts.length === 0
          ? null
          : shownParts.map(({ key, item, leaving }) => {
              // (a step's result set drawn nowhere now - held off the page, or an exit's for what its step sets aside, given nothing:
              //  folding into its exit's port, as it last was)
              const set = leaving && key.startsWith("b") ? sets.find((x) => x.id === Number(key.slice(1))) : undefined;
              const fold = set?.made && unseen.has(set.id) ? foldAbout(set) : undefined;
              return leaving ? (
                // (gone: as it last was, fading, and no longer taking the pointer)
                <div key={key} inert className={fold ? "meno-fold-out" : "meno-fade-out"} style={fold}>
                  {item}
                </div>
              ) : (
                <Fragment key={key}>{item}</Fragment>
              );
            })}
      </CardsLayer>
      {/* a chemist's set's name written anew, where its tab says it: drawn by WebGL, typed into a field unseen (pageGl/PageField) */}
      {renamed && (
        <PageField
          key={renamed.id}
          fieldKey={`name:${renamed.id}`}
          x={tabStart(shownOf(renamed)).x}
          y={tabStart(shownOf(renamed)).y}
          initial={renamed.name ?? setInfo.get(renamed.id)?.name ?? ""}
          sizePx={FRAME_PX.words}
          weight={500}
          label="Set name"
          onDone={(name) => {
            if (name != null) store.getState().renameSet(renamed.id, name);
            setRenaming(null);
          }}
        />
      )}
      {/* the ports, by WebGL: over the cards and the molecules' chips - a port is pressed, lit and let go on whatever lies
          over it on the page - but those under a card or a chip opened over the rest, which takes the press (PORTS_ORDER) */}
      <PageLayer shapes={portRings} texts={portCounts} regions={portRegions} on={onPort} tip={portTip} order={PORTS_ORDER} />
    </group>
  );
}
