/** A name typed in Quick Add's field or pasted, read by Meno itself (docs/EDITOR-2D.md, *A name typed or pasted*): what is asked, the rows it gives, and what it leaves as it was. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { readName } from "../../../lib/chem/names/read";
import { withBlock } from "../../../lib/chem/smilesBlock";
import { compoundNamed, mayBeName, NameOfSeveral, namesListed } from "./chem/namesTyped";
import { namesRead } from "./chem/patternOff";
import { NameRows } from "./QuickAdd";
import { enterDoes, fieldReadings, fieldRows, nameReadings, readingSaid, withNames } from "./quickAddSmiles";
import { drawnFromSmiles } from "./utils/smilesDrawn";

const field = (text: string) => withNames(fieldReadings(text, true), nameReadings(text, readName(text)));

describe("a name typed", () => {
  it("is a row with its formula, which Enter draws, before the look-up", () => {
    const read = field("(2R)-2-chlorobutan-1-ol");
    expect(read.readings.map(readingSaid)).toEqual(["(2R)-2-chlorobutan-1-ol \u00b7 C4H9ClO"]);
    expect(fieldRows(read.readings, false).rows).toBe(1);
    const rows = fieldRows(read.readings, true);
    expect([rows.rows, rows.first, enterDoes(rows, rows.first, false), enterDoes(rows, 1, false)]).toEqual([2, 0, "name", "look up"]);
  });
  it("of several compounds gives a row each", () => {
    const { readings } = field("dichlorobenzene");
    expect(readings.map((r) => r.as)).toEqual(["name", "name", "name"]);
    expect(new Set(readings.map((r) => r.as === "name" && r.smiles)).size).toBe(3);
    expect(fieldRows(readings, true).first).toBe(-1);
  });
  it("of an ester without its space gives the ester, and the anion after it where that is one compound too", () => {
    const smiles = (text: string) => field(text).readings.map((r) => r.as === "name" && r.smiles);
    expect(smiles("methylbenzoate")).toEqual(smiles("methyl benzoate"));
    expect(smiles("ethylacetate")).toEqual(["O(C(=O)C)CC", "[O-]C(=O)CCC"]);
  });
  it("of several compounds: each row says the name Meno writes for its own, whole, and how many more there are", async () => {
    const [read] = await namesRead(["dichlorobenzene"], undefined, 2);
    const rows = nameReadings("dichlorobenzene", read);
    expect(rows.map((r) => r.name)).toEqual([...new Set(rows.slice(0, 2).map((r) => r.name)), undefined]);
    expect(rows.slice(0, 2).every((r) => /^1,[234]-dichlorobenzene$/.test(r.name!))).toBe(true);
    const html = renderToStaticMarkup(createElement(NameRows, { rows: rows.slice(0, 2), more: 1, chosen: undefined, onChoose: () => undefined }));
    for (const r of rows.slice(0, 2)) expect(html).toContain(`>${r.name} \u00b7 `);
    expect([html.includes("truncate"), html.includes("and 1 more")]).toEqual([false, true]);
  });
  it("comes before the text set as words at a point, and after the words of an arrow", () => {
    const names = nameReadings("pentan-2-ol", readName("pentan-2-ol"));
    const words = (over: boolean) => withNames({ readings: [{ typed: "pentan-2-ol", as: "words", over }], group: null, refused: null }, names).readings.map((r) => r.as);
    expect([words(false), words(true)]).toEqual([["name", "words"], ["words", "name"]]);
  });
});

describe("a racemate by its name", () => {
  // (P-93.1.3 rac and P-91.2.1.2.1 trans, which says how two centres stand and not which hand; of an alanine the one centre is atom 2 of N, C, C)
  const block = (text: string) => withBlock(text).block;
  it("is pasted with the block that says both hands, and drawn with it", async () => {
    const dl = (await compoundNamed("DL-alanine")) as { smiles: string };
    expect(block(dl.smiles)).toMatch(/^\|&1:\d\|$/);
    expect(drawnFromSmiles(dl.smiles, "flat", true).atoms.map((a) => a.stereoGroup?.kind).filter(Boolean)).toEqual(["and"]);
    const trans = (await compoundNamed("trans-cyclohexane-1,2-diol")) as { smiles: string };
    expect(block(trans.smiles)).toMatch(/^\|o1:\d,\d\|$/);
    expect(block(((await compoundNamed("L-alanine")) as { smiles: string }).smiles)).toBeUndefined();
  });
  it("keeps it on the field's row and in a list of names", async () => {
    const row = field("DL-alanine").readings[0];
    expect(row).toMatchObject({ as: "name", smiles: expect.stringMatching(/ \|&1:\d\|$/) });
    const list = (await namesListed("DL-alanine\nL-alanine"))!;
    expect(list.rows.map((e) => [block(e.smiles), e.name])).toEqual([[expect.stringMatching(/^\|&1:\d\|$/), "DL-alanine"], [undefined, "L-alanine"]]);
  });
});

describe("what is asked about as a name", () => {
  it("is one line more like a name than anything else", () => {
    for (const t of ["(2R)-2-chlorobutan-1-ol", "pyridin-2(1H)-one", "tert-butyl methyl ether", "N,N-diethylaniline"]) expect([t, mayBeName(t)]).toEqual([t, true]);
    for (const t of ["CCO", "C[C@H](O)CC", "[#6]~[#7]", "C6H12O6", "THF", "5", "rt", "10%", "the mixture was stirred at reflux overnight", "pentan-2-ol\nhexan-2-ol"]) expect([t, mayBeName(t)]).toEqual([t, false]);
  });
});

describe("a name pasted", () => {
  it("is its compound's SMILES; of several compounds, or on several lines, a list to choose from", async () => {
    expect(await compoundNamed(" 2-methylpentan-3-ol ")).toHaveProperty("smiles");
    expect(await compoundNamed("overnight")).toBeNull();
    const several = await compoundNamed("dichlorobenzene").catch((e: unknown) => e);
    expect(several instanceof NameOfSeveral && several.list.rows.map((r) => r.name)).toEqual(["1,2-dichlorobenzene", "1,3-dichlorobenzene", "1,4-dichlorobenzene"]);
    // (an ester without its space, and the anion the same letters name)
    const apart = (await compoundNamed("methyl benzoate")) as { smiles: string };
    expect(apart).toHaveProperty("smiles");
    expect(await compoundNamed("methylbenzoate")).toHaveProperty("smiles", apart.smiles);
    const both = await compoundNamed("ethylacetate").catch((e: unknown) => e);
    expect(both instanceof NameOfSeveral && both.list.rows).toHaveLength(2);
    expect((await namesListed("pentan-2-ol\nhexan-3-one"))?.rows.map((r) => r.name)).toEqual(["pentan-2-ol", "hexan-3-one"]);
  });
  it("is words where a line of it is no name", async () => {
    expect(await namesListed("pentan-2-ol\novernight")).toBeNull();
    expect(await namesListed("pentan-2-ol")).toBeNull();
  });
});
