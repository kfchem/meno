import { afterEach, describe, expect, it } from "vitest";
import { constitutionKey, identity } from "../../../../lib/chem/identity";
import type { WorkspaceDocument } from "../document";
import { MENO } from "../../../../lib/chem/style";
import { smilesDrawing } from "../chem/fromSmiles";
import { forgetIdentities, identityKnown, IN_PLACE_MOST } from "../chem/identityOff";
import type { Bond, Model } from "../store/types";
import { drawnFromSmiles, smilesUnplaced } from "../utils/smilesDrawn";
import { structureInputOf } from "../workflow/entries";
import { SEEN_KINDS, seenId, type InScope } from "./scope";
import { search, searchAsked, searchMatching } from "./search";

const ENOL = "OC(=CC(=O)c1ccccc1)c1ccccc1-c1ccccc1";
/** The same compound written from the other end: its drawing's atoms in another order, so another input. */
const ENOL_FROM_THE_OTHER_END = "O=C(C=C(O)c1ccccc1-c1ccccc1)c1ccccc1";
/** Buckminsterfullerene. */
const C60 = "c12c3c4c5c1c1c6c7c2c2c8c3c3c9c4c4c%10c5c5c1c1c6c6c%11c7c2c2c7c8c3c3c8c9c4c4c9c%10c5c5c1c1c6c6c%11c2c2c7c3c3c8c4c4c9c5c1c1c6c2c3c41";
/** The enol drawn with its own hydrogen bond, O-H...O=C. */
const enolBonded = (): Model => {
  const plain = drawnFromSmiles(ENOL);
  const [oh, co] = plain.atoms.filter((a) => a.el === "O").map((a) => a.id);
  const own = { id: Math.max(...plain.bonds.map((b) => b.id)) + 1, a: oh, b: co, order: 1, hydrogen: true } as Bond;
  return { ...plain, bonds: [...plain.bonds, own] };
};
/** A page holding `m` alone, and a scope that sees it as structure 1. */
const pageOf = (m: Model): { d: WorkspaceDocument; s: InScope } => {
  const s = Object.fromEntries(SEEN_KINDS.map((k) => [k, [] as number[]])) as unknown as InScope;
  s.structure = [1];
  s.structureAtoms = new Map([[1, m.atoms.map((a) => a.id)]]);
  return { d: { model: m } as unknown as WorkspaceDocument, s };
};

let asked = 0;
class LaterWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  postMessage(m: { id: number; input: Parameters<typeof identity>[0]; kind?: "constitution" }) {
    asked++;
    const found = m.kind === "constitution" ? { text: constitutionKey(m.input), complete: true } : identity(m.input);
    setTimeout(() => this.onmessage?.({ data: { id: m.id, ok: true, found } } as MessageEvent), 0);
  }
  terminate() {}
}
afterEach(() => {
  delete (globalThis as { Worker?: unknown }).Worker;
  forgetIdentities();
});

describe("a conversation's search reads a structure as a record's key does: its own hydrogen bond no bond of it", () => {
  it("an enol drawn with its own hydrogen bond is the compound its SMILES names", () => {
    const { d, s } = pageOf(enolBonded());
    expect(search(d, s, ENOL, "same")).toEqual({ found: [seenId("structure", 1)] });
  });
  it("and is the same as the enol drawn without it", () => {
    const plain = drawnFromSmiles(ENOL);
    const { d, s } = pageOf(enolBonded());
    expect(search(d, s, ENOL, "same")).toEqual(search(pageOf(plain).d, pageOf(plain).s, ENOL, "same"));
  });
  it("its hydrogen bond holds no O-O bond", () => {
    const { d, s } = pageOf(enolBonded());
    expect(search(d, s, "OO", "holds")).toEqual({ found: [] });
    expect(search(d, s, "OC=CC=O", "holds")).toEqual({ found: [seenId("structure", 1)] });
  });
  it("what searchAsked asks of the worker is what the search reads: nothing asked again, nothing pending", async () => {
    (globalThis as { Worker?: unknown }).Worker = LaterWorker;
    asked = 0;
    forgetIdentities();
    const m = enolBonded();
    expect(m.atoms.length).toBeGreaterThan(IN_PLACE_MOST);
    const { d, s } = pageOf(m);
    await searchAsked(d, s, ENOL, "same");
    const after = asked;
    expect(after).toBeGreaterThan(0);
    expect(identityKnown(structureInputOf(m).input)).toBeDefined();
    expect(search(d, s, ENOL, "same")).toEqual({ found: [seenId("structure", 1)] });
    expect(asked).toBe(after);
  });
  it("what searchAsked asks is the structure as the search reads it, and the SMILES: both known once awaited, written differently (found in review)", async () => {
    (globalThis as { Worker?: unknown }).Worker = LaterWorker;
    forgetIdentities();
    const m = enolBonded();
    // (one compound, two inputs: asking the one does not answer the other)
    expect(JSON.stringify(structureInputOf(drawnFromSmiles(ENOL_FROM_THE_OTHER_END)).input)).not.toBe(JSON.stringify(structureInputOf(m).input));
    const { d, s } = pageOf(m);
    await searchAsked(d, s, ENOL_FROM_THE_OTHER_END, "same");
    expect(identityKnown(structureInputOf(m).input)).toBeDefined();
    expect(identityKnown(structureInputOf(drawnFromSmiles(ENOL_FROM_THE_OTHER_END)).input)).toBeDefined();
    expect(search(d, s, ENOL_FROM_THE_OTHER_END, "same")).toEqual({ found: [seenId("structure", 1)] });
  });
});

describe("a conversation's search asks a SMILES's mass numbers of what it searches (found in review)", () => {
  // (methanol drawn three ways: plain, its methyl deuterated, its carbon a carbon-13)
  const plain = pageOf(drawnFromSmiles("CO"));
  const deuterated = pageOf(drawnFromSmiles("[2H]C([2H])([2H])O"));
  const labelled = pageOf(drawnFromSmiles("[13CH3]O"));

  it("a deuterium asked for is held by a CD3, not by a CH3", () => {
    expect(search(deuterated.d, deuterated.s, "[2H]C", "holds")).toEqual({ found: [seenId("structure", 1)] });
    expect(search(plain.d, plain.s, "[2H]C", "holds")).toEqual({ found: [] });
  });

  it("a carbon-13 asked for is held by a 13CH3 only; a plain carbon asked for is held by both", () => {
    expect(search(labelled.d, labelled.s, "[13CH3]O", "holds")).toEqual({ found: [seenId("structure", 1)] });
    expect(search(plain.d, plain.s, "[13CH3]O", "holds")).toEqual({ found: [] });
    expect(search(labelled.d, labelled.s, "CO", "holds")).toEqual({ found: [seenId("structure", 1)] });
  });

  it("a compound asked to be the same is not its isotopologue", () => {
    expect(search(labelled.d, labelled.s, "CO", "same")).toEqual({ found: [] });
    expect(search(deuterated.d, deuterated.s, "[2H]C([2H])([2H])O", "same")).toEqual({ found: [seenId("structure", 1)] });
  });

  // (one mass number of the same element asked, not any other (found in review): methanol's carbon a carbon-14, its methyl tritiated)
  const c14 = pageOf(drawnFromSmiles("[14CH3]O"));
  const tritiated = pageOf(drawnFromSmiles("[3H]C([3H])([3H])O"));

  it("a carbon-13 asked for is not held by a carbon-14", () => {
    expect(search(c14.d, c14.s, "[13CH3]O", "holds")).toEqual({ found: [] });
    expect(search(c14.d, c14.s, "[14CH3]O", "holds")).toEqual({ found: [seenId("structure", 1)] });
    expect(search(c14.d, c14.s, "[13CH3]O", "same")).toEqual({ found: [] });
  });

  it("a deuterium asked for is not held by a tritium, nor a tritium by a deuterium", () => {
    expect(search(tritiated.d, tritiated.s, "[2H]C", "holds")).toEqual({ found: [] });
    expect(search(deuterated.d, deuterated.s, "[3H]C", "holds")).toEqual({ found: [] });
    expect(search(tritiated.d, tritiated.s, "[3H]C", "holds")).toEqual({ found: [seenId("structure", 1)] });
  });
});

describe("a conversation's search tells a quadruple bond from a triple one", () => {
  it("a structure of either holds the other's bond no more than it is the other compound", () => {
    const [four, three] = ["Cl[Mo]$[Mo]Cl", "Cl[Mo]#[Mo]Cl"].map((smiles) => pageOf(drawnFromSmiles(smiles)));
    const [there, not] = [{ found: [seenId("structure", 1)] }, { found: [] }];
    for (const [how, a, b] of [["holds", "[Mo]$[Mo]", "[Mo]#[Mo]"], ["same", "Cl[Mo]$[Mo]Cl", "Cl[Mo]#[Mo]Cl"]] as const) {
      expect([search(four.d, four.s, a, how), search(four.d, four.s, b, how)]).toEqual([there, not]);
      expect([search(three.d, three.s, a, how), search(three.d, three.s, b, how)]).toEqual([not, there]);
    }
  });

  it("finds the hand of a metal's chelates that was asked for, and not its mirror image", async () => {
    const tris = (n: 1 | 2) => `[Co@OH${n}+3]123456.[NH2]1CC[NH2]2.[NH2]3CC[NH2]4.[NH2]5CC[NH2]6`;
    const { d, s } = pageOf(await smilesDrawing(tris(1), MENO));
    expect(search(d, s, tris(1), "same")).toEqual({ found: [seenId("structure", 1)] });
    expect(search(d, s, tris(2), "same")).toEqual({ found: [] });
  });
});

/** A page of the structures `smiles`, each its own, in a scope that sees them all, numbered from 1. */
const pageOfMany = (smiles: readonly string[], drawn: (x: string) => Model = drawnFromSmiles): { d: WorkspaceDocument; s: InScope } => {
  const { s } = pageOf({ atoms: [], bonds: [] });
  const model: Model = { atoms: [], bonds: [] };
  s.structureAtoms = new Map();
  s.structure = smiles.map((x, k) => {
    const m = drawn(x);
    const [a0, b0] = [1000 * k, 1_000_000 + 1000 * k];
    model.atoms.push(...m.atoms.map((a) => ({ ...a, id: a.id + a0 })));
    model.bonds.push(...m.bonds.map((b, i) => ({ ...b, id: b0 + i, a: b.a + a0, b: b.b + a0 })));
    s.structureAtoms.set(k + 1, m.atoms.map((a) => a.id + a0));
    return k + 1;
  });
  return { d: { model } as unknown as WorkspaceDocument, s };
};

/** A structure as large as its drawing would take long to lay out: every atom at one place. */
const unplaced = (x: string): Model => smilesUnplaced(x).model;

describe("a search for a pattern", () => {
  const { d, s } = pageOfMany(["CC(=O)NC", "CC(=O)N(C)C", "CC(=O)OC", "CNC", "O=C1CCCN1", "c1ccccc1O"]);
  const found = async (smarts: string) => (await searchMatching(d, s, smarts)) as { found: string[]; couldNotTell?: string[] };

  it("finds the structures it is in, and no other: a free N-H beside a carbonyl", async () => {
    expect(await found("[NX3;H1]C=O")).toEqual({ found: ["structure:1", "structure:5"] });
    expect(await found("[NX3;H1][C;R]=O")).toEqual({ found: ["structure:5"] });
    expect(await found("[OX2H]c")).toEqual({ found: ["structure:6"] });
    expect(await found("[#92]")).toEqual({ found: [] });
  });

  it("says why a pattern is not read, and where", async () => {
    expect(await searchMatching(d, s, "[NX3;H1C=O")).toMatchObject({ why: expect.stringMatching(/^This SMARTS could not be read: .*\(character \d+\)$/) });
  });

  it("could not tell where it stops at its limit, never no", async () => {
    // (a fullerene's sixty atoms, and from each every walk along twelve to an atom that is not there: more ways than the limit)
    const cage = pageOfMany([C60, "CCO"]);
    expect(await searchMatching(cage.d, cage.s, `[$(${"*~".repeat(12)}[#92])]`)).toEqual({ found: [], couldNotTell: ["structure:1"] });
  });

  it("gives the page's thread back between structures: something waiting goes before it ends", async () => {
    const many = pageOfMany(Array.from({ length: 60 }, () => "CC(=O)NC1CCC2(CC1)OCCO2"));
    let went = 0;
    const waiting = setInterval(() => went++, 0);
    const all = (await searchMatching(many.d, many.s, `${"*~".repeat(9)}[#92]`)) as { found: string[] };
    clearInterval(waiting);
    expect(all.found).toEqual([]);
    expect(went).toBeGreaterThan(0);
  });

  it("an ordinary pattern in a long peptide is found, and one that is not there is told", async () => {
    const unit = ["NC(C)C(=O)", "NC(Cc1ccccc1)C(=O)", "N1CCCC1C(=O)", "NC(CO)C(=O)", "NC(CCSC)C(=O)"];
    const peptide = pageOfMany([`${Array.from({ length: 150 }, (_, k) => unit[k % 5]).join("")}O`], unplaced);
    const end = "[NX3][CX4]([CH3])[CX3](=[OX1])[NX3][CX4]([CH2]c1[cH][cH][cH][cH][cH]1)[CX3](=[OX1])[NX3]2[CH2][CH2][CH2][CX4]2";
    expect(await searchMatching(peptide.d, peptide.s, end)).toEqual({ found: ["structure:1"] });
    expect(await searchMatching(peptide.d, peptide.s, `${end}[CX3](=[OX1])[Br]`)).toEqual({ found: [] });
  });

  it("gives the thread back within one structure", async () => {
    // (dodecahedrane, and a way through twenty-one carbons of its twenty: beside a long peptide, whose atoms give the steps)
    const one = pageOfMany([`C12C3C4C5C1C6C7C2C8C3C9C4C1C5C6C2C7C8C9C12.${"NC(C)C(=O)".repeat(200)}O`], unplaced);
    let went = 0;
    const waiting = setInterval(() => went++, 0);
    expect(await searchMatching(one.d, one.s, `[CH1]${"~[CH1]".repeat(20)}`)).toEqual({ found: [], couldNotTell: ["structure:1"] });
    clearInterval(waiting);
    expect(went).toBeGreaterThan(0);
  });
});
