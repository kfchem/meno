import { describe, expect, it } from "vitest";
import { sameConfiguration, type DrawnAtom, type DrawnBond } from "../stereo/from2d";
import type { Tetrahedral } from "../stereo/types";
import { modelledCages } from "./cageModels";

type P3 = readonly [number, number, number];
type Solid = { at: readonly P3[]; hs: readonly number[]; bonds: readonly (readonly [number, number])[]; centres: readonly number[] };

/** A norbornane with an exo methyl, in space, a C-C bond one long: C1, C2 (the methyl's), C3, C4, C5, C6, C7 and the methyl. */
const METHYLNORBORNANE: Solid = {
  at: ([[1.12, 0, 0.33], [0.78, 1.24, -0.5], [-0.78, 1.24, -0.5], [-1.12, 0, 0.33], [-0.78, -1.24, -0.5], [0.78, -1.24, -0.5], [0, 0, 1.38], [1.33, 2.51, 0.16]] as P3[]).map(([x, y, z]) => [x / 1.54, y / 1.54, z / 1.54]),
  hs: [1, 1, 2, 1, 2, 2, 2, 3],
  bonds: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6], [6, 3], [1, 7]],
  centres: [0, 1, 3],
};

/** The solid turned: about the page's level line, then about its upright one, in degrees. */
const turned = (s: Solid, level: number, upright: number): Solid => {
  const [a, b] = [level, upright].map((d) => (d * Math.PI) / 180);
  return {
    ...s,
    at: s.at.map(([x, y, z]) => {
      const [v, w] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
      return [x * Math.cos(b) + w * Math.sin(b), v, w * Math.cos(b) - x * Math.sin(b)];
    }),
  };
};
const mirror = (s: Solid): Solid => ({ ...s, at: s.at.map(([x, y, z]) => [-x, y, z]) });

/** The solid seen from the front, with plain bonds, each broken where another passes in front of it; `gaps` false: none broken. */
function drawn(s: Solid, gaps = true): { atoms: DrawnAtom[]; bonds: DrawnBond[]; crossings: number } {
  let crossings = 0;
  const bonds = s.bonds.map(([a, b]): DrawnBond => {
    const behind = s.bonds.filter(([p, q]) => {
      if ([p, q].some((e) => e === a || e === b)) return false;
      const [A, B, P, Q] = [a, b, p, q].map((i) => s.at[i]);
      const den = (B[0] - A[0]) * (Q[1] - P[1]) - (B[1] - A[1]) * (Q[0] - P[0]);
      const t = ((P[0] - A[0]) * (Q[1] - P[1]) - (P[1] - A[1]) * (Q[0] - P[0])) / den;
      const u = ((P[0] - A[0]) * (B[1] - A[1]) - (P[1] - A[1]) * (B[0] - A[0])) / den;
      return t > 0 && t < 1 && u > 0 && u < 1 && A[2] + (B[2] - A[2]) * t < P[2] + (Q[2] - P[2]) * u;
    });
    crossings += behind.length;
    return { a, b, order: 1, ...(gaps && behind.length ? { behind } : {}) };
  });
  return { atoms: s.at.map(([x, y], i) => ({ x, y, el: "C", hs: s.hs[i] })), bonds, crossings };
}

/** How a centre of the solid points. */
function points(s: Solid, c: number): Tetrahedral {
  const near = s.bonds.flatMap(([a, b]) => (a === c ? [b] : b === c ? [a] : []));
  const [p, q, r] = near.map((n) => [0, 1, 2].map((k) => s.at[n][k] - s.at[c][k]));
  const volume = p[0] * (q[1] * r[2] - q[2] * r[1]) + p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0]);
  return { neighbours: [...near, -1], volume: volume > 0 ? 1 : -1 };
}

const read = ({ atoms, bonds }: { atoms: DrawnAtom[]; bonds: DrawnBond[] }, s: Solid, held: ReadonlyMap<number, Tetrahedral> = new Map(), partly?: (i: number) => boolean) => modelledCages(atoms, bonds, held, (i) => s.centres.includes(i) && !held.has(i), partly);
/** The views tried: those in which bonds cross. */
const VIEWS = [-75, -60, -45, 60, 75].flatMap((level) => [-35, -20, 20, 35].map((upright) => [level, upright] as const)).filter((v) => drawn(turned(METHYLNORBORNANE, ...v)).crossings);

describe("a cage's centres read by which of its bonds pass in front", () => {
  it("are those of the solid, whichever side it is seen from, and of its mirror image those of the mirror image; the depth the solid's", { timeout: 60_000 }, () => {
    expect(VIEWS.length).toBeGreaterThan(5);
    let all = 0;
    for (const view of VIEWS)
      for (const s of [turned(METHYLNORBORNANE, ...view), mirror(turned(METHYLNORBORNANE, ...view))]) {
        const got = read(drawn(s), s);
        for (const cage of got) {
          for (const [i, t] of cage.centres) expect(sameConfiguration(t, points(s, i)), `${view} C${i}`).toBe(true);
          all += cage.centres.size;
          // (nearest and farthest of the ring's atoms, as in the solid)
          const ring = [0, 1, 2, 3, 4, 5, 6];
          const by = (z: (i: number) => number) => ring.reduce((m, i) => (z(i) > z(m) ? i : m));
          const far = (i: number) => s.at[by((k) => s.at[k][2])][2] - s.at[i][2];
          expect(far(by((i) => cage.z.get(i)!)), `${view}`).toBeLessThan(0.5);
        }
      }
    // (most are read: a centre two models have either way round is not)
    expect(all / (2 * VIEWS.length * 3)).toBeGreaterThan(0.6);
  });

  it("are not read where no bond is broken, where one at the cage was not read, or where they have marks", () => {
    const s = turned(METHYLNORBORNANE, ...VIEWS[0]);
    expect(read(drawn(s), s).length).toBe(1);
    expect(read(drawn(s, false), s)).toEqual([]);
    expect(read(drawn(s), s, new Map(), (i) => i === 4)).toEqual([]);
    expect(read(drawn(s), s, new Map(s.centres.map((i) => [i, points(s, i)])))).toEqual([]);
  });

  it("are not read of a drawing no cage looks like: an atom far from where any model has it", () => {
    const s = turned(METHYLNORBORNANE, ...VIEWS[0]);
    const { atoms, bonds } = drawn(s);
    expect(read({ atoms: atoms.map((a, i) => (i === 4 ? { ...a, x: a.x + 1.6, y: a.y - 1.2 } : a)), bonds }, s)).toEqual([]);
  });

  it("are not read of a cage drawn flat, its rings regular, though a bond of it is broken where the bridge passes", () => {
    const [h, w] = [0.5, Math.sqrt(3) / 2];
    // (two regular rings sharing a bond, 0-1, and a bridge, 10, from one to the other over it)
    const at = [[0, h], [0, -h], [w, 1], [2 * w, h], [2 * w, -h], [w, -1], [-w, 1], [-2 * w, h], [-2 * w, -h], [-w, -1], [0.25, 0.1]];
    const hs = [1, 1, 1, 2, 2, 2, 2, 2, 2, 1, 2];
    const lines = [[0, 1], [0, 2], [2, 3], [3, 4], [4, 5], [5, 1], [0, 6], [6, 7], [7, 8], [8, 9], [9, 1], [2, 10], [10, 9]];
    for (const over of [true, false]) {
      const bonds = lines.map(([a, b], k): DrawnBond => ({ a, b, order: 1, ...(k === 0 && over ? { behind: [[10, 9]] } : k === 12 && !over ? { behind: [[0, 1]] } : {}) }));
      expect(modelledCages(at.map(([x, y], i) => ({ x, y, el: "C", hs: hs[i] })), bonds, new Map(), (i) => [0, 1, 2, 9].includes(i))).toEqual([]);
    }
  });

  /** Bridged rings drawn flat, with no mark: atoms by name, where they are, nearer larger, and the element of one that is no carbon; the bonds, `=` a double one. */
  const FLAT: Record<string, readonly [atoms: string, bonds: string]> = {
    "one regular ring, two of its atoms bridged over a bond of it": ["A 0 1 0;B .866 .5 0;C .866 -.5 0;D 0 -1 0;E -.866 -.5 0;F -.866 .5 0;p .35 .1 1;q 1.25 .1 1;m -1.73 -1 0", "A-B B-C C-D D-E E-F F-A A-p p-q q-C E-m"],
    "the same with an N in its bridge": ["A 0 1 0;B .866 .5 0;C .866 -.5 0;D 0 -1 0;E -.866 -.5 0;F -.866 .5 0;p .3 .15 1;q 1.3 .2 1 N;m -1.73 -1 0", "A-B B-C C-D D-E E-F F-A A-p p-q q-C E-m"],
    "a benzomorphan": ["a 0 1 0;b -.866 .5 0;c -.866 -.5 0;d 0 -1 0;e .866 -.5 0;f .866 .5 0;g 0 -2 0;h .866 -2.5 0;i 1.732 -2 0;j 1.732 -1 0;k 2.598 -.5 0;p 1.25 -1.55 1;q 1.4 -2.55 1;n .95 -3.35 1 N;m .1 -3.9 1", "a=b b-c c=d d-e e=f f-a d-g g-h h-i i-j j-e j-k j-p p-q q-n n-h n-m"],
    "a morphinan": ["a 0 1 0;b -.866 .5 0;c -.866 -.5 0;d 0 -1 0;e .866 -.5 0;f .866 .5 0;g 0 -2 0;h .866 -2.5 0;i 1.732 -2 0;j 1.732 -1 0;k 2.598 -.5 0;r 3.464 -1 0;s 3.464 -2 0;t 2.598 -2.5 0;p 1.25 -1.55 1;q 1.4 -2.55 1;n .95 -3.35 1 N;m .1 -3.9 1", "a=b b-c c=d d-e e=f f-a d-g g-h h-i i-j j-e j-k k-r r-s s-t t-i j-p p-q q-n n-h n-m"],
  };

  it.each(Object.entries(FLAT))("are not read of a flat drawing of bridged rings, exact or its atoms moved about by 0.03, 0.06 or 0.1 of a bond: %s", { timeout: 60_000 }, (_, [placed, joined]) => {
    // (moved by lot, the same each time: Park and Miller's generator, and a normal deviate of two of its numbers)
    let seed = 7;
    const lot = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const normal = () => Math.sqrt(-2 * Math.log(1 - lot())) * Math.cos(2 * Math.PI * lot());
    const given = placed.split(";").map((t) => t.split(" "));
    const lines = joined.split(" ").map((t) => [given.findIndex(([n]) => n === t[0]), given.findIndex(([n]) => n === t[2]), t[1] === "=" ? 2 : 1]);
    const used = given.map((_a, i) => lines.reduce((v, [a, b, o]) => v + (a === i || b === i ? o : 0), 0));
    const tetrahedral = (i: number) => !given[i][4] && lines.every(([a, b, o]) => (a !== i && b !== i) || o === 1);
    const centres = given.flatMap((_a, i) => (tetrahedral(i) && used[i] > 2 ? [i] : []));
    let broken = 0;
    for (const moved of [0, 0.03, 0.06, 0.1])
      for (let k = 0; k < (moved ? 12 : 1); k++) {
        const s: Solid = {
          at: given.map(([, x, y, z]) => [Number(x) + moved * normal(), Number(y) + moved * normal(), Number(z)]),
          hs: given.map(([, , , , el], i) => (el ? 3 : 4) - used[i]),
          bonds: lines.map(([a, b]) => [a, b]),
          centres,
        };
        const { atoms, bonds, crossings } = drawn(s);
        broken += crossings;
        const as = { atoms: atoms.map((a, i) => ({ ...a, el: given[i][4] ?? "C" })), bonds: bonds.map((b, j) => ({ ...b, order: lines[j][2] })) as DrawnBond[] };
        expect(read(as, s).flatMap((c) => [...c.centres.keys()]), `moved by ${moved}, ${k}`).toEqual([]);
      }
    expect(broken).toBeGreaterThan(36);
  });
});
