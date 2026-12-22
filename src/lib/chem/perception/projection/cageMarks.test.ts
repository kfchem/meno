import { describe, expect, it } from "vitest";
import type { ChemGraph } from "../graph";
import { markedInCages, ringsAskForMark } from "./cageMarks";
import { sixRingDrawn, type SixRingDrawn } from "./recognise";

/**
 * Which atoms of a cage show their configuration by a mark: adamantane as the textbooks draw it, its places written by hand - the flat
 * hexagon at the back, the chairs in front of it - and the choice itself, one answer for each way the rings through an atom can be drawn.
 */
describe("the rings of six through an atom of a cage, and whether they ask for a mark", () => {
  const own = (...drawn: SixRingDrawn[]) => drawn.map((d) => ({ drawn: d, fusedOn: false }));
  const fused = (drawn: SixRingDrawn) => [{ drawn, fusedOn: true }];

  it("do where one is drawn flat and none as a lying chair, whatever the others", () => {
    expect(ringsAskForMark(own("flat"))).toBe(true);
    expect(ringsAskForMark(own("flat", "flat"))).toBe(true);
    expect(ringsAskForMark(own("flat", "other"))).toBe(true);
    // (a chair stood on its end does not excuse it)
    expect(ringsAskForMark(own("upright chair", "flat"))).toBe(true);
  });

  it("do not where a lying chair shows the axis, nor where none is flat", () => {
    expect(ringsAskForMark(own("lying chair", "flat"))).toBe(false);
    expect(ringsAskForMark(own("lying chair"))).toBe(false);
    expect(ringsAskForMark(own("upright chair"))).toBe(false);
    // (a ring of the cage neither flat nor a chair, a boat seen from the side: the plain bond kept)
    expect(ringsAskForMark(own("other"))).toBe(false);
    expect(ringsAskForMark(own("other", "other"))).toBe(false);
    expect(ringsAskForMark([])).toBe(false);
  });

  it("do on a ring only fused on the cage, drawn flat or as nothing known at sight; not on one drawn as a chair", () => {
    expect(ringsAskForMark(fused("other"))).toBe(true);
    expect(ringsAskForMark(fused("flat"))).toBe(true);
    expect(ringsAskForMark(fused("upright chair"))).toBe(false);
    expect(ringsAskForMark(fused("lying chair"))).toBe(false);
  });
});

const graphOf = (n: number, bonds: [number, number][]): ChemGraph => {
  const deg = Array.from({ length: n }, (_, i) => bonds.filter((b) => b.includes(i)).length);
  return { atoms: deg.map((d) => ({ el: "C", hs: 4 - d })), bonds: bonds.map(([a, b]) => ({ a, b, order: 1 })) };
};
const h = Math.sqrt(3) / 2;

describe("the atoms of a cage that take a mark", () => {
  // bicyclo[3.3.1]nonane: a regular hexagon 0-5, and a bridge 6, 7, 8 from its atom 0 to its atom 2, standing over it, so that the second
  // ring of six (0, 1, 2, 8, 7, 6) is drawn as `over` says
  const bonds: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6], [6, 7], [7, 8], [8, 2]];
  const hexagon = [{ x: -h, y: 0.5 }, { x: 0, y: 1 }, { x: h, y: 0.5 }, { x: h, y: -0.5 }, { x: 0, y: -1 }, { x: -h, y: -0.5 }];
  const boat = [{ x: -h, y: 1.5 }, { x: 0, y: 2 }, { x: h, y: 1.5 }];
  const chair = [{ x: -h - 1, y: 0.7 }, { x: -1, y: 0.2 }, { x: h - 1, y: 0.7 }];
  const named = (bridge: { x: number; y: number }[], asked?: (a: number) => boolean) => {
    const at = [...hexagon, ...bridge];
    return { set: [...markedInCages(graphOf(9, bonds), (a) => at[a], asked)].sort((p, q) => p - q), second: sixRingDrawn([0, 1, 2, 8, 7, 6].map((a) => at[a])) };
  };

  it("are those with two bonds in it on a ring drawn flat: never a bridgehead, its three bonds leaving one place", () => {
    const { set, second } = named(boat);
    expect(second).toBe("other");
    expect(set).toEqual([1, 3, 4, 5]);
  });

  it("are not those a lying chair runs through too", () => {
    const { set, second } = named(chair);
    expect(second).toBe("lying chair");
    expect(set).toEqual([3, 4, 5]);
  });

  it("are those of a ring fused on it and drawn aslant, and not those of its own rings drawn alike", () => {
    // a third ring of six fused on the bond 3-4, seen half from its edge: 3, 4, 9, 10, 11, 12, one corner turned in
    const fusedOn: [number, number][] = [...bonds, [4, 9], [9, 10], [10, 11], [11, 12], [12, 3]];
    const aslant = [{ x: 0.6, y: -1.7 }, { x: 1.4, y: -1.5 }, { x: 1.8, y: -1.9 }, { x: 1.9, y: -0.9 }];
    // (the hexagon with a corner pushed in, 5: neither flat nor a chair, and a ring of the cage itself)
    const at = [...hexagon.slice(0, 5), { x: -0.2, y: -0.3 }, ...boat, ...aslant];
    expect(sixRingDrawn([0, 1, 2, 3, 4, 5].map((a) => at[a]))).toBe("other");
    expect(sixRingDrawn([0, 1, 2, 8, 7, 6].map((a) => at[a]))).toBe("other");
    expect(sixRingDrawn([3, 4, 9, 10, 11, 12].map((a) => at[a]))).toBe("other");
    expect([...markedInCages(graphOf(13, fusedOn), (a) => at[a])].sort((p, q) => p - q)).toEqual([9, 10, 11, 12]);
  });

  it("are asked for only where the drawing is one in perspective", () => {
    expect(named(boat, () => false).set).toEqual([]);
    expect(named(boat, (a) => a === 4).set).toEqual([4]);
  });

  it("are none of rings fused on a bond, which are no cage", () => {
    const decalin: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [2, 6], [6, 7], [7, 8], [8, 9], [9, 3]];
    const at = [...hexagon, { x: 2 * h, y: 1 }, { x: 3 * h, y: 0.5 }, { x: 3 * h, y: -0.5 }, { x: 2 * h, y: -1 }];
    expect(markedInCages(graphOf(10, decalin), (a) => at[a]).size).toBe(0);
  });
});
