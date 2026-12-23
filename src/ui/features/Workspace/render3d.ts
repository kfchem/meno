import * as THREE from "three";
import { atomColour, ballCircles, bondRadiusOf, KEY_LIGHT_FROM, linedBall, LINE_LEAST_PX, lineWidth, type MoleculeLook, type Style3D } from "../../../lib/chem/style3d";
import { solidsBounds, type MeasureMark, type SolidMark } from "../../../lib/chem/layout2d";
import { plainSize, type SolidsPicture } from "../../../lib/chem/emf";
import { EYE_HEIGHT } from "./utils/page";
import { withCentres, bondLines, bondsAt, frameOf, heightOf, linesOf, lookOf, magnifiedOf, pictureMarks, solidOf, WORLD_PER_ANGSTROM } from "./utils/molecule3d";
import { outlineMaterial } from "./utils/outlineMaterial";
import { MEASURE_FAN_OPACITY, MEASURE_RADIUS, measureMarks, piecesOf } from "./utils/measure3d";
import { COLORS } from "../../theme/colors";
import { ribbonMesh } from "./utils/ribbon";
import { memberStyle } from "./utils/memberLook";
import { laidWith } from "./utils/superposition3d";
import { ALIKE } from "./utils/together3d";
import type { Carried3D, Molecule3D } from "./store/types";
import { backToFront } from "./utils/backToFront";
import { colourSurface, pictureSurface, SURFACE_OPACITY, surfaceGeometry, surfaceMaterial, surfaceOpacity } from "./utils/surfaceMesh";
import { atomGlyphsOf, glyphsWidth, NUMBER_HEIGHT_MOST_A, NUMBER_LEAST_PX, numberHeight, numberPlaces, numbersLeftOut as numbersLeftOutOf, numbersShownOn } from "./utils/atomNumbers";
import { JOINT_NUMBER_A, jointNumbersMesh, jointUniforms, setJointAttributes } from "./utils/jointNumbers";
import { OCCLUSION_DIRECT, occludedMaterial, setAtomOcclusion, setBondOcclusion } from "./utils/occlusionMaterial";
import { occlusionNow, packLines } from "./utils/occlusions";
import { breath } from "./utils/breath";
import { watchShaderErrors } from "./utils/menoShader";
import { bentStickGeometry, stickBends } from "./utils/stickBend";
import { fitShadow, lightBoxOf } from "./utils/shadows3d";
import { ScreenShade, shadeMarginPx, shadeWith } from "./utils/screenShade";
import { ValueChipsGl } from "./pageGl/valueChips";
import { valueChipReach } from "./pageGl/valueChip";

/** How smooth a ball and a stick are in a picture: finer than on the canvas, a picture being looked at closely - a ball finer still where it is large in it (`ballSegmentsFor`). */
const BALL_SEGMENTS = 48;
const BOND_SEGMENTS = 16;
/** The shadow map a picture's molecule casts its shadow in, in texels a side: finer than the canvas's, for print. */
const PICTURE_SHADOW_MAP = 4096;
/** How far a ball's outline in a picture may stray from a circle, in pixels: too little to see. */
const OUTLINE_PX = 0.15;
/** The most segments round a ball, and the most triangles a picture's balls come to, all told, before they are drawn coarser. */
const MOST_SEGMENTS = 256;
const MOST_TRIANGLES = 20_000_000;

/**
 * How many segments round a ball in a picture, its largest ball
 * `radiusPx` pixels across its radius, `atoms` of them: enough that its
 * outline - and where two balls cut each other - strays from a circle by
 * under `OUTLINE_PX` (at 1200 dpi a ball can be hundreds of pixels across,
 * and a 48-sided one shows its sides), at least `BALL_SEGMENTS`, and no
 * more than keeps them all within `MOST_TRIANGLES`.
 */
export function ballSegmentsFor(radiusPx: number, atoms: number): number {
  const fine = radiusPx > OUTLINE_PX ? Math.PI / Math.acos(1 - OUTLINE_PX / radiusPx) : 0;
  // (a ball of n segments round and n / 2 from pole to pole is n * n triangles)
  const budget = Math.sqrt(MOST_TRIANGLES / Math.max(atoms, 1));
  const n = Math.ceil(Math.min(fine, budget, MOST_SEGMENTS) / 2) * 2;
  return Math.max(BALL_SEGMENTS, n);
}

type Bounds = { min: { x: number; y: number }; max: { x: number; y: number } };

/**
 * How far a molecule in 3D reaches in a picture, seen straight from above:
 * its balls and sticks (`marks`, its `pictureMarks`, where they are made
 * already) and the surface it shows - none where it draws nothing.
 */
export function solidReach(m: Carried3D, style: Style3D, marks?: readonly SolidMark[]): Bounds | null {
  return unionOf(solidsBounds(marks ?? pictureMarks(m, style)), pictureSurface(m, style)?.bounds ?? null);
}

/** Two boxes as one, either of which may be none. */
function unionOf(a: Bounds | null, b: Bounds | null): Bounds | null {
  if (!a || !b) return a ?? b;
  return { min: { x: Math.min(a.min.x, b.min.x), y: Math.min(a.min.y, b.min.y) }, max: { x: Math.max(a.max.x, b.max.x), y: Math.max(a.max.y, b.max.y) } };
}

/**
 * The most pixels a picture's molecule is drawn in at once, either way:
 * past it, in tiles, each its part of the view, however large the picture
 * - a GPU's canvas has its limits, and quietly draws a smaller picture past
 * them.
 */
const TILE = 2048;

/** A picture `w` by `h` pixels cut into tiles at most `most` pixels either way: each its place and size, left to right, top to bottom. */
export function tilesOf(w: number, h: number, most: number): { x: number; y: number; w: number; h: number }[] {
  const out: { x: number; y: number; w: number; h: number }[] = [];
  for (let y = 0; y < h; y += most) for (let x = 0; x < w; x += most) out.push({ x, y, w: Math.min(most, w - x), h: Math.min(most, h - y) });
  return out;
}

/**
 * Molecules in 3D drawn as the canvas draws them - lit, in depth, so that
 * where balls run into one another only what is nearer shows, their
 * hollows shaded and casting the key light's shadow on themselves
 * (utils/occlusion3d, utils/shadows3d; with every ball and stick, not the
 * canvas's coarse ones), their measurements' lines and fans among them, and
 * the surface each shows (an orbital's, a density's), seen through,
 * farthest first - for a picture: each seen as the canvas sees it, straight from above - or, given
 * `eyeHeight`, in perspective from that far straight above its centre - as
 * a picture lays them out (utils/molecule3d's pictureMarks), on a canvas
 * covering where they all reach on the page, `pxPerWorld` pixels to the
 * page's unit, transparent round them - each drawn in tiles at most `tile`
 * pixels either way where it is larger. Null where there are none, or no
 * WebGL to draw them with. A style's lines - round its balls and sticks,
 * and on its balls - are as wide as the style sets them in ångströms, in
 * proportion to the molecule at any size, never thinner than its least
 * pixels, `cssPx` of the picture's to one of the screen's (a picture at
 * 300 dpi, 300 / 96); what lies further
 * back fades toward white, the page's colour, as on the canvas.
 */
/**
 * How a picture's context holds its drawing: clear round the molecules,
 * smoothed, kept to be read - and its colours premultiplied by their alpha,
 * which is how a smoothed edge leaves the GPU (a pixel half covered by a ball
 * holds half its colour and half its alpha) and how a surface seen through is
 * blended. Read as colours not premultiplied, every edge came out darker than
 * what it is the edge of: a grey line round a light atom on a white slide, one
 * pixel of the picture wide - so the wider, the lower the picture's resolution.
 */
export const PICTURE_CONTEXT = { alpha: true, antialias: true, preserveDrawingBuffer: true, premultipliedAlpha: true } as const;

/** A renderer as a picture is drawn with: its own context, its drawing kept to be read. */
export function pictureRenderer(): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ ...PICTURE_CONTEXT });
  watchShaderErrors(renderer);
  return renderer;
}

export function rendered3d(
  ms: readonly Carried3D[],
  style: Style3D,
  pxPerWorld: number,
  eyeHeight?: number,
  tile = TILE,
  cssPx = 1,
  // (a renderer to draw with, kept by whoever gives it - many small pictures one after another, say: each a context of
  // its own, the browser takes the oldest live ones away; else one made for this picture and let go after it)
  using?: THREE.WebGLRenderer,
  // (how far each reaches, seen straight from above - `solidReach` - where the picture's layout has it already)
  reach?: readonly (Bounds | null)[],
): Rendered3D | null {
  return ranThrough(renderSteps(ms, style, pxPerWorld, eyeHeight, tile, cssPx, using, reach));
}

/** Molecules in 3D drawn for a picture (`rendered3d`): the canvas, where on the page it goes, and the atom numbers it left out. */
type Rendered3D = { canvas: HTMLCanvasElement; bounds: Bounds; numbersLeftOut: number };

/**
 * A step of drawing a picture: nothing - a moment for the page - or what is
 * to be waited for before the next (its values' letters set).
 */
type Step = void | Promise<unknown>;

/** `steps` run through at once, with no pause between them - nothing waited for. */
function ranThrough<T>(steps: Generator<Step, T, void>): T {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/**
 * `steps` run a step at a time, the page given a turn between them - its
 * drawing, a key pressed; none (null), what it made let go, once `stale`
 * says the picture is no longer wanted.
 */
export async function steppedThrough<T>(steps: Generator<Step, T, void>, stale?: () => boolean): Promise<T | null> {
  try {
    let step = steps.next();
    while (!step.done) {
      await (step.value ?? breath());
      if (stale?.()) {
        steps.return(null as T);
        return null;
      }
      step = steps.next();
    }
    return step.value;
  } catch (e) {
    steps.return(null as T);
    throw e;
  }
}

/** What a molecule is seen from above of: its middle - structures superposed, the first of them: one body. */
const overOf = (ms: readonly Carried3D[], m: Carried3D): Carried3D["at"] => (laidWith(ms, m)[0] ?? m).at;

/**
 * What a picture draws in one scene each, one over another: a molecule - or structures superposed, which go through each other as they
 * do on the page (docs/WORKSPACE.md, *Superposition*). Told apart by paleness, all but the first are one scene behind it, set down at
 * their `strength`: as the page draws them, each seen through once, what lies nearest of them.
 */
export function bodiesOf<E extends { m: Carried3D; bounds: Bounds }>(each: readonly E[], ms: readonly Carried3D[]): { of: E[]; over: Carried3D["at"]; bounds: Bounds; strength: number }[] {
  const one = (of: E[], over: Carried3D["at"], strength = 1) => ({ of, over, strength, bounds: of.map((e) => e.bounds).reduce((a, b) => unionOf(a, b)!) });
  const done = new Set<E>();
  return each.flatMap((e) => {
    if (done.has(e)) return [];
    const laid = laidWith(ms, e.m);
    const of = each.filter((x) => x === e || laid.includes(x.m));
    of.forEach((x) => done.add(x));
    const over = overOf(ms, e.m);
    if (!laid.length || !e.m.superposed!.pale) return [one(of, over)];
    const first = of.filter((x) => x.m === laid[0]);
    const others = of.filter((x) => x.m !== laid[0]);
    return [...(others.length ? [one(others, over, ALIKE)] : []), ...(first.length ? [one(first, over)] : [])];
  });
}

/** `rendered3d`, a step at a time (`steppedThrough`): what it gives the page between steps, and when it stops. */
function* renderSteps(
  ms: readonly Carried3D[],
  style: Style3D,
  pxPerWorld: number,
  eyeHeight: number | undefined,
  tile: number,
  cssPx: number,
  using: THREE.WebGLRenderer | undefined,
  reach: readonly (Bounds | null)[] | undefined,
  // (the measurements' values over them, chips - lib/chem/layout2d `MeasureMark`)
  values: readonly MeasureMark[] = [],
): Generator<Step, Rendered3D | null, void> {
  if (typeof document === "undefined" || !ms.length) return null;
  const eyeOver = (m: Carried3D) => (eyeHeight == null ? undefined : { x: overOf(ms, m).x, y: overOf(ms, m).y, z: eyeHeight });
  // (each as far as it reaches: its atoms, and the surface it shows - as the layout found it, where it is given)
  const given = eyeHeight == null && reach?.length === ms.length ? reach : null;
  const each = ms
    .map((m, i) => {
      const surface = pictureSurface(m, style, eyeOver(m));
      return { m, surface, bounds: given ? given[i] : unionOf(solidsBounds(pictureMarks(m, style, eyeOver(m))), surface?.bounds ?? null) };
    })
    .filter((e): e is typeof e & { bounds: Bounds } => !!e.bounds);
  if (!each.length) return null;
  // (and the values over them, with their shadows)
  const reachOfChip = valueChipReach();
  const chipBounds = values.map((v) => ({
    min: { x: v.label.x - v.chip!.w / 2 - reachOfChip, y: v.label.y - v.chip!.h / 2 - reachOfChip },
    max: { x: v.label.x + v.chip!.w / 2 + reachOfChip, y: v.label.y + v.chip!.h / 2 + reachOfChip },
  }));
  const all = [...each.map((e) => e.bounds), ...chipBounds];
  const bounds: Bounds = {
    min: { x: Math.min(...all.map((b) => b.min.x)), y: Math.min(...all.map((b) => b.min.y)) },
    max: { x: Math.max(...all.map((b) => b.max.x)), y: Math.max(...all.map((b) => b.max.y)) },
  };
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.ceil((bounds.max.x - bounds.min.x) * pxPerWorld));
  out.height = Math.max(1, Math.ceil((bounds.max.y - bounds.min.y) * pxPerWorld));
  const ctx = out.getContext("2d");
  if (!ctx) return null;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = using ?? pictureRenderer();
  } catch {
    return null;
  }
  // (as the canvas draws: its tone mapping and its colours)
  renderer.setPixelRatio(1);
  // (no larger than this GPU draws)
  const gl = renderer.getContext();
  const dims = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array | null;
  const most = Math.max(1, Math.min(tile, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || tile, dims?.[0] || tile, dims?.[1] || tile));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = style.shadows > 0;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // (cast once for each molecule, not again for each of its tiles: every tile the same shadow)
  renderer.shadowMap.autoUpdate = false;
  const made: { dispose(): void }[] = [];
  // (a measurement's lines and fan as the canvas's: unlit, in its blue)
  const measureLine = new THREE.MeshBasicMaterial({ color: COLORS.highlight, toneMapped: false });
  const measureFan = new THREE.MeshBasicMaterial({
    color: COLORS.highlight,
    transparent: true,
    opacity: MEASURE_FAN_OPACITY,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const fans: THREE.BufferGeometry[] = [];
  const ribbons: THREE.BufferGeometry[] = [];
  const ribbonMats: THREE.Material[] = [];
  const surfaces: THREE.BufferGeometry[] = [];
  const surfaceMat = surfaceMaterial(SURFACE_OPACITY);
  // (one coloured by another grid - NCI's - not seen through, as the canvas draws it)
  const colouredMat = surfaceMaterial(surfaceOpacity(true));
  const stickOfMeasures = new THREE.CylinderGeometry(1, 1, 1, BOND_SEGMENTS);
  const up = new THREE.Vector3(0, 1, 0);
  const mtx = new THREE.Matrix4();
  const colour = new THREE.Color();
  // (the atom numbers shown that this picture leaves out, too small in it to read, or with no room on their balls: said, never dropped unsaid)
  let numbersLeftOut = 0;
  try {
    // (a moment for the page, the renderer made)
    yield;
    for (const { of, over, bounds: b, strength } of bodiesOf(each, ms)) {
      const w = Math.max(1, Math.round((b.max.x - b.min.x) * pxPerWorld));
      const h = Math.max(1, Math.round((b.max.y - b.min.y) * pxPerWorld));
      const scene = new THREE.Scene();
      scene.add(new THREE.AmbientLight(0xffffff, style.ambientLight));
      const key = new THREE.DirectionalLight(0xffffff, style.keyLight);
      key.position.set(...(KEY_LIGHT_FROM as [number, number, number]));
      scene.add(key, key.target);
      // (its meshes, and those superposed with it: one scene, each in depth among the others)
      const stood: { group: THREE.Group; atomsMesh: THREE.InstancedMesh; drawn: MoleculeLook }[] = [];
      for (const { m, surface } of of) {
        // the molecule, about its centre, as high as it stands and turned as it is
        const molecule = { ...m, id: 0 } as Molecule3D;
        const solid = solidOf(molecule, style);
        const look = lookOf(molecule);
        // (one of several superposed: in its own colour - utils/memberLook)
        const own = memberStyle(style, m);
        const drawn = own[look];
        const places = solid.frames[frameOf(solid, m.frame)];
        const radii = solid.radii[look];
        // (as smooth as it is large in the picture)
        const segments = ballSegmentsFor(radii.reduce((most, r) => Math.max(most, r), 0) * pxPerWorld, m.atoms.length);
        // (an atom its look leaves out is not drawn, nor a bond to it)
        const left = solid.hidden[look];
        const group = new THREE.Group();
        group.position.set(m.at.x - over.x, m.at.y - over.y, heightOf(molecule, solid, look));
        if (m.turn) group.quaternion.set(...m.turn);
        // (as large as it is shown: docs/WORKSPACE.md, *Magnified display*)
        const mag = magnifiedOf(molecule);
        group.scale.setScalar(mag);
        // its atoms, one ball each (none, for one its look leaves out), and
        // its bonds - those the frame shown has, where they go frame by frame -
        // their hollows shaded as the canvas shades them
        // (and its sticks to ring centres: withCentres)
        const bonds = drawn.atoms !== "space" ? withCentres(molecule, bondsAt(molecule, frameOf(solid, m.frame))).filter((b) => !left[b.a1] && !left[b.a2]) : [];
        const lines = bondLines({ ...molecule, bonds }, places, bondRadiusOf(drawn) * WORLD_PER_ANGSTROM, solid.ends[look], drawn.multipleBonds === "one");
        const occlusion = drawn.occlusion > 0 ? occlusionNow(places, radii, packLines(lines)) : null;
        const finish = { roughness: drawn.roughness, metalness: drawn.metalness };
        const ball = new THREE.SphereGeometry(1, segments, segments / 2);
        const atomsMat = new THREE.MeshStandardMaterial(finish);
        const ao = occludedMaterial(atomsMat, "atoms");
        const atomsMesh = new THREE.InstancedMesh(ball, atomsMat, m.atoms.length);
        made.push(ball, atomsMat);
        m.atoms.forEach((a, i) => {
          const r = left[i] ? 0 : radii[i];
          atomsMesh.setMatrixAt(i, mtx.makeScale(r, r, r).setPosition(places[3 * i], places[3 * i + 1], places[3 * i + 2]));
          atomsMesh.setColorAt(i, colour.set(atomColour(a.el, drawn)));
        });
        // (lines on its balls, where its style draws them)
        ball.setAttribute("ballLined", new THREE.InstancedBufferAttribute(Float32Array.from(m.atoms, (a) => (linedBall(a.el, drawn) ? 1 : 0)), 1));
        const circles = ballCircles(drawn);
        ao.lines.amount.value.set(circles >= 2 ? 1 : 0, circles >= 2 ? 1 : 0, circles >= 3 ? 1 : 0);
        // (in the balls' own units, the least as many of the picture's pixels as the canvas's, `cssPx` to one)
        ao.lines.width.value = drawn.ballLinesWidth * WORLD_PER_ANGSTROM;
        ao.lines.least.value = LINE_LEAST_PX * cssPx;
        ao.lines.colour.value.set(drawn.ballLinesColor).convertLinearToSRGB();
        if (occlusion) {
          setAtomOcclusion(ball, occlusion.atoms);
          ao.strength.value = drawn.occlusionBy === "atoms" ? drawn.occlusion : 0;
          ao.direct.value = OCCLUSION_DIRECT;
        }
        atomsMesh.castShadow = atomsMesh.receiveShadow = strength === 1;
        group.add(atomsMesh);
        // (the numbers shown on its atoms, as the canvas draws them - utils/atomNumbers - each in the part of its ball seen from above;
        // Sticks, where the sticks meet: utils/jointNumbers)
        if (m.atomNumbers && drawn.atoms === "sticks") {
          const nums = atomGlyphsOf(molecule, m.atomNumbers.kind, frameOf(solid, m.frame));
          const on = numbersShownOn(molecule);
          const joints = jointNumbersMesh(m.atoms.length);
          const inks = new Float32Array(3 * m.atoms.length);
          m.atoms.forEach((a, i) => {
            joints.setMatrixAt(i, mtx.makeTranslation(places[3 * i], places[3 * i + 1], places[3 * i + 2]));
            colour.set(atomColour(a.el, drawn)).toArray(inks, 3 * i);
          });
          joints.instanceMatrix.needsUpdate = true;
          setJointAttributes(joints, nums, Float32Array.from(m.atoms, (_, i) => (on[i] && !left[i] ? 1 : 0)), inks);
          const ju = jointUniforms(joints);
          ju.pxPer.value = pxPerWorld;
          ju.height.value = JOINT_NUMBER_A * WORLD_PER_ANGSTROM;
          // (as the shader leaves them out: under three quarters of the least, in the picture's pixels, nothing is drawn)
          if (JOINT_NUMBER_A * WORLD_PER_ANGSTROM * mag * pxPerWorld * 0.7 < NUMBER_LEAST_PX * 0.75) numbersLeftOut += m.atoms.filter((_, i) => on[i] && !left[i] && glyphsWidth(nums[i]) > 0).length;
          // (in front of where the sticks meet, as on the canvas: past the sticks' own round ends)
          ju.lift.value = bondRadiusOf(drawn) * WORLD_PER_ANGSTROM * 1.2;
          ju.shown.value = 1;
          ju.least.value = NUMBER_LEAST_PX;
          made.push(joints.geometry, joints.material as THREE.Material);
          group.add(joints);
        } else if (m.atomNumbers) {
          const nums = atomGlyphsOf(molecule, m.atomNumbers.kind, frameOf(solid, m.frame));
          const on = numbersShownOn(molecule);
          const digits = Float32Array.from(nums, (v, i) => (on[i] ? glyphsWidth(v) : 0));
          group.updateMatrixWorld(true);
          const centres = new Float32Array(3 * m.atoms.length);
          const v = new THREE.Vector3();
          const rs = Float32Array.from(m.atoms, (_, i) => (left[i] ? 0 : radii[i]));
          m.atoms.forEach((_, i) => {
            v.set(places[3 * i], places[3 * i + 1], places[3 * i + 2]).applyMatrix4(group.matrixWorld);
            centres.set([v.x, v.y, v.z], 3 * i);
          });
          const heights = Float32Array.from(m.atoms, (_, i) => numberHeight(digits[i], rs[i] / WORLD_PER_ANGSTROM));
          const at = new Float32Array(3 * m.atoms.length);
          // (where they stand as the picture shows them: magnified as the molecule is - utils/molecule3d `magnifiedOf`)
          const seen = rs.map((r) => r * mag);
          numberPlaces(centres, seen, heights, digits, at, lines.length ? { bonds, r: bondRadiusOf(drawn) * WORLD_PER_ANGSTROM * mag } : null);
          // (those the shader leaves out, counted: utils/atomNumbers numbersLeftOut)
          numbersLeftOut += numbersLeftOutOf(heights, Float32Array.from(m.atoms, (_, i) => at[3 * i + 2]), Float32Array.from(seen, (r) => r * pxPerWorld), digits, NUMBER_LEAST_PX);
          ball.setAttribute("ballNumber", new THREE.InstancedBufferAttribute(nums, 1));
          ball.setAttribute("ballNumberPlace", new THREE.InstancedBufferAttribute(Float32Array.from({ length: 4 * m.atoms.length }, (_, k) => (k % 4 === 3 ? on[k >> 2] : at[3 * (k >> 2) + (k % 4)])), 4));
          ao.numbers.shown.value = 1;
          ao.numbers.pxPer.value = pxPerWorld;
          // (the least in the picture's own pixels, not the canvas's: drawn at its size in print, as the Sticks' are - a number is left out only where it would be too small to read in the picture itself)
          ao.numbers.least.value = NUMBER_LEAST_PX;
          ao.numbers.most.value = NUMBER_HEIGHT_MOST_A * WORLD_PER_ANGSTROM;
        }
        // the style's line round every ball and stick, and its depth fade (utils/outlineMaterial, occlusionMaterial)
        const fades = [ao.fade];
        const lined: { of: THREE.InstancedMesh; geometry: THREE.BufferGeometry }[] = [];
        if (drawn.outline > 0) lined.push({ of: atomsMesh, geometry: ball });
        if (lines.length) {
          const bondsMat = new THREE.MeshStandardMaterial({ ...finish, color: drawn.bondColor });
          const bo = occludedMaterial(bondsMat, "bonds");
          made.push(bondsMat);
          fades.push(bo.fade);
          // (each line's bond, for its ends' colours)
          const lineBond = bonds.flatMap((b) => Array<typeof b>(linesOf(b.order)).fill(b));
          // the straight sticks, and apart from them those that curve in to a lone atom (utils/stickBend) - drawn with the rings a curve needs
          const bent = lines.flatMap((l, k) => (l.bend ? [k] : []));
          const straight = bent.length ? lines.flatMap((l, k) => (l.bend ? [] : [k])) : lines.map((_, k) => k);
          for (const [which, stick] of [
            [straight, new THREE.CylinderGeometry(1, 1, 1, BOND_SEGMENTS)],
            [bent, bentStickGeometry(BOND_SEGMENTS)],
          ] as const) {
            if (!which.length) continue;
            // (those that bend, their own material - the straight ones' twin - so that straight sticks never pay for the bending)
            let mat = bondsMat;
            if (which === bent) {
              mat = bondsMat.clone();
              occludedMaterial(mat, "bonds", { bend: true, like: bo });
              made.push(mat);
            }
            const bondsMesh = new THREE.InstancedMesh(stick, mat, which.length);
            made.push(stick);
            if (drawn.outline > 0) lined.push({ of: bondsMesh, geometry: stick });
            // (each half in its atom's colour, where the style colours them so: its two ends')
            if (drawn.bondColouring === "byAtom") {
              const ends = [new Float32Array(3 * which.length), new Float32Array(3 * which.length)];
              which.forEach((k, j) => {
                colour.set(atomColour(m.atoms[lineBond[k].a1].el, drawn)).toArray(ends[0], 3 * j);
                colour.set(atomColour(m.atoms[lineBond[k].a2].el, drawn)).toArray(ends[1], 3 * j);
              });
              stick.setAttribute("bondEndA", new THREE.InstancedBufferAttribute(ends[0], 3));
              stick.setAttribute("bondEndB", new THREE.InstancedBufferAttribute(ends[1], 3));
              bo.byAtom.value = 1;
            }
            which.forEach((k, j) => {
              const line = lines[k];
              const along = line.b.clone().sub(line.a);
              const length = along.length();
              const way = length > 1e-9 ? along.divideScalar(length) : up;
              const at = line.a.clone().add(line.b).multiplyScalar(0.5);
              bondsMesh.setMatrixAt(j, mtx.compose(at, new THREE.Quaternion().setFromUnitVectors(up, way), new THREE.Vector3(line.r, length, line.r)));
            });
            if (which === bent) stick.setAttribute("stickBend", new THREE.InstancedBufferAttribute(stickBends(which.map((k) => lines[k])), 4));
            if (occlusion) setBondOcclusion(stick, Float32Array.from(which.flatMap((k) => [occlusion.bonds[2 * k], occlusion.bonds[2 * k + 1]])));
            bondsMesh.castShadow = bondsMesh.receiveShadow = strength === 1;
            group.add(bondsMesh);
          }
          if (occlusion) {
            bo.strength.value = drawn.occlusionBy === "atoms" ? drawn.occlusion : 0;
            bo.direct.value = OCCLUSION_DIRECT;
          }
        }
        for (const { of, geometry } of lined) {
          const o = outlineMaterial(of.geometry.getAttribute("stickBend") !== undefined);
          const mesh = new THREE.InstancedMesh(geometry, o.material, of.count);
          mesh.instanceMatrix = of.instanceMatrix;
          o.width.value = lineWidth(drawn.outline, WORLD_PER_ANGSTROM * mag, cssPx / pxPerWorld);
          o.material.color.set(drawn.outlineColor);
          fades.push(o.fade);
          made.push(o.material);
          group.add(mesh);
        }
        // (the molecule's front and back in the camera's depth: it seen from EYE_HEIGHT - or eyeHeight - above, standing as high as it does)
        const reach = solid.reach[look] * mag;
        const centre = group.position.z - (eyeHeight ?? EYE_HEIGHT);
        for (const u of fades) {
          u.fadeNear.value = centre + reach;
          u.fadeFar.value = centre - reach;
          u.fadeAmount.value = drawn.depthFade;
        }
        // its chains as ribbons, where its look draws them so
        if (solid.ribbons[look] && m.biopolymer) {
          const { runs, through } = solid.bands[look];
          const made = ribbonMesh(places, runs, m.biopolymer, own.ribbonColours, 1, WORLD_PER_ANGSTROM, through);
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute("position", new THREE.BufferAttribute(made.positions, 3));
          geometry.setAttribute("normal", new THREE.BufferAttribute(made.normals, 3));
          geometry.setAttribute("color", new THREE.BufferAttribute(made.colours, 3));
          geometry.setIndex(new THREE.BufferAttribute(made.indices, 1));
          ribbons.push(geometry);
          const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: drawn.roughness, metalness: drawn.metalness });
          ribbonMats.push(mat);
          group.add(new THREE.Mesh(geometry, mat));
        }
        // the surface it shows, as the canvas draws it: its phases one mesh,
        // seen through, its triangles farthest first as the picture sees them
        if (surface) {
          const { geometry, split, coloured } = surfaceGeometry(surface.plus, surface.minus);
          colourSurface(geometry, split, style.surfacePlus, style.surfaceMinus);
          const way = new THREE.Vector3(0, 0, -1).applyQuaternion(group.quaternion.clone().invert());
          backToFront(geometry.getAttribute("position").array as Float32Array, [way.x, way.y, way.z], geometry.getIndex()!.array as Uint32Array);
          surfaces.push(geometry);
          const mesh = new THREE.Mesh(geometry, coloured ? colouredMat : surfaceMat);
          mesh.renderOrder = 1;
          group.add(mesh);
        }
        // its measurements, as the canvas draws them: lines - a distance's
        // dashed - and an angle's faint fan, in depth among its atoms, so that
        // a line running behind a ball is hidden by it
        for (const x of m.measures ?? []) {
          if (x.atoms.length < 2 || !x.atoms.every((i) => i >= 0 && i < m.atoms.length)) continue;
          const marks = measureMarks(places, x.atoms);
          const r = MEASURE_RADIUS * WORLD_PER_ANGSTROM;
          for (const [a, b] of piecesOf(marks)) {
            const along = b.clone().sub(a);
            const length = along.length();
            if (length < 1e-9) continue;
            const mesh = new THREE.Mesh(stickOfMeasures, measureLine);
            mesh.position.copy(a).add(b).multiplyScalar(0.5);
            mesh.quaternion.setFromUnitVectors(up, along.divideScalar(length));
            mesh.scale.set(r, length, r);
            group.add(mesh);
          }
          if (marks.fan.length) {
            const geometry = new THREE.BufferGeometry().setFromPoints(marks.fan);
            fans.push(geometry);
            group.add(new THREE.Mesh(geometry, measureFan));
          }
        }
        scene.add(group);
        stood.push({ group, atomsMesh, drawn });
      }
      // hollows shaded on the screen, where its look shades them so: as the
      // canvas does, at the picture's own resolution, each tile seeing a
      // margin round it (what shades its edge lies beyond it)
      const shade = stood.some(({ drawn }) => drawn.occlusionBy === "screen") ? new ScreenShade(scene, 0.5) : null;
      if (shade) {
        // (its balls, sticks and ribbons: not its measurements)
        for (const { group, drawn } of stood) {
          if (drawn.occlusionBy !== "screen") continue;
          for (const o of group.children) {
            const mesh = o as THREE.Mesh;
            if ((mesh as THREE.InstancedMesh).isInstancedMesh || ribbonMats.includes(mesh.material as THREE.Material)) shadeWith(mesh, () => drawn.occlusion);
          }
        }
        scene.add(shade.sheet);
        made.push(shade);
      }
      const margin = shade ? Math.min(shadeMarginPx(pxPerWorld), Math.floor(most / 4)) : 0;
      // the key light's shadow, fitted round it, as dark as the style has it
      if (style.shadows > 0 && strength === 1) {
        const box = lightBoxOf(
          stood.map(({ group, atomsMesh }) => {
            group.updateMatrixWorld(true);
            atomsMesh.computeBoundingSphere();
            return atomsMesh.boundingSphere!.clone().applyMatrix4(atomsMesh.matrixWorld);
          }),
        );
        if (box) {
          key.castShadow = true;
          key.shadow.mapSize.set(PICTURE_SHADOW_MAP, PICTURE_SHADOW_MAP);
          key.shadow.intensity = style.shadows;
          fitShadow(key, box);
          renderer.shadowMap.needsUpdate = true;
          made.push(key);
        }
      }
      // seen as the canvas sees it - straight from above, or in perspective
      // from eyeHeight above its centre - the view cut to where it reaches
      // on the page, and each tile to its part of that (from the top left)
      // (an orthographic camera as such, as the canvas's is: the light shows on a glossy ball as it does there)
      const ortho = eyeHeight == null ? new THREE.OrthographicCamera() : null;
      const camera = ortho ?? new THREE.Camera();
      const D = eyeHeight ?? EYE_HEIGHT;
      camera.position.set(0, 0, D);
      camera.updateMatrixWorld();
      // (in perspective, the view as it is on the near plane)
      const near = eyeHeight == null ? 0.1 : 1;
      const k = eyeHeight == null ? 1 : near / D;
      // (its scene made: a moment for the page; its programs made ready to draw with, and another)
      yield;
      renderer.compile(scene, camera);
      yield;
      const view = { left: (b.min.x - over.x) * k, right: (b.max.x - over.x) * k, top: (b.max.y - over.y) * k, bottom: (b.min.y - over.y) * k };
      const x0 = Math.round((b.min.x - bounds.min.x) * pxPerWorld);
      const y0 = Math.round((bounds.max.y - b.max.y) * pxPerWorld);
      for (const t of tilesOf(w, h, most - 2 * margin)) {
        // (with its margin, which is drawn but not kept)
        const left = view.left + ((view.right - view.left) * (t.x - margin)) / w;
        const right = view.left + ((view.right - view.left) * (t.x + t.w + margin)) / w;
        const top = view.top - ((view.top - view.bottom) * (t.y - margin)) / h;
        const bottom = view.top - ((view.top - view.bottom) * (t.y + t.h + margin)) / h;
        if (ortho) {
          Object.assign(ortho, { left, right, top, bottom, near, far: 2 * EYE_HEIGHT });
          ortho.updateProjectionMatrix();
        } else {
          camera.projectionMatrix.makePerspective(left, right, top, bottom, near, D * 2);
          camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        }
        const tw = t.w + 2 * margin;
        const th = t.h + 2 * margin;
        renderer.setSize(tw, th, false);
        shade?.update(renderer, camera, tw, th, true);
        renderer.render(scene, camera);
        ctx.globalAlpha = strength;
        ctx.drawImage(renderer.domElement, margin, margin, t.w, t.h, x0 + t.x, y0 + t.y, t.w, t.h);
        ctx.globalAlpha = 1;
        // (a moment for the page after each tile: the last before what was made is let go)
        yield;
      }
    }
    // the measurements' values over them all, as the canvas draws them -
    // by the same WebGL (pageGl/valueChips) - each as large as on the page,
    // its lines as fine as this picture's pixels; once their letters are
    // set (none, where they cannot be: no picture of them without their values)
    if (values.length) {
      const chips = new ValueChipsGl(0);
      made.push(chips);
      chips.set(values.map((v, i) => ({ key: `value${i}`, x: v.label.x, y: v.label.y, text: v.text })));
      yield chips.settled();
      if (chips.setting()) return null;
      chips.view(pxPerWorld, 1);
      const scene = new THREE.Scene();
      scene.add(chips.root);
      const camera = new THREE.OrthographicCamera();
      camera.position.set(0, 0, EYE_HEIGHT);
      camera.updateMatrixWorld();
      for (const t of tilesOf(out.width, out.height, most)) {
        Object.assign(camera, {
          left: bounds.min.x + t.x / pxPerWorld,
          right: bounds.min.x + (t.x + t.w) / pxPerWorld,
          top: bounds.max.y - t.y / pxPerWorld,
          bottom: bounds.max.y - (t.y + t.h) / pxPerWorld,
          near: 0.1,
          far: 2 * EYE_HEIGHT,
        });
        camera.updateProjectionMatrix();
        renderer.setSize(t.w, t.h, false);
        renderer.render(scene, camera);
        ctx.drawImage(renderer.domElement, 0, 0, t.w, t.h, t.x, t.y, t.w, t.h);
        yield;
      }
    }
  } finally {
    for (const d of made) d.dispose();
    stickOfMeasures.dispose();
    measureLine.dispose();
    measureFan.dispose();
    for (const g of fans) g.dispose();
    for (const g of ribbons) g.dispose();
    for (const g of surfaces) g.dispose();
    surfaceMat.dispose();
    colouredMat.dispose();
    for (const mat of ribbonMats) mat.dispose();
    if (!using) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
  }
  return { canvas: out, bounds, numbersLeftOut };
}

/**
 * The most pixels a picture's molecules in 3D are drawn in, all told: past
 * it, at a lower resolution, to fit (as a copied picture is: ./picture's
 * MOST_PIXELS).
 */
const PICTURE_MOST_PIXELS = 48_000_000;

/** A picture's molecules in 3D drawn (`solidsDrawnInSteps`): the canvas, where on the page it goes, and its pixels to the page's unit. */
export type SolidsDrawn = { canvas: HTMLCanvasElement; bounds: Bounds; pxPerWorld: number };

/** A picture's layout, as far as its molecules in 3D are drawn from it: its zoom, their marks, and their measurements. */
type SolidsLayout = { zoom: number; solids?: Parameters<typeof solidsBounds>[0]; measures?: readonly MeasureMark[] };

/**
 * A picture's molecules in 3D (`ms`, laid out in `layout`) drawn as the
 * canvas draws them, their measurements' values over them, at `dpi` (a
 * copied picture's, as Settings says) - lower only where that would come to
 * more than `PICTURE_MOST_PIXELS` - and where on the page the drawing goes;
 * a step at a time, the page drawn between steps. Null where there are none
 * or no WebGL, or - what was made let go - once `stale` says the picture is
 * no longer wanted: a copy begun since.
 */
export async function solidsDrawnInSteps(
  ms: readonly Carried3D[],
  layout: SolidsLayout,
  style: Style3D,
  dpi = 300,
  // (how far each reaches, as the layout found it: `solidReach`)
  reach?: readonly (Bounds | null)[],
  stale?: () => boolean,
): Promise<SolidsDrawn | null> {
  const at = solidsScale(ms, layout, dpi);
  const values = (layout.measures ?? []).filter((v) => v.chip);
  return at && solidsGiven(await steppedThrough(renderSteps(ms, style, at.pxPerWorld, undefined, TILE, at.scale, undefined, reach, values), stale), at.pxPerWorld);
}

/** The pixels to the page's unit a picture's molecules in 3D are drawn at (`solidsDrawnInSteps`), and that to the screen's; none where there are none. */
function solidsScale(ms: readonly Carried3D[], layout: SolidsLayout, dpi: number) {
  const marks = solidsBounds(layout.solids ?? []);
  if (!marks || !ms.length) return null;
  const zoom = layout.zoom > 0 ? layout.zoom : 1;
  const area = Math.max((marks.max.x - marks.min.x) * zoom, 1) * Math.max((marks.max.y - marks.min.y) * zoom, 1);
  const scale = Math.min(dpi / 96, Math.sqrt(PICTURE_MOST_PIXELS / area));
  return { pxPerWorld: zoom * scale, scale };
}

/** What `solidsDrawnInSteps` gives of `drawn`, what is said of the numbers it left out said. */
function solidsGiven(drawn: Rendered3D | null, pxPerWorld: number): SolidsDrawn | null {
  if (!drawn) return null;
  // (atom numbers too small in the picture to read, or with no room on their balls, are left out of it: how many, said in Meno's log)
  if (drawn.numbersLeftOut > 0) console.warn(`Meno: a picture of molecules in 3D left out ${drawn.numbersLeftOut} of their atom numbers, too small to read in it or with no room on their balls.`);
  return { canvas: drawn.canvas, bounds: drawn.bounds, pxPerWorld };
}

/**
 * The molecules of `drawn` (`solidsDrawnInSteps`) set on `layout` as an image,
 * for its SVG and anything drawn from that, and given as that image's PNG.
 * (Written and spelled out by the browser, not here a letter at a time: a
 * large picture's is megabytes, and held the page up.)
 */
export async function solidsImageOn(
  drawn: { canvas: HTMLCanvasElement; bounds: Bounds },
  layout: { solidsImage?: { href: string; bounds: Bounds } },
): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((done) => drawn.canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("the molecules in 3D could not be written as a PNG");
  const href = await new Promise<string>((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.onerror = () => failed(reader.error ?? new Error("the PNG could not be read"));
    reader.readAsDataURL(blob);
  });
  layout.solidsImage = { href, bounds: drawn.bounds };
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * The molecules of `drawn` as an EMF takes them: `png` (`solidsImageOn`),
 * and their pixels, for GDI - fewer of them where the EMF, holding `held`
 * bytes besides the picture, would come to too much (lib/chem/emf
 * `plainSize`).
 */
export function solidsPicture(drawn: { canvas: HTMLCanvasElement; bounds: Bounds }, png: Uint8Array, held: number): SolidsPicture {
  const { canvas, bounds } = drawn;
  const { width, height } = canvas;
  const rgbaSize = plainSize(width, height, held + png.length);
  let from = canvas;
  if (rgbaSize.width !== width || rgbaSize.height !== height) {
    from = document.createElement("canvas");
    from.width = rgbaSize.width;
    from.height = rgbaSize.height;
    const ctx = from.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, 0, rgbaSize.width, rgbaSize.height);
  }
  const rgba = from.getContext("2d")!.getImageData(0, 0, rgbaSize.width, rgbaSize.height).data;
  return { png, rgba, rgbaSize, width, height, bounds };
}
