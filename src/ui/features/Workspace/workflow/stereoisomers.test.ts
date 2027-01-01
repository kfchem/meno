import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChemClient } from "../../../../lib/roles/client";
import { drawnGroupsOf } from "../../../../lib/chem/stereoOpen";
import { configurationKey } from "../../../../lib/chem/perception/stereo/configuration";
import { NotInTime } from "../../../../lib/work/keptWorker";
import { v2000 } from "../../../../lib/chem/testdata/v2000";
import { HEXAGON, v3000 } from "../../../../lib/chem/testdata/v3000";
import { identityText, type IdentityInput } from "../../../../lib/chem/identity";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { identityOfStructure } from "../chem/identityOf";
import { drawnBlocksOf } from "../chem/make3d";
import { madeDrawn } from "../chem/fromSmiles";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { sameStereoisomer, stereoisomersAnswer, stereoisomersHow } from "./stereoisomers";
import { STEREO_OPTIONS } from "./stereoOptions";
import { optionsOf } from "./kinds";
import { howOf, kindSaid } from "./kindSaid";
import { asAnswered, type DrawnMade } from "./programs";
import { answerRespelt, askedAs, questionOn, readAsked, wordsOf } from "./asked";
import type { AskedQuestion, StepRan, WorkflowStep } from "../store/types";

/** The count off the page, as it is, watched (chem/decidingOff `countedOff`). */
const { counting } = vi.hoisted(() => ({ counting: vi.fn() }));
vi.mock("../chem/decidingOff", async (whole) => {
  const real = await whole<typeof import("../chem/decidingOff")>();
  counting.mockImplementation(real.countedOff);
  return { ...real, countedOff: counting };
});

beforeEach(() => {
  counting.mockClear();
});

const DEFAULTS = optionsOf(STEREO_OPTIONS, {});
/** Butan-2-ol, drawn flat: its carbinol carbon open - Meno counts two. */
const BUTANOL = v2000(["C", "C", "C", "C", "O"], [[0, 1, 1], [1, 2, 1], [2, 3, 1], [1, 4, 1]]);
/** A SMILES drawn as the page draws it, as the blocks a step gets. */
const drawn = (smiles: string) => {
  const model = drawnFromSmiles(smiles);
  return drawnBlocksOf(model, model.atoms.map((a) => a.id)).map((b) => b.molblock);
};
const made = async (molblocks: readonly string[], options = DEFAULTS): Promise<DrawnMade> => {
  const a = await stereoisomersAnswer(molblocks, options);
  if (!("made" in a) || "ask" in a) throw new Error(JSON.stringify(a));
  return a;
};

describe("Stereoisomers, Meno's", () => {
  it("says on its card what each of its numbers bounds, never a bare number (docs/WORKFLOWS.md, *Stereoisomers*)", () => {
    expect(kindSaid("stereoisomers").how).toBe(stereoisomersHow);
    expect(howOf(STEREO_OPTIONS, {}, stereoisomersHow)).toBe("Stereo left open: Every stereoisomer \u00b7 at most 32 stereoisomers of one \u00b7 30 s to look at one");
    expect(howOf(STEREO_OPTIONS, { open: "aside", most: 8, within: 5 }, stereoisomersHow)).toBe("Stereo left open: Set aside \u00b7 at most 8 stereoisomers of one \u00b7 5 s to look at one");
  });

  it("keeps one as drawn where nothing is left open", async () => {
    expect(await stereoisomersAnswer([v2000(["C", "C", "O"], [[0, 1, 1], [1, 2, 1]])], DEFAULTS)).toEqual({ as: "drawn" });
  });

  it("makes each stereoisomer of what is left open, its configuration beside its drawing, in the order of their SMILES", async () => {
    const a = await made([BUTANOL]);
    expect(a.made).toHaveLength(2);
    expect(a.smiles).toEqual([...a.smiles!].sort());
    // (its carbinol carbon, atom 1, once of each hand; the drawing says neither)
    expect(a.configurations!.map((c) => c!.centres.map((x) => [x.atom, x.neighbours]))).toEqual([[[1, [0, 2, 4]]], [[1, [0, 2, 4]]]]);
    expect(a.configurations!.map((c) => c!.centres[0].sense).sort()).toEqual([-1, 1]);
    expect(a.properties).toBeUndefined();
    const [one, other] = a.smiles!;
    expect(sameStereoisomer(one, other)).toBe(false);
    expect(["C[C@H](O)CC", "C[C@@H](O)CC"].map((x) => a.smiles!.filter((y) => sameStereoisomer(x, y)).length)).toEqual([1, 1]);
  });

  // (how many, by hand: lib/chem/isomersKnown.test.ts)
  it.each([
    ["butane-2,3-diol: a pair and the meso form", "CC(O)C(C)O", 3],
    ["but-2-ene", "CC=CC", 2],
    ["pent-3-en-2-ol", "CC=CC(C)O", 4],
    ["1,2-dimethylcyclohexane", "CC1CCCCC1C", 3],
    ["norbornan-2-ol: exo and endo, each of two hands", "OC1CC2CCC1C2", 4],
    ["norbornene oxide: exo and endo", "C1CC2CC1C1OC21", 2],
    ["scopine", "CN1C2CC(O)CC1C1OC21", 4],
    ["alpha-pinene oxide: the oxygen on either face, each of two hands", "CC1(C)C2CC1C1(C)OC1C2", 4],
    ["cyclohexene oxide: cis, and the two hands of trans", "C1CCC2OC2C1", 3],
    ["an ion pair, its cation's centre open", "CC([NH3+])CC.[Cl-]", 2],
  ])("draws each stereoisomer of %s, and each drawing reads back as that one", async (_name, smiles, count) => {
    const a = await made(drawn(smiles));
    expect(a.smiles).toHaveLength(count);
    const written = a.smiles!.map((x) => identityText(smilesInput(x) as unknown as IdentityInput));
    expect(new Set(written).size).toBe(count);
    const models = await madeDrawn(a);
    expect(models.map((m) => identityOfStructure(m).text)).toEqual(written);
  });

  it("writes a centre in a SMILES only where it is one: not the carbon of two methyls", async () => {
    const a = await made(drawn("CC1(C)C2CC1C1(C)OC1C2"));
    expect(a.smiles!.every((x) => /^CC1\(C\)/.test(x))).toBe(true);
  });

  it("keeps one as drawn where its rings allow only one of what it leaves open", async () => {
    // (norbornane: its two bridgeheads, held together; bicyclo[2.2.2]octene's oxide: the oxygen on either face of the one ring is the same)
    expect(await stereoisomersAnswer(drawn("C1CC2CCC1C2"), DEFAULTS)).toEqual({ as: "drawn" });
    expect(await stereoisomersAnswer(drawn("C1CC2CCC1C1OC21"), DEFAULTS)).toEqual({ as: "drawn" });
  });

  it("says what is left out of those it makes, and which of them are not known to hold, and why", async () => {
    const said = (value: string) => ({ stereoisomers_said: { value, unit: "none", method: "Meno's count of stereoisomers" } });
    expect((await made(drawn("C1CC2CC1C1OC21"))).properties).toEqual(said("left out: a bridgehead turned into its cage; a small ring joined trans"));
    // (cyclohexene oxide's trans forms, a pair: the cis one, the same as its mirror image, is said nothing of)
    const oxide = await made(drawn("C1CCC2OC2C1"));
    const cis = oxide.smiles!.findIndex((x) => sameStereoisomer(x, "C1CC[C@@H]2O[C@@H]2C1"));
    const trans = [1, 2, 3].filter((k) => k !== cis + 1);
    expect(oxide.properties).toEqual(said(`not known to hold: ${trans.join(", ")} of 3 (a ring of three joined trans to a ring of six)`));
  });

  it("sets aside, saying why: too many, whole; too long, alone; left open, as its option says", async () => {
    expect(await stereoisomersAnswer([BUTANOL], { ...DEFAULTS, most: 1 })).toEqual({ aside: "more than the 1 stereoisomers made of one (up to 2)", kind: "too many" });
    expect(await stereoisomersAnswer([BUTANOL], { ...DEFAULTS, open: "aside" })).toEqual({ aside: "stereo left open: 2 stereoisomers", kind: "stereo open" });
    counting.mockRejectedValueOnce(new NotInTime());
    expect(await stereoisomersAnswer([BUTANOL], { ...DEFAULTS, within: 5 })).toEqual({ aside: "took more than 5 s to examine", kind: "too long" });
    expect(counting.mock.lastCall![2]).toBe(5000);
  });

  it("sets aside an allene's axis left open", async () => {
    const allene = v2000(["C", "C", "C", "C", "C"], [[0, 1, 1], [1, 2, 2], [2, 3, 2], [3, 4, 1]]);
    expect(await stereoisomersAnswer([allene], DEFAULTS)).toEqual({ aside: "an allene's axis left open, which a drawing in 2D cannot give", kind: "axis" });
  });

  it("passes by a C=N whose E/Z is none of its own, and says so on what it keeps or makes", async () => {
    // (a guanidine: CN=C(N)NCC(O)C, its C=N of either configuration and its carbinol carbon open)
    const guanidine = v2000(["C", "N", "C", "N", "N", "C", "C", "O", "C"], [[0, 1, 1], [1, 2, 2], [2, 3, 1], [2, 4, 1], [4, 5, 1], [5, 6, 1], [6, 7, 1], [6, 8, 1]]);
    const note = {
      stereo_not_enumerated: {
        value: "E/Z of 1 C=N not enumerated: its double bond moves with a hydrogen on an N, O or S beside it (an amidine, a guanidine, an imidic acid) - no configuration of its own",
        unit: "none",
        method: "C=N bonds whose E/Z moves by tautomerism (InChI Technical Manual v1.04)",
      },
    };
    const a = await made([guanidine]);
    expect(a.made).toHaveLength(2);
    expect(a.properties).toEqual(note);
    expect(a.configurations!.every((c) => !c!.doubles.length)).toBe(true);
    // (nothing else open: kept as drawn, said so)
    const alone = v2000(["C", "N", "C", "N", "N"], [[0, 1, 1], [1, 2, 2], [2, 3, 1], [2, 4, 1]]);
    expect(await stereoisomersAnswer([alone], DEFAULTS)).toEqual({ as: "drawn", properties: note });
  });

  it("sets aside one Meno cannot read", async () => {
    expect(await stereoisomersAnswer(["no block"], DEFAULTS)).toEqual({ aside: "Meno could not read it", kind: "unreadable" });
  });

  it("keeps the answer given to a question whose stereoisomers were written otherwise when it was asked, and to no other", () => {
    const ask = { kind: "stereo" as const, said: "1 stereocentre", atoms: [1], bonds: [] as [number, number][], every: 2 };
    const before = questionOn("row", { ...ask, choices: ["CC[C@H](C)O", "CC[C@@H](C)O"] });
    const now = questionOn("row", { ...ask, choices: ["C[C@@H](O)CC", "C[C@H](O)CC"] });
    const step = (q: AskedQuestion, choice: string) => ({ answers: { [q.key]: { choice } }, ran: { answered: [{ ...q, chosen: choice }] } as unknown as StepRan }) as Pick<WorkflowStep, "answers" | "ran">;
    // (CC[C@H](C)O, from the ethyl: H, CH3, O anticlockwise; from the methyl, H, O, ethyl anticlockwise - C[C@H](O)CC: the same one, two swaps)
    expect(answerRespelt(step(before, "CC[C@H](C)O"), now, sameStereoisomer)?.choice).toBe(now.choices.find((c) => sameStereoisomer(c, "CC[C@H](C)O")));
    expect(answerRespelt(step(before, "every"), now, sameStereoisomer)?.choice).toBe("every");
    expect(answerRespelt(step(before, "every"), questionOn("another", { ...ask, choices: now.choices }), sameStereoisomer)).toBeUndefined();
    expect(answerRespelt(step(questionOn("row", { ...ask, choices: ["CC[C@H](N)O", "CC[C@@H](N)O"] }), "every"), now, sameStereoisomer)).toBeUndefined();
  });
});

describe("Stereoisomers by a plugin chosen to find them", () => {
  type Made = { sense: number; smiles: string; molblock?: string; error?: string };
  const conf = (sense: number) => ({ centres: [{ atom: 1, neighbours: [0, 2, 4], sense }], doubles: [] });
  /** The plugin, scripted: what it was asked, and what it answers - butan-2-ol's stereoisomers, by their sense, or another answer whole. */
  function plugin(answer: Made[] | Record<string, unknown>, configurations = false) {
    const asked: { op: string; args: Record<string, unknown>; ms?: number }[] = [];
    const chem = {
      request: async (op: string, args: Record<string, unknown>, ms?: number) => {
        asked.push({ op, args, ms });
        return Array.isArray(answer) ? { isomers: answer.map(({ sense, ...i }) => ({ ...i, configured: conf(sense), ...(configurations ? { configuration: conf(sense) } : {}) })), free: !answer.length } : answer;
      },
    } as unknown as ChemClient;
    return { chem, asked };
  }
  const TWO: Made[] = [{ sense: 1, smiles: "C[C@H](O)CC", molblock: "second" }, { sense: -1, smiles: "C[C@@H](O)CC", molblock: "first" }];

  it("asks it once for all of them, as the options say - and gives what it finds as it is, in the order of their SMILES", async () => {
    const { chem, asked } = plugin(TWO);
    expect(await stereoisomersAnswer([BUTANOL], DEFAULTS, chem)).toEqual({ made: ["first", "second"], smiles: ["C[C@@H](O)CC", "C[C@H](O)CC"] });
    expect(asked).toEqual([{ op: "stereoisomers", args: { molblocks: [BUTANOL], open: { atoms: [1], bonds: [] }, configured: { centres: [], doubles: [] }, notEnumerated: [], most: 32, whole: true, withinMs: 30_000, inThreeD: true, drawings: true }, ms: 150_000 }]);
    expect(counting).not.toHaveBeenCalled();
    // (each with the configuration it was made with, where the plugin sends it)
    expect(await stereoisomersAnswer([BUTANOL], DEFAULTS, plugin(TWO, true).chem)).toMatchObject({ made: ["first", "second"], configurations: [conf(-1), conf(1)] });
  });

  it("keeps one as drawn where it finds one alone, though Meno counts two", async () => {
    expect(await stereoisomersAnswer([BUTANOL], DEFAULTS, plugin(TWO.slice(0, 1)).chem)).toEqual({ as: "drawn" });
  });

  it("sets aside in its words: too many, too long, another than was given, one it could not draw - and none drawn where they are set aside", async () => {
    expect(await stereoisomersAnswer([BUTANOL], DEFAULTS, plugin({ tooMany: { counted: 33, bound: 64 } }).chem)).toEqual({ aside: "more than the 32 stereoisomers made of one (up to 64)", kind: "too many" });
    expect(await stereoisomersAnswer([BUTANOL], { ...DEFAULTS, within: 5 }, plugin({ tooLong: true }).chem)).toEqual({ aside: "took more than 5 s to examine", kind: "too long" });
    const adduct = plugin([TWO[0], { sense: -1, smiles: "b", error: "its coordination bond from N could not be written back as drawn" }]);
    expect(await stereoisomersAnswer([BUTANOL], DEFAULTS, adduct.chem)).toEqual({ aside: "its coordination bond from N could not be written back as drawn", kind: "drawing" });
    const aside = plugin(TWO);
    expect(await stereoisomersAnswer([BUTANOL], { ...DEFAULTS, open: "aside" }, aside.chem)).toEqual({ aside: "stereo left open: 2 stereoisomers", kind: "stereo open" });
    expect(aside.asked[0].args.drawings).toBeUndefined();
  });
});

describe("Stereoisomers of a structure with AND and OR groups (foundation part 7)", () => {
  // (trans-2-methylcyclohexan-1-ol, its two centres and1)
  const ring = HEXAGON.map((p) => ({ el: "C", ...p }));
  const ringBonds = [0, 1, 2, 3, 4, 5].map((k) => ({ a: k, b: (k + 1) % 6, order: 1 }));
  const atoms = [...ring, { el: "O", x: 0, y: 3 }, { el: "C", x: 2.598, y: 1.5 }];
  const bonds = [...ringBonds, { a: 0, b: 6, order: 1, stereo: "up" as const }, { a: 1, b: 7, order: 1, stereo: "down" as const }];
  const RACEMATE = v3000(atoms, bonds, [{ name: "STERAC1", atoms: [0, 1] }]);
  const read = drawnGroupsOf([RACEMATE])!.read;
  /** Which of the ring's two centres are turned from how they are drawn, in each made. */
  const turned = (a: DrawnMade) => a.configurations!.map((c) => c!.centres.filter((x) => configurationKey({ centres: [x], doubles: [] }) !== configurationKey({ centres: [read.get(x.atom)!], doubles: [] })).map((x) => x.atom));

  it("makes each half, the half as drawn first - though nothing is left open - says which they are, and draws each as itself, in no group", async () => {
    const a = await made([RACEMATE]);
    expect(turned(a)).toEqual([[], [0, 1]]);
    expect(a.properties?.stereo_groups?.value).toBe("in order: and1 as drawn; and1 turned over");
    expect(a.made.every((m) => !m.includes("COLLECTION") && !/CFG=/.test(m))).toBe(true);
    expect((await madeDrawn(a)).map((m) => identityOfStructure(m).text)).toEqual(a.smiles!.map((x) => identityText(smilesInput(x) as unknown as IdentityInput)));
    // (nothing open, so set aside never applies to them)
    expect(turned(await made([RACEMATE], optionsOf(STEREO_OPTIONS, { open: "aside" })))).toEqual([[], [0, 1]]);
  });

  it("set to ask, asks which half of an OR group it is, the half as drawn first - and nothing of an AND group, which is a mixture of both", async () => {
    const ask = optionsOf(STEREO_OPTIONS, { open: "ask" });
    expect(turned(await made([RACEMATE], ask))).toEqual([[], [0, 1]]);
    const one = v3000(atoms, bonds, [{ name: "STEREL1", atoms: [0, 1] }]);
    const a = await stereoisomersAnswer([one], ask);
    if (!("ask" in a)) throw new Error("nothing asked");
    const [asDrawn, over] = a.made.smiles!;
    expect(a.ask).toEqual({ kind: "half", said: "or1: one of the two, not known which", atoms: [0, 1], bonds: [], choices: [asDrawn, over], every: 2 });
    expect(asAnswered(a, over)).toMatchObject({ made: [a.made.made[1]], smiles: [over], chosen: { at: 1, of: 2 } });
    expect(asAnswered(a, "every")).toMatchObject({ made: a.made.made });
    expect(asAnswered(a, "aside")).toEqual({ aside: "or1: one of the two, not known which, set aside when asked", kind: "one of the two" });
    // (set to make every one, both halves are made as before)
    expect(turned(await made([one]))).toEqual([[], [0, 1]]);
    // (as the card says it, and as a file has it; with stereo left open beside it, which stereoisomer)
    const q = questionOn("row", a.ask);
    expect(readAsked(JSON.parse(JSON.stringify([q, { ...q, kind: "toString" }])))).toEqual([q]);
    expect([askedAs([q]), askedAs([q, { kind: "stereo" }]), wordsOf(q).map(([, name]) => name)]).toEqual(["Which of the two?", "Which stereoisomer?", ["Both", "Set aside"]]);
  });

  it("asks nothing where an OR and an AND group are in one structure: a half of it chosen would leave the mixture out", async () => {
    const mixed = v3000(atoms, bonds, [{ name: "STEREL1", atoms: [0] }, { name: "STERAC1", atoms: [1] }]);
    expect(turned(await made([mixed], optionsOf(STEREO_OPTIONS, { open: "ask" })))).toEqual([[], [0], [1], [0, 1]]);
  });

  it("keeps a meso form, its two centres one group, as drawn: turned over it is the same compound", async () => {
    // (cis-1,2-dimethylcyclohexane, both methyls up)
    const cis = v3000([...ring, { el: "C", x: 0, y: 3 }, { el: "C", x: 2.598, y: 1.5 }], [...ringBonds, { a: 0, b: 6, order: 1, stereo: "up" as const }, { a: 1, b: 7, order: 1, stereo: "up" as const }], [{ name: "STERAC1", atoms: [0, 1] }]);
    expect(await stereoisomersAnswer([cis], DEFAULTS)).toEqual({ as: "drawn" });
  });
});
