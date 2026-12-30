// An alkene or a chain on a metal keeps the cis or trans of its double bonds in a SMILES: written from the drawing, and read back as the same
// compound (docs/WORKFLOWS.md, *A structures set as a table*). The compounds and what each is are written by hand.
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { MENO } from "../../../../lib/chem/style";
import type { Model } from "../store/types";
import { smilesUnplaced } from "../utils/smilesDrawn";
import { complexesKept, unpacked } from "./complexesKept";
import { drawnWritten } from "./drawnSmiles";
import { givenByMiddles } from "./faceOnDrawn";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityOfStructure, structureInputOf } from "./identityOf";
import { measured } from "../../../../testing/timeouts";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const putDown = async (smiles: string): Promise<Model> => withoutStereoOpen(await structureFromSmiles(smiles, MENO));
const is = (m: Model): string => identityOfStructure(m).text;
const keptOf = async (name: string): Promise<Model> => unpacked([...(await complexesKept()).values()].find((k) => k.name === name)!);
/** Of each C=C whose cis or trans the drawing states, which it is. */
const doubles = (m: Model): string[] => structureInputOf(m).input.bonds.flatMap((b) => (b.stereo ? [b.stereo.cis ? "cis" : "trans"] : [])).sort();
/** The nearest two atoms, in bonds. */
const nearest = (m: Model): number => {
  const atoms = m.atoms.filter((a) => a.el !== "*");
  return Math.min(...atoms.flatMap((a, i) => atoms.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y) / L)));
};

/** An alkene, a diene or an allyl on a metal by lines to its atoms, as a SMILES says it: and of its double bonds' groups, what they are. */
const typed: [string, string, string[]][] = [
  ["the platinum complex of (E)-but-2-ene", "C/[CH]1=[CH](/C)[Pt]1(Cl)Cl", ["trans"]],
  ["the platinum complex of (Z)-but-2-ene", "C/[CH]1=[CH](\\C)[Pt]1(Cl)Cl", ["cis"]],
  ["tricarbonyl[(2E,4E)-hexa-2,4-diene]iron", "C/[CH]1=[CH]2/[CH]3=[CH](/C)[Fe]123(<-[C]#[O])(<-[C]#[O])<-[C]#[O]", ["trans", "trans"]],
  // (a ring of eight holds its double bonds cis in the complex: written, the drawing says so)
  ["PdCl2(cod)", "[Pd]123(Cl)(Cl)[CH]=4CC[CH]3=[CH]2CC[CH]41", ["cis", "cis"]],
];

describe("a double bond of an alkene on a metal", () => {
  it.each(typed)("is drawn as its SMILES says, written and read back so: %s", async (_, smiles, want) => {
    const m = await putDown(smiles);
    expect(doubles(m)).toEqual(want);
    const { smiles: text, left } = drawnWritten(m);
    expect(left).toBe(false);
    const back = await putDown(text);
    expect(doubles(back)).toEqual(want);
    expect(is(back)).toBe(is(m));
  });

  it("tells two compounds apart, and is stated of none that gives neither", async () => {
    const [e, z, open] = await Promise.all(["C/[CH]1=[CH](/C)[Pt]1(Cl)Cl", "C/[CH]1=[CH](\\C)[Pt]1(Cl)Cl", "C[CH]1=[CH](C)[Pt]1(Cl)Cl"].map(putDown));
    expect(new Set([e, z, open].map(is)).size).toBe(3);
    expect(drawnWritten(open).smiles).not.toMatch(/[/\\]/);
  });

  it("not on the metal is as it ever was", async () => {
    const m = await putDown("[CH2]1=[CH](/C=C/C)[Pt]1(Cl)Cl");
    expect(doubles(m)).toEqual(["trans"]);
    expect(is(await putDown(drawnWritten(m).smiles))).toBe(is(m));
  });
});

describe("a complex kept, copied as SMILES", () => {
  it.each([["[Ir(cod)Cl]2", 4], ["Crabtree's catalyst", 2]])("%s reads back as the same compound, each C=C of its cod cis, and no two atoms on each other", async (name, many) => {
    const m = await keptOf(name);
    expect(doubles(m)).toEqual(Array(many).fill("cis"));
    const { smiles, left } = drawnWritten(m);
    expect(left).toBe(false);
    const back = await putDown(smiles);
    expect(is(back)).toBe(is(m));
    expect(nearest(back)).toBeGreaterThan(0.3);
  }, measured(1_300));

  it("the hand of a biaryl's axis has no mark in SMILES: (R)- and (S)-Krische's catalyst have one text, and each says that its bond is left out", async () => {
    const [r, s] = [await keptOf("(R)-Krische's catalyst"), await keptOf("(S)-Krische's catalyst")];
    expect(is(r)).not.toBe(is(s));
    for (const m of [r, s]) {
      const { left, unwritten } = drawnWritten(m);
      expect([left, unwritten.atoms, unwritten.bonds.length]).toEqual([true, [], 1]);
      const axis = m.bonds.find((b) => b.id === unwritten.bonds[0])!;
      expect([axis.a, axis.b].map((id) => m.atoms.find((a) => a.id === id)!.el)).toEqual(["C", "C"]);
    }
  });
});

describe("an allyl's end with a group, on a metal", () => {
  it("is syn or anti by the marks of its double bond, and nothing is said to be left out", async () => {
    // (syn- and anti-(1-methylallyl)palladium chloride: two compounds)
    const all = await Promise.all(["C/[CH]1=[CH]2/[CH2][Pd]12Cl", "C/[CH]1=[CH]2\\[CH2][Pd]12Cl"].map(putDown));
    expect(is(all[0])).not.toBe(is(all[1]));
    for (const m of all) {
      const { smiles, left, unwritten } = drawnWritten(m);
      expect([left, unwritten]).toEqual([false, { atoms: [], bonds: [] }]);
      expect(is(await putDown(smiles))).toBe(is(m));
    }
  });
});

it("a C=O whose O a metal is bound to is written with no cis or trans, and read back", async () => {
  const m = await putDown("CC(=O[Rh](Cl)(Cl)Cl)O[Ir](Cl)(Cl)Cl");
  const { smiles } = drawnWritten(m);
  expect(smiles).not.toMatch(/[/\\]/);
  expect(is(await putDown(smiles))).toBe(is(m));
});

describe("an alkene bound by its middle before it is laid out", () => {
  it("is one whose cis or trans is given: a star for it, its lines gone, its atoms' hydrogens the same", () => {
    const { model, input } = givenByMiddles(smilesUnplaced("C/[CH]1=[CH](/C)[Pt]1(Cl)Cl"));
    expect(model.atoms.map((a) => a.el)).toEqual(["C", "C", "C", "C", "Pt", "Cl", "Cl", "*"]);
    expect(input.atoms.map((a) => a.hs)).toEqual([3, 1, 1, 3, 0, 0, 0, 0]);
    expect(input.bonds.map((b) => [b.a, b.b, b.order])).toEqual([[0, 1, 1], [1, 2, 2], [2, 3, 1], [4, 5, 1], [4, 6, 1], [4, 7, 1]]);
    // (four bonds each, its H among them; five with the line to the metal)
    expect(model.atoms.slice(1, 3).map((a) => a.valence)).toEqual([4, 4]);
  });
  it("and no other: one with none given, one not on the metal, one whose atoms the metal's own mark names", () => {
    for (const smiles of ["C[CH]1=[CH](C)[Pt]1(Cl)Cl", "[CH2]1=[CH](/C=C/C)[Pt]1(Cl)Cl", "C/[CH]1=[CH](/C)[Pt@SP1]1(Cl)Cl", "C/C=C/C"]) {
      const read = smilesUnplaced(smiles);
      expect(givenByMiddles(read), smiles).toBe(read);
    }
  });
});
