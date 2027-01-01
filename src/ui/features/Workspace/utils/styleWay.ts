import * as THREE from "three";
import { bondRadiusOf, type MoleculeLook } from "../../../../lib/chem/style3d";

/**
 * What of a molecule's look in 3D is drawn as numbers, and gone over to as
 * they are where a style is chosen: how thick its sticks are, in ångströms,
 * how it takes the light, and the colours of its sticks, of the lines on its
 * balls and of the line round it (linear RGB). Its balls' sizes and its atoms' colours, one for
 * each atom, go over beside it (../components/Molecule3DView).
 */
export type LookDrawn = {
  readonly stick: number;
  readonly roughness: number;
  readonly metalness: number;
  readonly sticks: Rgb;
  readonly lines: Rgb;
  readonly outline: Rgb;
};
type Rgb = readonly [number, number, number];

const colour = new THREE.Color();
const rgb = (hex: string): Rgb => {
  colour.set(hex);
  return [colour.r, colour.g, colour.b];
};

const known = new WeakMap<MoleculeLook, LookDrawn>();
/** A look as a style has it. */
export function lookDrawn(look: MoleculeLook): LookDrawn {
  let drawn = known.get(look);
  if (!drawn) known.set(look, (drawn = { stick: bondRadiusOf(look), roughness: look.roughness, metalness: look.metalness, sticks: rgb(look.bondColor), lines: rgb(look.ballLinesColor), outline: rgb(look.outlineColor) }));
  return drawn;
}

const LEVELS = ["stick", "roughness", "metalness"] as const;
const COLOURS = ["sticks", "lines", "outline"] as const;
/** `now` a step nearer `to`, each number by `step`; `now` itself where none of them has changed. */
export function lookStepped(now: LookDrawn, to: LookDrawn, step: (v: number, to: number) => number): LookDrawn {
  if (now === to) return now;
  const all = (a: Rgb, b: Rgb): Rgb => [step(a[0], b[0]), step(a[1], b[1]), step(a[2], b[2])];
  const next: LookDrawn = { stick: step(now.stick, to.stick), roughness: step(now.roughness, to.roughness), metalness: step(now.metalness, to.metalness), sticks: all(now.sticks, to.sticks), lines: all(now.lines, to.lines), outline: all(now.outline, to.outline) };
  const same = LEVELS.every((k) => next[k] === now[k]) && COLOURS.every((k) => next[k].every((v, i) => v === now[k][i]));
  return same ? now : next;
}

/** A colour `f` of the way from one to another. */
export const mixed = (a: Rgb, b: Rgb, f: number): [number, number, number] => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];

/** The largest of many (by a loop: spread over a hundred thousand atoms, Math.max overruns the stack). */
export const largestOf = (r: ArrayLike<number>): number => {
  let most = 0;
  for (let i = 0; i < r.length; i++) if (r[i] > most) most = r[i];
  return most;
};
