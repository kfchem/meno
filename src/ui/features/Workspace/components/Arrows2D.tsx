import * as THREE from "three";
import { pageAt } from "../utils/page";
import { pageLength, reachAt } from "../utils/pageScale";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { arrowEnds, reshapedArrow } from "../../../../lib/chem/reactionScheme";
import { armTaken, arrowLines, headBetween, headBy, headGrown, headsOf, headTaken, laid, leaveTaken, lineTaken, tailTaken, wordsHead, type ArrowPlace, type LaidArrow } from "../../../../lib/chem/arrowBranches";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { arrowPath, cornerAt, halvesOf, levelCorner, type ArrowCorner, type ArrowHalves } from "../../../../lib/chem/reactionArrow";
import { COLORS } from "../../../theme/colors";
import { DOUBLE_CLICK_MS, FREE_MS, MOV_PX } from "../constants";
import { useEditor, useEditorStore } from "../store";
import type { ArrowHeld } from "../document";
import type { Arrow } from "../store/types";
import { selectedAmong } from "../store/slices/selectionSlice";
import { copiesOnDrag, IS_MAC } from "../../../../lib/doc/shortcuts";
import { pressOnEmpty, type EmptyPress } from "../utils/clickCount";
import { placeOver } from "../utils/stepPutIn";
import { headAimed } from "../utils/wordsTyped";
import { copyTakesOver, pressWithKeys, withKeys } from "../utils/dragCopy";
import { waitsToSee } from "../utils/pressKeys";
import { strokeTriangles } from "../../../../lib/chem/shapes";
import { dragSelection } from "../utils/dragSelection";
import { holdOrMove, watchHold } from "../utils/holdPress";
import { pressMovedUnder } from "./viewGoal";
import { guideMove } from "../utils/guiding";
import { carriedWithMore } from "../utils/selectionScheme";
import ArrowsLeaving2D from "./ArrowsLeaving2D";
import ReactionArrow2D from "./ReactionArrow2D";
import { useMarks } from "./markPresence";
import { wordOf, type MarkPlace } from "../utils/markPresence";
import { useWayWith } from "./wayWith";
import { useConversationLit } from "./conversationLit";
import { useArrowsAsLaid, wordsKeptBy } from "./drawnArrows";
import { TAU, follow, frameStep } from "../../../theme/motion";
import { gripStep, levelStep, restingAt, unlit, type Light } from "./ringTiming";
import { useDrawnLayout } from "./drawnLayoutContext";
import { atLevel, OVER_ALL, UNDER_INK } from "../pageGl/levels";
import { drawnBack } from "../utils/arrowsClear";
import { glidden, poseBetween, poseOf, type Pose } from "../utils/arrowGlide";
import { ThingGroup } from "../presenting/AwayGroup";
import { useHost } from "../../../../lib/page/host";

/** An end handle's radius on the page, in page pixels; and how far round it a press takes it, as a share of that radius on the screen at the page's own scale. */
const HANDLE_PX = 6;
const HANDLE_HIT = 2;
/** The steps an end's direction snaps to, in degrees: a bond's. */
const SNAP_STEP = 15;
/** How near a corner's pointer is to level or plumb with a neighbour for it to snap there, in bonds. */
const LEVEL_NEAR = 0.3;
/** The shortest an arrow is drawn out to, in bonds. */
const MIN_LENGTH = 0.5;
/** How near the line between its neighbours a corner let go is taken away, in bonds: the line straight again. */
const STRAIGHT = 0.08;
/** From how much of its full look a handle counts as seen. */
const SEEN = 0.8;
/** A handle in the middle of a stretch, to turn the line there: as large as an end's, by this share. */
const MID_SHARE = 0.7;
/** The light round an arrow selected: how far it reaches either side of its line on the page, in page pixels, and how strong it is - as a shape's (Shapes2D). */
const LIT_PX = 4;
const CHOSEN = 0.38;

type Pointerish = { button?: number; clientX: number; clientY: number; pointerId?: number; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean };
const native = (e: unknown): Pointerish => ((e as { nativeEvent?: Pointerish }).nativeEvent ?? (e as Pointerish));

/** How an arrow looks as it lies (utils/markPresence): not where, what it is not seen by, nor how long, which way and by what corners it goes, nor its one line longer than the other, which are gone over to by themselves. */
const NOT_LOOK = ["id", "x", "y", "angle", "length", "corners", "level", "color", "atomMap", "nearly", "longer"];
const lookOf = (a: Arrow) => ({ form: wordOf(a, NOT_LOOK), colour: a.color ?? "", paints: [a.color ?? ""] });
/** How one gone, or as it was before a change, lies: a hair under those there. A pixel of ink at one height is painted once (./drawnInk `inkOnce`), and what comes, faint yet, took the pixels of what it was: an arrow given dashes was a quarter as strong at once. */
const WAS_Z = 0.019;
/** How an arrow lies, going over to another length, direction or place no hand gives it, its corners with it (utils/markPresence). */
const PLACE: MarkPlace<Arrow, Pose> = {
  of: poseOf,
  between: poseBetween,
  put: (a, pose) => laid(a, { corners: undefined, branches: undefined, ...pose }),
  moved: (was, now) => (JSON.stringify({ ...was, x: 0, y: 0 }) === JSON.stringify({ ...now, x: 0, y: 0 }) ? { x: now.x - was.x, y: now.y - was.y } : null),
  shifted: (pose, by) => ({ ...pose, x: pose.x + by.x, y: pose.y + by.y }),
};
/** Whether an arrow goes over to how it is now by itself: a head grown out of its line or drawn back into it, one drawn back off a structure. */
const goesOver = (was: Arrow, now: Arrow) => headsOf(was) > 1 || headsOf(now) > 1 || drawnBack(was, now);

/**
 * The arrows: each dragged to move it, the one under the pointer the one a
 * right-click's menu is for. That one shows a handle at either end:
 * dragged, the end goes where the pointer goes, the other staying put - its
 * direction in steps of 15 degrees, as a bond's, until the pointer pauses,
 * and then freely; of one that turns, only the arm that ends there goes,
 * its corners where they are. It shows a handle at each corner its line turns at, and
 * a smaller one in the middle of each stretch: one dragged moves its
 * corner, or makes one there - level or plumb with the corners or ends
 * beside it, an L, until the pointer pauses, and then freely; a corner
 * let go in line with the corners or ends beside it is taken away, the line straight there again. While an
 * end or a corner is dragged, the arrow is drawn going over to each place
 * it snaps to, as a bond moved is, rather than jumping there. Each is
 * drawn as long as its words as far as there is room: words too long for it even so go into lines
 * (utils/arrowWords). An equilibrium given a longer line has the
 * other drawn in to its length, and out again.
 *
 * An arrow with several heads, by branches of its line (lib/chem/
 * arrowBranches), shows a handle at each head, at each branch's corners and
 * at where each branch leaves the line, slid along it: one head dragged, or
 * the tail, the others stay where they are. A head given it grows out of its
 * line, and one taken away is drawn back into it.
 */
export default function Arrows2D() {
  const host = useHost();
  // (the words' sizes, as they are drawn: whether they are still within an arrow's reach where it is put)
  const { opts } = useDrawnLayout();
  const wayWith = useWayWith();
  const arrows = useArrowsAsLaid(opts);
  const madeArrows = useEditor((s) => s.arrows);
  const hoveredArrow = useEditor((s) => s.hoveredArrow);
  const selArrows = useEditor((s) => s.selArrows);
  // (a reaction arrow a conversation changed, lit as a selected one is till its changes are kept or discarded)
  const litArrows = useConversationLit().arrows;
  // (one being drawn from Quick Add, as it will be made)
  const draft = useEditor((s) => s.arrowDraft);
  const leaving = useEditor((s) => s.leaving);
  const store = useEditorStore();
  const { camera, gl, invalidate } = useThree();
  const canvas = gl.domElement as HTMLCanvasElement;
  const toWorld = (cx: number, cy: number) => {
    const rect = canvas.getBoundingClientRect();
    const v = new THREE.Vector3(
      ((cx - rect.left) / rect.width) * 2 - 1,
      -(((cy - rect.top) / rect.height) * 2 - 1),
      0
    );
    const p = pageAt(v.x, v.y, camera);
    return { x: p.x, y: p.y };
  };
  // the arrow whose end is being drawn out: its handles stay while it is
  const [reshaping, setReshaping] = useState<number | null>(null);
  const handles = useRef<THREE.Group[]>([]);
  // (how far beside a handle's point it was pressed: kept through its drag, so that brought back to where it was pressed it is as it was)
  const grip = useRef({ x: 0, y: 0 });
  /** Where the point of the handle being dragged is, for the pointer at `m`. */
  const gripAt = (m: { clientX: number; clientY: number }) => {
    const p = toWorld(m.clientX, m.clientY);
    return { x: p.x + grip.current.x, y: p.y + grip.current.y };
  };
  // how far each arrow's handles are in view: they grow in as it is hovered
  // and shrink out as it is left, rather than appear and vanish
  const handleLevel = useRef(new Map<number, Light>());
  // how long each arrow is drawn, going over to how long it is to be - and
  // the arrow as it was made, when it was last drawn
  const shownLength = useRef(new Map<number, number>());
  // how each arrow whose end or corner is being dragged is drawn, going over to where it is
  // put (and on to it once let go): its middle, direction, length and corners
  const glides = useRef(new Map<number, Pose>());
  // how long each equilibrium's two lines are drawn, going over to what its form says
  const shownHalves = useRef(new Map<number, ArrowHalves>());
  // how an arrow with several heads was last drawn, and what it goes over to while a head of it comes or goes (its branch still there, drawn in)
  const lastDrawn = useRef(new Map<number, { made: (typeof madeArrows)[number]; drawn: (typeof madeArrows)[number] }>());
  // (one put down, gone or changed by itself: utils/markPresence. One drawn out from Quick Add is seen already, as `draft`)
  const drafted = useRef(false);
  const lastSeen = (a: Arrow): Arrow => {
    const { drawn } = lastDrawn.current.get(a.id) ?? {};
    return !drawn ? a : headsOf(drawn) > 1 ? drawn : { ...drawn, length: shownLength.current.get(a.id) ?? drawn.length };
  };
  const marks = useMarks("arrow", madeArrows, lookOf, { from: () => (drafted.current ? 1 : null), last: lastSeen, same: goesOver, own: () => [opts.bondColor ?? "black"] }, PLACE);
  useLayoutEffect(() => void (drafted.current = !!draft), [draft]);
  const goesTo = useRef(new Map<number, Pose>());
  const lastMade = useRef(new Map<number, (typeof madeArrows)[number]>());
  const [, setFrame] = useState(0);
  // (a length to go over to: frames, for it to go there)
  useEffect(() => invalidate(), [arrows, invalidate]);
  // the handles the same size on the screen at any zoom
  useFrame((_, dt) => {
    let moving = false;
    const d = frameStep(dt);
    for (const a of arrows) {
      const was = shownLength.current.get(a.id);
      if (was != null && was !== a.length) {
        const n = follow(was, a.length, d, TAU.quick);
        shownLength.current.set(a.id, Math.abs(n - a.length) < 1e-4 * NOMINAL_BOND_LENGTH ? a.length : n);
        moving = true;
      }
    }
    for (const a of arrows) {
      const was = shownHalves.current.get(a.id);
      if (!was) continue;
      const to = halvesOf(a);
      if (was[0] === to[0] && was[1] === to[1]) continue;
      const step = (i: 0 | 1) => {
        const n = follow(was[i], to[i], d, TAU.quick);
        return Math.abs(n - to[i]) < 1e-3 ? to[i] : n;
      };
      shownHalves.current.set(a.id, [step(0), step(1)]);
      moving = true;
    }
    for (const a of arrows) {
      const was = glides.current.get(a.id);
      if (!was) continue;
      const goes = goesTo.current.get(a.id);
      const next = glidden(was, goes ?? a, d);
      if (next) {
        glides.current.set(a.id, next);
        moving = true;
      } else if (goesTo.current.delete(a.id)) {
        // (the head come, or gone: the arrow as it is)
        glides.current.delete(a.id);
        moving = true;
      } else if (reshaping !== a.id) glides.current.delete(a.id);
      else glides.current.set(a.id, poseOf(a));
    }
    for (const a of arrows) {
      // (none while a head comes or goes: they grow in once it is there)
      // (nor of one selected among others: a press on it is the selection's)
      const to = (reshaping === a.id || (hoveredArrow === a.id && !selectedAmong(store.getState(), "arrow", a.id))) && !goesTo.current.has(a.id) ? 1 : 0;
      const was = handleLevel.current.get(a.id);
      if ((was?.u ?? 0) === to) continue;
      const next = gripStep(was ?? unlit(), to === 1, dt);
      if (next.u === 0) handleLevel.current.delete(a.id);
      else handleLevel.current.set(a.id, next);
      moving = true;
    }
    const zoomNow = (camera as THREE.OrthographicCamera).zoom;
    for (const h of handles.current) {
      if (!h) continue;
      const level = (h.userData.level as number) ?? 1;
      const grown = 0.6 + 0.4 * ((h.userData.size as number) ?? 1);
      // (as large on the page at every zoom; a press taking it from as far on the screen at any zoom)
      const k = pageLength(HANDLE_PX) * grown;
      h.scale.setScalar(k);
      const reach = reachAt(HANDLE_HIT * HANDLE_PX * grown, zoomNow, k) / (HANDLE_HIT * k);
      h.traverse((o) => {
        if (o.userData.hit) o.scale.setScalar(reach);
        const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
        if (m && m.userData.seen) m.opacity = level;
      });
    }
    if (moving) {
      setFrame((f) => f + 1);
      invalidate();
    }
  });

  /** Arrow `id` selected by a click at `ev`: which of its heads its line was clicked by, for words typed for it with the pointer elsewhere (utils/wordsTyped `headAimed`). */
  const headClicked = (id: number, ev: Pointerish) => {
    const a = arrows.find((x) => x.id === id);
    store.setState({ clickedHead: a ? { arrow: id, head: headBy(a, toWorld(ev.clientX, ev.clientY)) } : null });
  };
  // (the last click on an arrow, where and when: a second there soon after it opens Quick Add, as two on empty space do)
  const clicked = useRef<(EmptyPress & { id: number; count: number }) | null>(null);
  /** A click on arrow `id`, pressed at `ev` when it was `t`: the second of two, Quick Add opened there, words typed in it the arrow's (docs/EDITOR-2D.md, *Words typed in the field*). */
  const clickedOn = (id: number, ev: Pointerish, t: number) => {
    const press = { t, x: ev.clientX, y: ev.clientY };
    const count = pressOnEmpty(clicked.current?.id === id ? clicked.current : null, press, DOUBLE_CLICK_MS);
    clicked.current = { ...press, id, count };
    if (count !== 2 || pressMovedUnder(camera)) return;
    const st = store.getState();
    const r = canvas.getBoundingClientRect();
    const at = toWorld(ev.clientX, ev.clientY);
    st.setQuickAdd({ at, x: ev.clientX - r.left, y: ev.clientY - r.top, within: { width: r.width, height: r.height }, arrow: id, head: headAimed(st, id, at), ...(placeOver(st, at)?.arrow.id === id ? { over: at } : {}) });
  };

  /**
   * A press on the arrow: dragged, it follows the pointer, as one step - or,
   * carried by a selection with more, all of that goes; a click selects it
   * alone, and a second click there soon after it opens Quick Add
   * (`clickedOn`); Ctrl, or ⌘, and a click adds it to the selection or takes it out.
   *
   * On one of its handles (`grip`) the drag is the handle's, from the move
   * that made the press one: all else of the press - a click, one with Ctrl,
   * a long press - is the arrow's there too, as anywhere on its line.
   */
  const startMove = (id: number, e: { stopPropagation: () => void }, grip?: (first: PointerEvent) => void) => {
    const ev = native(e);
    // a right press is the menu's, or the view's to move
    if ((ev.button ?? 0) !== 0) return;
    // (one press, one move: the arrow and its wider hit area are both under
    // the pointer, and each would hand the press to this group again - two
    // moves at once, each its own undo step)
    e.stopPropagation();
    const st = store.getState();
    // (Ctrl or ⌘, or the copy key held: a click as the button comes up - added or taken out, or as with no key - and a drag a move,
    //  or of a copy with the copy key: utils/pressKeys, utils/dragCopy. Shift needs none of it: its own drag keeps one axis)
    if (waitsToSee(ev, IS_MAC, false)) {
      pressWithKeys(store, toWorld, ev, { kind: "arrow", id }, {
        grip,
        click: (kind) => {
          const sk = store.getState();
          if (kind === "toggle") sk.toggleArrowSel(id);
          else if (!carriedWithMore(store, "arrow", id)) {
            sk.clearSel();
            sk.selectArrows([id]);
            headClicked(id, ev);
          }
          sk.suppressDoubleClick(DOUBLE_CLICK_MS);
        },
      });
      return;
    }
    // (from where it is drawn: gone from its words, it is as long as they had it - utils/wordsStand)
    const a = arrows.find((x) => x.id === id);
    if (!a) return;
    const pressed = performance.now();
    st.beginPanHold(ev.pointerId ?? null);
    const from = { x: ev.clientX, y: ev.clientY };
    if (carriedWithMore(store, "arrow", id)) {
      const ended = (u: PointerEvent) => {
        const s = store.getState();
        s.endPanHold(u.pointerId);
        s.suppressDoubleClick(DOUBLE_CLICK_MS);
      };
      // (dragged, the selection goes; held still, the arrow with its words taken - or the selection kept, all of that in it:
      //  utils/holdPress)
      holdOrMove(store, toWorld, ev, { kind: "arrow", id }, { moved: (m) => (grip ? grip(m) : dragSelection(store, toWorld, from, ended, { first: m })), click: (u) => (ended(u), clickedOn(id, ev, pressed)) }, { still: () => !pressMovedUnder(camera) });
      return;
    }
    const p = toWorld(ev.clientX, ev.clientY);
    const off = { x: a.x - p.x, y: a.y - p.y };
    const gesture = `move-${performance.now()}`;
    let moved = false;
    // (it goes alone, as long as it is, its words left as they stand: let go of it as it moves, and over it again where it is put
    // within their reach. Both go when both are selected: dragSelection, above)
    const words = st.captions.filter((c) => c.arrow === id).map((c) => c.id);
    const letGo = new Map(words.map((w) => [w, null]));
    // (lined up with what is near as it goes: docs/PRESENTING.md, *Guides*; its own box is what moves, so a click still selects it alone)
    const guide = guideMove(store, toWorld, { x: ev.clientX, y: ev.clientY }, { arrow: id });
    const at = (m: PointerEvent) => {
      const q = toWorld(m.clientX, m.clientY);
      const d = guide.step(q.x - p.x, q.y - p.y, m);
      return { x: p.x + d.x + off.x, y: p.y + d.y + off.y };
    };
    let last: PointerEvent | null = null;
    const onMove = (m: PointerEvent) => {
      if (!moved && Math.hypot(m.clientX - ev.clientX, m.clientY - ev.clientY) < MOV_PX) return;
      if (grip) {
        quit();
        guide.end();
        return grip(m);
      }
      moved = true;
      stopHold();
      last = m;
      store.getState().moveArrowAlone(id, at(m), letGo, gesture);
    };
    const quit = () => {
      stopHold();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      host.removeEventListener("keydown", onKey, true);
      host.removeEventListener("keyup", onKey, true);
    };
    // (the keys during it, the pointer still or not: Shift and the guides held off from the moment they are pressed or let go;
    //  the copy key, a copy of it dragged on instead, it gliding back - a selection drag from here on: utils/dragCopy)
    const onKey = (k: KeyboardEvent) => {
      if (!moved || !last || k.key === "Escape") return;
      if (copiesOnDrag(k, IS_MAC)) {
        const q = at(last);
        const took = copyTakesOver(store, toWorld, { x: ev.clientX, y: ev.clientY }, { kind: "arrow", id }, { x: q.x - a.x, y: q.y - a.y }, withKeys(last, k), () => store.getState().dropGesture(`arrow:${id}:${gesture}`), (u) => {
          const s = store.getState();
          s.endPanHold(u.pointerId);
          s.suppressDoubleClick(DOUBLE_CLICK_MS);
        });
        if (took) {
          quit();
          guide.end();
        }
        return;
      }
      last = withKeys(last, k);
      store.getState().moveArrowAlone(id, at(last), letGo, gesture);
    };
    const onUp = (u: PointerEvent) => {
      quit();
      const s = store.getState();
      s.endPanHold(u.pointerId);
      if (moved && words.length) {
        s.moveArrowAlone(id, at(u), letGo, gesture);
        s.moveArrowAlone(id, at(u), wordsKeptBy(store.getState(), id, words, opts, labelSetOf(opts)), gesture);
      }
      guide.end();
      // (a click: it alone selected)
      if (!moved) {
        s.clearSel();
        s.selectArrows([id]);
        headClicked(id, ev);
        s.suppressDoubleClick(DOUBLE_CLICK_MS);
        clickedOn(id, ev, pressed);
      }
    };
    // (held still, it with its words taken, and dragged from there with them - utils/holdPress: none with a key held)
    const stopHold = watchHold(
      store,
      toWorld,
      ev,
      { kind: "arrow", id },
      () => {
        if (moved) return false;
        quit();
        guide.end();
        return true;
      },
      { still: () => !pressMovedUnder(camera) },
    );
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
    host.addEventListener("keydown", onKey, true);
    host.addEventListener("keyup", onKey, true);
  };

  /** Which of its heads each of an arrow's words goes by as it is taken hold of, by id (null, the shaft's), as it lies: kept to while it is dragged, whatever its lines pass over. None for an arrow with one head. */
  const wordsByHead = (a: (typeof madeArrows)[number]) =>
    headsOf(a) > 1 ? new Map(store.getState().captions.filter((c) => c.arrow === a.id).map((c) => [c.id, wordsHead(a, c)])) : undefined;

  /** An arrow as it is taken hold of, and its words as they are kept: from where they go as it is dragged (document `updateArrow`). */
  const heldAs = (id: number): ArrowHeld | undefined => {
    const st = store.getState();
    const arrow = st.arrows.find((x) => x.id === id);
    return arrow && { arrow, words: st.captions.filter((c) => c.arrow === id) };
  };

  /** A handle of an arrow with several heads, or an end of one that turns, dragged, from the move that made the press one (`first`): what `taken` gives for the pointer follows it, as one step, until a pause by the snaps, and then freely - all else of the arrow staying where it is. */
  const startTaking = (id: number, first: PointerEvent, taken: (a: (typeof madeArrows)[number], p: { x: number; y: number }, free: boolean) => Omit<ArrowPlace, "branches"> & Partial<ArrowPlace>) => {
    // (the arrow as it is drawn when it is taken hold of: each place of the pointer gives it from there)
    const a = arrows.find((x) => x.id === id);
    if (!a) return;
    const words = wordsByHead(a);
    const held = heldAs(id);
    const gesture = `reshape-${performance.now()}`;
    let free = false;
    let pause: number | null = null;
    let last = gripAt(first);
    goesTo.current.delete(id);
    glides.current.set(id, poseOf(a));
    setReshaping(id);
    store.getState().beginPanHold(first.pointerId ?? null);
    const apply = () => store.getState().updateArrow(id, taken(a, last, free), gesture, words, held);
    const onMove = (m: PointerEvent) => {
      last = gripAt(m);
      apply();
      // (a pause lets go of the snaps, as an arrow's end does)
      if (pause != null) window.clearTimeout(pause);
      pause = window.setTimeout(() => {
        free = true;
        apply();
      }, FREE_MS);
    };
    const onUp = (u: PointerEvent) => {
      if (pause != null) window.clearTimeout(pause);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      setReshaping(null);
      store.getState().endPanHold(u.pointerId);
    };
    onMove(first);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
  };
  const how = (free: boolean) => ({ near: LEVEL_NEAR * NOMINAL_BOND_LENGTH, shortest: MIN_LENGTH * NOMINAL_BOND_LENGTH, free });

  /** An end's handle dragged, from the move `first`: that end follows the pointer, the other stays. */
  const startReshape = (id: number, end: "head" | "tail", first: PointerEvent) => {
    const made = store.getState().arrows.find((x) => x.id === id);
    const a = arrows.find((x) => x.id === id);
    if (!made || !a) return;
    const { from, to } = arrowEnds(a);
    const fixed = end === "head" ? from : to;
    // (no shorter than its words draw it out to: the end held stays where it is)
    const least = Math.max(MIN_LENGTH * NOMINAL_BOND_LENGTH, a.length > made.length ? a.length : 0);
    const gesture = `reshape-${performance.now()}`;
    let free = false;
    let pause: number | null = null;
    let last = gripAt(first);
    glides.current.set(id, poseOf(a));
    setReshaping(id);
    store.getState().beginPanHold(first.pointerId ?? null);
    const apply = () => {
      const shape = reshapedArrow(end, fixed, last, {
        step: free ? undefined : (SNAP_STEP * Math.PI) / 180,
        minLength: least,
      });
      store.getState().updateArrow(id, shape, gesture);
    };
    const onMove = (m: PointerEvent) => {
      last = gripAt(m);
      apply();
      // (a pause lets go of the steps, as a bond's does)
      if (pause != null) window.clearTimeout(pause);
      pause = window.setTimeout(() => {
        free = true;
        apply();
      }, FREE_MS);
    };
    const onUp = (u: PointerEvent) => {
      if (pause != null) window.clearTimeout(pause);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      setReshaping(null);
      store.getState().endPanHold(u.pointerId);
    };
    onMove(first);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
  };

  /** `startReshape` - or, of an arrow that turns, the arm that end is of alone: its corners stay where they are. */
  const startEnd = (id: number, end: "head" | "tail", first: PointerEvent) =>
    arrows.find((x) => x.id === id)?.corners?.length
      ? startTaking(id, first, (a, p, free) => {
          const { branches: _none, ...place } = armTaken(a, end, p, how(free));
          return place;
        })
      : startReshape(id, end, first);

  /** `startCorner`, on an arrow with several heads: a corner of its line (`head` 0) or of the branch to `head`. */
  const startCornerOf = (id: number, head: number, index: number, insert: boolean, first: PointerEvent) =>
    startTaking(id, first, (a, p, free) => {
      const { line, branches } = arrowLines(a);
      const pts = head === 0 ? line : branches[head - 1];
      const [before, after] = [pts[index], pts[insert ? index + 1 : index + 2]];
      const at = free ? p : levelCorner(before, after, p, LEVEL_NEAR * NOMINAL_BOND_LENGTH);
      const len = Math.hypot(after.x - before.x, after.y - before.y);
      const off = len > 0 ? Math.abs((at.x - before.x) * (after.y - before.y) - (at.y - before.y) * (after.x - before.x)) / len : 0;
      // (in line with what is either side of it: no corner)
      return lineTaken(a, head, [...pts.slice(0, index + 1), ...(off < STRAIGHT * NOMINAL_BOND_LENGTH ? [] : [at]), ...pts.slice(insert ? index + 1 : index + 2)]);
    });

  /** A corner's handle dragged, or a stretch's middle (`insert`), from the move `first`: that corner follows the pointer, as one step - taken away, let go in line with its neighbours. */
  const startCorner = (id: number, index: number, insert: boolean, first: PointerEvent) => {
    const a = arrows.find((x) => x.id === id);
    if (!a) return;
    const held = heldAs(id);
    // (the arrow as it is drawn: its corners are shares of how far its point is from its tail)
    const { from, to } = arrowEnds(a);
    let corners: ArrowCorner[] = [...(a.corners ?? [])];
    const gesture = `corner-${performance.now()}`;
    glides.current.set(id, poseOf(a));
    // (where the corner goes for the pointer: level or plumb with what is either side of it where near, until a pause lets it go)
    let free = false;
    let pause: number | null = null;
    let last = gripAt(first);
    const apply = () => {
      const pts = arrowPath(from, to, corners);
      const at = free ? last : levelCorner(pts[index], pts[index + 2], last, LEVEL_NEAR * NOMINAL_BOND_LENGTH);
      corners = corners.map((c, i) => (i === index ? cornerAt(from, to, at) : c));
      store.getState().updateArrow(id, { corners }, gesture, undefined, held);
    };
    if (insert) corners.splice(index, 0, cornerAt(from, to, last));
    setReshaping(id);
    store.getState().beginPanHold(first.pointerId ?? null);
    const onMove = (m: PointerEvent) => {
      last = gripAt(m);
      apply();
      if (pause != null) window.clearTimeout(pause);
      pause = window.setTimeout(() => {
        free = true;
        apply();
      }, FREE_MS);
    };
    const onUp = (u: PointerEvent) => {
      if (pause != null) window.clearTimeout(pause);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      store.getState().endPanHold(u.pointerId);
      setReshaping(null);
      // (in line with what is either side of it: no corner)
      const pts = arrowPath(from, to, corners);
      const [p, c, q] = [pts[index], pts[index + 1], pts[index + 2]];
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      const off = len > 0 ? Math.abs((c.x - p.x) * (q.y - p.y) - (c.y - p.y) * (q.x - p.x)) / len : Math.hypot(c.x - p.x, c.y - p.y);
      if (off < STRAIGHT * NOMINAL_BOND_LENGTH) {
        corners = corners.filter((_, i) => i !== index);
        store.getState().updateArrow(id, { corners: corners.length ? corners : undefined }, gesture, undefined, held);
      }
    };
    onMove(first);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
  };

  handles.current = [];
  // (each drawn as long as it has got to: one first seen, or itself moved or
  // drawn out - its middle gone where it goes - as long as it is now; only
  // what its words need goes over gently, the arrow staying where it is)
  const seen = new Set(arrows.map((a) => a.id));
  for (const id of [...shownLength.current.keys()]) if (!seen.has(id)) shownLength.current.delete(id);
  for (const id of [...lastMade.current.keys()]) if (!seen.has(id)) lastMade.current.delete(id);
  for (const id of [...glides.current.keys()]) if (!seen.has(id)) glides.current.delete(id);
  for (const id of [...lastDrawn.current.keys()]) if (!seen.has(id) && !leaving.some((l) => l.arrows?.some((a) => a.id === id))) lastDrawn.current.delete(id);
  for (const id of [...goesTo.current.keys()]) if (!seen.has(id)) goesTo.current.delete(id);
  // (one that comes to be an equilibrium, or is first seen, as its form says at once)
  const equilibria = new Set(arrows.filter((a) => a.kind === "equilibrium").map((a) => a.id));
  for (const id of [...shownHalves.current.keys()]) if (!equilibria.has(id)) shownHalves.current.delete(id);
  for (const a of arrows) if (equilibria.has(a.id) && !shownHalves.current.has(a.id)) shownHalves.current.set(a.id, halvesOf(a));
  for (const made of madeArrows) {
    const was = lastMade.current.get(made.id);
    const moved = !was || was.x !== made.x || was.y !== made.y || was.angle !== made.angle || was.length !== made.length;
    // (made another length, by an end dragged or an undo: as long as that at once; taken elsewhere, away from its words or a neighbour, it eases as they go or come)
    const remade = !was || was.angle !== made.angle || was.length !== made.length;
    lastMade.current.set(made.id, made);
    const drawn = arrows.find((a) => a.id === made.id);
    // (with several heads: one come or gone grows out of its line or is drawn back into it, and what its words need is gone over to, the arrow itself staying where it is)
    const before = lastDrawn.current.get(made.id);
    if (drawn && before && before.drawn !== drawn && (headsOf(made) > 1 || headsOf(before.made) > 1) && reshaping !== made.id) {
      const from = glides.current.get(made.id) ?? before.drawn;
      const change = before.made === made ? null : headBetween(before.made, made);
      if (change) {
        const grown = headGrown(change.more ? drawn : before.drawn, change.head);
        glides.current.set(made.id, change.more ? grown.without : grown.whole);
        goesTo.current.set(made.id, change.more ? grown.whole : grown.without);
        handleLevel.current.delete(made.id);
      } else if (!moved && !goesTo.current.has(made.id) && !glides.current.has(made.id) && JSON.stringify(arrowLines(before.drawn)) !== JSON.stringify(arrowLines(drawn))) glides.current.set(made.id, poseOf(from));
    }
    // (drawn back off a structure a Clean up laid out, or that undone: gone over to, as the structure goes)
    if (drawn && before && was && was !== made && drawnBack(was, made)) glides.current.set(made.id, poseOf(glides.current.get(made.id) ?? before.drawn));
    if (drawn) lastDrawn.current.set(made.id, { made, drawn });
    if (drawn && (remade || !shownLength.current.has(made.id))) shownLength.current.set(made.id, drawn.length);
  }
  return (
    <group>
      {marks.gone.map(({ key, item: a, strength, paints }) => {
        const { from, to } = arrowEnds(a);
        return (
          <group key={key} position={[0, 0, WAS_Z]} userData={atLevel(a.level)}>
            <ReactionArrow2D x1={from.x} y1={from.y} x2={to.x} y2={to.y} look={a.look} form={a} color={paints?.[0].color ?? a.color} strength={strength} />
          </group>
        );
      })}
      <ArrowsLeaving2D last={(a) => lastDrawn.current.get(a.id)?.drawn ?? a} />
      {draft && <ReactionArrow2D x1={draft.from.x} y1={draft.from.y} x2={draft.to.x} y2={draft.to.y} z={0.02} />}
      {arrows.map((made) => {
        const glide = glides.current.get(made.id);
        const several = headsOf(made) > 1 || (glide?.branches?.length ?? 0) > 0;
        // (with several heads, as its lines are drawn: its length alone is not how it grows)
        const going = glide ? made : marks.placed(made);
        const a = going !== made ? going : several ? (glide ? laid(made, { corners: undefined, branches: undefined, ...glide }) : made) : { ...made, length: shownLength.current.get(made.id) ?? made.length, ...glide };
        const { from, to } = arrowEnds(a);
        const { line: pts, branches } = arrowLines(a);
        const lines = [pts, ...branches];
        // (a press takes it where it lies, not on its way there)
        const lies = going !== made ? arrowLines(made) : null;
        const pressed = lies ? [lies.line, ...lies.branches] : lines;
        // (one put down with a structure, coming into view as that does)
        const way = wayWith(`arrow:${a.id}`, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }) ?? marks.wayIn(a.id);
        const { s: level, u: size } = handleLevel.current.get(a.id) ?? unlit();
        const shown = size > 0;
        const places = handlePlaces(a, several);
        const handle = (key: string, drag: (first: PointerEvent) => void, share = 1, at = places.get(key)!) => (
          <group
            key={key}
            ref={(g) => {
              if (g) handles.current.push(g);
            }}
            userData={{ level: level * share, size: size * share }}
            // (over the stretches' wider hit areas: a drag of a handle is the handle's)
            position={[at.x, at.y, 0.03]}
            // (its drag alone is the handle's, all else of the press the arrow's: `startMove` - and a stretch's middle's only once it is
            //  seen: until then the drag is the arrow's too)
            onPointerDown={(e) => {
              // (from where the arrow is, though it is still drawn going over there)
              const { clientX, clientY } = native(e);
              const p = toWorld(clientX, clientY);
              const is = handlePlaces(made, several).get(key) ?? at;
              grip.current = { x: is.x - p.x, y: is.y - p.y };
              if (!key.startsWith("mid-") || (handleLevel.current.get(a.id)?.s ?? 0) >= SEEN) startMove(a.id, e, drag);
            }}
          >
            {/* (what a press takes, wider than what is seen: the hand's reach on the screen) */}
            <mesh userData={{ hit: true }}>
              <circleGeometry args={[HANDLE_HIT, 24]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
            <mesh renderOrder={41}>
              <circleGeometry args={[1, 24]} />
              <meshBasicMaterial color="#ffffff" depthTest={false} toneMapped={false} transparent opacity={level} userData={{ seen: true }} />
            </mesh>
            <mesh renderOrder={42}>
              <ringGeometry args={[0.68, 1, 24]} />
              <meshBasicMaterial color={COLORS.highlight} depthTest={false} toneMapped={false} transparent opacity={level} userData={{ seen: true }} />
            </mesh>
          </group>
        );
        return (
          <ThingGroup key={a.id} thing={`arrow:${a.id}`}>
          <group
            position={[way?.at.x ?? 0, way?.at.y ?? 0, 0.02]}
            scale={way ? [way.size, way.size, 1] : 1}
            userData={atLevel(a.level)}
            // (the arrow under the pointer is the one a right-click's menu is for - and, of several heads, the one whose own line it is)
            onPointerOver={(e) => store.getState().setHoveredArrow(a.id, several ? headBy(made, toWorld(e.nativeEvent.clientX, e.nativeEvent.clientY)) : null)}
            onPointerMove={several ? (e) => store.getState().setHoveredArrow(a.id, headBy(made, toWorld(e.nativeEvent.clientX, e.nativeEvent.clientY))) : undefined}
            onPointerOut={() => store.getState().setHoveredArrow(null)}
            onPointerDown={(e) => startMove(a.id, e)}
          >
            <ReactionArrow2D x1={from.x} y1={from.y} x2={to.x} y2={to.y} look={a.look} form={a} color={marks.paints(a.id)?.[0].color ?? a.color} halves={shownHalves.current.get(a.id)} strength={way?.strength} />
            {lines.map((points, k) => (
              <ArrowLight key={k} points={points} shown={selArrows.has(a.id) || litArrows.has(a.id)} />
            ))}
            {/* invisible thicker hit area to ease dragging: a stretch at a time, where it turns - and each branch's */}
            {pressed.flatMap((points, k) => points.slice(1).map((q, i) => ({ key: `${k}-${i}`, p: points[i], q }))).map(({ key, p, q }) => {
              const len = Math.hypot(q.x - p.x, q.y - p.y);
              return (
                <mesh key={key} position={[(p.x + q.x) / 2, (p.y + q.y) / 2, 0.015]} rotation={[0, 0, Math.atan2(q.y - p.y, q.x - p.x)]}>
                  <boxGeometry args={[len + 0.8, 0.8, 0.001]} />
                  <meshBasicMaterial transparent opacity={0} depthTest={false} depthWrite={false} />
                </mesh>
              );
            })}
            {shown && several && !goesTo.current.has(a.id) && [
              handle("tail", (m) => startTaking(a.id, m, (at, p, free) => tailTaken(at, p, how(free)))),
              ...lines.flatMap((points, k) => [
                handle(`head-${k}`, (m) => startTaking(a.id, m, (at, p, free) => headTaken(at, k, p, how(free)))),
                ...points.slice(1, -1).map((_, i) => handle(`corner-${k}-${i}`, (m) => startCornerOf(a.id, k, i, false, m))),
                ...points.slice(1).map((_, i) => handle(`mid-${k}-${i}`, (m) => startCornerOf(a.id, k, i, true, m), MID_SHARE)),
                ...(k > 0 ? [handle(`leaves-${k}`, (m) => startTaking(a.id, m, (at, p, free) => leaveTaken(at, k, p, how(free))), MID_SHARE)] : []),
              ]),
            ]}
            {shown && !several && [
              handle("tail", (m) => startEnd(a.id, "tail", m)),
              handle("head", (m) => startEnd(a.id, "head", m)),
              ...pts.slice(1, -1).map((_, i) => handle(`corner-${i}`, (m) => startCorner(a.id, i, false, m))),
              ...pts.slice(1).map((_, i) => handle(`mid-${i}`, (m) => startCorner(a.id, i, true, m), MID_SHARE)),
            ]}
          </group>
          </ThingGroup>
        );
      })}
    </group>
  );
}

/** Where the handles of an arrow stand, by name: at its tail and its head, or each of its `several` heads, at each corner, in the middle of each stretch and where a branch leaves. */
function handlePlaces(a: LaidArrow, several: boolean): ReadonlyMap<string, { x: number; y: number }> {
  const { line, branches } = arrowLines(a);
  const at = new Map([["tail", line[0]]]);
  if (!several) at.set("head", line[line.length - 1]);
  [line, ...branches].forEach((points, k) => {
    const of = several ? `${k}-` : "";
    if (several) at.set(`head-${k}`, points[points.length - 1]);
    points.slice(1, -1).forEach((c, i) => at.set(`corner-${of}${i}`, c));
    points.slice(1).forEach((q, i) => at.set(`mid-${of}${i}`, middleClear(points[i], q, several && k === 0 ? branches.map((b) => b[0]) : [])));
    if (k > 0) at.set(`leaves-${k}`, points[0]);
  });
  return at;
}

/** The middle of the stretch from `p` to `q` - of the longest part of it, where branches leave it (`leaves`): clear of the handles there. */
function middleClear(p: { x: number; y: number }, q: { x: number; y: number }, leaves: readonly { x: number; y: number }[]): { x: number; y: number } {
  const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  const u = { x: (q.x - p.x) / len, y: (q.y - p.y) / len };
  const on = leaves
    .map((l) => ({ s: (l.x - p.x) * u.x + (l.y - p.y) * u.y, off: Math.abs((l.x - p.x) * u.y - (l.y - p.y) * u.x) }))
    .filter(({ s, off }) => off < 1e-6 * len && s > 0 && s < len);
  const cuts = [0, ...on.map(({ s }) => s).sort((a, b) => a - b), len];
  let best = 1;
  for (let i = 2; i < cuts.length; i++) if (cuts[i] - cuts[i - 1] > cuts[best] - cuts[best - 1]) best = i;
  const s = (cuts[best] + cuts[best - 1]) / 2;
  return { x: p.x + u.x * s, y: p.y + u.y * s };
}

/** The light round an arrow selected, along its line and its corners, as wide on the page at every zoom: coming and going, eased. */
function ArrowLight({ points, shown }: { points: readonly { x: number; y: number }[]; shown: boolean }) {
  const [there, setThere] = useState(shown);
  if (shown && !there) setThere(true);
  return there ? <ArrowLightDrawn points={points} shown={shown} gone={() => setThere(false)} /> : null;
}

/** The light itself, there only while it shows or goes: `gone` told once it has gone. */
function ArrowLightDrawn({ points, shown, gone }: { points: readonly { x: number; y: number }[]; shown: boolean; gone: () => void }) {
  const invalidate = useThree((st) => st.invalidate);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ ...UNDER_INK, color: COLORS.highlight, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), []);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => invalidate(), [shown, invalidate]);
  const level = useRef(restingAt(0));
  useFrame((_, dt) => {
    if (!levelStep(level.current, shown ? CHOSEN : 0, dt)) return;
    material.opacity = level.current.at;
    invalidate();
    if (material.opacity === 0 && !shown) gone();
  });
  const key = JSON.stringify(points);
  const geometry = useMemo(() => {
    const t = strokeTriangles(points, false, 2 * pageLength(LIT_PX));
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(t.positions.flatMap((v, i) => (i % 2 ? [v, 0] : [v])), 3));
    g.setIndex(t.indices);
    return g;
    // (made again as it moves)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} material={material} userData={OVER_ALL} position={[0, 0, -0.005]} frustumCulled={false} raycast={() => {}} />
  );
}
