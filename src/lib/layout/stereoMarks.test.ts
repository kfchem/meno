import { describe, expect, it } from "vitest";
import { layout2D, type Layout2D } from "./engine";
import { key, perceive, type LayoutInput } from "./perceive";
import { misreadCentres, notAsGiven } from "./readBack";
import { placesByPiece, placeStereo, type Stereo } from "./stereo";
import { placesOpen } from "../chem/identity";
import type { Places } from "../chem/perception/stereo/open";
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
  it("L-proline: the H drawn and marked, the bond to the acid's carbon plain", () => {
    const input = fromSmiles(smilesOf("L-Proline"));
    const d = layout2D(input);
    expect(marksAt(d, 2)).toEqual([{ from: 2, to: -1, stereo: expect.any(String) }]);
    expect(d.hydrogens.map((h) => h.on)).toEqual([2]);
    readsAsGiven(input, d);
  });

  // yohimbine: 4 its C16, ring bonds to 5 (C17, a centre) and 9 (C15, a centre), its only bond out of the rings to 2, the ester's carbon
  it("yohimbine's C16: the H drawn and marked, the bond to the ester's carbon plain", () => {
    const input = fromSmiles(smilesOf("Yohimbine"));
    const d = layout2D(input);
    expect(marksAt(d, 4).map((w) => w.to)).toEqual([-1]);
    expect(d.hydrogens.map((x) => x.on)).toContain(4);
    expect(d.wedges.some((w) => (w.from === 4 && w.to === 2) || (w.from === 2 && w.to === 4))).toBe(false);
    readsAsGiven(input, d);
  }, measured(4000));

  it("amphotericin B's C16, where an H would be hemmed in by the labels beside it: the bond to its acid's carbon keeps the mark", () => {
    // (19 its C16, a ring atom with an H; its one bond out of the ring to 51, the acid's carbon, between its C15 OH and the acid. As
    //  laid out - its lactone at the lower left - the H has room, and is drawn and marked; in the drawing turned over top to bottom
    //  the H would stand between the OH's and the acid's labels, and the bond to the acid's carbon is marked instead)
    const input = fromSmiles(smilesOf("Amphotericin B"));
    const d = layout2D(input);
    expect(marksAt(d, 19).map((w) => w.to)).toEqual([-1]);
    expect(d.hydrogens.map((h) => h.on)).toContain(19);
    readsAsGiven(input, d);
    const mol = perceive(input);
    const over = placeStereo(mol, new Map(d.x.map((x, i) => [i, { x, y: -d.y[i] }])), mol.tetra);
    expect(marksAt(over, 19).map((w) => w.to)).toEqual([51]);
    expect(over.hydrogens.map((h) => h.on)).not.toContain(19);
    readsAsGiven(input, { ...d, y: d.y.map((y) => -y), ...over });
  }, measured(8000));

  it("in no ring, the bond to the acyl carbon before the H: a centre between two centres marked on its acid's bond, no H drawn", () => {
    // (3 the centre, in no ring: bonds to 1 and 7, both centres, and to 4, the acid's carbon)
    const input = fromSmiles("C[C@@H](O)[C@H](C(=O)O)[C@@H](N)CC");
    const d = layout2D(input);
    expect(marksAt(d, 3).map((w) => w.to)).toEqual([4]);
    expect(d.hydrogens.map((h) => h.on)).not.toContain(3);
    readsAsGiven(input, d);
  });

  it("with no H to draw, the bond to the acyl carbon carries the mark rather than a ring bond: a decalin's fusion carbon with an ester", () => {
    // (4 the fusion carbon, no H: ring bonds to 5, 9 (the other fusion carbon, a centre) and 13; its one bond out of the rings to 2,
    //  the ester's carbon)
    const input = fromSmiles("COC(=O)[C@@]12CCCC[C@H]1CCCC2");
    const d = layout2D(input);
    expect(marksAt(d, 4).map((w) => w.to)).toEqual([2]);
    expect(d.hydrogens.map((h) => h.on)).not.toContain(4);
    readsAsGiven(input, d);
  });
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
    expect(marksAt(d, 1).map((w) => w.to)).toEqual([0]);
    readsAsGiven(input, d);
  });

  it("beside a ring's atom, the small group alone marked: an ester and a phenyl on one ring carbon, the mark on the ester", () => {
    // (4 the centre, in a piperidine: out of the ring, 2 the ester's carbon and 5 the phenyl's - as vinblastine's C16', its ester
    //  and the bond to the other half)
    const g = fromSmiles("COC(=O)[C@@]1(c2ccccc2)CCCCN1");
    const d = layout2D(g);
    expect(marksAt(d, 4).map((w) => w.to)).toEqual([2]);
    readsAsGiven(g, d);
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

describe("a drawing of several pieces", () => {
  it("is asked of each piece alone, with the answers the whole drawing gets", () => {
    // (two copies of butan-2-ol, L-proline, yohimbine and a salt's ions: the core's open places of each piece alone, by the drawing's
    //  atoms, the same as of the whole)
    const input = fromSmiles(["C[C@@H](O)CC", "C[C@@H](O)CC", smilesOf("L-Proline"), smilesOf("Yohimbine"), "[Na+]", "[Cl-]"].join("."));
    const mol = perceive(input);
    expect(mol.pieces.length).toBe(6);
    const alone = placesByPiece(input, mol.pieces);
    const whole = placesOpen(input);
    input.atoms.forEach((a, i) => {
      expect(alone.centre(i), `atom ${i}`).toBe(whole.centre(i));
      if (a.tetra) expect(alone.marks(i), `atom ${i}`).toEqual(whole.marks(i));
    });
    const sorted = (p: Places) => p.open.map((x) => JSON.stringify(x)).sort();
    expect(sorted(alone)).toEqual(sorted(whole));
  });

  it("eight copies of L-proline side by side: each marked as one alone", () => {
    const input = fromSmiles(Array.from({ length: 8 }, () => smilesOf("L-Proline")).join("."));
    const d = layout2D(input);
    const alphas = input.atoms.flatMap((a, i) => (a.tetra ? [i] : []));
    expect(alphas).toHaveLength(8);
    for (const c of alphas) expect(marksAt(d, c).map((w) => w.to)).toEqual([-1]);
    readsAsGiven(input, d);
  }, measured(600));

  it("four copies of myo-inositol side by side: each marked as the one alone, its alike bonds parted by its own structure", () => {
    // (each centre's bonds alike in the drawing are parted by the canonical ranks of its own piece, not of the whole drawing; a copy
    //  may be drawn the other face up, its wedges then hashes, so the bonds marked are compared, and the drawing read back)
    const one = "O[C@H]1[C@H](O)[C@@H](O)[C@H](O)[C@@H](O)[C@H]1O";
    const n = fromSmiles(one).atoms.length;
    const said = (ws: Stereo["wedges"], off: number) => ws.map((w) => `${w.from - off}>${w.to < 0 ? -1 : w.to - off}`).sort();
    const alone = said(layout2D(fromSmiles(one)).wedges, 0);
    expect(alone).toHaveLength(6);
    const input = fromSmiles(Array.from({ length: 4 }, () => one).join("."));
    const d = layout2D(input);
    for (let k = 0; k < 4; k++) {
      expect(said(d.wedges.filter((w) => w.from >= k * n && w.from < (k + 1) * n), k * n), `copy ${k}`).toEqual(alone);
    }
    readsAsGiven(input, d);
  }, measured(1500));
});
