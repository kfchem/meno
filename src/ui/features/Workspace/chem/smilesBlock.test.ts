/** A SMILES with the block between bars after it, put on the page and copied off it: a racemate stays one, R1 and R2 stay two. */
import { describe, expect, it } from "vitest";
import { identityText } from "../../../../lib/chem/identity";
import type { Model } from "../store/types";
import { enterDoes, fieldReadings, fieldRows } from "../quickAddSmiles";
import { looksLikeSmiles } from "../utils/looksLikeSmiles";
import { smilesListIn } from "../utils/smilesList";
import { labelTextOf } from "../utils/labelTyping";
import { drawnWritten, smilesToCopy } from "./drawnSmiles";
import { drawnText } from "./drawnText";
import { structureFromSmiles } from "./fromSmiles";
import { identityInputOf, withGroups } from "./identityOf";

const put = (text: string, after?: "ignore") => structureFromSmiles(text, undefined, after) as Promise<Model & { unshown?: string[] }>;
const groups = (m: Model) => m.atoms.flatMap((a) => (a.stereoGroup ? [`${a.el}:${a.stereoGroup.kind}${a.stereoGroup.n ?? ""}`] : []));
const identity = (m: Model) => identityText(withGroups(identityInputOf(m).input, m));

describe("a SMILES with a block between bars, put on the page", () => {
  it.each([["typed", undefined], ["pasted", "ignore"]] as const)("%s: a racemate comes as one, and as neither hand", async (_, after) => {
    const racemate = await put("C[C@H](F)Cl |&1:1|", after);
    expect(groups(racemate)).toEqual(["C:and1"]);
    expect(racemate.unshown).toBeUndefined();
    expect(identity(racemate)).toBe(identity(await put("C[C@@H](F)Cl |&1:1|", after)));
    expect(identity(racemate)).not.toBe(identity(await put("C[C@H](F)Cl", after)));
    expect(identity(racemate)).not.toBe(identity(await put("C[C@H](F)Cl |o1:1|", after)));
  });

  it("keeps each centre's own group, and one whose H the text writes as an atom", async () => {
    expect(groups(await put("C[C@H](F)[C@@H](Cl)Br |o1:1,&2:3|"))).toEqual(["C:or1", "C:and2"]);
    expect(groups(await put("[H][C@](C)(F)Cl |&1:1|"))).toEqual(["C:and1"]);
    expect(groups(await put("C[C@H](F)Cl |a:1|"))).toEqual(["C:abs"]);
  });

  it("says a group no configuration is written for, a radical the hydrogens leave no room for, and a relative configuration", async () => {
    const plain = await put("CC(F)Cl |&1:1|");
    expect(groups(plain)).toEqual([]);
    expect(plain.unshown).toEqual(["Not drawn, of what the text says between its bars: the groups of centres with no configuration written."]);
    expect((await put("CC |^1:0|")).unshown).toEqual(["Not drawn, of what the text says between its bars: the radicals."]);
    expect((await put("C[C@H](F)Cl |r|")).unshown).toEqual(["The text says that its configuration is relative, which hand it is not being known: it is drawn as written."]);
    expect((await put("C[C@H](F)Cl |r,&1:1|")).unshown).toBeUndefined();
  });

  it("a carbene is the singlet or the triplet the block says, with nothing left to say of it", async () => {
    const [open, singlet, triplet] = [await put("[CH2]"), await put("[CH2] |^3:0|"), await put("[CH2] |^4:0|")];
    expect(open.unshown).toHaveLength(1);
    expect([singlet.atoms[0].radical, singlet.unshown]).toEqual(["singlet", undefined]);
    expect([triplet.atoms[0].radical, triplet.unshown]).toEqual(["triplet", undefined]);
    expect((await put("[CH3] |^1:0|")).atoms[0].radical).toBe("doublet");
  });

  it("R1 and R2 are two, and what is not held is said", async () => {
    // (each as one typed on the page or read from a file is, so that its number is raised: a lowered one is read as a count)
    const { atoms } = await put("*CC* |$_R1;;;_R2$|");
    expect(atoms.map((a) => [a.el, a.rgroups])).toEqual([["R#", [1]], ["C", undefined], ["C", undefined], ["R#", [2]]]);
    expect(labelTextOf(atoms[0])).toBe("R1");
    expect((await put("CCO |(0,0,;1,0,;2,0,),Sg:n:1:3:ht|", "ignore")).unshown).toEqual(["Not drawn, of what the text says between its bars: the layout and the repeat units' brackets."]);
  });

  it("is told from words where text is pasted, typed, or a line of a list", () => {
    expect(looksLikeSmiles("C[C@H](F)Cl |&1:1|")).toBe(true);
    expect(looksLikeSmiles("C[C@H](F)Cl |&1:1| a name")).toBe(false);
    expect(looksLikeSmiles("pipe |&1:1|")).toBe(false);
    // (typed in Quick Add's field, on empty page: the one reading, which Enter draws - never first a name to be looked up)
    const typed = { on: "point" as const, draw: () => {} };
    for (const text of ["C[C@H](F)Cl |&1:1|", "*CC* |$_R1;;;_R2$|"]) {
      const { readings, refused, group } = fieldReadings(text, true, typed);
      expect([readings.map((r) => r.as), refused, group]).toEqual([["smiles"], null, null]);
      expect(enterDoes(fieldRows(readings, true, group), 0, false, group)).toBe("smiles");
    }
    const { rows } = smilesListIn("C[C@H](F)Cl |&1:1| first\nC[C@@H](F)Br |o1:1|\nCCO third")!;
    expect(rows.map(({ smiles, name }) => [smiles, name])).toEqual([["C[C@H](F)Cl |&1:1|", "first"], ["C[C@@H](F)Br |o1:1|", ""], ["CCO", "third"]]);
    expect(rows.every((r) => r.formula)).toBe(true);
  });
});

it("a formula beside a typed one counts what it has", () => {
  expect(fieldReadings("*CC* |$_R1;;;_R2$|", true).readings).toMatchObject([{ formula: "C2H4" }]);
  expect(fieldReadings("C[C@H](F)Cl |&1:1|", true).readings).toMatchObject([{ formula: "C2H4ClF" }]);
});

describe("a structure copied as SMILES", () => {
  it.each(["C[C@H](F)Cl |&1:1|", "C[C@H](F)[C@@H](Cl)Br |&1:1,3|", "C[C@H](F)[C@@H](Cl)Br |&1:3,o1:1|", "*CC* |$_R1;;;_R2$|", "*[C@H](F)C* |$_R1;;;;_R2$,&1:1|"])("%s copies as itself, nothing left unsaid, and comes back the same", async (text) => {
    const drawn = await put(text);
    const copied = smilesToCopy(drawn);
    expect(copied).toEqual({ smiles: text, left: [] });
    expect(drawnText(drawn, "smiles")).toBe(text);
    expect(identity(await put(copied.smiles))).toBe(identity(drawn));
  });

  it.each(["C[C@H](F)Cl", "*CC*", "C1=CC=CC=C1", "OC(=O)[C@@H](N)C", "C/C=C/C", "[CH3:1][OH:2]", "C[C@H](F)Cl |a:1|"])("%s, with no such group and no numbered R, has no block: the text every other path has", async (text) => {
    const drawn = await put(text);
    expect(smilesToCopy(drawn).smiles).toBe(drawnWritten(drawn).smiles);
    expect(smilesToCopy(drawn).smiles).not.toContain("|");
  });

  it("an R given its number on the page, or by a file, copies with it; one that is either of two as an open atom", async () => {
    const plain = await put("*CC*");
    const as = (rgroups: number[]) => ({ ...plain, atoms: plain.atoms.map((a, i) => (i ? a : { ...a, el: "R#", rgroups })) });
    expect(smilesToCopy(as([3])).smiles).toBe("*CC* |$_R3;;;$|");
    expect(smilesToCopy(as([1, 2])).smiles).toBe("*CC*");
  });

  it("what compares or keeps a structure by its SMILES has the text without a block, the group said to be left", async () => {
    const drawn = await put("C[C@H](F)Cl |&1:1|");
    expect(drawnWritten(drawn)).toMatchObject({ smiles: "CC(F)Cl", left: true });
    expect(smilesToCopy(drawn, false)).toMatchObject({ smiles: "CC(F)Cl", left: [2] });
    expect(drawnWritten(await put("*CC* |$_R1;;;_R2$|")).smiles).toBe("*CC*");
  });
});
