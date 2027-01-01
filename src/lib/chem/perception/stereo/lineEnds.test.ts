/**
 * Which end a hashed or bold line belongs to is read against the core's open places with nothing read (./open `openIn`; ./from2d
 * `linesRead`): an end that is no stereocentre - two of its groups alike, whatever its size - is not the line's, so the line is the other
 * end's and is read there; an end that is one, by its lone pair too, is. Each answer worked out by hand from the structure: an isopropyl's
 * CH, a tert-butyl's C and a cyclohexyl's C1 each have two groups alike; a 4-methylcyclohexyl's C1 is cis or trans to the methyl; the
 * bridgeheads of 1-methylnorbornane lie on its mirror plane, camphor's do not; a sulfoxide's S has three different groups and a lone pair,
 * a sulfone's two alike oxygens; a 13C methyl is not a methyl. Drawn by the layout engine from SMILES, as the chemist's drawing would be.
 */
import { describe, expect, it } from "vitest";
import { layout2D } from "../../../layout/engine";
import { drawnOf } from "../../../layout/readBack";
import { smilesInput } from "../../../layout/smilesInput";
import { readStereo, unsureStereo, wedgesRead, type DrawnAtom, type DrawnBond } from "./from2d";

type Look = "hashed" | "bold" | "up" | "down";
/**
 * The structure as the layout engine draws it, the bond c-far (by SMILES index) drawn as `look`: a hashed or a bold line, or the wedge
 * narrow at c it stands for; `k` that bond's place among the bonds.
 */
function drawn(smiles: string, c: number, far: number, look: Look, atom?: (a: DrawnAtom, i: number) => DrawnAtom) {
  const input = smilesInput(smiles);
  const d = drawnOf(input, layout2D(input));
  const atoms = atom ? d.atoms.map(atom) : d.atoms;
  const k = d.bonds.findIndex((b) => (b.a === c && b.b === far) || (b.a === far && b.b === c));
  const as: Partial<DrawnBond> = look === "hashed" ? { hashed: true } : look === "bold" ? { bold: true } : { wedge: { narrow: c, stereo: look } };
  return { atoms, bonds: d.bonds.map((b, j) => (j === k ? { ...b, ...as } : b)), k };
}
/** How the line is read: the wedge it stands for, the configuration read at c, and the atoms left open. */
function read(smiles: string, c: number, far: number, look: Look, atom?: (a: DrawnAtom, i: number) => DrawnAtom) {
  const d = drawn(smiles, c, far, look, atom);
  return {
    wedge: wedgesRead(d.atoms, d.bonds).get(d.k),
    tetra: readStereo(d.atoms, d.bonds).tetra.get(c),
    open: [...unsureStereo(d.atoms, d.bonds).atoms].sort((p, q) => p - q),
  };
}

describe("a line from a centre to an atom of four groups two of which are alike: read at the centre, nothing left open", () => {
  // (3-methylbutan-2-ol, 3,3-dimethylbutan-2-ol, 1-cyclohexylethan-1-ol: C2 a stereocentre, the far atom none)
  const cases: [string, string][] = [
    ["an isopropyl's CH", "CC(O)C(C)C"],
    ["a tert-butyl's C", "CC(O)C(C)(C)C"],
    ["a cyclohexyl's C1", "CC(O)C1CCCCC1"],
  ];
  for (const [what, smiles] of cases) {
    it(`to ${what}: a hashed line as the hashed wedge, a bold one as the solid wedge`, () => {
      for (const [look, stereo] of [["hashed", "down"], ["bold", "up"]] as const) {
        const line = read(smiles, 1, 3, look);
        const wedge = read(smiles, 1, 3, stereo);
        expect(line.wedge, look).toEqual({ narrow: 1, stereo });
        expect(wedge.tetra, look).toBeDefined();
        expect(line.tetra, look).toEqual(wedge.tetra);
        expect(line.open, look).toEqual([]);
      }
    });
  }

  it("to a 4-methylcyclohexyl's C1, a stereocentre: read at neither, both open", () => {
    // (1-(4-methylcyclohexyl)ethan-1-ol: the ring's C1 cis or trans to the methyl)
    for (const look of ["hashed", "bold"] as const) {
      const line = read("CC(O)C1CCC(C)CC1", 1, 3, look);
      expect(line.wedge, look).toBeUndefined();
      expect(line.tetra, look).toBeUndefined();
      expect(line.open, look).toEqual([1, 3]);
    }
  });

  it("a hashed wedge narrow at an isopropyl's CH, wide at the centre: read as the right way round", () => {
    const reversed = drawn("CC(O)C(C)C", 3, 1, "down");
    expect(wedgesRead(reversed.atoms, reversed.bonds).get(reversed.k)).toEqual({ narrow: 1, stereo: "down" });
    expect(readStereo(reversed.atoms, reversed.bonds).tetra.get(1)).toEqual(read("CC(O)C(C)C", 1, 3, "down").tetra);
  });
});

describe("a bridgehead is a stereocentre only where the core's open places say so", () => {
  it("1-methylnorbornane's C1 is none: a hashed line from it to its methyl states nothing, and leaves nothing open", () => {
    // (CC12CCC(CC1)C2: the methyl 0 on C1, atom 1; the mirror plane through C1, C4 and C7 takes C2 onto C6)
    const line = read("CC12CCC(CC1)C2", 1, 0, "hashed");
    expect(line.wedge).toBeUndefined();
    expect(line.tetra).toBeUndefined();
    expect(line.open).toEqual([]);
  });

  it("camphor's C1 is one: the hashed line from it to its methyl is read at it", () => {
    // (CC1(C)C2CCC1(C)C(=O)C2: C1 is atom 6, its methyl atom 7; the ketone at C2 leaves no mirror plane)
    expect(read("CC1(C)C2CCC1(C)C(=O)C2", 6, 7, "hashed").wedge).toEqual({ narrow: 6, stereo: "down" });
  });
});

describe("a sulfoxide's S is a stereocentre by its lone pair: a line from it to a methyl is read at it", () => {
  it("ethyl methyl sulfoxide: a hashed line as the hashed wedge, a bold one as the solid wedge", () => {
    // (CS(=O)CC: the S, atom 1, with a methyl, an O, an ethyl and its lone pair)
    for (const [look, stereo] of [["hashed", "down"], ["bold", "up"]] as const) {
      const line = read("CS(=O)CC", 1, 0, look);
      const wedge = read("CS(=O)CC", 1, 0, stereo);
      expect(line.wedge, look).toEqual({ narrow: 1, stereo });
      expect(wedge.tetra, look).toBeDefined();
      expect(line.tetra, look).toEqual(wedge.tetra);
      expect(line.open, look).toEqual([]);
    }
  });

  it("a sulfone's S is none, its two oxygens alike: a hashed line from it states nothing", () => {
    const line = read("CS(=O)(=O)CC", 1, 0, "hashed");
    expect(line.wedge).toBeUndefined();
    expect(line.tetra).toBeUndefined();
  });
});

describe("a drawing of more than one structure: each line read as in its own structure alone", () => {
  it("3-methylbutan-2-ol drawn three times beside ethyl methyl sulfoxide and 1-methylnorbornane: each line as drawn alone", () => {
    // (pieces 0-5, 6-11 and 12-17 the alcohol, its line 1-3 at 1; 18-22 the sulfoxide, its line 19-18 at 19; 23-30 the norbornane, its
    //  line 24-23 from its C1)
    const d = drawn("CC(O)C(C)C.CC(O)C(C)C.CC(O)C(C)C.CS(=O)CC.CC12CCC(CC1)C2", 1, 3, "hashed");
    const lines: [number, number][] = [[1, 3], [7, 9], [13, 15], [19, 18], [24, 23]];
    const ks = lines.map(([c, far]) => d.bonds.findIndex((b) => (b.a === c && b.b === far) || (b.a === far && b.b === c)));
    const bonds = d.bonds.map((b, j) => (ks.includes(j) ? { ...b, hashed: true } : b));
    const read = wedgesRead(d.atoms, bonds);
    expect(ks.map((k) => read.get(k))).toEqual([...[1, 7, 13, 19].map((narrow) => ({ narrow, stereo: "down" })), undefined]);
    expect([...unsureStereo(d.atoms, bonds).atoms]).toEqual([]);
  });
});

describe("groups are told apart as identity writes their atoms", () => {
  it("propan-2-ol with one methyl a 13C: its C2 a stereocentre, the hashed line to its OH read; with none, no centre and nothing read", () => {
    // (CC(O)C: C2 is atom 1, its OH atom 2; atom 0 the 13C)
    const labelled = (a: DrawnAtom, i: number) => (i === 0 ? { ...a, isotope: 13 } : a);
    expect(read("CC(O)C", 1, 2, "hashed", labelled).wedge).toEqual({ narrow: 1, stereo: "down" });
    expect(read("CC(O)C", 1, 2, "hashed").wedge).toBeUndefined();
  });
});
