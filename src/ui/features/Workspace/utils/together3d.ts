/**
 * A molecule's conformers - or its frames - drawn together
 * (docs/WORKSPACE.md, *Conformer sets*): which of them are drawn beside the
 * one shown, how strongly each, and where each one's balls and sticks are.
 * Every one is drawn as the molecule itself is - its balls, its sticks, its
 * hydrogens as its look has them - the one shown at full strength, the
 * others paler. Drawn by ../components/togetherLayer.
 */
import * as THREE from "three";
import { greatest } from "../../../../lib/chem/lists";
import { bondRadiusOf, type Style3D } from "../../../../lib/chem/style3d";
import type { Molecule3D } from "../store/types";
import { bondLines, WORLD_PER_ANGSTROM, type FrameBonds, type Look, type Solid } from "./molecule3d";
import { stickBends } from "./stickBend";

/** How strongly the others are drawn, the one shown being 1: the least likely, the likeliest, and each where nothing says which is likelier. */
export const FAINTEST = 0.22;
export const STRONGEST = 0.45;
export const ALIKE = 0.36;
/** How strongly the conformer of the largest share is drawn, not itself the one shown, where each is drawn in proportion to its share. */
export const LARGEST_SHARE = 0.6;

/**
 * How strongly each of `n` frames is drawn beside the one shown: by its
 * share (`weights`, by Boltzmann), the likeliest strongest and one a
 * hundredth as likely, or less, faintest - by the logarithm between, so
 * that a tenth as likely is halfway; all alike where there are no shares.
 * Never as strong as the one shown, nor so faint that it is not seen.
 *
 * `byShare`, asked for: each in proportion to its share, the largest share
 * of the set at `LARGEST_SHARE` - half that share, half as strong. With no
 * least strength: a share too small to be seen is not seen.
 */
export function strengthsOf(n: number, weights?: readonly number[], byShare = false): Float32Array {
  const out = new Float32Array(n).fill(ALIKE);
  if (!weights) return out;
  if (byShare) {
    const largest = greatest(weights);
    for (let i = 0; i < n; i++) out[i] = largest > 0 ? (LARGEST_SHARE * Math.max(0, weights[i] ?? 0)) / largest : 0;
    return out;
  }
  const most = Math.max(greatest(weights), 1e-12);
  for (let i = 0; i < n; i++) {
    const w = Math.min(1, Math.max(0, 1 + Math.log10(Math.max((weights[i] ?? 0) / most, 1e-6)) / 2));
    out[i] = FAINTEST + (STRONGEST - FAINTEST) * w;
  }
  return out;
}

/**
 * Which of `n` frames are drawn, at the most `most` of them, strongest
 * first: all of them, where there is room; else the likeliest - or, where
 * nothing says which is likelier, as many as there is room for, evenly from
 * the first to the last.
 */
export function framesDrawn(n: number, most: number, weights?: readonly number[]): number[] {
  const all = Array.from({ length: n }, (_, i) => i);
  if (weights) all.sort((a, b) => (weights[b] ?? 0) - (weights[a] ?? 0) || a - b);
  if (n <= most) return all;
  if (weights) return all.slice(0, most);
  if (most <= 1) return all.slice(0, Math.max(0, most));
  return Array.from({ length: most }, (_, k) => Math.round((k * (n - 1)) / (most - 1)));
}

/** What of a molecule each of its frames is drawn with: its atoms and its bonds' lines (straight, and those that curve in to a lone atom), by index. */
export type Parts = { atoms: Int32Array; straight: Int32Array; bent: Int32Array };

/**
 * The parts drawn: the atoms a look draws, and the lines between them. Of
 * both looks', and of those drawn already (`was`), so that going over from
 * one to the other finds each where it was - but where those are many more
 * (every atom of a chain drawn as a ribbon), of `look`'s alone.
 */
export function partsOf(solid: Solid, bonds: readonly { a1: number; a2: number }[], lineBond: readonly number[], bent: readonly number[] | null, look: Look, was?: Parts | null): Parts {
  const seen = (l: Look, i: number) => solid.radii[l][i] > 0;
  const n = solid.radii[look].length;
  const own: number[] = [];
  const either: number[] = [];
  const before = new Set(was?.atoms);
  for (let i = 0; i < n; i++) {
    if (seen(look, i)) own.push(i);
    if (seen("primary", i) || seen("secondary", i) || before.has(i)) either.push(i);
  }
  const both = either.length <= 2 * own.length;
  const kept = new Uint8Array(n);
  for (const i of both ? either : own) kept[i] = 1;
  const curves = new Set(bent ?? []);
  const straight: number[] = [];
  const curved: number[] = [];
  lineBond.forEach((b, k) => {
    const bond = bonds[b];
    if (!bond || !kept[bond.a1] || !kept[bond.a2]) return;
    (curves.has(k) ? curved : straight).push(k);
  });
  return { atoms: Int32Array.from(both ? either : own), straight: Int32Array.from(straight), bent: Int32Array.from(curved) };
}

/** How many triangles the others are drawn with at the most, all of them, in each of their two passes (./paleMaterial): what a graphics card draws well within a frame of the page. */
export const TRIANGLES_MOST = 1_500_000;
/** How many segments round a ball and a stick may have, most first; and how many rings along a stick that curves. */
const ROUND = [32, 24, 16, 12, 8] as const;
export const BENT_RINGS = 8;
/** Whether a stick so round has its ends closed. */
export const cappedAt = (s: number) => s > 8;
/** The triangles of one ball (a dome: ./paleMaterial `domeGeometry`), of one stick, of one that curves; and of its line round each, which a style's outline adds. */
const trianglesOf = {
  ball: (s: number) => s * (2 * Math.max(2, Math.round(s / 4)) - 1),
  rim: (s: number) => 2 * s * (s / 2 - 1),
  // (a coarse one without its two ends, which its balls cover)
  stick: (s: number) => (cappedAt(s) ? 4 : 2) * s,
  bent: (s: number) => 2 * s * (BENT_RINGS + 1),
};
/** How round a ball's line is, for how round the ball is. */
export const rimSegments = (ball: number) => Math.min(ball, 12);

/** How many triangles one frame is drawn with, its balls and sticks as round as `s`: its atoms and lines (`parts`), its line round them, and its ribbons' own (`ribbons`). */
export function trianglesPerFrame(parts: Parts, s: number, outlined: boolean, ribbons = 0): number {
  const ball = trianglesOf.ball(s) + (outlined ? trianglesOf.rim(rimSegments(s)) : 0);
  const sticks = parts.straight.length * trianglesOf.stick(s) + parts.bent.length * trianglesOf.bent(s);
  return parts.atoms.length * ball + sticks * (outlined ? 2 : 1) + ribbons;
}

/** How many frames may be drawn, each at its least round; and how round `n` of them are drawn. */
export function framesMost(parts: Parts, outlined: boolean, ribbons = 0): number {
  return Math.max(1, Math.floor(TRIANGLES_MOST / Math.max(1, trianglesPerFrame(parts, ROUND[ROUND.length - 1], outlined, ribbons))));
}
export function roundnessOf(parts: Parts, n: number, outlined: boolean, ribbons = 0): number {
  return ROUND.find((s) => n * trianglesPerFrame(parts, s, outlined, ribbons) <= TRIANGLES_MOST) ?? ROUND[ROUND.length - 1];
}

/** Where one frame's parts are: a matrix for each ball, straight stick and curving one, and how each of those curves (./stickBend). */
export type Laid = { balls: Float32Array; straight: Float32Array; bent: Float32Array; bends: Float32Array };

const UP = new THREE.Vector3(0, 1, 0);
const along = new THREE.Vector3();
const middle = new THREE.Vector3();
const size = new THREE.Vector3();
const turn = new THREE.Quaternion();
const matrix = new THREE.Matrix4();

/**
 * One frame laid out as `look` draws it, about its centre as the molecule's
 * own frames are: each atom's ball as large as the look has it, each bond's
 * lines as the molecule shown has them (`bondLines`) - none for a bond this
 * frame has not (`fb`), nor to an atom the look leaves out.
 */
export function laidFrame(o: { drawn: Molecule3D; solid: Solid; style: Style3D; look: Look; fb: FrameBonds | null; lineBond: readonly number[]; parts: Parts }, frame: number): Laid {
  const { solid, look, parts } = o;
  const p = solid.frames[frame];
  const radii = solid.radii[look];
  const balls = new Float32Array(16 * parts.atoms.length);
  parts.atoms.forEach((i, k) => {
    const r = radii[i];
    balls[16 * k] = balls[16 * k + 5] = balls[16 * k + 10] = r;
    balls[16 * k + 12] = p[3 * i];
    balls[16 * k + 13] = p[3 * i + 1];
    balls[16 * k + 14] = p[3 * i + 2];
    balls[16 * k + 15] = 1;
  });
  const straight = new Float32Array(16 * parts.straight.length);
  const bent = new Float32Array(16 * parts.bent.length);
  if (!parts.straight.length && !parts.bent.length) return { balls, straight, bent, bends: new Float32Array(0) };
  const r = bondRadiusOf(o.style[look]) * WORLD_PER_ANGSTROM;
  const lines = bondLines(o.drawn, p, r, solid.ends[look], o.style[look].multipleBonds === "one", { balls: (i) => radii[i] });
  const there = o.fb?.present[frame];
  const hidden = solid.hidden[look];
  const put = (out: Float32Array, k: number, line: number) => {
    const l = lines[line];
    const b = o.lineBond[line];
    const bond = o.drawn.bonds[b];
    if ((there && there[b] === 0) || hidden[bond.a1] || hidden[bond.a2]) l.r = 0;
    along.subVectors(l.b, l.a);
    const length = along.length();
    turn.setFromUnitVectors(UP, length > 1e-9 ? along.divideScalar(length) : UP);
    matrix.compose(middle.addVectors(l.a, l.b).multiplyScalar(0.5), turn, size.set(l.r, length, l.r)).toArray(out, 16 * k);
  };
  parts.straight.forEach((line, k) => put(straight, k, line));
  parts.bent.forEach((line, k) => put(bent, k, line));
  return { balls, straight, bent, bends: parts.bent.length ? stickBends(Array.from(parts.bent, (k) => lines[k])) : new Float32Array(0) };
}

/** Balls' or sticks' matrices with no thickness, where they are: what a conformer grows from as it joins the others, and goes to as it leaves. */
export function thinned(matrices: Float32Array, sticks: boolean): Float32Array {
  const out = Float32Array.from(matrices);
  for (let k = 0; k < out.length; k += 16) {
    for (const c of sticks ? [0, 8] : [0, 4, 8]) out[k + c] = out[k + c + 1] = out[k + c + 2] = 0;
  }
  return out;
}

/** A frame told from another by where its atoms are: the same, however many others have come before it in its set. */
export function frameKey(places: Float32Array): string {
  const n = places.length / 3;
  const at = (i: number) => `${places[3 * i]},${places[3 * i + 1]},${places[3 * i + 2]}`;
  return n ? [0, n >> 2, n >> 1, (3 * n) >> 2, n - 1].map(at).join(";") : "";
}
