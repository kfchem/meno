import { beforeEach, describe, expect, it, vi } from "vitest";
import { WILEY } from "../../../../lib/chem/style";
import type { Model } from "../store/types";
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

  it("numbers each atom with its atom class, and marks an atom left short of its H's a radical: one unpaired electron a doublet, an oxygen atom's two a triplet", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    expect((await structureFromSmiles("[CH3:1][CH2:2][OH:3]")).atoms.map((a) => a.map)).toEqual([1, 2, 3]);
    const tempo = await structureFromSmiles("CC1(C)CCCC(C)(C)N1[O]");
    expect(tempo.atoms.flatMap((a) => (a.radical ? [[a.el, a.radical]] : []))).toEqual([["O", "doublet"]]);
    expect((await structureFromSmiles("[O]")).atoms[0].radical).toBe("triplet");
    expect((await structureFromSmiles("[NH]")).atoms[0].radical).toBe("triplet");
    // (more than two short, none: a MOL file's RAD says no more; and an atom whose H's are all written, or a cation's, is none)
    expect((await structureFromSmiles("[C]")).atoms[0].radical).toBeUndefined();
    expect((await structureFromSmiles("[CH4:0]")).atoms[0]).not.toHaveProperty("map");
    expect((await structureFromSmiles("C[CH2+]")).atoms.some((a) => a.radical)).toBe(false);
    // (nor one written with more H's than the page counts: SH4's S, its valence kept)
    expect((await structureFromSmiles("[SH4]")).atoms[0]).toMatchObject({ el: "S", valence: 4 });
    expect((await structureFromSmiles("[SH4]")).atoms[0].radical).toBeUndefined();
  });

  it("reads a carbene as the singlet it is where an N, an O, an S or a halogen stands beside it, and says it is not given where nothing does", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    const { smilesSaid, withoutStereoOpen } = await import("./openSaid");
    const { blockOf } = await import("./blocks3d");
    const { speciesOf } = await import("../../../../lib/io/writers");
    const { undrawnHydrogens } = await import("./drawing");
    // (its multiplicity as a calculation is given it: of its atoms, hydrogens and all)
    const multiplicity = (m: Model) => {
      const hydrogens = [...undrawnHydrogens(m).values()].reduce((n, h) => n + h, 0);
      const atoms = [...m.atoms.map((a) => ({ ...a, z: 0 })), ...Array.from({ length: hydrogens }, () => ({ el: "H", x: 0, y: 0, z: 0 }))];
      return speciesOf({ atoms, bonds: [] })!.multiplicity;
    };
    const read = async (smiles: string) => {
      const drawn = await structureFromSmiles(smiles);
      const m = withoutStereoOpen(drawn) as Model;
      return { radicals: m.atoms.flatMap((a) => (a.radical ? [a.radical] : [])), multiplicity: multiplicity(m), rad: /RAD=(\d)/.exec(blockOf(m).molblock)?.[1], said: smilesSaid(drawn) };
    };
    // N-heterocyclic carbenes, unsaturated and saturated, a thiazolylidene; methoxymethylcarbene; CO, CS and an isocyanide written with a double bond; dichlorocarbene; silylene
    for (const smiles of ["CN1C=CN(C)[C]1", "CN1CCN(C)[C]1", "CN1C=CS[C]1", "CO[C]C", "[C]=O", "[C]=S", "CN=[C]", "Cl[C]Cl", "[SiH2]"])
      expect(await read(smiles), smiles).toEqual({ radicals: ["singlet"], multiplicity: 1, rad: "1", said: "" });
    // methylene, a dialkyl- and a diarylcarbene, one beside an ammonium's N, which has no lone pair: not given, said so, and never made a triplet
    for (const [smiles, where] of [
      ["[CH2]", "1st atom, [CH2]"],
      ["CC[C]CC", "3rd atom, [C]"],
      ["c1ccccc1[C]c1ccccc1", "7th atom, [C]"],
      ["C[N+](C)(C)[CH]", "5th atom, [CH]"],
    ])
      expect(await read(smiles), smiles).toEqual({
        radicals: [],
        multiplicity: 1,
        rad: undefined,
        said: `Its ${where}, is a carbene, and whether a singlet or a triplet is not given: a calculation takes a singlet unless given its multiplicity.`,
      });
    // a carbene on a metal, its line plain or lent: its pair the metal's, no electron unpaired, no hydrogen
    for (const smiles of ["CN1C=CN(C)[C]1[Ag]Cl", "CN1C=CN(C)[C]1->[Ag]Cl"]) expect(await read(smiles), smiles).toEqual({ radicals: [], multiplicity: 1, rad: undefined, said: "" });
    // the oxygen atom, the triplet it is
    expect(await read("[O]")).toEqual({ radicals: ["triplet"], multiplicity: 3, rad: "3", said: "" });
  });

  it("gives a carbon that lends its pair to a metal no unpaired electron and no hydrogen more, typed or pasted, cleaned up, and written and read again", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    const { withoutStereoOpen } = await import("./openSaid");
    const { blockOf } = await import("./blocks3d");
    const { laidOut: cleaned } = await import("./cleanUp");
    const { drawnSmiles } = await import("./drawnSmiles");
    const { undrawnHydrogens } = await import("./drawing");
    // (its atoms, hydrogens and all, and the electrons said unpaired of any)
    const of = (m: Model) => {
      const counts: Record<string, number> = { H: [...undrawnHydrogens(m).values()].reduce((n, h) => n + h, 0) };
      for (const { el } of m.atoms) counts[el] = (counts[el] ?? 0) + 1;
      return { counts, radicals: m.atoms.flatMap((a) => (a.radical ? [a.radical] : [])), rad: /RAD=/.test(blockOf(m).molblock) };
    };
    const plain = async (smiles: string, after?: "ignore") => withoutStereoOpen(await structureFromSmiles(smiles, undefined, after)) as Model;
    for (const [smiles, counts] of [
      // the silver chloride of a dimesityl and the gold chloride of a bis(diisopropylphenyl) imidazolylidene
      ["Cc1cc(C)cc(C)c1N1C=CN(c2c(C)cc(C)cc2C)[C]1->[Ag]Cl", { C: 21, H: 24, Ag: 1, Cl: 1, N: 2 }],
      ["CC(C)c1cccc(C(C)C)c1N1C=CN(c2c(C(C)C)cccc2C(C)C)[C]1->[Au]Cl", { C: 27, H: 36, Au: 1, Cl: 1, N: 2 }],
      ["[CH2]->[Fe]", { C: 1, H: 2, Fe: 1 }],
      ["[C-](#[O+])->[Fe]", { C: 1, H: 0, O: 1, Fe: 1 }],
      ["C[N+]#[C-]->[Au]Cl", { C: 2, H: 3, N: 1, Au: 1, Cl: 1 }],
    ] as const) {
      const known = { counts, radicals: [], rad: false };
      const typed = await plain(smiles);
      expect(of(typed), smiles).toEqual(known);
      expect(of(await plain(`${smiles} a name`, "ignore")), `${smiles}, pasted`).toEqual(known);
      const after = await cleaned(typed, WILEY);
      expect(of(after), `${smiles}, cleaned up`).toEqual(known);
      const written = drawnSmiles(after);
      const again = await plain(written);
      expect(of(again), `${written}, read again`).toEqual(known);
      expect(drawnSmiles(again)).toBe(written);
    }
  }, 60_000);

  it("keeps a configuration only an isotope makes, and draws it: each hand its own", { timeout: 120000 }, async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    const { withoutStereoOpen } = await import("./openSaid");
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
    expect((await structureFromSmiles("[Co@OH1-]123456.[N]17(CC[N]28CC(=O)O3)CC(=O)O4.C7C(=O)O5.C8C(=O)O6")).unshown).toEqual(["The drawing shows which groups at its 1st atom, [Co@OH1-], are across, but not which of two mirror images it is."]);
    expect((await structureFromSmiles("S[As@TB1](F)(Cl)(Br)N")).unshown).toBeUndefined();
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
    // (a sulfinate's S, its configuration given with its lone pair)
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
    door.refuses = true;
    expect(await smilesBlock("CCO")).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
});

describe("what is said of a structure read from a SMILES as it goes onto the page (smilesSaid)", () => {
  it("the stereo it leaves open, that it came as drawn, and each sentence of what its marks state that the drawing does not show - in that order", async () => {
    const { smilesSaid } = await import("./openSaid");
    expect(smilesSaid({})).toBe("");
    const unshown = ["Its 2nd atom, [As@TB1], is marked with the arrangement of a trigonal bipyramid, which the drawing does not show."];
    expect(smilesSaid({ unshown })).toBe(unshown[0]);
    expect(smilesSaid({ stereoOpen: { centres: 1, bonds: 0 }, asCame: "x", unshown })).toBe(`1 stereocentre not specified Drawn as it came: it could not be laid out. ${unshown[0]}`);
  });
});
