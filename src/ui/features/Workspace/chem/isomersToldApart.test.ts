/**
 * What the step *Stereoisomers* gives of a metal whose donors' places are drawn - the same places in every isomer, on the drawing or laid out
 * anew, and in its SMILES -, of a centre no drawing shows either form of, and of a double bond drawn straight on.
 */
import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { optionsOf } from "../workflow/kinds";
import { stereoisomersAnswer } from "../workflow/stereoisomers";
import { STEREO_OPTIONS } from "../workflow/stereoOptions";
import { madeDrawn, smilesArriving } from "./fromSmiles";
import { identityOfStructure, structureInputOf } from "./identityOf";
import { drawnBlocksOf, writtenFrom } from "./make3d";

/** A SMILES as the page draws it, its double bonds of either kind where it begins with `*`. */
async function rowOf(asked: string): Promise<Model> {
  const { atoms, bonds } = await smilesArriving(asked.replace("*", ""));
  return { atoms, bonds: asked.startsWith("*") ? bonds.map((b) => (b.order === 2 ? { ...b, stereo: "either" as const } : b)) : bonds };
}
const answerOf = (row: Model) => stereoisomersAnswer(drawnBlocksOf(row, row.atoms.map((x) => x.id)).map((b) => b.molblock), optionsOf(STEREO_OPTIONS, {}));
async function made(row: Model) {
  const a = await answerOf(row);
  if (!("made" in a) || "ask" in a) throw new Error(JSON.stringify(a));
  return { smiles: a.smiles!, said: a.properties?.stereoisomers_said?.value, drawn: await madeDrawn(a, undefined, writtenFrom(row)) };
}
const places = (m: Model) => new Set(m.atoms.map((a) => `${a.id} ${a.x.toFixed(4)} ${a.y.toFixed(4)}`));

/** Which donors lie across each metal, each by its element and how many it is bonded to. */
function across(m: Model): string {
  const g = structureInputOf(m).input;
  const donor = (x: number) => `${g.atoms[x].el}${g.bonds.filter((b) => b.a === x || b.b === x).length}`;
  return (g.arrangements ?? []).map((x) => x.pairs.map(([p, q]) => [donor(p), donor(q)].sort().join("-")).sort().join(" ")).join("/");
}

describe("a metal's donors stand in every stereoisomer as they are drawn", () => {
  it.each([
    ["cis, a palladium's phosphines", "Cl[Pd@SP3](<-P(C)(C)C(F)CC)(Cl)<-P(C)(C)C", "Cl1-P4 Cl1-P4", "@SP3"],
    ["trans, the same", "Cl[Pd@SP1](<-P(C)(C)C(F)CC)(Cl)<-P(C)(C)C", "Cl1-Cl1 P4-P4", "@SP1"],
    ["cis, a platinum's amines", "Cl[Pt@SP1](Cl)(<-NC)<-NCC(O)C", "Cl1-N2 Cl1-N2", "@SP1"],
    ["trans, the same", "Cl[Pt@SP2](Cl)(<-NC)<-NCC(O)C", "Cl1-Cl1 N2-N2", "@SP2"],
    ["trans, a platinum's amides", "N[Pt@SP3](Cl)(Cl)NCC(F)Cl", "Cl1-Cl1 N1-N2", ""],
    ["cis, the same", "N[Pt@SP1](Cl)(Cl)NCC(F)Cl", "Cl1-N1 Cl1-N2", ""],
    ["a cobalt's three Cl meridional, F across from N", "F[Co@OH1](Cl)(Cl)(Cl)(F)NCC(O)C", "Cl1-Cl1 Cl1-F1 F1-N2", "@OH"],
    ["the two F across", "F[Co@OH5](Cl)(Cl)(Cl)(F)NCC(O)C", "Cl1-Cl1 Cl1-N2 F1-F1", "@OH"],
    ["and its three Cl facial", "F[Co@OH3](Cl)(Cl)(Cl)(F)NCC(O)C", null, "@OH"],
  ])("%s", async (_, smiles, drawn, mark) => {
    const row = await rowOf(smiles);
    if (drawn) expect(across(row)).toBe(drawn);
    const got = await made(row);
    expect(got.drawn.map(across)).toEqual([across(row), across(row)]);
    expect(got.smiles.every((s) => s.includes(mark))).toBe(true);
    expect(new Set(got.drawn.map((m) => identityOfStructure(m).text)).size).toBe(2);
  });

  // (one of the two rings has no room on the drawing)
  it.each([
    ["cis", "*Cl[Pd@SP3](<-P1(C)CCCCC/C=C/CCCCC1)(Cl)<-P(C)(C)C", "Cl1-P4 Cl1-P4"],
    ["trans", "*Cl[Pd@SP1](<-P1(C)CCCCC/C=C/CCCCC1)(Cl)<-P(C)(C)C", "Cl1-Cl1 P4-P4"],
  ])("one laid out anew too: %s", async (_, smiles, drawn) => {
    const row = await rowOf(smiles);
    expect(across(row)).toBe(drawn);
    const got = (await made(row)).drawn;
    expect(got.length).toBeGreaterThan(1);
    const stood = places(row);
    expect(got.some((m) => [...places(m)].filter((p) => stood.has(p)).length < 3)).toBe(true);
    expect([...new Set(got.map(across))]).toEqual([drawn]);
  });
});

describe("a centre no drawing shows either form of", () => {
  it.each([
    ["CPC(F)Cl", 2, "P"],
    ["CC(O)CPc1ccccc1", 2, "P"],
    ["CC(O)C[AsH]C", 2, "As"],
    ["CPCC(O)CC(O)CPC", 3, "P"],
  ])("%s: each other centre's, every drawing another, said once", async (smiles, n, el) => {
    const got = await made(await rowOf(smiles));
    expect(got.drawn).toHaveLength(n);
    expect(new Set(got.smiles).size).toBe(n);
    expect(new Set(got.drawn.map((m) => identityOfStructure(m).text)).size).toBe(n);
    expect(got.drawn.some((m) => m.asCame || m.notShown)).toBe(false);
    expect(got.said).toBe(`not told apart: the two forms at ${el} with a hydrogen, which no drawing shows`);
  });
  it.each(["CPCC", "CC[AsH]C"])("%s alone: as it is drawn", async (smiles) => expect(await answerOf(await rowOf(smiles))).toMatchObject({ as: "drawn", properties: { stereoisomers_said: { value: expect.stringContaining("not told apart") } } }));
  it("a P with three carbons is told apart", async () => expect((await made(await rowOf("CP(CC)CCC"))).smiles).toHaveLength(2));
});

describe("a double bond drawn straight on", () => {
  it("is bent: the rest stands where it was drawn", async () => {
    const row = await rowOf("CC(F)C=CC(C)O");
    const got = await made(row);
    expect(got.drawn).toHaveLength(8);
    expect(new Set(got.drawn.map((m) => identityOfStructure(m).text)).size).toBe(8);
    const stood = places(row);
    // (the two atoms of the double bond in every one)
    for (const m of got.drawn) expect([...places(m)].filter((p) => stood.has(p)).length).toBeGreaterThanOrEqual(2);
  });
});
