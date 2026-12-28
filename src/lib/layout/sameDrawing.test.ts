import { beforeEach, describe, expect, it, vi } from "vitest";

// How much is worked out while a complex is laid out, counted: the lengths and directions worked out.
const work = vi.hoisted(() => ({ ways: 0 }));
vi.mock("../ownMath", async (original) => {
  const own = await original<typeof import("../ownMath")>();
  const counted = <A extends unknown[], T>(f: (...a: A) => T) => (...a: A) => (work.ways++, f(...a));
  return { ...own, hypot: counted(own.hypot), atan2: counted(own.atan2) };
});

import { forgetLaidOut, layout2D, layoutFlat, scorer } from "./engine";
import type { Point } from "./geometry";
import { perceive, type LayoutInput } from "./perceive";
import { ringSystemVariants } from "./ringSystem";
import { drawingText } from "./sameDrawing";
import { fromSmiles } from "./testdata/fromSmiles";

/** Ruthenium with two like chelates and two chlorides across from each other. */
const TWO_ALIKE = "[Ru]123456.Cl1.P2(C)(C)CCP3(C)C.P4(C)(C)CCP5(C)C.Cl6";
/** The same with one of the chelates another. */
const TWO_UNLIKE = "[Ru]123456.Cl1.P2(C)(C)CCP3(C)C.N4(C)(C)CCN5(C)C.Cl6";
/** Two like chelates of unlike ends beside a third. */
const THREE = "[Ir]123456.O1C=CC=N2.O3C=CC=N4.P5(C)(C)CCP6(C)C";

/** The ways round the metal of a complex, each as `drawingText` tells it. */
function waysRound(smiles: string, like: boolean): (string | null)[] {
  const mol = perceive(fromSmiles(smiles));
  const [sys] = mol.systems;
  return Array.from({ length: ringSystemVariants(mol, sys) }, (_, v) => drawingText({ mol, piece: sys.atoms, pos: layoutFlat(mol, sys, v).pos, depths: () => [], held: () => "" }, like));
}

/** Every bond's two ends and every place, by what each atom is: the same of two drawings that are one. */
function seen(input: LayoutInput, x: readonly number[], y: readonly number[]): string {
  const at = (a: number) => `${input.atoms[a].el} ${x[a].toFixed(6)} ${y[a].toFixed(6)}`;
  return input.bonds.map((b) => [at(b.a), at(b.b)].sort().join(" - ")).sort().join("\n");
}

describe("two drawings that are one but for the names of like atoms", () => {
  beforeEach(() => {
    forgetLaidOut();
    work.ways = 0;
  });

  it("are told to be one, and those of unlike ligands are not", () => {
    const alike = waysRound(TWO_ALIKE, true);
    expect(new Set(alike).size).toBeLessThanOrEqual(alike.length / 2);
    // (by the atoms' own numbers each is another)
    expect(new Set(waysRound(TWO_ALIKE, false)).size).toBe(alike.length);
  });

  it.each([TWO_ALIKE, TWO_UNLIKE, THREE])("are told so only where every bond and every place is the same: %s", (smiles) => {
    const input = fromSmiles(smiles);
    const mol = perceive(input);
    const [sys] = mol.systems;
    const ways = Array.from({ length: ringSystemVariants(mol, sys) }, (_, v) => layoutFlat(mol, sys, v).pos);
    const texts = waysRound(smiles, true);
    const inside = { ...input, bonds: input.bonds.filter((b) => sys.atoms.includes(b.a) && sys.atoms.includes(b.b)) };
    const drawn = ways.map((pos) => seen(inside, input.atoms.map((_, a) => pos.get(a)?.x ?? 0), input.atoms.map((_, a) => pos.get(a)?.y ?? 0)));
    expect(texts.some((t) => t !== null)).toBe(true);
    texts.forEach((t, i) => texts.forEach((u, j) => t !== null && u !== null && expect(t === u, `${i} and ${j}`).toBe(drawn[i] === drawn[j])));
  });

  it("not where a centre is the other way round, nor where one atom is drawn nearer", () => {
    const [one, other] = ["C[C@H](F)Cl", "C[C@@H](F)Cl"].map((s) => perceive(fromSmiles(s)));
    const pos = new Map<number, Point>([0, 1, 2, 3].map((a) => [a, { x: Math.cos(a), y: a / 3 }]));
    const text = (mol: typeof one, near = 0) => drawingText({ mol, piece: [0, 1, 2, 3], pos, depths: (a) => [a === 2 ? near : 0], held: () => "" }, true);
    expect(text(one)).toBe(text(one));
    expect(text(one)).not.toBe(text(other));
    expect(text(one)).not.toBe(text(one, 0.5));
    // (to rounding, the same)
    expect(text(one)).toBe(text(one, 1e-12));
  });

  it("are not told to be one where the atoms lie round their middle alike every way, or two like atoms on one place", () => {
    const mol = perceive(fromSmiles("C1CCCCC1"));
    const round = new Map<number, Point>([0, 1, 2, 3, 4, 5].map((a) => [a, { x: Math.cos((a * Math.PI) / 3), y: Math.sin((a * Math.PI) / 3) }]));
    const text = (pos: ReadonlyMap<number, Point>, like: boolean) => drawingText({ mol, piece: [0, 1, 2, 3, 4, 5], pos, depths: () => [], held: () => "" }, like);
    expect(text(round, true)).toBeNull();
    expect(text(round, false)).not.toBeNull();
    const drawnOut = new Map([...round].map(([a, p]) => [a, { x: 2 * p.x, y: p.y }]));
    expect(text(drawnOut, true)).not.toBeNull();
    expect(text(new Map([...drawnOut, [1, drawnOut.get(0)!]]), true)).toBeNull();
  });
});

describe("a complex of two like chelates", () => {
  it("is laid out with each of its drawings set right once", () => {
    forgetLaidOut();
    work.ways = 0;
    layout2D(fromSmiles(TWO_ALIKE));
    // (213 thousand; 253 with each way round tried that sets like ligands the other way round, 395 with each such drawing set right again)
    expect(work.ways).toBeLessThan(235_000);
  });

  it("is measured, of many moves, no higher than it scores", () => {
    const input = fromSmiles(TWO_ALIKE);
    const mol = perceive(input);
    const out = layout2D(input);
    const piece = input.atoms.map((_, a) => a);
    const score = scorer(mol, piece, [], [], 0);
    let z = 7;
    const off = (by: number) => ((z = (z * 1103515245 + 12345) % 2147483648) / 2147483648 - 0.5) * by;
    let shown = 0;
    for (let k = 0; k < 200; k++) {
      const moved = Math.floor(Math.abs(off(2 * piece.length)));
      const pos = new Map(piece.map((a) => [a, { x: out.x[a] + (a === moved ? off(3) : 0), y: out.y[a] + (a === moved ? off(3) : 0) }]));
      const whole = score(pos);
      const least = score.atLeast!(pos);
      expect(least).toBeLessThanOrEqual(whole + 1e-9);
      if (least > 0.5 * whole) shown++;
      // (and as whole, to the last digit, once it has been measured under a limit)
      const left = score(pos, whole / 2);
      expect(left === whole || left > whole / 2).toBe(true);
      expect(score(pos)).toBe(whole);
    }
    expect(shown).toBeGreaterThan(150);
  });
});
