import { stereoSaidRows } from "../utils/stereoSaid";
import { useNoPaper } from "../pageParts";
import { lowestElsewhere } from "../utils/lowest";
import PageHtml from "./PageHtml";
import MeasureField from "./MeasureField";
import { useFrame, useThree } from "@react-three/fiber";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type RefObject } from "react";
import * as THREE from "three";
import { COLORS } from "../../../theme/colors";
import { DURATION, TAU, frameStep } from "../../../theme/motion";
import { levelStep, restingAt } from "./ringTiming";
import { usePresence } from "../../../theme/presence";
import { buttonHeld, movedByKeys } from "./buttonHeld";
import { atomColour, ballCircles, bondRadiusOf, linedBall, type Style3D } from "../../../../lib/chem/style3d";
import { thinLine } from "../pageGl/units";
import type { Look3D, Measure3D, Molecule3D, Rising3D, Turn3D } from "../store/types";
import { menoShader } from "../utils/menoShader";
import { PAGE_PX, pagePx, pageScale, pageSized } from "../utils/pageScale";
import { bentStickGeometry, stickBends, withStickBend } from "../utils/stickBend";
import { ORDERS_MARK } from "../utils/completeness";
import { FRAMES_CHIP_GAP, imaginaryShown, towardEye, drawnBonds, drawnLines, formingKey, isForming, fadeStep, bentLinesOf, bondLines, bondReach, linesOf, frameBondsOf, linesBetween, moleculeSays, frameOf, framesChipAt, magnifiedOf, seenShare, sharesOf, sharesWithheld, solidOf, spotFollowed, stereoMarks3d, stereoSpotsShown, valueSpots, WORLD_PER_ANGSTROM, type BondLine, type LabelBox, type LabelFade, type Solid, type SpotAbout, type StereoMark3D, type Stick } from "../utils/molecule3d";
import { heldSpread } from "./held";
import { besideStick, kindOf, MEASURE_FAN_OPACITY, MEASURE_RADIUS, measureMarks, measureText, measureValue, piecesOf } from "../utils/measure3d";
import { eyeOf, FRAME_ORDER, seenAt } from "../utils/page";
import { useFramesChip } from "./useFramesChip";
import { PORTS_Z } from "../workflow/look";
import { STACK_SWAP_MS } from "../utils/stacks";
import NotesMark3D from "./NotesMark3D";
import Overlay3D from "./Overlay3D";
import StereoInk3D, { type StereoInk } from "./StereoInk3D";
import type { LayoutOptions } from "../../../../lib/chem/layout2d";
import { calcLine } from "../../../../lib/calc/output";
import { isMarked, pairValue, resultsOn, valueText } from "../../../../lib/calc/results";
import { cardGroupsOf } from "../../../../lib/calc/sources";
import { VIBRATION_PERIOD, vibrationOffsets } from "../utils/vibration3d";
import PointedCard3D, { type CardGroups } from "./PointedCard3D";
import Surface3D from "./Surface3D";
import { frameCentre } from "../utils/surfaceMesh";
import { ballLinesOf, ballNumbersOf, byAtomOf, fadeOf, taughtOf, teachBent, useShading3d, type ShadeFrom } from "./shading3d";
import { JOINT_NUMBER_A, jointNumbersMesh, jointShare, jointUniforms, setJointAttributes } from "../utils/jointNumbers";
import { atomCardHead, atomGlyphsOf, glyphsWidth, NUMBER_HEIGHT_MOST_A, numberHeight, numberPlaces, numbersShownOn, placesViewKey, setBallNumberPlaces, setBallNumbers, type AtomNumberKind, type AtomNumberRow, type AtomNumbersShown } from "../utils/atomNumbers";
import { outlineMaterial } from "../utils/outlineMaterial";
import type { Grid } from "../../../../lib/calc/results";
import { ISO_ORBITAL, isoOf } from "../../../../lib/calc/grids";
import { dollyAt, dollyMatrix, RISE_ACROSS_FROM, RISE_END, RISE_GROW, RISE_UP } from "../utils/rise";
import { chainRuns } from "../../../../lib/chem/biopolymer";
import { atomSaid, bondSaid, residueInChain } from "../../../../lib/chem/entryParts";
import { bandsDrawn, layersAtRest, layersTowards } from "../utils/layersShown";
import { fillStretches, ribbonMesh, ribbonsBy, type RibbonMesh } from "../utils/ribbon";
import { sameMoleculeProps } from "../utils/moleculeHandlers";
import { besides, carried, carriedNumbers, comeTo, comings, comingStep, linesFrom, linesParting, middleGoes, middleMoved, partsOver, reindexed, solidWith, sticksOf, type Coming, type Parts, type Sticks } from "../utils/heldStill";
import { haloMaterial, withStoodBack } from "../utils/paleMaterial";
import { ALIKE } from "../utils/together3d";
import type { SuperposedGlide } from "../utils/superposedGlide";
import { CHIP_ROW } from "../workflow/look";
import { BALLS_NEAR, ballSegmentsFor, ballSegmentsNext, carriedInstanced, carriedSphere, LARGE_ATOMS, largeOn, outlineSegments, pxPerWorld, stickSegmentsFor } from "../utils/largeDrawing";
import { frontPart, type FrontPart } from "./frontPart";
import { placeAtoms, placeBonds, placePiece } from "./placed3d";
import { commitInstanceMatrices } from "./instances";
import { named3d } from "../workflow/selectionSet";
import { usePlaced } from "../pageGl/PagePlaced";
import type { OnItsWay } from "../presenting/moleculesBetween";
import { FADE_MS } from "../pageGl/presence";
import type { ChipFacts } from "../utils/chipSaid";
import { refinedFrame } from "../workflow/entries";
import MagnifiedMark from "./MagnifiedMark";
import { largestOf, lookDrawn, lookStepped, mixed, type LookDrawn } from "../utils/styleWay";
import { magnifiedMarkShift, SIGN_ROOM_PX } from "../utils/cornerMarks";
import { valueAt } from "../pageGl/valueChip";
import { valuesBoardOf, type ValueSeen } from "./valuesBoard";

/**
 * Drawn after everything on the page, and depth-tested: what stands off the
 * page is never covered by what lies on it, whatever order that is drawn in.
 */
export const OVER_PAGE = 100;

/** How many views have told the canvas where their values are (`ValuesBoard`): each its own key. */
let slots = 0;

/**
 * The outline's light, by how lit the molecule is - 0 not at all, 1 hovered
 * or turning, 2 moving: how wide, in pixels, and how much of the highlight
 * it takes. Between them it goes over smoothly. Selected, it has a broad,
 * pale outline as well, the selection's shade - which, as a press on it is
 * held, spreads out from the atom pressed on along its bonds.
 */
const OUTLINE_PX = [0, 1.6, 2.6];
const OUTLINE_BLUE = [0, 0.32, 0.6];
/**
 * The selection's broad outline. A conversation's change waiting on the molecule (`waiting`) is lit with it too, as 2D lights what a
 * change made under the drawing in the selection's shade (docs/LOOK.md, *Highlights*): the molecule itself is drawn at full strength.
 */
const SELECTED_PX = 5;
const SELECTED_BLUE = 0.27;
/** A chosen atom's ring, or a chosen bond's sleeve: how wide, in pixels, and how much of the highlight it takes. */
const CHOSEN_PX = 3.2;
const CHOSEN_BLUE = 0.75;
/** An atom whose drawing's atom is under the pointer: its outline, in pixels, and how blue. */
const LINKED_PX = 2.6;
const LINKED_BLUE = 0.5;
/** How long an atom or a bond is pointed at before what a calculation found of it is said, in milliseconds; and how far the card is off its ball, in pixels. */
const CARD_DELAY_MS = 250;
const CARD_OFF_PX = 10;
const outlineAt = (level: number, table: number[]) => {
  const i = Math.min(Math.floor(level), table.length - 2);
  return table[i] + (table[i + 1] - table[i]) * (level - i);
};
const HIGHLIGHT = new THREE.Color(COLORS.highlight);
const WHITE = new THREE.Color("#ffffff");
const blue = (k: number) => WHITE.clone().lerp(HIGHLIGHT, k);
/**
 * How quickly things follow, their time constants in seconds: the outline's
 * light, a molecule put back where it was, its atoms going to another frame,
 * and the molecule going over to its other look - its atoms growing or
 * shrinking, its bonds thickening or giving way, its finish changing.
 */
const OUTLINE_TAU = 0.07;
/** How long the outline's light, and the selection's, take to go, in seconds: as much slower than a light in 2D as their coming is. */
const OUTLINE_S = DURATION.quick * (OUTLINE_TAU / TAU.quick);
const PLACE_TAU = TAU.place;
const FRAME_TAU = 0.06;
/** How long a forming bond let go is kept while it goes, in ms (it goes as an outline does: OUTLINE_TAU). */
const FORMING_GOES_MS = 12 * 1000 * OUTLINE_TAU;
const NONE_FORMING: readonly [number, number][] = [];
/** How quickly a vibration's swing eases in, and out as it comes to rest, in seconds. */
const VIBRATION_TAU = 0.25;
const LOOK_TAU = 0.08;
const LOOKS = ["primary", "secondary"] as const;
/**
 * The line round the balls (utils/outlineMaterial) is a ball drawn again,
 * as smooth as the balls up to LINES_FINE_MOST atoms, and of LINES_COARSE
 * segments past them, never more than the balls have (utils/largeDrawing
 * `outlineSegments`): measured on 10 648 atoms and 30 492 bonds, a frame
 * took 14.0 ms with no line, 19.7 ms with lines as smooth as the balls (32
 * segments) and 16.4 ms with 16 - its rim strays from a circle by under a
 * pixel up to balls 40 pixels across.
 */
const LINES_FINE_MOST = 2000;
const LINES_COARSE = 16;
/** Where what goes under an opened frames chip lies among the page's HTML: over the workflow's ports, as the chip is over them (Workflow2D hides those under it). */
const CHIP_RAISED_Z: [number, number] = [PORTS_Z + 3, PORTS_Z + 1];
/** A chip as large as the page draws it, hung from its middle - a measure's value - or from its top - what it says of its 3D structure, below it (utils/pageScale `pageSized`). */
const SIZED_MIDDLE = pageSized("middle");
const SIZED_TOP = pageSized("top");
/** How gently the frames' chip follows the molecule's lowest point as it turns, in seconds. */
const PILL_TAU = 0.12;
/** How quickly a stereo label goes round its atom to the way it stands best, as the molecule turns, in seconds: as `TAU.move`. */
const STEREO_TAU = 0.07;
/** How long a stereo label takes to come into view, and to go out of it, in seconds: as CSS's `meno-fade-in` and `meno-fade-out`. */
const STEREO_FADE = { in: DURATION.base, out: DURATION.quick };
/** How many frames labels shown together wait at the most for all of them to be there, before those there fade in. */
const STEREO_WAIT_FRAMES = 30;
/** A turn this small is followed at once - a drag's, or a turn on its own; a larger one is gone over to. */
const TURN_FOLLOWED = 0.3;
/** How much larger the atom under the pointer is drawn, and its spring: the 3D viewer's. */
const ATOM_SWELL = 1.1;
/**
 * A stereocentre's label: where it stands before it is first placed, the
 * white round its letters, and the room between it and its atom's ball.
 */
/** How quickly the numbers on the balls come and go, in seconds. */
const NUMBERS_TAU = 0.08;
/** The most atoms a molecule has for its numbers to be placed clear of the balls in front: past it, each in its ball's middle. */
const NUMBERS_PLACED_MOST = 600;
/** Every atom's number in its ball's middle, at its full size, not shown: x, y, share, shown, for each. */
const restingPlaces = (n: number) => Float32Array.from({ length: 4 * n }, (_, k) => (k % 4 === 2 ? 1 : 0));
const easeOutCubic = (u: number) => 1 - (1 - Math.min(Math.max(u, 0), 1)) ** 3;
const easeInOutCubic = (u: number) => {
  const t = Math.min(Math.max(u, 0), 1);
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
};
const SPRING = { stiffness: 150, damping: 15 };
/**
 * A stack going over from one molecule to the next (utils/stacks, as long as
 * STACK_SWAP_MS): how much larger the one let go of grows as it
 * comes towards the viewer and fades, and how much smaller the next starts
 * as it rises from behind; and how far each travels in depth, as a share of
 * its reach.
 */
const SWAP_NEAR = 0.35;
const SWAP_FAR = 0.3;
const SWAP_DEPTH = 1.5;
/** How far behind all that is drawn a ribbon only near the pointer is taken to be, in the page's units. */
const NEAR_BEHIND = 1e6;
/** The most dashes and arc steps one molecule's measurements are drawn with. */
const MEASURE_PIECES = 2048;


/** One step of a spring towards `to`, which says whether it is still moving. */
function spring(s: { v: number; vel: number; to: number }, dt: number): boolean {
  const force = -SPRING.stiffness * (s.v - s.to) - SPRING.damping * s.vel;
  s.vel += force * dt;
  s.v += s.vel * dt;
  if (Math.abs(s.v - s.to) < 1e-3 && Math.abs(s.vel) < 1e-3) {
    s.v = s.to;
    s.vel = 0;
    return false;
  }
  return true;
}

/** `v` a step `dt` nearer `to`, with time constant `tau`; there once near enough. */
function follow(v: number, to: number, dt: number, tau: number): number {
  const next = to + (v - to) * Math.exp(-dt / tau);
  return Math.abs(next - to) < 1e-3 ? to : next;
}

/**
 * A copy splitting off the molecule it was made from (a value set on a
 * result, which is never edited itself): its atoms from that one's places
 * (`places`, laid as its own frames are) to its own, and its place from that
 * one's (`at`) to its own, over `seconds` from `start` (`performance.now()`);
 * `back`, undone, the other way - into that one, and gone.
 */
export type Split3D = { places: ArrayLike<number>; at: { x: number; y: number }; start: number; seconds: number; back?: boolean };

export type Molecule3DViewProps = {
  m: Molecule3D;
  style: Style3D;
  look: Look3D;
  frame: number;
  turn: Turn3D | undefined;
  /**
   * How it is turned, read as each frame is drawn, in place of `turn`: a turn that changes all the time, changed
   * without anything drawn again but the frame (./Shown3D).
   */
  turning?: { readonly current: THREE.Quaternion };
  /**
   * How it is turned now, read as each frame is drawn, in place of `turn`: on the page, its turn as the store holds it, so that a turn set
   * during the frame - a molecule let go turning on (utils/coast) - is drawn in that frame, not the next, when the page is drawn again.
   */
  turnOf?: (id: number) => Turn3D | undefined;
  /**
   * How it is drawn while it is on its way to being another of its compound, or another to being it (presenting/moleculesBetween), read as
   * each frame is drawn, by its id: its atoms between their places and the other's, it where it is by then - and, once there, at rest at
   * once. None, at rest.
   */
  onTheirWay?: (id: number) => OnItsWay | null;
  /** Where it is drawn and how it is turned while it is one of several superposed, which go as one body (utils/superposedGlide): read as each frame is drawn - and told where it was drawn. */
  glide?: SuperposedGlide;
  /** One of several superposed that are told apart by paleness, and not the first of them: drawn paler (utils/memberLook). */
  pale?: boolean;
  /** One of several superposed: its atoms whose ball is not drawn, an earlier structure's lying there (utils/superposition3d `ballsUnder`) - gone, and back, as a ball swells. */
  under?: ReadonlySet<number>;
  /** Which of its superposition's structures' own chips its frames chip is, from the top: they hang in a column under the superposition's. */
  chipRow?: number;
  /** How lit its outline is: 0 not at all, 1 hovered or turning, 2 moving. */
  lit: number;
  selected: boolean;
  /**
   * A conversation made or changed it, and its changes wait to be kept or discarded (docs/CONVERSATIONS.md, *Keep and Discard*): lit
   * under it as what is selected is, eased in, till then - itself drawn at full strength, as 2D draws what a change made or kept.
   */
  waiting?: boolean;
  /** Its atoms chosen, by index; and its bonds. */
  chosen: number[];
  chosenBonds: number[];
  /** A long press on it, which selected it: the atom pressed on, and when it was one (`performance.now()`). */
  holding: { from: number; start: number } | null;
  /** Being moved by the pointer: where it stands is where it is put, at once. */
  following: boolean;
  /** It is pointed at or selected: a single geometry's chip is seen then (useFramesChip; a click opens it). */
  framesOpen: boolean;
  /** One of a set's: its notes kept short, within its room under the set's name (`NoteMark`). */
  inSet?: boolean;
  /** The foot of the set it is in, on the page: its frames chip, opened, goes down clear of it - never over the set's other molecules and their chips. */
  setFoot?: number;
  /** Its frames chip hangs this far lower (page units): a stack chip hangs where it would (workflow/heldView). */
  chipDrop?: number;
  onFrame: (frame: number) => void;
  /** Its chip's dot pressed: the lowest conformer shown, and followed again (store `followLowest3d`). */
  onLowest?: () => void;
  /** Its measurement under the pointer, by id; null, none. */
  hoveredMeasure: number | null;
  /** Taken away: it shrinks out of view, and says when it is gone. */
  leaving?: () => void;
  /** Rising out of its drawing: where it started, over the drawing, and when; and what is told once it has risen. */
  rising?: Rising3D;
  /** Its search goes on (store `growing3d`): its chip says so, its conformers growing as they come. */
  searching?: boolean;
  /** What its search has found since a conformer was picked (store `lowerFound3d`): a dot on its chip, and a press on it shows the lowest. */
  found?: "lower" | "window";
  /** Splitting off the molecule it is a copy of, a value set on it (`Split3D`): over it at first, as it is, gliding out to its own place as its value goes over to the new one; or, `back`, undone, the other way, and gone. */
  split?: Split3D;
  /** Its atom whose drawing's atom is under the pointer: lit as if it were. */
  linkedAtom?: number | null;
  /** Its atom under the pointer, as it comes and goes. */
  onHoverAtom?: (atom: number | null) => void;
  /** Its drawing has changed since it was made from it: said in its mark, made again from its menu (PartMenu). */
  drawingChanged?: boolean;
  /** Its menu, asked for by its mark right-clicked. */
  onMenu?: (e: MouseEvent) => void;
  /** What its mark says of bond orders read with a charge its file does not give (chem/ordersOffered), and what a press on the mark does: takes them. */
  offered?: readonly string[];
  onOrders?: () => void;
  /** Its other frames - conformers - drawn over the one it shows. */
  overlay?: boolean;
  /** Those each as strong as its share, not as is usual (Overlay3D). */
  overlayByShare?: boolean;
  /** Its stereocentres' and double bonds' labels shown, by atom and bond index (document `stereoShownOf`); none, none. */
  stereoShown: { atoms: readonly number[]; bonds: readonly number[] } | null;
  /**
   * R and S as the drawing writes them: as large as its R and S, on the
   * page or on the screen; in its typeface; in parentheses or not; and how
   * far off its ball, as a share of the drawing's label size.
   */
  stereoFont: { size: number; units: "world" | "px"; family: string; parentheses: boolean; gap: number; opts?: LayoutOptions };
  /** The numbers shown on its atoms: of what kind, and on which (utils/atomNumbers); none, none. */
  atomNumbers?: AtomNumbersShown | null;
  onRisen?: () => void;
  /** The motion it moves in - a vibration, its list's row chosen: its atoms' displacements, x, y, z of each; none, it rests. */
  motion?: number[] | null;
  /** Its atoms marked, as its drawing's atom under the pointer is: a list's row pointed at, or chosen. */
  marked?: number[];
  /** One of its calculation's lists, open under it (CalcList3D). */
  list?: ReactElement;
  /** The surface it shows - a list's row chosen - and the value it is drawn at; none, none (or one fading out). */
  surface?: Grid | null;
  surfaceIso?: number;
  /** What colours the surface, where another grid does, and the values its scale runs between. */
  surfaceColour?: { grid: Grid; from: number; to: number } | null;
  /** The value a hand last dragged a surface's slider to, and whose, by the molecule's id: at that value, it follows the hand. */
  surfaceDragged?: RefObject<{ id: number; iso: number } | null>;
  /** Its surface there and gone whole, with nothing half-way: a talk's. */
  surfaceAtOnce?: boolean;
  /** Its measurement whose value is being typed, by id: its chip a field; none, none. */
  editingMeasure?: number | null;
  /** One of a stack, the one it shows (utils/stacks): the stack's chip, not its own, says which (StackChip3D). */
  stacked?: boolean;
  /**
   * Its stack going over to it or from it (`dir`), since `start`
   * (`performance.now()`): the one let go of comes towards the viewer and
   * fades, and says so once gone (`onSwapped`); the next rises from behind.
   */
  swap?: { dir: "in" | "out"; start: number };
  onSwapped?: () => void;
  /** A value typed for a measurement, and Enter pressed: set it (utils/edit3d). */
  onSetMeasure?: (measure: number, value: number) => void;
  /** The typing let go of - Escape, or the field left. */
  onEditDone?: () => void;
  /** Shown `k` times as large as it is (docs/WORKSPACE.md, *Magnified display*) - a drag's run of them in one `gesture`: from its mark, while it is shown magnified. */
  onMagnify?: (k: number, gesture?: string) => void;
};

/**
 * One molecule in 3D: its atoms and bonds, in the 3D style's primary look or
 * its secondary, in the frame it shows; its outline lit as it is hovered,
 * moved or selected; its chosen atoms ringed; its measurements; and its frames beside it. What
 * changes goes over to what it is to be rather than jumping: another frame,
 * another look, its place on an undo, its coming and going.
 */
/** The imaginary frequencies each of a molecule's `n` frames was judged to have: a conformer set's, frame by frame; a single geometry's, its calculation's, of its last. */

function Molecule3DView(props: Molecule3DViewProps) {
  const { m: given, style, look, frame, turn, lit, selected, chosen, chosenBonds, holding, following, leaving } = props;
  const solidGiven = solidOf(given, style);
  // what is drawn of it over a change of its atoms or bonds: its own, and after them those on their way out, till they have gone (`over`) -
  // else the molecule as it is (utils/heldStill)
  const drawnLast = useRef<{ parts: Parts; m: Molecule3D; solid: Solid; lineBond: number[]; over: number } | null>(null);
  const [over, setOver] = useState(0);
  // (bonds found frame by frame come and go as the frames do; and on its way to being another, or going, it is at once what it is)
  const easesParts = !leaving && !frameBondsOf(given) && !props.onTheirWay?.(given.id);
  const { parts, was: drawnBefore } = useMemo(
    () => ({ was: drawnLast.current, parts: partsOver(drawnLast.current?.parts ?? null, { atoms: given.atoms, bonds: given.bonds }, easesParts && drawnLast.current?.over === over) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- told anew as its atoms or bonds are others, or what was going has gone, alone
    [given.atoms, given.bonds, over],
  );
  const m = useMemo(() => (besides(parts) ? { ...given, atoms: parts.atoms, bonds: parts.bonds } : given), [given, parts]);
  const solid = useMemo(() => (drawnBefore ? solidWith(solidGiven, drawnBefore.solid, parts, drawnBefore.m.atoms, given.atoms) : solidGiven), [solidGiven, parts, drawnBefore, given.atoms]);
  const n = m.atoms.length;
  // the bonds drawn: its bonds - or, where they go frame by frame, every
  // bond any frame has, each drawn as far as the frame shown has it, growing
  // and shrinking as frames go (utils/molecule3d `frameBondsOf`)
  const fb = useMemo(() => frameBondsOf(m), [m]);
  // (and a stick from a metal to each ring's or double bond's centre it is bound to, after them: withCentres)
  // (and a forming bond's dashed stick, one let go kept while it goes: drawnBonds)
  // (how far each is there, on its way in or out: one there as the molecule comes, there from the first - and as its atoms are numbered anew, one of them deleted)
  const formingLevels = useRef({ n: -1, by: new Map<string, number>() });
  if (formingLevels.current.n !== n) formingLevels.current = { n, by: new Map((m.forming ?? []).map(([a, b]) => [formingKey(a, b), 1])) };
  const formingThere = usePresence(m.forming ?? NONE_FORMING, ([a, b]) => formingKey(a, b), FORMING_GOES_MS);
  const formingNow = formingThere.map(({ item }) => item).filter(([a, b]) => isForming(m, a, b) || formingLevels.current.by.has(formingKey(a, b)));
  const formingAt = formingNow.map(([a, b]) => formingKey(a, b)).join();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the marks by what they say: a list anew each render
  const forming = useMemo(() => formingNow, [formingAt]);
  const drawnOn = (of: Molecule3D["forming"]) => (fb || m.centres?.length || of?.length ? { ...m, forming: of, bonds: drawnBonds({ ...m, forming: of }, fb ? fb.bonds : m.bonds) } : m);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `drawnOn` is of these alone
  const drawn = useMemo(() => drawnOn(forming), [m, fb, forming]);
  // (as it is once that has gone: what its other frames are drawn as)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `drawnOn` is of these alone
  const settled = useMemo(() => (forming.length === (m.forming?.length ?? 0) ? drawn : drawnOn(m.forming)), [m, fb, forming, drawn]);
  // each line drawn: its bond, and whose colours its two ends take
  const lineEnds = useMemo(() => drawnLines(drawn.bonds), [drawn.bonds]);
  const lineCount = lineEnds.length;
  // (the way to the eye its dashes were last laid for: their gaps stay open however it is turned - utils/molecule3d `formingGaps`)
  const laidToward = useRef(new THREE.Vector3());
  // what comes and goes of its atoms and its bonds, by index, and the sticks of its bonds of another order; its atoms' sizes on their way to
  // what they are, where the change gave them others; how far its middle's depth lies off where its fade is told by; and what its shade is
  // carried over by (./shading3d)
  const comingAtoms = useRef(new Map<number, Coming>());
  const comingBonds = useRef(new Map<number, Coming>());
  const sticks = useRef(new Map<number, Sticks>());
  const sized = useRef<{ now: Record<Look3D, Float32Array>; for: unknown; styled?: boolean } | null>(null);
  // (each look's sticks and finish as drawn now, on their way to the style's: utils/styleWay; how often its balls were drawn at a size on the way to a style's)
  const looksNow = useRef<Record<Look3D, LookDrawn> | null>(null);
  looksNow.current ??= { primary: lookDrawn(style.primary), secondary: lookDrawn(style.secondary) };
  const styledSteps = useRef(0);
  const depthOff = useRef(0);
  const shadeFrom = useRef<ShadeFrom | null>(null);
  const formingLevel = (mark: string) => formingLevels.current.by.get(mark) ?? 0;
  const placed = useRef<THREE.Group>(null!);
  /** What it is drawn through while it rises: seen in perspective (utils/rise `dollyMatrix`). */
  const dolly = useRef<THREE.Group>(null!);
  const turned = useRef<THREE.Group>(null!);
  const atoms = useRef<THREE.InstancedMesh>(null!);
  const bonds = useRef<THREE.InstancedMesh>(null);
  const atomHull = useRef<THREE.InstancedMesh>(null!);
  // the style's line round every ball and stick (utils/outlineMaterial), and how wide it is drawn now and how far the
  // back fades - each gone over to as the style or the look changes
  const atomLines = useRef<THREE.InstancedMesh>(null);
  const bondLines3d = useRef<THREE.InstancedMesh>(null);
  const outlines = useMemo(() => ({ atoms: { ...outlineMaterial(), ink: 1 }, bonds: { ...outlineMaterial(), ink: 1 }, bent: { ...outlineMaterial(true), ink: 1 } }), []);
  useEffect(() => () => {
    outlines.atoms.material.dispose();
    outlines.bonds.material.dispose();
    outlines.bent.material.dispose();
  }, [outlines]);
  const lineLook = useRef<{ width: number; fade: number; byAtom: number; circles: [number, number, number]; circleWidth: number } | null>(null);
  // the atoms' colours as drawn now (linear RGB, three to an atom), and whether they are still going over to the style's
  const atomCols = useRef<Float32Array | null>(null);
  const recolour = useRef(true);
  // (the lines the sticks' colours were last put on)
  const endsOf = useRef<unknown>(null);
  // (the kind of number its balls show, or last showed: kept as they fade out)
  const numbersKind = useRef<AtomNumberKind>("order");
  // (how wide each atom's number is, in its glyphs' cells; and, worked out each frame they are shown, where each goes)
  const numberDigits = useRef<Float32Array>(new Float32Array(0));
  const numbersWanted = useRef<Uint8Array>(new Uint8Array(0));
  // (and where an atom has no ball to carry its number - Sticks - drawn where the sticks meet: utils/jointNumbers)
  const numbersNow = useRef<Float32Array>(new Float32Array(0));
  const jointMesh = useMemo(() => jointNumbersMesh(n), [n]);
  useEffect(() => () => {
    jointMesh.geometry.dispose();
    (jointMesh.material as THREE.Material).dispose();
  }, [jointMesh]);
  const jointScratch = useRef<{ shown: Float32Array; at: THREE.Matrix4 } | null>(null);
  const numbersPlaced = useRef(false);
  // (its atoms being others, each number goes to where a drawing made afresh has it, not kept to where it was: until all have come, and the numbers are there)
  const numbersAfresh = useRef(false);
  const numbersAt = useRef("");
  const numberScratch = useRef<{ centres: Float32Array; radii: Float32Array; heights: Float32Array; digits: Float32Array; places: Float32Array; was: Float32Array; now: Float32Array } | null>(null);
  const bondHull = useRef<THREE.InstancedMesh>(null);
  // the light round it, and round what of it is chosen or marked: behind it where it is drawn paler (utils/paleMaterial `withStoodBack`)
  const stoodBack = useMemo(() => ({ value: 0 }), []);
  const halos = useMemo(
    () => ({ atoms: haloMaterial(stoodBack), bonds: haloMaterial(stoodBack), linked: haloMaterial(stoodBack, blue(LINKED_BLUE)), chosen: haloMaterial(stoodBack, blue(CHOSEN_BLUE)) }),
    [stoodBack],
  );
  useEffect(() => () => Object.values(halos).forEach((mat) => mat.dispose()), [halos]);
  // how much of the molecule itself is drawn, where it is drawn paler: as much of it as of one drawn so - and none, once it is drawn as the
  // others of a molecule's frames are (Overlay3D), which nothing of it lies behind twice
  const own = useRef(props.pale ? ALIKE : 1);
  const paleSeen = useRef(false);
  /** How much of it is seen as its stack goes over to the next (utils/stacks), however pale. */
  const swapSeen = useRef(1);
  // the lines that curve in to a lone atom (utils/stickBend), drawn apart - their sticks, the line round them, their highlight: none, where none curves
  const bentSticks = useRef<THREE.InstancedMesh>(null);
  const bentLines3d = useRef<THREE.InstancedMesh>(null);
  const bentHull = useRef<THREE.InstancedMesh>(null);
  // how far each look's multiple bonds have gone over to one stick (0, as lines; 1, one stick)
  const oneLevel = useRef({ primary: style.primary.multipleBonds === "one" ? 1 : 0, secondary: style.secondary.multipleBonds === "one" ? 1 : 0 });
  const chosenHull = useRef<THREE.InstancedMesh>(null!);
  const linkedHull = useRef<THREE.Mesh>(null!);
  const markedHull = useRef<THREE.InstancedMesh>(null!);
  // the atoms marked, each how far its outline has come
  const marks = useRef(new Map<number, { v: number; to: number }>());
  // the atom lit for its drawing's, and how far its outline has come
  const linked = useRef<{ atom: number | null; v: number }>({ atom: null, v: 0 });
  const chosenSleeves = useRef<THREE.InstancedMesh>(null);
  const pieces = useRef<THREE.InstancedMesh>(null!);
  const fans = useRef<THREE.Mesh>(null!);
  const pill = useRef<THREE.Group>(null!);
  // (its chip's anchor there once it is mounted: drawn again then, so that the chip is placed - pageGl/PagePlaced)
  const [pillThere, setPillThere] = useState(false);
  useEffect(() => {
    if (!pillThere && pill.current) setPillThere(true);
  });
  // (its frames chip opened by a click: useFramesChip says so - and kept over the rest until it is back where it hangs shut)
  const framesOpened = useRef(false);
  const [chipRaised, setChipRaised] = useState(false);
  const chipRaisedNow = useRef(false);
  const pillAt = useRef<number | null>(null);
  const pillAside = useRef<number | null>(null);
  // where the mark of hydrogens left out stands: over its highest atom, followed gently
  const markAnchor = useRef<THREE.Group>(null);
  const markAt = useRef<{ x: number; y: number } | null>(null);
  // where the mark of how large it is shown stands: at its top right, while it is shown magnified - and whether that mark is in use
  const magAnchor = useRef<THREE.Group>(null);
  const [magMarkActive, setMagMarkActive] = useState(false);
  const [hoverAtom, setHoverAtom] = useState<number | null>(null);
  const [hoverBond, setHoverBond] = useState<number | null>(null);
  // its chains, of which each look draws all, some or none as ribbons
  // (utils/ribbon): the runs, the residue under the pointer, the band's
  // triangles - shared with its outline, which pushes them out along their
  // normals - and the sizes they were last made at
  const runs = useMemo(() => (given.biopolymer ? chainRuns(given.biopolymer, given.atoms) : []), [given.biopolymer, given.atoms]);
  // what is drawn of its atoms and its ribbons, on its way as one is shown or hidden (utils/layersShown)
  const layersTo = useMemo(() => layersAtRest(solid, runs, m.biopolymer?.residues.length ?? 0), [solid, runs, m.biopolymer]);
  const layers = useRef(layersTo);
  const residueOf = m.biopolymer?.residueOf;
  const traceOf = useMemo(() => new Map(runs.flatMap((r) => r.residues.map((res, i) => [res, r.trace[i]] as const))), [runs]);
  const [hoverResidue, setHoverResidue] = useState<number | null>(null);
  const ribbon = useRef<THREE.Mesh>(null);
  const ribbonHull = useRef<THREE.Mesh>(null);
  const ribbonMat = useRef<THREE.MeshStandardMaterial>(null);
  const ribbonGeo = useMemo(() => new THREE.BufferGeometry(), []);
  useEffect(() => () => ribbonGeo.dispose(), [ribbonGeo]);
  const hullMat = useMemo(() => grownMaterial(stoodBack), [stoodBack]);
  useEffect(() => () => hullMat.dispose(), [hullMat]);
  // (its ribbon going - in a look without it, or hidden - the residue pointed at is let go)
  const banded = useMemo(() => new Set(solid.bands[look].runs.flatMap((r) => r.residues)), [solid, look]);
  useEffect(() => setHoverResidue((r) => (r != null && !banded.has(r) ? null : r)), [banded]);
  const ribbonMade = useRef<Float32Array | null>(null);
  // (its colours as drawn now, corner by corner, and as they are to be: gone over to where others are given it, as its atoms' are)
  const bandInk = useRef<{ now: Float32Array; to: Float32Array; going: boolean } | null>(null);
  // the chosen atoms its ribbon stands for: the ribbon's stretch at each one's residue, ringed as a chosen atom's ball is
  const chosenBand = useRef<THREE.Mesh>(null);
  const chosenBandGeo = useMemo(() => new THREE.BufferGeometry(), []);
  useEffect(() => () => chosenBandGeo.dispose(), [chosenBandGeo]);
  const noPaper = useNoPaper();
  const chosenBandMat = useMemo(() => {
    const mat = grownMaterial(stoodBack, true);
    mat.color.set(blue(CHOSEN_BLUE));
    return mat;
  }, [stoodBack]);
  useEffect(() => () => chosenBandMat.dispose(), [chosenBandMat]);
  const ribbonNow = useRef<RibbonMesh | null>(null);
  const { invalidate, camera, size, gl } = useThree();
  const pointed = useRef<THREE.Group>(null!);
  // (as it is turned now: a drag of its own card's, or the page's as it is drawn)
  const turnNow = () => (props.turning ? (props.turning.current.toArray() as Turn3D) : props.turnOf ? props.turnOf(m.id) : turn);
  const quaternion = useMemo(() => (turn ? new THREE.Quaternion(...turn) : new THREE.Quaternion()), [turn]);
  // (the turn read as the frame is drawn, `turnOf`'s: made again only when it has changed)
  const turnRead = useRef<{ of: Turn3D | undefined; q: THREE.Quaternion } | null>(null);
  // how it is turned as drawn: following a drag at once, going over to a turn set afresh
  const shownTurn = useRef<THREE.Quaternion | null>(null);
  // how large it is shown (docs/WORKSPACE.md, *Magnified display*): going over to a magnification set, not jumping
  const magShown = useRef(magnifiedOf(m));

  // what is drawn now, on its way to what it is to be
  const target = solid.frames[frameOf(solid, frame)];
  const places = useRef<Float32Array>(Float32Array.from(target));
  // the vibration it moves in: the displacements moving it, how far into
  // its swing (eased in and out), where in its period, and what it added to
  // the atoms' places this frame - taken off again before the next
  const vib = useRef<{ shown: number[] | null; level: number; phase: number; offset: Float32Array | null }>({
    shown: null,
    level: 0,
    phase: 0,
    offset: null,
  });
  // whether it was on its way to being another as last drawn (`onTheirWay`): what it goes over to is then there with it, not eased after it
  const onWay = useRef(false);
  // how far over to the secondary look it is drawn: 0 the primary, 1 the secondary
  const fill = useRef(look === "secondary" ? 1 : 0);
  // the segments round its balls: as many as their size on the screen wants,
  // never more than the style has them (utils/largeDrawing
  // `ballSegmentsFor`): more at once as they grow, fewer once the zoom has
  // settled
  const [segments, setSegments] = useState(style.ballSegments);
  // (its balls' sphere, made again at another number of segments with what
  // each ball carries - its number, whether it is lined - moved over, the
  // old one disposed with none of it: utils/largeDrawing `carriedSphere`)
  const ballGeo = useRef<THREE.SphereGeometry | null>(null);
  const ballGeometry = useMemo(() => (ballGeo.current = carriedSphere(segments, ballGeo.current)), [segments]);
  useEffect(() => () => ballGeometry.dispose(), [ballGeometry]);
  // the segments round its sticks, by their size on the screen as its balls' are (utils/largeDrawing `stickSegmentsFor`)
  const [stickSegments, setStickSegments] = useState(Math.min(style.bondSegments, 8));
  const biggest = useMemo(() => ({ primary: largestOf(solid.radii.primary), secondary: largestOf(solid.radii.secondary) }), [solid]);
  // (its widest stick's radius, in the scene's units: in either look)
  const widestStick = Math.max(bondRadiusOf(style.primary), bondRadiusOf(style.secondary), looksNow.current.primary.stick, looksNow.current.secondary.stick) * WORLD_PER_ANGSTROM;
  const ballSizing = useRef({ zoom: 0, since: 0, timer: 0 });
  useEffect(() => () => void (ballSizing.current.timer && window.clearTimeout(ballSizing.current.timer)), []);
  const atomsMat = useRef<THREE.MeshStandardMaterial>(null!);
  const bondsMat = useRef<THREE.MeshStandardMaterial>(null);
  // (the atoms either look leaves out, and whether it leaves out any)
  const hidden = solid.hidden;
  // (how much of an atom is drawn itself, not the ribbon that stands for it)
  const drawnOf = (i: number) => seenShare(layers.current.left, [i], fill.current);
  // (how much of atoms is drawn, as the molecule goes over from one look to
  // the other: of one a look leaves out, its ring and any measurement of it
  // go with it)
  const seenOf = (...atoms: number[]) => seenShare(layers.current.unseen, atoms, fill.current);
  // what it says of itself, as it is drawn now - its mark's words (NotesMark3D): what is wrong, and what only says how it is,
  // in grey where nothing is wrong (utils/molecule3d `moleculeSays`)
  const says = useMemo(() => moleculeSays(given, solidGiven, look, { drawingChanged: props.drawingChanged, inSet: props.inSet, offered: props.offered }), [given, solidGiven, look, props.drawingChanged, props.inSet, props.offered]);
  // (its mark kept while it eases out - as long as its sign takes to fade: NotesMark3D)
  const markShown = usePresence(says.warnings.length || says.info.length ? ["notes"] : [], (k) => k, FADE_MS).length > 0;
  // (a bond to an atom a look leaves out is let go with it: whether either look leaves any out)
  const leaves = useMemo(() => hidden.primary.includes(1) || hidden.secondary.includes(1), [hidden]);
  const swell = useRef(new Map<number, { v: number; vel: number; to: number }>());
  const rings = useRef(new Map<number, { v: number; vel: number; to: number }>());
  const sleeves = useRef(new Map<number, { v: number; vel: number; to: number }>());
  // how far the selection's outline has spread, atom by atom, after a long press
  const held = useRef(new Float32Array(n));
  if (held.current.length !== n) held.current = new Float32Array(n);
  const wasHolding = useRef(false);
  // each atom's distance from the atom pressed on, in bonds, and the furthest
  const spread = useMemo(() => {
    if (!holding) return null;
    const near: number[][] = m.atoms.map(() => []);
    for (const b of m.bonds) {
      near[b.a1].push(b.a2);
      near[b.a2].push(b.a1);
    }
    const level = new Int32Array(n).fill(-1);
    level[holding.from] = 0;
    let edge = [holding.from];
    let deepest = 0;
    while (edge.length) {
      const next: number[] = [];
      for (const a of edge) {
        for (const o of near[a]) {
          if (level[o] >= 0) continue;
          level[o] = level[a] + 1;
          deepest = level[o];
          next.push(o);
        }
      }
      edge = next;
    }
    // (atoms not bonded to it - a salt's other ion - last)
    for (let i = 0; i < n; i++) if (level[i] < 0) level[i] = deepest + 1;
    // (by a loop: spread over a protein's atoms, Math.max overruns the stack)
    return { level, deepest: level.reduce((most, l) => Math.max(most, l), 0) };
  }, [holding, m.atoms, m.bonds, n]);
  // each bond's lines, by bond
  const lineBond = useMemo(() => lineEnds.map((l) => l.bond), [lineEnds]);
  const bent = useMemo(() => bentLinesOf(drawn, solid), [drawn, solid]);
  const isBent = useMemo(() => (bent ? Uint8Array.from({ length: lineCount }, (_, k) => (bent.includes(k) ? 1 : 0)) : null), [bent, lineCount]);
  // (made again at another number of segments with what each stick carries - its bend, its colours - moved over: `carriedInstanced`;
  //  not where the lines that bend are others. Once for each geometry it carries from: a render that runs a memo twice, as React's
  //  development builds do, keeps its first result, and a second carry would take the attributes from it)
  const bentMade = useRef<{ bent: unknown; segments: number; stick: THREE.BufferGeometry | null; hull: THREE.BufferGeometry | null }>({ bent: null, segments: 0, stick: null, hull: null });
  const bentGeometries = useMemo(() => {
    const made = bentMade.current;
    if (!bent) {
      made.stick = made.hull = null;
      made.bent = null;
      return { stick: null, hull: null };
    }
    // (asked again of the same, no new carrying: what the first asking made)
    if (made.bent === bent && made.segments === stickSegments && made.stick && made.hull) return { stick: made.stick, hull: made.hull };
    const was = made.bent === bent ? { stick: made.stick, hull: made.hull } : { stick: null, hull: null };
    const stick = carriedInstanced(bentStickGeometry(stickSegments), was.stick);
    const hull = carriedInstanced(bentStickGeometry(stickSegments), was.hull);
    Object.assign(made, { bent, segments: stickSegments, stick, hull });
    return { stick, hull };
  }, [bent, stickSegments]);
  const bentGeometry = bentGeometries.stick;
  const bentHullGeometry = bentGeometries.hull;
  const bentHullMat = useMemo(() => {
    return menoShader(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }), "bent-hull", (shader) => {
      withStickBend(shader);
      withStoodBack(shader, stoodBack);
    });
  }, [stoodBack]);
  useEffect(() => () => bentGeometry?.dispose(), [bentGeometry]);
  useEffect(() => () => bentHullGeometry?.dispose(), [bentHullGeometry]);
  useEffect(() => () => bentHullMat.dispose(), [bentHullMat]);
  // (their own material, the straight ones' twin: so that straight sticks never pay for the bending)
  const bentMat = useMemo(() => new THREE.MeshStandardMaterial({ transparent: true, opacity: 1 }), []);
  useEffect(() => () => bentMat.dispose(), [bentMat]);
  useLayoutEffect(() => {
    if (bondsMat.current) teachBent(bentMat, bondsMat.current);
  });
  // how far each drawn bond is there, on its way to what the frame shown has
  const there = useRef<Float32Array>(Float32Array.from(fb ? fb.present[frameOf(solid, frame)] : []));
  if (fb && there.current.length !== fb.bonds.length) there.current = Float32Array.from(fb.present[frameOf(solid, frame)]);
  // (rising out of a drawing, it is its full size from the first: its atoms grow instead;
  // and coming or going in its stack, it is its full size too: STACK_SWAP_MS)
  const grown = useRef({ v: leaving || props.rising || props.swap || props.split ? 1 : 0, vel: 0, to: leaving && !props.split?.back ? 0 : 1 });
  // how far its atoms have grown, rising out of a drawing
  const risen = useRef(props.rising ? 0 : 1);
  const level = useRef(restingAt(0));
  const selLevel = useRef(restingAt(0));
  const shown = useRef<THREE.Vector3 | null>(null);
  // measurements on their way in or out: how far in, and the last drawn of one gone
  const measureLevels = useRef(new Map<number, { v: number; m: Measure3D }>());
  // each measurement's value: its point, in the molecule's own frame, what it says and how opaque it is, as its marks
  // were last drawn (drawMeasures) - drawn by WebGL with every other one on the canvas (ValueChips3D), told where
  // it is put each frame (`board`), from this view's own `slot`
  const values = useRef(new Map<number, { o: THREE.Vector3; text: string; seen: number }>());
  const board = useMemo(() => valuesBoardOf(gl.domElement), [gl]);
  const slot = useMemo(() => ({ key: `v${++slots}` }), []);
  useEffect(() => () => board.drop(slot), [board, slot]);
  // (a value being typed: its field, over the canvas, at its point)
  const field = useRef<{ anchor: THREE.Group | null; el: HTMLDivElement | null }>({ anchor: null, el: null });
  // (where each measurement's value stands about its point as last drawn, which it glides on from: valueSpots)
  const valuesAbout = useRef(new Map<number, SpotAbout>());
  const [measureTexts, setMeasureTexts] = useState<Record<number, string>>({});
  const [shownMeasures, setShownMeasures] = useState<Measure3D[]>(m.measures ?? []);
  const dirty = useRef(true);
  // the frame its atoms stand in now - null, on their way from one to another - and what its others drawn with it are drawn like (Overlay3D)
  const resting = useRef<number | null>(null);
  const alike = () => {
    const cols = atomCols.current;
    if (!atomsMat.current || !cols) return null;
    const lined = atoms.current.geometry.getAttribute("ballLined") as THREE.BufferAttribute | undefined;
    return {
      atoms: atomsMat.current,
      bonds: bondsMat.current,
      atomsTaught: taughtOf(atomsMat.current, "atoms"),
      bondsTaught: bondsMat.current ? taughtOf(bondsMat.current, "bonds") : null,
      outlines,
      outlined: (lineLook.current?.width ?? 0) > 1e-5,
      colours: cols,
      lined: lined?.array ?? null,
      segments: { balls: segments, sticks: stickSegments },
      seenBy: swapSeen.current,
    };
  };
  // told apart by paleness: drawn paler by what draws a molecule's other frames so - all of them, where they are shown; else the frame it
  // shows, alone - but where it moves by itself, in a vibration, comes or goes
  const paleAlone = !!props.pale && !leaving && !props.rising && !props.split && !props.motion;
  const everPale = useRef(false);
  everPale.current ||= paleAlone;
  const only = useRef<number | null>(null);
  // (going, as it was)
  if (props.overlay && !props.rising) only.current = null;
  else if (paleAlone) only.current = frameOf(solid, frame);
  // a conformer set's shares, as its chip shows them
  const shares = useMemo(
    () => {
      const shares = sharesOf({ frames: m.frames, shares: m.shares, conformerSet: m.conformerSet, partOf: m.partOf, partsAlone: m.partsAlone, mayHoldCopies: m.mayHoldCopies, energies: m.energies, degeneracies: m.degeneracies, countsFrom: m.countsFrom, symmetryNumbers: m.symmetryNumbers, failed: m.failed, imaginary: m.imaginary, numbers: m.numbers, marksUnread: m.marksUnread });
      return shares?.length === solid.frames.length ? shares : undefined;
    },
    [m.frames, m.shares, m.conformerSet, m.partOf, m.partsAlone, m.mayHoldCopies, m.energies, m.degeneracies, m.countsFrom, m.symmetryNumbers, m.failed, m.imaginary, m.numbers, m.marksUnread, solid.frames.length],
  );
  // where the frame shown is centred, in ångströms: what a surface on it is placed about
  const shownFrame = frameOf(solid, frame);
  const centre = useMemo(() => frameCentre({ atoms: given.atoms, frames: given.frames }, shownFrame), [given.atoms, given.frames, shownFrame]);
  const surfaceDragged = props.surfaceDragged;
  const surfaceHeld = useCallback((iso: number) => surfaceDragged?.current?.id === m.id && surfaceDragged.current.iso === iso, [surfaceDragged, m.id]);
  // its stereocentres' and double bonds' labels: all, or those its drawing left open
  // (each by its atoms' own numbers, which stay theirs as other atoms come and go)
  const stereoMarks = useMemo(
    () => stereoMarks3d({ stereo: given.stereo, bonds: given.bonds }, props.stereoShown).map((mark) => {
      const idsOf = (atoms: readonly number[]) => atoms.map((i) => parts.ids[i]);
      return { ...mark, key: idsOf(mark.atoms).join("-"), ids: { atoms: idsOf(mark.atoms), around: idsOf(mark.around) } };
    }),
    [given.stereo, given.bonds, props.stereoShown, parts],
  );
  // (and each hidden kept a while as it fades out - longer than its fade,
  // which counts the frames drawn rather than the time)
  const stereoPresent = usePresence(stereoMarks, (mark) => mark.key, 2 * STEREO_FADE.out * 1000);
  const stereoNow = useRef(stereoPresent);
  stereoNow.current = stereoPresent;
  // (how far each is in view, and its fade: fadeStep)
  const stereoFades = useRef(new Map<string, LabelFade>());
  // (frames waited for the labels shown together to be there)
  const stereoWaited = useRef(0);
  const stereoAnchors = useRef(new Map<string, { anchor: THREE.Group | null; ink: StereoInk | null }>());
  // (where each stereo label stands about its atom as last drawn, which it glides on from: spotFollowed)
  const stereoSpots = useRef(new Map<string, SpotAbout>());
  useEffect(() => {
    dirty.current = true;
    invalidate();
  }, [stereoMarks, invalidate]);

  // each atom's colour in either look, by its element as the look colours it (linear RGB)
  const atomGoals = useMemo(() => {
    const of = (look: Style3D["primary"]) => {
      const out = new Float32Array(3 * n);
      const col = new THREE.Color();
      for (let i = 0; i < n; i++) col.set(atomColour(m.atoms[i].el, look)).toArray(out, 3 * i);
      return out;
    };
    return { primary: of(style.primary), secondary: of(style.secondary) };
  }, [m.atoms, n, style.primary, style.secondary]);

  // its atoms or its bonds changed: what is drawn of it told by them as they are now, and about its middle as it is now, so that what stays
  // of it is where it was to the pixel (utils/heldStill) - before anything below is made for as many atoms as it has
  useLayoutEffect(() => {
    const was = drawnLast.current;
    if (!was || was.parts === parts || !parts.from) return;
    const { atoms: from, bonds: bondFrom } = parts.from;
    const p = places.current;
    const swung = vib.current.offset;
    if (swung?.length === p.length) for (let i = 0; i < p.length; i++) p[i] -= swung[i];
    vib.current.offset = null;
    const f = frameOf(solid, frame);
    const by = middleMoved({ atoms: was.m.atoms, places: was.solid.frames[Math.min(f, was.solid.frames.length - 1)] }, { atoms: m.atoms, places: solid.frames[f] }, from);
    const add = by.toArray();
    places.current = carried(p, from, 3, (k) => solid.frames[f][k] - add[k % 3]).map((x, k) => x + add[k % 3]);
    if (shown.current && shownTurn.current) {
      const went = middleGoes(shown.current, shownTurn.current, magShown.current, by);
      depthOff.current -= went.z;
      // (its chip hangs under its middle: from where it hangs)
      if (pillAside.current != null) pillAside.current -= went.x;
    }
    comingAtoms.current = comings(comingAtoms.current, from, parts.own.atoms);
    comingBonds.current = comings(comingBonds.current, bondFrom, parts.own.bonds);
    const shares = sticks.current;
    sticks.current = new Map([...parts.orders].map(([k, order]) => [k, shares.get(bondFrom[k]) ?? sticksOf(order)]));
    const sizesWere = sized.current?.now ?? was.solid.sizes;
    const sizeOf = (l: Look3D) => carried(sizesWere[l], from, 1, (i) => solid.sizes[l][i]);
    sized.current = { now: { primary: sizeOf("primary"), secondary: sizeOf("secondary") }, for: solid.sizes };
    for (const map of [swell.current, rings.current, marks.current] as Map<number, unknown>[]) reindexed(map, from);
    reindexed(sleeves.current, bondFrom);
    if (linked.current.atom != null) linked.current.atom = from.indexOf(linked.current.atom);
    if (linked.current.atom === -1) linked.current = { atom: null, v: 0 };
    for (const l of measureLevels.current.values()) l.m = { ...l.m, atoms: l.m.atoms.map((i) => from.indexOf(i)) };
    for (const [id, l] of measureLevels.current) if (l.m.atoms.includes(-1)) measureLevels.current.delete(id);
    if (atomCols.current) {
      const goal = (k: number) => atomGoals.primary[k] + (atomGoals.secondary[k] - atomGoals.primary[k]) * fill.current;
      atomCols.current = carried(atomCols.current, from, 3, goal);
    }
    const sc = numberScratch.current;
    numbersAfresh.current = true;
    if (sc) numberScratch.current = { ...sc, radii: new Float32Array(n), heights: new Float32Array(n), digits: new Float32Array(n), centres: new Float32Array(3 * n), places: new Float32Array(3 * n), was: new Float32Array(3 * n), now: carried(sc.now, from, 4, (k) => (k % 4 === 2 ? 1 : 0)) };
    numbersNow.current = carried(numbersNow.current, from, 1, () => 0);
    const on = layers.current;
    const share = (now: Record<Look3D, Float32Array>, to: Record<Look3D, Float32Array>) => ({ primary: carried(now.primary, from, 1, (i) => to.primary[i]), secondary: carried(now.secondary, from, 1, (i) => to.secondary[i]) });
    layers.current = { ...on, left: share(on.left, layersTo.left), unseen: share(on.unseen, layersTo.unseen) };
    shadeFrom.current = { atoms: from, lines: linesFrom(was.lineBond, lineBond, bondFrom), of: solid };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each change of its atoms or bonds
  }, [parts]);
  // its style another, or changed: its balls, its sticks and their finish go over to it from what is drawn, as a look does - but with a
  // hand on a slider of it they follow the hand, and in a very large drawing they are there at once (docs/LOOK.md, "Motion")
  useLayoutEffect(() => {
    const was = drawnLast.current;
    if (!was || was.parts !== parts) return;
    const atOnce = buttonHeld() || largeOn(gl).atoms > LARGE_ATOMS;
    if (atOnce) {
      looksNow.current = { primary: lookDrawn(style.primary), secondary: lookDrawn(style.secondary) };
      lineLook.current = null;
    }
    if (was.solid === solid) return;
    const from = sized.current?.now ?? was.solid.sizes;
    const same = LOOKS.every((l) => from[l].length !== solid.sizes[l].length || from[l].every((r, i) => r === solid.sizes[l][i]));
    sized.current = atOnce || same ? null : { now: { primary: Float32Array.from(from.primary), secondary: Float32Array.from(from.secondary) }, for: solid.sizes, styled: true };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each change of its style
  }, [style.primary, style.secondary, solid]);
  useLayoutEffect(() => void (drawnLast.current = { parts, m, solid, lineBond, over }));

  // the molecule itself changed - its atoms, its frames, the style: drawn afresh - its colours gone over to (below),
  // or, new, as they are at once
  useLayoutEffect(() => {
    if (!atomCols.current || atomCols.current.length !== 3 * n) {
      const now = new Float32Array(3 * n);
      const f = fill.current;
      for (let k = 0; k < now.length; k++) now[k] = atomGoals.primary[k] + (atomGoals.secondary[k] - atomGoals.primary[k]) * f;
      atomCols.current = now;
      const col = new THREE.Color();
      for (let i = 0; i < n; i++) atoms.current.setColorAt(i, col.fromArray(now, 3 * i));
      if (atoms.current.instanceColor) atoms.current.instanceColor.needsUpdate = true;
    }
    recolour.current = true;
    // (which balls carry lines, in either look: drawn as far as the look carries them)
    const lined = new Float32Array(n);
    for (let i = 0; i < n; i++) lined[i] = linedBall(m.atoms[i].el, style.primary) || linedBall(m.atoms[i].el, style.secondary) ? 1 : 0;
    atoms.current.geometry.setAttribute("ballLined", new THREE.InstancedBufferAttribute(lined, 1));
    // (each atom's number, of the kind shown - or that last shown, as it fades out - and which are to be shown)
    if (props.atomNumbers) numbersKind.current = props.atomNumbers.kind;
    // (an atom on its way out: the number it had, going)
    const nums = carriedNumbers(atomGlyphsOf(given, numbersKind.current), numbersNow.current, n);
    numbersNow.current = nums;
    setBallNumbers(atoms.current.geometry, nums);
    numberDigits.current = Float32Array.from(nums, glyphsWidth);
    numbersWanted.current = carriedNumbers(numbersShownOn({ atoms: given.atoms, atomNumbers: props.atomNumbers ?? undefined }), null, n);
    numbersPlaced.current = false;
    if ((atoms.current.geometry.getAttribute("ballNumberPlace")?.count ?? -1) !== n) setBallNumberPlaces(atoms.current.geometry, restingPlaces(n));
    if (places.current.length !== target.length) places.current = Float32Array.from(target);
    dirty.current = true;
    invalidate();
  }, [m, given, n, target, style, atomGoals, invalidate, props.atomNumbers]);

  // (the lines drawn are others: their sticks, made anew where they are more or fewer - a forming bond's dashes gone - are placed before they are seen)
  useLayoutEffect(() => {
    dirty.current = true;
    invalidate();
  }, [lineEnds, invalidate]);

  // (atom-map numbers by the frame shown: a conformer may put alike atoms in each other's places - chem/structureMaps)
  useEffect(() => {
    if (!atoms.current || numbersKind.current !== "map" || !m.mapFrames) return;
    const nums = carriedNumbers(atomGlyphsOf(given, "map", frame), numbersNow.current, n);
    numbersNow.current = nums;
    setBallNumbers(atoms.current.geometry, nums);
    numberDigits.current = Float32Array.from(nums, glyphsWidth);
    numbersPlaced.current = false;
    dirty.current = true;
    invalidate();
  }, [m, given, n, frame, invalidate]);

  // measurements come and go, fading
  useEffect(() => {
    const now = m.measures ?? [];
    const ids = new Set(now.map((x) => x.id));
    for (const x of now) {
      const known = measureLevels.current.get(x.id);
      measureLevels.current.set(x.id, { v: known?.v ?? 0, m: x });
    }
    setShownMeasures([...now, ...[...measureLevels.current.values()].filter((l) => !ids.has(l.m.id)).map((l) => l.m)]);
    dirty.current = true;
    invalidate();
  }, [m.measures, invalidate]);

  // the atom under the pointer swells - or the one whose drawing's atom is -
  // and the one it leaves goes back
  const linkedAtom = props.linkedAtom ?? null;
  const { under } = props;
  const swollen = useRef(false);
  useEffect(() => {
    const lit = [hoverAtom, linkedAtom].filter((i): i is number => i != null);
    // (one under another's ball: shown while it is pointed at in its drawing, else none)
    const to = (i: number) => (lit.includes(i) ? ATOM_SWELL : under?.has(i) ? 0 : 1);
    // (put on the page so: there from the first, not seen to go)
    const first = !swollen.current;
    swollen.current = true;
    for (const [i, s] of swell.current) s.to = to(i);
    for (const i of [...lit, ...(under ?? [])]) if (!swell.current.has(i)) swell.current.set(i, { v: first ? to(i) : 1, vel: 0, to: to(i) });
    if (first && under) dirty.current = true;
    invalidate();
  }, [hoverAtom, linkedAtom, under, invalidate]);
  const onHoverAtom = props.onHoverAtom;
  useEffect(() => onHoverAtom?.(hoverAtom), [hoverAtom, onHoverAtom]);

  // chosen atoms are ringed, the ring opening out, and chosen bonds
  // sleeved likewise; let go, it closes
  useEffect(() => {
    const on = new Set(chosen);
    for (const [i, r] of rings.current) r.to = on.has(i) ? 1 : 0;
    for (const i of on) if (!rings.current.has(i)) rings.current.set(i, { v: 0, vel: 0, to: 1 });
    invalidate();
  }, [chosen, invalidate]);
  useEffect(() => {
    const on = new Set(chosenBonds);
    for (const [i, r] of sleeves.current) r.to = on.has(i) ? 1 : 0;
    for (const i of on) if (!sleeves.current.has(i)) sleeves.current.set(i, { v: 0, vel: 0, to: 1 });
    invalidate();
  }, [chosenBonds, invalidate]);
  useEffect(() => invalidate(), [holding, invalidate]);
  // the atoms a list's row is of, outlined as it is pointed at
  const marked = props.marked;
  useEffect(() => {
    const on = new Set(marked ?? []);
    for (const [i, r] of marks.current) r.to = on.has(i) ? 1 : 0;
    for (const i of on) if (!marks.current.has(i)) marks.current.set(i, { v: 0, to: 1 });
    invalidate();
  }, [marked, invalidate]);

  // what a calculation found of an atom, or a bond - or, of a PDB entry's, which residue's it is - said beside it once it
  // has been pointed at a moment - at once, where something is said already
  const atomResults = useMemo(() => resultsOn(m.calc?.results, "atoms"), [m.calc]);
  const pairResults = useMemo(() => resultsOn(m.calc?.results, "pairs"), [m.calc]);
  const cardOf = (on: { atom: number } | { bond: number } | { residue: number }): { title: string; numbers?: AtomNumberRow[]; groups: CardGroups; atoms: number[] } | null => {
    // (a ribbon's residue: its name, number and chain, by its backbone atom)
    if ("residue" in on) {
      const r = m.biopolymer?.residues[on.residue];
      const at = traceOf.get(on.residue);
      if (!r || at == null) return null;
      return { title: residueInChain(r), groups: [], atoms: [at] };
    }
    if ("atom" in on) {
      const i = on.atom;
      if (i >= n) return null;
      // (of a PDB entry, its residue, its chain and its name in it; of any other molecule, nothing)
      if (!atomResults.length) return m.biopolymer ? { title: atomSaid(m.biopolymer, i), groups: [], atoms: [i] } : null;
      const groups = cardGroupsOf(atomResults, (r) => ({ text: valueText(r.values[i], r), marked: isMarked(r.values[i], r) }));
      // (its element, then its numbers of each kind side by side, in the frame shown)
      return { ...atomCardHead(m, [i], frame), groups, atoms: [i] };
    }
    const b = m.bonds[on.bond];
    if (!b) return null;
    const known = pairResults.filter((r) => pairValue(r, b.a1, b.a2) !== undefined);
    if (!known.length) return m.biopolymer ? { title: bondSaid(m.biopolymer, b.a1, b.a2), groups: [], atoms: [b.a1, b.a2] } : null;
    const groups = cardGroupsOf(known, (r) => {
      const v = pairValue(r, b.a1, b.a2)!;
      return { text: valueText(v, r), marked: isMarked(v, r) };
    });
    return { ...atomCardHead(m, [b.a1, b.a2], frame), groups, atoms: [b.a1, b.a2] };
  };
  const pointedAt = hoverAtom != null ? { atom: hoverAtom } : hoverBond != null ? { bond: hoverBond } : hoverResidue != null ? { residue: hoverResidue } : null;
  const pointedKey = pointedAt ? ("atom" in pointedAt ? `a${pointedAt.atom}` : "bond" in pointedAt ? `b${pointedAt.bond}` : `r${pointedAt.residue}`) : null;
  // (the numbers its card says, in the frame shown: said afresh when they change - another conformer, a map made or taken off - and only then)
  const pointedBond = hoverAtom == null && hoverBond != null ? m.bonds[hoverBond] : undefined;
  const pointedAtoms = hoverAtom != null ? [hoverAtom] : pointedBond ? [pointedBond.a1, pointedBond.a2] : null;
  const pointedNumbers = pointedAtoms && (atomResults.length || pairResults.length) ? atomCardHead(m, pointedAtoms, frame).numbers.map((r) => `${r.label} ${r.text}`).join("; ") : "";
  const [card, setCard] = useState<{ key: string; title: string; numbers?: AtomNumberRow[]; groups: CardGroups; atoms: number[] } | null>(null);
  const [cardShown, setCardShown] = useState(false);
  const cardEl = useRef<HTMLDivElement>(null);
  const cardAnchor = useRef<THREE.Group>(null);
  useEffect(() => {
    const said = pointedAt ? cardOf(pointedAt) : null;
    if (!said) {
      setCardShown(false);
      return;
    }
    const show = () => {
      setCard({ key: pointedKey!, ...said });
      setCardShown(true);
      invalidate();
    };
    if (cardShown) {
      show();
      return;
    }
    const t = window.setTimeout(show, CARD_DELAY_MS);
    return () => window.clearTimeout(t);
    // (said afresh as what is pointed at changes, or what is known of it, or its numbers)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointedKey, atomResults, pairResults, pointedNumbers]);
  // (faded out, it is let go)
  useEffect(() => {
    invalidate();
    if (cardShown || !card) return;
    const t = window.setTimeout(() => setCard(null), 200);
    return () => window.clearTimeout(t);
  }, [cardShown, card, invalidate]);

  useEffect(() => invalidate(), [lit, selected, props.waiting, look, frame, turn, props.atomNumbers, invalidate]);

  // (before the labels' Html places them, so that they are placed where the
  // atoms are drawn this frame, not the one before: FRAME_ORDER)
  useFrame((_, dt) => {
    const step = frameStep(dt);
    let moving = false;
    // (on its way to being another, or just come to rest from it: all of it where that has it, at once)
    const way = props.onTheirWay?.(m.id) ?? null;
    const atOnce = way !== null || onWay.current;
    onWay.current = way !== null;
    const lookStep = atOnce ? Infinity : step;
    // (its balls' segments, by their size on the screen, never more than the style's - pixels a unit spans at the
    // molecule, for either camera: a perspective one's zoom, always 1, made every ball in Settings' previews a pixel)
    {
      const zoom = pxPerWorld(camera, size.height, -placed.current.getWorldPosition(fadeCentre).applyMatrix4(camera.matrixWorldInverse).z);
      const bs = ballSizing.current;
      // (on its first frame, as many as it wants at once: nothing has been drawn to change)
      const first = !bs.zoom;
      if (first || Math.abs(Math.log(zoom / bs.zoom)) >= BALLS_NEAR) {
        bs.zoom = zoom;
        bs.since = performance.now();
      }
      // (on their way from larger balls, as round as those)
      const largest = sized.current?.styled ? Math.max(biggest[look], largestOf(sized.current.now[look])) : biggest[look];
      const want = ballSegmentsFor(2 * largest * zoom * gl.getPixelRatio(), style.ballSegments);
      const settled = first ? Infinity : performance.now() - bs.since;
      const next = ballSegmentsNext(want, segments, settled);
      // (its sticks likewise, by how wide the widest is on the screen)
      const wantSticks = lineCount > 0 ? stickSegmentsFor(2 * widestStick * zoom * gl.getPixelRatio(), style.bondSegments, lineCount) : stickSegments;
      const nextSticks = ballSegmentsNext(wantSticks, stickSegments, settled);
      if (next && "now" in next) setSegments(next.now);
      if (nextSticks && "now" in nextSticks) setStickSegments(nextSticks.now);
      const waitMs = Math.min(...[next, nextSticks].map((x) => (x && "waitMs" in x ? x.waitMs : Infinity)));
      if (Number.isFinite(waitMs) && !bs.timer) {
        bs.timer = window.setTimeout(() => {
          bs.timer = 0;
          invalidate();
        }, waitMs + 5);
      }
    }
    // another frame: its atoms go there
    let reshaped = dirty.current;
    const p = places.current;
    // (what a vibration added last frame taken off first: what follows is
    // of the atoms at rest)
    const v = vib.current;
    if (v.offset && v.offset.length === p.length) for (let i = 0; i < p.length; i++) p[i] -= v.offset[i];
    const offset = v.offset;
    v.offset = null;
    let far = 0;
    if (atOnce) {
      if (way?.places.length === p.length) for (let i = 0; i < p.length; i++) p[i] = target[i] + (way.places[i] - target[i]) * way.off;
      else p.set(target);
      reshaped = true;
    }
    const rising = props.rising;
    const riseT = rising ? (performance.now() - rising.start) / 1000 : 0;
    // splitting off the molecule it is a copy of: from that one's places to its own - or, undone, back
    const split = props.split;
    const splitT = split ? Math.max(0, (performance.now() - split.start) / 1000 / split.seconds) : 1;
    const splitW = split ? easeInOutCubic(split.back ? 1 - splitT : splitT) : 1;
    if (split && split.places.length === p.length && splitT < 1) {
      for (let i = 0; i < p.length; i++) p[i] = split.places[i] + (target[i] - split.places[i]) * splitW;
      reshaped = moving = true;
    } else if (split?.back && split.places.length === p.length) {
      for (let i = 0; i < p.length; i++) p[i] = split.places[i];
      reshaped = true;
    } else if (rising?.flat && rising.flat.length === p.length && riseT < RISE_UP) {
      // rising out of the drawing: from its atoms on the page to their places in 3D
      const u = easeInOutCubic(riseT / RISE_UP);
      for (let i = 0; i < p.length; i++) p[i] = rising.flat[i] + (target[i] - rising.flat[i]) * u;
      reshaped = moving = true;
    } else if (!way) {
      for (let i = 0; i < p.length; i++) far = Math.max(far, Math.abs(p[i] - target[i]));
    }
    if (far > 1e-4) {
      const k = 1 - Math.exp(-step / FRAME_TAU);
      for (let i = 0; i < p.length; i++) p[i] += (target[i] - p[i]) * k;
      reshaped = moving = true;
    } else if (far > 0) {
      p.set(target);
      reshaped = true;
    }
    // an atom that has come goes out from the one it hangs on, one that is gone goes back into it - or grows and shrinks where it is; a bond
    // that has come or gone thickens or thins; and the sticks of one of another order part or close
    if (atOnce) {
      comingAtoms.current.clear();
      comingBonds.current.clear();
      sticks.current.clear();
    }
    const comes = comingAtoms.current;
    const goesOn = [comingStep(comes, dt), comingStep(comingBonds.current, dt)].includes(true);
    for (const [i, c] of comes) {
      const on = parts.into[i];
      if (on < 0) continue;
      const w = comeTo(c);
      for (let x = 0; x < 3; x++) p[3 * i + x] = p[3 * on + x] + (target[3 * i + x] - target[3 * on + x]) * w;
    }
    let parting = false;
    for (const [k, share] of sticks.current) {
      const to = linesOf(given.bonds[k].order) - 1;
      const next = share.map((v, o) => follow(v, o === to ? 1 : 0, lookStep, LOOK_TAU)) as Sticks;
      if (next.some((v, o) => v !== (o === to ? 1 : 0))) parting = true;
      sticks.current.set(k, next);
    }
    // (its atoms' sizes going to what the change made them, or the style chosen has them; the look's own, by how far over it is)
    const sizing = sized.current;
    if (sizing) {
      if (sizing.for !== solid.sizes || atOnce) sized.current = null;
      else {
        let there = true;
        for (const l of ["primary", "secondary"] as const) sizing.now[l].forEach((v, i) => {
          const next = follow(v, solid.sizes[l][i], step, LOOK_TAU);
          if (next !== solid.sizes[l][i]) there = false;
          sizing.now[l][i] = next;
        });
        if (sizing.styled) styledSteps.current += 1;
        if (there) sized.current = null;
      }
      reshaped = true;
    }
    // (and each look's sticks and finish, to the style's)
    let refinishing = false;
    for (const l of LOOKS) {
      const next = lookStepped(looksNow.current![l], lookDrawn(style[l]), (v, to) => follow(v, to, lookStep, LOOK_TAU));
      if (next === looksNow.current![l]) continue;
      looksNow.current![l] = next;
      refinishing = reshaped = moving = true;
    }
    if (goesOn || parting || sized.current) reshaped = moving = true;
    else if (besides(parts) && drawnLast.current?.parts === parts && ![...measureLevels.current.values()].some((l) => l.m.atoms.some((i) => i >= parts.own.atoms))) {
      // (all there, and nothing drawn hangs on what has gone: drawn from now on as it is)
      setOver((k) => k + 1);
    } else if (besides(parts)) moving = true;
    if (depthOff.current !== 0) {
      depthOff.current = atOnce ? 0 : follow(depthOff.current, 0, step, LOOK_TAU);
      moving = true;
    }
    resting.current = rising || (split && (splitT < 1 || split.back)) || far > 1e-4 ? null : frameOf(solid, frame);
    // a vibration chosen: the atoms move in it, its swing eased in and out;
    // another chosen, the one moving comes to rest before the next begins
    const wanted = props.motion?.length === p.length ? props.motion : null;
    if (v.shown !== wanted && (!v.shown || v.level < 0.02)) {
      v.shown = wanted;
      v.phase = 0;
    }
    if (v.shown) {
      v.level = follow(v.level, v.shown === wanted ? 1 : 0, step, VIBRATION_TAU);
      if (v.shown !== wanted && v.level < 0.02) {
        v.shown = wanted;
        v.level = 0;
        v.phase = 0;
      }
      v.phase += (step / VIBRATION_PERIOD) * 2 * Math.PI;
      if (v.shown && v.level > 0) {
        v.offset = vibrationOffsets(v.shown, v.level * Math.sin(v.phase), offset ?? undefined);
        for (let i = 0; i < p.length; i++) p[i] += v.offset[i];
      }
      reshaped = moving = true;
    } else if (offset) reshaped = true;
    // the other look: its atoms grow or shrink, its bonds thicken or give
    // way, and its finish goes over to the other's
    const f = way ? way.fill : follow(fill.current, look === "secondary" ? 1 : 0, lookStep, LOOK_TAU);
    const refinish = f !== fill.current || dirty.current || refinishing;
    if (f !== fill.current) {
      fill.current = f;
      reshaped = moving = true;
    }
    if (refinish) finish(fill.current);
    // (each look's multiple bonds going over to one stick, or back to lines, as its setting changes: not at a jump)
    for (const l of ["primary", "secondary"] as const) {
      const to = style[l].multipleBonds === "one" ? 1 : 0;
      const at = oneLevel.current[l];
      if (at === to) continue;
      const next = follow(at, to, step, LOOK_TAU);
      oneLevel.current[l] = Math.abs(next - to) < 0.002 ? to : next;
      reshaped = moving = true;
    }
    // (its atoms and its ribbons, each shown or hidden: growing in, or shrinking away)
    if (layers.current !== layersTo) {
      layers.current = layersTowards(layers.current, layersTo, 1 - Math.exp(-step / LOOK_TAU));
      reshaped = moving = true;
    }
    // (as large as it is shown, going over to it - every point of it so many times as far from its centre)
    {
      const to = way ? way.size : magnifiedOf(m);
      const at = magShown.current;
      if (at !== to) {
        const next = Math.exp(follow(Math.log(at), Math.log(to), lookStep, LOOK_TAU));
        magShown.current = Math.abs(Math.log(next / to)) < 1e-3 ? to : next;
        reshaped = moving = true;
      }
    }
    const mag = magShown.current;
    // (as high as it reaches - or where a turn of several put it)
    const height = way ? way.at.z : (m.at.z ?? (solid.reach.primary + (solid.reach.secondary - solid.reach.primary) * fill.current) * mag);
    // where it stands: put back by an undo, it goes there rather than jumps
    const goal = new THREE.Vector3(way ? way.at.x : m.at.x, way ? way.at.y : m.at.y, height);
    const rise = props.rising;
    if (rise) {
      // rising out of its drawing: off the page, its depth growing, and over to beside it
      const t = riseT;
      const up = easeInOutCubic(t / RISE_UP);
      const across = easeInOutCubic((t - RISE_ACROSS_FROM) / (RISE_END - RISE_ACROSS_FROM));
      shown.current = new THREE.Vector3(
        rise.from.x + (goal.x - rise.from.x) * across,
        rise.from.y + (goal.y - rise.from.y) * across,
        goal.z * up,
      );
      const grow = easeOutCubic(t / RISE_GROW);
      if (grow !== risen.current) reshaped = true;
      risen.current = grow;
      moving = true;
      if (t >= RISE_END) {
        risen.current = 1;
        p.set(target);
        reshaped = true;
        props.onRisen?.();
      }
    }
    // splitting off the one it is a copy of: from over it to its own place - or back over it, and gone
    else if (split && (splitT < 1 || split.back)) {
      const w = splitT < 1 ? splitW : 0;
      shown.current = new THREE.Vector3(split.at.x + (goal.x - split.at.x) * w, split.at.y + (goal.y - split.at.y) * w, goal.z);
      moving = true;
      if (split.back && splitT >= 1 && leaving) {
        // (back over the one it came from, the same as it: gone at once, unseen)
        placed.current.visible = false;
        leaving();
        invalidate();
        return;
      }
    }
    // (one of several superposed: with them, as one body)
    else if (!way && props.glide?.at(m.id)) (shown.current ??= new THREE.Vector3()).copy(props.glide.at(m.id)!.p);
    // (a drag - its own, or the drawing's it is selected with - or the arrow keys moving it: it follows at once)
    else if (!shown.current || atOnce || following || buttonHeld() || movedByKeys()) shown.current = goal.clone();
    else if (shown.current.distanceToSquared(goal) > 1e-8) {
      shown.current.lerp(goal, 1 - Math.exp(-step / PLACE_TAU));
      moving = true;
    } else shown.current.copy(goal);
    placed.current.position.copy(shown.current);
    // rising, it alone is seen in perspective for the moment of its rise (a
    // dolly zoom: the page as it was), and back
    const seen = rise && camera instanceof THREE.OrthographicCamera ? dollyMatrix(camera, dollyAt(performance.now(), [rise.start])) : null;
    if (seen) dolly.current.matrix.copy(seen);
    else dolly.current.matrix.identity();
    dolly.current.matrixWorldNeedsUpdate = true;
    let turnTo = props.turning?.current ?? quaternion;
    if (!props.turning && props.turnOf) {
      const now = props.turnOf(m.id);
      let read = turnRead.current;
      if (!read || read.of !== now) read = turnRead.current = { of: now, q: now ? new THREE.Quaternion(...now) : new THREE.Quaternion() };
      turnTo = read.q;
    }
    if (way) turnTo = way.turn;
    // (one of several superposed: as the one body has it - but while it goes to be another, or comes from being one)
    const asOne = way ? null : props.glide?.at(m.id);
    if (asOne) (shownTurn.current ??= new THREE.Quaternion()).copy(asOne.q);
    else if (!shownTurn.current || atOnce || shownTurn.current.angleTo(turnTo) < TURN_FOLLOWED) {
      shownTurn.current = turnTo.clone();
    } else {
      shownTurn.current.slerp(turnTo, 1 - Math.exp(-step / PLACE_TAU));
      moving = true;
    }
    if (!way) props.glide?.saw(m.id, shown.current, shownTurn.current);
    turned.current.quaternion.copy(shownTurn.current);
    turned.current.scale.setScalar(mag);
    // coming into view from its centre, or going into it
    if (grown.current.v !== grown.current.to || grown.current.vel !== 0) {
      spring(grown.current, step);
      moving = true;
      // (gone: shrunk to nothing, it is let go - hidden at once, and drawn
      // once more without it, or its last little picture would stay)
      if (leaving && grown.current.v <= 0.02) {
        placed.current.visible = false;
        leaving();
        invalidate();
        return;
      }
    }
    placed.current.scale.setScalar(Math.max(grown.current.v, 1e-3));
    // its stack going over to the next: towards the viewer and out of sight,
    // or up from behind into it
    const sw = props.swap;
    let seenBy = 1;
    if (sw) {
      const t = Math.min(1, (performance.now() - sw.start) / STACK_SWAP_MS);
      const u = easeInOutCubic(t);
      const near = sw.dir === "out" ? u : u - 1;
      placed.current.scale.multiplyScalar(sw.dir === "out" ? 1 + SWAP_NEAR * u : 1 - SWAP_FAR * (1 - u));
      placed.current.position.z += near * SWAP_DEPTH * solid.reach[look];
      seenBy = sw.dir === "out" ? 1 - u : u;
      if (t < 1) moving = true;
      else if (sw.dir === "out") {
        placed.current.visible = false;
        props.onSwapped?.();
        invalidate();
        return;
      }
    }
    // (a conversation's change waiting on it leaves it as strong as it is: what shows the change is the light under it - selLevel)
    // (told apart by paleness: as strong as one drawn so, and none of it once it is drawn by the layer - Overlay3D)
    {
      const to = props.pale ? (paleAlone && paleSeen.current ? 0 : ALIKE) : 1;
      if (own.current !== to) {
        own.current = follow(own.current, to, step, LOOK_TAU);
        moving = true;
      }
      if (own.current < 1) resting.current = null;
      stoodBack.value = own.current < 1 ? 1 : 0;
      swapSeen.current = seenBy;
    }
    const inkOfOwn = seenBy * own.current;
    if (atomsMat.current.opacity !== inkOfOwn) {
      atomsMat.current.opacity = inkOfOwn;
      if (bondsMat.current) bondsMat.current.opacity = inkOfOwn;
      bentMat.opacity = inkOfOwn;
      if (ribbonMat.current) ribbonMat.current.opacity = inkOfOwn;
    }
    atoms.current.visible = own.current > 0;
    // the style's atoms' colours, its lines and its depth fade - gone over to as the style or the look changes, never
    // in a jump (the maintainer's rule: no abrupt changes)
    {
      const P = style.primary;
      const S = style.secondary;
      const ff = fill.current;
      const cols = atomCols.current;
      const recoloured = !!cols && (recolour.current || refinish);
      if (cols && recoloured) {
        let going = false;
        for (let k = 0; k < cols.length; k++) {
          const to = atomGoals.primary[k] + (atomGoals.secondary[k] - atomGoals.primary[k]) * ff;
          if (cols[k] === to) continue;
          cols[k] = follow(cols[k], to, lookStep, LOOK_TAU);
          if (cols[k] !== to) going = true;
        }
        for (let i = 0; i < n; i++) atoms.current.setColorAt(i, colour.fromArray(cols, 3 * i));
        if (atoms.current.instanceColor) atoms.current.instanceColor.needsUpdate = true;
        recolour.current = going;
        if (going) moving = true;
      }
      const wantWidth = P.outline + (S.outline - P.outline) * ff;
      const wantFade = P.depthFade + (S.depthFade - P.depthFade) * ff;
      const byAtom = (l: Style3D["primary"]) => (l.bondColouring === "byAtom" ? 1 : 0);
      const wantByAtom = byAtom(P) + (byAtom(S) - byAtom(P)) * ff;
      const circlesOf = (l: Style3D["primary"]) => {
        const k = ballCircles(l);
        return [k >= 2 ? 1 : 0, k >= 2 ? 1 : 0, k >= 3 ? 1 : 0] as const;
      };
      const cp = circlesOf(P);
      const cs = circlesOf(S);
      const wantCircles = [0, 1, 2].map((a) => cp[a] + (cs[a] - cp[a]) * ff) as [number, number, number];
      const wantCircleWidth = P.ballLinesWidth + (S.ballLinesWidth - P.ballLinesWidth) * ff;
      const was = lineLook.current ?? { width: wantWidth, fade: wantFade, byAtom: wantByAtom, circles: wantCircles, circleWidth: wantCircleWidth };
      const ll = {
        width: follow(was.width, wantWidth, lookStep, LOOK_TAU),
        fade: follow(was.fade, wantFade, lookStep, LOOK_TAU),
        byAtom: follow(was.byAtom, wantByAtom, lookStep, LOOK_TAU),
        circles: was.circles.map((c, a) => follow(c, wantCircles[a], lookStep, LOOK_TAU)) as [number, number, number],
        circleWidth: follow(was.circleWidth, wantCircleWidth, lookStep, LOOK_TAU),
      };
      if (ll.width !== wantWidth || ll.fade !== wantFade || ll.byAtom !== wantByAtom || ll.circleWidth !== wantCircleWidth || ll.circles.some((c, a) => c !== wantCircles[a])) moving = true;
      lineLook.current = ll;
      // (the lines on the balls: their circles, width and colour - the screen's sRGB)
      const bl = ballLinesOf(atomsMat.current);
      bl.amount.value.set(...ll.circles);
      // (in the balls' own units - their radii their instances' scale - so that they grow and shrink with the molecule)
      bl.width.value = ll.circleWidth * WORLD_PER_ANGSTROM;
      // (thinner than a device pixel, a device pixel wide and as much fainter: pageGl/units `thinLine`)
      bl.least.value = 1;
      bl.colour.value.setRGB(...mixed(looksNow.current!.primary.lines, looksNow.current!.secondary.lines, ff)).convertLinearToSRGB();
      // (the sticks coloured by their atoms: each line's two ends' colours, as the atoms are coloured now)
      const bm = bonds.current;
      if (bm && bondsMat.current) {
        byAtomOf(bondsMat.current).value = ll.byAtom;
        const ends = bm.geometry.getAttribute("bondEndA") as THREE.InstancedBufferAttribute | undefined;
        if (ll.byAtom > 0 && cols && (recoloured || !ends || ends.count !== lineCount || endsOf.current !== lineEnds)) {
          endsOf.current = lineEnds;
          const a = new Float32Array(3 * lineCount);
          const b = new Float32Array(3 * lineCount);
          for (let k = 0; k < lineCount; k++) {
            const ends = lineEnds[k];
            for (let c = 0; c < 3; c++) {
              a[3 * k + c] = cols[3 * ends.a + c];
              b[3 * k + c] = cols[3 * ends.b + c];
            }
          }
          bm.geometry.setAttribute("bondEndA", new THREE.InstancedBufferAttribute(a, 3));
          bm.geometry.setAttribute("bondEndB", new THREE.InstancedBufferAttribute(b, 3));
          if (bent && bentGeometry) {
            const pick = (from: Float32Array) => Float32Array.from(bent.flatMap((k) => [from[3 * k], from[3 * k + 1], from[3 * k + 2]]));
            bentGeometry.setAttribute("bondEndA", new THREE.InstancedBufferAttribute(pick(a), 3));
            bentGeometry.setAttribute("bondEndB", new THREE.InstancedBufferAttribute(pick(b), 3));
          }
        }
      }
      // (where the molecule's front and back stand in the camera's depth: what fades between)
      // (told, over a change of its atoms, by where its middle was, and gone over from there)
      const centre = placed.current.getWorldPosition(fadeCentre).applyMatrix4(camera.matrixWorldInverse).z + depthOff.current;
      // (a screen pixel in the camera's space at the molecule, for either camera: utils/largeDrawing `pxPerWorld`)
      const perPx = 1 / pxPerWorld(camera, size.height, -centre);
      const reaches = layers.current.reach;
      const reach = (reaches.primary + (reaches.secondary - reaches.primary) * ff) * placed.current.scale.x * magShown.current;
      const fades = [fadeOf(atomsMat.current, "atoms"), ...(bondsMat.current ? [fadeOf(bondsMat.current, "bonds")] : []), outlines.atoms.fade, outlines.bonds.fade, outlines.bent.fade];
      for (const u of fades) {
        u.fadeNear.value = centre + reach;
        u.fadeFar.value = centre - reach;
        u.fadeAmount.value = ll.fade;
      }
      const pairs: [THREE.InstancedMesh | null, THREE.InstancedMesh | null, (typeof outlines)[keyof typeof outlines]][] = [
        [atomLines.current, atoms.current, outlines.atoms],
        [bondLines3d.current, bonds.current, outlines.bonds],
        [bentLines3d.current, bentSticks.current, outlines.bent],
      ];
      for (const [lines, of, o] of pairs) {
        if (!lines) continue;
        lines.visible = ll.width > 1e-5 && !!of?.visible;
        if (!lines.visible || !of) continue;
        // (the balls' or sticks' own instances: where they are, it is)
        if (lines.instanceMatrix !== of.instanceMatrix) lines.instanceMatrix = of.instanceMatrix;
        lines.count = of.count;
        // (in the molecule's units, as large as it is drawn now - thinner than a device pixel, a device pixel wide and as much fainter)
        const drawn = thinLine(ll.width * WORLD_PER_ANGSTROM * placed.current.scale.x * magShown.current, perPx / gl.getPixelRatio());
        o.width.value = drawn.width;
        o.material.color.setRGB(...mixed(looksNow.current!.primary.outline, looksNow.current!.secondary.outline, ff));
        o.ink = drawn.ink;
        o.material.opacity = inkOfOwn * drawn.ink;
      }
    }
    // the atom under the pointer, and the chosen atoms' rings
    for (const [i, s] of swell.current) {
      if (spring(s, step)) reshaped = moving = true;
      else if (s.to === 1) swell.current.delete(i);
    }
    let ringing = false;
    for (const [i, r] of rings.current) {
      if (spring(r, step)) ringing = moving = true;
      else if (r.to === 0) {
        rings.current.delete(i);
        ringing = true;
      }
    }
    let sleeving = false;
    for (const [i, r] of sleeves.current) {
      if (spring(r, step)) sleeving = moving = true;
      else if (r.to === 0) {
        sleeves.current.delete(i);
        sleeving = true;
      }
    }
    // a long press: the molecule is selected, and from then on its outline
    // spreads from the atom pressed on, the farthest last (./held) - and
    // stays. A press let go before shows nothing
    const h = held.current;
    let holdTo = 0;
    const u = holding && spread && selected ? heldSpread(holding.start, performance.now()) : 1;
    const spreading = u < 1;
    if (spreading && spread) {
      for (let i = 0; i < n; i++) h[i] = Math.min(1, Math.max(0, u * (spread.deepest + 1) - spread.level[i]));
      holdTo = 1;
      moving = true;
    } else if (wasHolding.current && selected) {
      let least = 1;
      for (let i = 0; i < n; i++) least = Math.min(least, h[i]);
      selLevel.current.at = Math.max(selLevel.current.at, least);
    }
    wasHolding.current = spreading;
    let holdMost = 0;
    if (!spreading) {
      for (let i = 0; i < n; i++) {
        if (h[i] === 0) continue;
        // (selected, kept until the selection's own light is whole: never a moment weaker)
        if (!selected) h[i] = follow(h[i], 0, step, OUTLINE_TAU);
        else if (selLevel.current.at >= 1) h[i] = 0;
        moving = true;
      }
    }
    for (let i = 0; i < n; i++) holdMost = Math.max(holdMost, h[i]);
    const holdShown = holdMost > 0 || holdTo > 0;
    // the outline's light, and the selection's
    const towards = Math.max(0, Math.min(2, lit));
    const lights = levelStep(level.current, towards, dt, OUTLINE_S);
    // (the selection's light: selected, or a conversation's change waiting on it - eased in, and out once kept or discarded)
    const relit = levelStep(selLevel.current, spreading ? selLevel.current.at : selected || props.waiting ? 1 : 0, dt, OUTLINE_S) || lights;
    if (relit) moving = true;

    // (the atoms a very large drawing is counted by - utils/largeDrawing - both looks' while it goes over from one to the other)
    const { counted } = solid;
    atoms.current.userData.counted = fill.current === 0 ? counted.primary : fill.current === 1 ? counted.secondary : Math.max(counted.primary, counted.secondary);
    const left = layers.current.left;
    const sizes = sized.current?.now ?? solid.sizes;
    const come = (i: number) => { const c = comes.get(i); return c ? comeTo(c) : 1; };
    const bondCome = (k: number) => { const c = comingBonds.current.get(k); return c ? comeTo(c) : 1; };
    const radiusAtRest = (i: number) => {
      const p = sizes.primary[i] * (1 - left.primary[i]);
      return p + (sizes.secondary[i] * (1 - left.secondary[i]) - p) * fill.current;
    };
    const radius = (i: number) => radiusAtRest(i) * Math.max(0, swell.current.get(i)?.v ?? 1) * risen.current * come(i);
    const fromR = looksNow.current!.primary.stick;
    const stickR = fromR + (looksNow.current!.secondary.stick - fromR) * fill.current;
    const bondR = stickR * WORLD_PER_ANGSTROM * risen.current;
    const bondsShown = bondR > 1e-6;
    // (a bond to an atom a look leaves out goes with it)
    const keptOf = (b: { a1: number; a2: number }) => {
      const p = 1 - Math.max(left.primary[b.a1], left.primary[b.a2]);
      const s = 1 - Math.max(left.secondary[b.a1], left.secondary[b.a2]);
      return p + (s - p) * fill.current;
    };
    // (bonds forming and breaking as the frame goes: each grows or shrinks to what it has)
    if (fb) {
      const want = fb.present[frameOf(solid, frame)];
      const t = there.current;
      const k = 1 - Math.exp(-step / FRAME_TAU);
      for (let i = 0; i < t.length; i++) {
        if (t[i] === want[i]) continue;
        t[i] = Math.abs(want[i] - t[i]) < 0.01 ? want[i] : t[i] + (want[i] - t[i]) * k;
        reshaped = moving = true;
      }
    }
    // (a forming bond marked, or let go: its dashes coming as the bond they are in place of goes, and the other way)
    for (const [a, b] of forming) {
      const mark = formingKey(a, b);
      const to = isForming(m, a, b) ? 1 : 0;
      const was = formingLevel(mark);
      if (was === to) continue;
      formingLevels.current.by.set(mark, follow(was, to, step, OUTLINE_TAU));
      reshaped = moving = true;
    }
    // (turned with a forming bond on it: its sticks laid again, the shade of its hollows as it is)
    const toward = forming.length ? towardEye(turned.current.quaternion) : undefined;
    const tilted = !!toward && toward.distanceToSquared(laidToward.current) > 1e-8;
    if (tilted) laidToward.current.copy(toward);
    const linesNow = () => {
      // (each look's ends - going over from one to the other, line by line)
      const f = fill.current;
      // (a look's lines - as one stick, as lines, or going over from one to the other: the side lines going into the middle one)
      const linesOf3d = (l: "primary" | "secondary") => {
        const k = oneLevel.current[l];
        const ends = solid.ends[l];
        const lines = (one: boolean) => {
          const linesAt = (bonds: Molecule3D["bonds"]) => bondLines(bonds === drawn.bonds ? drawn : { ...drawn, bonds }, p, bondR, ends, one, { balls: (i) => radiusAtRest(i) * risen.current, level: formingLevel, toward });
          return one ? linesAt(drawn.bonds) : linesParting(drawn.bonds, sticks.current, linesAt);
        };
        return k <= 0 ? lines(false) : k >= 1 ? lines(true) : linesBetween(lines(false), lines(true), k);
      };
      const same = solid.ends.primary === solid.ends.secondary && oneLevel.current.primary === oneLevel.current.secondary;
      const all = same || f <= 0 ? linesOf3d("primary") : f >= 1 ? linesOf3d("secondary") : linesBetween(linesOf3d("primary"), linesOf3d("secondary"), f);
      if (fb) all.forEach((l, k) => (l.r *= there.current[lineBond[k]] ?? 1));
      if (comingBonds.current.size) all.forEach((l, k) => (l.r *= bondCome(lineBond[k])));
      if (leaves || layers.current !== layersTo) all.forEach((l, k) => (l.r *= keptOf(drawn.bonds[lineBond[k]])));
      return all;
    };
    let lines: BondLine[] | null = null;
    if (reshaped) {
      placeAtoms(atoms.current, p, radius, 0);
      numbersPlaced.current = false;
    }
    if ((reshaped || tilted) && bonds.current) {
      lines = linesNow();
      // (those that curve drawn apart: none of them among the straight)
      placeBonds(bonds.current, isBent ? lines.map((l, k) => (isBent[k] ? { ...l, r: 0 } : l)) : lines, 0);
      if (bent && bentSticks.current && bentGeometry) {
        const these = bent.map((k) => lines![k]);
        placeBonds(bentSticks.current, these, 0);
        bentGeometry.setAttribute("stickBend", new THREE.InstancedBufferAttribute(stickBends(these), 4));
      }
    }
    if (bonds.current) bonds.current.visible = bondsShown && own.current > 0;
    if (bentSticks.current) bentSticks.current.visible = bondsShown && own.current > 0;
    // its ribbons: each as large as the look it is going over to has it -
    // none, where it draws no ribbon there - made afresh as the atoms move
    const bands = bandsDrawn(layers.current, runs, fill.current);
    const ribbonSizes = bands.sizes.map((x) => x * risen.current);
    const ribbonScale = ribbonSizes.reduce((most, x) => Math.max(most, x), 0);
    const ribbonsShown = ribbonScale > 1e-3;
    let ribbonAfresh = false;
    if (ribbonsShown && m.biopolymer && (reshaped || dirty.current || !ribbonMade.current || ribbonMade.current.length !== ribbonSizes.length || ribbonSizes.some((x, i) => x !== ribbonMade.current![i]))) {
      const made = ribbonMesh(p, runs, m.biopolymer, ribbonsBy(style.ribbonColours, m.chainsDrawn?.[look]), ribbonSizes, WORLD_PER_ANGSTROM, bands.through);
      // (other colours than it is drawn in: gone over to, below)
      const ink = bandInk.current;
      if (ink && ink.now.length === made.colours.length) {
        ink.to = made.colours;
        ink.going = ink.going || made.colours.some((c, i) => c !== ink.now[i]);
      } else bandInk.current = { now: made.colours, to: made.colours, going: false };
      made.colours = bandInk.current!.now;
      fillGeometry(ribbonGeo, made);
      ribbonMade.current = ribbonSizes;
      ribbonNow.current = made;
      ribbonAfresh = true;
    }
    if (bandInk.current?.going) {
      const ink = bandInk.current;
      const now = ink.now === ink.to ? ink.now : Float32Array.from(ink.now, (c, i) => follow(c, ink.to[i], step, LOOK_TAU));
      ink.now = now;
      ink.going = now.some((c, i) => c !== ink.to[i]);
      if (ribbonNow.current) ribbonNow.current.colours = now;
      const at = ribbonGeo.getAttribute("color") as THREE.BufferAttribute | undefined;
      if (at?.array.length === now.length) {
        (at.array as Float32Array).set(now);
        at.needsUpdate = true;
      }
      moving = true;
    }
    if (ribbon.current) ribbon.current.visible = ribbonsShown && own.current > 0;
    // (as wide in pixels whatever the zoom - and, in perspective, however
    // high it stands)
    const eye = eyeOf(camera);
    // (and, for what is drawn inside it, in its own units - as large as it is shown)
    const px = 1 / (camera.zoom * seenAt(0, 0, height, eye).k);
    // the numbers on the balls: each in the part of its ball not behind
    // another, or a stick, as it is seen now - gliding there, and coming and
    // going, each on its own
    {
      const bn = ballNumbersOf(atomsMat.current);
      const want = numbersWanted.current;
      let sc = numberScratch.current;
      if (!sc || sc.radii.length !== n) {
        sc = numberScratch.current = {
          centres: new Float32Array(3 * n),
          radii: new Float32Array(n),
          heights: new Float32Array(n),
          digits: new Float32Array(n),
          places: new Float32Array(3 * n),
          was: new Float32Array(3 * n),
          now: restingPlaces(n),
        };
        numbersPlaced.current = false;
      }
      let any = false;
      for (let i = 0; i < n && !any; i++) any = want[i] === 1 || sc.now[4 * i + 3] > 0;
      // (on the balls, or where the sticks meet - gone over from one to the other as the look is)
      // (and on none of the balls where it is drawn paler, which carry no numbers)
      const share = Math.max(jointShare(style.primary.atoms === "sticks", style.secondary.atoms === "sticks", fill.current), 1 - own.current);
      bn.shown.value = any ? 1 - share : 0;
      const ju = jointUniforms(jointMesh);
      ju.shown.value = any ? share : 0;
      // (not drawn at all while it shows no number: a draw call a molecule saved)
      jointMesh.visible = ju.shown.value > 0;
      if (any && share > 0) {
        ju.pxPer.value = 1 / px;
        ju.height.value = JOINT_NUMBER_A * WORLD_PER_ANGSTROM * risen.current;
        // (in front of where the sticks meet: past the sticks' own round ends)
        ju.lift.value = bondR * 1.2;
        const js = (jointScratch.current ??= { shown: new Float32Array(n), at: new THREE.Matrix4() });
        if (js.shown.length !== n) js.shown = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          js.shown[i] = sc.now[4 * i + 3];
          jointMesh.setMatrixAt(i, js.at.makeTranslation(p[3 * i], p[3 * i + 1], p[3 * i + 2]));
        }
        jointMesh.instanceMatrix.needsUpdate = true;
        setJointAttributes(jointMesh, numbersNow.current.length === n ? numbersNow.current : new Float32Array(n), js.shown, atomCols.current && atomCols.current.length === 3 * n ? atomCols.current : new Float32Array(3 * n));
      }
      bn.pxPer.value = 1 / px;
      bn.most.value = NUMBER_HEIGHT_MOST_A * WORLD_PER_ANGSTROM;
      if (any) {
        const mesh = atoms.current;
        mesh.updateWorldMatrix(true, false);
        const view = new THREE.Matrix4().multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
        const scale = new THREE.Vector3().setFromMatrixScale(view).x;
        // (worked out again as it turns or changes shape - never as the page zooms or pans: `placesViewKey`)
        const key = placesViewKey(view) + fill.current + risen.current + bondR + "," + styledSteps.current;
        const settled = !comes.size && !comingBonds.current.size && !sized.current;
        if (!numbersPlaced.current || numbersAt.current !== key || (numbersAfresh.current && settled)) {
          numbersPlaced.current = true;
          numbersAt.current = key;
          const v = new THREE.Vector3();
          for (let i = 0; i < n; i++) {
            v.set(p[3 * i], p[3 * i + 1], p[3 * i + 2]).applyMatrix4(view);
            sc.centres[3 * i] = v.x;
            sc.centres[3 * i + 1] = v.y;
            sc.centres[3 * i + 2] = v.z;
            const r = radius(i);
            sc.radii[i] = r * scale;
            // (placed only where it is shown, or going)
            sc.digits[i] = want[i] || sc.now[4 * i + 3] > 0 ? (numberDigits.current[i] ?? 0) : 0;
            sc.heights[i] = numberHeight(sc.digits[i], r / WORLD_PER_ANGSTROM);
            sc.was[3 * i] = sc.now[4 * i];
            sc.was[3 * i + 1] = sc.now[4 * i + 1];
            sc.was[3 * i + 2] = sc.now[4 * i + 3] > 0 && !numbersAfresh.current ? sc.now[4 * i + 2] : 0;
          }
          if (n <= NUMBERS_PLACED_MOST) numberPlaces(sc.centres, sc.radii, sc.heights, sc.digits, sc.places, bondsShown ? { bonds: drawn.bonds, r: bondR * scale } : null, sc.was);
          else for (let i = 0; i < n; i++) sc.places.set([0, 0, 1], 3 * i);
        }
        let still = true;
        for (let i = 0; i < n; i++) {
          const w = follow(sc.now[4 * i + 3], want[i], step, NUMBERS_TAU);
          sc.now[4 * i + 3] = Math.abs(w - want[i]) < 1e-3 ? want[i] : w;
          // (one coming in starts where it is to be; one shown glides there)
          for (let k = 0; k < 3; k++) {
            const to = sc.places[3 * i + k];
            const at = sc.now[4 * i + k];
            const g = sc.now[4 * i + 3] > 0 && w > 1e-3 ? follow(at, to, step, NUMBERS_TAU) : to;
            sc.now[4 * i + k] = Math.abs(g - to) < 1e-3 ? to : g;
            if (sc.now[4 * i + k] !== to) still = false;
          }
          if (sc.now[4 * i + 3] !== want[i]) still = false;
        }
        setBallNumberPlaces(mesh.geometry, sc.now);
        if (!still) moving = true;
        else if (settled) numbersAfresh.current = false;
      }
    }
    const pxIn = px / mag;
    // the outline
    const outPx = Math.max(outlineAt(level.current.at, OUTLINE_PX), SELECTED_PX * selLevel.current.at);
    const lightOn = outPx > 0.02 || holdShown;
    atomHull.current.visible = lightOn;
    if (bondHull.current) bondHull.current.visible = lightOn && bondsShown;
    if (bentHull.current) bentHull.current.visible = lightOn && bondsShown;
    if (ribbonHull.current) ribbonHull.current.visible = lightOn && ribbonsShown;
    if (lightOn && (reshaped || tilted || relit || dirty.current || holdShown)) {
      const w = outPx * pxIn;
      const wide = SELECTED_PX * pxIn;
      placeAtoms(atomHull.current, p, radius, holdShown ? (i) => Math.max(w, wide * h[i]) : w);
      if (bondHull.current) {
        const all = lines ?? linesNow();
        const extra = holdShown
          ? (k: number) => {
              const b = drawn.bonds[lineBond[k]];
              return Math.max(w, wide * Math.min(h[b.a1], h[b.a2]));
            }
          : w;
        placeBonds(bondHull.current, isBent ? all.map((l, k) => (isBent[k] ? { ...l, r: 0 } : l)) : all, extra);
        // (round a curving line, curving as it does)
        if (bent && bentHull.current && bentHullGeometry) {
          const these = bent.map((k) => all[k]);
          const theirs = typeof extra === "number" ? extra : (j: number) => extra(bent[j]);
          placeBonds(bentHull.current, these, theirs);
          bentHullGeometry.setAttribute("stickBend", new THREE.InstancedBufferAttribute(stickBends(these, theirs), 4));
        }
      }
      const k = 1 - (1 - outlineAt(level.current.at, OUTLINE_BLUE)) * (1 - SELECTED_BLUE * Math.max(selLevel.current.at, holdMost));
      // (on no paper it does not come out of white: the least blue it stands at, as strong as it has come)
      const colour = blue(noPaper ? Math.max(k, SELECTED_BLUE) : k);
      const strong = noPaper ? Math.min(1, k / SELECTED_BLUE) : 1;
      for (const m of [atomHull.current.material as THREE.Material, bondHull.current?.material as THREE.Material | undefined, bentHullMat, hullMat]) if (m) m.opacity = strong;
      (atomHull.current.material as THREE.MeshBasicMaterial).color.copy(colour);
      if (bondHull.current) (bondHull.current.material as THREE.MeshBasicMaterial).color.copy(colour);
      bentHullMat.color.copy(colour);
      // (a ribbon's outline: its band pushed out all round - as wide as the selection's while that spreads)
      hullMat.color.copy(colour);
      (hullMat.userData.grow as { value: number }).value = holdShown ? Math.max(w, wide * holdMost) : w;
    }
    // the atom whose drawing's atom is under the pointer, outlined
    {
      const l = linked.current;
      const want = props.linkedAtom ?? null;
      if (want != null) l.atom = want;
      const v = follow(l.v, want != null ? 1 : 0, step, OUTLINE_TAU);
      if (Math.abs(v - (want != null ? 1 : 0)) > 0.005) moving = true;
      l.v = Math.abs(v - (want != null ? 1 : 0)) <= 0.005 ? (want != null ? 1 : 0) : v;
      const mesh = linkedHull.current;
      mesh.visible = l.v > 0 && l.atom != null && l.atom < n && radius(l.atom) > 0;
      if (mesh.visible) {
        const i = l.atom!;
        mesh.position.set(p[3 * i], p[3 * i + 1], p[3 * i + 2]);
        mesh.scale.setScalar(radius(i) + LINKED_PX * pxIn * l.v);
      }
    }
    // the atoms a list's row is of, outlined as the drawing's atom is
    {
      let marking = false;
      for (const [i, r] of marks.current) {
        const v = follow(r.v, r.to, step, OUTLINE_TAU);
        if (v !== r.v) {
          r.v = v;
          marking = moving = true;
        }
        if (v === 0 && r.to === 0) {
          marks.current.delete(i);
          marking = true;
        }
      }
      if (reshaped || marking || dirty.current) {
        const mesh = markedHull.current;
        for (let i = 0; i < n; i++) {
          const v = marks.current.get(i)?.v ?? 0;
          const r = v > 0.001 ? radius(i) + LINKED_PX * pxIn * v : 0;
          mtx.makeScale(r, r, r).setPosition(p[3 * i], p[3 * i + 1], p[3 * i + 2]);
          mesh.setMatrixAt(i, mtx);
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.visible = marks.current.size > 0;
      }
    }
    // what is said of the atom or bond pointed at: beside its ball - or
    // the bond's middle - on the side the canvas has room on; not while a
    // button is held
    if (card && cardAnchor.current && cardEl.current) {
      const a = cardAnchor.current;
      const at = a.position.set(0, 0, 0);
      for (const i of card.atoms) if (i < n) at.add(new THREE.Vector3(p[3 * i], p[3 * i + 1], p[3 * i + 2]));
      at.divideScalar(Math.max(1, card.atoms.length));
      const g = Math.max(grown.current.v, 1e-3);
      const off = (card.atoms.length === 1 ? (radius(card.atoms[0]) * g) / pxIn : 0) + CARD_OFF_PX;
      const parent = a.parent;
      let x = off;
      if (parent) {
        parent.updateWorldMatrix(true, false);
        const s = parent.localToWorld(at.clone()).project(camera);
        const sx = ((s.x + 1) / 2) * size.width;
        if (sx + off + cardEl.current.offsetWidth > size.width - CARD_OFF_PX) x = -off - cardEl.current.offsetWidth;
      }
      cardEl.current.style.transform = `translate(${x.toFixed(1)}px, -50%)`;
      cardEl.current.style.opacity = cardShown && !buttonHeld() ? "1" : "0";
    }
    // the chosen atoms' rings
    if (reshaped || ringing || dirty.current) {
      const mesh = chosenHull.current;
      for (let i = 0; i < n; i++) {
        const v = (rings.current.get(i)?.v ?? 0) * drawnOf(i);
        const r = v > 0.001 ? radius(i) + CHOSEN_PX * pxIn * v : 0;
        mtx.makeScale(r, r, r).setPosition(p[3 * i], p[3 * i + 1], p[3 * i + 2]);
        mesh.setMatrixAt(i, mtx);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = rings.current.size > 0;
    }
    // (and of one its ribbon stands for - or of a bond's two - round the ribbon at its residue)
    const bandRing = chosenBand.current;
    if (bandRing && (reshaped || ringing || sleeving || dirty.current || ribbonAfresh)) {
      const of = new Map<number, number>();
      if (ribbonsShown && residueOf)
        for (const [i, r] of rings.current) {
          const v = r.v * (1 - drawnOf(i));
          if (v > 0.001) of.set(residueOf[i], Math.max(of.get(residueOf[i]) ?? 0, v));
        }
      if (ribbonsShown && residueOf)
        for (const [k, r] of sleeves.current) {
          const b = m.bonds[k];
          const v = b ? r.v * (1 - keptOf(b)) : 0;
          for (const i of b && v > 0.001 ? [b.a1, b.a2] : []) of.set(residueOf[i], Math.max(of.get(residueOf[i]) ?? 0, v));
        }
      bandRing.visible = of.size > 0 && !!ribbonNow.current && fillStretches(chosenBandGeo, ribbonNow.current, of);
    }
    (chosenBandMat.userData.grow as { value: number }).value = CHOSEN_PX * pxIn;
    // the chosen bonds' sleeves
    const sleeveMesh = chosenSleeves.current;
    if (sleeveMesh && (reshaped || sleeving || dirty.current)) {
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      m.bonds.forEach((bond, i) => {
        const v = (sleeves.current.get(i)?.v ?? 0) * keptOf(bond);
        a.set(p[3 * bond.a1], p[3 * bond.a1 + 1], p[3 * bond.a1 + 2]);
        b.set(p[3 * bond.a2], p[3 * bond.a2 + 1], p[3 * bond.a2 + 2]);
        placePiece(sleeveMesh, i, a, b, v > 0.001 ? bondReach(bond.order, bondR) + CHOSEN_PX * pxIn * v : 0);
      });
      commitInstanceMatrices(sleeveMesh);
      sleeveMesh.visible = sleeves.current.size > 0 && bondsShown;
    }
    // the measurements: drawn afresh as the atoms move, fading in and out
    let fading = false;
    for (const [id, l] of measureLevels.current) {
      const to = (m.measures ?? []).some((x) => x.id === id) ? 1 : 0;
      const v = follow(l.v, to, step, OUTLINE_TAU);
      if (v !== l.v) {
        l.v = v;
        fading = moving = true;
      }
      if (v === 0 && to === 0) {
        measureLevels.current.delete(id);
        values.current.delete(id);
        valuesAbout.current.delete(id);
        fading = true;
      }
    }
    if (reshaped || fading || dirty.current) drawMeasures(p);
    // the measurements' values: on their points - or, where one is in the
    // way of another, off it and clear of it, kept there while that is
    // clear (valueSpots, by pageGl/valueChip `valueAt`, as a picture of them
    // places them) - and glided where they go, as the stereo labels are;
    // told to the canvas, which draws them (ValueChips3D). One coming or
    // going stays where it was last put.
    const valuesPlaced: LabelBox[] = [];
    const frameOfMarks = pieces.current?.parent;
    const seenValues: ValueSeen[] = [];
    // (how many screen pixels a unit of the molecule is, for a forming bond's stick)
    const stickPx = m.forming?.length ? placed.current.scale.x * magShown.current * pxPerWorld(camera, size.height, -placed.current.getWorldPosition(fadeCentre).applyMatrix4(camera.matrixWorldInverse).z) : 0;
    if (values.current.size && frameOfMarks) {
      const w = new THREE.Vector3();
      // (a value's chip grows and shrinks with the page, from its middle: its size on the screen is its own times that)
      const chipScale = pageScale(camera.zoom || 1);
      frameOfMarks.updateWorldMatrix(true, false);
      const onScreen = (x: number, y: number, z: number) => {
        frameOfMarks.localToWorld(w.set(x, y, z)).project(camera);
        return { x: ((w.x + 1) / 2) * size.width, y: ((1 - w.y) / 2) * size.height };
      };
      const placing: { id: number; at: ReturnType<typeof valueAt>; text: string; seen: number; placed: boolean }[] = [];
      for (const [id, v] of values.current) {
        const level = measureLevels.current.get(id);
        if (!level) continue;
        const o = onScreen(v.o.x, v.o.y, v.o.z);
        const own = level.m.atoms.map((i) => onScreen(p[3 * i], p[3 * i + 1], p[3 * i + 2]));
        // (a forming bond's distance stands beside its stick, as wide as that is on the screen)
        const stick = besideStick(m, level.m.atoms, bondR * stickPx, (i) => (drawnOf(i) < 0.5 ? null : { ...onScreen(p[3 * i], p[3 * i + 1], p[3 * i + 2]), r: radiusAtRest(i) * stickPx }), drawn.bonds);
        placing.push({ id, at: valueAt(o, own, v.text, chipScale, valuesAbout.current.get(id), stick), text: v.text, seen: v.seen, placed: level.v >= 0.5 });
      }
      const placed = placing.filter((v) => v.placed);
      const goals = valueSpots(placed.map((v) => v.at), chipScale);
      placed.forEach((v, k) => {
        const about = v.at.was ? spotFollowed(v.at.was, goals[k], step, STEREO_TAU) : goals[k];
        valuesAbout.current.set(v.id, about);
        if (about.a !== goals[k].a || about.r !== goals[k].r) moving = true;
      });
      for (const v of placing) {
        const about = valuesAbout.current.get(v.id);
        const dx = about ? about.r * Math.cos(about.a) : 0;
        const dy = about ? about.r * Math.sin(about.a) : 0;
        const at = { x: v.at.o.x + dx, y: v.at.o.y + dy };
        if (v.placed) valuesPlaced.push({ x: at.x, y: at.y, hx: v.at.half.x, hy: v.at.half.y });
        const typed = props.editingMeasure === v.id ? field.current.el : null;
        if (typed) typed.style.transform = dx || dy ? `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)` : "";
        seenValues.push({
          key: `${slot.key}:${v.id}`,
          molecule: m.id,
          measure: v.id,
          at,
          half: v.at.half,
          text: v.text,
          opacity: v.seen,
          lit: props.hoveredMeasure === v.id || props.editingMeasure === v.id,
          field: typed,
        });
      }
    }
    board.report(slot, seenValues);
    // the stereo labels, on their atom - a double bond's, at its middle - and
    // set off from it on the screen, as the drawing's are: clear of its ball,
    // the widest way out between its bonds as it is seen now - or the
    // nearest way that keeps clear of the other atoms, the bonds, the
    // measurements' values and the labels already placed - and as large as
    // the drawing's letters
    if (stereoNow.current.length) {
      const g = Math.max(grown.current.v, 1e-3);
      const natural = props.stereoFont.units === "px" ? props.stereoFont.size : props.stereoFont.size / px;
      // (as large on the page at every zoom as the drawing's letters)
      const font = natural;
      const v = new THREE.Vector3();
      const onScreen = (parent: THREE.Object3D, x: number, y: number, z: number) => {
        parent.localToWorld(v.set(x, y, z)).project(camera);
        return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height };
      };
      // (those shown together fade in together, the molecule moving or not:
      // none starts before every one of them is there to be seen - each
      // label's element is made a frame or so after the label is asked for)
      const allThere = stereoNow.current.every(({ item }) => {
        const l = stereoAnchors.current.get(item.key);
        return !!l?.anchor?.parent && !!l.ink;
      });
      if (allThere) stereoWaited.current = 0;
      else if (stereoWaited.current++ < STEREO_WAIT_FRAMES) moving = true;
      const goIn = allThere || stereoWaited.current > STEREO_WAIT_FRAMES;
      // where each is placed: as a picture of the molecule places it (utils/molecule3d `stereoSpotsAmong`, shared with
      // `stereoPictureSpots3d`) - the balls and bonds as at rest, no atom swelling under the pointer, in the order a picture takes
      // them, at the drawing's own letters - so that a copy made now has each where the
      // canvas has it; those going, placed after, clear of those shown, and no obstacle to them
      const entries: { mark: StereoMark3D; leaving: boolean; anchor: THREE.Object3D; ink: NonNullable<ReturnType<typeof stereoAnchors.current.get>>["ink"]; o: { x: number; y: number }; own: number }[] = [];
      let balls: { x: number; y: number; r: number }[] | null = null;
      const sticks: Stick[] = [];
      // (an atom's ball at rest: the look it is going over to, as large as drawn, not swollen under the pointer, risen)
      const atRest = (i: number) => (i < parts.own.atoms ? radiusAtRest(i) : 0);
      const restBondR = stickR * WORLD_PER_ANGSTROM;
      for (const { item, leaving } of stereoNow.current) {
        // (its atoms by their own numbers: one going stays on them, whatever their index now)
        const now = (ids: readonly number[]) => ids.map((id) => parts.ids.indexOf(id));
        const mark = { ...item, atoms: now(item.ids.atoms), around: now(item.ids.around).filter((i) => i >= 0) };
        if (mark.atoms.includes(-1)) continue;
        const l = stereoAnchors.current.get(mark.key);
        if (!l?.anchor) continue;
        const at = l.anchor.position.set(0, 0, 0);
        for (const i of mark.atoms) at.add(v.set(p[3 * i], p[3 * i + 1], p[3 * i + 2]));
        at.divideScalar(mark.atoms.length);
        const parent = l.anchor.parent;
        if (!l.ink || !parent) continue;
        parent.updateWorldMatrix(true, false);
        if (!balls) {
          balls = [];
          for (let i = 0; i < n; i++) balls.push({ ...onScreen(parent, p[3 * i], p[3 * i + 1], p[3 * i + 2]), r: (atRest(i) * g) / pxIn });
          if (restBondR > 1e-6) {
            const shownBonds = fb ? drawn.bonds.filter((_, i) => there.current[i] > 0.5) : given.bonds;
            for (const b of shownBonds) if (balls[b.a1]?.r && balls[b.a2]?.r) sticks.push({ a: balls[b.a1], b: balls[b.a2], r: (restBondR * g) / pxIn });
          }
        }
        // (out past the ball - or the bond - as far as the drawing's style sets its R and S off its atoms)
        const own = ((mark.atoms.length === 1 ? atRest(mark.atoms[0]) : restBondR) * g) / pxIn;
        entries.push({ mark, leaving, anchor: l.anchor, ink: l.ink, o: onScreen(parent, at.x, at.y, at.z), own });
      }
      const spots = balls ? stereoSpotsShown(entries, stereoMarks, balls, sticks, valuesPlaced, natural, props.stereoFont.gap, props.stereoFont.parentheses) : new Map<string, LabelBox>();
      for (const e of entries) {
        const best = spots.get(e.mark.key);
        if (!best || !e.ink) continue;
        // (faded in evenly, or out)
        let fade = stereoFades.current.get(e.mark.key);
        if (!fade) stereoFades.current.set(e.mark.key, (fade = { v: 0, from: 0, to: 0, t: 0 }));
        if (fadeStep(fade, e.leaving ? 0 : 1, goIn, step, e.leaving ? STEREO_FADE.out : STEREO_FADE.in)) moving = true;
        const opacity = risen.current * fade.v;
        // (not there at once where its best way changes as the molecule turns: glided round the atom to it, as everything moves)
        const o = e.o;
        const goal = { a: Math.atan2(best.y - o.y, best.x - o.x), r: Math.hypot(best.x - o.x, best.y - o.y) };
        const was = stereoSpots.current.get(e.mark.key);
        const about = was ? spotFollowed(was, goal, step, STEREO_TAU) : goal;
        stereoSpots.current.set(e.mark.key, about);
        if (about.a !== goal.a || about.r !== goal.r) moving = true;
        const spot = { ...best, x: o.x + about.r * Math.cos(about.a), y: o.y + about.r * Math.sin(about.a) };
        e.ink.place(spot, font, opacity);
      }
    }
    // (the fades of those gone, forgotten)
    if (stereoFades.current.size > stereoNow.current.length) {
      const here = new Set(stereoNow.current.map((e) => e.key));
      for (const key of stereoFades.current.keys()) if (!here.has(key)) stereoFades.current.delete(key);
    }
    dirty.current = false;
    // how far an atom reaches as drawn - its ball, or, where its chain is a
    // ribbon, the ribbon about its backbone atom: what the chips beside the
    // molecule keep clear of
    const ribbonReach = ribbonsShown ? ribbonScale : 0;
    const reachOf = (i: number) => {
      // (one whose ball is not drawn, another's lying there: that one's reach)
      const r = under?.has(i) ? radiusAtRest(i) * risen.current : radius(i);
      return r > 0 ? r : solid.extent[look][i] > 0 ? solid.extent[look][i] * ribbonReach : 0;
    };
    // how far it reaches on the page as it is seen now: its lowest and highest points, and its rightmost - where its marks and its chip stand
    const superposition = props.glide ? m.superposed : undefined;
    const reach = { low: Infinity, high: -Infinity, left: Infinity, right: -Infinity };
    if (markAnchor.current || magAnchor.current || pill.current || superposition) {
      const at = shown.current;
      const v = new THREE.Vector3();
      // (moving in a vibration, as it rests: what stands by it stays where it is while its atoms go to and fro)
      const swung = vib.current.offset;
      for (let i = 0; i < n; i++) {
        // (an atom its look leaves out is not in its outline)
        const r = reachOf(i);
        if (r <= 0) continue;
        v.set(p[3 * i] - (swung?.[3 * i] ?? 0), p[3 * i + 1] - (swung?.[3 * i + 1] ?? 0), p[3 * i + 2] - (swung?.[3 * i + 2] ?? 0)).applyQuaternion(shownTurn.current!).multiplyScalar(mag);
        const seen = seenAt(at.x + v.x, at.y + v.y, at.z + v.z, eye);
        const round = r * mag * seen.k;
        reach.low = Math.min(reach.low, seen.y - round);
        reach.high = Math.max(reach.high, seen.y + round);
        reach.right = Math.max(reach.right, seen.x + round);
        reach.left = Math.min(reach.left, seen.x - round);
      }
    }
    // (its top right corner; superposed, that of all of them, their signs in one row there)
    const corner =
      superposition && Number.isFinite(reach.high)
        ? props.glide!.corner(superposition.id, m.id, { x: reach.right, y: reach.high, signed: says.warnings.length + says.info.length > 0 })
        : { x: reach.right, y: reach.high, before: 0, after: 0 };
    // its sign, at that corner: clear of the name over a set and of the atoms
    if (markAnchor.current && Number.isFinite(reach.high)) {
      const g = Math.max(grown.current.v, 1e-3);
      const at = shown.current;
      const above = corner.y - at.y;
      const across = corner.x + corner.before * SIGN_ROOM_PX * PAGE_PX - at.x;
      const was = markAt.current;
      markAt.current = was == null || reshaped ? { x: across, y: above } : { x: follow(was.x, across, step, PILL_TAU), y: follow(was.y, above, step, PILL_TAU) };
      if (Math.abs(markAt.current.y - above) > 1e-3 || Math.abs(markAt.current.x - across) > 1e-3) moving = true;
      markAnchor.current.position.set(markAt.current.x / g, markAt.current.y / g, -at.z / g);
    }
    // the mark of how large it is shown: at the same corner, after the signs there
    if (magAnchor.current && Number.isFinite(reach.high)) {
      const g = Math.max(grown.current.v, 1e-3);
      const at = shown.current;
      magAnchor.current.position.set((corner.x + corner.after * SIGN_ROOM_PX * PAGE_PX - at.x) / g, (corner.y - at.y) / g, -at.z / g);
    }
    // its frames, beside it: just below it on the page - as the chip of a superposition is below the lowest of its structures (SuperposedChip3D)
    if (pill.current || superposition) {
      const at = shown.current;
      let low = reach.low;
      if (Number.isFinite(low)) props.glide?.lows.set(m.id, { x: at.x, y: low, top: reach.high, x0: reach.left, x1: reach.right });
      if (pill.current) {
        const g = Math.max(grown.current.v, 1e-3);
        // (one of several superposed: in a column under the chip of them all)
        const foot = m.superposed && props.chipRow != null ? props.glide?.feet.get(m.superposed.id) : undefined;
        if (foot) low = foot.y - CHIP_ROW * (1 + props.chipRow!);
        const aside = foot ? foot.x - at.x : 0;
        pillAside.current = pillAside.current == null || (foot && Math.abs(pillAside.current - aside) < CHIP_ROW / 4) ? aside : follow(pillAside.current, aside, step, PILL_TAU);
        if (Math.abs(pillAside.current - aside) > 1e-3) moving = true;
        // (opened, clear of its set: from the set's foot down - followed there, and back up as it shuts)
        const below = framesChipAt(low, framesOpened.current ? props.setFoot : undefined) - at.y - (props.chipDrop ?? 0);
        pillAt.current = pillAt.current == null || reshaped ? below : follow(pillAt.current, below, step, PILL_TAU);
        if (Math.abs(pillAt.current - below) > 1e-3) moving = true;
        // (shut and back where it hangs: no longer over the rest)
        else if (chipRaisedNow.current && !framesOpened.current) {
          chipRaisedNow.current = false;
          setChipRaised(false);
        }
        pill.current.position.set(pillAside.current / g, pillAt.current / g, -at.z / g);
      }
    }
    if (moving) invalidate();
  }, FRAME_ORDER.molecules);

  // its hollows shaded and its shadow cast, as it stands now (after the frame
  // above has placed its atoms)
  useShading3d({ turned, atoms, bonds, ribbon, atomsMat, bondsMat, m: drawn, solid, frame: frameOf(solid, frame), style, fill, atOnce: onWay, from: shadeFrom, bent: { geometry: bentGeometry, lines: bent } });

  /** The atoms' and bonds' finish, `f` of the way from the primary look's to the secondary's. */
  const finish = (f: number) => {
    const { primary: P, secondary: S } = looksNow.current!;
    const mix = (a: number, b: number) => a + (b - a) * f;
    atomsMat.current.roughness = mix(P.roughness, S.roughness);
    atomsMat.current.metalness = mix(P.metalness, S.metalness);
    if (ribbonMat.current) {
      ribbonMat.current.roughness = atomsMat.current.roughness;
      ribbonMat.current.metalness = atomsMat.current.metalness;
    }
    const b = bondsMat.current;
    if (b) {
      b.roughness = atomsMat.current.roughness;
      b.metalness = atomsMat.current.metalness;
      b.color.setRGB(...mixed(P.sticks, S.sticks, f));
      bentMat.roughness = b.roughness;
      bentMat.metalness = b.metalness;
      bentMat.color.copy(b.color);
    }
  };

  /** The measurements' marks and values, as the atoms are now. */
  const drawMeasures = (p: Float32Array) => {
    const mesh = pieces.current;
    const fanPoints: number[] = [];
    let used = 0;
    const texts: Record<number, string> = {};
    for (const [id, l] of measureLevels.current) {
      const marks = measureMarks(p, l.m.atoms);
      // (of an atom the look leaves out: going with it)
      const seen = l.v * seenOf(...l.m.atoms);
      // (a forming bond's distance: its stick is the line, and its value stands beside it)
      const beside = l.m.atoms.length === 2 ? formingLevel(formingKey(l.m.atoms[0], l.m.atoms[1])) : 0;
      const r = MEASURE_RADIUS * WORLD_PER_ANGSTROM * seen * (1 - beside);
      if (seen > 0.001) {
        for (const [s, e] of beside < 1 ? piecesOf(marks) : []) if (used < MEASURE_PIECES) placePiece(mesh, used++, s, e, r);
        for (const v of marks.fan) fanPoints.push(v.x, v.y, v.z);
      }
      texts[id] = measureText(kindOf(l.m.atoms), measureValue(p, l.m.atoms));
      const v = values.current.get(id);
      if (v) {
        v.o.copy(marks.label);
        v.text = texts[id];
        v.seen = seen;
      } else values.current.set(id, { o: marks.label.clone(), text: texts[id], seen });
      if (props.editingMeasure === id) {
        field.current.anchor?.position.copy(marks.label);
        if (field.current.el) field.current.el.style.opacity = String(seen);
      }
      // (its value being written, gone out of sight: written no more)
      if (props.editingMeasure === id && seen < 0.5 && l.v > 0.5) props.onEditDone?.();
    }
    mesh.count = used;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = used > 0;
    const geometry = fans.current.geometry;
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(fanPoints, 3));
    geometry.computeBoundingSphere();
    fans.current.visible = fanPoints.length > 0;
    setMeasureTexts((was) => (same(was, texts) ? was : texts));
    // a measurement fully gone is let go
    setShownMeasures((was) => {
      const kept = was.filter((x) => measureLevels.current.has(x.id));
      return kept.length === was.length ? was : kept;
    });
  };

  // its frames chip, drawn by WebGL with every other one (pageGl/PagePlaced) - shut, pointed at and opened, as
  // components/useFramesChip has it: where it has frames to go through, or was read from a calculation, or is named, or failed
  // (one of a stack: its stack's chip says which, not its own - StackChip3D)
  const count = solid.frames.length;
  const chipThere = (count > 1 || !!m.conformerSet || !!m.calc || named3d(m) || !!m.failed?.some(Boolean)) && !props.stacked && !props.rising;
  // (its list closed, or another opened in its place, fades where it was, as it came; it does nothing more meanwhile)
  const lists = usePresence(chipThere && props.list ? [props.list] : [], (l) => String(l.key));
  const chipKey = `chip:${m.id}`;
  const facts = useMemo<ChipFacts>(
    () => ({
      count,
      frame: 0,
      energies: m.energies?.length === count ? m.energies : undefined,
      ...(lowestElsewhere(m) ? { zero: lowestElsewhere(m) } : {}),
      numbers: m.numbers?.length === count ? m.numbers : undefined,
      title: named3d(m) ? m.title : undefined,
      names: m.frameNames?.length === count && m.frameNames.some(Boolean) ? m.frameNames : undefined,
      populations: shares,
      failed: m.failed?.length === count ? m.failed : undefined,
      marksUnread: m.marksUnread,
      warnings: m.calc?.warnings?.length ? m.calc.warnings : undefined,
      imaginary: imaginaryShown(m, count) || undefined,
      fromStart: refinedFrame(m) != null,
      about: m.calc ? calcLine(m.calc) : undefined,
      results: m.calc?.results,
      unread: m.calc?.unread,
      made: m.made,
      said: m.said,
      noShares: m.conformerSet ? sharesWithheld(m) || undefined : undefined,
      // (where R and S are shown on it: the units it shows none on, and why - utils/stereoSaid)
      ...(stereoSaidRows(given).length ? { stereoSaid: stereoSaidRows(given) } : {}),
      conformers: m.conformerSet,
      ...(props.searching ? { searching: true } : {}),
      ...(props.found ? { found: props.found } : {}),
    }),
    [m, given, count, shares, props.searching, props.found],
  );
  const chipOpened = useCallback(
    (o: boolean) => {
      framesOpened.current = o;
      if (o && !chipRaisedNow.current) {
        chipRaisedNow.current = true;
        setChipRaised(true);
      }
      invalidate();
    },
    [invalidate],
  );
  const chip = useFramesChip({ chipKey, id: m.id, facts, frame: frameOf(solid, frame), open: !!props.framesOpen, onFrame: props.onFrame, onLowest: props.onLowest, onOpened: chipOpened, raised: chipRaised, setFoot: props.setFoot == null ? undefined : props.setFoot - (props.chipDrop ?? 0), namedElsewhere: !!m.superposed });
  usePlaced(
    chipThere && chip.drawn && pillThere && pill.current
      ? { key: chipKey, anchor: pill.current, control: true, raised: chip.raised, zoomed: chip.zoomed, eased: chip.eased, draw: chip.draw, on: chip.on }
      : null,
  );

  return (
    <group ref={dolly} matrixAutoUpdate={false}>
    {/* what of it is under the pointer - its atom, its bond, its ribbon's residue, whichever is in front: the same as a press
        takes (./frontPart), found from where it stands, not from its meshes, which take no pointer themselves */}
    <group
      raycast={(rc, hits) => {
        if (leaving || props.swap?.dir === "out") return;
        const part = frontPart(given, style, { turn: turnNow(), frame }, rc);
        if (!part) return;
        // (only near its ribbon: whatever is drawn there comes first)
        const distance = part.near ? NEAR_BEHIND + part.distance : part.distance;
        hits.push({ distance, point: rc.ray.at(part.distance, new THREE.Vector3()), object: pointed.current, part } as THREE.Intersection & { part: FrontPart });
      }}
      ref={pointed}
      onPointerMove={(e) => {
        e.stopPropagation();
        const { atom, bond, residue } = (e as unknown as { part: FrontPart }).part;
        // (a residue says its own name; a bond, what a calculation found of it - where one did)
        setHoverAtom(residue == null ? atom : null);
        setHoverBond(pairResults.length ? bond : null);
        setHoverResidue(residue);
      }}
      onPointerOut={() => {
        setHoverAtom(null);
        setHoverBond(null);
        setHoverResidue(null);
      }}
    />
    <group ref={placed}>
      <group ref={turned}>
        <instancedMesh
          ref={atoms}
          args={[undefined, undefined, n]}
          renderOrder={OVER_PAGE}
          frustumCulled={false}
          receiveShadow
          raycast={() => {}}
        >
          <primitive object={ballGeometry} attach="geometry" dispose={null} />
          <meshStandardMaterial ref={atomsMat} transparent opacity={1} />
        </instancedMesh>
        {/* atom numbers where the sticks meet, where there are no balls to carry them (utils/jointNumbers) */}
        <primitive object={jointMesh} renderOrder={OVER_PAGE + 1} />
        {/* the style's line round every ball (utils/outlineMaterial) */}
        <instancedMesh ref={atomLines} args={[undefined, outlines.atoms.material, n]} renderOrder={OVER_PAGE} frustumCulled={false} visible={false} raycast={() => {}}>
          <sphereGeometry args={[1, ...outlineSegments(segments, n, LINES_FINE_MOST, LINES_COARSE)]} />
        </instancedMesh>
        {lineCount > 0 && (
          <instancedMesh
            ref={bonds}
            args={[undefined, undefined, lineCount]}
            renderOrder={OVER_PAGE}
            frustumCulled={false}
            receiveShadow
            raycast={() => {}}
          >
            <cylinderGeometry args={[1, 1, 1, stickSegments]} />
            <meshStandardMaterial ref={bondsMat} transparent opacity={1} />
          </instancedMesh>
        )}
        {lineCount > 0 && (
          // (and round every stick)
          <instancedMesh ref={bondLines3d} args={[undefined, outlines.bonds.material, lineCount]} renderOrder={OVER_PAGE} frustumCulled={false} visible={false} raycast={() => {}}>
            <cylinderGeometry args={[1, 1, 1, stickSegments]} />
          </instancedMesh>
        )}
        {bent && bentGeometry && (
          // (the lines that curve in to a lone atom, apart - with the rings a curve needs - and the line round them; their
          //  geometry given, not made with them: made again rounder for the screen, it is put on the same instances, which
          //  keep where each line is - instances made afresh would stand at the molecule's middle, a unit thick, till it next moved)
          <>
            <instancedMesh
              key={bent.length}
              ref={bentSticks}
              args={[undefined, bentMat, bent.length]}
              geometry={bentGeometry}
              renderOrder={OVER_PAGE}
              frustumCulled={false}
              receiveShadow
              raycast={() => {}}
            />
            <instancedMesh
              key={`l${bent.length}`}
              ref={bentLines3d}
              args={[undefined, outlines.bent.material, bent.length]}
              geometry={bentGeometry}
              renderOrder={OVER_PAGE}
              frustumCulled={false}
              visible={false}
              raycast={() => {}}
            />
          </>
        )}
        {runs.length > 0 && (
          <>
            <mesh
              ref={ribbon}
              geometry={ribbonGeo}
              renderOrder={OVER_PAGE}
              frustumCulled={false}
              raycast={() => {}}
            >
              <meshStandardMaterial ref={ribbonMat} vertexColors transparent opacity={1} />
            </mesh>
            <mesh
              ref={ribbonHull}
              geometry={ribbonGeo}
              material={hullMat}
              renderOrder={OVER_PAGE - 1}
              frustumCulled={false}
              visible={false}
              raycast={() => {}}
            />
            <mesh
              ref={chosenBand}
              geometry={chosenBandGeo}
              material={chosenBandMat}
              renderOrder={OVER_PAGE - 1}
              frustumCulled={false}
              visible={false}
              raycast={() => {}}
            />
          </>
        )}
        {/* The outline, and a chosen atom's ring: the molecule, or the atom,
            drawn a little larger, before it and under it - what shows is a
            thin rim of light round its outline only, none where one part of
            it passes in front of another. */}
        <instancedMesh
          ref={atomHull}
          args={[undefined, halos.atoms, n]}
          renderOrder={OVER_PAGE - 1}
          frustumCulled={false}
          visible={false}
          raycast={() => {}}
        >
          <sphereGeometry args={[1, segments, segments]} />
        </instancedMesh>
        {lineCount > 0 && (
          <instancedMesh
            ref={bondHull}
            args={[undefined, halos.bonds, lineCount]}
            renderOrder={OVER_PAGE - 1}
            frustumCulled={false}
            visible={false}
            raycast={() => {}}
          >
            <cylinderGeometry args={[1, 1, 1, stickSegments]} />
          </instancedMesh>
        )}
        {bent && bentHullGeometry && (
          <instancedMesh
            key={`h${bent.length}`}
            ref={bentHull}
            args={[undefined, bentHullMat, bent.length]}
            geometry={bentHullGeometry}
            renderOrder={OVER_PAGE - 1}
            frustumCulled={false}
            visible={false}
            raycast={() => {}}
          />
        )}
        <mesh ref={linkedHull} material={halos.linked} renderOrder={OVER_PAGE - 1} frustumCulled={false} visible={false} raycast={() => {}}>
          <sphereGeometry args={[1, segments, segments]} />
        </mesh>
        <instancedMesh ref={markedHull} args={[undefined, halos.linked, n]} renderOrder={OVER_PAGE - 1} frustumCulled={false} visible={false} raycast={() => {}}>
          <sphereGeometry args={[1, segments, segments]} />
        </instancedMesh>
        {card && (
          <group ref={cardAnchor}>
            <PageHtml zIndexRange={[40, 30]} style={{ pointerEvents: "none" }}>
              <PointedCard3D ref={cardEl} title={card.title} numbers={card.numbers} groups={card.groups} />
            </PageHtml>
          </group>
        )}
        <instancedMesh
          ref={chosenHull}
          args={[undefined, halos.chosen, n]}
          renderOrder={OVER_PAGE - 1}
          frustumCulled={false}
          visible={false}
          raycast={() => {}}
        >
          <sphereGeometry args={[1, segments, segments]} />
        </instancedMesh>
        {m.bonds.length > 0 && (
          <instancedMesh
            ref={chosenSleeves}
            args={[undefined, halos.chosen, m.bonds.length]}
            renderOrder={OVER_PAGE - 1}
            frustumCulled={false}
            visible={false}
            raycast={() => {}}
          >
            <cylinderGeometry args={[1, 1, 1, stickSegments]} />
          </instancedMesh>
        )}
        {/* The measurements: lines and arcs, a faint fan within an angle,
            and each value written beside its marks */}
        <instancedMesh
          ref={pieces}
          args={[undefined, undefined, MEASURE_PIECES]}
          renderOrder={OVER_PAGE + 1}
          frustumCulled={false}
          visible={false}
          raycast={() => {}}
        >
          <cylinderGeometry args={[1, 1, 1, 6]} />
          <meshBasicMaterial color={COLORS.highlight} transparent opacity={1} toneMapped={false} />
        </instancedMesh>
        <mesh ref={fans} renderOrder={OVER_PAGE + 1} frustumCulled={false} visible={false} raycast={() => {}}>
          <bufferGeometry />
          <meshBasicMaterial
            color={COLORS.highlight}
            transparent
            opacity={MEASURE_FAN_OPACITY}
            side={THREE.DoubleSide}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        {/* (each value drawn by WebGL with every other one on the canvas -
            ValueChips3D - and said here to what reads the page aloud) */}
        {shownMeasures.length > 0 && (
          <PageHtml style={{ pointerEvents: "none" }}>
            <ul className="sr-only" aria-label="Measurements">
              {shownMeasures.map((x) => (
                <li key={x.id}>{measureTexts[x.id] ?? ""}</li>
              ))}
            </ul>
          </PageHtml>
        )}
        {/* (a value being typed: in its field, a chip as the canvas draws
            one, at its point and put where its value is - the pointer going
            through it to the molecule but in the field) */}
        {props.editingMeasure != null && props.onSetMeasure && shownMeasures.some((x) => x.id === props.editingMeasure) && (
          <group
            key={props.editingMeasure}
            ref={(g) => {
              field.current.anchor = g;
              const v = props.editingMeasure != null ? values.current.get(props.editingMeasure) : undefined;
              if (g && v) g.position.copy(v.o);
            }}
          >
            <PageHtml center zIndexRange={[30, 20]} style={{ pointerEvents: "none" }}>
              {/* (as large as the page draws it: a chip on the page) */}
              <div className="meno-page-chip" style={SIZED_MIDDLE}>
                <div
                  ref={(el) => {
                    field.current.el = el;
                  }}
                  className="pointer-events-none px-1.5 rounded-full bg-white/90 border border-[#1e90ff] text-[11px] leading-[18px] text-gh-black tabular-nums whitespace-nowrap select-none shadow-sm"
                  style={{ opacity: values.current.get(props.editingMeasure)?.seen ?? 0 }}
                >
                  <MeasureField
                    text={measureTexts[props.editingMeasure] ?? ""}
                    onSet={(v) => props.onSetMeasure!(props.editingMeasure!, v)}
                    onDone={() => props.onEditDone?.()}
                  />
                </div>
              </div>
            </PageHtml>
          </group>
        )}
        {(solid.frames.length > 1 || everPale.current) && (
          <Overlay3D
            on={(!!props.overlay && !props.rising) || paleAlone}
            solid={solid}
            drawn={settled}
            style={style}
            look={look}
            fb={fb}
            weights={shares}
            byShare={!!props.overlayByShare}
            resting={resting}
            only={only.current}
            seen={paleSeen}
            like={alike}
            order={OVER_PAGE}
          />
        )}
        <Surface3D
          grid={props.surface ?? null}
          centre={centre}
          iso={props.surfaceIso ?? (props.surface ? isoOf(props.surface) : ISO_ORBITAL)}
          plus={style.surfacePlus}
          minus={style.surfaceMinus}
          colour={props.surfaceColour ?? null}
          held={surfaceHeld}
          atOnce={props.surfaceAtOnce}
          renderOrder={OVER_PAGE + 2}
        />
        {stereoPresent.map(({ item: mark }) => (
          <group
            key={mark.key}
            ref={(g) => {
              const l = stereoAnchors.current.get(mark.key) ?? { anchor: null, ink: null };
              l.anchor = g;
              stereoAnchors.current.set(mark.key, l);
            }}
          >
            {props.stereoFont.opts && (
              <StereoInk3D
                of={m.id}
                text={mark.text}
                opts={props.stereoFont.opts}
                ink={(ink) => {
                  const l = stereoAnchors.current.get(mark.key) ?? { anchor: null, ink: null };
                  l.ink = ink;
                  stereoAnchors.current.set(mark.key, l);
                }}
              />
            )}
          </group>
        ))}
      </group>
      {/* (rising out of its drawing, it shows its frames once it has risen) */}
      {/* (read from a calculation, it says what the calculation was - a
          single geometry's only when it is pointed at) */}
      {(solid.frames.length > 1 || m.conformerSet || m.calc || named3d(m)) && !props.rising && (
        <group ref={pill}>
          {/* (one of a stack: its stack's chip says which, not its own - StackChip3D; one called by a name of its own says it) */}
          {/* (what goes under the chip - a list of results - in HTML of its own, below the chip WebGL draws, as far down as it is
              tall now: its controls not yet drawn by WebGL. What holds it lies from the chip's middle on, over half of it, and takes no
              press: the list alone does) */}
          {lists.length > 0 && (
            <PageHtml zIndexRange={chip.raised ? CHIP_RAISED_Z : [30, 20]} style={{ pointerEvents: "none" }}>
              <div className="meno-control-chip flex flex-col items-center" style={{ transform: `translate(-50%, ${pagePx(FRAMES_CHIP_GAP + chip.heightPx)})` }}>
                <div className="relative flex flex-col items-center" style={{ ...SIZED_TOP, pointerEvents: "auto" }}>
                  {lists.map(({ key, item, leaving }) => (
                    <div key={key} data-leaving={leaving || undefined} inert={leaving} className={leaving ? "meno-fade-out pointer-events-none absolute top-0" : undefined}>
                      {item}
                    </div>
                  ))}
                </div>
              </div>
            </PageHtml>
          )}
        </group>
      )}
      {/* (how large it is shown, while it is not at its true size - while it is hovered or selected, or its mark is in use) */}
      {magnifiedOf(m) !== 1 && props.onMagnify && !props.rising && (
        <group ref={magAnchor}>
          <PageHtml zIndexRange={[35, 25]}>
            {/* (after its notes' sign, where it has one: the two in one row, the sign first - utils/cornerMarks) */}
            <div
              style={{
                transform: magnifiedMarkShift(markShown && !props.rising),
                transition: `opacity 150ms var(--ease-meno), transform ${DURATION.base * 1000}ms var(--ease-meno)`,
                opacity: lit || selected || magMarkActive ? 1 : 0,
                pointerEvents: lit || selected || magMarkActive ? "auto" : "none",
              }}
            >
              <MagnifiedMark k={magnifiedOf(m)} onSet={props.onMagnify} onActive={setMagMarkActive} />
            </div>
          </PageHtml>
        </group>
      )}
      {/* (what it says of itself: one mark beside it while it says anything, its words while the mark is pointed at, its menu
          as it is right-clicked) */}
      {markShown && !props.rising && (
        <group ref={markAnchor}>
          <NotesMark3D notes={says.warnings} info={says.info} inRow={magnifiedOf(m) !== 1 && !!props.onMagnify} onMenu={props.onMenu} onPress={props.offered?.length && says.warnings.includes(ORDERS_MARK) ? props.onOrders : undefined} />
        </group>
      )}
    </group>
    </group>
  );
}

function same(a: Record<number, string>, b: Record<number, string>): boolean {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[Number(k)] === b[Number(k)]);
}

/**
 * An outline's material for a band of triangles: unlit, its surface pushed
 * out along its normals by `userData.grow` (page units) - drawn before the
 * band and under it, only a rim of it shows. With `each`, as much of that at
 * each corner as its `grown` says.
 */
function grownMaterial(stoodBack: { value: number }, each = false): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 1, depthWrite: false, toneMapped: false });
  const grow = { value: 0 };
  mat.userData.grow = grow;
  menoShader(mat, each ? "grown-each" : "grown", (shader) => {
    shader.uniforms.grow = grow;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nuniform float grow;${each ? "\nattribute float grown;" : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\ntransformed += normalize(normal) * grow${each ? " * grown" : ""};`);
    withStoodBack(shader, stoodBack);
  });
  return mat;
}

/** A geometry given a ribbon's triangles: in place where it holds as many already, so nothing is made anew as the ribbon moves. */
function fillGeometry(g: THREE.BufferGeometry, m: { positions: Float32Array; normals: Float32Array; colours: Float32Array; indices: Uint32Array }) {
  const set = (name: string, data: Float32Array) => {
    const a = g.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (a && a.array.length === data.length) {
      (a.array as Float32Array).set(data);
      a.needsUpdate = true;
    } else g.setAttribute(name, new THREE.BufferAttribute(data, 3));
  };
  set("position", m.positions);
  set("normal", m.normals);
  set("color", m.colours);
  const index = g.getIndex();
  if (index && index.array.length === m.indices.length) {
    (index.array as Uint32Array).set(m.indices);
    index.needsUpdate = true;
  } else g.setIndex(new THREE.BufferAttribute(m.indices, 1));
  g.computeBoundingSphere();
}

const mtx = new THREE.Matrix4();
const colour = new THREE.Color();
const fadeCentre = new THREE.Vector3();

/**
 * Drawn again only where its own props have changed (utils/moleculeHandlers
 * `sameMoleculeProps`): the set of molecules drawn again for one of them -
 * a frame chosen, a set laid out - leaves the rest as they are. Its
 * handlers are kept the same for it (`moleculeHandlers`) so that they do
 * not count as a change.
 */
export default memo(Molecule3DView, sameMoleculeProps);
