import { describe, expect, it } from "vitest";
import { movedAtom, movedBond, OUTSIDE } from "./structureBonds";

describe("a structure's bond moved into another", () => {
  const bond = { a1: 0, a2: 1, order: 2, cisTrans: { refs: [-1, 2] as [number, number], cis: false }, endpoints: [2, 3] };

  it("moves its atoms, its pi system's and its cis or trans's refs - a ref to the atom outside where that is given", () => {
    expect(movedBond(bond, (i) => i + 10, 4)).toEqual({ a1: 10, a2: 11, order: 2, endpoints: [12, 13], cisTrans: { refs: [4, 12], cis: false } });
  });

  it("drops its cis or trans, and only that, where a ref has no place: the atom outside not given, or a ref gone", () => {
    expect(movedBond(bond, (i) => i + 10)).toEqual({ a1: 10, a2: 11, order: 2, endpoints: [12, 13] });
    const inside = { a1: 0, a2: 1, order: 2, cisTrans: { refs: [3, 2] as [number, number], cis: true } };
    expect(movedBond(inside, (i) => (i === 3 ? undefined : i))).toEqual({ a1: 0, a2: 1, order: 2 });
  });
});

describe("a structure's atom moved into another", () => {
  // (a group's centre: the atom outside first, two of the group's, its H last)
  const centre = { el: "C", hs: 1, tetra: { neighbours: [OUTSIDE, 2, 3, -1], volume: 1 as const } };

  it("moves its configuration's neighbours, its H as it was, and the atom outside where that is given", () => {
    expect(movedAtom(centre, (i) => i + 10, 4)).toEqual({ el: "C", hs: 1, tetra: { neighbours: [4, 12, 13, -1], volume: 1 } });
    expect(movedAtom(centre, (i) => i + 10, OUTSIDE)).toEqual({ el: "C", hs: 1, tetra: { neighbours: [OUTSIDE, 12, 13, -1], volume: 1 } });
    expect(movedAtom({ el: "C", hs: 0 }, (i) => i + 10)).toEqual({ el: "C", hs: 0 });
  });

  it("has an H that stands for the atom outside last, its sense turned as the order is", () => {
    const four = (neighbours: number[]) => movedAtom({ el: "C", tetra: { neighbours, volume: 1 as const } }, (i) => i, -1).tetra;
    // (moved past three, past two, past one, past none)
    expect(four([OUTSIDE, 1, 2, 3])).toEqual({ neighbours: [1, 2, 3, -1], volume: -1 });
    expect(four([1, OUTSIDE, 2, 3])).toEqual({ neighbours: [1, 2, 3, -1], volume: 1 });
    expect(four([1, 2, OUTSIDE, 3])).toEqual({ neighbours: [1, 2, 3, -1], volume: -1 });
    expect(four([1, 2, 3, OUTSIDE])).toEqual({ neighbours: [1, 2, 3, -1], volume: 1 });
  });

  it("drops its configuration, and only that, where a neighbour has no place or two are H", () => {
    expect(movedAtom(centre, (i) => i + 10)).toEqual({ el: "C", hs: 1 });
    expect(movedAtom(centre, (i) => i + 10, -1)).toEqual({ el: "C", hs: 1 });
    expect(movedAtom(centre, (i) => (i === 3 ? undefined : i), 4)).toEqual({ el: "C", hs: 1 });
  });
});
