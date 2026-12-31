import * as THREE from "three";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { bendThrough, endBase, pointAt, pushMeasures, pushOutlines, type PushShape } from "../../../../lib/chem/pushArrow";
import { linkMeasures } from "../../../../lib/chem/relationArrow";
import { ALPHA, COLORS } from "../../../theme/colors";
import { DURATION, EASE, TAU, eased, follow, frameStep } from "../../../theme/motion";
import { ATOM_HOVER_RING_RADIUS_RATIO, ATOM_PICK_RADIUS_RATIO, BOND_PICK_THICKNESS_RATIO, DOUBLE_CLICK_MS } from "../constants";
import { useEditor, useEditorStore, type Relation } from "../store";
import { selectedAmong } from "../store/slices/selectionSlice";
import { magnifiedOptions } from "../../../../lib/chem/layoutStructures";
import { arrowsOf } from "../../../../lib/chem/relation";
import type { Ref } from "../../../../lib/chem/reference";
import { pageAt } from "../utils/page";
import { handleTakes } from "../utils/pushHandle";
import { pushTargetAt, sideOf } from "../../../../lib/chem/relationEnds";
import { nearlyOfThing, relationNow } from "../utils/nearlyRead";
import { NearlyMarks, type Said } from "./NearlyNotes2D";
import { SIGN_REACH, signBox, signClear } from "../utils/signClear";
import { labelHulls, labelSetOf } from "../../../../lib/chem/layout2d";
import { carriedShapes, carriedTo, endPlaces, laidKey, pushShapes } from "../utils/pushes";
import { drawnHydrogenEnds, linkMiddle, linkShapes, linkTargetAt, linkWords, type LinkLaidOut } from "../utils/links";
import { useHydrogensSaid } from "../chem/useHydrogensSaid";
import PageTip from "./PageTip";
import { useConversationLit } from "./conversationLit";
import { useDrawingStyle } from "../useDrawingStyle";
import { bySize, relationLevels, useRelationsGoing, type RelationLevel } from "./besideDrawing";
import { relationLook, useMarks } from "./markPresence";
import { useDrawnClock, useDrawnLayout, useDrawnZoom } from "./drawnLayoutContext";
import { arrowsGeometry } from "./arrowsInk";
import { relationOutlines, shapesGeometry } from "./pushInk";
import { pressSelects } from "../utils/pressSelects";
import { showPushes } from "../utils/pushesShown";
import { partUnder } from "../utils/labelHits";
import { rightDragPush } from "../utils/rightDrag";
import { RelationGroup } from "../presenting/AwayGroup";
import { talkMoves } from "../presenting/printFrames";
import { SHADE } from "./selectionShade";
import { atLevel, litOverAll, UNDER_INK } from "../pageGl/levels";
import { atomLevels, relationLevel } from "../utils/pageOrder";
import { useHost } from "../../../../lib/page/host";

type P = { x: number; y: number };
const NONE_LAID: readonly Laid[] = [];
const NONE_SAID: readonly Said[] = [];
/** An arrow as it is laid: an electron-pushing arrow, or an arrow between atoms. */
type Laid = ReturnType<typeof pushShapes>[number] | LinkLaidOut;
/** An arrow's handles: at its tail, its middle and its head. */
type Grip = "from" | "middle" | "to";

/** A handle's radius on the screen, in pixels. */
const HANDLE_PX = 6;
/** How far round its line an arrow is taken hold of, and lit as the pointer is on it, in bonds. */
const HOLD = 0.16;
/** How strongly the light behind an arrow under the pointer shows. */
const LIT = 0.18;
/** How strongly the shade behind a selected arrow shows: as all else selected is shaded (components/selectionShade). */
const CHOSEN = ALPHA.highlight * SHADE;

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
 * end leaves the atom it is on its whole disc, and a bond under it that bond's
 * line, until the arrow is lit or selected and its handles are seen.
 *
 * A click on one selects it, as a click selects anything (docs/EDITOR-2D.md, *Selecting*); Ctrl (⌘) with it adds it to the
 * selection or takes it out; held still, it is taken hold of. Selected, it is shaded as all that is selected is, and shows its
 * handles; dragged, it still bends - it has no place of its own to move to, its ends being its atoms'.
 *
 * The arrows between atoms (docs/EDITOR-2D.md, *Arrows between atoms*) are drawn and held here too, as these are: lit under the
 * pointer, a menu of their own, their ends dragged onto another atom; their middle dragged sets the side their arc stands on, and two
 * clicks on one lay it as Meno does again. An arrow of either kind laid again otherwise than it was - its ends moved past where another
 * way round is better by a Clean-up, an undo or a turn, its side changed, its bend let go - eases there from where it was, carried with its
 * ends: it never jumps.
 */
/** `value` as it was when `key` was last other than it is: the same object while what it is said to be stays the same. */
function useKept<T>(value: T, key: string): T {
  const kept = useRef({ key, value });
  if (kept.current.key !== key) kept.current = { key, value };
  return kept.current.value;
}

/** How far apart two curves' control points come, at most. */
function curvesApart(a: PushShape, b: PushShape): number {
  return Math.max(...(["start", "c1", "c2", "end"] as const).map((k) => Math.hypot(a[k].x - b[k].x, a[k].y - b[k].y)));
}

/** A curve a share `u` of the way from `a` to `b`: each control point and each dot so far along, as an arrow settles (both with as many dots). */
function settledShape(a: PushShape, b: PushShape, u: number): PushShape {
  const at = (p: P, q: P): P => ({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u });
  return { start: at(a.start, b.start), c1: at(a.c1, b.c1), c2: at(a.c2, b.c2), end: at(a.end, b.end), dots: b.dots.map((d, i) => ({ ...d, c: at(a.dots[i].c, d.c) })) };
}

export default function PushArrows2D() {
  const host = useHost();
  // (the page's arrows: its electron-pushing arrows and its arrows between atoms, of its relations: the same list while those are the same)
  const pushes = arrowsOf(useEditor((s) => s.relations));
  const hoveredPush = useEditor((s) => s.hoveredPush);
  const model = useEditor((s) => s.model);
  const bonds = model.bonds;
  const store = useEditorStore();
  const drawnNow = useDrawnLayout();
  const { atoms, layout, opts, growing, held: unlettered, faded } = drawnNow;
  // (those put down, gone or changed by themselves: utils/markPresence - each still laid on its atoms, wherever they go meanwhile; one whose atoms are gone too, as it was last drawn)
  const drawing = useEditor((s) => s.pushDraw != null);
  const drawnOut = useRef(false);
  const marks = useMarks("relation", useEditor((s) => s.relations), relationLook, { from: () => (drawnOut.current ? 1 : null) });
  useLayoutEffect(() => void (drawnOut.current = drawing), [drawing]);
  const wereOf = marks.gone.filter((g) => g.item.kind !== "orbital");
  // (those on a structure coming into view as large and as strong as it, and those of one leaving the page with it: ./besideDrawing)
  const going = useRelationsGoing(bonds);
  const style = useDrawingStyle();
  const { camera, gl, invalidate } = useThree();
  const m = useMemo(() => pushMeasures(style, NOMINAL_BOND_LENGTH), [style]);
  const lm = useMemo(() => linkMeasures(style, NOMINAL_BOND_LENGTH), [style]);
  const levelOf = useMemo(() => relationLevels(going.bonds.length ? going.bonds : bonds, { growing, held: unlettered, faded }), [going, bonds, growing, unlettered, faded]);
  const sized = (k: number) => (k === 1 ? { m, lm, opts } : { m: pushMeasures(style, NOMINAL_BOND_LENGTH * k), lm: linkMeasures(style, NOMINAL_BOND_LENGTH * k), opts: magnifiedOptions(opts, k) });
  // an end being drawn out: where the pointer is
  const [moving, setMoving] = useState<{ of: number; end: "from" | "to"; at: P } | null>(null);
  // (laid out again only as what they are laid by changes - not as the drawing is laid out again the same, at each frame of a zoom)
  // (a press held - a selection moved or turned: arrows carried with what they are drawn on, laid out again once it is let go)
  const held = useEditor((s) => s.panHold.active);
  const laidAt = useRef<{ shapes: Laid[]; at: Map<number, P> } | null>(null);
  const laidOn = useKept(layout, pushes.length || going.relations.length ? laidKey(layout) : "");
  // (let go: from the curves carried to those laid now - `settle`)
  const settle = useRef<{ t0: number; from: Map<number, { shape: PushShape; ends: readonly [P, P] }> } | null>(null);
  // (a frame at a time, by the clock the drawing goes by - drawnLayoutContext `DrawnClock`: each curve from where it was carried to
  //  where it is laid now, eased - or, where it has not as many dots, the one fading out as the other comes in)
  const [settleTick, setSettleTick] = useState(0);
  const [settling, setSettling] = useState(false);
  const settleStep = useCallback(() => setSettleTick((t) => t + 1), []);
  const clock = useDrawnClock(settling, settleStep);
  const shownLast = useRef<readonly Laid[]>([]);
  const wereLast = useRef<readonly Laid[]>([]);
  const wasHeld = useRef(held);
  const layAll = (these: readonly Relation[], on: Parameters<typeof pushShapes>[2]): Laid[] =>
    bySize(these, levelOf).flatMap(({ k, of }): Laid[] => {
      const at = sized(k);
      return [...pushShapes(of, atoms, on, laidOn, at.opts, at.opts.fontPx, at.m, moving ?? undefined), ...linkShapes(of, atoms, on, laidOn, at.opts, at.opts.fontPx, at.lm, moving ?? undefined)];
    });
  const goingShapes = useMemo(
    () => (going.relations.length ? layAll(arrowsOf(going.relations), going.bonds) : NONE_LAID),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- layAll: by those named
    [going, atoms, laidOn, opts, levelOf],
  );
  const goneKey = wereOf.map((g) => g.key).join();
  const wereShapes = useMemo(() => {
    if (!wereOf.length) return NONE_LAID;
    const laid = layAll(wereOf.map((g) => g.item), bonds);
    return wereOf.flatMap(({ item }) => laid.find((x) => x.push === item) ?? shownLast.current.find((x) => x.push === item) ?? wereLast.current.find((x) => x.push === item) ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- goneKey: which they are; layAll: by those named
  }, [goneKey, atoms, bonds, laidOn, opts, levelOf]);
  wereLast.current = wereShapes;
  const shapes = useMemo(() => {
    const last = laidAt.current;
    const carried = held && !moving && last && last.shapes.length === pushes.length && last.shapes.every((x, i) => x.push === pushes[i]) ? carriedShapes(last.shapes, last.at, atoms, bonds) : null;
    const letGo = wasHeld.current && !held;
    wasHeld.current = held;
    if (carried) return carried;
    const laid = layAll(pushes, bonds);
    const byId = new Map(laid.map((x) => [x.push.id, x]));
    const out = pushes.flatMap((r) => (byId.has(r.id) ? [byId.get(r.id)!] : []));
    const was = laidAt.current;
    laidAt.current = { shapes: out, at: endPlaces(pushes, atoms, bonds) };
    const now = clock.now();
    const endsOf = (x: Laid): [P, P] => [endBase(x.from), endBase(x.to)];
    if (letGo && shownLast.current.length) {
      settle.current = { t0: now, from: new Map(shownLast.current.map((x) => [x.push.id, { shape: x.shape, ends: endsOf(x) }])) };
      return out;
    }
    // (an arrow laid again otherwise than it was, beyond where its ends took it - its side, its bend, or the way round it is laid,
    // by a Clean-up, an undo, a turn: from where it was shown, carried with its ends, eased to where it is now laid; those
    // settling already, from where they are shown now. An electron-pushing arrow under a press held - it bent, an end's atom
    // dragged - follows the pointer as it is, eased once that is let go)
    const before = new Map((was?.shapes ?? []).map((x) => [x.push.id, x]));
    const jumped = out.filter((x) => {
      const b = before.get(x.push.id);
      return (x.push.kind === "link" || !held) && !moving && b && curvesApart(carriedTo(b.shape, endsOf(b), endsOf(x)), x.shape) > 0.2 * NOMINAL_BOND_LENGTH;
    });
    if (jumped.length) {
      const shown = new Map(shownLast.current.map((x) => [x.push.id, x]));
      const from = new Map<number, { shape: PushShape; ends: readonly [P, P] }>();
      for (const x of [...(settle.current ? out.filter((y) => settle.current!.from.has(y.push.id)) : []), ...jumped]) {
        const s = shown.get(x.push.id);
        if (s) from.set(x.push.id, { shape: s.shape, ends: endsOf(s) });
      }
      settle.current = { t0: now, from };
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- layAll, sized: by those named
  }, [pushes, atoms, bonds, laidOn, opts, m, lm, levelOf, moving, held, clock]);
  if (settle.current && clock.now() - settle.current.t0 >= DURATION.move * 1000) settle.current = null;
  if (settling !== (settle.current != null)) setSettling(settle.current != null);
  const shown = useMemo(() => {
    const st = settle.current;
    const u = st ? eased(EASE, Math.min(1, (clock.now() - st.t0) / (DURATION.move * 1000))) : 1;
    const going: { push: Relation; shape: PushShape }[] = [];
    const coming = new Set<number>();
    const now = shapes.map((x) => {
      const from = st?.from.get(x.push.id);
      if (!from || u >= 1) return x;
      const was = carriedTo(from.shape, from.ends, [endBase(x.from), endBase(x.to)]);
      if (was.dots.length !== x.shape.dots.length) {
        going.push({ push: x.push, shape: was });
        coming.add(x.push.id);
        return x;
      }
      return { ...x, shape: settledShape(was, x.shape, u) };
    });
    return { now, going, coming, u };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- settleTick: a frame of the way
  }, [shapes, settleTick, settling]);
  shownLast.current = shown.now;
  // (as they are drawn, for a box or a lasso to take: utils/pushesShown)
  useEffect(() => showPushes(store, shown.now.map((x) => ({ id: x.push.id, shape: x.shape }))), [store, shown]);
  // (those tied for a file's curved arrows, near to what it has: their mark at the top right of the curve - NearlyNotes2D -, off the letters, the bonds, the arrows and the other marks there)
  const near = useMemo((): readonly Said[] => {
    if (!shown.now.some((x) => x.push.nearly)) return NONE_SAID;
    // (all the arrows there, each outline once, as the lines it is of)
    const inked = shown.now.map(({ push, shape }) =>
      relationOutlines(push, shape, m, lm).flatMap((points) => points.map((p, i) => ({ x1: p.x, y1: p.y, x2: points[(i + 1) % points.length].x, y2: points[(i + 1) % points.length].y }))),
    );
    const signs: P[][] = [];
    return shown.now.flatMap(({ push, shape }): Said[] => {
      const notes = nearlyOfThing(push.nearly, () => relationNow(push));
      if (!notes.length) return [];
      const along = Array.from({ length: 17 }, (_, i) => pointAt(shape, i / 16));
      const corner = { x: Math.max(...along.map((p) => p.x)), y: Math.max(...along.map((p) => p.y)) };
      // (a label's letters reach as far from its atom as it is long)
      const texts = layout.texts.filter((t) => Math.hypot(t.x - corner.x, t.y - corner.y) < SIGN_REACH * 2 + t.text.length * opts.fontPx);
      const at = signClear(corner, {
        letters: [...texts.flatMap((t) => labelHulls(t, opts.fontPx, labelSetOf(opts)).map((hull) => hull.map((p) => ({ x: t.x + p.x, y: t.y + p.y })))), ...signs],
        lines: [...layout.lines, ...inked.flat().filter((l) => Math.hypot(l.x1 - corner.x, l.y1 - corner.y) < SIGN_REACH * 2)],
      });
      signs.push(signBox(at));
      return [{ kind: "push", id: push.id, at: [at.x, at.y, 0], notes }];
    });
  }, [shown, layout, opts, m, lm]);
  // (one mesh for each colour they are drawn in: the bonds' ink, unless an arrow is given its own - an arrow between atoms, the
  // style's for them where it sets one - and, settling, one for those fading out and one for those coming in, each as opaque as
  // it has come)
  const ink = opts.bondColor ?? "black";
  const linkInk = style.linkArrowColor ?? ink;
  // (in a talk whose things come and go, one for each arrow: one of them may be there and another not)
  const apart = useEditor((s) => s.presenting != null && talkMoves(s.slides));
  // (and one for each level of the page they lie on: utils/pageOrder)
  const pageLevels = atomLevels(model);
  const levelNow = (r: Relation) => relationLevel(r, pageLevels, model);
  const lying = [...shown.now, ...shown.going, ...goingShapes, ...wereShapes].map((x) => levelNow(x.push)).join();
  const drawn = useMemo(() => {
    const colourOf = (r: Relation) => r.color ?? (r.kind === "link" ? linkInk : ink);
    const strengthOfGone = new Map(wereOf.map((g) => [g.item, g.strength]));
    const meshes = (these: readonly { push: Relation; shape: PushShape }[], opacity: number, kind: string) => {
      // (each by itself where a talk's steps bring and take them, one by one; and those on a structure on its way into view, or out of it, apart: each structure at its own size and strength)
      const alike = new Map<string, { of: (typeof these)[number][]; level: RelationLevel; on: number }>();
      for (const one of these) {
        const { k, strength } = levelOf(one.push);
        const own = kind === "were" ? strengthOfGone.get(one.push) : marks.wayIn(one.push.id)?.strength;
        const level = own == null ? { k, strength } : { k, strength: strength * own };
        const on = levelNow(one.push);
        const key = `${colourOf(one.push)}:${on}${!apart && level.k === 1 && level.strength === 1 ? "" : `:${one.push.id}`}`;
        alike.set(key, { of: [...(alike.get(key)?.of ?? []), one], level, on });
      }
      return [...alike].map(([key, { of: them, level, on }]) => ({
        key: `${kind}:${key}`,
        of: apart ? them[0].push : null,
        color: colourOf(them[0].push),
        on,
        opacity: opacity * level.strength,
        geometry: arrowsGeometry(them, sized(level.k)),
      }));
    };
    return [
      ...meshes(shown.now.filter((x) => !shown.coming.has(x.push.id)), 1, "laid"),
      ...meshes(shown.now.filter((x) => shown.coming.has(x.push.id)), shown.u, "coming"),
      ...meshes(shown.going, 1 - shown.u, "going"),
      ...meshes(goingShapes, 1, "left"),
      ...meshes(wereShapes, 1, "were"),
    ];
    // (`levelNow` by what it gives: the levels, not the model, which every drag makes anew)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sized: by m, lm
  }, [shown, goingShapes, wereShapes, marks, m, lm, levelOf, ink, linkInk, apart, lying]);
  useEffect(() => () => drawn.forEach((d) => d.geometry.dispose()), [drawn]);

  const toWorld = (cx: number, cy: number): P => {
    const r = gl.domElement.getBoundingClientRect();
    const p = pageAt(((cx - r.left) / r.width) * 2 - 1, -(((cy - r.top) / r.height) * 2 - 1), camera);
    return { x: p.x, y: p.y };
  };

  /** Whether an arrow between atoms can be laid on `side` (`linkShape` lays it on the other where no arc can stand there). */
  const sideStands = (link: Relation, side: 1 | -1) =>
    linkShapes([{ ...link, shape: { ...link.shape, side } }], atoms, bonds, laidOn, opts, opts.fontPx, lm)[0]?.side === side;

  /**
   * A press on an arrow's line, or on its middle where the middle takes it
   * (`handleTakes`, `held`): a click selects it, held still it is taken hold
   * of (utils/pressSelects); dragged, it bends through the pointer as it
   * goes, one step - or, on its line, selected with what has a place of its
   * own, the selection goes.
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
    const link = now.push.kind === "link";
    // (two clicks: bent - or, an arrow between atoms, laid on its side - as Meno does again)
    const last = lastPress.current;
    lastPress.current = { id, t: performance.now() };
    if (last && last.id === id && performance.now() - last.t < DOUBLE_CLICK_MS) {
      if (link) s.updateLink(id, { side: null });
      else s.updatePush(id, { bend: null });
      s.suppressDoubleClick(DOUBLE_CLICK_MS);
      return;
    }
    const a = endBase(now.from);
    const b = endBase(now.to);
    const gesture = `bend-${performance.now()}`;
    const bend = (first: PointerEvent) => {
      const onMove = (mv: PointerEvent) => {
        const p = toWorld(mv.clientX, mv.clientY);
        // (an arrow between atoms: on the side of the line between its ends the pointer is on - where an arc can stand there)
        if (link) {
          const side = sideOf(a, b, p);
          const on = store.getState().relations.find((r) => r.id === id);
          if (on && on.shape?.side !== side && sideStands(on, side)) store.getState().updateLink(id, { side }, gesture);
        } else store.getState().updatePush(id, { bend: bendThrough(a, b, p) }, gesture);
      };
      // Escape lets the bend go, the arrow as it was at the press
      const onKey = (k: KeyboardEvent) => {
        if (k.key !== "Escape") return;
        k.preventDefault();
        k.stopPropagation();
        window.removeEventListener("pointermove", onMove);
        host.removeEventListener("keydown", onKey, true);
        store.getState().dropPushChange(id, gesture);
      };
      // (the view held still from the press, and let go, by the press: utils/pressSelects)
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp, true);
        host.removeEventListener("keydown", onKey, true);
      };
      onMove(first);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp, true);
      host.addEventListener("keydown", onKey, true);
    };
    pressSelects(store, toWorld, ev, toWorld(ev.clientX, ev.clientY), {
      selected: () => store.getState().selPushes.has(id),
      alone: () => store.getState().selectAlone("push", id),
      toggle: () => store.getState().togglePushSel(id),
      drag: bend,
      holdsView: true,
      // (selected among others, its handles are the selection's as its line is)
      handle: held && !selectedAmong(store.getState(), "push", id),
      held: { kind: "push", id },
    });
  };
  const lastPress = useRef<{ id: number; t: number } | null>(null);

  /**
   * A press on an end's handle: dragged, that end follows the pointer, and goes where it is let go - onto an atom, a bond or a gap - one
   * step. All else of the press is the arrow's, as on its line: a click selects it, held still it is taken hold of (utils/pressSelects).
   */
  const startEnd = (id: number, end: "from" | "to", e: { nativeEvent: PointerEvent; stopPropagation: () => void }) => {
    const ev = e.nativeEvent;
    if (ev.button !== 0) return;
    e.stopPropagation();
    pressSelects(store, toWorld, ev, toWorld(ev.clientX, ev.clientY), {
      selected: () => store.getState().selPushes.has(id),
      alone: () => store.getState().selectAlone("push", id),
      toggle: () => store.getState().togglePushSel(id),
      drag: (first) => drawEnd(id, end, first),
      holdsView: true,
      handle: true,
      held: { kind: "push", id },
    });
  };

  /** An end drawn out, from the move `first` that made the press on its handle a drag. */
  const drawEnd = (id: number, end: "from" | "to", first: PointerEvent) => {
    const onMove = (mv: PointerEvent) => setMoving({ of: id, end, at: toWorld(mv.clientX, mv.clientY) });
    onMove(first);
    // Escape lets the end go back where it was: nothing is changed, and the release after it does nothing (the view, held still from the press, is let go by the press: utils/pressSelects)
    let letGo = false;
    const onKey = (k: KeyboardEvent) => {
      if (k.key !== "Escape") return;
      k.preventDefault();
      k.stopPropagation();
      letGo = true;
      window.removeEventListener("pointermove", onMove);
      host.removeEventListener("keydown", onKey, true);
      setMoving(null);
    };
    const onUp = (up: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      host.removeEventListener("keydown", onKey, true);
      const st = store.getState();
      if (letGo) return;
      const at = toWorld(up.clientX, up.clientY);
      if (st.relations.find((r) => r.id === id)?.kind === "link") {
        const target = linkTargetAt(at, st.hovered, atoms, layout, opts, opts.fontPx, NOMINAL_BOND_LENGTH);
        if (target) st.updateLink(id, { [end]: target });
      } else {
        const target = pushTargetAt(at, st.hovered, atoms, st.model.bonds, NOMINAL_BOND_LENGTH);
        if (target) st.updatePush(id, { [end]: target });
      }
      setMoving(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
    host.addEventListener("keydown", onKey, true);
  };

  // how far each arrow's light and handles are in view, going over to it - and, apart, its light alone for a conversation's
  // change waiting to be kept or discarded (no handles: nothing is under the pointer)
  const level = useRef(new Map<number, number>());
  const litBy = useRef(new Map<number, number>());
  // (and how far each is shaded as selected)
  const chosenBy = useRef(new Map<number, number>());
  const chosen = useEditor((s) => s.selPushes);
  const lit = useConversationLit().relations;
  // (whose handles were drawn as they were lit: those of one gone go as they were)
  const gripped = useRef(new Set<number>());
  // (those gone, as they were and as strong as they are drawn: their light and handles go with them, taking no pointer)
  const there = new Set(shapes.map((x) => x.push.id));
  const gone = [...wereShapes, ...goingShapes].filter((x) => !there.has(x.push.id));
  const strengthGone = (r: Relation) => levelOf(r).strength * (wereOf.find((g) => g.item === r)?.strength ?? 1);
  const [, setTick] = useState(0);
  useFrame((_, dt) => {
    let changed = false;
    const d = frameStep(dt);
    // (let go of once it is gone: one done again is not lit as it was)
    for (const { current: seen } of [level, litBy, chosenBy, gripped]) for (const id of seen.keys()) if (!there.has(id) && !gone.some((x) => x.push.id === id)) seen.delete(id);
    for (const { push } of [...shapes, ...gone]) {
      const to = there.has(push.id) && (hoveredPush === push.id || moving?.of === push.id || chosen.has(push.id)) ? 1 : 0;
      const was = level.current.get(push.id) ?? 0;
      if (was !== to) {
        const n = follow(was, to, d, TAU.quick);
        level.current.set(push.id, Math.abs(n - to) < 0.01 ? to : n);
        changed = true;
      }
      const toChosen = chosen.has(push.id) ? 1 : 0;
      const wasChosen = chosenBy.current.get(push.id) ?? 0;
      if (wasChosen !== toChosen) {
        const n = follow(wasChosen, toChosen, d, TAU.quick);
        chosenBy.current.set(push.id, Math.abs(n - toChosen) < 0.01 ? toChosen : n);
        changed = true;
      }
      const toLit = lit.has(push.id) ? 1 : 0;
      const wasLit = litBy.current.get(push.id) ?? 0;
      if (wasLit !== toLit) {
        const n = follow(wasLit, toLit, d, TAU.quick);
        litBy.current.set(push.id, Math.abs(n - toLit) < 0.01 ? toLit : n);
        changed = true;
      }
    }
    if (changed) {
      setTick((t) => t + 1);
      invalidate();
    }
  });
  useEffect(() => invalidate(), [hoveredPush, lit, chosen, invalidate]);

  // (the view's zoom as the drawing takes it up, for the handles' size on the screen: drawn again as it changes -
  // drawnLayoutContext `useDrawnZoom` - only while an arrow shows its handles; with none lit, a zoom draws nothing
  // here again: every frame of a zoom, all of it was drawn again for handles not shown, found on Windows, 2026-10-16)
  const handled = hoveredPush != null || moving != null || [...level.current.values()].some((v) => v > 0);
  const k = HANDLE_PX / Math.max(useDrawnZoom((z) => (handled ? z : 1)), 1e-6);
  // (where an arrow's middle or an end lies near an atom, the two share the place: the nearer centre takes the pointer -
  // utils/pushHandle - and an end leaves the atom it is on the whole of its disc while the arrow is not lit)
  const reach = ATOM_PICK_RADIUS_RATIO * NOMINAL_BOND_LENGTH;
  const ringR = ATOM_HOVER_RING_RADIUS_RATIO * NOMINAL_BOND_LENGTH;
  const atomOf = (e: Ref) => ("atom" in e ? atoms.filter((a) => a.id === e.atom) : []);
  // (and every bond it lies over, what is nearer that bond's line, as wide as it is taken hold of: components/BondsPick2D)
  const bondHalf = (BOND_PICK_THICKNESS_RATIO / 2) * NOMINAL_BOND_LENGTH;
  const bondLines = () => {
    const at = new Map(atoms.map((a) => [a.id, a]));
    return model.bonds.flatMap((b) => {
      const [p, q] = [at.get(b.a), at.get(b.b)];
      return p && q ? [[p, q] as const] : [];
    });
  };
  // (an arrow between atoms under the pointer says what it ties - a drawn H, which of the two on its atom it is, once that is worked
  //  out for the drawing as it is: until then its tip waits, never changing its words as they come)
  const zoom = useDrawnZoom((z) => (hoveredPush != null ? z : 1));
  const said = useHydrogensSaid(model, pushes);
  const tipOf = shapes.find((x) => x.push.id === hoveredPush && x.push.kind === "link" && !moving);
  const waits = !!tipOf && !said && drawnHydrogenEnds([tipOf.push], atoms).length > 0;
  const tip = tipOf && !waits ? { key: `link-${tipOf.push.id}`, ...linkMiddle(tipOf.shape), w: 0.3 * NOMINAL_BOND_LENGTH, h: 0.3 * NOMINAL_BOND_LENGTH, text: linkWords(tipOf.push, atoms, bonds, said ?? undefined) } : null;
  return (
    <group>
      <PageTip at={tip} zoom={zoom} />
      {drawn.map(({ key, of, color, on, opacity, geometry }) => (
        <RelationGroup key={key} r={of} model={model}>
        <mesh name="arrows-drawn" geometry={geometry} renderOrder={21} frustumCulled={false} userData={atLevel(on)} raycast={() => {}}>
          <meshBasicMaterial color={color} opacity={opacity} toneMapped={false} depthTest={false} depthWrite={false} transparent side={THREE.DoubleSide} />
        </mesh>
        </RelationGroup>
      ))}
      {/* (an arrow between atoms lit: its two ends ringed, as an atom under the pointer is) */}
      {shapes.flatMap(({ push, from, to }) => {
        const lv = push.kind === "link" ? (level.current.get(push.id) ?? 0) : 0;
        if (lv <= 0) return [];
        return [endBase(from), endBase(to)].map((at, k) => (
          <mesh key={`end-${push.id}-${k}`} position={[at.x, at.y, 0]} renderOrder={5} raycast={() => {}}>
            <ringGeometry args={[ringR * 0.82, ringR, 48]} />
            <meshBasicMaterial color={COLORS.highlight} transparent opacity={ALPHA.highlight * lv} depthTest={false} depthWrite={false} toneMapped={false} />
          </mesh>
        ));
      })}
      {gone.map(({ push, shape }) => {
        const [lv, ch, lt] = [level, chosenBy, litBy].map(({ current: seen }) => (seen.get(push.id) ?? 0) * strengthGone(push));
        return (
          <group key={`gone-${push.id}`} name={`push-gone-${push.id}`}>
            <PushLight shape={shape} on={levelNow(push)} level={lv} shade={lt} chosen={ch} />
            {gripped.current.has(push.id) && <Grips shape={shape} level={lv} handle={k} />}
          </group>
        );
      })}
      {shapes.map(({ push, shape }) => {
        const grips = !chosen.has(push.id) || !selectedAmong(store.getState(), "push", push.id);
        gripped.current[grips ? "add" : "delete"](push.id);
        // (one on its way in - put down, done again - lit as strong as it is drawn)
        const strength = marks.wayIn(push.id)?.strength ?? 1;
        return (
          <PushHold
            key={push.id}
            id={push.id}
            on={levelNow(push)}
            shape={shape}
            level={(level.current.get(push.id) ?? 0) * strength}
            shade={(litBy.current.get(push.id) ?? 0) * strength}
            chosen={(chosenBy.current.get(push.id) ?? 0) * strength}
            handle={k}
            grips={grips}
            moving={moving?.of === push.id ? moving.end : undefined}
            onEnter={() => store.getState().setHoveredPush(push.id)}
            onLeave={() => {
              if (store.getState().hoveredPush === push.id) store.getState().setHoveredPush(null);
            }}
            onBend={(e) => startBend(push.id, e)}
            takes={(p, at, key) => {
              const s = store.getState();
              // (its handles seen: lit, or selected)
              const seen = s.hoveredPush === push.id || moving?.of === push.id || s.selPushes.has(push.id);
              if (seen) return handleTakes(p, at, atoms, reach);
              return handleTakes(p, at, atoms, reach, key === "middle" ? [] : atomOf(push.ends[key === "from" ? 0 : 1]), bondLines(), bondHalf);
            }}
            onTake={(key) => {
              const s = store.getState();
              s.clearHovered();
              if (s.hoveredPush !== push.id || s.hoveredPushGrip !== key) s.setHoveredPush(push.id, key);
            }}
            onGive={() => {
              if (store.getState().hoveredPush === push.id) store.getState().setHoveredPush(null);
            }}
            onHold={(key, e) => {
              // (a Mac's Ctrl-press on the tail where it leaves an atom, or over an atom or a bond, is the right press's: it draws from
              //  there - utils/rightDrag)
              if (rightDragPush(store.getState(), e.nativeEvent, undefined, () => partUnder(store, e.point)) != null) return;
              if (key === "middle" || selectedAmong(store.getState(), "push", push.id)) startBend(push.id, e, true);
              else startEnd(push.id, key, e);
            }}
          />
        );
      })}
      <NearlyMarks said={near} />
    </group>
  );
}

/** The band round an arrow's line that lights it. */
function useBand(shape: PushShape) {
  const band = useMemo(() => {
    const L = NOMINAL_BOND_LENGTH;
    const [line] = pushOutlines(shape, false, { thickness: 2 * HOLD * L, headLength: 0, headWidth: 0, headInset: 0, round: true, bondLength: L });
    return shapesGeometry([line]);
  }, [shape]);
  useEffect(() => () => band.dispose(), [band]);
  return band;
}

/** Where an arrow's handles are: its ends and its middle. */
const handlesOf = (shape: PushShape): [Grip, P][] => [
  ["from", shape.start],
  ["middle", pointAt(shape, 0.5)],
  ["to", shape.end],
];

/** What an arrow's band is lit with: `level` under the pointer, `shade` by a conversation, `chosen` selected. */
function LightInk({ level, shade, chosen }: { level: number; shade: number; chosen: number }) {
  return <meshBasicMaterial {...UNDER_INK} color={COLORS.highlight} transparent opacity={Math.max(LIT * Math.max(level, shade), CHOSEN * chosen)} visible={level > 0 || shade > 0 || chosen > 0} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />;
}

/** An arrow's handles as they are drawn, `level` in view. */
function Grips({ shape, level, handle }: { shape: PushShape; level: number; handle: number }) {
  if (level <= 0) return null;
  return handlesOf(shape).map(([key, at]) => (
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
  ));
}

/** The light of an arrow gone, going with it: it takes no pointer. */
function PushLight({ shape, on, level, shade, chosen }: { shape: PushShape; on: number; level: number; shade: number; chosen: number }) {
  const band = useBand(shape);
  return (
    <mesh geometry={band} position={[0, 0, -0.01]} renderOrder={-1} frustumCulled={false} userData={chosen > 0 ? litOverAll(on) : atLevel(on)} raycast={() => {}}>
      <LightInk level={level} shade={shade} chosen={chosen} />
    </mesh>
  );
}

/** Where an arrow is taken hold of: round its line, lit while the pointer is on it - and its handles, at its middle and its ends. */
function PushHold({
  id,
  on,
  shape,
  level,
  shade,
  chosen,
  handle,
  grips,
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
  /** The level of the page it lies on (utils/pageOrder): its handles are over everything. */
  on: number;
  shape: PushShape;
  level: number;
  /** How far its light alone is in view: a conversation's change to it waiting to be kept or discarded. */
  shade: number;
  /** How far it is shaded as selected. */
  chosen: number;
  handle: number;
  /** Whether its handles are drawn as it is lit: not while it is selected among others, whose drag is the selection's. */
  grips: boolean;
  /** The end being drawn out, if one is: its grab under the pointer, which goes on to what it is let go on. */
  moving?: "from" | "to";
  onEnter: () => void;
  onLeave: () => void;
  onBend: (e: { nativeEvent: PointerEvent; stopPropagation: () => void }) => void;
  /** Whether the handle `key` at `at` takes the pointer at `p`, rather than an atom beside it (utils/pushHandle). */
  takes: (p: P, at: P, key: Grip) => boolean;
  /** The pointer on a handle where the handle takes it: the arrow lit, and nothing behind it. */
  onTake: (key: Grip) => void;
  /** The pointer on a handle where an atom takes it: the arrow not lit by it. */
  onGive: () => void;
  /** A press on a handle where the handle takes it: its middle bends the arrow, an end is taken where it is let go. */
  onHold: (key: Grip, e: { nativeEvent: PointerEvent; point: P; stopPropagation: () => void }) => void;
}) {
  const band = useBand(shape);
  const handles = handlesOf(shape);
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
        const key = takenAt(e);
        if (key) {
          e.stopPropagation();
          onTake(key);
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
        <mesh geometry={band} position={[0, 0, -0.01]} renderOrder={-1} frustumCulled={false} userData={chosen > 0 ? litOverAll(on) : atLevel(on)} onPointerDown={onBend}>
          <LightInk level={level} shade={shade} chosen={chosen} />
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
        {grips && <Grips shape={shape} level={level} handle={handle} />}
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
