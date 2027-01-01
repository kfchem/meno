import * as THREE from "three";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync, useFrame, useThree } from "@react-three/fiber";
import { documentOf, useEditor, useEditorStore } from "../store";
import {
  labelSetOf,
  sameAtZooms,
  type Atom as LAtom,
  type Bond as LBond,
  type LayoutOptions,
} from "../../../../lib/chem/layout2d";
import { layingByStructure, layoutByStructure, structureLayouts, type LaidOut } from "../../../../lib/chem/layoutStructures";
import { editorLayoutOptions, layoutAtomOf, layoutBond } from "../layoutOptions";
import type { Atom, Bond, Model } from "../store/types";
import { drawsAhead } from "../utils/drawnAhead";
import { trianglesOf } from "./polyTriangles";
import type { Steps } from "../utils/inTurns";
import { tellPageMoving } from "../utils/pageMoving";
import { useDrawingStyle } from "../useDrawingStyle";
import { needsFallback, useTypefaces } from "../../../fonts/typefaces";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { DrawnClock, DrawnClockContext, DrawnLayoutContext, DrawnZoomContext, LettersWaiting, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { usePageSeen } from "./pageSeen";
import { atomLevels } from "../utils/pageOrder";
import { NEW_ATOM, startAlone, type StrokeNode } from "../utils/stroke";
import { ChainGrow, ledShare } from "../utils/chainGrow";
import { CHAIN_EASE } from "../constants";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { DURATION, easeOut, frameClock } from "../../../theme/motion";
import { glideAt, partsOf, planGlide, type GlidePlan, type Pt } from "../utils/glide";
import { rowsBegun, rowsKept, type RowsOnWay } from "../utils/rowsOnWay";
import { atomsOnWay, layoutOnWay, strokeMade, WAY_LEAST, wayBetween, wayFound, type Inks, type LaidDrawing, type LayoutWay } from "../utils/layoutOnWay";
import { SideOver } from "../utils/sideOver";
import { labelReach } from "../workflow/selectionSet";
import { pressHeld } from "./pressHeld";
import { selectionMoving } from "../utils/dragSelection";
import { nearZoom, SETTLE_MS, zoomedLarge } from "../utils/largeZoom";
import { starsAtTheirAtoms } from "../chem/eta";
import { withDoubleHydrogens } from "../configuration/doubleHydrogens";
import { carriedTo } from "../projections/extend";
import { APPEAR_FROM, APPEAR_MS, HELD_MOST_MS, LEAVE_MS, appearedOnClock, fadedLeft, fadedOf, grownIn, leftOnClock, shrunkOut, stillAppearing, stillLeaving, strengthOf, type Appeared, type Left } from "../utils/appear";
import { tellPageComing } from "../utils/pageComing";
import { FAINT, goneAtomsRead } from "./conversationLit";
import { bracketsSaid } from "../utils/bracketsRound";
import { nextWriteStep, writeMoving, writingAt, writtenLetters, type WriteStep } from "../utils/writtenLetters";

/**
 * How far an atom may move in one change, while a button is held, and still
 * be drawn there at once: a drag follows the pointer. Further - a snap of a
 * turn, a drop onto an atom - or with no button held - a Clean-up, an undo -
 * the drawing goes there rather than appearing there. What the pointer
 * carries - the atoms that moved all moved alike, a selection dragged or
 * turned by its handle - is drawn there at once however far it went: a quick
 * drag, or the ends of a long structure turned, would otherwise glide behind
 * the pointer the whole way (the maintainer, 2026-10-07).
 */
const FOLLOWED = 0.35 * NOMINAL_BOND_LENGTH;
/** Close enough to where it is going to be drawn there. */
const ARRIVED = 1e-3;
/** How long the drawing takes to get where it is going, in ms. */
export const GLIDE_MS = DURATION.move * 1000;
/** How long a colour takes to go over to another, of the same clock. */
const TINT_MS = DURATION.quick * 1000;
/** The first frame of a move is one step on, whatever time went by before it (`DrawnClock.tick`): so far on a structure that goes over where it stands is drawn by the change itself. */
const FIRST_STEP_MS = 1000 / 60;

/** Whether `atoms` are those of `ids`, in that order. */
function sameIds(ids: readonly number[], atoms: readonly { id: number }[]): boolean {
  if (ids.length !== atoms.length) return false;
  for (let i = 0; i < ids.length; i++) if (ids[i] !== atoms[i].id) return false;
  return true;
}

/** Whether two lists hold the same objects, in order. */
function sameList<T>(a: readonly T[], b: readonly T[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** Whether two say the same level of each atom. */
const sameLevels = (a: ReadonlyMap<number, number>, b: ReadonlyMap<number, number>): boolean => a.size === b.size && [...a].every(([id, level]) => b.get(id) === level);

/** The id the atom a bond is being drawn out to goes by until it is made. */
export const EXTENDING_ATOM_ID = -1;
/** The new atom a stroke on empty space starts at, while it is drawn. */
const STROKE_START_ID = -100000;
const NO_BONDS: readonly Bond[] = [];
const NO_IDS: ReadonlySet<number> = new Set();
const NO_LEVELS: ReadonlyMap<number, number> = new Map();
const NO_PLACES: ReadonlyMap<number, Pt> = new Map();
/** Where none of the atoms moves. */
const STAYS: GlidePlan = { parts: [] };
const NONE_COMING = { appeared: {}, fresh: [], held: NO_IDS } as const;

/** The share of its size one as strong as what a conversation deleted is drawn has (utils/appear `strengthAt`). */
const FAINT_SIZE = Math.max(APPEAR_FROM, FAINT * FAINT);

/** The atoms marked as come since `before` that were drawn faint as `gone` till then, by when they came, with those of `was` marked still. */
function cameFrom(gone: readonly ReadonlySet<number>[], was: ReadonlyMap<number, number>, before: Appeared, now: Appeared): ReadonlyMap<number, number> {
  const out = new Map([...was].filter(([id, t]) => now[id] === t));
  for (const set of gone) for (const id of set) if (now[id] != null && now[id] !== before[id]) out.set(id, now[id]);
  return out.size ? out : NO_LEVELS;
}

/** `a` laid out apart from the rest, as `n` numbers it (lib/chem/layout2d `apart`): the same object while it is the same, so that it is not laid out again. */
function apartOf(kept: WeakMap<LAtom, LAtom>, a: LAtom, n: number): LAtom {
  let out = kept.get(a);
  if (!out || out.apart !== n) kept.set(a, (out = { ...a, apart: n }));
  return out;
}

/** What is drawn ahead of being put on the page (utils/drawnAhead): the drawing of `model`, laid out, and the way there from how the page was drawn as it was made. */
type Ahead = {
  model: Model;
  atoms: LAtom[];
  ended: LAtom[];
  bonds: LBond[];
  /** What it was laid out by, and the structures laid out for it. */
  given: readonly unknown[];
  levels: ReadonlyMap<number, number>;
  layout: LaidOut;
  kept: ReturnType<typeof structureLayouts>;
  /** From where, and how: none where too few atoms move for it. */
  from?: { shown: readonly LAtom[]; from: Map<number, Pt>; was: LaidDrawing; plan: GlidePlan; way: LayoutWay; first: { atoms: LAtom[]; layout: LaidOut } };
};

/** The colours of what the drawing gives none of its own. */
const inksOf = (opts: LayoutOptions): Inks => ({ line: opts.bondColor ?? "", label: opts.labelColor ?? "" });

/** An atom of the drawing at `p`, on its way. */
const movedTo = (a: LAtom, p: Pt): LAtom => ({ ...a, x: p.x, y: p.y, ...(a.z != null && p.z != null ? { z: p.z } : {}) });

/** An atom of the page as the layout takes it, the same object while the atom is; its charge beside it where it stands at brackets round it (`aside`). */
function takenOf(kept: WeakMap<Atom, LAtom>, a: Atom, aside: boolean): LAtom {
  let l = kept.get(a);
  if (!l || !!l.chargeAside !== aside) kept.set(a, (l = aside ? { ...layoutAtomOf(a), chargeAside: true } : layoutAtomOf(a)));
  return l;
}

/** The page's bonds as the layout takes them, each the same object while the bond is and its atoms are in their places (`index`, by id); none whose atoms are not drawn. */
function bondsTaken(kept: WeakMap<Bond, LBond>, bonds: readonly Bond[], index: ReadonlyMap<number, number>): LBond[] {
  const out: LBond[] = [];
  for (const b of bonds) {
    const a1 = index.get(b.a);
    const a2 = index.get(b.b);
    if (a1 == null || a2 == null) continue;
    let l = kept.get(b);
    if (!l || l.a1 !== a1 || l.a2 !== a2) kept.set(b, (l = layoutBond(b, a1, a2)));
    out.push(l);
  }
  return out;
}

/**
 * The drawing as it stands this frame - the model, with an atom that is being
 * dragged where the drag has put it, and a bond being drawn out of an atom
 * already there with its new atom - laid out once, for every layer to draw
 * from. Neither is drawn any other way: the bonds, wedges, joins and labels
 * of a gesture in progress are the ones it will leave behind, because they
 * come from the same layout.
 */
export function DrawnLayoutProvider({ children }: { children: ReactNode }) {
  const { camera, invalidate } = useThree();
  const [zoom, setZoom] = useState(
    () => (camera as THREE.OrthographicCamera).zoom || 1,
  );
  // (the same zoom for the layers that read it, each drawn again only as
  // what it reads of it changes: not in the layout's context, which every
  // layer reads - drawnLayoutContext `useDrawnZoom`)
  const [drawnZoom] = useState(() => drawnZoomOf(zoom));
  // (passed on once it is taken up - in the same commit as a layout laid out at it)
  useLayoutEffect(() => drawnZoom.set(zoom), [drawnZoom, zoom]);
  const take = setZoom;
  // The zoom it is laid out for (utils/largeZoom): the view's, taken up as
  // the view moves a hundredth from it (`nearZoom`) - the last of a wheel's
  // zoom, in steps too small to see, lays nothing out again; and, for a very
  // large drawing, only once the view has stayed within a hundredth of one
  // zoom for `SETTLE_MS` (the maintainer, 2026-10-13).
  const large = useRef(false);
  const settle = useRef<number | null>(null);
  // (the zoom the wait was last begun at: the view moving on from it by
  // less than a hundredth - a label fading in, the pointer lighting an
  // atom - waits for nothing)
  const from = useRef(zoom);
  useEffect(() => () => void (settle.current != null && window.clearTimeout(settle.current)), []);
  useFrame(() => {
    const z = (camera as THREE.OrthographicCamera).zoom || 1;
    if (!large.current) {
      if (settle.current != null) window.clearTimeout(settle.current);
      settle.current = null;
      from.current = z;
      if (!nearZoom(z, zoom)) take(z);
      return;
    }
    if (nearZoom(z, from.current)) return;
    from.current = z;
    if (settle.current != null) window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      settle.current = null;
      const now = (camera as THREE.OrthographicCamera).zoom || 1;
      from.current = now;
      take(now);
    }, SETTLE_MS);
  });
  const shownModel = useEditor((s) => s.model);
  const fullModel = useEditor((s) => s.fullModel);
  // (a record coming into view in its stack drawn as it comes, not here, until it is there: StackSwap2D)
  const swaps = useEditor((s) => s.recordSwaps);
  const model = useMemo(() => {
    const coming = new Set(Object.values(swaps).flatMap((w) => w.to));
    if (!coming.size) return shownModel;
    return { atoms: shownModel.atoms.filter((a) => !coming.has(a.id)), bonds: shownModel.bonds.filter((b) => !coming.has(b.a) && !coming.has(b.b)) };
  }, [shownModel, swaps]);
  const moveDrag = useEditor((s) => s.moveDrag);
  const extend = useEditor((s) => s.extend);
  const aromaticEnabled = useEditor((s) => s.aromaticEnabled);
  const aromaticRings = useEditor((s) => s.aromaticRings);
  const ringFills = useEditor((s) => s.ringFills);
  const style = useDrawingStyle();

  const draggedId =
    moveDrag.active && moveDrag.preview ? moveDrag.atomId : null;
  const dragX = moveDrag.preview?.x;
  const dragY = moveDrag.preview?.y;
  // (a bond dragged: its other atom laid out with the one previewed, as far from it as it is - docs/EDITOR-2D.md, *A bond dragged*)
  const withId = draggedId != null ? (moveDrag.bond?.with ?? null) : null;
  // (a projection's group dragged by its first atom: the rest of it laid out with it, as the drop puts it - projections/extend)
  const carried = draggedId != null ? (moveDrag.carried ?? null) : null;
  const led = useMemo(() => new Set([draggedId, withId, ...(carried?.ids ?? [])].filter((x): x is number => x != null)), [draggedId, withId, carried]);
  // A stroke under way: the atoms it has laid down, and the bond the pointer
  // is leading, to a new atom or onto one already there.
  const stroke = extend.active ? extend.stroke : null;
  const preview = extend.active ? extend.preview : null;
  // A chain's new bonds grow out of the last, and one taken back goes back the same way (utils/chainGrow)
  const grow = useRef<ChainGrow | null>(null);
  if (!grow.current) grow.current = new ChainGrow(CHAIN_EASE);
  const [growStep, setGrowStep] = useState(0);
  const growing = useRef(false);
  const hadChain = useRef(false);
  const chainNodes = stroke?.kind === "chain" ? stroke.nodes : null;
  const basePlace = (() => {
    if (!stroke) return null;
    if (stroke.baseId === NEW_ATOM) return stroke.start ?? null;
    const a = model.atoms.find((x) => x.id === stroke.baseId);
    return a ? { x: a.x, y: a.y } : null;
  })();
  const grownNodes: { node: StrokeNode; i: number; x: number; y: number }[] | null = (() => {
    const g = grow.current!;
    const now = performance.now();
    if (!chainNodes) {
      // (no chain: what was held of one that ended is let go, once)
      if (hadChain.current) {
        grow.current = new ChainGrow(CHAIN_EASE);
        hadChain.current = false;
      }
      growing.current = false;
      return null;
    }
    hadChain.current = true;
    g.set(chainNodes, now);
    const { out, moving } = g.at(now, (n, i, shown) => {
      const parent = n.from != null ? (n.from === -1 ? basePlace : shown[n.from]) : i > 0 ? shown[i - 1] : basePlace;
      return parent ?? n;
    });
    growing.current = moving;
    return out.map((h) => ({ node: h.node, i: h.i, x: h.x, y: h.y }));
    // (taken again at each frame it is on its way: growStep)
  })();
  void growStep;
  // (a bond led out by the pointer grows the same way as it is begun, its end never behind the pointer)
  const ledBirth = useRef<number | null>(null);
  const ledOut = preview && preview.atomId == null && preview.pathIndex == null && stroke && !stroke.nodes.length ? preview : null;
  const previewAt = (() => {
    if (!preview || !ledOut || !basePlace) {
      if (!stroke) ledBirth.current = null;
      return preview;
    }
    const now = performance.now();
    // (a frame on already in the one it begins in)
    ledBirth.current ??= now - 1000 / 60;
    const k = ledShare(basePlace, ledOut, extend.pointer, now - ledBirth.current, grow.current.ms);
    if (k < 1) growing.current = true;
    return { ...ledOut, x: basePlace.x + (ledOut.x - basePlace.x) * k, y: basePlace.y + (ledOut.y - basePlace.y) * k };
  })();
  // (each atom and bond as the layout takes it, the same object while it is
  // the same: what the layout made of a structure none of whose atoms and
  // bonds changed is taken again - lib/chem/layoutStructures)
  const takenAtoms = useRef(new WeakMap<Atom, LAtom>());
  const takenBonds = useRef(new WeakMap<Bond, LBond>());
  // (the atoms whose charges stand at brackets round them, not at themselves: utils/bracketsRound)
  const shapes = useEditor((s) => s.shapes);
  const aside = useMemo(() => bracketsSaid(shapes, model).aside, [shapes, model]);
  // (a repeat unit whose count is being written: the field stands where its count did, blank under it - components/BracketWord2D)
  const counting = useEditor((s) => (s.bracketTyping && "unit" in s.bracketTyping ? s.bracketTyping.unit : null));
  const ahead = useRef<Ahead | null>(null);
  // (what is dragged, by where its first atom is: with it the H's drawn at a double bond it is an end of - configuration/doubleHydrogens)
  const ledAt = useMemo(() => {
    const dragged = draggedId != null ? model.atoms.find((a) => a.id === draggedId) : undefined;
    const mate = withId != null ? model.atoms.find((a) => a.id === withId) : undefined;
    if (!dragged) return null;
    return (p: Pt): ReadonlyMap<number, Pt> =>
      new Map(
        withDoubleHydrogens(model, [
          { id: dragged.id, x: p.x, y: p.y },
          ...(mate ? [{ id: mate.id, x: mate.x + p.x - dragged.x, y: mate.y + p.y - dragged.y }] : []),
          ...(carried ? carriedTo(model, dragged.id, carried, p) : []),
        ]).map((m) => [m.id, m]),
      );
  }, [model, draggedId, withId, carried]);
  const atoms: LAtom[] = useMemo(() => {
    const kept = takenAtoms.current;
    const ledTo = ledAt && dragX != null && dragY != null ? ledAt({ x: dragX, y: dragY }) : NO_PLACES;
    const taken = (a: Atom, at?: Pt): LAtom => (aside.has(a.id) ? { ...layoutAtomOf(a, at), chargeAside: true } : layoutAtomOf(a, at));
    const out: LAtom[] = model.atoms.map((a) => {
      const place = ledTo.get(a.id);
      if (place) return taken(a, { x: place.x, y: place.y });
      const l = takenOf(kept, a, aside.has(a.id));
      return counting != null && l.sgroups?.some((g) => g.id === counting) ? { ...l, sgroups: l.sgroups.map((g) => (g.id === counting ? { ...g, label: " " } : g)) } : l;
    });
    // (a stroke on empty space: its own new atom where it starts - once it has a bond: alone, it is a bare vertex with its mark, never a
    //  lone CH4 - StrokeStart2D)
    if (stroke && stroke.baseId === NEW_ATOM && stroke.start && !startAlone(stroke, preview)) {
      out.push({ id: STROKE_START_ID, x: stroke.start.x, y: stroke.start.y, el: "C" });
    }
    (grownNodes ?? stroke?.nodes.map((n, i) => ({ node: n, i, x: n.x, y: n.y })) ?? []).forEach(({ node: n, i, x, y }) => {
      if (n.atomId == null && n.pathIndex == null) {
        out.push({ id: EXTENDING_ATOM_ID - i, x, y, el: "C" });
      }
    });
    if (preview && preview.atomId == null && preview.pathIndex == null) {
      out.push({ id: EXTENDING_ATOM_ID - 1000, x: previewAt!.x, y: previewAt!.y, el: "C" });
    }
    // (what was drawn ahead taken as it is, all that is worked out of it with it: `drawAhead`)
    return ahead.current?.model === model && sameList(ahead.current.atoms, out) ? ahead.current.atoms : out;
  }, [model, aside, counting, ledAt, dragX, dragY, stroke, preview, growStep]);
  // Where each atom is drawn: where it is, or - after a Clean-up, an undo, a
  // snap - on its way there, each structure turning as a whole and settling
  // into its new shape (utils/glide) rather than jumping. An atom being
  // dragged, and what a stroke is laying down, are drawn where the gesture
  // has them.
  // (each atom as it was drawn last)
  const shown = useRef<LAtom[]>([]);
  // (`was`: of many structures, the drawing they leave, gone from to the one laid out at the end, `e` of the way - utils/layoutOnWay)
  const glide = useRef<{ plan: GlidePlan; from: Map<number, Pt>; start: number; sizes?: Map<number, number>; was?: LaidDrawing; e: number; way?: LayoutWay; at?: { e: number; tint: number; layout: LaidOut } } | null>(null);
  // (a structure gone over as it stands, its first step laid out and in no frame yet: the drawing the last frame showed)
  const unseen = useRef<LaidDrawing | null>(null);
  const planned = useRef<LAtom[] | null>(null);
  // (the whole drawing as it was when last planned: a record of a stack of
  // drawings coming into sight - its stack laid out as a grid - goes from
  // where it stood in the stack, out of sight: utils/stacks)
  const fullBefore = useRef(fullModel);
  const [step, setStep] = useState(0);
  // (what was put down lately comes into view: grown from its middle, drawn again every frame till it is - utils/appear)
  const appeared = useEditor((s) => s.appeared);
  const appearing = useRef(false);
  const levels = useRef<ReadonlyMap<number, number>>(NO_LEVELS);
  // (what was taken off the page lately goes out of view the same way: its copy shrunk to its middle, drawn again every frame till it is gone)
  const leaving = useEditor((s) => s.leaving);
  const leavingNow = useRef(false);
  const leavers = useRef<ReadonlySet<number>>(NO_IDS);
  // (those too many to be laid out at each size, coming in or leaving at their size by their strength alone; each laid out apart, once)
  const faded = useRef<ReadonlySet<number>>(NO_IDS);
  const apartAtoms = useRef(new WeakMap<LAtom, LAtom>());
  const lastDrawn = useRef<LAtom[] | null>(null);
  // (the drawing with nothing on its way: a haptic bond's star at its ring's centre - chem/eta)
  const ended: LAtom[] = useMemo(() => (ahead.current?.atoms === atoms ? ahead.current.ended : starsAtTheirAtoms(atoms, model)), [atoms, model]);
  const lastLaid = useRef<LaidDrawing | null>(null);
  const drawnFrom = useRef<Model | null>(null);
  // (the atoms whose letters are asked for and not drawn yet: a structure put down is held, the whole of it, till they are - its
  //  clock started at the first frame that draws them; drawn again as that changes)
  const [letters] = useState(() => new LettersWaiting());
  const holding = useRef(new Set<number>());
  const heldAtoms = useRef<ReadonlySet<number>>(new Set());
  useLayoutEffect(() => letters.hear(() => setStep((n) => n + 1)), [letters]);
  const leaverBonds = useRef<readonly Bond[]>([]);
  // (both counted by the frames that draw them, from the first: a frame of the way each frame drawn - utils/appear `appearedOnClock`)
  const [appearClock] = useState(() => frameClock());
  // (the atoms a conversation deleted, drawn faint while that waits - ConversationGone2D -, now and as last drawn; and those of them back on
  //  the page, by when they came: they come in at their size, from as faint as they were seen)
  const [goneRead] = useState(goneAtomsRead);
  const goneFaint = useEditor((s) => goneRead(s.talking));
  const goneFaintWas = useRef(goneFaint);
  useLayoutEffect(() => void (goneFaintWas.current = goneFaint));
  const appearedWas = useRef(appeared);
  const fromFaint = useRef<ReadonlyMap<number, number>>(NO_LEVELS);
  // (when this drawing was made: what was put down, or left, long enough before it is not seen coming or going again)
  const [made] = useState(() => performance.now());
  // (and on a page not seen yet nothing comes, goes or moves: it is there, or gone - ./pageSeen)
  const pageSeen = usePageSeen();
  // (what moves goes by one clock too, the drawing and what goes with it: drawnLayoutContext `DrawnClock`)
  const [moveClock] = useState(() => new DrawnClock());
  const appearSeen = useRef(new Map<number, number>());
  // (the marks last found to be all in view, not gone through again at each frame of a drag)
  const allIn = useRef<Appeared | null>(null);
  const leftSeen = useRef(new WeakMap<Left<Atom, Bond>, { at: number; from: number }>());
  // (those first seen, their first frame not yet drawn: that frame shows them where they start, while the rest go a step on; `alone`, nothing else on its way)
  const firstUndrawn = useRef<{ marks: Set<number>; left: Set<Left<Atom, Bond>>; alone: boolean } | null>(null);
  const drawnAtoms: LAtom[] = useMemo(() => {
    if (planned.current !== atoms) {
      // what changed: drawn there at once, or on its way
      planned.current = atoms;
      // (where each atom was drawn: by its place, where the atoms are the
      // ones there were - an atom moved, at every frame of a drag - else by
      // its id; an atom the same object as before is where it was)
      const last = shown.current;
      const aligned = last.length === atoms.length && atoms.every((a, i) => last[i].id === a.id);
      let byId: Map<number, Pt> | null = null;
      const lastById = () => (byId ??= new Map(last.map((a) => [a.id, a])));
      const before = fullBefore.current;
      fullBefore.current = fullModel;
      if (!aligned && before !== fullModel && atoms.some((a) => !lastById().has(a.id) && a.id >= 0)) {
        const stacked = new Map(before.atoms.filter((a) => a.stack && !lastById().has(a.id)).map((a) => [a.id, { x: a.x, y: a.y }]));
        if (stacked.size) byId = new Map([...stacked, ...lastById()]);
      }
      const was = (a: LAtom, i: number): Pt | undefined => (aligned ? last[i] : lastById().get(a.id));
      let far = 0;
      // (the one way every atom that moved went, where they all went alike)
      let shift: { dx: number; dy: number } | null | undefined;
      const moved = new Set<number>();
      for (let i = 0; i < atoms.length; i++) {
        const a = atoms[i];
        const s = led.has(a.id) || a.id < 0 ? undefined : was(a, i);
        if (!s || s === a) continue;
        const dx = a.x - s.x;
        const dy = a.y - s.y;
        const d = Math.hypot(dx, dy);
        far = Math.max(far, d);
        if (d <= ARRIVED) continue;
        moved.add(a.id);
        if (shift === null) continue;
        if (shift === undefined) shift = { dx, dy };
        else if (Math.hypot(dx - shift.dx, dy - shift.dy) > ARRIVED) shift = null;
      }
      // (a selection turned by its handle, however far the turn takes the ends of a long structure in one frame: it eases its own steps - Selection2D's turn.
      //  And a copy dragged while what it is of goes back, each moving its own way - to the end of that way, the button let go: both eased by the drag itself - utils/dragSelection)
      const carried = (pressHeld() && shift != null) || selectionMoving.active || selectionMoving.apart;
      // (nor is a structure drawn otherwise where it stands on its way anywhere: it goes over from what is drawn of it, in the layout below)
      const going = glide.current && glide.current.plan !== STAYS;
      const atOnce = !pageSeen() || carried || (!going && (far <= ARRIVED || (pressHeld() && far <= FOLLOWED)));
      if (atOnce) {
        glide.current = null;
      } else {
        // (how large each was shown, where that changes: it goes over to it as it goes - docs/WORKSPACE.md, *Magnified display*)
        const sizes = new Map<number, number>();
        for (let i = 0; i < atoms.length; i++) {
          const s = was(atoms[i], i) as (Pt & { magnified?: number }) | undefined;
          if (s && (s.magnified ?? 1) !== (atoms[i].magnified ?? 1)) sizes.set(atoms[i].id, s.magnified ?? 1);
        }
        const leaves = moved.size >= WAY_LEAST && !sizes.size && lastLaid.current ? { was: lastLaid.current } : {};
        const planOf = (): { plan: GlidePlan; from: Map<number, Pt> } => {
          const from = new Map<number, Pt>();
          const to = new Map<number, Pt>();
          for (let i = 0; i < atoms.length; i++) {
            const a = atoms[i];
            const s = was(a, i);
            if (!s || led.has(a.id) || a.id < 0) continue;
            from.set(a.id, { x: s.x, y: s.y, ...(s.z != null ? { z: s.z } : {}) });
            to.set(a.id, { x: a.x, y: a.y, ...(a.z != null ? { z: a.z } : {}) });
          }
          // (the structures that moved: the rest stay as they are drawn, laid out as they were)
          return { from, plan: planGlide(from, to, partsOf(model.atoms, model.bonds).filter((part) => part.some((id) => moved.has(id)))) };
        };
        // (planned before it was put on the page: taken as it is)
        const a = ahead.current;
        const { plan, from } = a?.from && a.atoms === atoms && a.from.shown === last && !led.size && !sizes.size ? a.from : planOf();
        glide.current = { plan, from, start: moveClock.now(), sizes, e: 0, ...leaves };
      }
    }
    const g = glide.current;
    const e = g ? easeOut((moveClock.now() - g.start) / GLIDE_MS) : 1;
    if (g) g.e = e;
    // (its first step worked out before it was put on the page: taken as it is)
    const first = g && e === 0 && !g.sizes?.size && ahead.current?.from?.plan === g.plan ? ahead.current.from.first : undefined;
    const on = g && !first ? glideAt(g.plan, g.from, e) : null;
    const out = first
      ? first.atoms
      : on
        ? atoms.map((a) => {
            const k0 = g?.sizes?.get(a.id);
            // (one going over to another magnification: straight there, each atom from where it was - a growing is no turn)
            const f = k0 != null ? g?.from.get(a.id) : undefined;
            const p = f ? { x: f.x + (a.x - f.x) * Math.min(1, e), y: f.y + (a.y - f.y) * Math.min(1, e) } : on.get(a.id);
            // (as large as it is shown on its way: k going over with its places)
            const k = k0 == null ? null : Math.round((k0 + ((a.magnified ?? 1) - k0) * Math.min(1, e)) * 100) / 100;
            return p ? { ...movedTo(a, p), ...(k != null ? { magnified: k } : {}) } : a;
          })
        : atoms;
    shown.current = out;
    // (each structure just put down grown from its middle to its size: drawn so, never kept as where it was - utils/appear)
    const clock = appearClock.now();
    const wall = performance.now();
    // (each put-down with letters asked for and not drawn yet: held till they are - only a text library not answering lets one go)
    const waiting = letters.get();
    const since = pageSeen() ? made : Infinity;
    const heldAt = new Set<number>();
    for (const id of waiting) {
      const t = appeared[id];
      if (t != null && wall - t < HELD_MOST_MS) heldAt.add(t);
    }
    if (appearedWas.current !== appeared) {
      fromFaint.current = cameFrom([goneFaint, goneFaintWas.current], fromFaint.current, appearedWas.current, appeared);
      appearedWas.current = appeared;
    }
    const faint = fromFaint.current;
    // (one from faint is held a frame at the least, drawn faint on meanwhile: its letters are asked for only as it is drawn here)
    for (const t of faint.values()) if (!appearSeen.current.has(t)) heldAt.add(t);
    const shownAt = levels.current;
    const wasLeaving = leavers.current;
    const born =
      allIn.current === appeared
        ? NONE_COMING
        : appearedOnClock(appeared, appearSeen.current, clock, since, heldAt, holding.current, (id) => (faint.has(id) ? FAINT_SIZE : wasLeaving.has(id) ? shownAt.get(id) : undefined));
    const coming = stillAppearing(born.appeared, clock);
    if (!coming && !holding.current.size) allIn.current = appeared;
    const heldNow = new Set<number>();
    if (born.held.size) for (const id in appeared) if (born.held.has(appeared[id])) heldNow.add(Number(id));
    heldAtoms.current = heldNow.size ? heldNow : NO_IDS;
    const sizes = new Map<number, number>();
    const large = !coming ? NO_IDS : faint.size ? new Set([...fadedOf(appeared), ...faint.keys()]) : fadedOf(appeared);
    const kept = apartAtoms.current;
    const grown = grownIn(
      out,
      model.bonds,
      born.appeared,
      clock,
      led,
      { ids: large, apart: (a) => apartOf(kept, a, appeared[a.id]) },
      sizes,
    );
    // (its time counted on where the pointer has hold of it: let go within it, it does not set out again)
    appearing.current = coming;
    // (and each structure just taken off it, as it was, at its share of its size - after the rest: nothing of it is in the model)
    const going = leaving.length ? leftOnClock(leaving, leftSeen.current, clock, since, (id) => shownAt.get(id)) : { left: leaving, fresh: [] };
    const largeLeft = new Map<number, number>();
    if (stillLeaving(going.left, clock)) for (const l of fadedLeft(leaving)) for (const a of l.atoms) largeLeft.set(a.id, -l.at);
    const taken = takenAtoms.current;
    const place = (a: Atom) => {
      let l = taken.get(a);
      if (!l) taken.set(a, (l = layoutAtomOf(a)));
      return l;
    };
    const gone = stillLeaving(going.left, clock) ? shrunkOut(going.left, clock, place, { ids: new Set(largeLeft.keys()), apart: (a) => apartOf(kept, a, largeLeft.get(a.id)!) }) : null;
    if ((born.fresh.length && grown) || (going.fresh.length && gone)) {
      const first = (firstUndrawn.current ??= { marks: new Set(), left: new Set(), alone: true });
      for (const t of born.fresh) first.marks.add(t);
      for (const l of going.fresh) first.left.add(l);
    }
    if (firstUndrawn.current) {
      const { marks, left } = firstUndrawn.current;
      const on = [...appearSeen.current].some(([t, c]) => !marks.has(t) && clock - c < APPEAR_MS);
      firstUndrawn.current.alone = !on && !leaving.some((l) => !left.has(l) && clock - (leftSeen.current.get(l)?.at ?? -LEAVE_MS) < LEAVE_MS);
    }
    leavingNow.current = gone != null;
    leaverBonds.current = gone ? gone.bonds : NO_BONDS;
    leavers.current = gone ? new Set(gone.levels.keys()) : NO_IDS;
    if (gone) for (const [id, k] of gone.levels) sizes.set(id, k);
    levels.current = sizes.size ? sizes : NO_LEVELS;
    faded.current = large.size || largeLeft.size ? new Set([...large, ...largeLeft.keys()]) : NO_IDS;
    // (a haptic bond's star at its ring's centre as the ring is drawn - dragged, on its way - chem/eta)
    const shown2 = !grown && out === atoms ? ended : starsAtTheirAtoms(grown ?? out, model);
    const next = gone ? [...shown2, ...gone.atoms] : shown2;
    // (the same atoms in the same places - one coming in by its strength alone: the same list, laid out once)
    if (lastDrawn.current && sameList(lastDrawn.current, next)) return lastDrawn.current;
    lastDrawn.current = next;
    return next;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- step: a frame of the way there; model: its structures, and fullModel, where what comes into sight stood, read as the way is planned
  }, [atoms, led, step, appeared, leaving]);
  // A chain's bonds on their way out (or back): drawn again every frame until they are.
  useFrame(() => {
    if (!growing.current) return;
    setGrowStep((n) => n + 1);
    invalidate();
  });
  const sides = useRef<SideOver>(null!);
  sides.current ??= new SideOver();
  // Coming into view, going, or on the way somewhere: drawn again every frame until there - each frame the next step of it, worked out
  // before the frame is drawn (React's own time for it may come after that frame, which would then show the last step again), all that
  // moves by the same step (`DrawnClock`) - and the clock of what comes and goes a frame on, but for those the frame first draws: it
  // shows them where they start.
  const [gapStep, setGapStep] = useState(0);
  useFrame((_, dt) => {
    const first = firstUndrawn.current;
    firstUndrawn.current = null;
    const comes = appearing.current || leavingNow.current;
    const g = glide.current;
    const gap = gapEase.current;
    const before = moveClock.now();
    const begun = unseen.current != null;
    unseen.current = null;
    const moves = moveClock.tick(dt, g != null || gap != null || sides.current.busy);
    if (!comes && !moves) return;
    // (a structure that goes over as it stands was laid out a step on as it was changed: this frame shows that, only what else moves going on)
    if (g?.plan === STAYS && begun) {
      g.start += moveClock.now() - before;
      if (!comes && !gap && !sides.current.busy && !moveClock.busy()) return void invalidate();
    }
    if (comes && !first?.alone) {
      const was = appearClock.now();
      appearClock.tick(dt);
      const on = appearClock.now() - was;
      for (const t of first?.marks ?? []) appearSeen.current.set(t, (appearSeen.current.get(t) ?? was) + on);
      for (const l of first?.left ?? []) {
        const c = leftSeen.current.get(l);
        if (c) leftSeen.current.set(l, { ...c, at: c.at + on });
      }
    }
    if (!moves && first?.alone) return void invalidate();
    if (g && moveClock.now() - g.start >= GLIDE_MS) glide.current = null;
    if (gap && moveClock.now() - gap.start >= GLIDE_MS) gapEase.current = null;
    flushSync(() => {
      setStep((n) => n + 1);
      if (gap) setGapStep((n) => n + 1);
      if (moves) moveClock.tell();
    });
    firstUndrawn.current = null;
    // (all there: drawn so by this step, and no frame asked for after it)
    if (appearing.current || leavingNow.current || glide.current || gapEase.current || sides.current.busy || moveClock.busy()) invalidate();
  });
  useEffect(() => {
    if (glide.current || appearing.current || leavingNow.current || sides.current.busy) invalidate();
  });
  // (the model's bonds as the layout takes them, the same list while the
  // bonds and the atoms' places are: a drag moves atoms and keeps both)
  const modelBonds = useRef<{ ids: number[]; from: readonly Bond[]; out: LBond[]; index: Map<number, number> } | null>(null);
  const bonds: LBond[] = useMemo(() => {
    let laid = modelBonds.current;
    // (the bonds of what is leaving after the model's own)
    const listed = leaverBonds.current.length ? [...model.bonds, ...leaverBonds.current] : model.bonds;
    if (!laid || !sameIds(laid.ids, drawnAtoms) || !sameList(laid.from, listed)) {
      const index = new Map<number, number>();
      drawnAtoms.forEach((a, i) => index.set(a.id, i));
      const taken = bondsTaken(takenBonds.current, listed, index);
      const out = ahead.current?.model === model && sameList(ahead.current.bonds, taken) ? ahead.current.bonds : taken;
      modelBonds.current = laid = { ids: drawnAtoms.map((a) => a.id), from: listed, out, index };
    }
    if (!stroke) return laid.out;
    const index = laid.index;
    const out = [...laid.out];
    // where each node of the stroke is drawn: its own atom, or the one it
    // closed onto
    const baseIndex = index.get(stroke.baseId === NEW_ATOM ? STROKE_START_ID : stroke.baseId);
    // (a path index of -1 is the stroke's own start)
    const ofPath = (i: number) => (i === -1 ? baseIndex : index.get(EXTENDING_ATOM_ID - i));
    const at = (n: { atomId?: number; pathIndex?: number }, i: number) =>
      n.atomId != null
        ? index.get(n.atomId)
        : n.pathIndex != null
          ? ofPath(n.pathIndex)
          : index.get(EXTENDING_ATOM_ID - i);
    let from = baseIndex;
    (grownNodes ?? stroke.nodes.map((n, i) => ({ node: n, i }))).forEach(({ node: n, i }) => {
      if (n.from != null) from = ofPath(n.from) ?? from;
      const to = at(n, i);
      if (from != null && to != null && from !== to) {
        out.push({ a1: from, a2: to, order: 1, stereo: "none" });
      }
      from = to;
    });
    if (preview && from != null) {
      const to =
        preview.atomId != null || preview.pathIndex != null
          ? at(preview, -1)
          : index.get(EXTENDING_ATOM_ID - 1000);
      if (to != null && to !== from) {
        out.push({ a1: from, a2: to, order: 1, stereo: "none" });
      }
    }
    return out;
  }, [drawnAtoms, model.bonds, stroke, preview, growStep]);
  // Which bond is in front where two cross, said or taken away (chem/crossings): the gap opens or closes with the page's ease, never at once.
  const marksNow = useMemo(() => {
    const out = new Set<string>();
    for (const b of model.bonds) for (const front of b.behind ?? []) out.add(`${b.id}:${front}`);
    return out;
  }, [model.bonds]);
  const marksWere = useRef<Set<string> | null>(null);
  const gapEase = useRef<{ start: number; opening: Set<string>; closing: Set<string> } | null>(null);
  if (marksWere.current !== marksNow) {
    const was = marksWere.current;
    if (was) {
      const opening = new Set([...marksNow].filter((k) => !was.has(k)));
      const closing = new Set([...was].filter((k) => !marksNow.has(k)));
      if (opening.size || closing.size) gapEase.current = { start: moveClock.now(), opening, closing };
    }
    marksWere.current = marksNow;
  }
  useEffect(() => {
    if (gapEase.current) invalidate();
  }, [marksNow, invalidate]);
  const shownBonds: LBond[] = useMemo(() => {
    const g = gapEase.current;
    if (!g) return bonds;
    const e = easeOut(Math.min(1, (moveClock.now() - g.start) / GLIDE_MS));
    // (each gap on its way, by the bond behind and then the one in front: open as far as it has come, or as far as it has still to close)
    const shares = new Map<number, Record<number, number>>();
    const put = (key: string, share: number) => {
      const [back, front] = key.split(":").map(Number);
      shares.set(back, { ...(shares.get(back) ?? {}), [front]: share });
    };
    for (const k of g.opening) put(k, e);
    for (const k of g.closing) put(k, 1 - e);
    return bonds.map((l) => {
      const share = l.id != null ? shares.get(l.id) : undefined;
      if (!share) return l;
      return { ...l, behind: [...new Set([...(l.behind ?? []), ...Object.keys(share).map(Number)])], behindShare: share };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- gapStep: a frame of the way
  }, [bonds, gapStep]);
  // The typeface's own letters, and Japanese ones when a label has any, are
  // read when first needed; the layout is redone as they come in, and all
  // else that measures by its options - an arrow as long as the words over it, R and S - with it.
  // (whether any label needs them: worked out as the atoms change, not at every render - every frame of a drag over a large drawing)
  const anyJapanese = useMemo(() => needsFallback(model.atoms.map((a) => a.el)), [model.atoms]);
  const fonts = useTypefaces(style.fontFamily, anyJapanese);
  // (the circles and fills of a structure leaving that left the document with it: drawn with it as it goes - utils/appear `ringsLeft`)
  const ringsGoing = useMemo(() => {
    const circles = leaving.flatMap((l) => l.circles ?? []);
    const fills = leaving.flatMap((l) => Object.entries(l.fills ?? {}));
    return circles.length || fills.length ? { circles, fills: Object.fromEntries(fills) } : null;
  }, [leaving]);
  const opts = useMemo(() => {
    const keys = Object.keys(aromaticRings || {}).filter(
      (k) => aromaticRings[k],
    );
    // (not where every aromatic ring has one: they are among those)
    if (ringsGoing && (keys.length > 0 || !aromaticEnabled)) keys.push(...ringsGoing.circles);
    const aromaticCircle =
      keys.length > 0
        ? { enabled: new Set(keys) }
        : aromaticEnabled
          ? true
          : false;
    return editorLayoutOptions(style, { aromaticCircle, ringFills: ringsGoing ? { ...ringsGoing.fills, ...ringFills } : ringFills });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fonts: made anew as a typeface's letters come in
  }, [style, aromaticEnabled, aromaticRings, ringFills, ringsGoing, fonts]);
  // (a label is read by the abbreviations Meno knows, the user's among them)
  const abbreviations = useAppSettings((s) => s.abbreviations);
  // A label of one row or two - CHPh in a chain - changes from the one to the other once on the way, however the bonds beside it lie between
  // (utils/rowsOnWay): on the way of a glide, and of what is dragged to where it snaps; of many atoms on their way, by the way itself (utils/layoutOnWay)
  const rowsWay = useRef<{ of: unknown; rows: RowsOnWay } | null>(null);
  const [toX, toY] = [ledAt ? moveDrag.to?.x : undefined, ledAt ? moveDrag.to?.y : undefined];
  const bound = useMemo(() => (ledAt && toX != null && toY != null ? ledAt({ x: toX, y: toY }) : null), [ledAt, toX, toY]);
  const rowed: LAtom[] = useMemo(() => {
    const g = glide.current;
    const of = g ? (g.was ? null : g) : bound;
    if (!of || !lastLaid.current) {
      rowsWay.current = null;
      return drawnAtoms;
    }
    if (rowsWay.current?.of !== of) {
      const ends = g ? atoms : drawnAtoms.map((a) => (bound!.has(a.id) ? movedTo(a, bound!.get(a.id)!) : a));
      rowsWay.current = { of, rows: rowsBegun(lastLaid.current, drawnAtoms, ends, bonds, opts) };
    }
    const { rows } = rowsWay.current;
    return rows.size ? rowsKept(rows, drawnAtoms, bonds, opts) : drawnAtoms;
  }, [drawnAtoms, atoms, bonds, opts, bound]);
  // A label being written over an atom - or just kept or let go - its
  // bonds on their way to stop short of what is written, a step at a time,
  // and back to its label as drawn (lib/chem/layout2d `Writing`): the
  // writing (LabelTyping2D) draws the letters, the drawing none for it.
  const labelEdit = useEditor((s) => s.labelEdit);
  const writes = useRef(new Map<number, { n: number; step: WriteStep }>());
  const writtenOut = useRef(new Map<number, { from: LAtom; n: number; out: LAtom }>());
  const [writeTick, setWriteTick] = useState(0);
  const writeOn = useRef(false);
  // (counted by the frames drawn: the canvas busy as a label begins takes the bonds no further than a frame would)
  const [writeClock] = useState(() => frameClock());
  const written: LAtom[] = useMemo(() => {
    const now = writeClock.now();
    const map = writes.current;
    const set = labelSetOf(opts);
    const letters = (text: string, on: number) => writtenLetters(text, opts.fontPx, set, rowed.find((a) => a.id === on)).items;
    const editing = labelEdit.active && labelEdit.atomId != null && labelEdit.n != null ? labelEdit.atomId : null;
    // (begun on the selection's atoms: each it is written on makes room for it, as the one with the caret does)
    const editingIds = editing != null ? [editing, ...(labelEdit.atoms ?? []).filter((x) => x !== editing)] : [];
    for (const editing of editingIds) {
      const entry = map.get(editing);
      const text = labelEdit.value;
      if (!entry || entry.n !== labelEdit.n) {
        // (begun: from the label it had, as it was drawn - or from where it was on its way, written over again)
        let was: WriteStep | undefined = entry?.step;
        const last = lastLaid.current;
        const at = last ? last.atoms.findIndex((a) => a.id === editing) : -1;
        if (!was && last && at >= 0) {
          const a = last.atoms[at];
          const items = last.layout.texts.filter((t) => (t.beside ? t.markOf : t.atom) === at).map((t) => ({ ...t, x: t.x - a.x, y: t.y - a.y }));
          if (items.length) was = { n: nextWriteStep(), items, since: Number.NEGATIVE_INFINITY, hidden: false };
        }
        map.set(editing, { n: labelEdit.n!, step: { n: nextWriteStep(), text, items: letters(text, editing), since: now, was, hidden: true } });
      } else if (entry.step.text !== text) {
        // (a letter more, or fewer: on from where it was)
        map.set(editing, { n: entry.n, step: { n: nextWriteStep(), text, items: letters(text, editing), since: now, was: entry.step, hidden: true } });
      }
    }
    for (const [id, entry] of map) {
      if (editingIds.includes(id)) continue;
      // (kept or let go: back to its label as drawn, from what was written)
      if (entry.step.text != null) {
        map.set(id, { n: entry.n, step: { n: nextWriteStep(), since: now, was: entry.step, hidden: false } });
      } else if (!writeMoving(entry.step, now)) map.delete(id);
    }
    writeOn.current = [...map.values()].some((e) => writeMoving(e.step, now));
    if (!map.size) {
      writtenOut.current.clear();
      return rowed;
    }
    const kept = writtenOut.current;
    for (const id of [...kept.keys()]) if (!map.has(id)) kept.delete(id);
    return rowed.map((a) => {
      const entry = map.get(a.id);
      if (!entry) return a;
      // (the same object while it is the same, all the way there: its structure not laid out again)
      const there = !writeMoving(entry.step, now);
      const k = kept.get(a.id);
      if (there && k && k.from === a && k.n === entry.step.n) return k.out;
      const out = { ...a, writing: writingAt(entry.step, now) };
      if (there) kept.set(a.id, { from: a, n: entry.step.n, out });
      return out;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- writeTick: a frame of the way
  }, [rowed, labelEdit, writeTick, opts]);
  useFrame((_, dt) => {
    if (!writeOn.current) return;
    writeClock.tick(dt);
    setWriteTick((n) => n + 1);
    invalidate();
  });
  large.current = zoomedLarge(drawnAtoms.length);
  // The zoom it is laid out at: the view's - or, where the layout made at
  // the zoom it was last laid out at is the drawing at this one as well
  // (sameAtZooms), that one. A zoom then moves the view and leaves the
  // drawing as it is, rather than laying a drawing of thousands of atoms out
  // again at every frame of it.
  const laidAt = useRef<number | null>(null);
  const layoutZoom =
    laidAt.current != null && sameAtZooms(opts, shownBonds, laidAt.current, zoom) ? laidAt.current : zoom;
  laidAt.current = layoutZoom;
  const laid = useRef(structureLayouts());
  // (the level of the page each structure is on - one leaving the page, on the one it was on)
  const levelsWere = useRef<ReadonlyMap<number, number>>(new Map());
  const atomLevel = useMemo(() => {
    const now = atomLevels(model);
    const gone = [...levelsWere.current].filter(([id]) => leavers.current.has(id) && !now.has(id));
    const all = gone.length ? new Map([...now, ...gone]) : now;
    // (the same where nothing of it changed: the drawing is not laid out again)
    return sameLevels(all, levelsWere.current) ? levelsWere.current : (levelsWere.current = all);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- drawnAtoms: which are leaving
  }, [model, drawnAtoms]);
  // (a press held - a selection turned by its handle, or dragged, or an atom dragged: what it only carries keeps its layout, carried, and is
  //  laid out again once it is let go; what it reshapes reads its configuration as last read until then)
  const moving = useEditor((s) => s.panHold.active || s.moveDrag.active);
  // (the drawing laid out at the end of the way, once: gone through again only as what it is laid out from changes)
  const endLaid = useRef<{ from: readonly unknown[]; layout: LaidOut } | null>(null);
  // (how far it has gone over, where it goes over as it stands; and what it was last laid out by - the view's zoom, not the one it was laid out
  //  at: a wave drawn may ask for another of those while the view stands)
  const over = glide.current?.plan === STAYS ? glide.current.e : 1;
  const laidBy = useRef<{ model: Model; given: readonly unknown[]; rings: readonly unknown[] } | null>(null);
  const laidOut: LaidOut = useMemo(() => {
    const g = glide.current;
    const by = laidBy.current;
    const anew = by != null && (by.model !== model || !sameList(by.rings, [aromaticEnabled, aromaticRings, ringFills])) && sameList(by.given, [style, zoom, fonts, abbreviations]);
    // (a structure coming in or leaving, a bond being drawn, a label written, meanwhile: laid out at each frame, as a few are)
    if (!g?.was || (anew && g.plan === STAYS) || written !== drawnAtoms || drawnAtoms.length !== ended.length || leavingNow.current || appearing.current) {
      endLaid.current = null;
      const layout = layoutByStructure(written, shownBonds, opts, layoutZoom, laid.current, [fonts, abbreviations], moving, atomLevel);
      // (a structure drawn otherwise, its atoms where they were: a bond's order, a wedge, a side, a colour, a ring's circle or fill - or atoms
      //  come to it, or gone from it. It goes over from what is drawn, in this frame - nothing led by the pointer, written or cut short, no
      //  structure coming or going as a whole, meanwhile. Changed twice before a frame: from what the last frame showed)
      const was = unseen.current ?? lastLaid.current;
      if (!anew || !was || (g && g.plan !== STAYS) || moving || pressHeld() || extend.active || !pageSeen() || written !== drawnAtoms || shownBonds !== bonds || drawnAtoms.length !== ended.length || leavingNow.current || appearing.current) return layout;
      const end: LaidDrawing = { atoms: ended, bonds, layout };
      const way = wayBetween(strokeMade(was, end), end, STAYS, inksOf(opts), { was: () => labelReach(was.layout, was.atoms, opts), end: () => labelReach(layout, ended, opts) });
      if (!way.goes) {
        // (changed back to what is drawn: there already)
        glide.current = null;
        return layout;
      }
      unseen.current = was;
      // (its first step at once, the one its first frame would take: that frame is laid out once, not twice)
      const e = easeOut(FIRST_STEP_MS / GLIDE_MS);
      const tint = FIRST_STEP_MS / TINT_MS;
      const first = layoutOnWay(way, e, tint);
      glide.current = { plan: STAYS, from: new Map(), start: moveClock.now() - FIRST_STEP_MS, was, e, way, at: { e, tint, layout: first } };
      endLaid.current = { from: [ended, bonds, opts, layoutZoom, fonts, abbreviations, moving, atomLevel], layout };
      return first;
    }
    // (a gap where two bonds cross as it is at the end, too: what is on its way to it goes over with the rest, not a step of the gap's own at each frame)
    const from = [ended, bonds, opts, layoutZoom, fonts, abbreviations, moving, atomLevel];
    if (!endLaid.current || from.some((v, i) => v !== endLaid.current!.from[i])) {
      // (laid out ahead of being put on: taken as it is, with each structure of it)
      const a = ahead.current;
      if (a && a.ended === ended && a.bonds === bonds && !moving && sameList(a.given, [opts, layoutZoom, fonts, abbreviations]) && sameLevels(a.levels, atomLevel)) {
        laid.current = a.kept;
        endLaid.current = { from, layout: a.layout };
      } else endLaid.current = { from, layout: layoutByStructure(ended, bonds, opts, layoutZoom, laid.current, [fonts, abbreviations], moving, atomLevel) };
    }
    const end = endLaid.current.layout;
    if (g.way?.end !== end) {
      const f = ahead.current?.from;
      const there = f && f.plan === g.plan && f.way.end === end && f.was.layout === g.was.layout && f.was.atoms === g.was.atoms && f.was.bonds === g.was.bonds;
      g.way = there ? f.way : wayBetween(g.was, { atoms: ended, bonds, layout: end }, g.plan, inksOf(opts));
    }
    const f = ahead.current?.from;
    if (g.e === 0 && f?.first && f.way === g.way) return f.first.layout;
    // (as far on as it is drawn: the same drawing, and nothing of it drawn again)
    const tint = Math.min(1, (moveClock.now() - g.start) / TINT_MS);
    if (!g.at || Math.abs(g.at.e - g.e) + Math.abs(g.at.tint - tint) > 1e-9) g.at = { e: g.e, tint, layout: layoutOnWay(g.way, g.e, tint) };
    return g.at.layout;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- over: a frame of the way; the model and what else is read with it, as a way begins
  }, [written, drawnAtoms, ended, bonds, shownBonds, opts, layoutZoom, fonts, abbreviations, moving, atomLevel, over]);
  // (an atom dragged: a double bond's second line that goes to its other side goes across meanwhile - utils/sideOver)
  const sidesAt = sides.current.busy ? moveClock.now() : 0;
  const layout: LaidOut = useMemo(() => {
    if (moveDrag.active && laidOut !== endLaid.current?.layout && !glide.current && pageSeen()) return sides.current.drawn({ atoms: written, bonds: shownBonds, layout: laidOut }, lastLaid.current, moveClock.now());
    sides.current.end();
    return laidOut;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sidesAt: a frame of the way; the atoms and bonds are those it is laid out from
  }, [laidOut, moveDrag.active, sidesAt]);
  laidBy.current = { model, given: [style, zoom, fonts, abbreviations], rings: [aromaticEnabled, aromaticRings, ringFills] };
  // (and the atoms on their way out of another, or into one, where they are drawn)
  const onWay = layout !== endLaid.current?.layout && glide.current?.way?.end === endLaid.current?.layout ? glide.current?.way : undefined;
  const atOnWay = onWay && atomsOnWay(onWay, glide.current!.e);
  lastLaid.current = { atoms: written, bonds: shownBonds, layout, on: atOnWay };
  const back = atOnWay && [...atOnWay].filter(([, a]) => a.into != null);
  const goes = back?.length ? { e: glide.current!.e, at: new Map(back) } : undefined;
  // (a page put on that something else was drawn ahead of, or what was, drawn: let go of once the page is that one and its move is over)
  if (ahead.current && (ahead.current.model === model ? !glide.current : drawnFrom.current !== model)) ahead.current = null;
  drawnFrom.current = model;
  /**
   * The drawing of `next` made ready (utils/drawnAhead): its atoms and bonds as the layout takes them, laid out a structure a step beside
   * what is drawn, and the way there. What is drawn is not touched, and what is made is taken only where the page is then as it was
   * reckoned with, each part by itself: the zoom, the style, the drawing it leaves.
   */
  const drawAhead = useRef<(next: Model) => Steps<void>>(null!);
  drawAhead.current = function* (next) {
    if (moving || glide.current) return;
    const asideThen = bracketsSaid(shapes, next).aside;
    const atoms = next.atoms.map((a) => takenOf(takenAtoms.current, a, asideThen.has(a.id)));
    const ended = starsAtTheirAtoms(atoms, next);
    yield;
    const taken = bondsTaken(takenBonds.current, next.bonds, new Map(next.atoms.map((a, i) => [a.id, i])));
    // (the same list where none of them changes: a move of atoms alone keeps it, above)
    const bonds = modelBonds.current && sameList(modelBonds.current.out, taken) ? modelBonds.current.out : taken;
    const levels = atomLevels(next);
    const kept = structureLayouts(laid.current);
    yield;
    const layout = yield* layingByStructure(ended, bonds, opts, layoutZoom, kept, [fonts, abbreviations], false, levels);
    const made: Ahead = { model: next, atoms, ended, bonds, given: [opts, layoutZoom, fonts, abbreviations], levels, layout, kept };
    ahead.current = made;
    yield;
    const was = lastLaid.current;
    const from = shown.current;
    const there = new Map(from.map((a) => [a.id, a]));
    const moved = new Set(atoms.flatMap((a) => (there.has(a.id) && Math.hypot(a.x - there.get(a.id)!.x, a.y - there.get(a.id)!.y) > ARRIVED ? [a.id] : [])));
    if (!was || moved.size < WAY_LEAST) return;
    const at = (list: readonly LAtom[], ids: { has(id: number): boolean }) => new Map(list.flatMap((a) => (ids.has(a.id) ? [[a.id, { x: a.x, y: a.y, ...(a.z != null ? { z: a.z } : {}) }] as const] : [])));
    const places = at(from, new Set(atoms.map((a) => a.id)));
    const plan = planGlide(places, at(atoms, there), partsOf(next.atoms, next.bonds).filter((part) => part.some((id) => moved.has(id))));
    yield;
    const way = yield* wayFound(was, { atoms: ended, bonds, layout }, plan, inksOf(opts));
    // (and its first step, with what is drawn of it cut into triangles)
    const on = glideAt(plan, places, 0);
    const start = atoms.map((a) => (on.has(a.id) ? movedTo(a, on.get(a.id)!) : a));
    yield;
    const first = { atoms: start, layout: layoutOnWay(way, 0) };
    for (const p of first.layout.polys) trianglesOf(p);
    if (ahead.current === made) made.from = { shown: from, from: places, was, plan, way, first };
  };
  const value = useMemo(
    () => {
      const whole: DrawnLayout = { atoms: written, bonds: shownBonds, opts, layout, laidAt: layoutZoom, growing: levels.current, leaving: leavers.current, faded: faded.current, held: heldAtoms.current, letters, way: endLaid.current && glide.current?.plan !== STAYS ? glide.current?.was : undefined, over: endLaid.current && glide.current?.plan === STAYS ? glide.current.way : undefined, goingOver: endLaid.current != null, end: endLaid.current ? { atoms: ended, layout: endLaid.current.layout } : undefined, goes };
      if (!layout.byLevel) return { ...whole, levels: [{ level: 0, drawn: whole }] };
      const levelled = [...layout.byLevel].sort((a, b) => a[0] - b[0]);
      return { ...whole, levels: levelled.map(([level, part]) => ({ level, drawn: { ...whole, layout: part, letters: letters.shareOf(level) } })) };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- levels, held: worked out with the atoms, each a new one as it changes; leaving and faded change with the levels
    [written, shownBonds, opts, layout, layoutZoom, levels.current, heldAtoms.current],
  );
  // (how strong the page's structures are drawn, for what is drawn over the page and gives way to them: utils/pageComing)
  const store = useEditorStore();
  useEffect(() => {
    const doc = documentOf(store);
    return doc && drawsAhead(doc, (next) => drawAhead.current(next));
  }, [store]);
  // (and whether anything of it is on its way, for work that waits for that to end: utils/pageMoving)
  useLayoutEffect(() => tellPageMoving(store, glide.current != null));
  useEffect(() => () => tellPageMoving(store, false), [store]);
  useLayoutEffect(() => {
    let strongest = 0;
    for (const { id } of value.atoms) {
      if (!value.leaving?.has(id)) strongest = Math.max(strongest, strengthOf(id, value.growing, value.held));
      if (strongest >= 1) break;
    }
    tellPageComing(store, strongest);
  }, [store, value]);
  // (a level gone, or the drawing on one again: none of its letters waited for)
  const levelsDrawn = useRef<readonly unknown[]>([letters]);
  useLayoutEffect(() => {
    const now: readonly unknown[] = value.levels.map((l) => (l.drawn.letters === letters ? letters : l.level));
    for (const was of levelsDrawn.current) if (!now.includes(was)) letters.leave(was);
    levelsDrawn.current = now;
  }, [value, letters]);
  return (
    <DrawnZoomContext.Provider value={drawnZoom}>
      <DrawnClockContext.Provider value={moveClock}>
        <DrawnLayoutContext.Provider value={value}>
          {children}
        </DrawnLayoutContext.Provider>
      </DrawnClockContext.Provider>
    </DrawnZoomContext.Provider>
  );
}
