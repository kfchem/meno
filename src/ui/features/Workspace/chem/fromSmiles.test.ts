import { beforeEach, describe, expect, it, vi } from "vitest";
import { WILEY } from "../../../../lib/chem/style";
import { measured } from "../../../../testing/timeouts";

// (the plugin that reads SMILES stood in for - at hand or not, and its drawing of ethanol - and the one door's layout watched, made to
//  refuse a SMILES's own drawing where a test says so: what is asked of each is what is looked at. Meno's own reader is not stood in for;
//  its engine's drawing of a SMILES alone is, where a test says it fails)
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
// (`refuses`: the door refuses a SMILES's own drawing - not laid out yet, `laidOut`'s `unplaced` - and lays out any other, the plugin's;
//  `statesNothing`: it lays a SMILES's out stating no configuration, as it came)
const door: { refuses: boolean; statesNothing: boolean; real?: (...a: unknown[]) => Promise<unknown> } = { refuses: false, statesNothing: false };
const laidOut = vi.fn(async (...a: unknown[]) => {
  if (a[6] === true && door.refuses) throw new Error("the structure could not be laid out keeping its stereochemistry");
  if (a[6] === true && door.statesNothing) return a[0];
  return door.real!(...a);
});
vi.mock("./cleanUp", async (original) => {
  const real = (await original()) as { laidOut: (...a: unknown[]) => Promise<unknown> };
  door.real = real.laidOut;
  return { ...real, laidOut: (...a: unknown[]) => laidOut(...a) };
});
const engine = { fails: false, onThread: 0 };
vi.mock("../utils/smilesDrawn", async (original) => {
  const real = (await original()) as typeof import("../utils/smilesDrawn");
  return {
    ...real,
    drawnFromSmiles: (...a: Parameters<typeof real.drawnFromSmiles>) => {
      engine.onThread++;
      if (engine.fails) throw new Error("the engine could not lay it out");
      return real.drawnFromSmiles(...a);
    },
    drawnFromSmilesOff: async (...a: Parameters<typeof real.drawnFromSmilesOff>) => {
      if (engine.fails) throw new Error("the engine could not lay it out");
      return real.drawnFromSmilesOff(...a);
    },
  };
});

beforeEach(() => {
  plugin.atHand = false;
  plugin.draws = true;
  engine.fails = false;
  door.refuses = false;
  door.statesNothing = false;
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

  it("numbers each atom with its atom class, and marks an atom left short of its H's a radical: one unpaired electron a doublet, two a triplet", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    expect((await structureFromSmiles("[CH3:1][CH2:2][OH:3]")).atoms.map((a) => a.map)).toEqual([1, 2, 3]);
    const tempo = await structureFromSmiles("CC1(C)CCCC(C)(C)N1[O]");
    expect(tempo.atoms.flatMap((a) => (a.radical ? [[a.el, a.radical]] : []))).toEqual([["O", "doublet"]]);
    expect((await structureFromSmiles("[CH2]")).atoms[0].radical).toBe("triplet");
    // (more than two short, none: a MOL file's RAD says no more; and an atom whose H's are all written, or a cation's, is none)
    expect((await structureFromSmiles("[C]")).atoms[0].radical).toBeUndefined();
    expect((await structureFromSmiles("[CH4:0]")).atoms[0]).not.toHaveProperty("map");
    expect((await structureFromSmiles("C[CH2+]")).atoms.some((a) => a.radical)).toBe(false);
    // (nor one written with more H's than the page counts: SH4's S, its valence kept)
    expect((await structureFromSmiles("[SH4]")).atoms[0]).toMatchObject({ el: "S", valence: 4 });
    expect((await structureFromSmiles("[SH4]")).atoms[0].radical).toBeUndefined();
  });

  it("keeps a configuration only an isotope makes, and draws it: each hand its own", { timeout: 120000 }, async () => {
    const { structureFromSmiles, withoutStereoOpen } = await import("./fromSmiles");
    const { identityOfDrawn } = await import("./identityOf");
    for (const [one, other] of [
      ["C[C@H]([2H])CC", "C[C@@H]([2H])CC"],
      ["[13CH3][C@H](C)CC", "[13CH3][C@@H](C)CC"],
    ]) {
      const [p, q] = [withoutStereoOpen(await structureFromSmiles(one)), withoutStereoOpen(await structureFromSmiles(other))];
      expect(p.bonds.some((b) => b.stereo === "up" || b.stereo === "down"), one).toBe(true);
      expect(identityOfDrawn(p).text, one).not.toBe(identityOfDrawn(q).text);
    }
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
    door.refuses = true;
    await expect(structureFromSmiles("CCO")).rejects.toThrow(NOT_LAID_OUT);
    expect(chemAtHand.mock.calls).toEqual([["smiles"]]);
    expect(request).not.toHaveBeenCalled();
  });

  it("is drawn as the plugin draws it where it is at hand already - asked for the SMILES alone - and fails as above where it does not draw it", async () => {
    const { structureFromSmiles, NOT_LAID_OUT } = await import("./fromSmiles");
    door.refuses = true;
    plugin.atHand = true;
    const drawn = await structureFromSmiles("CCO ethanol", WILEY, "ignore");
    expect(drawn.atoms.map((a) => a.el)).toEqual(["C", "C", "O"]);
    expect(request.mock.calls).toEqual([["from_smiles", { smiles: "CCO" }]]);
    expect(laidOut.mock.lastCall?.[1]).toBe(WILEY);
    plugin.draws = false;
    await expect(structureFromSmiles("CCO")).rejects.toThrow(NOT_LAID_OUT);
  });

  it("is not laid out where the door refuses it, or lays it out leaving out what the text gives: asked of the plugin where it is at hand, else refused", async () => {
    const { structureFromSmiles, NOT_LAID_OUT } = await import("./fromSmiles");
    door.refuses = true;
    // (a sulfinate's S, its configuration given with its lone pair: the engine does not yet draw it, so its drawing kept would not show it)
    const SULFINATE = "CO[S@](=O)c1ccc(C)cc1";
    await expect(structureFromSmiles(SULFINATE)).rejects.toThrow(NOT_LAID_OUT);
    expect(chemAtHand.mock.calls).toEqual([["smiles"]]);
    plugin.atHand = true;
    await structureFromSmiles(SULFINATE);
    expect(request.mock.calls).toEqual([["from_smiles", { smiles: SULFINATE }]]);
    // (and so where the door lays out a drawing that states no configuration at it)
    door.refuses = false;
    door.statesNothing = true;
    request.mockClear();
    await structureFromSmiles(SULFINATE);
    expect(request.mock.calls).toEqual([["from_smiles", { smiles: SULFINATE }]]);
    plugin.atHand = false;
    await expect(structureFromSmiles(SULFINATE)).rejects.toThrow(NOT_LAID_OUT);
    plugin.atHand = true;
    door.statesNothing = false;
    // (laid out showing all the text gives, it is put down as the door laid it out: the plugin not asked - a centre with a lone pair
    //  the engine draws, a sulfoxide's S)
    request.mockClear();
    const sulfoxide = await structureFromSmiles("C[S@@](=O)c1ccccc1");
    expect(sulfoxide.bonds.some((b) => b.stereo === "up" || b.stereo === "down")).toBe(true);
    expect((await structureFromSmiles("C[C@H](N)O")).atoms.map((a) => a.el)).toEqual(["C", "C", "N", "O"]);
    expect(request).not.toHaveBeenCalled();
  });

  it("is never asked of the plugin where Meno's engine lays it out", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    plugin.atHand = true;
    await structureFromSmiles("CCO");
    expect(request).not.toHaveBeenCalled();
  });

  it("is laid out once, by the door, its drawing never made on the page's thread first (utils/smilesDrawn `drawnFromSmiles`)", async () => {
    const { structureFromSmiles, smilesBlock } = await import("./fromSmiles");
    engine.onThread = 0;
    laidOut.mockClear();
    await structureFromSmiles("CC(=O)Oc1ccccc1C(=O)O");
    // (one call of the door, for the SMILES not yet laid out - its atoms on one point)
    expect(laidOut.mock.calls.length).toBe(1);
    expect(laidOut.mock.calls[0][6]).toBe(true);
    expect(new Set((laidOut.mock.calls[0][0] as { atoms: { x: number; y: number }[] }).atoms.map((a) => `${a.x},${a.y}`))).toEqual(new Set(["0,0"]));
    await smilesBlock("CCO");
    expect(engine.onThread).toBe(0);
  });
});

describe("a SMILES given alone, as the MOL block of Meno's drawing of it (smilesBlock)", () => {
  it("is the block of its atoms, text after a space ignored; none where it is not read or not laid out", async () => {
    const { smilesBlock } = await import("./fromSmiles");
    const block = (await smilesBlock("CCO ethanol"))!;
    expect(block).toContain("M  V30 COUNTS 3 2 ");
    expect(await smilesBlock("CC(C")).toBeNull();
    engine.fails = true;
    expect(await smilesBlock("CCO")).toBeNull();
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
