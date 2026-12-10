import { describe, expect, it } from "vitest";
import { layout2D, type Layout2D } from "./engine";
import { key, perceive, type LayoutInput } from "./perceive";
import { misreadCentres, notAsGiven } from "./readBack";
import { MARKS, placeStereo, type MarkChoices, type Stereo } from "./stereo";
import { fromSmiles } from "./testdata/fromSmiles";
import { measured } from "../../testing/timeouts";
import benchmark from "../../../scripts/layout/molecules.json";
import heldout from "../../../scripts/layout/heldout.json";

// Where a centre's mark goes (docs/LAYOUT-2D.md, section 6): which atoms are centres is the core's (perception/stereo/open); the bonds
// are taken in the order the section gives. Atoms by their index in the SMILES. Every drawing is read back as given (`readBack`).

const smilesOf = (name: string) => [...benchmark.molecules, ...heldout.molecules].find((m) => m.name === name)!.smiles;
const marksAt = (d: Stereo, c: number) => d.wedges.filter((w) => w.from === c);
/** Every centre of the drawing read back as given, as Meno reads it. */
const readsAsGiven = (input: LayoutInput, d: Layout2D) => {
  expect(misreadCentres(input, d)).toEqual([]);
  expect(notAsGiven(input, d)).toEqual([]);
};
/** The drawing's atoms where they are, its marks placed afresh with the choices given. */
const markedWith = (input: LayoutInput, d: Layout2D, choose: MarkChoices): Layout2D => {
  const mol = perceive(input);
  const pos = new Map(d.x.map((x, i) => [i, { x, y: d.y[i] }]));
  return { ...d, ...placeStereo(mol, pos, mol.tetra, undefined, undefined, undefined, choose) };
};

describe("a bond to an acyl carbon", () => {
  it("is taken after every other chain bond: methyl 2-ethylpentanoate's centre marked on a chain, its ester carbon's bond plain", () => {
    // (4 the centre; 1 the ester's carbon, listed first; 5 the ethyl's CH2, 7 the propyl's)
    const input = fromSmiles("O=C(OC)[C@H](CC)CCC");
    const d = layout2D(input);
    expect(marksAt(d, 4)).toHaveLength(1);
    expect([5, 7]).toContain(marksAt(d, 4)[0].to);
    readsAsGiven(input, d);
  });

  it("aspartame: no wedge to a carbonyl carbon", () => {
    const input = fromSmiles(smilesOf("Aspartame"));
    const d = layout2D(input);
    const acyls = perceive(input).acyls;
    expect(d.wedges.filter((w) => acyls.has(w.to))).toEqual([]);
    readsAsGiven(input, d);
  }, measured(4000));

  // L-proline: 2 its alpha carbon, ring bonds to 1 and 3 (the N), its only bond out of the ring to 5, the acid's carbon
  it("L-proline, as Clean-up draws it: the mark on the bond to the acid's carbon, no H drawn", () => {
    const input = fromSmiles(smilesOf("L-Proline"));
    const d = layout2D(input);
    expect(MARKS.acylBond).toBe("acyl");
    expect(marksAt(d, 2)).toEqual([{ from: 2, to: 5, stereo: expect.any(String) }]);
    expect(d.hydrogens).toEqual([]);
    readsAsGiven(input, d);
  });

  it("L-proline, asked for the H: the H drawn and marked, the bond to the acid's carbon plain", () => {
    const input = fromSmiles(smilesOf("L-Proline"));
    const d = markedWith(input, layout2D(input), { ...MARKS, acylBond: "hydrogen" });
    expect(marksAt(d, 2)).toEqual([{ from: 2, to: -1, stereo: expect.any(String) }]);
    expect(d.hydrogens.map((h) => h.on)).toEqual([2]);
    readsAsGiven(input, d);
  });

  // yohimbine: 4 its C16, ring bonds to 5 (C17, a centre) and 9 (C15, a centre), its only bond out of the rings to 2, the ester's carbon
  it("yohimbine's C16 either way: on the bond to the ester's carbon, or on an H with that bond plain", () => {
    const input = fromSmiles(smilesOf("Yohimbine"));
    const d = layout2D(input);
    expect(marksAt(d, 4).map((w) => w.to)).toEqual([2]);
    readsAsGiven(input, d);
    const h = markedWith(input, d, { ...MARKS, acylBond: "hydrogen" });
    expect(marksAt(h, 4).map((w) => w.to)).toEqual([-1]);
    expect(h.hydrogens.map((x) => x.on)).toContain(4);
    readsAsGiven(input, h);
  }, measured(4000));
});

describe("a centre next door", () => {
  it("is one where the core says so, read or not: a bond to a centre with no configuration read stays plain, the H drawn", () => {
    // (5 a ring centre with an H, its one bond out of the ring to 7, a centre - ring CH, methyl, OH, ethyl - with nothing read)
    const input = fromSmiles("C[C@@H]1CCC[C@H](C1)C(C)(O)CC");
    expect(input.atoms[7].tetra).toBeUndefined();
    const d = layout2D(input);
    expect(d.wedges.some((w) => (w.from === 5 && w.to === 7) || (w.from === 7 && w.to === 5))).toBe(false);
    expect(marksAt(d, 5).map((w) => w.to)).toEqual([-1]);
    readsAsGiven(input, d);
  });
});

describe("a ring bond, where nothing else carries the mark", () => {
  it("galantamine's quaternary C4a: on the bond to the CH2, not to the aryl or the alkene carbon, nor to the centre", () => {
    // (4 the centre: ring bonds to 3, a CH2; 5, an alkene carbon; 9, a centre; 16, an aryl carbon)
    const input = fromSmiles(smilesOf("Galantamine"));
    const d = layout2D(input);
    expect(marksAt(d, 4).map((w) => w.to)).toEqual([3]);
    readsAsGiven(input, d);
  }, measured(4000));
});

describe("two marks at a ring atom", () => {
  // (1 a ring atom of one oxolane with a methyl, 0, and a bond to 6, a centre of a second oxolane)
  const input = fromSmiles("C[C@]1(CCCO1)[C@H]1CCCO1");

  it("only for two simple groups: beside a ring that is a centre, the methyl alone marked, the bond to the ring plain", () => {
    const d = layout2D(input);
    expect(MARKS.twoGroups).toBe("simple");
    expect(marksAt(d, 1).map((w) => w.to)).toEqual([0]);
    readsAsGiven(input, d);
  });

  it("asked for any two groups: a solid and a hashed wedge on the two", () => {
    const d = markedWith(input, layout2D(input), { ...MARKS, twoGroups: "any" });
    expect(marksAt(d, 1).map((w) => w.to).sort((p, q) => p - q)).toEqual([0, 6]);
    expect(new Set(marksAt(d, 1).map((w) => w.stereo)).size).toBe(2);
    readsAsGiven(input, d);
  });

  it("beside a ring's atom, the small group alone marked: an ester and a phenyl on one ring carbon, the mark on the ester", () => {
    // (4 the centre, in a piperidine: out of the ring, 2 the ester's carbon and 5 the phenyl's - as vinblastine's C16', its ester
    //  and the bond to the other half)
    const g = fromSmiles("COC(=O)[C@@]1(c2ccccc2)CCCCN1");
    const d = layout2D(g);
    expect(marksAt(d, 4).map((w) => w.to)).toEqual([2]);
    readsAsGiven(g, d);
    const any = markedWith(g, d, { ...MARKS, twoGroups: "any" });
    expect(marksAt(any, 4).map((w) => w.to).sort((p, q) => p - q)).toEqual([2, 5]);
    readsAsGiven(g, any);
  });

  it("salinomycin and monensin: no wedge between two centres; erythromycin keeps its two OH-and-methyl pairs", () => {
    for (const name of ["Salinomycin", "Monensin"]) {
      const g = fromSmiles(smilesOf(name));
      const d = layout2D(g);
      const centres = new Set(g.atoms.flatMap((a, i) => (a.tetra ? [i] : [])));
      expect(d.wedges.filter((w) => centres.has(w.from) && centres.has(w.to)), name).toEqual([]);
      readsAsGiven(g, d);
    }
    const g = fromSmiles(smilesOf("Erythromycin"));
    const d = layout2D(g);
    const mol = perceive(g);
    const pairs = [...mol.tetra.keys()].filter((c) => marksAt(d, c).length === 2 && mol.systemOf[c] >= 0);
    expect(pairs.length).toBeGreaterThanOrEqual(2);
    for (const c of pairs) for (const w of marksAt(d, c)) expect(mol.ringBonds.has(key(c, w.to))).toBe(false);
    readsAsGiven(g, d);
  }, measured(16000));
});

describe("of two bonds as wanted", () => {
  it("the drawing and the structure decide, never the order the atoms come in: butan-2-ol marked on the same group either way", () => {
    // (the OH and the methyl are both end atoms: in either order of the atoms, the mark goes to the same one)
    const marked = (smiles: string) => {
      const input = fromSmiles(smiles);
      const d = layout2D(input);
      const c = input.atoms.findIndex((a) => a.tetra);
      readsAsGiven(input, d);
      return marksAt(d, c).map((w) => input.atoms[w.to].el);
    };
    expect(marked("C[C@@H](O)CC")).toEqual(marked("O[C@H](C)CC"));
    expect(marked("CC[C@@H](C)O")).toEqual(marked("O[C@H](C)CC"));
  });
});
