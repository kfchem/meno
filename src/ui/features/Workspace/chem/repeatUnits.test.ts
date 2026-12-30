import { describe, expect, it } from "vitest";
import { REPEATS_NOT_STATED, REPEATS_NOT_WRITTEN, REPEATS_WHY, wholeCount } from "../../../../lib/chem/repeatCount";
import { isNotStatedText, stateOfText } from "../../../../lib/chem/ligandsNotStated";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { drawnSmiles, drawnWritten } from "./drawnSmiles";
import { identityOfDrawn, identityOfStructure, labelsDrawnOut } from "./identityOf";
import { asDrawn, drawnBlocksOf } from "./make3d";
import { bareAtomsOf, bareWords, blocksOf, notStatedWhy, structuresMade } from "./blocks3d";
import { formulaOfDrawn, formulaWritten } from "./nameLookup";
import { repeatsWhy, unitsWritten, WRITTEN_MOST, WRITTEN_MOST_3D } from "./repeatUnits";
import { keptFrom, withKept } from "../configuration/kept";
import { readingOf } from "../configuration/changes";
import { drawnHash } from "../workflow/entries";
import { signatureOf } from "../utils/drawnLink";

type Said = { type?: string; connect?: string; id?: number };

/** `smiles` drawn, the atoms at `places` (its order) in brackets with the count `label`. */
function drawnWith(smiles: string, places: readonly number[], label: string, said: Said = {}): Model {
  return bracketed(drawnFromSmiles(smiles), places, label, said);
}
function bracketed(m: Model, places: readonly number[], label: string, { type = "SRU", connect, id = 9000 }: Said = {}): Model {
  return { ...m, atoms: m.atoms.map((a, i) => (places.includes(i) ? { ...a, sgroups: [...(a.sgroups ?? []), { id, type, label, ...(connect ? { connect } : {}) }] } : a)) };
}
/** What a compound is, by its SMILES drawn out whole: the answer each drawing with brackets is held to. */
const whole = (smiles: string): string => identityOfDrawn(labelsDrawnOut(drawnFromSmiles(smiles))).text;
/** `m` with the configuration its drawing states kept on its atoms and bonds, as the page keeps it. */
const withKeptOf = (m: Model): Model => withKept(m, new Set(m.atoms.map((a) => a.id)), keptFrom(m, readingOf(m)));
const formula = (m: Model): string | null => {
  const f = formulaOfDrawn(m);
  return f && formulaWritten(f);
};

describe("a count as written", () => {
  it("is a whole number of one or more, or none", () => {
    expect(["16", " 3 ", "1", "n", "m", "", "0", "2-5", "n+1", "1.5", "-2", undefined].map(wholeCount)).toEqual([16, 3, 1, null, null, null, null, null, null, null, null, null]);
  });
});

describe("a repeat unit with a whole number for its count", () => {
  it("is there that many times: a formula, a SMILES and an identity of the whole chain", () => {
    // (CH3-[CH2]16-COOH, stearic acid, C18H36O2)
    const stearic = drawnWith("CCC(=O)O", [1], "16");
    expect(formula(stearic)).toBe("C18H36O2");
    expect(drawnSmiles(stearic)).toBe("CCCCCCCCCCCCCCCCCC(=O)O");
    expect(identityOfStructure(stearic).text).toBe(whole("CCCCCCCCCCCCCCCCCC(=O)O"));
    // (and once is once)
    expect(drawnSmiles(drawnWith("CCC(=O)O", [1], "1"))).toBe("CCC(=O)O");
  });

  it("follows head to tail, head to head where a file says so", () => {
    // (HO-[CH2CH2O]4-CH3, tetraethylene glycol monomethyl ether, C9H20O5: no peroxide, no C-C-C-C)
    const peg = drawnWith("OCCOC", [1, 2, 3], "4");
    expect(formula(peg)).toBe("C9H20O5");
    expect(identityOfStructure(peg).text).toBe(whole("OCCOCCOCCOCCOC"));
    // (CH3-[CH2-CHCl]2-CH3)
    const tail = drawnWith("CCC(Cl)C", [1, 2, 3], "2", { connect: "HT" });
    const head = drawnWith("CCC(Cl)C", [1, 2, 3], "2", { connect: "HH" });
    expect(identityOfStructure(tail).text).toBe(whole("CCC(Cl)CC(Cl)C"));
    expect(identityOfStructure(head).text).toBe(whole("CCC(Cl)C(Cl)CC"));
    expect(identityOfStructure(drawnWith("CCC(Cl)C", [1, 2, 3], "3", { connect: "HH" })).text).toBe(whole("CCC(Cl)C(Cl)CCC(Cl)C"));
  });

  it("keeps each unit's configuration, whichever hand it is drawn with", () => {
    // (H-[O-CH(CH3)-C(=O)]3-OH of L- and of D-lactic acid)
    for (const [c, chain] of [["@", "O[C@@H](C)C(=O)O[C@@H](C)C(=O)O[C@@H](C)C(=O)O"], ["@@", "O[C@H](C)C(=O)O[C@H](C)C(=O)O[C@H](C)C(=O)O"]] as const) {
      const other = c === "@" ? "@@" : "@";
      const unit = drawnWith(`O[C${other}H](C)C(=O)O`, [0, 1, 2, 3, 4], "3");
      // (its brackets: round the O and the acyl, so one bond out - to the OH - and none to the H: not drawn as a bond)
      expect(repeatsWhy(unit)).toBe(REPEATS_WHY.joined);
      const methylated = drawnWith(`CO[C${other}H](C)C(=O)O`, [1, 2, 3, 4, 5], "3");
      expect(repeatsWhy(methylated)).toBeNull();
      expect(identityOfStructure(methylated).text).toBe(whole(`C${chain}`));
      expect(identityOfStructure(methylated).unread).toEqual([]);
    }
    expect(whole("CO[C@@H](C)C(=O)O[C@@H](C)C(=O)O")).not.toBe(whole("CO[C@H](C)C(=O)O[C@H](C)C(=O)O"));
  });

  it("keeps a double bond's side, and a centre whose wedge is on the bond through the brackets", () => {
    expect(identityOfStructure(drawnWith("CC/C=C/CC", [1, 2, 3, 4], "3")).text).toBe(whole("CC/C=C/CC/C=C/CC/C=C/CC"));
    expect(identityOfStructure(drawnWith("CC/C=C\\CC", [1, 2, 3, 4], "3")).text).toBe(whole("CC/C=C\\CC/C=C\\CC/C=C\\CC"));
    // (Br-[CHF-CH2]2-Cl, the wedge of its centre put on its bond to Br: every other bond plain)
    for (const stereo of ["up", "down"] as const) {
      const m = drawnWith("BrC(F)CCl", [1, 2, 3], "2");
      const [br, c] = m.atoms;
      const wedged: Model = { ...m, bonds: m.bonds.map((b) => (b.a === br.id || b.b === br.id ? { ...b, stereo, narrow: c.id } : b)) };
      const smiles = drawnSmiles(wedged);
      expect(smiles.match(/@/g)?.length).toBeGreaterThanOrEqual(2);
      const once = drawnWritten(wedged, "as drawn").smiles;
      const hand = once.includes("@@") ? "@@" : "@";
      // (the one drawn: Br, H, F, CH2 in that order; the next one's Br is the carbon before it, its other three the same)
      expect(once.startsWith(`Br[C${hand}H](F)`)).toBe(true);
      expect(identityOfStructure(wedged).text).toBe(whole(`Br[C${hand}H](F)C[C${hand}H](F)CCl`));
    }
  });

  it("is taken with the configuration its atoms keep, its neighbours by the copies' own atoms", () => {
    const m = drawnWith("CO[C@@H](C)C(=O)O", [1, 2, 3, 4, 5], "3");
    const kept: Model = withKeptOf(m);
    expect(kept.atoms.some((a) => a.config)).toBe(true);
    expect(identityOfStructure(kept).text).toBe(whole("CO[C@@H](C)C(=O)O[C@@H](C)C(=O)O[C@@H](C)C(=O)O"));
    expect(identityOfStructure(withKeptOf(drawnWith("CC/C=C\\CC", [1, 2, 3, 4], "3"))).text).toBe(whole("CC/C=C\\CC/C=C\\CC/C=C\\CC"));
  });

  it("goes round a ring, apart where it is bonded to nothing, and within another unit", () => {
    expect(identityOfStructure(drawnWith("C1CC1", [0], "10")).text).toBe(whole("C1CCCCCCCCCCC1"));
    expect(drawnSmiles(drawnWith("O", [0], "3"))).toBe("O.O.O");
    // (CH3-[O-[CH2]3]2-OH: the inner unit within the outer)
    const inner = bracketed(drawnWith("COCO", [2], "3"), [1, 2], "2", { id: 9001 });
    expect(identityOfStructure(inner).text).toBe(whole("COCCCOCCCO"));
    expect(formula(inner)).toBe("C7H16O3");
  });

  it("stands for a label's atoms too, and charges by the count", () => {
    // (CH3-[CH(Ph)-CH2]2-CH3 with Ph as a label)
    const m = drawnWith("CC(C)CC", [1, 2, 3], "2");
    const labelled: Model = { ...m, atoms: m.atoms.map((a, i) => (i === 2 ? { ...a, el: "Ph" } : a)) };
    expect(identityOfStructure(labelled).text).toBe(whole("CC(c1ccccc1)CC(c1ccccc1)CC"));
    // (CH3-[NH2+-CH2]3-CH3: three charges)
    const charged = drawnWith("C[NH2+]CC", [1, 2], "3");
    expect(formulaOfDrawn(charged)?.charge).toBe(3);
  });

  it("is refused, the reason said, where it cannot be written out", () => {
    // (a double bond through a bracket; three bonds out; how the ends join not said, or either way; a wedge at both ends; too many atoms)
    expect(repeatsWhy(drawnWith("CC=CC", [1], "2"))).toBe(REPEATS_WHY.joined);
    expect(repeatsWhy(drawnWith("CC(C)C", [1], "2"))).toBe(REPEATS_WHY.joined);
    expect(repeatsWhy(drawnWith("CCC(Cl)C", [1, 2, 3], "2", { connect: "EU" }))).toBe(REPEATS_WHY.ends);
    expect(repeatsWhy(drawnWith("CCC", [1], "2", { connect: "EU" }))).toBeNull();
    expect(repeatsWhy(drawnWith("CCC", [1], "3000"), WRITTEN_MOST)).toBe("with its repeat units written out it has 3,002 atoms, more than the 2,000 allowed");
    // (its formula, which needs nothing written out, is given)
    expect(formula(drawnWith("CCC", [1], "3000"))).toBe("C3002H6006");
    // (units that share some of their atoms are neither one within another nor apart)
    expect(repeatsWhy(bracketed(drawnWith("CCCCC", [1, 2], "2"), [2, 3], "2", { id: 9001 }))).toBe(REPEATS_WHY.joined);
    // (a centre where the last unit closes a ring)
    expect(repeatsWhy(drawnWith("C1C[C@H](C)O1", [1, 2, 3], "2"))).toBe(REPEATS_WHY.ring);
  });

  it("leaves the drawing's own atoms where they are, before the unit's copies", () => {
    const m = drawnWith("CCC(=O)O", [1], "3");
    const w = unitsWritten(m);
    if ("why" in w) throw new Error(w.why);
    expect(w.model.atoms.slice(0, 5).map((a) => a.id)).toEqual(m.atoms.map((a) => a.id));
    expect(w.model.atoms.slice(0, 2).map((a) => [a.x, a.y])).toEqual(m.atoms.slice(0, 2).map((a) => [a.x, a.y]));
    expect(w.model.atoms.slice(5).map((a) => w.atomOf.get(a.id))).toEqual([m.atoms[1].id, m.atoms[1].id]);
    expect(new Set(w.model.atoms.map((a) => a.id)).size).toBe(7);
    expect(new Set(w.model.bonds.map((b) => b.id)).size).toBe(6);
    // (a drawing with none is itself)
    const plain = drawnFromSmiles("CCO");
    expect((unitsWritten(plain) as { model: Model }).model).toBe(plain);
  });
});

describe("a repeat unit with a letter for its count", () => {
  // (polystyrene between two methyls)
  const styrene = (label = "n", said: Said = {}) => drawnWith("CCC(C)c1ccccc1", [1, 2, 4, 5, 6, 7, 8, 9], label, said);

  it("has no formula, SMILES, 3D structure or block for a plugin, and says why", () => {
    const m = styrene();
    expect(repeatsWhy(m)).toBe("how many times its repeat unit comes is not stated");
    expect(formula(m)).toBeNull();
    expect(drawnWritten(m)).toMatchObject({ smiles: "", why: REPEATS_WHY.count });
    const ids = m.atoms.map((a) => a.id);
    expect(blocksOf(m, ids)).toEqual([]);
    expect(drawnBlocksOf(m, ids)).toEqual([]);
    expect(structuresMade(m, ids)).toEqual([]);
    expect(asDrawn(m)).toBe(false);
    expect(notStatedWhy(m)).toEqual({ why: REPEATS_WHY.count, state: REPEATS_NOT_STATED });
    expect(bareWords(bareAtomsOf(m, ids), false)).toBe("No 3D structure: how many times its repeat unit comes is not stated.");
    expect(bareWords(bareAtomsOf(m, ids), true)).toBe("A structure was left out: how many times its repeat unit comes is not stated.");
  });

  it("is the same as no other, drawn alike included - and its record still its own", () => {
    const m = styrene();
    const found = identityOfStructure(m);
    expect(found.complete).toBe(false);
    expect(isNotStatedText(found.text)).toBe(true);
    expect(stateOfText(found.text)).toBe(REPEATS_NOT_STATED);
    expect(identityOfStructure(m).text).not.toBe(found.text);
    const ids = m.atoms.map((a) => a.id);
    const key = drawnHash(m, ids);
    expect(drawnHash({ ...m }, ids)).toBe(key);
    // (another once its count, or the brackets, are changed; the one unit alone another too)
    const plain: Model = { ...m, atoms: m.atoms.map(({ sgroups: _s, ...a }) => a) };
    const five: Model = { ...m, atoms: m.atoms.map((a) => (a.sgroups ? { ...a, sgroups: a.sgroups.map((g) => ({ ...g, label: "5" })) } : a)) };
    const em: Model = { ...m, atoms: m.atoms.map((a) => (a.sgroups ? { ...a, sgroups: a.sgroups.map((g) => ({ ...g, label: "m" })) } : a)) };
    expect(new Set([m, plain, five, em].map((x) => drawnHash(x, ids))).size).toBe(4);
    expect(new Set([m, plain, five, em].map((x) => signatureOf(x, ids))).size).toBe(4);
  });

  it("holds for a polymer given by its monomers or parts, whose count no file writes - and not for a group of data", () => {
    for (const type of ["MON", "MER", "COP", "CRO", "GRA", "MOD", "ANY"]) expect(repeatsWhy(styrene("", { type }))).toBe(REPEATS_WHY.count);
    for (const type of ["DAT", "GEN", "COM", "MIX", "FOR", "MUL", "SUP"]) expect(repeatsWhy(styrene("", { type }))).toBeNull();
  });
});

describe("a repeat unit in 3D and for a plugin", () => {
  it("is given written out, the drawing's own atoms first", () => {
    const m = drawnWith("CCC(=O)O", [1], "4");
    const [b] = blocksOf(m, m.atoms.map((a) => a.id));
    expect(b.atoms).toEqual(m.atoms.map((a) => a.id));
    expect(b.copies).toEqual([m.atoms[1].id, m.atoms[1].id, m.atoms[1].id]);
    expect(b.molblock).toContain("M  V30 COUNTS 8 7 0 0 ");
    expect(b.drawn!.atoms).toHaveLength(5);
    expect(b.part.atoms).toHaveLength(8);
  });

  it("is refused in 3D past the most atoms laid out at once, and still given to a plugin that works on the drawing", () => {
    const m = drawnWith("CCC", [1], "300");
    const ids = m.atoms.map((a) => a.id);
    expect(blocksOf(m, ids)).toEqual([]);
    expect(bareWords(bareAtomsOf(m, ids), false)).toBe(`No 3D structure: with its repeat units written out it has 302 atoms, more than the ${WRITTEN_MOST_3D} allowed.`);
    expect(drawnBlocksOf(m, ids)).toHaveLength(1);
    expect(notStatedWhy(m)).toBeNull();
    expect(notStatedWhy(drawnWith("CCC", [1], "3000"))?.state).toBe(REPEATS_NOT_WRITTEN);
  });
});
