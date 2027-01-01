/**
 * Two metals bound to each other with four ligands of one atom each and nothing else - octachlorodirhenate, [Re2Cl8]2- - drawn as the
 * symmetric thing it is (docs/LAYOUT-2D.md, *Two metals bound to each other*): the bond between them level, each metal's four bonds in one fan away
 * from the other metal, and the one fan the mirror image of the other. Laid out by growth, the first fan takes the room and the second what is left of it.
 *
 * Pure.
 */
import { byStructure } from "../../../../lib/layout/ranks";
import type { Layout2D, LayoutInput } from "../../../../lib/layout/engine";
import { isMetal, perceive } from "../../../../lib/layout/perceive";
import * as ownMath from "../../../../lib/ownMath";

/** Which way each of a metal's four bonds stands from the bond to the other metal, in degrees: the six of a metal with six bonds, less the two beside the other metal. */
const FAN = [90, 150, -150, -90];
/** How far each of the two is from their middle, in bonds, as of two metals that carboxylates hold (lib/layout/hapto): the line between them clear of both labels, and the ligands of the one of the other's. */
const HALF = 0.95;
/** How long its four bonds are: the metal's charge has room between two of them, and none is hidden between its two labels. */
const LONG = 1.25;

/** `laid` with each such pair of metals, a whole molecule by itself, drawn even, where the four of the one are the four of the other. */
export function metalPairEven(input: LayoutInput, laid: Layout2D): Layout2D {
  const pairs = input.bonds.filter(({ a, b }) => isMetal(input.atoms[a].el) && isMetal(input.atoms[b].el));
  if (!pairs.length || laid.wedges.length) return laid;
  const near = input.atoms.map(() => [] as number[]);
  for (const { a, b } of input.bonds) {
    near[a].push(b);
    near[b].push(a);
  }
  const x = [...laid.x];
  const y = [...laid.y];
  let done = false;
  let order: ((p: number, q: number) => number) | null = null;
  for (const { a, b } of pairs) {
    const [ofA, ofB] = [near[a].filter((v) => v !== b), near[b].filter((v) => v !== a)];
    if ([ofA, ofB].some((of) => of.length !== 4 || of.some((v) => near[v].length !== 1)) || [a, b, ...ofA, ...ofB].some((v) => laid.depth[v] != null)) continue;
    order ??= byStructure(perceive(input));
    const [p, q] = [ofA.sort(order), ofB.sort(order)];
    if (p.some((v, i) => input.atoms[v].el !== input.atoms[q[i]].el)) continue;
    // (which metal is on the left by the structure alone, so that one compound has one drawing)
    const [left, right] = order(a, b) <= 0 ? [{ m: a, of: p }, { m: b, of: q }] : [{ m: b, of: q }, { m: a, of: p }];
    const mid = { x: (x[a] + x[b]) / 2, y: (y[a] + y[b]) / 2 };
    for (const [{ m, of }, side] of [[left, -1], [right, 1]] as const) {
      [x[m], y[m]] = [mid.x + side * HALF, mid.y];
      of.forEach((v, i) => {
        const t = (FAN[i] * Math.PI) / 180;
        [x[v], y[v]] = [x[m] - side * LONG * ownMath.cos(t), y[m] + LONG * ownMath.sin(t)];
      });
    }
    done = true;
  }
  return done ? { ...laid, x, y } : laid;
}
