import { beforeEach, describe, expect, it, vi } from "vitest";
import { WILEY } from "../../../../lib/chem/style";
import { measured } from "../../../../testing/timeouts";

// (the plugin that reads SMILES stood in for - at hand or not, and its drawing of ethanol - and the one door's layout: what is asked
//  of each is what is looked at. Meno's own reader is not stood in for; its engine's first drawing is, where a test says it fails)
const ETHANOL = "\n  Meno\n\n  3  2  0  0  0  0  0  0  0  0999 V2000\n    0.0000    0.0000    0.0000 C   0  0\n    1.2990    0.7500    0.0000 C   0  0\n    2.5981    0.0000    0.0000 O   0  0\n  1  2  1  0\n  2  3  1  0\nM  END\n";
const plugin = { atHand: false, draws: true };
const request = vi.fn(async (_op: string, _args: { smiles: string }) => {
  if (!plugin.draws) throw new Error("the plugin failed");
  return { molblock: ETHANOL };
});
const chemAtHand = vi.fn(async (_role: string) => plugin.atHand);
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: (role: string) => chemAtHand(role),
  chemWorker: async () => ({ request: (op: string, args: { smiles: string }) => request(op, args) }),
}));
const laidOut = vi.fn(async (...a: unknown[]) => a[0]);
vi.mock("./cleanUp", () => ({ laidOut: (...a: unknown[]) => laidOut(...a) }));
const engine = { fails: false };
vi.mock("../utils/smilesDrawn", async (original) => {
  const real = (await original()) as typeof import("../utils/smilesDrawn");
  return {
    ...real,
    drawnFromSmiles: (smiles: string) => {
      if (engine.fails) throw new Error("the engine could not lay it out");
      return real.drawnFromSmiles(smiles);
    },
  };
});

beforeEach(() => {
  plugin.atHand = false;
  plugin.draws = true;
  engine.fails = false;
  request.mockClear();
  chemAtHand.mockClear();
  laidOut.mockClear();
});

describe("a structure from its SMILES, read by Meno itself", () => {
  it("is laid out in the style of the drawing it goes into, where one is given", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    const drawn = await structureFromSmiles("CCO", WILEY);
    expect(drawn.atoms.map((a) => a.el)).toEqual(["C", "C", "O"]);
    expect(laidOut.mock.lastCall?.[1]).toBe(WILEY);
    expect(laidOut.mock.lastCall?.[4]).toBe(true);
    // (none given: the layout's own default, the app's style)
    await structureFromSmiles("CCO");
    expect(laidOut.mock.lastCall?.[1]).toBeUndefined();
    // (no plugin asked, nor asked whether one is at hand)
    expect([chemAtHand.mock.calls.length, request.mock.calls.length]).toEqual([0, 0]);
  }, measured(390));

  it("gives the door the double bonds its text leaves open, by the drawing's own bonds; none where it leaves none", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    // (3-methylpent-2-ene from CC=C(C)CC: atoms C0..C5, its C1=C2 left open with an end of two groups - "either")
    await structureFromSmiles("CC=C(C)CC");
    expect(laidOut.mock.lastCall?.[3]).toEqual({ straight: [], either: [1] });
    // (but-2-ene, CC=CC: each end one group - kept straight on, stating neither)
    await structureFromSmiles("CC=CC");
    expect([...(laidOut.mock.lastCall?.[3] as { straight: number[] }).straight].sort()).toEqual([1, 2]);
    await structureFromSmiles("C/C=C/C");
    expect(laidOut.mock.lastCall?.[3]).toBeUndefined();
  });

  it("is refused in the reader's words, saying where, with no plugin asked", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    await expect(structureFromSmiles("CC(C")).rejects.toMatchObject({ name: "SmilesNotRead", at: 2, length: 1, message: "This SMILES could not be read: a ( is not closed." });
    plugin.atHand = true;
    await expect(structureFromSmiles("C[O-](C)C")).rejects.toMatchObject({ name: "SmilesNotRead", at: 1, length: 4 });
    expect([chemAtHand.mock.calls.length, request.mock.calls.length, laidOut.mock.calls.length]).toEqual([0, 0, 0]);
  });

  it("refuses text after a space where it is typed, and ignores it where a SMILES is pasted, listed or sent with a name after it", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    await expect(structureFromSmiles("CCO ethanol")).rejects.toMatchObject({ name: "SmilesNotRead", at: 3, length: 1 });
    const drawn = await structureFromSmiles("  CCO ethanol", undefined, "ignore");
    expect(drawn.atoms.map((a) => a.el)).toEqual(["C", "C", "O"]);
  });

  it("says in a sentence each what its marks state that the drawing does not show", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    expect((await structureFromSmiles("S[As@TB1](F)(Cl)(Br)N")).unshown).toEqual(["Its 2nd atom, [As@TB1], is marked with the arrangement of a trigonal bipyramid, which the drawing does not show."]);
    expect((await structureFromSmiles("CCO")).unshown).toBeUndefined();
  });
});

describe("a SMILES Meno reads but its engine cannot lay out", () => {
  it("fails, 'It could not be laid out.', where the plugin that reads SMILES is not at hand: nothing set up or asked for it", async () => {
    const { structureFromSmiles, NOT_LAID_OUT } = await import("./fromSmiles");
    engine.fails = true;
    await expect(structureFromSmiles("CCO")).rejects.toThrow(NOT_LAID_OUT);
    expect(chemAtHand.mock.calls).toEqual([["smiles"]]);
    expect(request).not.toHaveBeenCalled();
  });

  it("is drawn as the plugin draws it where it is at hand already - asked for the SMILES alone - and fails as above where it does not draw it", async () => {
    const { structureFromSmiles, NOT_LAID_OUT } = await import("./fromSmiles");
    engine.fails = true;
    plugin.atHand = true;
    const drawn = await structureFromSmiles("CCO ethanol", WILEY, "ignore");
    expect(drawn.atoms.map((a) => a.el)).toEqual(["C", "C", "O"]);
    expect(request.mock.calls).toEqual([["from_smiles", { smiles: "CCO" }]]);
    expect(laidOut.mock.lastCall?.[1]).toBe(WILEY);
    plugin.draws = false;
    await expect(structureFromSmiles("CCO")).rejects.toThrow(NOT_LAID_OUT);
  });

  it("is never asked of the plugin where Meno's engine lays it out", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    plugin.atHand = true;
    await structureFromSmiles("CCO");
    expect(request).not.toHaveBeenCalled();
  });
});

describe("a SMILES given alone, as the MOL block of Meno's drawing of it (smilesBlock)", () => {
  it("is the block of its atoms, text after a space ignored; none where it is not read or not laid out", async () => {
    const { smilesBlock } = await import("./fromSmiles");
    const block = smilesBlock("CCO ethanol")!;
    expect(block).toContain("M  V30 COUNTS 3 2 ");
    expect(smilesBlock("CC(C")).toBeNull();
    engine.fails = true;
    expect(smilesBlock("CCO")).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
});

describe("what is said of a structure read from a SMILES as it goes onto the page (smilesSaid)", () => {
  it("the stereo it leaves open, that it came as drawn, and each sentence of what its marks state that the drawing does not show - in that order", async () => {
    const { smilesSaid } = await import("./fromSmiles");
    expect(smilesSaid({})).toBe("");
    const unshown = ["Its 2nd atom, [As@TB1], is marked with the arrangement of a trigonal bipyramid, which the drawing does not show."];
    expect(smilesSaid({ unshown })).toBe(unshown[0]);
    expect(smilesSaid({ stereoOpen: { centres: 1, bonds: 0 }, asCame: "x", unshown })).toBe(`1 stereocentre not specified Drawn as it came: it could not be laid out. ${unshown[0]}`);
  });
});
