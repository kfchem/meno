import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { factsOf } from "../chem/perception/facts";
import type { Point } from "./geometry";
import { layout2D, measureLaidOut, type Flaws, type Layout2D } from "./engine";
import { perceive } from "./perceive";
import { liesAsSteroid, roomAtAngular } from "./steroidFrame";
import { fromSmiles } from "./testdata/fromSmiles";

// A steroid laid as the steroid rules orient it (./steroidFrame): the frame set by the skeleton before anything hanging from it, and
// C-18 and C-19 straight up from C-13 and C-10 where the skeleton sets them, what crowds them moved instead. Known answers: the rule's
// directions (3S-1.4: rings A and B a level row, C above and to the right of B), and the faults a drawing has, measured on it.

const root = fileURLToPath(new URL("../../../", import.meta.url));
const lists = ["molecules.json", "heldout.json"].flatMap((f) => JSON.parse(readFileSync(resolve(root, "scripts/layout", f), "utf8")).molecules as { name: string; smiles?: string }[]);
const smilesOf = (name: string) => lists.find((m) => m.name === name)!.smiles!;

/** A drawing's positions as the frame's tests read them, turned by `degrees` about the origin and, where `mirrored`, left for right. */
function positions(d: Layout2D, degrees = 0, mirrored = false): Map<number, Point> {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return new Map(d.x.map((x0, k) => [k, { x: c * (mirrored ? -x0 : x0) - s * d.y[k], y: s * (mirrored ? -x0 : x0) + c * d.y[k] }]));
}

/** The middle length of a drawing's bonds. */
function bondLength(g: ReturnType<typeof fromSmiles>, d: Layout2D): number {
  const ls = g.bonds.map((b) => Math.hypot(d.x[b.a] - d.x[b.b], d.y[b.a] - d.y[b.b])).sort((p, q) => p - q);
  return ls[ls.length >> 1];
}

/** The direction of the bond from `a` to `b`, in degrees anticlockwise from the right, and its length in bond lengths. */
function bond(d: Layout2D, a: number, b: number, L: number): { direction: number; length: number } {
  return { direction: (Math.atan2(d.y[b] - d.y[a], d.x[b] - d.x[a]) * 180) / Math.PI, length: Math.hypot(d.x[b] - d.x[a], d.y[b] - d.y[a]) / L };
}

describe("a steroid as the rules orient it", () => {
  it("cholesterol as drawn lies so; turned end for end, mirrored, or turned 20 degrees it does not; turned 8 degrees it still does", () => {
    const g = fromSmiles(smilesOf("Cholesterol"));
    const [s] = factsOf(g).steroids;
    const d = layout2D(g);
    expect(liesAsSteroid(s, positions(d))).toBe(true);
    expect(liesAsSteroid(s, positions(d, 180))).toBe(false);
    expect(liesAsSteroid(s, positions(d, 0, true))).toBe(false);
    expect(liesAsSteroid(s, positions(d, 20))).toBe(false);
    expect(liesAsSteroid(s, positions(d, -20))).toBe(false);
    expect(liesAsSteroid(s, positions(d, 8))).toBe(true);
    expect(liesAsSteroid(s, positions(d, -8))).toBe(true);
  });

  // (measured: ouabain 3.7 s on a busy Mac, 14 s before; the others under 1.1 s)
  it(
    "ouabain, withaferin A, cortisol, spironolactone: laid so, C-18 and C-19 within 10 degrees of straight up, no fault",
    () => {
      for (const name of ["Ouabain", "Withaferin A", "Cortisol", "Spironolactone"]) {
        const g = fromSmiles(smilesOf(name));
        const [s] = factsOf(g).steroids;
        const d = layout2D(g);
        const L = bondLength(g, d);
        expect(liesAsSteroid(s, positions(d)), name).toBe(true);
        for (const [from, to] of [
          [s.at[12], s.c18],
          [s.at[9], s.c19],
        ]) {
          expect(Math.abs(bond(d, from, to, L).direction - 90), `${name}: ${from}-${to}`).toBeLessThan(10);
        }
        const m = measureLaidOut(g, d);
        expect({ overlaps: m.overlaps, clashes: m.clashes, crossings: m.crossings, hydrogensInTheWay: m.hydrogensInTheWay }, name).toEqual({
          overlaps: 0,
          clashes: 0,
          crossings: 0,
          hydrogensInTheWay: 0,
        });
      }
    },
    measured(6000),
  );

  it(
    "ouabain: its 19-CH2OH upright, the bond to C-19 no more than 0.3 longer; no bond drawn shorter than 0.8 of a bond",
    () => {
      const g = fromSmiles(smilesOf("Ouabain"));
      const [s] = factsOf(g).steroids;
      const d = layout2D(g);
      const L = bondLength(g, d);
      expect(bond(d, s.at[9], s.c19, L).length).toBeLessThanOrEqual(1.3 + 1e-6);
      for (const b of g.bonds) expect(bond(d, b.a, b.b, L).length, `${b.a}-${b.b}`).toBeGreaterThanOrEqual(0.8);
    },
    measured(4000),
  );

  it("spironolactone: C-18 at a bond's length from C-13, not drawn longer to clear the lactone's ring", () => {
    const g = fromSmiles(smilesOf("Spironolactone"));
    const [s] = factsOf(g).steroids;
    const d = layout2D(g);
    expect(bond(d, s.at[12], s.c18, bondLength(g, d)).length).toBeCloseTo(1, 1);
  });

  describe("room made round C-19: what is moved, and what never is", () => {
    // (ouabain as drawn, with every drawing but this one said to have no fault: so a way is taken wherever one is tried)
    const g = fromSmiles(smilesOf("Ouabain"));
    const mol = perceive(g);
    const [s] = mol.steroids;
    const d = layout2D(g);
    const start = positions(d);
    const faults = (n: (pos: Map<number, Point>) => number): Flaws => Object.assign((pos: Map<number, Point>) => [n(pos), 0, 0, 0], { rough: (pos: Map<number, Point>) => [n(pos), 0, 0] });
    const onlyStart = faults((pos) => (pos === start ? 1 : 0));
    const room = (finished: Flaws, opens: () => number[], holds: (atoms: readonly number[]) => boolean = () => false) =>
      roomAtAngular(mol, [s], start, () => 0, finished, holds, opens);
    const direction = (pos: Map<number, Point>, a: number, b: number) => (Math.atan2(pos.get(b)!.y - pos.get(a)!.y, pos.get(b)!.x - pos.get(a)!.x) * 180) / Math.PI;

    it(
      "a way with fewer faults is taken: the skeleton and C-19's direction as they were",
      () => {
        const out = room(onlyStart, () => []);
        expect(out).not.toBe(start);
        for (const a of s.at) expect(out.get(a), `C-${s.at.indexOf(a) + 1}`).toEqual(start.get(a));
        expect(direction(out, s.at[9], s.c19)).toBeCloseTo(direction(start, s.at[9], s.c19), 6);
        expect(direction(out, s.at[12], s.c18)).toBeCloseTo(direction(start, s.at[12], s.c18), 6);
      },
      measured(3000),
    );

    it(
      "none is taken that opens a ring atom past 150 degrees, nor one no better, nor any where there is no fault",
      () => {
        expect(room(onlyStart, () => [s.at[0]])).toBe(start);
        expect(room(faults(() => 1), () => [])).toBe(start);
        expect(room(faults(() => 0), () => [])).toBe(start);
      },
      measured(3000),
    );

    it(
      "none is measured where even the best, its H's not drawn, has the faults there are now; the first with none is taken, none after it measured",
      () => {
        // (every way rough as many faults as the drawing now has, though drawn none: none measured, none taken)
        const roughAsNow: Flaws = Object.assign((pos: Map<number, Point>) => [pos === start ? 1 : 0, 0, 0, 0], { rough: () => [1, 0, 0] });
        expect(room(roughAsNow, () => [])).toBe(start);
        // (the drawing as it stands at C-19, one way only, then the drawing as it then stands at C-18: three measured)
        let measuredHere = 0;
        const counted: Flaws = Object.assign(
          (pos: Map<number, Point>) => {
            measuredHere++;
            return onlyStart(pos);
          },
          { rough: onlyStart.rough },
        );
        expect(room(counted, () => [])).not.toBe(start);
        expect(measuredHere).toBe(3);
      },
      measured(3000),
    );
  });
});
