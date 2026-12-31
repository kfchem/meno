import { describe, expect, it } from "vitest";
import type { In3d } from "../cip/in3d";
import type { IsomerConfiguration } from "../perception/stereo/configuration";
import { settled, type Settled } from "./settle";
import { springs } from "./clusters.fixtures";
import { changedFrom, shownBy } from "./stereoKept";

type Row = readonly [el: string, x: number, y: number, z: number];
const molecule = (rows: readonly Row[], bonds: readonly (readonly [number, number, number])[]): In3d => ({ atoms: rows.map(([el]) => ({ el })), bonds: bonds.map(([a1, a2, order]) => ({ a1, a2, order })), xyz: rows.flatMap(([, x, y, z]) => [x, y, z]) });
const mirrored = (m: In3d): In3d => ({ ...m, xyz: m.xyz.map((v, i) => (i % 3 === 0 ? -v : v)) });
const placed = (m: In3d, xyz: ArrayLike<number>): In3d => ({ ...m, xyz: Array.from(xyz) });

/** Bromochlorofluoromethane. */
const halomethane = molecule([["C", 0, 0, 0], ["H", 0.63, 0.63, 0.63], ["F", -0.8, -0.8, 0.8], ["Cl", -1, 1, -1], ["Br", 1.1, -1.1, -1.1]], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]]);
/** A sulfoxide of three groups and a lone pair. */
const sulfoxide = molecule([["S", 0, 0, 0], ["O", 0, 1.4, 0.5], ["Cl", 1.7, -0.9, 0.5], ["Br", -1.9, -1, 0.5]], [[0, 1, 2], [0, 2, 1], [0, 3, 1]]);
/** 1,2-Difluoroethene, its two F on one side. */
const alkene = molecule([["C", -0.66, 0, 0], ["C", 0.66, 0, 0], ["F", -1.3, 1.1, 0], ["H", -1.2, -0.93, 0], ["F", 1.3, 1.1, 0], ["H", 1.2, -0.93, 0]], [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]]);
/** Difluoro on a run of `n` double bonds, the far end turned by `turn` degrees. */
const run = (n: number, turn: number): In3d => {
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const carbons = Array.from({ length: n + 1 }, (_, i): Row => ["C", 1.31 * i, 0, 0]);
  const end = 1.31 * n + 0.6;
  return molecule([...carbons, ["F", -0.6, 1.15, 0], ["H", -0.55, -0.93, 0], ["F", end, 1.15 * c, 1.15 * s], ["H", end, -0.93 * c, -0.93 * s]], [...Array.from({ length: n }, (_, i) => [i, i + 1, 2] as const), [0, n + 1, 1], [0, n + 2, 1], [n, n + 3, 1], [n, n + 4, 1]]);
};

describe("a stereoisomer is still the one it was", () => {
  it("as it stands: nothing has changed", () => {
    for (const m of [halomethane, sulfoxide, alkene, run(2, 90), run(2, -80), run(3, 0), run(3, 180)]) {
      const asked = shownBy(m);
      expect(asked.centres.length + asked.doubles.length + asked.axes!.length + asked.cumulated!.length).toBe(1);
      expect(changedFrom(asked, m)).toEqual([]);
    }
  });

  it("a centre turned inside out, or flat, is named", () => {
    const asked = shownBy(halomethane);
    expect(changedFrom(asked, mirrored(halomethane))).toEqual([{ unit: "centre", atoms: [0], now: "other" }]);
    expect(changedFrom(asked, placed(halomethane, halomethane.xyz.map((v, i) => (i % 3 === 2 ? 0 : v))))).toEqual([{ unit: "centre", atoms: [0], now: "neither" }]);
  });

  it("a double bond turned over, or half way, is named", () => {
    const asked = shownBy(alkene);
    const turned = (turn: number) => placed(alkene, alkene.xyz.map((v, i) => { const [c, s] = [Math.cos(turn), Math.sin(turn)]; const a = Math.floor(i / 3); if (a < 4 || i % 3 === 0) return v; const [y, z] = [alkene.xyz[3 * a + 1], alkene.xyz[3 * a + 2]]; return i % 3 === 1 ? c * y - s * z : s * y + c * z; }));
    expect(changedFrom(asked, turned(0.3))).toEqual([]);
    expect(changedFrom(asked, turned(Math.PI))).toEqual([{ unit: "double bond", atoms: [0, 1], now: "other" }]);
    expect(changedFrom(asked, turned(Math.PI / 2))).toEqual([{ unit: "double bond", atoms: [0, 1], now: "neither" }]);
  });

  it("an allene of the other hand, or its ends gone into one plane, is named; so is the next cumulene", () => {
    const [allene, cumulene] = [shownBy(run(2, 90)), shownBy(run(3, 0))];
    expect(changedFrom(allene, run(2, -90))).toEqual([{ unit: "allene", atoms: [0, 2], now: "other" }]);
    for (const turn of [0, 10, 180]) expect(changedFrom(allene, run(2, turn))).toEqual([{ unit: "allene", atoms: [0, 2], now: "neither" }]);
    expect(changedFrom(cumulene, run(3, 180))).toEqual([{ unit: "cumulene", atoms: [0, 3], now: "other" }]);
    expect(changedFrom(cumulene, run(3, 90))).toEqual([{ unit: "cumulene", atoms: [0, 3], now: "neither" }]);
  });

  it("asked by other groups, or in another order, it is the same question", () => {
    const none: IsomerConfiguration = { centres: [], doubles: [] };
    const [{ neighbours: [a, b, c, d], sense }] = shownBy(halomethane).centres;
    expect(changedFrom({ ...none, centres: [{ atom: 0, neighbours: [b, a, d, c], sense }] }, halomethane)).toEqual([]);
    expect(changedFrom({ ...none, centres: [{ atom: 0, neighbours: [b, a, c, d], sense }] }, halomethane)).toHaveLength(1);
    // (a lone pair named last, first or not at all: from first to last is three swaps, the other way round)
    const [three] = shownBy(sulfoxide).centres;
    const of = three.neighbours.filter((x) => x >= 0);
    const last = three.neighbours[0] < 0 ? -three.sense : three.sense;
    for (const [named, way] of [[of, 1], [[...of, -1], 1], [[-1, ...of], -1]] as const) expect(changedFrom({ ...none, centres: [{ atom: 0, neighbours: [...named], sense: (last * way) as 1 | -1 }] }, sulfoxide)).toEqual([]);
    // (F and F on one side: F and H on two)
    for (const [ends, cis] of [[[2, 4], true], [[4, 2], true], [[3, 5], true], [[2, 5], false], [[5, 2], false], [[3, 4], false]] as const) {
      expect(changedFrom({ ...none, doubles: [{ bond: 0, ends: [...ends], cis }] }, alkene)).toEqual([]);
      expect(changedFrom({ ...none, doubles: [{ bond: 0, ends: [...ends], cis: !cis }] }, alkene)).toHaveLength(1);
    }
    const [{ sense: hand }] = shownBy(run(2, 90)).axes!;
    for (const [atoms, refs, turned] of [[[0, 2], [3, 5], 1], [[2, 0], [5, 3], 1], [[0, 2], [4, 5], -1], [[0, 2], [4, 6], 1]] as const) expect(changedFrom({ ...none, axes: [{ atoms: [...atoms], refs: [...refs], sense: (hand * turned) as 1 | -1 }] }, run(2, 90))).toEqual([]);
    // (whatever order its bonds are listed in)
    const listed = { ...run(2, 90), bonds: [...run(2, 90).bonds].reverse() };
    expect(changedFrom({ ...none, axes: [{ atoms: [0, 2], refs: [4, 5], sense: -hand as 1 | -1 }] }, listed)).toEqual([]);
    expect(changedFrom({ ...none, cumulated: [{ atoms: [0, 3], refs: [4, 7], cis: false }] }, run(3, 0))).toEqual([]);
  });

  it("an allene whose field draws its ends into one plane is caught, and one held a quarter turn stays", () => {
    const m = run(2, 80);
    // (every bond and angle as it is, and the two F drawn to where they are when all lie in one plane)
    const apart = (x: readonly number[], a: number, b: number) => Math.sqrt([0, 1, 2].reduce((s, c) => s + (x[3 * a + c] - x[3 * b + c]) ** 2, 0));
    const near = [[0, 1], [1, 2], [0, 2], [0, 3], [0, 4], [3, 4], [1, 3], [1, 4], [2, 5], [2, 6], [5, 6], [1, 5], [1, 6]] as const;
    const field = springs([...near.map(([a, b]) => [a, b, apart(m.xyz, a, b), 500] as const), [3, 5, apart(run(2, 0).xyz, 3, 5), 20]]);
    const ended = (s: ReturnType<typeof settled>) => (s as Settled).places;
    const start = Float64Array.from(m.xyz);
    expect(changedFrom(shownBy(m), placed(m, ended(settled(field, start))))).toEqual([{ unit: "allene", atoms: [0, 2], now: "neither" }]);
    const restraints = [{ kind: "dihedral" as const, atoms: [3, 0, 2, 5], value: 90, strength: 500 }];
    expect(changedFrom(shownBy(m), placed(m, ended(settled(field, start, { restraints }))))).toEqual([]);
  });
});
